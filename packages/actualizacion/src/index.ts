/*
 * Actualización obligatoria de las apps (ADR 0011). Lógica pura, sin navegador ni servidor:
 * identificador de cada build, comparación, espera entre reintentos y textos en aranés.
 *
 * - Cada build tiene un id único (`idDeBuild`). Va dentro del cliente, en `/version.json` y lo lee la API.
 * - El cliente manda `X-Version: <id>` en cada llamada; si no coincide con lo desplegado, la API
 *   responde 409 `{error: 'VERSION'}` y no hace nada: un cliente viejo nunca escribe con lógica vieja.
 * - El cliente mira `/version.json` al arrancar, al volver a la app y cada 5 minutos; si hay otra
 *   versión, pantalla completa «Ia ua version naua» → «Actualizar ara».
 */

/** Cabecera con la versión del cliente. */
export const CABECERA_VERSION = 'X-Version';
/** Código de error de la API cuando el cliente es de otra versión. */
export const CODIGO_VERSION = 'VERSION';
/** Ruta pública con la versión desplegada (`{"versio": "<id>"}`), sin caché. */
export const RUTA_VERSION = '/version.json';
/** Cada cuánto se mira `/version.json` con la app abierta. */
export const INTERVALO_MS = 5 * 60_000;

/** Contenido de `/version.json`. */
export interface FicheroVersion { versio: string }

/** Respuesta 409 de la API a un cliente de otra versión. */
export interface ErrorVersion { error: typeof CODIGO_VERSION; missatge: string; versio: string }

const RE_ID = /^[0-9A-Za-z][0-9A-Za-z._-]{0,63}$/;
/** ¿Es un id de versión aceptable (corto, sin espacios ni caracteres raros)? */
export const idValido = (v: unknown): v is string => typeof v === 'string' && RE_ID.test(v);

/**
 * Id único de un build: fecha y hora UTC hasta el segundo y, si se sabe, el commit corto.
 * `2026.12.01-153012-abc1234` (o `2026.12.01-153012`).
 */
export function idDeBuild(fecha: Date, commit?: string | null): string {
  const iso = fecha.toISOString();
  const dia = iso.slice(0, 10).replaceAll('-', '.');
  const hora = iso.slice(11, 19).replaceAll(':', '');
  const sha = (commit ?? '').trim().toLowerCase().replace(/[^0-9a-f]/g, '').slice(0, 7);
  return sha ? `${dia}-${hora}-${sha}` : `${dia}-${hora}`;
}

/** Lo que se enseña en el pie («2026.12.01»): la fecha del build. */
export const versionVisible = (id: string): string => id.split('-')[0] ?? id;

/** ¿Hay que actualizar? Cualquier versión distinta (también una vuelta atrás) obliga a actualizar. */
export const hayQueActualizar = (mia: string, desplegada: string | null | undefined): boolean =>
  !!desplegada && idValido(desplegada) && desplegada !== mia;

/** Lee el contenido de `/version.json` (null si no es válido). */
export function leerFicheroVersion(datos: unknown): string | null {
  const v = (datos as Partial<FicheroVersion> | null)?.versio;
  return idValido(v) ? v : null;
}

/** Espera antes del intento `n` (1, 2, …) de recargar cuando, tras recargar, sigue llegando la versión vieja. */
export function esperaReintento(n: number): number {
  return Math.min(60_000, 2_000 * 2 ** Math.max(0, n - 1));
}

/** Registro (en sessionStorage) de una actualización en marcha: evita recargar en bucle. */
export interface RegistroActualizacion { objetivo: string; intentos: number; desde: number }

export function leerRegistro(texto: string | null): RegistroActualizacion | null {
  if (!texto) return null;
  try {
    const r = JSON.parse(texto) as Partial<RegistroActualizacion>;
    if (typeof r.objetivo !== 'string' || typeof r.intentos !== 'number' || !Number.isFinite(r.intentos) || r.intentos < 1 || typeof r.desde !== 'number') return null;
    return { objetivo: r.objetivo, intentos: Math.floor(r.intentos), desde: r.desde };
  } catch {
    return null;
  }
}

/** Textos de la pantalla (aranés; pendientes de revisar, ver docs/pendientes.md). */
export const TEXTOS = {
  titulo: 'Ia ua version naua',
  cuerpo: 'Entà seguir, cau actualizar era aplicacion.',
  guardados: 'Es cambis son sauvadi.',
  sinSauvar: 'Es cambis d’aguesta pantalla que non as sauvat se perderàn.',
  boton: 'Actualizar ara',
  sauvant: 'Acabant de sauvar…',
  actualizant: 'Actualizant…',
  publicant: 'Era version naua encara s’està publicant: se tornarà a ensajar soleta.',
  servidor: 'Ia ua version naua dera aplicacion: cau actualizar-la.',
} as const;
