import {
  aplicarIntento, caducidadCodigo, codigoVigente, ERROR_ACCESO, ERROR_ACTIVACION, ERROR_PIN_ACTUAL, esAdminRol, esMonitorQueImparte, estadoBloqueo, inicioVentanaIp,
  ipBloqueada, normalizarUsuario, POLITICA_ACCESO_PRODUCCION, sumarMinutos, validarPinNuevo, type ContadoresAcceso, type Rol,
} from '@garona/reglas-aee';
import { fila, filas } from './carga';
import { codigoNuevo, derivar, hmac, igualConstante, ITERACIONES, salNueva, sha256, tokenNuevo } from './cripto';
import { anotacion } from './guardar';
import { ErrorApi, invalid, json, noAutenticat, prohibit, regla, texto, type Cuerpo } from './http';
import type { Ctx, Usuario } from './tipos';

/*
 * Acceso de monitores y administración: usuario + PIN de 4 cifras (ADR 0005).
 * - Sin lista pública de usuarios; el mismo error para usuario inexistente, sin activar o PIN erróneo.
 * - PBKDF2-SHA256 (100 000 iteraciones, sal de 16 bytes, «pebre» secreto), comparación en tiempo constante.
 * - Política (`POLITICA_ACCESO_PRODUCCION`, decisiones del paquete de reglas): pausa de 1 min cada
 *   3 fallos, bloqueo al 10.º hasta un código nuevo; los códigos de activación erróneos también cuentan;
 *   20 fallos por IP en 15 min → rechazo sin mirar el PIN (IP guardada como HMAC).
 * - Sesión: cookie `__Host-aee` (HttpOnly, Secure, SameSite=Lax), token de 32 bytes, en D1 solo su SHA-256.
 */

export const POLITICA = POLITICA_ACCESO_PRODUCCION;
export const COOKIE = '__Host-aee';
/** Caducidad fija de la sesión: la administración maneja dinero e IBAN; los monitores entran desde el móvil. */
const HORAS_SESION = { admin: 12, monitor: 24 * 30 };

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

export async function usuarioDeSesion(ctx: Ctx): Promise<Usuario | null> {
  const token = tokenDeCookie(ctx.req);
  if (!token || token.length > 100) return null;
  const r = await fila(ctx.db,
    `SELECT a.id AS sid, m.id, m.nom, m.usuari, m.rol FROM sessions_auth a JOIN monitors m ON m.id = a.monitor_id
     WHERE a.token_hash = ? AND a.revocada = 0 AND a.caduca > ? AND m.actiu = 1`, await sha256(token), ctx.instante);
  if (!r) return null;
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

/* ---------- Intentos por IP ---------- */

async function claveIp(ctx: Ctx): Promise<string> {
  const ip = ctx.req.headers.get('CF-Connecting-IP') ?? ctx.req.headers.get('X-Forwarded-For')?.split(',')[0].trim() ?? 'desconeguda';
  if (!ctx.env.IP_CLAU) throw new Error('Manca eth secret IP_CLAU.');
  return hmac(ctx.env.IP_CLAU, ip);
}
async function comprobarIp(ctx: Ctx, ip: string) {
  const fallos = await filas(ctx.db, `SELECT at FROM intents_ip WHERE ip = ? AND at > ?`, ip, inicioVentanaIp(ctx.instante, POLITICA));
  if (ipBloqueada(fallos.map(f => String(f.at)), ctx.instante, POLITICA)) throw massaIntents('Massa intents. Torna-i a ensajar en quauqui minuts.');
}
const falloIp = (ctx: Ctx, ip: string) => [
  ctx.db.prepare(`INSERT INTO intents_ip (ip, at) VALUES (?, ?)`).bind(ip, ctx.instante),
  ctx.db.prepare(`DELETE FROM intents_ip WHERE at < ?`).bind(sumarMinutos(ctx.instante, -24 * 60)),
];
const massaIntents = (m: string) => new ErrorApi(429, 'massa_intents', m);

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

/**
 * Cuenta un fallo con la decisión del paquete (`aplicarIntento`). Escritura optimista sobre el
 * contador leído: si otra petición lo cambió a la vez, se vuelve a leer (ningún fallo se pierde).
 */
async function contarFallo(ctx: Ctx, cred: Cred, ip: string) {
  let c = cred.contadores;
  for (let i = 0; i < 5; i++) {
    const n = aplicarIntento(c, false, ctx.instante, POLITICA);
    const [up] = await ctx.db.batch([
      ctx.db.prepare(`UPDATE credencials SET intents = ?, bloquejada = ?, bloquejat_fins = ?, modificat = ? WHERE monitor_id = ? AND intents = ?`)
        .bind(n.intentos, n.bloqueado ? 1 : 0, n.bloqueadoHasta, ctx.instante, cred.monitorId, c.intentos),
      ...(i === 0 ? falloIp(ctx, ip) : []),
    ]);
    if ((up.meta.changes ?? 0) > 0) {
      if (n.bloqueado && !c.bloqueado) await anotacion(ctx.db, { id: null, nombre: 'Automatic' }, 'Compde blocat', `${cred.usuario} · ${n.intentos} intents`, ['monitor', cred.monitorId]).run();
      return;
    }
    const otra = await credencial(ctx, cred.usuario);
    if (!otra) return;
    c = otra.contadores;
  }
}

/*
 * Usuarios sin credencial (inexistentes, inactivos o sin código): sus intentos también cuentan,
 * en `intents_usuari`, con la clave HMAC del usuario normalizado (nunca en claro). Así la pausa
 * y el bloqueo dicen lo mismo exista o no el usuario (ADR 0005, fase 4).
 */
async function claveUsuario(ctx: Ctx, usuari: string): Promise<string> {
  if (!ctx.env.IP_CLAU) throw new Error('Manca eth secret IP_CLAU.');
  return hmac(ctx.env.IP_CLAU, `usuari:${normalizarUsuario(usuari)}`);
}
async function contadoresFantasma(ctx: Ctx, clave: string): Promise<ContadoresAcceso> {
  const r = await fila(ctx.db, `SELECT intents, bloquejada, bloquejat_fins FROM intents_usuari WHERE usuari_hmac = ?`, clave);
  return r ? { intentos: Number(r.intents), bloqueado: Number(r.bloquejada) === 1, bloqueadoHasta: r.bloquejat_fins === null ? null : String(r.bloquejat_fins) }
    : { intentos: 0, bloqueado: false, bloqueadoHasta: null };
}
/** Mismo cálculo que `contarFallo`, sobre los contadores «fantasma» (escritura optimista). */
async function contarFalloFantasma(ctx: Ctx, clave: string, c0: ContadoresAcceso, ip: string) {
  let c = c0;
  for (let i = 0; i < 5; i++) {
    const n = aplicarIntento(c, false, ctx.instante, POLITICA);
    const [up] = await ctx.db.batch([
      ctx.db.prepare(`INSERT INTO intents_usuari (usuari_hmac, intents, bloquejada, bloquejat_fins, modificat) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (usuari_hmac) DO UPDATE SET intents = excluded.intents, bloquejada = excluded.bloquejada, bloquejat_fins = excluded.bloquejat_fins,
        modificat = excluded.modificat WHERE intents_usuari.intents = ?`)
        .bind(clave, n.intentos, n.bloqueado ? 1 : 0, n.bloqueadoHasta, ctx.instante, c.intentos),
      ...(i === 0 ? falloIp(ctx, ip) : []),
    ]);
    if ((up.meta.changes ?? 0) > 0) return;
    c = await contadoresFantasma(ctx, clave);
  }
}

/** Usuario sin credencial: mismo trabajo (una derivación), mismos contadores y mismos mensajes que uno real. */
async function intentoFantasma(ctx: Ctx, usuari: string, secreto: string, ip: string, error: string): Promise<never> {
  const clave = await claveUsuario(ctx, usuari);
  const c = await contadoresFantasma(ctx, clave);
  const bloqueo = estadoBloqueo(c, ctx.instante);
  if (bloqueo.bloqueado) {
    await ctx.db.batch(falloIp(ctx, ip));
    throw massaIntents(bloqueo.mensaje);
  }
  await derivar(secreto, salNueva(), ctx.env.PIN_PEBRE);
  await contarFalloFantasma(ctx, clave, c, ip);
  throw new ErrorApi(401, 'acces', error);
}

/** Sesión nueva: cookie + fila en sessions_auth (solo el hash del token). */
async function abrirSesion(ctx: Ctx, cred: Cred, accio: string, previas: D1PreparedStatement[]): Promise<Response> {
  const token = tokenNuevo();
  const horas = esAdminRol(cred.rol) ? HORAS_SESION.admin : HORAS_SESION.monitor;
  const caduca = sumarMinutos(ctx.instante, horas * 60);
  await ctx.db.batch([
    ...previas,
    ctx.db.prepare(`INSERT INTO sessions_auth (id, token_hash, monitor_id, creat, caduca) VALUES (?, ?, ?, ?, ?)`)
      .bind(ctx.uuid(), await sha256(token), cred.monitorId, ctx.instante, caduca),
    ctx.db.prepare(`DELETE FROM sessions_auth WHERE caduca < ?`).bind(sumarMinutos(ctx.instante, -7 * 24 * 60)),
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
  const ip = await claveIp(ctx);
  await comprobarIp(ctx, ip);
  const cred = await credencial(ctx, usuari);
  // Mismo trabajo, mismos contadores y mismo error que con un PIN erróneo: no se distingue si el usuario existe.
  if (!cred) return intentoFantasma(ctx, usuari, pin, ip, ERROR_ACCESO);
  const bloqueo = estadoBloqueo(cred.contadores, ctx.instante);
  if (bloqueo.bloqueado) {
    await ctx.db.batch(falloIp(ctx, ip));
    throw massaIntents(bloqueo.mensaje);
  }
  const v = await derivar(pin, cred.pinSalt ?? salNueva(), ctx.env.PIN_PEBRE, cred.pinIter ?? ITERACIONES);
  if (!cred.pinHash || !igualConstante(v, cred.pinHash)) {
    // Sin PIN (código pendiente) también cuenta: si no, el mensaje de pausa delataría la cuenta.
    await contarFallo(ctx, cred, ip);
    throw new ErrorApi(401, 'acces', ERROR_ACCESO);
  }
  const ok = aplicarIntento(cred.contadores, true, ctx.instante, POLITICA);
  return abrirSesion(ctx, cred, 'Accès', [
    ctx.db.prepare(`UPDATE credencials SET intents = ?, bloquejada = ?, bloquejat_fins = ?, modificat = ? WHERE monitor_id = ?`)
      .bind(ok.intentos, 0, ok.bloqueadoHasta, ctx.instante, cred.monitorId),
  ]);
}

/** POST /api/acceso/activar {usuari, codi, pin, pin2}: código de un solo uso + PIN nuevo (dos veces). */
export async function activar(ctx: Ctx, b: Cuerpo): Promise<Response> {
  const usuari = texto(b, 'usuari', { max: 60 });
  const codi = texto(b, 'codi', { max: 12 }).trim();
  const pin = texto(b, 'pin', { max: 12 });
  const pin2 = texto(b, 'pin2', { max: 12 });
  const ip = await claveIp(ctx);
  await comprobarIp(ctx, ip);
  const cred = await credencial(ctx, usuari);
  if (!cred) return intentoFantasma(ctx, usuari, codi, ip, ERROR_ACTIVACION);
  const bloqueo = estadoBloqueo(cred.contadores, ctx.instante);
  if (bloqueo.bloqueado) {
    await ctx.db.batch(falloIp(ctx, ip));
    throw massaIntents(bloqueo.mensaje);
  }
  const vigente = codigoVigente({ codigoActivacion: cred.codiHash, codigoCaduca: cred.codiCaduca }, ctx.instante);
  const v = await derivar(codi, cred.codiSalt ?? salNueva(), ctx.env.PIN_PEBRE);
  if (!vigente || !cred.codiHash || !igualConstante(v, cred.codiHash)) {
    // Los códigos erróneos también cuentan para el bloqueo del usuario (ADR 0005).
    await contarFallo(ctx, cred, ip);
    throw new ErrorApi(401, 'acces', ERROR_ACTIVACION);
  }
  const e = validarPinNuevo(pin, pin2);
  if (e) throw regla(e);
  const sal = salNueva();
  const hash = await derivar(pin, sal, ctx.env.PIN_PEBRE);
  return abrirSesion(ctx, cred, 'Prumèr accès', [
    // Un solo uso: si otra petición ya consumió el código, la guarda falla y no se abre nada.
    ctx.db.prepare(`SELECT json(CASE WHEN codi_activacio_hash = ? THEN '1' ELSE 'usat' END) FROM credencials WHERE monitor_id = ?`).bind(cred.codiHash, cred.monitorId),
    ctx.db.prepare(`UPDATE credencials SET pin_hash = ?, pin_salt = ?, pin_iteracions = ?, codi_activacio_hash = NULL, codi_activacio_salt = NULL,
      codi_caduca = NULL, intents = 0, bloquejada = 0, bloquejat_fins = NULL, modificat = ? WHERE monitor_id = ?`)
      .bind(hash, sal, ITERACIONES, ctx.instante, cred.monitorId),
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
  const ip = await claveIp(ctx);
  await comprobarIp(ctx, ip);
  const cred = await credencial(ctx, u.usuario);
  if (!cred?.pinHash || !cred.pinSalt) throw regla(ERROR_PIN_ACTUAL);
  const bloqueo = estadoBloqueo(cred.contadores, ctx.instante);
  if (bloqueo.bloqueado) throw massaIntents(bloqueo.mensaje);
  const v = await derivar(actual, cred.pinSalt, ctx.env.PIN_PEBRE, cred.pinIter ?? ITERACIONES);
  if (!igualConstante(v, cred.pinHash)) {
    await contarFallo(ctx, cred, ip);
    throw regla(ERROR_PIN_ACTUAL);
  }
  const e = validarPinNuevo(pin, pin2) ?? (pin === actual ? 'Eth PIN nau a d’èster diferent der actuau.' : null);
  if (e) throw regla(e);
  const sal = salNueva();
  await ctx.db.batch([
    ctx.db.prepare(`UPDATE credencials SET pin_hash = ?, pin_salt = ?, pin_iteracions = ?, intents = 0, bloquejada = 0, bloquejat_fins = NULL, modificat = ? WHERE monitor_id = ?`)
      .bind(await derivar(pin, sal, ctx.env.PIN_PEBRE), sal, ITERACIONES, ctx.instante, u.id),
    ctx.db.prepare(`UPDATE sessions_auth SET revocada = 1 WHERE monitor_id = ? AND id <> ? AND revocada = 0`).bind(u.id, u.sesionAuthId),
    anotacion(ctx.db, { id: u.id, nombre: u.nombre }, 'PIN cambiat', u.usuario, ['monitor', u.id]),
  ]);
  return json({ ok: true, aviso: 'PIN cambiat.' });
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
  const ip = await claveIp(ctx);
  await comprobarIp(ctx, ip);
  const dada = ctx.req.headers.get('X-AEE-Arrencada') ?? '';
  // Se comparan los SHA-256 (misma longitud siempre): ni la longitud del secreto se filtra por el tiempo.
  if (!igualConstante(await sha256(dada), await sha256(secreto))) {
    await ctx.db.batch(falloIp(ctx, ip));
    throw prohibit('Clau d’arrencada incorrècta.');
  }
  const v = b.usuaris;
  if (!Array.isArray(v) || !v.length || v.length > 5 || v.some(x => typeof x !== 'string' || x.length > 60)) throw invalid('«usuaris» non valid (1–5 usuaris).');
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
  await ctx.db.batch(sentencias);
  return json({ codis, aviso: 'Còdis mostrats sonque un còp. Borra eth secret ARRENCADA_CLAU ara madeish.' });
}
