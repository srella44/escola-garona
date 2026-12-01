/*
 * PWA: registro del service worker (solo la app conectada en producción; la demo de un solo HTML no).
 * El SW solo guarda la carcasa de la app; nunca la API.
 */
export function iniciarPwa() {
  if (typeof window === 'undefined') return;
  if (import.meta.env.PROD && import.meta.env.MODE !== 'demo' && 'serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* sin SW, la app funciona igual */ }); });
  }
}
