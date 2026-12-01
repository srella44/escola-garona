import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Docente, EstadoEscenaris } from '@garona/reglas-escenarios';
import { CODIGO_VERSION } from '@garona/actualizacion';
import { fuente } from './fuente';
import { actualizador } from './version';
import { aplicar } from './fuente/acciones';
import { ErrorFuente, mensajeError, type Accion, type ResultadoAccion } from './fuente/tipos';

/*
 * Datos del profesorado: el estado que da la fuente (demo o API) y las acciones. Cada acción se aplica
 * primero en local con las reglas del paquete (respuesta inmediata; el mismo mensaje sin ir al
 * servidor) y después se envía; las acciones van en cola, en orden. Si el servidor rechaza, se avisa y
 * se recarga el estado. Las notas de la rúbrica no recargan (cada toque es pequeño); el resto, sí.
 * 409 VERSION (app de otra versión, ADR 0011): ni aviso ni recarga; lo aplicado en local no se ha guardado,
 * así que la pantalla «Ia ua version naua» avisa de que se perderá.
 */
const esVersion = (e: unknown) => e instanceof ErrorFuente && e.codigo === CODIGO_VERSION;

interface Datos {
  estado: EstadoEscenaris;
  yo: Docente;
  ejecutar: (a: Accion, op?: { silencio?: boolean }) => Promise<ResultadoAccion>;
  recargar: () => Promise<void>;
  /** Peticiones aún en camino (indicador «Sauvant…»). */
  pendientes: number;
  aviso: { tipo: 'ok' | 'error'; texto: string } | null;
  avisar: (tipo: 'ok' | 'error', texto: string) => void;
}

const Ctx = createContext<Datos | null>(null);

export function DatosProvider({ inicial, yo, alCaducar, children }: {
  inicial: EstadoEscenaris; yo: Docente; alCaducar: () => void; children: ReactNode;
}) {
  const [estado, setEstado] = useState(inicial);
  const [aviso, setAviso] = useState<Datos['aviso']>(null);
  const [pendientes, setPendientes] = useState(0);
  const ref = useRef(estado);
  ref.current = estado;
  const cola = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => { setEstado(inicial); }, [inicial]);

  const avisar = useCallback((tipo: 'ok' | 'error', texto: string) => {
    setAviso({ tipo, texto });
    window.setTimeout(() => setAviso(a => (a?.texto === texto ? null : a)), 4500);
  }, []);

  const recargar = useCallback(async () => {
    try {
      const r = await fuente.estado();
      ref.current = r.estado;
      setEstado(r.estado);
    } catch (e) {
      if (esVersion(e)) return;
      if (e instanceof ErrorFuente && e.estado === 401) alCaducar();
      else avisar('error', mensajeError(e));
    }
  }, [alCaducar, avisar]);

  const ejecutar = useCallback((a: Accion, op: { silencio?: boolean } = {}): Promise<ResultadoAccion> => {
    const local = aplicar(ref.current, a, yo, new Date().toISOString());
    if (!local.ok) {
      if (!op.silencio && !local.conflicto) avisar('error', local.mensaje);
      return Promise.resolve(local);
    }
    ref.current = local.estado;
    setEstado(local.estado);
    // Demo: la fuente vuelve a aplicar la regla sobre su estado (con sus ids) y la pantalla se queda con ese.
    if (fuente.modo === 'demo') {
      return fuente.accion(a, local.estado).then(async r => {
        if (r.ok) {
          const e = await fuente.estado();
          ref.current = e.estado;
          setEstado(e.estado);
        }
        return r;
      });
    }
    setPendientes(n => n + 1);
    const p = cola.current.then(async (): Promise<ResultadoAccion> => {
      try {
        const r = await fuente.accion(a, local.estado);
        if (!r.ok) {
          if (!r.conflicto) avisar('error', r.mensaje);
          await recargar();
          return r;
        }
        if (a.t !== 'notas') await recargar();
        return r;
      } catch (e) {
        if (esVersion(e)) { actualizador.sinSauvar('accions', true); return { ok: false, mensaje: mensajeError(e) }; }
        if (e instanceof ErrorFuente && e.estado === 401) { alCaducar(); return { ok: false, mensaje: e.message }; }
        avisar('error', mensajeError(e));
        await recargar();
        return { ok: false, mensaje: mensajeError(e) };
      } finally {
        setPendientes(n => n - 1);
      }
    });
    cola.current = p;
    return p;
  }, [yo, avisar, recargar, alCaducar]);

  return <Ctx.Provider value={{ estado, yo, ejecutar, recargar, pendientes, aviso, avisar }}>{children}</Ctx.Provider>;
}

export function useDatos() {
  const c = useContext(Ctx);
  if (!c) throw new Error('DatosProvider');
  return c;
}
