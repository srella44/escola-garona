import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { AHORA_DEMO, type EstadoDemo } from './datos';
import { generarSesiones, type Ahora, type Resultado } from './logica';
import { estadoInicial } from './semilla';

/**
 * Deshacer: se calcula sobre el estado del momento en que se pulsa (no sobre una
 * copia antigua) y pasa por las mismas reglas, así que queda en el registro.
 */
export type Deshacer = (s: EstadoDemo) => Resultado;
export interface Aviso { id: number; tipo: 'ok' | 'error'; texto: string; deshacer?: Deshacer }

interface Demo {
  estado: EstadoDemo;
  ahora: Ahora;
  /** Aplica el resultado de una regla: si es correcto guarda el estado (y regenera sesiones, como el job diario); si no, avisa del error. */
  ejecutar: (r: Resultado, okTexto?: string, deshacer?: Deshacer) => boolean;
  reiniciar: () => void;
  /** Sustituye el estado (p. ej. tras un intento de acceso, que cuenta intentos aunque falle). */
  fijar: (s: EstadoDemo) => void;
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
  const guardar = (s: EstadoDemo) => { ref.current = s; set(s); };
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
