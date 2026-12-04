/*
 * PWA: registro del service worker (solo la app conectada en producción; la demo de un solo HTML no)
 * con el id del build en la dirección (`/sw.js?v=<id>`: cada build es un service worker nuevo con su caché, ADR 0011)
 * e instalación en la pantalla de inicio (ADR 0014, `@garona/actualizacion/instalar`): el aviso de Android/Chrome
 * (`beforeinstallprompt`) se guarda para el botón «Installar»; al abrir la app en un teléfono o una tableta sin
 * instalar sale la hoja con los pasos (no en la demo); en «Eth mèn perfil» siempre se pueden volver a ver.
 */
import { crearInstalador } from '@garona/actualizacion/instalar';
import { actualizador } from './version';

const CONECTADA = import.meta.env.PROD && import.meta.env.MODE !== 'demo' && typeof location !== 'undefined' && location.protocol !== 'file:';

export const instalador = crearInstalador({ activo: CONECTADA, clave: 'aee-instalar' });

export function iniciarPwa() {
  if (typeof window === 'undefined') return;
  instalador.iniciar();
  if (CONECTADA && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register(`/sw.js?v=${encodeURIComponent(actualizador.version)}`).catch(() => { /* sin SW, la app funciona igual */ }); });
  }
}
