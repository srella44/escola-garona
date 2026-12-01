import type { Nivel } from './etapas';

/** Plazas por clase, escenario y turno. */
export const CUPO = 3;

/**
 * Una plaza ocupada: sale de una elección o de una evaluación
 * (participación no anulada). Las dos fuentes se juntan aquí y se cuentan
 * por alumno distinto, así una elección ya enlazada no cuenta dos veces.
 * Un turno marcado «ABSENT» (no realizado) no es una plaza: no se incluye.
 */
export interface Plaza {
  alumnoId: string;
  escenarioId: string;
  trimestreId: string;
  turno: number;
  /** Clase del alumno en el curso de ese trimestre; null si no consta. */
  claseId: string | null;
  origen: 'eleccion' | 'evaluacion';
}

export interface ClaseNivel {
  id: string;
  nivel: Nivel;
}

export interface Hueco {
  claseId: string;
  escenarioId: string;
  trimestreId: string;
  turno: number;
}

/** Alumnos distintos de una clase en un escenario y turno. */
export function ocupacion(plazas: readonly Plaza[], hueco: Hueco, excluirAlumnoId?: string): number {
  const alumnos = new Set<string>();
  for (const p of plazas) {
    if (p.claseId === hueco.claseId && p.escenarioId === hueco.escenarioId &&
      p.trimestreId === hueco.trimestreId && p.turno === hueco.turno && p.alumnoId !== excluirAlumnoId) {
      alumnos.add(p.alumnoId);
    }
  }
  return alumnos.size;
}

/** ¿El alumno ya eligió o realizó este escenario, en cualquier trimestre o curso? */
export function yaRealizado(
  historial: readonly Plaza[],
  alumnoId: string,
  escenarioId: string,
  /** Al corregir la elección de un turno, esa elección no cuenta contra sí misma. */
  ignorar?: { trimestreId: string; turno: number },
): boolean {
  return historial.some(p => p.alumnoId === alumnoId && p.escenarioId === escenarioId &&
    !(ignorar && p.origen === 'eleccion' && p.trimestreId === ignorar.trimestreId && p.turno === ignorar.turno));
}

/**
 * Otra clase del mismo nivel que ya pasa del cupo en ese escenario y turno.
 * Solo una clase por nivel puede usar la 4.ª plaza que concede un tutor.
 */
export function claseConCuartaPlaza(
  plazas: readonly Plaza[], clases: readonly ClaseNivel[], hueco: Hueco, nivel: Nivel,
): ClaseNivel | undefined {
  return clases.find(c => c.id !== hueco.claseId && c.nivel === nivel &&
    ocupacion(plazas, { ...hueco, claseId: c.id }) > CUPO);
}

export type EstadoOcupacion = 'libre' | 'completo' | 'excepcion';

export function estadoOcupacion(ocupadas: number): EstadoOcupacion {
  if (ocupadas < CUPO) return 'libre';
  if (ocupadas === CUPO) return 'completo';
  return 'excepcion';
}

/** Texto de ocupación: «2/3», «3/3», «5/3». La interfaz añade «COMPLÈT» o «excepcion». */
export function textoOcupacion(ocupadas: number): string {
  return `${ocupadas}/${CUPO}`;
}
