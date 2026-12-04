import { NIVELES } from './alumnado';
import { nivelDeGrupo } from './importacion';

/** Rótulo del grupo del alumnado sin clase (va siempre el último). */
export const SIN_CLASE_TXT = 'Sense classa';

/**
 * Posición de una clase en el orden de la escuela: I3, I4, I5, 1èr… 6au (por `NIVELES`, también «P4» o
 * «3º B»); dentro del nivel, por la letra. Lo que no se reconoce va después de 6au y sin clase, al final.
 */
function rango(clase: string): number {
  const c = clase.trim();
  if (!c) return NIVELES.length + 1;
  const n = NIVELES.indexOf(nivelDeGrupo(c));
  return n < 0 ? NIVELES.length : n;
}

/** Comparador de clases en el orden de la escuela (I3 A, I3 B, I4 A… 1èr A… 6au C; «Sense classa» al final). */
export function compararClases(a: string, b: string): number {
  return rango(a) - rango(b) || a.trim().localeCompare(b.trim(), 'ca', { numeric: true, sensitivity: 'base' });
}

export interface GrupoClase<T> {
  /** Clase tal como está guardada (sin espacios a los lados); '' = sin clase. */
  clase: string;
  /** Lo que se enseña: la clase o «Sense classa». */
  titulo: string;
  filas: T[];
}

/**
 * Agrupa por clase en el orden de la escuela. Dentro de cada grupo se conserva el orden de entrada (quien
 * llama ya ha ordenado por nombre o por deuda). Solo salen grupos con alguna fila.
 */
export function agruparPorClase<T>(filas: T[], claseDe: (x: T) => string): GrupoClase<T>[] {
  const m = new Map<string, T[]>();
  for (const f of filas) {
    const c = (claseDe(f) ?? '').trim();
    const g = m.get(c);
    if (g) g.push(f); else m.set(c, [f]);
  }
  return [...m.keys()].sort(compararClases).map(clase => ({ clase, titulo: clase || SIN_CLASE_TXT, filas: m.get(clase)! }));
}
