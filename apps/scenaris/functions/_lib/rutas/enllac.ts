import { exportacionTutoria } from '@garona/reglas-escenarios';
import { borrarIntentoIp, purgarAcceso, requerirUsuario, reservarIp } from '../acceso';
import { Carga } from '../carga';
import { tokenNuevo, sha256 } from '../cripto';
import { anotacion, fila, str } from '../db';
import { ErrorApi, json } from '../http';
import type { Ruta } from '../comun';
import type { Ctx } from '../tipos';

/*
 * Enlace con Tutoria (ADR 0022).
 * - El docente crea en su perfil una «clau d'enllaç entà Tutoria»: se enseña UNA vez; en D1 solo su SHA-256.
 *   Una sola activa (crear otra revoca la anterior); revocable; se apunta el último uso.
 * - `GET /api/enllac/tutoria` con `Authorization: Bearer <clau>`: solo lectura, solo la tutoría efectiva del curso
 *   actual (`exportacionTutoria`), datos mínimos. Mismo límite por IP que el acceso (120 peticiones/minuto y 20 fallos
 *   en 15 min); una clave errónea cuenta como fallo. CORS solo para Tutoria (y localhost en desarrollo).
 */

export const RUTA_EXPORTACION = '/api/enllac/tutoria';
export const ORIGENES_TUTORIA = ['https://tutoria.pretzhet.app'];
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1):\d{1,5}$/;
const FORMATO = /^scn_[A-Za-z0-9_-]{43}$/;

export const origenTutoriaPermitido = (o: string | null): o is string => !!o && (ORIGENES_TUTORIA.includes(o) || LOCAL.test(o));

/** Cabeceras CORS de la exportación (sin credenciales: la clave va en la cabecera, nunca cookies). */
export function cabecerasCors(origen: string): Record<string, string> {
  return { 'Access-Control-Allow-Origin': origen, Vary: 'Origin' };
}
export function preflight(req: Request): Response {
  const origen = req.headers.get('Origin');
  if (!origenTutoriaPermitido(origen)) return new Response(null, { status: 403, headers: { Vary: 'Origin' } });
  return new Response(null, {
    status: 204,
    headers: {
      ...cabecerasCors(origen), 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization',
      'Access-Control-Max-Age': '600', 'Cache-Control': 'no-store',
    },
  });
}

/** Solo los docentes de `TUTORIA_ENLLAC` (variable de Cloudflare, ids separados por comas) usan el enlace; sin ella, nadie. */
export const enllacPermes = (ctx: Ctx, docenteId: string) =>
  (ctx.env.TUTORIA_ENLLAC ?? '').split(',').map(x => x.trim()).filter(Boolean).includes(docenteId);
const noPermes = () => new ErrorApi(403, 'enllac_non_permes', 'Er enllaç damb Tutoria non ei activat entà tu.');

const pista = (clau: string) => `${clau.slice(0, 4)}…${clau.slice(-4)}`;
const estadoClau = (r: Record<string, unknown> | null) => (r ? { pista: String(r.pista), creada: String(r.creat), darrerUs: str(r.darrer_us) } : null);

/** GET /api/enllac/clau: la clave activa (sin el secreto) o null. */
async function verClau(ctx: Ctx) {
  const u = requerirUsuario(ctx);
  if (!enllacPermes(ctx, u.id)) return json({ permes: false, clau: null });
  return json({ permes: true, clau: estadoClau(await fila(ctx.db, `SELECT pista, creat, darrer_us FROM claus_enllac WHERE docent_id = ? AND revocada IS NULL`, u.id)) });
}

/** POST /api/enllac/clau: clave nueva (revoca la anterior). Es la única vez que se devuelve en claro. */
async function crearClau(ctx: Ctx) {
  const u = requerirUsuario(ctx);
  if (!enllacPermes(ctx, u.id)) throw noPermes();
  const clau = `scn_${tokenNuevo()}`;
  await ctx.db.batch([
    ctx.db.prepare(`UPDATE claus_enllac SET revocada = ? WHERE docent_id = ? AND revocada IS NULL`).bind(ctx.instante, u.id),
    ctx.db.prepare(`INSERT INTO claus_enllac (id, docent_id, hash, pista, creat) VALUES (?, ?, ?, ?, ?)`)
      .bind(ctx.uuid(), u.id, await sha256(clau), pista(clau), ctx.instante),
    anotacion(ctx.db, { id: u.id, nombre: u.nombre }, 'Clau d’enllaç creada', 'Tutoria', ['docent', u.id]),
  ]);
  return json({ clau, estat: { pista: pista(clau), creada: ctx.instante, darrerUs: null } }, 201);
}

/** POST /api/enllac/clau/revocar */
async function revocarClau(ctx: Ctx) {
  const u = requerirUsuario(ctx);
  const [r] = await ctx.db.batch([
    ctx.db.prepare(`UPDATE claus_enllac SET revocada = ? WHERE docent_id = ? AND revocada IS NULL`).bind(ctx.instante, u.id),
  ]);
  if (r.meta.changes) await anotacion(ctx.db, { id: u.id, nombre: u.nombre }, 'Clau d’enllaç revocada', 'Tutoria', ['docent', u.id]).run();
  return json({ ok: true });
}

const claveInvalida = () => new ErrorApi(401, 'clau_invalida', 'Era clau d’enllaç non ei vàlida o s’a revocat.', { 'WWW-Authenticate': 'Bearer' });

/** GET /api/enllac/tutoria (Bearer): la exportación de la tutoría efectiva. */
async function exportar(ctx: Ctx) {
  const m = /^Bearer\s+(\S+)$/i.exec(ctx.req.headers.get('Authorization') ?? '');
  // El intento se apunta ANTES de mirar la clave (como un PIN): las claves erróneas agotan el límite por IP.
  const ipId = await reservarIp(ctx);
  const clau = m?.[1] ?? '';
  const r = FORMATO.test(clau)
    ? await fila(ctx.db, `SELECT k.id, k.docent_id FROM claus_enllac k JOIN docents d ON d.id = k.docent_id
        WHERE k.hash = ? AND k.revocada IS NULL AND d.actiu = 1`, await sha256(clau))
    : null;
  if (!r || !enllacPermes(ctx, String(r.docent_id))) {
    if (ctx.azar() < 0.02) await purgarAcceso(ctx);
    throw claveInvalida();
  }
  await ctx.db.batch([
    borrarIntentoIp(ctx, ipId),
    ctx.db.prepare(`UPDATE claus_enllac SET darrer_us = ? WHERE id = ?`).bind(ctx.instante, String(r.id)),
  ]);
  const c = await Carga.abrir(ctx);
  const docenteId = String(r.docent_id);
  const exp0 = exportacionTutoria(c.s, docenteId, ctx.instante);
  const clases = exp0.classes.map(x => x.id);
  if (clases.length) {
    const curso = c.s.curso.id;
    const lista = clases.map(() => '?').join(', ');
    const deTutoria = `IN (SELECT m.alumne_id FROM matricules m WHERE m.curs_id = ? AND m.classe_id IN (${lista}))`;
    await c.elecciones(`t.curs_id = ? AND e.alumne_id ${deTutoria}`, curso, curso, ...clases);
    await c.participaciones(`p.trimestre_id IN (SELECT id FROM trimestres WHERE curs_id = ?) AND p.alumne_id ${deTutoria}`, curso, curso, ...clases);
    await c.textos(exp0.alumnes.map(a => a.id));
  }
  return json(exportacionTutoria(c.s, docenteId, ctx.instante));
}

export const RUTAS_ENLLAC: Ruta[] = [
  { m: 'GET', p: '/api/enllac/clau', a: 'docent', f: verClau },
  { m: 'POST', p: '/api/enllac/clau', a: 'docent', f: crearClau, max: 200 },
  { m: 'POST', p: '/api/enllac/clau/revocar', a: 'docent', f: revocarClau, max: 200 },
  { m: 'GET', p: RUTA_EXPORTACION, a: 'publico', f: exportar },
];
