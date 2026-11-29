import { createContext, useContext, useState, type ReactNode } from 'react';
import { AHORA_DEMO, type EstadoDemo } from './datos';
import { generarSesiones, type Ahora, type Resultado } from './logica';
import { estadoInicial } from './semilla';

interface Demo {
  estado: EstadoDemo;
  ahora: Ahora;
  /** Aplica el resultado de una regla: si es correcto guarda el estado (y regenera sesiones, como el job diario); si no, avisa del error. */
  ejecutar: (r: Resultado, okTexto?: string) => boolean;
  reiniciar: () => void;
  /** Sustituye el estado (p. ej. tras un intento de acceso, que cuenta intentos aunque falle). */
  fijar: (s: EstadoDemo) => void;
  aviso: { tipo: 'ok' | 'error'; texto: string } | null;
  avisar: (tipo: 'ok' | 'error', texto: string) => void;
}

const Ctx = createContext<Demo | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const [estado, set] = useState(estadoInicial);
  const [aviso, setAviso] = useState<Demo['aviso']>(null);
  const avisar = (tipo: 'ok' | 'error', texto: string) => {
    setAviso({ tipo, texto });
    window.setTimeout(() => setAviso(a => (a?.texto === texto ? null : a)), 4500);
  };
  const ejecutar = (r: Resultado, okTexto?: string) => {
    if (!r.ok) { avisar('error', r.mensaje); return false; }
    set(generarSesiones(r.estado, AHORA_DEMO));
    const t = r.aviso ?? okTexto;
    if (t) avisar('ok', t);
    return true;
  };
  return (
    <Ctx.Provider value={{ estado, ahora: AHORA_DEMO, ejecutar, aviso, avisar, reiniciar: () => set(estadoInicial()), fijar: set }}>
      {children}
    </Ctx.Provider>
  );
}

export function useDemo() {
  const c = useContext(Ctx);
  if (!c) throw new Error('DemoProvider');
  return c;
}
