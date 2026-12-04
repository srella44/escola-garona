import {
  caducidadCodigo, codigoVigente, ERROR_ACCESO, ERROR_ACTIVACION, ERROR_PIN_ACTUAL, estadoBloqueo, inicioVentanaIp,
  MENSAJE_PAUSA, minutosBloqueo, normalizarUsuario, normalizarUsuarioEscolar, POLITICA_ACCESO_ALUMNAT, POLITICA_ACCESO_PRODUCCION, sumarMinutos,
  tablaBloqueos, validarPinNuevo,
  type ContadoresAcceso, type PoliticaAcceso,
} from '@garona/acceso';
import { esDireccion, type RolDocente } from '@garona/reglas-escenarios';
import { anotacion, fila } from './db';
import { codigoNuevo, derivar, hmac, igualConstante, ITERACIONES, salNueva, sha256, tokenNuevo } from './cripto';
import { ErrorApi, invalid, json, noAutenticat, prohibit, regla, texto, type Cuerpo } from './http';
import type { Ctx, Env, Usuario } from './tipos';

/*
 * Acceso del profesorado: usuario + PIN de 4 cifras, el mismo sistema que la AEE (ADR 0005, 0008 y 0009).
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
 * - Sesión: cookie `__Host-scenaris` (HttpOnly, Secure, SameSite=Lax), token de 32 bytes, en D1 solo su SHA-256.
 */

export const POLITICA = POLITICA_ACCESO_PRODUCCION;
export const COOKIE = '__Host-scenaris';
/** Caducidad fija de la sesión: dirección y administración 12 h; el profesorado entra desde su móvil (30 días). */
const HORAS_SESION = { direccion: 12, mestre: 24 * 30 };
/** El profesorado pierde además la sesión tras 14 días sin usarla (caducidad deslizante). */
const DIAS_INACTIVIDAD = 14;
/** `darrer_us` se actualiza como mucho una vez por hora (una escritura por hora y sesión, no por petición). */
const MIN_ACTUALIZAR_USO = 60;
/** Contadores de usuarios sin credencial: se olvidan 24 h después del último fallo o del final del bloqueo. */
const HORAS_FANTASMA = 24;
/** Probabilidad de la purga oportunista en un fallo (siempre en un acierto). */
const PROB_PURGA = 0.02;

/* ---------- Secretos: sin ellos, nada (B1) ---------- */

/** Los dos secretos están puestos. Si falta alguno, la API no hace nada (falla cerrada). */
export function secretosListos(env: Pick<Env, 'PIN_PEBRE' | 'IP_CLAU'>): boolean {
  const lleno = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
  return lleno(env.PIN_PEBRE) && lleno(env.IP_CLAU);
}

/* ---------- Petición: cookie, CSRF ---------- */

export function tokenDeCookie(req: Request, nombre = COOKIE): string | null {
  const c = req.headers.get('Cookie') ?? '';
  for (const parte of c.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nombre) return v.join('=') || null;
  }
  return null;
}

/**
 * Peticiones que cambian datos: solo con la cabecera `X-Scenaris: 1` (un formulario de otra web no
 * puede ponerla sin preflight CORS), `Content-Type: application/json` y `Origin` del propio sitio.
 */
export function comprobarCsrf(ctx: Ctx) {
  const r = ctx.req;
  const origenes = [ctx.url.origin, ...(ctx.env.ORIGENS ?? '').split(',').map(x => x.trim()).filter(Boolean)];
  const origen = r.headers.get('Origin');
  const tipo = (r.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
  if (r.headers.get('X-Scenaris') !== '1' || tipo !== 'application/json' || !origen || !origenes.includes(origen)) {
    throw new ErrorApi(403, 'csrf', 'Peticion non permetuda.');
  }
}

/**
 * Sesión válida: no revocada, sin caducar (12 h dirección, 30 días profesorado), de un docente activo y
 * usada en los últimos 14 días. El último uso se apunta como mucho una vez por hora.
 */
export async function usuarioDeSesion(ctx: Ctx): Promise<Usuario | null> {
  const token = tokenDeCookie(ctx.req);
  if (!token || token.length > 100) return null;
  const r = await fila(ctx.db,
    `SELECT a.id AS sid, coalesce(a.darrer_us, a.creat) AS us, d.id, d.nom, d.usuari, d.rol FROM sessions_auth a JOIN docents d ON d.id = a.docent_id
     WHERE a.token_hash = ? AND a.revocada = 0 AND a.caduca > ? AND coalesce(a.darrer_us, a.creat) > ? AND d.actiu = 1`,
    await sha256(token), ctx.instante, sumarMinutos(ctx.instante, -DIAS_INACTIVIDAD * 24 * 60));
  if (!r) return null;
  if (String(r.us) < sumarMinutos(ctx.instante, -MIN_ACTUALIZAR_USO)) {
    await ctx.db.prepare(`UPDATE sessions_auth SET darrer_us = ? WHERE id = ?`).bind(ctx.instante, String(r.sid)).run();
  }
  return { id: String(r.id), nombre: String(r.nom), usuario: String(r.usuari), rol: String(r.rol) as RolDocente, sesionAuthId: String(r.sid) };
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
 * Límite global: como mucho `maxPeticionesMinuto` peticiones de acceso (profesorado y alumnado) por IP (o /64) y minuto.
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
export async function reservarIp(ctx: Ctx): Promise<number> {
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
export const borrarIntentoIp = (ctx: Ctx, id: number) => ctx.db.prepare(`DELETE FROM intents_ip WHERE id = ?`).bind(id);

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
function casoBloqueo(n: string, instante: string, politica: PoliticaAcceso = POLITICA): { sql: string; p: string[] } {
  const t = tablaBloqueos(politica);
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
async function reservarCredencial(ctx: Ctx, docenteId: string): Promise<number | null> {
  const k = casoBloqueo('intents + 1', ctx.instante);
  const r = await ctx.db.prepare(`UPDATE credencials SET intents = intents + 1, bloquejat_fins = ${k.sql}, modificat = ?
    WHERE docent_id = ? AND bloquejada = 0 AND (bloquejat_fins IS NULL OR bloquejat_fins <= ?) RETURNING intents`)
    .bind(...k.p, ctx.instante, docenteId, ctx.instante).first<{ intents: number }>();
  return r ? Number(r.intents) : null;
}

/**
 * Acierto: contadores a cero SOLO si siguen como los dejó la reserva propia (nadie más ha fallado
 * entre medias); si no, solo se devuelve el intento propio (los fallos y el bloqueo de los demás quedan).
 */
const reiniciarContadores = (ctx: Ctx, docenteId: string, n: number) => ctx.db.prepare(`UPDATE credencials SET
    bloquejat_fins = CASE WHEN intents = ? THEN NULL ELSE bloquejat_fins END,
    intents = CASE WHEN intents = ? THEN 0 ELSE max(intents - 1, 0) END, modificat = ?
  WHERE docent_id = ?`).bind(n, n, ctx.instante, docenteId);

/** 429 con el mensaje del bloqueo vigente (leído después de no poder reservar). */
async function errorBloqueo(ctx: Ctx, tabla: 'credencials' | 'intents_usuari', columna: string, clave: string, mensaje?: string): Promise<ErrorApi> {
  const r = await fila(ctx.db, `SELECT bloquejada, bloquejat_fins FROM ${tabla} WHERE ${columna} = ?`, clave);
  const b = estadoBloqueo({ bloqueado: Number(r?.bloquejada ?? 0) === 1, bloqueadoHasta: r?.bloquejat_fins ? String(r.bloquejat_fins) : null }, ctx.instante);
  return massaIntents(mensaje ?? (b.bloqueado ? b.mensaje : MENSAJE_PAUSA));
}

/** Tras un fallo ya contado (por la reserva): registro si el bloqueo es largo y, a veces, purga. */
async function trasFallo(ctx: Ctx, cred: { docenteId: string; usuario: string } | null, n: number) {
  const m = minutosBloqueo(n, POLITICA);
  if (cred && m !== null && m >= 60) {
    await anotacion(ctx.db, { id: null, nombre: 'Automatic' }, 'Compde blocat', `${cred.usuario} · ${n} intents · ${m >= 60 ? `${m / 60} h` : `${m} min`}`, ['docent', cred.docenteId]).run();
  }
  if (ctx.azar() < PROB_PURGA) await purgarAcceso(ctx);
}

/* ---------- Credenciales ---------- */

interface Cred {
  docenteId: string; nombre: string; usuario: string; rol: RolDocente;
  pinHash: string | null; pinSalt: string | null; pinIter: number | null;
  codiHash: string | null; codiSalt: string | null; codiCaduca: string | null;
  contadores: ContadoresAcceso;
}
async function credencial(ctx: Ctx, usuari: string): Promise<Cred | null> {
  const r = await fila(ctx.db,
    `SELECT m.id, m.nom, m.usuari, m.rol, c.* FROM docents m JOIN credencials c ON c.docent_id = m.id WHERE m.usuari = ? AND m.actiu = 1`,
    normalizarUsuario(usuari));
  if (!r) return null;
  const sn = (v: unknown) => (v === null || v === undefined ? null : String(v));
  return {
    docenteId: String(r.id), nombre: String(r.nom), usuario: String(r.usuari), rol: String(r.rol) as RolDocente,
    pinHash: sn(r.pin_hash), pinSalt: sn(r.pin_salt), pinIter: r.pin_iteracions === null ? null : Number(r.pin_iteracions),
    codiHash: sn(r.codi_activacio_hash), codiSalt: sn(r.codi_activacio_salt), codiCaduca: sn(r.codi_caduca),
    contadores: { intentos: Number(r.intents), bloqueado: Number(r.bloquejada) === 1, bloqueadoHasta: sn(r.bloquejat_fins) },
  };
}

/** Reserva en la cuenta o 429 (sin derivar nada) si está bloqueada. */
async function reservarOBloqueo(ctx: Ctx, cred: Cred): Promise<number> {
  const n = await reservarCredencial(ctx, cred.docenteId);
  if (n === null) throw await errorBloqueo(ctx, 'credencials', 'docent_id', cred.docenteId);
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
async function reservarFantasma(ctx: Ctx, clave: string, politica: PoliticaAcceso = POLITICA): Promise<number | null> {
  const caduca = sumarMinutos(ctx.instante, -HORAS_FANTASMA * 60);
  const k = casoBloqueo('intents + 1', ctx.instante, politica);
  const m1 = minutosBloqueo(1, politica);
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
  const horas = esDireccion(cred) ? HORAS_SESION.direccion : HORAS_SESION.mestre;
  const caduca = sumarMinutos(ctx.instante, horas * 60);
  await ctx.db.batch([
    ...previas,
    ctx.db.prepare(`INSERT INTO sessions_auth (id, token_hash, docent_id, creat, caduca, darrer_us) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(ctx.uuid(), await sha256(token), cred.docenteId, ctx.instante, caduca, ctx.instante),
    ctx.db.prepare(`DELETE FROM sessions_auth WHERE caduca < ?`).bind(sumarMinutos(ctx.instante, -7 * 24 * 60)),
    ...purga(ctx),
    anotacion(ctx.db, { id: cred.docenteId, nombre: cred.nombre }, accio, cred.usuario, ['docent', cred.docenteId]),
  ]);
  const cookie = `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${horas * 3600}`;
  return json({ usuari: perfil(cred.docenteId, cred.nombre, cred.usuario, cred.rol) }, 200, { 'Set-Cookie': cookie });
}

export function perfil(id: string, nombre: string, usuario: string, rol: RolDocente) {
  return { id, nombre, usuario, rol };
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
  return abrirSesion(ctx, cred, 'Accès', [reiniciarContadores(ctx, cred.docenteId, n), borrarIntentoIp(ctx, ipId)]);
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
    await ctx.db.batch([reiniciarContadores(ctx, cred.docenteId, n), borrarIntentoIp(ctx, ipId)]);
    throw regla(e);
  }
  const sal = salNueva();
  const hash = await derivar(pin, sal, ctx.env.PIN_PEBRE);
  return abrirSesion(ctx, cred, 'Prumèr accès', [
    // Un solo uso: si otra petición ya consumió el código, la guarda falla y no se abre nada.
    ctx.db.prepare(`SELECT json(CASE WHEN codi_activacio_hash = ? THEN '1' ELSE 'usat' END) FROM credencials WHERE docent_id = ?`).bind(cred.codiHash, cred.docenteId),
    ctx.db.prepare(`UPDATE credencials SET pin_hash = ?, pin_salt = ?, pin_iteracions = ?, codi_activacio_hash = NULL, codi_activacio_salt = NULL,
      codi_caduca = NULL, bloquejada = 0, modificat = ? WHERE docent_id = ?`)
      .bind(hash, sal, ITERACIONES, ctx.instante, cred.docenteId),
    reiniciarContadores(ctx, cred.docenteId, n), borrarIntentoIp(ctx, ipId),
  ]);
}

/** POST /api/acceso/sortir: revoca la sesión y borra la cookie. */
export async function sortir(ctx: Ctx): Promise<Response> {
  const u = ctx.usuario;
  if (u) {
    await ctx.db.batch([
      ctx.db.prepare(`UPDATE sessions_auth SET revocada = 1 WHERE id = ?`).bind(u.sesionAuthId),
      anotacion(ctx.db, { id: u.id, nombre: u.nombre }, 'Sortida', u.usuario, ['docent', u.id]),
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
    ctx.db.prepare(`UPDATE credencials SET pin_hash = ?, pin_salt = ?, pin_iteracions = ?, bloquejada = 0, modificat = ? WHERE docent_id = ?`)
      .bind(await derivar(pin, sal, ctx.env.PIN_PEBRE), sal, ITERACIONES, ctx.instante, u.id),
    reiniciarContadores(ctx, u.id, n), borrarIntentoIp(ctx, ipId),
    ctx.db.prepare(`UPDATE sessions_auth SET revocada = 1 WHERE docent_id = ? AND id <> ? AND revocada = 0`).bind(u.id, u.sesionAuthId),
    anotacion(ctx.db, { id: u.id, nombre: u.nombre }, 'PIN cambiat', u.usuario, ['docent', u.id]),
  ]);
  return json({ ok: true, aviso: 'PIN cambiat.' });
}

/**
 * Reautenticación de la persona con sesión (cambiar su PIN):
 * su PIN actual con la misma reserva atómica, los mismos contadores y el mismo límite por IP que al
 * entrar (un PIN erróneo cuenta como fallo de acceso). Error → 422 con `error`; bloqueo → 429.
 * Devuelve la reserva: quien llama pone los contadores a cero (`reiniciarContadores`) en su lote.
 */
export async function verificarPinPropio(ctx: Ctx, u: Usuario, actual: string, error: string): Promise<{ n: number; ipId: number }> {
  const ipId = await reservarIp(ctx);
  const cred = await credencial(ctx, u.usuario);
  if (!cred?.pinHash || !cred.pinSalt || cred.docenteId !== u.id) throw regla(error);
  const n = await reservarOBloqueo(ctx, cred);
  const v = await derivar(actual, cred.pinSalt, ctx.env.PIN_PEBRE, cred.pinIter ?? ITERACIONES);
  if (!igualConstante(v, cred.pinHash)) {
    await trasFallo(ctx, cred, n);
    throw regla(error);
  }
  return { n, ipId };
}
/** Sentencias que cierran una reautenticación correcta (contadores a cero con guarda e intento de IP fuera). */
export const cerrarReautenticacion = (ctx: Ctx, docenteId: string, r: { n: number; ipId: number }) =>
  [reiniciarContadores(ctx, docenteId, r.n), borrarIntentoIp(ctx, r.ipId)];

/**
 * POST /api/admin/docents/:id/desblocar: la administración quita antes de tiempo el bloqueo temporal
 * (o la pausa) de una cuenta y pone sus contadores a cero. Queda en el registro (M1).
 */
export async function desbloquear(ctx: Ctx, docenteId: string): Promise<Response> {
  const u = requerirUsuario(ctx);
  if (u.rol !== 'admin') throw prohibit('Sonque era administracion gestione es compdes.');
  const m = await fila(ctx.db, `SELECT m.nom, c.intents, c.bloquejat_fins FROM docents m JOIN credencials c ON c.docent_id = m.id WHERE m.id = ?`, docenteId);
  if (!m) throw new ErrorApi(404, 'no_trobat', 'Docent non trobat.');
  await ctx.db.batch([
    ctx.db.prepare(`UPDATE credencials SET intents = 0, bloquejada = 0, bloquejat_fins = NULL, modificat = ? WHERE docent_id = ?`).bind(ctx.instante, docenteId),
    anotacion(ctx.db, { id: u.id, nombre: u.nombre }, 'Compde desblocat', `${String(m.nom)} · ${Number(m.intents)} intents`, ['docent', docenteId]),
  ]);
  return json({ ok: true, aviso: 'Compde desblocat.' });
}

/**
 * Código de activación nuevo (6 cifras, 72 h, un solo uso): anula el PIN, desbloquea y revoca las
 * sesiones abiertas del docente. Devuelve el código en claro (solo para la respuesta) y las
 * sentencias del lote (también revoca la clave de enlace con Tutoria; incluida la entrada del registro con `actor` y `accio`).
 */
export async function emitirCodigo(ctx: Ctx, docenteId: string, nombre: string, actor: { id: string | null; nombre: string }, accio: string) {
  const codi = codigoNuevo();
  const sal = salNueva();
  const caduca = caducidadCodigo(ctx.instante, POLITICA);
  const sentencias = [
    ctx.db.prepare(`INSERT INTO credencials (docent_id, codi_activacio_hash, codi_activacio_salt, codi_caduca, modificat) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (docent_id) DO UPDATE SET pin_hash = NULL, pin_salt = NULL, pin_iteracions = NULL, codi_activacio_hash = excluded.codi_activacio_hash,
      codi_activacio_salt = excluded.codi_activacio_salt, codi_caduca = excluded.codi_caduca, intents = 0, bloquejada = 0, bloquejat_fins = NULL, modificat = excluded.modificat`)
      .bind(docenteId, await derivar(codi, sal, ctx.env.PIN_PEBRE), sal, caduca, ctx.instante),
    ctx.db.prepare(`UPDATE sessions_auth SET revocada = 1 WHERE docent_id = ? AND revocada = 0`).bind(docenteId),
    // La clave de enlace con Tutoria (ADR 0022) también cae: la cuenta vuelve a empezar.
    ctx.db.prepare(`UPDATE claus_enllac SET revocada = ? WHERE docent_id = ? AND revocada IS NULL`).bind(ctx.instante, docenteId),
    anotacion(ctx.db, actor, accio, nombre, ['docent', docenteId]),
  ];
  return { codi, caduca, sentencias };
}

/**
 * Administración: código de activación nuevo (6 cifras, 72 h, un solo uso). Anula el PIN,
 * desbloquea, revoca las sesiones abiertas del docente y queda en el registro. El código
 * solo se devuelve en esta respuesta.
 */
export async function generarCodigo(ctx: Ctx, docenteId: string): Promise<Response> {
  const u = requerirUsuario(ctx);
  if (u.rol !== 'admin') throw prohibit('Sonque era administracion gestione es compdes.');
  const m = await fila(ctx.db, `SELECT id, nom, actiu FROM docents WHERE id = ?`, docenteId);
  if (!m) throw new ErrorApi(404, 'no_trobat', 'Docent non trobat.');
  if (Number(m.actiu) !== 1) throw invalid('Eth docent non ei actiu.');
  const { codi, caduca, sentencias } = await emitirCodigo(ctx, docenteId, String(m.nom), { id: u.id, nombre: u.nombre }, 'Còdi d’accès generat');
  await ctx.db.batch(sentencias);
  return json({ codi, caduca });
}

/* ---------- Arrencada: primeras cuentas de administración ---------- */

/** Longitud mínima del secreto: con uno más corto la ruta no existe. */
const MIN_ARRENCADA = 32;
export const arrencadaActiva = (env: { ARRENCADA_CLAU?: string }) => (env.ARRENCADA_CLAU ?? '').length >= MIN_ARRENCADA;

/**
 * POST /api/acceso/arrencada {usuaris: string[]} con la cabecera `X-Scenaris-Arrencada: <ARRENCADA_CLAU>`.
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
  const dada = ctx.req.headers.get('X-Scenaris-Arrencada') ?? '';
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
    const m = await fila(ctx.db, `SELECT id, nom, usuari, rol, actiu FROM docents WHERE usuari = ?`, usuari);
    // Todo o nada: un solo usuario que no sea de administración (o no exista) anula la petición.
    if (!m || Number(m.actiu) !== 1 || String(m.rol) !== 'admin') throw regla(`«${usuari}» non ei un compde d’administracion actiu.`);
    const e = await emitirCodigo(ctx, String(m.id), String(m.nom), actor, 'Arrencada: còdi d’accès');
    sentencias.push(...e.sentencias);
    codis.push({ usuari, nom: String(m.nom), codi: e.codi, caduca: e.caduca });
  }
  await ctx.db.batch([...sentencias, borrarIntentoIp(ctx, ipId)]);
  return json({ codis, aviso: 'Còdis mostradi sonque un còp. Elimina eth secret ARRENCADA_CLAU ara madeish.' });
}

/* ---------- Alumnado: web de elección (ADR 0004 y 0009) ---------- */

/*
 * El alumnado de 4au a 6au entra solo con su usuario escolar (sin contraseña, riesgo aceptado en el
 * ADR 0004). Mitigaciones: la web solo existe mientras la dirección tiene un turno abierto (si no, ni se
 * mira el usuario); límite por IP y por usuario con la misma reserva atómica que el profesorado
 * (`POLITICA_ACCESO_ALUMNAT`: pausa de 5 min al 5.º fallo y el doble después); sesión corta (30 min) en
 * otra cookie; datos mínimos; cada elección queda con su hora en el registro.
 */
export const COOKIE_ALUMNE = '__Host-scenaris-alumne';
const MIN_SESION_ALUMNE = 30;
export const ERROR_ALUMNE = 'Er usatgèr non ei corrècte. Revisa-lo e torna-i.';
export const MENSAJE_BLOQUEO_ALUMNE = 'Massa intents. Demana ajuda ath tòn tutor.';
export const MENSAJE_WEB_BARRADA = 'Ara era web der alumnat ei barrada. Quan era direccion la dubrisque, poderàs triar.';

/** ¿Hay algún turno abierto al alumnado en el curso actual (trimestre no barrado)? */
export async function webAlumnatOberta(ctx: Ctx): Promise<boolean> {
  const r = await fila(ctx.db, `SELECT 1 AS x FROM torns t JOIN trimestres tr ON tr.id = t.trimestre_id JOIN cursos c ON c.id = tr.curs_id
    WHERE t.obert_alumnat = 1 AND tr.estat = 'Obèrt' AND c.estat = 'Actiu' LIMIT 1`);
  return !!r;
}

/** Sesión de alumno válida (no revocada, sin caducar, alumno activo). */
export async function alumnoDeSesion(ctx: Ctx): Promise<{ id: string; sesionId: string } | null> {
  const token = tokenDeCookie(ctx.req, COOKIE_ALUMNE);
  if (!token || token.length > 100) return null;
  const r = await fila(ctx.db, `SELECT s.id AS sid, a.id FROM sessions_alumne s JOIN alumnes a ON a.id = s.alumne_id
    WHERE s.token_hash = ? AND s.revocada = 0 AND s.caduca > ? AND a.actiu = 1`, await sha256(token), ctx.instante);
  return r ? { id: String(r.id), sesionId: String(r.sid) } : null;
}

/** POST /api/alumnat/entrar {usuari}: usuario escolar (sin dominio, mayúsculas ni acentos). */
export async function entrarAlumno(ctx: Ctx, b: Cuerpo): Promise<Response> {
  const usuari = normalizarUsuarioEscolar(texto(b, 'usuari', { max: 120 }));
  if (!usuari) throw invalid(ERROR_ALUMNE);
  // Web cerrada: ni se mira el usuario ni cuenta como intento.
  if (!await webAlumnatOberta(ctx)) throw new ErrorApi(403, 'web_barrada', MENSAJE_WEB_BARRADA);
  const ipId = await reservarIp(ctx);
  const clave = await claveUsuario(ctx, `alumne:${usuari}`);
  const n = await reservarFantasma(ctx, clave, POLITICA_ACCESO_ALUMNAT);
  if (n === null) throw await errorBloqueo(ctx, 'intents_usuari', 'usuari_hmac', clave, MENSAJE_BLOQUEO_ALUMNE);
  const a = await fila(ctx.db, `SELECT a.id, a.nom FROM alumnes a JOIN matricules m ON m.alumne_id = a.id JOIN cursos c ON c.id = m.curs_id AND c.estat = 'Actiu'
    WHERE a.usuari = ? AND a.actiu = 1`, usuari);
  if (!a) {
    await trasFallo(ctx, null, n);
    const bloqueo = minutosBloqueo(n, POLITICA_ACCESO_ALUMNAT);
    throw bloqueo !== null ? massaIntents(MENSAJE_BLOQUEO_ALUMNE) : new ErrorApi(401, 'acces', ERROR_ALUMNE);
  }
  const token = tokenNuevo();
  await ctx.db.batch([
    ctx.db.prepare(`UPDATE intents_usuari SET bloquejat_fins = CASE WHEN intents = ? THEN NULL ELSE bloquejat_fins END,
      intents = CASE WHEN intents = ? THEN 0 ELSE max(intents - 1, 0) END, modificat = ? WHERE usuari_hmac = ?`).bind(n, n, ctx.instante, clave),
    borrarIntentoIp(ctx, ipId),
    ctx.db.prepare(`INSERT INTO sessions_alumne (id, token_hash, alumne_id, creat, caduca) VALUES (?, ?, ?, ?, ?)`)
      .bind(ctx.uuid(), await sha256(token), String(a.id), ctx.instante, sumarMinutos(ctx.instante, MIN_SESION_ALUMNE)),
    ctx.db.prepare(`DELETE FROM sessions_alumne WHERE caduca < ?`).bind(sumarMinutos(ctx.instante, -24 * 60)),
  ]);
  const cookie = `${COOKIE_ALUMNE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${MIN_SESION_ALUMNE * 60}`;
  return json({ ok: true }, 200, { 'Set-Cookie': cookie });
}

/** POST /api/alumnat/sortir */
export async function salirAlumno(ctx: Ctx): Promise<Response> {
  if (ctx.alumno) await ctx.db.prepare(`UPDATE sessions_alumne SET revocada = 1 WHERE id = ?`).bind(ctx.alumno.sesionId).run();
  return json({ ok: true }, 200, { 'Set-Cookie': `${COOKIE_ALUMNE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` });
}
