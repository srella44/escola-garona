/*
 * Actualización obligatoria (ADR 0011, paquete @garona/actualizacion). El build pone `__BUILD_ID__`;
 * la app conectada vigila `/version.json` y la API (409 VERSION). La demo (sin servidor) y `vite dev`
 * no comprueban nada.
 */
import { actualizadorInactivo, crearActualizador } from '@garona/actualizacion/navegador';

declare const __BUILD_ID__: string;

/** Prefijo de las cachés del service worker (public/sw.js): se borran al actualizar. */
export const PREFIJO_CACHE = 'scenaris-carcasa-';

const CONECTADA = import.meta.env.PROD && import.meta.env.MODE !== 'demo' && typeof __BUILD_ID__ === 'string' && typeof window !== 'undefined' && location.protocol !== 'file:';

export const actualizador = CONECTADA
  ? crearActualizador({ version: __BUILD_ID__, prefijoCache: PREFIJO_CACHE, clave: 'scenaris-actualizacion' })
  : actualizadorInactivo();
