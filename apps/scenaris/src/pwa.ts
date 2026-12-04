/*
 * PWA: registro del service worker (solo la app conectada en producción; la demo de un solo HTML no).
 * El SW solo guarda la carcasa de la app; nunca la API. Con el id del build en la dirección (`/sw.js?v=<id>`):
 * cada build es un service worker nuevo con su caché (ADR 0011).
 * Instalación en la pantalla de inicio (ADR 0014, `@garona/actualizacion/instalar`): la hoja sale al abrir la web
 * del profesorado en un teléfono o una tableta sin instalarla. Nunca en la web del alumnado (`/alumnat`: aparatos
 * compartidos de la escuela) ni en la demo.
 */
import { crearInstalador } from '@garona/actualizacion/instalar';
import { actualizador } from './version';

const CONECTADA = import.meta.env.PROD && import.meta.env.MODE !== 'demo' && typeof location !== 'undefined' && location.protocol !== 'file:';

export const instalador = crearInstalador({ activo: CONECTADA, clave: 'scenaris-instalar' });

export function iniciarPwa() {
  if (typeof window === 'undefined') return;
  instalador.iniciar();
  if (CONECTADA && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register(`/sw.js?v=${encodeURIComponent(actualizador.version)}`).catch(() => { /* sin SW, la app funciona igual */ }); });
  }
}
