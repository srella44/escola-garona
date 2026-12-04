/*
 * «Ahíger ara pantalha d’inici» (ADR 0014): la app como un icono más del teléfono o la tableta (PWA).
 *
 * Al abrir la app en un iPhone, iPad o Android, si NO se está usando ya instalada, sale una hoja que
 * explica cómo instalarla (iPhone/iPad: Safari › Compartir › «Ahíger ara pantalha d’inici»; Android: botón
 * «Installar» si el navegador lo ofrece, o los pasos del menú ⋮). Nunca en el ordenador ni dentro de la app
 * instalada. «Ara non» la esconde hasta la próxima vez que se abra (sessionStorage); «Non tornar a mostrar»,
 * para siempre en ese dispositivo (localStorage).
 *
 * Aquí: detección (pura, con pruebas) y el «instalador» del navegador (aviso `beforeinstallprompt` guardado,
 * instalada o no, descartes). Todo lo del navegador se inyecta (pruebas sin DOM).
 */

export type Plataforma = 'ios' | 'android';
/** Para los textos: «Er iPhone…», «Er iPad…». */
export type Aparato = 'iPhone' | 'iPad' | 'Android';

/** iPhone/iPad (también iPadOS, que se presenta como un Mac con pantalla táctil) o Android; si no, null. */
export function plataformaDe(ua: string, maxTouchPoints = 0): Plataforma | null {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return null;
}

export function aparatoDe(ua: string, maxTouchPoints = 0): Aparato | null {
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)) return 'iPad';
  if (/iPhone|iPod/.test(ua)) return 'iPhone';
  if (/Android/.test(ua)) return 'Android';
  return null;
}

/**
 * En iOS, ¿es Safari? Chrome (CriOS), Firefox (FxiOS), Edge, Opera, la app de Google y los navegadores
 * dentro de otras apps (Instagram, Facebook…) no lo son: ahí «Ahíger ara pantalha d’inici» puede no estar.
 */
export function esSafariIos(ua: string): boolean {
  return /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|YaBrowser|DuckDuckGo|FBAN|FBAV|Instagram|Line\/|Twitter|MicroMessenger/.test(ua);
}

/** ¿Hay que enseñar la hoja? */
export function debeMostrarInstalar(s: {
  /** La app enseña la hoja (no en la demo ni en la web del alumnado). */
  activo: boolean;
  plataforma: Plataforma | null;
  instalada: boolean;
  /** «Non tornar a mostrar». */
  nunca: boolean;
  /** «Ara non» en esta sesión. */
  araNon: boolean;
}): boolean {
  return s.activo && s.plataforma !== null && !s.instalada && !s.nunca && !s.araNon;
}

/** Textos (aranés; pendientes de revisar, ver docs/pendientes.md). */
export const TEXTOS_INSTALAR = {
  titulo: 'Ahíger era app ara pantalha d’inici',
  cuerpo: 'Se daurís coma ua app mès: damb era sua icòna e a pantalha complèta.',
  araNon: 'Ara non',
  nunca: 'Non tornar a mostrar',
  installar: 'Installar',
  compartir: 'Compartir',
  menu: 'Menú',
  // iPhone / iPad (Safari)
  iosPaso1: 'Toca',
  iosPaso1Fin: 'ena barra de Safari (se non lo ves, prumèr toca ···).',
  iosPaso2: 'Tria',
  iosOpcion: 'Ahíger ara pantalha d’inici',
  iosLengua: (aparato: string) => `Er ${aparato} mòstre era opcion ena sua lengua, p. ex. «Añadir a pantalla de inicio».`,
  iosPaso3: 'Toca',
  iosAhiger: 'Ahíger',
  iosAhigerLengua: '(o «Añadir»).',
  iosNoSafari: 'En iPhone e iPad se hè damb Safari: se non trapes era opcion, daurís aguesta pagina en Safari.',
  // Android
  androidBoton: 'Toca «Installar» e confirma.',
  androidPaso1: 'Toca eth menú',
  androidPaso1Fin: 'deth navegador.',
  androidPaso2: 'Tria',
  androidOpcion1: 'Instalar aplicación',
  androidOpcion2: 'Añadir a pantalla de inicio',
  androidLengua: 'Se ve ena lengua deth tòn dispositiu.',
  androidPaso3: 'Confirma.',
} as const;

// ——— Navegador ———

interface AvisoNavegador extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
interface AlmacenSimple { getItem(k: string): string | null; setItem(k: string, v: string): void }
interface Oyentes { addEventListener(t: string, f: (e: Event) => void): void }

/** Lo que pinta la hoja. */
export interface EstadoInstalar {
  visible: boolean;
  plataforma: Plataforma | null;
  aparato: Aparato | null;
  /** iOS: ¿es Safari? (si no, se dice que se abra en Safari). */
  safari: boolean;
  /** Android/Chrome ha ofrecido instalar: botón «Installar». */
  puedeInstalar: boolean;
  instalada: boolean;
}

export interface OpcionesInstalador {
  /** ¿Se enseña la hoja al abrir? (no en la demo). Las funciones del perfil van igual. */
  activo: boolean;
  /** Prefijo de las claves de almacenamiento. */
  clave?: string;
  ua?: string;
  maxTouchPoints?: number;
  /** ¿Se está usando como app instalada? */
  instalada?: () => boolean;
  ventana?: Oyentes | null;
  local?: AlmacenSimple | null;
  sesion?: AlmacenSimple | null;
}

export interface Instalador {
  /** Empieza a escuchar `beforeinstallprompt` (lo antes posible: el navegador lo lanza al cargar). */
  iniciar(): void;
  estado(): EstadoInstalar;
  suscribir(f: () => void): () => void;
  /** Abre el diálogo de instalación del navegador (Android/Chrome). */
  instalar(): Promise<boolean>;
  /** «Ara non»: hasta la próxima vez que se abra la app. */
  araNon(): void;
  /** «Non tornar a mostrar»: nunca más en este dispositivo. */
  nunca(): void;
}

function instaladaNavegador(): boolean {
  if (typeof window === 'undefined') return false;
  const mm = (q: string) => { try { return window.matchMedia?.(q).matches === true; } catch { return false; } };
  return mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)') || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function almacen(tipo: 'localStorage' | 'sessionStorage'): AlmacenSimple | null {
  try { return typeof window === 'undefined' ? null : window[tipo]; } catch { return null; }
}

export function crearInstalador(op: OpcionesInstalador): Instalador {
  const clave = op.clave ?? 'garona-instalar';
  const nav = typeof navigator === 'undefined' ? null : navigator;
  const ua = op.ua ?? nav?.userAgent ?? '';
  const mtp = op.maxTouchPoints ?? nav?.maxTouchPoints ?? 0;
  const esInstalada = op.instalada ?? instaladaNavegador;
  const ventana = op.ventana === undefined ? (typeof window === 'undefined' ? null : window) : op.ventana;
  const local = op.local === undefined ? almacen('localStorage') : op.local;
  const sesion = op.sesion === undefined ? almacen('sessionStorage') : op.sesion;
  const plataforma = plataformaDe(ua, mtp);
  const aparato = aparatoDe(ua, mtp);

  const leer = (a: AlmacenSimple | null, k: string) => { try { return a?.getItem(k) === '1'; } catch { return false; } };
  const escribir = (a: AlmacenSimple | null, k: string) => { try { a?.setItem(k, '1'); } catch { /* sin almacenamiento: vale para esta vez */ } };

  let aviso: AvisoNavegador | null = null;
  let instaladaAhora = false;
  let araNon = leer(sesion, `${clave}-ara-non`);
  let nunca = leer(local, `${clave}-nunca`);
  let iniciado = false;
  const oyentes = new Set<() => void>();

  const calcular = (): EstadoInstalar => {
    const instalada = instaladaAhora || esInstalada();
    return {
      visible: debeMostrarInstalar({ activo: op.activo, plataforma, instalada, nunca, araNon }),
      plataforma, aparato, safari: esSafariIos(ua), puedeInstalar: !!aviso, instalada,
    };
  };
  let foto = calcular();
  const cambio = () => { foto = calcular(); oyentes.forEach(f => f()); };

  return {
    iniciar() {
      if (iniciado) return;
      iniciado = true;
      ventana?.addEventListener('beforeinstallprompt', e => {
        e.preventDefault();
        aviso = e as AvisoNavegador;
        cambio();
      });
      ventana?.addEventListener('appinstalled', () => { aviso = null; instaladaAhora = true; cambio(); });
    },
    estado: () => foto,
    suscribir(f) { oyentes.add(f); return () => { oyentes.delete(f); }; },
    async instalar() {
      if (!aviso) return false;
      const a = aviso;
      aviso = null;
      try {
        await a.prompt();
        const r = await a.userChoice;
        if (r.outcome === 'accepted') instaladaAhora = true;
        return r.outcome === 'accepted';
      } catch {
        return false;
      } finally {
        cambio();
      }
    },
    araNon() { araNon = true; escribir(sesion, `${clave}-ara-non`); cambio(); },
    nunca() { nunca = true; escribir(local, `${clave}-nunca`); cambio(); },
  };
}
