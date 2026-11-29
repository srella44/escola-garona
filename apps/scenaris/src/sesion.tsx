import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { DOCENTES, type Docente } from './demo/datos';

/** Pantallas del profesorado. Navegación en memoria (sin router) para la demo de un solo fichero. */
export type Ruta =
  | { v: 'inici' }
  | { v: 'clase'; claseId: string }
  | { v: 'tutoria' }
  | { v: 'estadisticas'; claseId: string }
  | { v: 'ficha'; alumnoId: string; lista: string[]; trimestreId?: string; partId?: string;
      /** Turno que se mantiene al pasar al alumno anterior o siguiente (evaluar un grupo seguido). */ turno?: number;
      /** Al abrir, bajar directamente a la rúbrica. */ foco?: boolean }
  | { v: 'informe'; alumnoId: string; trimestreId: string }
  | { v: 'mesScenaris' }
  | { v: 'scenaris' }
  | { v: 'seguiment'; general: boolean }
  | { v: 'eleccions'; claseId?: string; turnoId?: string }
  | { v: 'resum' } | { v: 'centre' } | { v: 'adminScenaris' } | { v: 'adminAvaloracions' } | { v: 'config' };

interface Sesion {
  /** Demo: vista del profesorado o web del alumnado. */
  modo: 'professorat' | 'alumnat';
  setModo: (m: 'professorat' | 'alumnat') => void;
  yo: Docente;
  setYo: (id: string) => void;
  ruta: Ruta;
  /** Abre una pantalla y recuerda la anterior para «Tornar». */
  ir: (r: Ruta) => void;
  /** Cambia la pantalla actual sin apilar (filtros internos, alumno anterior/siguiente). */
  reemplazar: (r: Ruta) => void;
  /** Pantalla de primer nivel (menú): vacía la pila. */
  raiz: (r: Ruta) => void;
  tornar: () => void;
}

const Ctx = createContext<Sesion | null>(null);

export function SesionProvider({ children }: { children: ReactNode }) {
  const [yoId, setYoId] = useState('d-t4b');
  const [modo, setModo] = useState<'professorat' | 'alumnat'>('professorat');
  const [pila, setPila] = useState<Ruta[]>([{ v: 'inici' }]);
  const ruta = pila[pila.length - 1];
  const ir = useCallback((r: Ruta) => setPila(p => [...p, r]), []);
  const reemplazar = useCallback((r: Ruta) => setPila(p => [...p.slice(0, -1), r]), []);
  const raiz = useCallback((r: Ruta) => setPila(r.v === 'inici' ? [r] : [{ v: 'inici' }, r]), []);
  const tornar = useCallback(() => setPila(p => (p.length > 1 ? p.slice(0, -1) : p)), []);
  // Cada pantalla nueva empieza arriba (la pila cambia de longitud o de vista).
  const clave = `${pila.length}:${ruta.v}`;
  useEffect(() => { window.scrollTo(0, 0); }, [clave]);
  const yo = DOCENTES.find(d => d.id === yoId)!;
  const setYo = (id: string) => { setYoId(id); setPila([{ v: 'inici' }]); };
  return <Ctx.Provider value={{ modo, setModo, yo, setYo, ruta, ir, reemplazar, raiz, tornar }}>{children}</Ctx.Provider>;
}

export function useSesion() {
  const c = useContext(Ctx);
  if (!c) throw new Error('SesionProvider');
  return c;
}
