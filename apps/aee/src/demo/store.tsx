import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { generarSesiones, sellarRegistro, type Ahora, type EstadoAee, type Resultado } from '@garona/reglas-aee';
import { AHORA_DEMO, estadoInicial } from './semilla';

/**
 * Deshacer: se calcula sobre el estado del momento en que se pulsa (no sobre una
 * copia antigua) y pasa por las mismas reglas, así que queda en el registro.
 */
export type Deshacer = (s: EstadoAee) => Resultado;
export interface Aviso { id: number; tipo: 'ok' | 'error'; texto: string; deshacer?: Deshacer }

interface Demo {
  estado: EstadoAee;
  ahora: Ahora;
  /** Aplica el resultado de una regla: si es correcto guarda el estado (y regenera sesiones, como el job diario); si no, avisa del error. */
  ejecutar: (r: Resultado, okTexto?: string, deshacer?: Deshacer) => boolean;
  reiniciar: () => void;
  /** Sustituye el estado (p. ej. tras un intento de acceso, que cuenta intentos aunque falle). */
  fijar: (s: EstadoAee) => void;
  aviso: Aviso | null;
  avisar: (tipo: 'ok' | 'error', texto: string, deshacer?: Deshacer) => void;
  /** Ejecuta el «Desfèr» del aviso visible. */
  deshacerAviso: () => void;
  cerrarAviso: () => void;
}

const Ctx = createContext<Demo | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const [estado, set] = useState(estadoInicial);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const ref = useRef(estado);
  ref.current = estado;
  const n = useRef(0);
  // Las reglas no leen el reloj: el registro de cambios se sella aquí, al guardar (en el servidor, al insertar).
  const guardar = (s0: EstadoAee) => { const s = sellarRegistro(s0, new Date().toISOString()); ref.current = s; set(s); };
  const avisar = (tipo: 'ok' | 'error', texto: string, deshacer?: Deshacer) => {
    const id = ++n.current;
    setAviso({ id, tipo, texto, deshacer });
    window.setTimeout(() => setAviso(a => (a?.id === id ? null : a)), deshacer ? 7000 : 4500);
  };
  const ejecutar = (r: Resultado, okTexto?: string, deshacer?: Deshacer) => {
    if (!r.ok) { avisar('error', r.mensaje); return false; }
    guardar(generarSesiones(r.estado, AHORA_DEMO));
    const t = r.aviso ?? okTexto;
    if (t) avisar('ok', t, deshacer);
    return true;
  };
  const deshacerAviso = () => {
    const d = aviso?.deshacer;
    setAviso(null);
    if (d) ejecutar(d(ref.current), 'Desfèt.');
  };
  return (
    <Ctx.Provider value={{
      estado, ahora: AHORA_DEMO, ejecutar, aviso, avisar, deshacerAviso, cerrarAviso: () => setAviso(null),
      reiniciar: () => guardar(estadoInicial()), fijar: guardar,
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useDemo() {
  const c = useContext(Ctx);
  if (!c) throw new Error('DemoProvider');
  return c;
}
