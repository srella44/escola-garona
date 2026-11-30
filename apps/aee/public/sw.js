/*
 * Service worker de la AEE (PWA). SOLO guarda la «carcasa» de la app: la página, los ficheros de
 * /assets (con hash en el nombre: no cambian nunca), el logo, los iconos y el manifiesto.
 * NUNCA toca /api/ (datos personales, sesiones, IBAN, documentos): esas peticiones van siempre a la red.
 * La página se pide primero a la red (así nunca se queda una versión vieja tras publicar); la copia
 * guardada solo se usa sin conexión. Cambiar VERSION borra las copias anteriores.
 */
const VERSION = 'aee-carcasa-v1';
const CARCASA = ['/', '/logo-aee.png', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CARCASA)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const url = new URL(r.url);
  // Otros orígenes (letra de Google) y la API: el navegador, sin pasar por aquí.
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (r.mode === 'navigate') {
    // Red primero; sin conexión, la última página guardada.
    e.respondWith(fetch(r).then(res => {
      if (res.ok) { const copia = res.clone(); caches.open(VERSION).then(c => c.put('/', copia)); }
      return res;
    }).catch(() => caches.match('/').then(x => x || Response.error())));
    return;
  }
  if (url.pathname.startsWith('/assets/') || CARCASA.includes(url.pathname)) {
    // Ficheros con hash (no cambian) e iconos: de la copia y, si no está, de la red (y se guarda).
    e.respondWith(caches.match(r).then(x => x || fetch(r).then(res => {
      if (res.ok && res.type === 'basic') { const copia = res.clone(); caches.open(VERSION).then(c => c.put(r, copia)); }
      return res;
    })));
  }
});
