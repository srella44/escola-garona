/*
 * PWA: registro del service worker (solo la app conectada en producción; la demo de un solo HTML no)
 * con el id del build en la dirección (`/sw.js?v=<id>`: cada build es un service worker nuevo con su caché, ADR 0011)
 * y el aviso de instalación de Android/Chrome (`beforeinstallprompt`), guardado para el botón
 * «Installar» del perfil. En iPhone no hay aviso: el perfil explica «Compartir → Afegir a la pantalla d'inici».
 */
import { actualizador } from './version';

interface AvisoInstalar extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let aviso: AvisoInstalar | null = null;
const oyentes = new Set<() => void>();

export function iniciarPwa() {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    aviso = e as AvisoInstalar;
    oyentes.forEach(f => f());
  });
  window.addEventListener('appinstalled', () => { aviso = null; oyentes.forEach(f => f()); });
  if (import.meta.env.PROD && import.meta.env.MODE !== 'demo' && 'serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => { navigator.serviceWorker.register(`/sw.js?v=${encodeURIComponent(actualizador.version)}`).catch(() => { /* sin SW, la app funciona igual */ }); });
  }
}

/** ¿Se está usando ya como app instalada (pantalla de inicio)? */
export function instalada(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
export const puedeInstalar = () => !!aviso;
export function alCambiarInstalacion(f: () => void) { oyentes.add(f); return () => { oyentes.delete(f); }; }
/** Abre el diálogo de instalación del navegador (Android/Chrome). */
export async function instalar(): Promise<boolean> {
  if (!aviso) return false;
  const a = aviso;
  await a.prompt();
  const r = await a.userChoice;
  aviso = null;
  oyentes.forEach(f => f());
  return r.outcome === 'accepted';
}

/** «iPhone» o «Android» (o null) para enseñar primero las instrucciones de ese teléfono. */
export function plataforma(): 'ios' | 'android' | null {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return null;
}
