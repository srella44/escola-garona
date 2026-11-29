import { createContext, useContext, useState, type ReactNode } from 'react';
import { estadoInicial, type EstadoDemo } from './datos';

interface Demo {
  estado: EstadoDemo;
  set: (s: EstadoDemo) => void;
  enlace: boolean;
  setEnlace: (v: boolean) => void;
  reiniciar: () => void;
  aviso: { tipo: 'ok' | 'error'; texto: string } | null;
  avisar: (tipo: 'ok' | 'error', texto: string) => void;
}

const Ctx = createContext<Demo | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const [estado, set] = useState(estadoInicial);
  const [enlace, setEnlace] = useState(false);
  const [aviso, setAviso] = useState<Demo['aviso']>(null);
  const avisar = (tipo: 'ok' | 'error', texto: string) => {
    setAviso({ tipo, texto });
    window.setTimeout(() => setAviso(a => (a?.texto === texto ? null : a)), 4500);
  };
  return (
    <Ctx.Provider value={{ estado, set, enlace, setEnlace, aviso, avisar, reiniciar: () => set(estadoInicial()) }}>
      {children}
    </Ctx.Provider>
  );
}

export function useDemo() {
  const c = useContext(Ctx);
  if (!c) throw new Error('DemoProvider');
  return c;
}
