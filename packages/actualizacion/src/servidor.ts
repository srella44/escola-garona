/*
 * Lado servidor (Pages Functions): qué versión está desplegada y rechazo de clientes de otra versión.
 *
 * La versión desplegada se lee del propio `/version.json` del despliegue a través del enlace ASSETS de
 * Pages (los estáticos y las funciones de un despliegue van juntos): sin ficheros generados en el código.
 * Se lee una vez por instancia (una instancia nunca cambia de despliegue).
 */
import { CABECERA_VERSION, CODIGO_VERSION, leerFicheroVersion, RUTA_VERSION, TEXTOS, type ErrorVersion } from './index';

/** Lo mínimo del enlace ASSETS de Pages (`env.ASSETS`). */
export interface Estaticos { fetch(input: Request | string, init?: RequestInit): Promise<Response> }

const leidas = new WeakMap<Estaticos, Promise<string | null>>();

/**
 * Versión desplegada (null si no hay `/version.json`: desarrollo local sin build, pruebas sin ASSETS).
 * Un fallo al leer no se recuerda: se vuelve a intentar en la siguiente petición.
 */
export function versionDesplegada(estaticos: Estaticos | undefined | null, base: string): Promise<string | null> {
  if (!estaticos || typeof estaticos.fetch !== 'function') return Promise.resolve(null);
  const ya = leidas.get(estaticos);
  if (ya) return ya;
  const p = (async () => {
    const r = await estaticos.fetch(new Request(new URL(RUTA_VERSION, base).toString(), { headers: { Accept: 'application/json' } }));
    if (!r.ok) throw new Error(`version.json: ${r.status}`);
    return leerFicheroVersion(await r.json());
  })().catch(() => {
    leidas.delete(estaticos);
    return null;
  });
  leidas.set(estaticos, p);
  return p;
}

/**
 * Si la petición trae `X-Version` y no es la desplegada → el cuerpo del 409. Sin cabecera (descargas
 * con un enlace, scripts, pruebas) o sin versión conocida → null (se sigue).
 */
export function rechazoPorVersion(req: Request, desplegada: string | null): ErrorVersion | null {
  const delCliente = req.headers.get(CABECERA_VERSION);
  if (!desplegada || delCliente === null) return null;
  if (delCliente.trim() === desplegada) return null;
  return { error: CODIGO_VERSION, missatge: TEXTOS.servidor, versio: desplegada };
}

/** Comprueba la versión de la petición; devuelve el 409 o null. */
export async function comprobarVersion(req: Request, estaticos: Estaticos | undefined | null): Promise<Response | null> {
  if (!req.headers.has(CABECERA_VERSION)) return null;
  const e = rechazoPorVersion(req, await versionDesplegada(estaticos, req.url));
  if (!e) return null;
  return new Response(JSON.stringify(e), {
    status: 409,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}
