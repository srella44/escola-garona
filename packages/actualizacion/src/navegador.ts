/*
 * Lado navegador: vigila si hay otra versión desplegada y la aplica.
 *
 * - `/version.json` al arrancar, al volver a la app (focus, visibilitychange, online, pageshow: la página
 *   recuperada de la caché de atrás/adelante de Safari) y cada 5 minutos.
 * - La API también avisa (409 VERSION): `avisarServidor(versio)`.
 * - «Actualizar ara»: el service worker en espera pasa a activo (mensaje `saltar-espera`), se borran
 *   las cachés de la carcasa y se recarga. La carcasa va «red primero», así que la recarga trae la nueva.
 * - Sin bucles: antes de recargar se apunta en sessionStorage a qué versión se iba. Si tras recargar
 *   sigue llegando otra (propagación de la CDN), «Actualizant…» y otro intento con espera creciente.
 *
 * Todo lo del navegador se inyecta (pruebas sin DOM).
 */
import { esperaReintento, hayQueActualizar, INTERVALO_MS, leerFicheroVersion, leerRegistro, RUTA_VERSION, CABECERA_VERSION, type RegistroActualizacion } from './index';

export type Estado =
  | { fase: 'al-dia'; sinSauvar: boolean }
  /** Hay otra versión: pantalla con «Actualizar ara». */
  | { fase: 'nova'; desplegada: string; sinSauvar: boolean }
  /**
   * Recargando (`espera` null) o, si tras recargar aún llega la versión vieja, esperando `espera` ms
   * para reintentar solo.
   */
  | { fase: 'actualizant'; desplegada: string; intento: number; espera: number | null; sinSauvar: boolean };

interface AlmacenSimple { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
interface Oyentes { addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void }
interface RegistroSw { waiting?: { postMessage(m: unknown): void } | null; update?: () => Promise<unknown> }

export interface OpcionesActualizador {
  /** Versión de este cliente (la del build). */
  version: string;
  /** Prefijo de las cachés del service worker de la app (se borran al actualizar). */
  prefijoCache?: string;
  url?: string;
  intervaloMs?: number;
  /** Clave en sessionStorage del registro anti-bucle. */
  clave?: string;
  pedir?: (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>;
  almacen?: AlmacenSimple | null;
  ventana?: Oyentes | null;
  documento?: (Oyentes & { visibilityState?: string }) | null;
  registroSw?: () => Promise<RegistroSw | null | undefined>;
  caches?: { keys(): Promise<string[]>; delete(k: string): Promise<boolean> } | null;
  recargar?: () => void;
  ahora?: () => number;
  temporizador?: { poner(f: () => void, ms: number): unknown; quitar(id: unknown): void; cada(f: () => void, ms: number): unknown; parar(id: unknown): void };
}

export interface Actualizador {
  readonly version: string;
  estado(): Estado;
  suscribir(f: () => void): () => void;
  /** Empieza a vigilar (devuelve la función que para). */
  iniciar(): () => void;
  /** Mira `/version.json` ahora. */
  comprobar(): Promise<void>;
  /** La API ha respondido 409 VERSION con esta versión desplegada. */
  avisarServidor(desplegada: string | null | undefined): void;
  /** «Actualizar ara». */
  actualizar(): Promise<void>;
  /** Cabeceras para cada llamada a la API. */
  cabeceras(): Record<string, string>;
  /** Una pantalla tiene (o ya no) cambios sin sauvar que la recarga perdería. */
  sinSauvar(clave: string, hay: boolean): void;
}

const MIN_ENTRE_COMPROBACIONES = 5_000;

export function crearActualizador(op: OpcionesActualizador): Actualizador {
  const version = op.version;
  const url = op.url ?? RUTA_VERSION;
  const clave = op.clave ?? 'garona-actualizacion';
  const ahora = op.ahora ?? (() => Date.now());
  const pedir = op.pedir ?? (u => fetch(u, { cache: 'no-store', credentials: 'same-origin', headers: { Accept: 'application/json' } }));
  const almacen = op.almacen === undefined ? sesion() : op.almacen;
  const ventana = op.ventana === undefined ? (typeof window === 'undefined' ? null : window) : op.ventana;
  const documento = op.documento === undefined ? (typeof document === 'undefined' ? null : document) : op.documento;
  const recargar = op.recargar ?? (() => location.reload());
  const caches_ = op.caches === undefined ? (typeof caches === 'undefined' ? null : caches) : op.caches;
  const registroSw = op.registroSw ?? (async () => (typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? navigator.serviceWorker.getRegistration() : null));
  const t = op.temporizador ?? {
    poner: (f: () => void, ms: number) => setTimeout(f, ms), quitar: (id: unknown) => clearTimeout(id as number),
    cada: (f: () => void, ms: number) => setInterval(f, ms), parar: (id: unknown) => clearInterval(id as number),
  };

  const pendientes = new Set<string>();
  let estado: Estado = { fase: 'al-dia', sinSauvar: false };
  const oyentes = new Set<() => void>();
  let enCurso: Promise<void> | null = null;
  let ultima = -Infinity;
  let reintento: unknown = null;
  let actualizando = false;

  const fijar = (e: Estado) => { estado = e; oyentes.forEach(f => f()); };

  function leer(): RegistroActualizacion | null {
    try { return leerRegistro(almacen?.getItem(clave) ?? null); } catch { return null; }
  }
  function escribir(r: RegistroActualizacion | null) {
    try { if (r) almacen?.setItem(clave, JSON.stringify(r)); else almacen?.removeItem(clave); } catch { /* sin almacenamiento */ }
  }

  /** Coincide con lo desplegado: todo en orden (y se olvida cualquier actualización a medias). */
  function alDia() {
    escribir(null);
    if (reintento !== null) { t.quitar(reintento); reintento = null; }
    if (estado.fase !== 'al-dia' && !actualizando) fijar({ fase: 'al-dia', sinSauvar: pendientes.size > 0 });
  }

  function distinta(desplegada: string) {
    if (actualizando) return;
    const r = leer();
    if (r) {
      // Ya se recargó para actualizar y sigue llegando otra versión: reintento con espera creciente.
      const espera = esperaReintento(r.intentos);
      fijar({ fase: 'actualizant', desplegada, intento: r.intentos, espera, sinSauvar: pendientes.size > 0 });
      if (reintento === null) reintento = t.poner(() => { reintento = null; void a.actualizar(); }, espera);
      return;
    }
    if (estado.fase === 'nova' && estado.desplegada === desplegada) return;
    fijar({ fase: 'nova', desplegada, sinSauvar: pendientes.size > 0 });
  }

  const a: Actualizador = {
    version,
    estado: () => estado,
    suscribir(f) { oyentes.add(f); return () => { oyentes.delete(f); }; },
    cabeceras: () => ({ [CABECERA_VERSION]: version }),

    comprobar() {
      if (enCurso) return enCurso;
      ultima = ahora();
      enCurso = (async () => {
        try {
          const r = await pedir(`${url}?t=${ultima}`);
          if (!r.ok) return;
          const v = leerFicheroVersion(await r.json());
          if (!v) return;
          if (hayQueActualizar(version, v)) distinta(v);
          else alDia();
        } catch {
          /* sin conexión: ya se mirará */
        } finally {
          enCurso = null;
        }
      })();
      return enCurso;
    },

    avisarServidor(desplegada) {
      // El servidor dice que somos de otra versión: aunque no sepamos cuál, hay que actualizar.
      distinta(desplegada && hayQueActualizar(version, desplegada) ? desplegada : estado.fase === 'al-dia' ? '?' : estado.desplegada);
    },

    async actualizar() {
      if (actualizando) return;
      actualizando = true;
      if (reintento !== null) { t.quitar(reintento); reintento = null; }
      const previo = leer();
      const desplegada = estado.fase === 'al-dia' ? '?' : estado.desplegada;
      const intento = (previo?.intentos ?? 0) + 1;
      escribir({ objetivo: desplegada, intentos: intento, desde: previo?.desde ?? ahora() });
      estado = { fase: 'actualizant', desplegada, intento, espera: null, sinSauvar: pendientes.size > 0 };
      oyentes.forEach(f => f());
      try {
        const reg = await registroSw().catch(() => null);
        reg?.waiting?.postMessage({ tipo: 'saltar-espera' });
        await reg?.update?.().catch(() => undefined);
        if (caches_ && op.prefijoCache) {
          const ks = await caches_.keys();
          await Promise.all(ks.filter(k => k.startsWith(op.prefijoCache!)).map(k => caches_.delete(k)));
        }
      } catch {
        /* la recarga basta: la carcasa va «red primero» */
      }
      recargar();
    },

    sinSauvar(c, hay) {
      const antes = pendientes.size > 0;
      if (hay) pendientes.add(c); else pendientes.delete(c);
      if (antes !== pendientes.size > 0) fijar({ ...estado, sinSauvar: pendientes.size > 0 });
    },

    iniciar() {
      const quizas = () => { if (ahora() - ultima >= MIN_ENTRE_COMPROBACIONES) void a.comprobar(); };
      const alVer = () => { if (!documento || documento.visibilityState !== 'hidden') quizas(); };
      ventana?.addEventListener('focus', quizas);
      ventana?.addEventListener('online', quizas);
      ventana?.addEventListener('pageshow', quizas);
      documento?.addEventListener('visibilitychange', alVer);
      const id = t.cada(quizas, op.intervaloMs ?? INTERVALO_MS);
      void a.comprobar();
      return () => {
        ventana?.removeEventListener('focus', quizas);
        ventana?.removeEventListener('online', quizas);
        ventana?.removeEventListener('pageshow', quizas);
        documento?.removeEventListener('visibilitychange', alVer);
        t.parar(id);
        if (reintento !== null) { t.quitar(reintento); reintento = null; }
      };
    },
  };
  return a;
}

function sesion(): AlmacenSimple | null {
  try { return typeof sessionStorage === 'undefined' ? null : sessionStorage; } catch { return null; }
}

/** Actualizador que nunca avisa (demo sin servidor, desarrollo). */
export function actualizadorInactivo(version = 'demo'): Actualizador {
  const e: Estado = { fase: 'al-dia', sinSauvar: false };
  return {
    version, estado: () => e, suscribir: () => () => undefined, iniciar: () => () => undefined, comprobar: async () => undefined,
    avisarServidor: () => undefined, actualizar: async () => undefined, cabeceras: () => ({}), sinSauvar: () => undefined,
  };
}
