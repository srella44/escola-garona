import { comprobarCsrf, usuarioDeSesion } from './acceso';
import type { Acceso, Ruta } from './comun';
import { ErrorApi, errorDeBase, leerCuerpo, MSG, noAutenticat, prohibit, respuestaError } from './http';
import { ahoraMadrid } from './tiempo';
import type { Ctx, Env, Opciones } from './tipos';
import { RUTAS_ACCESO } from './rutas/acceso';
import { RUTAS_MONITOR } from './rutas/monitor';
import { RUTAS_LISTA } from './rutas/lista';
import { RUTAS_ADMIN_INICI } from './rutas/admin-inici';
import { RUTAS_FAMILIAS } from './rutas/admin-familias';
import { RUTAS_SESIONES } from './rutas/admin-sesiones';
import { RUTAS_MONITORES } from './rutas/admin-monitores';
import { RUTAS_CONFIG } from './rutas/admin-config';
import { RUTAS_CALENDARI } from './rutas/admin-calendari';
import { RUTAS_IMPORTACIO } from './rutas/admin-importacio';
import { RUTAS_EXPORTAR } from './rutas/admin-exportar';
import { RUTAS_TEMPORADES } from './rutas/admin-temporades';

/*
 * Enrutador de la API (una sola Pages Function: functions/api/[[ruta]].ts). Cada ruta declara
 * quién la puede usar; el permiso se comprueba aquí, en el servidor, antes del manejador.
 */

export const RUTAS: Ruta[] = [
  ...RUTAS_ACCESO, ...RUTAS_MONITOR, ...RUTAS_LISTA, ...RUTAS_ADMIN_INICI, ...RUTAS_FAMILIAS, ...RUTAS_SESIONES, ...RUTAS_MONITORES, ...RUTAS_CONFIG, ...RUTAS_CALENDARI,
  ...RUTAS_IMPORTACIO, ...RUTAS_EXPORTAR, ...RUTAS_TEMPORADES,
];

const COMPILADAS = RUTAS.map(r => {
  const nombres: string[] = [];
  const re = new RegExp(`^${r.p.replace(/:([a-zA-Z]+)/g, (_x, n: string) => { nombres.push(n); return '([^/]+)'; })}$`);
  return { r, re, nombres };
});

function autorizar(a: Acceso, ctx: Ctx) {
  if (a === 'publico') return;
  const u = ctx.usuario;
  if (!u) throw noAutenticat();
  if (a === 'monitor' && !u.imparte) throw prohibit('Sonque es monitors pòden hèr aquerò.');
  if (a === 'admin' && !u.admin) throw prohibit('Sonque era administracion dera AEE pòt hèr aquerò.');
}

export async function manejar(req: Request, env: Env, op: Opciones = {}): Promise<Response> {
  const url = new URL(req.url);
  const momento = (op.reloj ?? (() => new Date()))();
  const ctx: Ctx = {
    req, env, db: env.AEE, url, instante: momento.toISOString(), ahora: ahoraMadrid(momento),
    uuid: op.uuid ?? (() => crypto.randomUUID()), usuario: null, params: {},
  };
  try {
    const metodo = req.method === 'HEAD' ? 'GET' : req.method;
    const coinciden = COMPILADAS.filter(c => c.re.test(url.pathname) && (!c.r.activa || c.r.activa(env)));
    if (!coinciden.length) throw new ErrorApi(404, 'no_trobat', 'Aguesta adreça dera API non existís.');
    const c = coinciden.find(x => x.r.m === metodo);
    if (!c) throw new ErrorApi(405, 'metode', 'Metòde non permetut.', { Allow: [...new Set(coinciden.map(x => x.r.m))].join(', ') });
    const m = c.re.exec(url.pathname)!;
    c.nombres.forEach((n, i) => { ctx.params[n] = decodeURIComponent(m[i + 1]); });
    if (metodo !== 'GET') comprobarCsrf(ctx);
    ctx.usuario = await usuarioDeSesion(ctx);
    autorizar(c.r.a, ctx);
    const cuerpo = metodo === 'POST' ? await leerCuerpo(req, c.r.max) : {};
    return await c.r.f(ctx, cuerpo);
  } catch (e) {
    if (e instanceof ErrorApi) return respuestaError(e);
    const bd = errorDeBase(e);
    if (bd) return respuestaError(bd);
    console.error('AEE API', e);
    return respuestaError(new ErrorApi(500, 'intern', MSG.intern));
  }
}
