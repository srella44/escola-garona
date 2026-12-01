import {
  caducidadCodigo, codigoVigente, ERROR_ACCESO, ERROR_ACTIVACION, ERROR_PIN_ACTUAL, esAdminRol, esMonitorQueImparte, estadoBloqueo, inicioVentanaIp,
  MENSAJE_PAUSA, minutosBloqueo, normalizarUsuario, POLITICA_ACCESO_PRODUCCION, sumarMinutos, tablaBloqueos, validarPinNuevo, type ContadoresAcceso, type Rol,
} from '@garona/reglas-aee';
import { fila } from './carga';
import { codigoNuevo, derivar, hmac, igualConstante, ITERACIONES, salNueva, sha256, tokenNuevo } from './cripto';
import { anotacion } from './guardar';
import { ErrorApi, invalid, json, noAutenticat, prohibit, regla, texto, type Cuerpo } from './http';
import type { Ctx, Env, Usuario } from './tipos';

/*
 * Acceso de monitores y administración: usuario + PIN de 4 cifras (ADR 0005 y 0008).
 * - Sin lista pública de usuarios; el mismo error para usuario inexistente, sin activar o PIN erróneo.
 * - PBKDF2-SHA256 (100 000 iteraciones, sal de 16 bytes, «pebre» secreto), comparación en tiempo constante.
 * - Política (`POLITICA_ACCESO_PRODUCCION`): bloqueos TEMPORALES crecientes (1 min al 3.er fallo, 5 al 6.º,
 *   15 al 8.º, 1 h al 10.º y el doble en cada fallo más hasta 24 h; nunca permanentes); los códigos de
 *   activación erróneos también cuentan; 20 fallos por IP en 15 min → rechazo sin mirar el PIN; 120
 *   peticiones a /api/acceso/* por IP y minuto. IP guardada como HMAC; IPv6 por prefijo /64.
 * - Sin carreras (ADR 0008): cada intento RESERVA su fallo antes de derivar el PIN, con una sola sentencia
 *   atómica que suma uno y fija el bloqueo que toque (`UPDATE … RETURNING`); si la cuenta está bloqueada
 *   no hay reserva y no se deriva nada. Un acierto pone los contadores a cero solo si nadie los ha
 *   cambiado desde su reserva (si no, solo devuelve su propio intento). El límite por IP es «insertar y
 *   luego contar»: las peticiones en vuelo también cuentan.
 * - Sesión: cookie `__Host-aee` (HttpOnly, Secure, SameSite=Lax), token de 32 bytes, en D1 solo su SHA-256.
 */

export const POLITICA = POLITICA_ACCESO_PRODUCCION;
export const COOKIE = '__Host-aee';
/** Caducidad fija de la sesión: la administración maneja dinero e IBAN; los monitores entran desde el móvil. */
const HORAS_SESION = { admin: 12, monitor: 24 * 30 };
/** Los monitores pierden además la sesión tras 14 días sin usarla (caducidad deslizante). */
const DIAS_INACTIVIDAD = 14;
/** `darrer_us` se actualiza como mucho una vez por hora (una escritura por hora y sesión, no por petición). */
const MIN_ACTUALIZAR_USO = 60;
/** Contadores de usuarios sin credencial: se olvidan 24 h después del último fallo o del final del bloqueo. */
const HORAS_FANTASMA = 24;
/** Probabilidad de la purga oportunista en un fallo (siempre en un acierto). */
const PROB_PURGA = 0.02;

/* ---------- Secretos: sin ellos, nada (B1) ---------- */

/** Los tres secretos están puestos (IBAN_CLAU con 32 bytes en base64). Si falta alguno, la API no arranca el acceso. */
export function secretosListos(env: Pick<Env, 'PIN_PEBRE' | 'IP_CLAU' | 'IBAN_CLAU'>): boolean {
  const lleno = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
  if (!lleno(env.PIN_PEBRE) || !lleno(env.IP_CLAU) || !lleno(env.IBAN_CLAU)) return false;
  try {
    return atob(env.IBAN_CLAU).length === 32;
  } catch {
    return false;
  }
}

/* ---------- Petición: cookie, CSRF ---------- */

export function tokenDeCookie(req: Request): string | null {
  const c = req.headers.get('Cookie') ?? '';
  for (const parte of c.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === COOKIE) return v.join('=') || null;
  }
  return null;
}

/**
 * Peticiones que cambian datos: solo con la cabecera `X-AEE: 1` (un formulario de otra web no
 * puede ponerla sin preflight CORS), `Content-Type: application/json` y `Origin` del propio sitio.
 */
export function comprobarCsrf(ctx: Ctx) {
  const r = ctx.req;
  const origenes = [ctx.url.origin, ...(ctx.env.ORIGENS ?? '').split(',').map(x => x.trim()).filter(Boolean)];
  const origen = r.headers.get('Origin');
  const tipo = (r.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
  if (r.headers.get('X-AEE') !== '1' || tipo !== 'application/json' || !origen || !origenes.includes(origen)) {
    throw new ErrorApi(403, 'csrf', 'Peticion non permetuda.');
  }
}

/**
 * Sesión válida: no revocada, sin caducar (12 h administración, 30 días monitores) y, para los
 * monitores, usada en los últimos 14 días (B5). El último uso se apunta como mucho una vez por hora.
 */
export async function usuarioDeSesion(ctx: Ctx): Promise<Usuario | null> {
  const token = tokenDeCookie(ctx.req);
  if (!token || token.length > 100) return null;
  const r = await fila(ctx.db,
    `SELECT a.id AS sid, coalesce(a.darrer_us, a.creat) AS us, m.id, m.nom, m.usuari, m.rol FROM sessions_auth a JOIN monitors m ON m.id = a.monitor_id
     WHERE a.token_hash = ? AND a.revocada = 0 AND a.caduca > ? AND coalesce(a.darrer_us, a.creat) > ? AND m.actiu = 1`,
    await sha256(token), ctx.instante, sumarMinutos(ctx.instante, -DIAS_INACTIVIDAD * 24 * 60));
  if (!r) return null;
  if (String(r.us) < sumarMinutos(ctx.instante, -MIN_ACTUALIZAR_USO)) {
    await ctx.db.prepare(`UPDATE sessions_auth SET darrer_us = ? WHERE id = ?`).bind(ctx.instante, String(r.sid)).run();
  }
  const rol = String(r.rol) as Rol;
  return {
    id: String(r.id), nombre: String(r.nom), usuario: String(r.usuari), rol, admin: esAdminRol(rol),
    imparte: esMonitorQueImparte({ rol } as never), sesionAuthId: String(r.sid),
  };
}

export const requerirUsuario = (ctx: Ctx): Usuario => {
  if (!ctx.usuario) throw noAutenticat();
  return ctx.usuario;
};

/* ---------- IP: prefijo, límite por minuto e intentos fallidos ---------- */

/**
 * Lo que identifica a quien pide: la IPv4 entera o el prefijo /64 de una IPv6 (quien tiene una IPv6
 * suele tener los 2^64 direcciones de su /64: contarlas por separado no limitaría nada). M6.
 */
export function prefijoIp(ip: string): string {
  const t = ip.trim().toLowerCase().split('%')[0];
  if (!t.includes(':')) return t;
  const mapeada = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(t);
  if (mapeada) return mapeada[1];
  const trozos = (x: string) => (x ? x.split(':') : []).flatMap(h => {
    if (!h.includes('.')) return [h];
    const b = h.split('.').map(Number);
    return [((b[0] << 8) | b[1]).toString(16), ((b[2] << 8) | b[3]).toString(16)];
  });
  const [cabeza, cola] = t.split('::');
  const izq = trozos(cabeza);
  const der = cola === undefined ? [] : trozos(cola);
  const todos = cola === undefined ? izq : [...izq, ...Array(Math.max(0, 8 - izq.length - der.length)).fill('0'), ...der];
  return `${todos.slice(0, 4).map(h => (parseInt(h || '0', 16) || 0).toString(16)).join(':')}::/64`;
}

const clavesIp = new WeakMap<Ctx, Promise<string>>();
/** HMAC (con `IP_CLAU`) de la IP o del prefijo /64: nunca se guarda en claro. Una vez por petición. */
export function claveIp(ctx: Ctx): Promise<string> {
  let k = clavesIp.get(ctx);
  if (!k) {
    const ip = ctx.req.headers.get('CF-Connecting-IP') ?? ctx.req.headers.get('X-Forwarded-For')?.split(',')[0].trim() ?? 'desconeguda';
    if (!ctx.env.IP_CLAU) throw new Error('Manque eth secret IP_CLAU.');
    k = hmac(ctx.env.IP_CLAU, prefijoIp(ip));
    clavesIp.set(ctx, k);
  }
  return k;
}
const massaIntents = (m: string) => new ErrorApi(429, 'massa_intents', m);

/**
 * Límite global: como mucho `maxPeticionesMinuto` peticiones a /api/acceso/* por IP (o /64) y minuto.
 * Una sola sentencia atómica (UPSERT con guarda); pasado el límite ni siquiera escribe.
 */
export async function limitarPeticionesAcceso(ctx: Ctx) {
  const ip = await claveIp(ctx);
  const minut = ctx.instante.slice(0, 16);
  const r = await ctx.db.prepare(`INSERT INTO peticions_ip (ip, minut, n) VALUES (?, ?, 1)
    ON CONFLICT (ip, minut) DO UPDATE SET n = n + 1 WHERE n < ? RETURNING n`).bind(ip, minut, POLITICA.ip.maxPeticionesMinuto).first();
  if (ctx.azar() < PROB_PURGA) await ctx.db.prepare(`DELETE FROM peticions_ip WHERE minut < ?`).bind(sumarMinutos(ctx.instante, -10).slice(0, 16)).run();
  if (!r) throw massaIntents(MENSAJE_PAUSA);
}

/**
 * Límite de fallos por IP, «insertar y luego contar» (A1): el intento se apunta ANTES de mirar el PIN y
 * se cuentan también los que están en vuelo; si pasa del máximo, 429 sin derivar nada. Si ya estaba
 * por encima, ni se apunta. Devuelve el id de la fila (un acierto la borra: solo cuentan los fallos).
 */
async function reservarIp(ctx: Ctx): Promise<number> {
  const ip = await claveIp(ctx);
  const desde = inicioVentanaIp(ctx.instante, POLITICA);
  const contar = () => ctx.db.prepare(`SELECT count(*) AS n FROM intents_ip WHERE ip = ? AND at > ? AND at <= ?`).bind(ip, desde, ctx.instante);
  const previo = await contar().first<{ n: number }>();
  if (Number(previo?.n ?? 0) >= POLITICA.ip.maxFallos) throw massaIntents(MENSAJE_PAUSA);
  const [ins, n] = await ctx.db.batch([
    ctx.db.prepare(`INSERT INTO intents_ip (ip, at) VALUES (?, ?) RETURNING id`).bind(ip, ctx.instante),
    contar(),
  ]);
  if (Number((n.results[0] as { n: number }).n) > POLITICA.ip.maxFallos) throw massaIntents(MENSAJE_PAUSA);
  return Number((ins.results[0] as { id: number }).id);
}
const borrarIntentoIp = (ctx: Ctx, id: number) => ctx.db.prepare(`DELETE FROM intents_ip WHERE id = ?`).bind(id);

/** Purga de lo caducado (intentos por IP de más de 24 h, peticiones por minuto viejas, contadores fantasma olvidados). */
function purga(ctx: Ctx): D1PreparedStatement[] {
  const hace24h = sumarMinutos(ctx.instante, -24 * 60);
  const fantasma = sumarMinutos(ctx.instante, -HORAS_FANTASMA * 60);
  return [
    ctx.db.prepare(`DELETE FROM intents_ip WHERE at < ?`).bind(hace24h),
    ctx.db.prepare(`DELETE FROM peticions_ip WHERE minut < ?`).bind(sumarMinutos(ctx.instante, -10).slice(0, 16)),
    ctx.db.prepare(`DELETE FROM intents_usuari WHERE modificat < ? AND (bloquejat_fins IS NULL OR bloquejat_fins < ?)`).bind(fantasma, fantasma),
  ];
}
export const purgarAcceso = (ctx: Ctx) => ctx.db.batch(purga(ctx));

/* ---------- Reserva atómica del intento (A1, B9) ---------- */

/**
 * `CASE` de SQL con el bloqueo que fija el fallo número `n` (expresión SQL sobre la fila), según
 * `tablaBloqueos(POLITICA)`: así la reserva y el bloqueo van en la misma sentencia atómica.
 */
function casoBloqueo(n: string, instante: string): { sql: string; p: string[] } {
  const t = tablaBloqueos(POLITICA);
  if (!t.length) return { sql: 'bloquejat_fins', p: [] };
  const ult = t[t.length - 1];
  const resto = t.slice(0, -1);
  return {
    sql: `CASE WHEN (${n}) >= ${ult.fallos} THEN ? ${resto.map(x => `WHEN (${n}) = ${x.fallos} THEN ?`).join(' ')} ELSE bloquejat_fins END`,
    p: [sumarMinutos(instante, ult.minutos), ...resto.map(x => sumarMinutos(instante, x.minutos))],
  };
}

/**
 * Reserva un intento de la cuenta: suma uno y fija el bloqueo que toque, en una sola sentencia y solo
 * si la cuenta no está bloqueada. Devuelve el número de intentos con el reservado, o null si está
 * bloqueada (entonces ni se mira el PIN).
 */
async function reservarCredencial(ctx: Ctx, monitorId: string): Promise<number | null> {
  const k = casoBloqueo('intents + 1', ctx.instante);
  const r = await ctx.db.prepare(`UPDATE credencials SET intents = intents + 1, bloquejat_fins = ${k.sql}, modificat = ?
    WHERE monitor_id = ? AND bloquejada = 0 AND (bloquejat_fins IS NULL OR bloquejat_fins <= ?) RETURNING intents`)
    .bind(...k.p, ctx.instante, monitorId, ctx.instante).first<{ intents: number }>();
  return r ? Number(r.intents) : null;
}

/**
 * Acierto: contadores a cero SOLO si siguen como los dejó la reserva propia (nadie más ha fallado
 * entre medias); si no, solo se devuelve el intento propio (los fallos y el bloqueo de los demás quedan).
 */
const reiniciarContadores = (ctx: Ctx, monitorId: string, n: number) => ctx.db.prepare(`UPDATE credencials SET
    bloquejat_fins = CASE WHEN intents = ? THEN NULL ELSE bloquejat_fins END,
    intents = CASE WHEN intents = ? THEN 0 ELSE max(intents - 1, 0) END, modificat = ?
  WHERE monitor_id = ?`).bind(n, n, ctx.instante, monitorId);

/** 429 con el mensaje del bloqueo vigente (leído después de no poder reservar). */
async function errorBloqueo(ctx: Ctx, tabla: 'credencials' | 'intents_usuari', columna: string, clave: string): Promise<ErrorApi> {
  const r = await fila(ctx.db, `SELECT bloquejada, bloquejat_fins FROM ${tabla} WHERE ${columna} = ?`, clave);
  const b = estadoBloqueo({ bloqueado: Number(r?.bloquejada ?? 0) === 1, bloqueadoHasta: r?.bloquejat_fins ? String(r.bloquejat_fins) : null }, ctx.instante);
  return massaIntents(b.bloqueado ? b.mensaje : MENSAJE_PAUSA);
}

/** Tras un fallo ya contado (por la reserva): registro si el bloqueo es largo y, a veces, purga. */
async function trasFallo(ctx: Ctx, cred: { monitorId: string; usuario: string } | null, n: number) {
  const m = minutosBloqueo(n, POLITICA);
  if (cred && m !== null && m >= 60) {
    await anotacion(ctx.db, { id: null, nombre: 'Automatic' }, 'Compde blocat', `${cred.usuario} · ${n} intents · ${m >= 60 ? `${m / 60} h` : `${m} min`}`, ['monitor', cred.monitorId]).run();
  }
  if (ctx.azar() < PROB_PURGA) await purgarAcceso(ctx);
}

/* ---------- Credenciales ---------- */

interface Cred {
  monitorId: string; nombre: string; usuario: string; rol: Rol;
  pinHash: string | null; pinSalt: string | null; pinIter: number | null;
  codiHash: string | null; codiSalt: string | null; codiCaduca: string | null;
  contadores: ContadoresAcceso;
}
async function credencial(ctx: Ctx, usuari: string): Promise<Cred | null> {
  const r = await fila(ctx.db,
    `SELECT m.id, m.nom, m.usuari, m.rol, c.* FROM monitors m JOIN credencials c ON c.monitor_id = m.id WHERE m.usuari = ? AND m.actiu = 1`,
    normalizarUsuario(usuari));
  if (!r) return null;
  const sn = (v: unknown) => (v === null || v === undefined ? null : String(v));
  return {
    monitorId: String(r.id), nombre: String(r.nom), usuario: String(r.usuari), rol: String(r.rol) as Rol,
    pinHash: sn(r.pin_hash), pinSalt: sn(r.pin_salt), pinIter: r.pin_iteracions === null ? null : Number(r.pin_iteracions),
    codiHash: sn(r.codi_activacio_hash), codiSalt: sn(r.codi_activacio_salt), codiCaduca: sn(r.codi_caduca),
    contadores: { intentos: Number(r.intents), bloqueado: Number(r.bloquejada) === 1, bloqueadoHasta: sn(r.bloquejat_fins) },
  };
}

/** Reserva en la cuenta o 429 (sin derivar nada) si está bloqueada. */
async function reservarOBloqueo(ctx: Ctx, cred: Cred): Promise<number> {
  const n = await reservarCredencial(ctx, cred.monitorId);
  if (n === null) throw await errorBloqueo(ctx, 'credencials', 'monitor_id', cred.monitorId);
  return n;
}

/*
 * Usuarios sin credencial (inexistentes, inactivos o sin código): sus intentos también cuentan,
 * en `intents_usuari`, con la clave HMAC del usuario normalizado (nunca en claro), con la misma
 * reserva atómica y la misma política. Se olvidan 24 h después del último fallo o del final del
 * bloqueo (purga; ADR 0008).
 */
async function claveUsuario(ctx: Ctx, usuari: string): Promise<string> {
  if (!ctx.env.IP_CLAU) throw new Error('Manque eth secret IP_CLAU.');
  return hmac(ctx.env.IP_CLAU, `usuari:${normalizarUsuario(usuari)}`);
}
async function reservarFantasma(ctx: Ctx, clave: string): Promise<number | null> {
  const caduca = sumarMinutos(ctx.instante, -HORAS_FANTASMA * 60);
  const k = casoBloqueo('intents + 1', ctx.instante);
  const m1 = minutosBloqueo(1, POLITICA);
  const [, up] = await ctx.db.batch([
    // Caducado: se olvida antes de contar (igual que la purga general).
    ctx.db.prepare(`DELETE FROM intents_usuari WHERE usuari_hmac = ? AND bloquejada = 0 AND max(coalesce(bloquejat_fins, ''), modificat) < ?`).bind(clave, caduca),
    ctx.db.prepare(`INSERT INTO intents_usuari (usuari_hmac, intents, bloquejada, bloquejat_fins, modificat) VALUES (?, 1, 0, ?, ?)
      ON CONFLICT (usuari_hmac) DO UPDATE SET intents = intents + 1, bloquejat_fins = ${k.sql}, modificat = excluded.modificat
      WHERE bloquejada = 0 AND (bloquejat_fins IS NULL OR bloquejat_fins <= ?) RETURNING intents`)
      .bind(clave, m1 === null ? null : sumarMinutos(ctx.instante, m1), ctx.instante, ...k.p, ctx.instante),
  ]);
  const r = up.results[0] as { intents: number } | undefined;
  return r ? Number(r.intents) : null;
}

/** Usuario sin credencial: misma reserva, mismo trabajo (una derivación) y mismos mensajes que uno real. */
async function intentoFantasma(ctx: Ctx, usuari: string, secreto: string, error: string): Promise<never> {
  const clave = await claveUsuario(ctx, usuari);
  const n = await reservarFantasma(ctx, clave);
  if (n === null) throw await errorBloqueo(ctx, 'intents_usuari', 'usuari_hmac', clave);
  await derivar(secreto, salNueva(), ctx.env.PIN_PEBRE);
  await trasFallo(ctx, null, n);
  throw new ErrorApi(401, 'acces', error);
}

/** Sesión nueva: cookie + fila en sessions_auth (solo el hash del token) + purga de lo caducado. */
async function abrirSesion(ctx: Ctx, cred: Cred, accio: string, previas: D1PreparedStatement[]): Promise<Response> {
  const token = tokenNuevo();
  const horas = esAdminRol(cred.rol) ? HORAS_SESION.admin : HORAS_SESION.monitor;
  const caduca = sumarMinutos(ctx.instante, horas * 60);
  await ctx.db.batch([
    ...previas,
    ctx.db.prepare(`INSERT INTO sessions_auth (id, token_hash, monitor_id, creat, caduca, darrer_us) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(ctx.uuid(), await sha256(token), cred.monitorId, ctx.instante, caduca, ctx.instante),
    ctx.db.prepare(`DELETE FROM sessions_auth WHERE caduca < ?`).bind(sumarMinutos(ctx.instante, -7 * 24 * 60)),
    ...purga(ctx),
    anotacion(ctx.db, { id: cred.monitorId, nombre: cred.nombre }, accio, cred.usuario, ['monitor', cred.monitorId]),
  ]);
  const cookie = `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${horas * 3600}`;
  return json({ usuari: perfil(cred.monitorId, cred.nombre, cred.usuario, cred.rol) }, 200, { 'Set-Cookie': cookie });
}

export function perfil(id: string, nombre: string, usuario: string, rol: Rol) {
  return { id, nombre, usuario, rol, admin: esAdminRol(rol), imparte: esMonitorQueImparte({ rol } as never) };
}

/* ---------- Endpoints ---------- */

/** POST /api/acceso/entrar {usuari, pin} */
export async function entrar(ctx: Ctx, b: Cuerpo): Promise<Response> {
  const usuari = texto(b, 'usuari', { max: 60 });
  const pin = texto(b, 'pin', { max: 12 });
  const ipId = await reservarIp(ctx);
  const cred = await credencial(ctx, usuari);
  // Mismo trabajo, mismos contadores y mismo error que con un PIN erróneo: no se distingue si el usuario existe.
  if (!cred) return intentoFantasma(ctx, usuari, pin, ERROR_ACCESO);
  const n = await reservarOBloqueo(ctx, cred);
  const v = await derivar(pin, cred.pinSalt ?? salNueva(), ctx.env.PIN_PEBRE, cred.pinIter ?? ITERACIONES);
  if (!cred.pinHash || !igualConstante(v, cred.pinHash)) {
    // Sin PIN (código pendiente) también cuenta: si no, el mensaje de pausa delataría la cuenta. Ya está contado (reserva).
    await trasFallo(ctx, cred, n);
    throw new ErrorApi(401, 'acces', ERROR_ACCESO);
  }
  return abrirSesion(ctx, cred, 'Accès', [reiniciarContadores(ctx, cred.monitorId, n), borrarIntentoIp(ctx, ipId)]);
}

/** POST /api/acceso/activar {usuari, codi, pin, pin2}: código de un solo uso + PIN nuevo (dos veces). */
export async function activar(ctx: Ctx, b: Cuerpo): Promise<Response> {
  const usuari = texto(b, 'usuari', { max: 60 });
  const codi = texto(b, 'codi', { max: 12 }).trim();
  const pin = texto(b, 'pin', { max: 12 });
  const pin2 = texto(b, 'pin2', { max: 12 });
  const ipId = await reservarIp(ctx);
  const cred = await credencial(ctx, usuari);
  if (!cred) return intentoFantasma(ctx, usuari, codi, ERROR_ACTIVACION);
  const n = await reservarOBloqueo(ctx, cred);
  const vigente = codigoVigente({ codigoActivacion: cred.codiHash, codigoCaduca: cred.codiCaduca }, ctx.instante);
  const v = await derivar(codi, cred.codiSalt ?? salNueva(), ctx.env.PIN_PEBRE);
  if (!vigente || !cred.codiHash || !igualConstante(v, cred.codiHash)) {
    // Los códigos erróneos también cuentan para el bloqueo del usuario (ADR 0005); ya contado por la reserva.
    await trasFallo(ctx, cred, n);
    throw new ErrorApi(401, 'acces', ERROR_ACTIVACION);
  }
  const e = validarPinNuevo(pin, pin2);
  if (e) {
    // Código correcto: no es un fallo de acceso (no se gasta el código).
    await ctx.db.batch([reiniciarContadores(ctx, cred.monitorId, n), borrarIntentoIp(ctx, ipId)]);
    throw regla(e);
  }
  const sal = salNueva();
  const hash = await derivar(pin, sal, ctx.env.PIN_PEBRE);
  return abrirSesion(ctx, cred, 'Prumèr accès', [
    // Un solo uso: si otra petición ya consumió el código, la guarda falla y no se abre nada.
    ctx.db.prepare(`SELECT json(CASE WHEN codi_activacio_hash = ? THEN '1' ELSE 'usat' END) FROM credencials WHERE monitor_id = ?`).bind(cred.codiHash, cred.monitorId),
    ctx.db.prepare(`UPDATE credencials SET pin_hash = ?, pin_salt = ?, pin_iteracions = ?, codi_activacio_hash = NULL, codi_activacio_salt = NULL,
      codi_caduca = NULL, bloquejada = 0, modificat = ? WHERE monitor_id = ?`)
      .bind(hash, sal, ITERACIONES, ctx.instante, cred.monitorId),
    reiniciarContadores(ctx, cred.monitorId, n), borrarIntentoIp(ctx, ipId),
  ]);
}

/** POST /api/acceso/sortir: revoca la sesión y borra la cookie. */
export async function sortir(ctx: Ctx): Promise<Response> {
  const u = ctx.usuario;
  if (u) {
    await ctx.db.batch([
      ctx.db.prepare(`UPDATE sessions_auth SET revocada = 1 WHERE id = ?`).bind(u.sesionAuthId),
      anotacion(ctx.db, { id: u.id, nombre: u.nombre }, 'Sortida', u.usuario, ['monitor', u.id]),
    ]);
  }
  return json({ ok: true }, 200, { 'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
}

/** GET /api/acceso/jo */
export function jo(ctx: Ctx): Response {
  const u = requerirUsuario(ctx);
  return json({ usuari: perfil(u.id, u.nombre, u.usuario, u.rol) });
}

/**
 * POST /api/acceso/pin {actual, pin, pin2}: la propia persona cambia su PIN. Un PIN actual erróneo
 * cuenta como fallo de acceso (pausa y bloqueo, `POLITICA`); el PIN nuevo pasa las mismas reglas que
 * al activar. Se revocan las demás sesiones abiertas de la persona (la actual sigue).
 */
export async function cambiarPinRuta(ctx: Ctx, b: Cuerpo): Promise<Response> {
  const u = requerirUsuario(ctx);
  const actual = texto(b, 'actual', { max: 12 });
  const pin = texto(b, 'pin', { max: 12 });
  const pin2 = texto(b, 'pin2', { max: 12 });
  const { n, ipId } = await verificarPinPropio(ctx, u, actual, ERROR_PIN_ACTUAL);
  const e = validarPinNuevo(pin, pin2) ?? (pin === actual ? 'Eth PIN nau a d’èster diferent der actuau.' : null);
  if (e) {
    await ctx.db.batch([reiniciarContadores(ctx, u.id, n), borrarIntentoIp(ctx, ipId)]);
    throw regla(e);
  }
  const sal = salNueva();
  await ctx.db.batch([
    ctx.db.prepare(`UPDATE credencials SET pin_hash = ?, pin_salt = ?, pin_iteracions = ?, bloquejada = 0, modificat = ? WHERE monitor_id = ?`)
      .bind(await derivar(pin, sal, ctx.env.PIN_PEBRE), sal, ITERACIONES, ctx.instante, u.id),
    reiniciarContadores(ctx, u.id, n), borrarIntentoIp(ctx, ipId),
    ctx.db.prepare(`UPDATE sessions_auth SET revocada = 1 WHERE monitor_id = ? AND id <> ? AND revocada = 0`).bind(u.id, u.sesionAuthId),
    anotacion(ctx.db, { id: u.id, nombre: u.nombre }, 'PIN cambiat', u.usuario, ['monitor', u.id]),
  ]);
  return json({ ok: true, aviso: 'PIN cambiat.' });
}

/**
 * Reautenticación de la persona con sesión (cambiar su PIN; la administración, cambiar un IBAN, M3):
 * su PIN actual con la misma reserva atómica, los mismos contadores y el mismo límite por IP que al
 * entrar (un PIN erróneo cuenta como fallo de acceso). Error → 422 con `error`; bloqueo → 429.
 * Devuelve la reserva: quien llama pone los contadores a cero (`reiniciarContadores`) en su lote.
 */
export async function verificarPinPropio(ctx: Ctx, u: Usuario, actual: string, error: string): Promise<{ n: number; ipId: number }> {
  const ipId = await reservarIp(ctx);
  const cred = await credencial(ctx, u.usuario);
  if (!cred?.pinHash || !cred.pinSalt || cred.monitorId !== u.id) throw regla(error);
  const n = await reservarOBloqueo(ctx, cred);
  const v = await derivar(actual, cred.pinSalt, ctx.env.PIN_PEBRE, cred.pinIter ?? ITERACIONES);
  if (!igualConstante(v, cred.pinHash)) {
    await trasFallo(ctx, cred, n);
    throw regla(error);
  }
  return { n, ipId };
}
/** Sentencias que cierran una reautenticación correcta (contadores a cero con guarda e intento de IP fuera). */
export const cerrarReautenticacion = (ctx: Ctx, monitorId: string, r: { n: number; ipId: number }) =>
  [reiniciarContadores(ctx, monitorId, r.n), borrarIntentoIp(ctx, r.ipId)];

/**
 * POST /api/admin/monitors/:id/desblocar: la administración quita antes de tiempo el bloqueo temporal
 * (o la pausa) de una cuenta y pone sus contadores a cero. Queda en el registro (M1).
 */
export async function desbloquear(ctx: Ctx, monitorId: string): Promise<Response> {
  const u = requerirUsuario(ctx);
  if (!u.admin) throw prohibit();
  const m = await fila(ctx.db, `SELECT m.nom, c.intents, c.bloquejat_fins FROM monitors m JOIN credencials c ON c.monitor_id = m.id WHERE m.id = ?`, monitorId);
  if (!m) throw new ErrorApi(404, 'no_trobat', 'Monitor non trobat.');
  await ctx.db.batch([
    ctx.db.prepare(`UPDATE credencials SET intents = 0, bloquejada = 0, bloquejat_fins = NULL, modificat = ? WHERE monitor_id = ?`).bind(ctx.instante, monitorId),
    anotacion(ctx.db, { id: u.id, nombre: u.nombre }, 'Compde desblocat', `${String(m.nom)} · ${Number(m.intents)} intents`, ['monitor', monitorId]),
  ]);
  return json({ ok: true, aviso: 'Compde desblocat.' });
}

/**
 * Código de activación nuevo (6 cifras, 72 h, un solo uso): anula el PIN, desbloquea y revoca las
 * sesiones abiertas del monitor. Devuelve el código en claro (solo para la respuesta) y las
 * sentencias del lote (incluida la entrada del registro con `actor` y `accio`).
 */
async function emitirCodigo(ctx: Ctx, monitorId: string, nombre: string, actor: { id: string | null; nombre: string }, accio: string) {
  const codi = codigoNuevo();
  const sal = salNueva();
  const caduca = caducidadCodigo(ctx.instante, POLITICA);
  const sentencias = [
    ctx.db.prepare(`INSERT INTO credencials (monitor_id, codi_activacio_hash, codi_activacio_salt, codi_caduca, modificat) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (monitor_id) DO UPDATE SET pin_hash = NULL, pin_salt = NULL, pin_iteracions = NULL, codi_activacio_hash = excluded.codi_activacio_hash,
      codi_activacio_salt = excluded.codi_activacio_salt, codi_caduca = excluded.codi_caduca, intents = 0, bloquejada = 0, bloquejat_fins = NULL, modificat = excluded.modificat`)
      .bind(monitorId, await derivar(codi, sal, ctx.env.PIN_PEBRE), sal, caduca, ctx.instante),
    ctx.db.prepare(`UPDATE sessions_auth SET revocada = 1 WHERE monitor_id = ? AND revocada = 0`).bind(monitorId),
    anotacion(ctx.db, actor, accio, nombre, ['monitor', monitorId]),
  ];
  return { codi, caduca, sentencias };
}

/**
 * Administración: código de activación nuevo (6 cifras, 72 h, un solo uso). Anula el PIN,
 * desbloquea, revoca las sesiones abiertas del monitor y queda en el registro. El código
 * solo se devuelve en esta respuesta.
 */
export async function generarCodigo(ctx: Ctx, monitorId: string): Promise<Response> {
  const u = requerirUsuario(ctx);
  if (!u.admin) throw prohibit();
  const m = await fila(ctx.db, `SELECT id, nom, actiu FROM monitors WHERE id = ?`, monitorId);
  if (!m) throw new ErrorApi(404, 'no_trobat', 'Monitor non trobat.');
  if (Number(m.actiu) !== 1) throw invalid('Eth monitor non ei actiu.');
  const { codi, caduca, sentencias } = await emitirCodigo(ctx, monitorId, String(m.nom), { id: u.id, nombre: u.nombre }, 'Còdi d’accès generat');
  await ctx.db.batch(sentencias);
  return json({ codi, caduca });
}

/* ---------- Arrencada: primeras cuentas de administración ---------- */

/** Longitud mínima del secreto: con uno más corto la ruta no existe. */
const MIN_ARRENCADA = 32;
export const arrencadaActiva = (env: { ARRENCADA_CLAU?: string }) => (env.ARRENCADA_CLAU ?? '').length >= MIN_ARRENCADA;

/**
 * POST /api/acceso/arrencada {usuaris: string[]} con la cabecera `X-AEE-Arrencada: <ARRENCADA_CLAU>`.
 * Solo existe mientras el secreto `ARRENCADA_CLAU` está puesto (si no, 404 como cualquier ruta
 * inexistente): sirve para dar el primer código de activación a las cuentas de administración, que
 * no se puede calcular fuera de Cloudflare (lleva `PIN_PEBRE`). Mismo camino que «Còdi d’accès»
 * (hash con pebre, 72 h, un solo uso, anula el PIN y revoca sesiones); los códigos se devuelven
 * solo en esta respuesta. Secreto comparado en tiempo constante; los fallos cuentan en el límite
 * por IP como los de acceso. Exige las cabeceras CSRF habituales (las comprueba el enrutador).
 */
export async function arrencada(ctx: Ctx, b: Cuerpo): Promise<Response> {
  const secreto = ctx.env.ARRENCADA_CLAU ?? '';
  if (!arrencadaActiva(ctx.env)) throw new ErrorApi(404, 'no_trobat', 'Aguesta adreça dera API non existís.');
  const ipId = await reservarIp(ctx);
  const dada = ctx.req.headers.get('X-AEE-Arrencada') ?? '';
  // Se comparan los SHA-256 (misma longitud siempre): ni la longitud del secreto se filtra por el tiempo.
  // Un fallo ya ha quedado apuntado en el límite por IP (reserva).
  if (!igualConstante(await sha256(dada), await sha256(secreto))) throw prohibit('Clau d’arrencada incorrècta.');
  const v = b.usuaris;
  if (!Array.isArray(v) || !v.length || v.length > 5 || v.some(x => typeof x !== 'string' || x.length > 60)) throw invalid('«usuaris» non valids (1–5 usuaris).');
  const usuaris = [...new Set((v as string[]).map(normalizarUsuario))];
  const actor = { id: null, nombre: 'Arrencada' };
  const codis: { usuari: string; nom: string; codi: string; caduca: string }[] = [];
  const sentencias: D1PreparedStatement[] = [];
  for (const usuari of usuaris) {
    const m = await fila(ctx.db, `SELECT id, nom, usuari, rol, actiu FROM monitors WHERE usuari = ?`, usuari);
    // Todo o nada: un solo usuario que no sea de administración (o no exista) anula la petición.
    if (!m || Number(m.actiu) !== 1 || !esAdminRol(String(m.rol) as Rol)) throw regla(`«${usuari}» non ei un compde d’administracion actiu.`);
    const e = await emitirCodigo(ctx, String(m.id), String(m.nom), actor, 'Arrencada: còdi d’accès');
    sentencias.push(...e.sentencias);
    codis.push({ usuari, nom: String(m.nom), codi: e.codi, caduca: e.caduca });
  }
  await ctx.db.batch([...sentencias, borrarIntentoIp(ctx, ipId)]);
  return json({ codis, aviso: 'Còdis mostradi sonque un còp. Elimina eth secret ARRENCADA_CLAU ara madeish.' });
}
