import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

/** Pantallas del profesorado. Navegación en memoria (sin router): también sirve en la demo de un solo fichero. */
export type Ruta =
  | { v: 'inici' }
  | { v: 'clase'; claseId: string }
  | { v: 'tutoria' }
  | { v: 'estadisticas'; claseId: string }
  | { v: 'ficha'; alumnoId: string; lista: string[]; trimestreId?: string; partId?: string;
      /** Turno que se mantiene al pasar al alumno anterior o siguiente (evaluar un grupo seguido). */ turno?: number;
      /** Al abrir, bajar directamente a la rúbrica. */ foco?: boolean }
  | { v: 'informe'; alumnoId: string; trimestreId: string }
  /** Evaluar por indicador: un indicador y todo el grupo (escenario · trimestre · turno) con la misma rúbrica. */
  | { v: 'indicador'; clave: string; rubricaId: string; indicadorId?: string }
  | { v: 'avalorar' } | { v: 'alumnat' } | { v: 'informes' }
  | { v: 'mesScenaris' }
  | { v: 'scenaris' }
  | { v: 'seguiment'; general: boolean }
  | { v: 'eleccions'; claseId?: string; turnoId?: string }
  /* Consòla (dirección y administración): la lista de secciones y cada sección. */
  | { v: 'consola' } | { v: 'cAlumnat' } | { v: 'cProfessorat' } | { v: 'cTutories' } | { v: 'cScenaris' }
  | { v: 'cEscenari'; id: string | null } | { v: 'cInformes'; claseId?: string; trimestreId?: string } | { v: 'cWeb' } | { v: 'cTrimestres' } | { v: 'resum' } | { v: 'config' };

interface Sesion {
  ruta: Ruta;
  /** Abre una pantalla y recuerda la anterior para «Tornar». */
  ir: (r: Ruta) => void;
  /** Cambia la pantalla actual sin apilar (filtros internos, alumno anterior/siguiente). */
  reemplazar: (r: Ruta) => void;
  /** Pantalla de primer nivel (menú): vacía la pila. */
  raiz: (r: Ruta) => void;
  tornar: () => void;
  /** Cerrar sesión (la API; en la demo, nada). */
  salir: () => void;
  /** Solo demo: ver la web del alumnado. */
  verAlumnat: () => void;
}

const Ctx = createContext<Sesion | null>(null);
const SECCIONES_CONSOLA = new Set(['cAlumnat', 'cProfessorat', 'cTutories', 'cScenaris', 'cEscenari', 'cInformes', 'cWeb', 'cTrimestres', 'resum', 'config']);

export function SesionProvider({ salir, verAlumnat, children }: { salir: () => void; verAlumnat: () => void; children: ReactNode }) {
  const [pila, setPila] = useState<Ruta[]>([{ v: 'inici' }]);
  const ruta = pila[pila.length - 1];
  const ir = useCallback((r: Ruta) => setPila(p => [...p, r]), []);
  const reemplazar = useCallback((r: Ruta) => setPila(p => [...p.slice(0, -1), r]), []);
  // Las secciones de la Consòla vuelven a la lista de secciones.
  const raiz = useCallback((r: Ruta) => setPila(r.v === 'inici' ? [r] : SECCIONES_CONSOLA.has(r.v) ? [{ v: 'inici' }, { v: 'consola' }, r] : [{ v: 'inici' }, r]), []);
  const tornar = useCallback(() => setPila(p => (p.length > 1 ? p.slice(0, -1) : p)), []);
  // Cada pantalla nueva empieza arriba (la pila cambia de longitud o de vista).
  const clave = `${pila.length}:${ruta.v}`;
  useEffect(() => { window.scrollTo(0, 0); }, [clave]);
  return <Ctx.Provider value={{ ruta, ir, reemplazar, raiz, tornar, salir, verAlumnat }}>{children}</Ctx.Provider>;
}

export function useSesion() {
  const c = useContext(Ctx);
  if (!c) throw new Error('SesionProvider');
  return c;
}
