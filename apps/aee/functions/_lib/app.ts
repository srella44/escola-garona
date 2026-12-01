import { comprobarCsrf, limitarPeticionesAcceso, secretosListos, usuarioDeSesion } from './acceso';
import type { Acceso, Ruta } from './comun';
import { rechazoPorVersion, versionDesplegada } from '@garona/actualizacion/servidor';
import { ErrorApi, errorDeBase, invalid, json, leerCuerpo, MSG, noAutenticat, prohibit, respuestaError } from './http';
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
    uuid: op.uuid ?? (() => crypto.randomUUID()), azar: op.azar ?? Math.random, usuario: null, params: {},
  };
  // B1: sin los secretos (PIN_PEBRE, IP_CLAU, IBAN_CLAU) la API no hace nada (ni acceso, ni datos): falla cerrada.
  if (!secretosListos(env)) {
    console.error('AEE API: manca un secret (PIN_PEBRE, IP_CLAU o IBAN_CLAU). Era API non arrenca.');
    return respuestaError(new ErrorApi(500, 'intern', MSG.intern));
  }
  try {
    // ADR 0011: una app de otra versión (cabecera X-Version distinta de la desplegada) no lee ni escribe
    // nada, tampoco entra: 409 VERSION y la app enseña «Ia ua version naua».
    const version = rechazoPorVersion(req, await versionDesplegada(env.ASSETS, req.url));
    if (version) return json(version, 409);
    // M6: límite global de peticiones de acceso por IP (o prefijo /64) y minuto, antes de nada más.
    if (url.pathname.startsWith('/api/acceso/')) await limitarPeticionesAcceso(ctx);
    const metodo = req.method === 'HEAD' ? 'GET' : req.method;
    const coinciden = COMPILADAS.filter(c => c.re.test(url.pathname) && (!c.r.activa || c.r.activa(env)));
    if (!coinciden.length) throw new ErrorApi(404, 'no_trobat', 'Aguesta adreça dera API non existís.');
    const c = coinciden.find(x => x.r.m === metodo);
    if (!c) throw new ErrorApi(405, 'metode', 'Metòde non permetut.', { Allow: [...new Set(coinciden.map(x => x.r.m))].join(', ') });
    const m = c.re.exec(url.pathname)!;
    // B6: un «%» mal formado en la ruta es un error de quien pide (400), no del servidor.
    c.nombres.forEach((n, i) => {
      try {
        ctx.params[n] = decodeURIComponent(m[i + 1]);
      } catch {
        throw invalid('Adreça non valida.');
      }
    });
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
