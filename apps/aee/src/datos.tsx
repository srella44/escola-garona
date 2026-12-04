import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Ahora, EstadoAee } from '@garona/reglas-aee';
import { CODIGO_VERSION } from '@garona/actualizacion';
import { fuente } from './fuente';
import { clavePantalla, ErrorFuente, type Accion, type Instantanea, type Pantalla, type Perfil, type ResultadoAccion } from './fuente/tipos';

/*
 * Datos de la interfaz sobre la fuente elegida en el build (demo o API):
 * - sesión (perfil) y salida al acceso con un 401;
 * - caché en memoria por pantalla durante la sesión (nada personal en localStorage): se pinta
 *   lo último al instante y se refresca detrás, sin esqueletos grises;
 * - acciones con aviso, «Desfèr» cuando se puede deshacer, indicador «Sauvant…»,
 *   409 → mensaje y recarga (nunca se pisa en silencio), 422/400 → el `missatge` del servidor;
 *   409 VERSION (app de otra versión, ADR 0011) → nada aquí: tapa todo la pantalla «Ia ua version naua».
 */

export interface Aviso { id: number; tipo: 'ok' | 'error'; texto: string; deshacer?: () => void }

interface OpcionesHacer {
  /** Texto si la regla no da aviso propio. */
  ok?: string;
  /** Acción inversa (con la respuesta de la primera): muestra «Desfèr» en el aviso. */
  deshacer?: (r: ResultadoAccion) => Accion | null;
  /** Sin aviso de éxito (la pantalla ya enseña el resultado). */
  silencio?: boolean;
  /** Texto de éxito que manda sobre el aviso de la regla. */
  texto?: string;
}

interface Datos {
  modo: 'demo' | 'api';
  perfil: Perfil | null;
  /** null mientras se comprueba si hay una sesión abierta. */
  listo: boolean;
  fijarPerfil: (p: Perfil | null) => void;
  salir: () => Promise<void>;
  hacer: (a: Accion, op?: OpcionesHacer) => Promise<ResultadoAccion | null>;
  guardando: number;
  aviso: Aviso | null;
  avisar: (tipo: 'ok' | 'error', texto: string, deshacer?: () => void) => void;
  /** Muestra un error de la fuente (409 recarga; 401 vuelve al acceso). */
  fallo: (e: unknown) => void;
  cerrarAviso: () => void;
  /** Cambia con cada escritura: las pantallas montadas se vuelven a leer. */
  generacion: number;
  recargar: () => void;
  cache: Map<string, Instantanea>;
}

const Ctx = createContext<Datos | null>(null);

export function DatosProvider({ children }: { children: ReactNode }) {
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [listo, setListo] = useState(fuente.modo === 'demo');
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [guardando, setGuardando] = useState(0);
  const [generacion, setGeneracion] = useState(0);
  const cache = useRef(new Map<string, Instantanea>()).current;
  const n = useRef(0);

  // La demo avisa de cada cambio del estado en memoria: las pantallas se vuelven a pintar.
  useEffect(() => fuente.suscribir?.(() => setGeneracion(g => g + 1)), []);

  useEffect(() => {
    if (fuente.modo === 'demo') return;
    fuente.jo().then(p => { setPerfil(p); setListo(true); }).catch(() => setListo(true));
  }, []);

  const avisar = useCallback((tipo: 'ok' | 'error', texto: string, deshacer?: () => void) => {
    const id = ++n.current;
    setAviso({ id, tipo, texto, deshacer });
    window.setTimeout(() => setAviso(a => (a?.id === id ? null : a)), deshacer ? 7000 : tipo === 'error' ? 6000 : 4500);
  }, []);

  const recargar = useCallback(() => setGeneracion(g => g + 1), []);

  const fallo = useCallback((e: unknown) => {
    if (e instanceof ErrorFuente) {
      if (e.codigo === CODIGO_VERSION) return;
      if (e.estado === 401 && fuente.modo === 'api') {
        cache.clear();
        setPerfil(null);
        avisar('error', e.message);
        return;
      }
      if (e.estado === 409) {
        // Otro cambio llegó antes: se avisa y se vuelve a leer (nunca se pisa en silencio).
        avisar('error', `${e.message} S’an tornat a cargar es donades.`);
        recargar();
        return;
      }
      avisar('error', e.message);
      return;
    }
    console.error(e);
    avisar('error', 'Error inesperat. Torna-i a ensajar.');
  }, [avisar, cache, recargar]);

  const hacer = useCallback(async (a: Accion, op: OpcionesHacer = {}): Promise<ResultadoAccion | null> => {
    setGuardando(g => g + 1);
    try {
      const r = await fuente.hacer(a);
      const inversa = op.deshacer?.(r) ?? null;
      const texto = op.texto ?? r.aviso ?? op.ok;
      if (texto && !op.silencio) {
        avisar('ok', texto, inversa ? () => {
          setAviso(null);
          void (async () => {
            setGuardando(g => g + 1);
            try { await fuente.hacer(inversa); avisar('ok', 'Desfèt.'); } catch (e) { fallo(e); } finally { setGuardando(g => g - 1); recargar(); }
          })();
        } : undefined);
      }
      return r;
    } catch (e) {
      fallo(e);
      return null;
    } finally {
      setGuardando(g => g - 1);
      recargar();
    }
  }, [avisar, fallo, recargar]);

  const salir = useCallback(async () => {
    try { await fuente.sortir(); } catch { /* la sesión ya no valía */ }
    cache.clear();
    setPerfil(null);
  }, [cache]);

  const valor = useMemo<Datos>(() => ({
    modo: fuente.modo, perfil, listo, fijarPerfil: p => { cache.clear(); setPerfil(p); }, salir, hacer, guardando, aviso, avisar, fallo,
    cerrarAviso: () => setAviso(null), generacion, recargar, cache,
  }), [perfil, listo, salir, hacer, guardando, aviso, avisar, fallo, generacion, recargar, cache]);

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error('DatosProvider');
  return c;
}

/* ---------- Pantallas ---------- */

interface Leida { d: Instantanea | null; error: ErrorFuente | null; cargando: boolean; obsoleto: boolean }

/**
 * Lee una pantalla: lo último en caché al instante y la versión fresca detrás. Con `mantener`,
 * al cambiar de filtro o de mes se sigue viendo lo anterior (atenuado) hasta que llega lo nuevo.
 * Refrescar (tras una escritura, `generacion`) NUNCA vacía `d`: los datos se sustituyen en su sitio y lo que
 * hay dentro de la pantalla no se vuelve a montar (ADR 0018).
 */
export function useLectura(p: Pantalla | null, mantener = false): Leida {
  const app = useApp();
  const clave = p ? clavePantalla(p) : '';
  const [l, setL] = useState<Leida & { clave: string }>(() => ({ d: p ? app.cache.get(clave) ?? null : null, error: null, cargando: !!p, obsoleto: false, clave }));

  useEffect(() => {
    if (!p || fuente.leerYa) return;
    let vivo = true;
    setL(x => {
      const enCache = app.cache.get(clave);
      if (enCache) return { d: enCache, error: null, cargando: true, obsoleto: false, clave };
      if (x.clave === clave) return { ...x, error: null, cargando: true };
      return mantener && x.d ? { ...x, error: null, cargando: true, obsoleto: true, clave } : { d: null, error: null, cargando: true, obsoleto: false, clave };
    });
    fuente.leer(p).then(d => {
      app.cache.set(clave, d);
      if (vivo) setL({ d, error: null, cargando: false, obsoleto: false, clave });
    }).catch(e => {
      if (!vivo) return;
      if (e instanceof ErrorFuente && e.estado === 401) app.fallo(e);
      setL(x => ({ ...x, error: e instanceof ErrorFuente ? e : new ErrorFuente(500, 'Error inesperat.'), cargando: false }));
    });
    return () => { vivo = false; };
  }, [clave, app.generacion]);

  if (p && fuente.leerYa) return { d: fuente.leerYa(p), error: null, cargando: false, obsoleto: false };
  // Primer render con otra clave (antes del efecto): lo de la caché o, con `mantener`, lo anterior.
  if (l.clave !== clave) {
    const enCache = app.cache.get(clave);
    if (enCache) return { d: enCache, error: null, cargando: true, obsoleto: false };
    return mantener && l.d ? { d: l.d, error: null, cargando: true, obsoleto: true } : { d: null, error: null, cargando: true, obsoleto: false };
  }
  return l;
}

interface Pant {
  estado: EstadoAee;
  ahora: Ahora;
  versiones: Record<string, number>;
  extra: Record<string, unknown>;
  /** Actualizando detrás (lo que se ve es lo de la caché). */
  cargando: boolean;
}
const PantCtx = createContext<Pant | null>(null);

/**
 * Proporciona la instantánea de una pantalla a lo que hay dentro (`useDatos`). Mientras no hay
 * nada en caché, solo un texto discreto (sin esqueletos); si falla, el mensaje y «Tornar a ensajar».
 */
export function ConPantalla({ p, children, compacto = false, mantener = false }: { p: Pantalla; children: ReactNode; compacto?: boolean; mantener?: boolean }) {
  const { d, error, cargando, obsoleto } = useLectura(p, mantener);
  const { recargar } = useApp();
  if (!d) {
    if (error) {
      return (
        <div role="alert" className="mx-auto max-w-md rounded-2xl bg-error-suau px-4 py-3 text-sm font-semibold text-error">
          {error.message}
          <button className="ml-2 min-h-11 underline" onClick={recargar}>Tornar a ensajar</button>
        </div>
      );
    }
    return compacto ? null : <p className="py-10 text-center text-sm text-suau" aria-live="polite">Cargant…</p>;
  }
  // Siempre el MISMO envoltorio (solo cambian la clase y `aria-busy`): si apareciera y desapareciera mientras
  // llega lo nuevo, React volvería a montar todo lo de dentro y se perdería lo abierto, lo tecleado, los filtros
  // y el desplazamiento. (Una caja normal, no `contents`: así recibe el `space-y-*` del padre como antes.)
  return (
    <div className={obsoleto ? 'opacity-60 transition-opacity' : undefined} aria-busy={obsoleto || undefined}>
      <PantCtx.Provider value={{ ...d, cargando }}>{children}</PantCtx.Provider>
    </div>
  );
}

/**
 * Lo abierto (una fila desplegada, una hoja) cuyo elemento ya no está en los datos frescos (lo han borrado,
 * archivado o resuelto) se cierra solo, sin dejar el estado colgando para cuando vuelva a aparecer.
 */
export function useCerrarSiDesaparece(abierto: boolean, existe: boolean, cerrar: () => void) {
  const c = useRef(cerrar);
  c.current = cerrar;
  useEffect(() => { if (abierto && !existe) c.current(); }, [abierto, existe]);
}

/** Estado de la pantalla en la que se está + acciones. */
export function useDatos() {
  const p = useContext(PantCtx);
  const app = useApp();
  if (!p) throw new Error('ConPantalla');
  return { ...p, hacer: app.hacer, avisar: app.avisar, fallo: app.fallo, modo: app.modo };
}

/** Id de petición para operaciones idempotentes (uno por acción del usuario). */
export const idPeticion = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

/** Fecha de hoy para elegir el mes inicial antes de tener datos (la demo tiene su hora fija). */
export function hoyInicial(): string {
  if (fuente.demo) return fuente.demo.ahora.fecha;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

/** Valor que cambia solo cuando se deja de teclear (búsquedas que van al servidor). */
export function useRetardado<T>(v: T, ms = 300): T {
  const [r, setR] = useState(v);
  useEffect(() => { const t = window.setTimeout(() => setR(v), ms); return () => window.clearTimeout(t); }, [v, ms]);
  return r;
}
