/*
 * PWA: registro del service worker (solo la app conectada en producción; la demo de un solo HTML no).
 * El SW solo guarda la carcasa de la app; nunca la API. Con el id del build en la dirección (`/sw.js?v=<id>`):
 * cada build es un service worker nuevo con su caché (ADR 0011).
 */
import { actualizador } from './version';

export function iniciarPwa() {
  if (typeof window === 'undefined') return;
  if (import.meta.env.PROD && import.meta.env.MODE !== 'demo' && 'serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => { navigator.serviceWorker.register(`/sw.js?v=${encodeURIComponent(actualizador.version)}`).catch(() => { /* sin SW, la app funciona igual */ }); });
  }
}
