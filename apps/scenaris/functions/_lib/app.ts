import { alumnoDeSesion, comprobarCsrf, limitarPeticionesAcceso, secretosListos, usuarioDeSesion } from './acceso';
import { esDireccion } from '@garona/reglas-escenarios';
import type { Acceso, Ruta } from './comun';
import { rechazoPorVersion, versionDesplegada } from '@garona/actualizacion/servidor';
import { ErrorApi, errorDeBase, invalid, json, leerCuerpo, MSG, noAutenticat, prohibit, respuestaError } from './http';
import type { Ctx, Env, Opciones } from './tipos';
import { RUTAS_ACCESO } from './rutas/acceso';
import { RUTAS_ESTAT } from './rutas/estat';
import { RUTAS_ELECCIONS } from './rutas/eleccions';
import { RUTAS_AVALORACIONS } from './rutas/avaloracions';
import { RUTAS_INFORMES } from './rutas/informes';
import { RUTAS_DIRECCIO } from './rutas/direccio';
import { RUTAS_ADMIN } from './rutas/admin';
import { RUTAS_ALUMNAT } from './rutas/alumnat';
import { RUTAS_GESTIO } from './rutas/gestio';
import { cabecerasCors, origenTutoriaPermitido, preflight, RUTA_EXPORTACION, RUTAS_ENLLAC } from './rutas/enllac';

/*
 * Enrutador de la API (una sola Pages Function: functions/api/[[ruta]].ts). Cada ruta declara quién la
 * puede usar; el permiso se comprueba aquí, en el servidor, antes del manejador; las reglas finas
 * (tutor de la clase, responsable de la evaluación…) las decide el paquete de reglas.
 */

export const RUTAS: Ruta[] = [
  ...RUTAS_ACCESO, ...RUTAS_ESTAT, ...RUTAS_ELECCIONS, ...RUTAS_AVALORACIONS, ...RUTAS_INFORMES, ...RUTAS_DIRECCIO, ...RUTAS_ADMIN, ...RUTAS_ALUMNAT, ...RUTAS_GESTIO, ...RUTAS_ENLLAC,
];

const COMPILADAS = RUTAS.map(r => {
  const nombres: string[] = [];
  const re = new RegExp(`^${r.p.replace(/:([a-zA-Z]+)/g, (_x, n: string) => { nombres.push(n); return '([^/]+)'; })}$`);
  return { r, re, nombres };
});

function autorizar(a: Acceso, ctx: Ctx) {
  if (a === 'publico') return;
  if (a === 'sesion') {
    if (!ctx.usuario && !ctx.alumno) throw noAutenticat();
    return;
  }
  if (a === 'alumne') {
    if (!ctx.alumno) throw new ErrorApi(401, 'no_autenticat', 'Cau tornar a entrar damb er usatgèr.');
    return;
  }
  const u = ctx.usuario;
  if (!u) throw noAutenticat();
  // Dirección = rol direccio o admin (la administración puede todo lo de la dirección, más las cuentas).
  if (a === 'direccio' && !esDireccion(u)) throw prohibit('Sonque era direccion pòt hèr aquerò.');
  if (a === 'admin' && u.rol !== 'admin') throw prohibit('Sonque era administracion pòt hèr aquerò.');
}

const esAcceso = (p: string) => p.startsWith('/api/acceso/') || p === '/api/alumnat/entrar' || p === RUTA_EXPORTACION;

/**
 * Exportación para Tutoria (ADR 0022): la única ruta con CORS. Preflight OPTIONS; con `Origin` de otra web, 403;
 * sin `Origin` (no es un navegador) se atiende igual (la clave es la que autoriza). Las respuestas, también los
 * errores, llevan `Access-Control-Allow-Origin` para que Tutoria pueda leer el motivo.
 */
export async function manejar(req: Request, env: Env, op: Opciones = {}): Promise<Response> {
  if (new URL(req.url).pathname !== RUTA_EXPORTACION) return manejarApi(req, env, op);
  if (req.method === 'OPTIONS') return preflight(req);
  const origen = req.headers.get('Origin');
  if (origen !== null && !origenTutoriaPermitido(origen)) return respuestaError(prohibit('Origen non permetut.'));
  const res = await manejarApi(req, env, op);
  if (origen === null) return res;
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(cabecerasCors(origen))) h.set(k, v);
  return new Response(res.body, { status: res.status, headers: h });
}

async function manejarApi(req: Request, env: Env, op: Opciones): Promise<Response> {
  const url = new URL(req.url);
  const momento = (op.reloj ?? (() => new Date()))();
  const ctx: Ctx = {
    req, env, db: env.ESCOLA, url, instante: momento.toISOString(),
    uuid: op.uuid ?? (() => crypto.randomUUID()), azar: op.azar ?? Math.random, usuario: null, alumno: null, params: {},
  };
  // Sin los secretos (PIN_PEBRE, IP_CLAU) la API no hace nada: falla cerrada.
  if (!secretosListos(env)) {
    console.error('Scenaris API: manca un secret (PIN_PEBRE o IP_CLAU). Era API non arrenca.');
    return respuestaError(new ErrorApi(500, 'intern', MSG.intern));
  }
  try {
    // ADR 0011: una app de otra versión (cabecera X-Version distinta de la desplegada) no lee ni escribe
    // nada, tampoco entra: 409 VERSION y la app enseña «Ia ua version naua».
    const version = rechazoPorVersion(req, await versionDesplegada(env.ASSETS, req.url));
    if (version) return json(version, 409);
    // Límite global de peticiones de acceso (profesorado y alumnado) por IP (o prefijo /64) y minuto.
    if (esAcceso(url.pathname)) await limitarPeticionesAcceso(ctx);
    const metodo = req.method === 'HEAD' ? 'GET' : req.method;
    const coinciden = COMPILADAS.filter(c => c.re.test(url.pathname) && (!c.r.activa || c.r.activa(env)));
    if (!coinciden.length) throw new ErrorApi(404, 'no_trobat', 'Aguesta adreça dera API non existís.');
    const c = coinciden.find(x => x.r.m === metodo);
    if (!c) throw new ErrorApi(405, 'metode', 'Metòde non permetut.', { Allow: [...new Set(coinciden.map(x => x.r.m))].join(', ') });
    const m = c.re.exec(url.pathname)!;
    c.nombres.forEach((n, i) => {
      try {
        ctx.params[n] = decodeURIComponent(m[i + 1]);
      } catch {
        throw invalid('Adreça non valida.');
      }
    });
    if (metodo !== 'GET') comprobarCsrf(ctx);
    if (c.r.a === 'alumne' || url.pathname.startsWith('/api/alumnat/')) ctx.alumno = await alumnoDeSesion(ctx);
    else ctx.usuario = await usuarioDeSesion(ctx);
    if (c.r.a === 'sesion' && !ctx.usuario) ctx.alumno = await alumnoDeSesion(ctx);
    autorizar(c.r.a, ctx);
    const cuerpo = metodo === 'POST' ? await leerCuerpo(req, c.r.max) : {};
    return await c.r.f(ctx, cuerpo);
  } catch (e) {
    if (e instanceof ErrorApi) return respuestaError(e);
    const bd = errorDeBase(e);
    if (bd) return respuestaError(bd);
    console.error('Scenaris API', e);
    return respuestaError(new ErrorApi(500, 'intern', MSG.intern));
  }
}
