import { ALUMNOS, TRIMESTRES, type Docente, type EstadoDemo, type Participacion } from './datos';
import { escenario, puedeEvaluar } from './logica';

/* Agrupación y orden de trabajo de las evaluaciones (pantallas «Auei», «Scenaris» y «Seguiment»). */

export const ordenEstado: Record<Participacion['estado'], number> = { 'En cors': 0, Pendent: 1, Acabada: 2, ABSENT: 3 };
export const ordenAlumno = (id: string) => ALUMNOS.findIndex(a => a.id === id);
export const abierta = (p: Participacion) => p.estado === 'Pendent' || p.estado === 'En cors';

export interface Grupo { clave: string; trimestreId: string; escenarioId: string; turno: number; parts: Participacion[] }

/** Agrupa evaluaciones por trimestre, escenario y turno (lo que un docente evalúa de una vez). */
export function agrupar(parts: readonly Participacion[]): Grupo[] {
  const m = new Map<string, Grupo>();
  for (const p of parts) {
    const clave = `${p.trimestreId}|${p.escenarioId}|${p.turno}`;
    const g = m.get(clave) ?? { clave, trimestreId: p.trimestreId, escenarioId: p.escenarioId, turno: p.turno, parts: [] };
    g.parts.push(p);
    m.set(clave, g);
  }
  const grupos = [...m.values()];
  for (const g of grupos) g.parts.sort((a, b) => ordenAlumno(a.alumnoId) - ordenAlumno(b.alumnoId));
  return grupos.sort((a, b) => a.trimestreId.localeCompare(b.trimestreId) || a.turno - b.turno
    || (escenario(a.escenarioId)?.nombre ?? '').localeCompare(escenario(b.escenarioId)?.nombre ?? ''));
}

/** Orden de trabajo: primero lo empezado, después lo pendiente; dentro, trimestre, turno y lista de clase. */
export function ordenTrabajo(a: Participacion, b: Participacion) {
  return ordenEstado[a.estado] - ordenEstado[b.estado] || a.trimestreId.localeCompare(b.trimestreId)
    || a.turno - b.turno || a.escenarioId.localeCompare(b.escenarioId) || ordenAlumno(a.alumnoId) - ordenAlumno(b.alumnoId);
}

/** Trimestre que abre la ficha si no se indica: el que tiene trabajo mío pendiente, si no el último con evaluaciones. */
export function trimestrePorDefecto(s: EstadoDemo, alumnoId: string, yo: Docente) {
  const parts = s.participaciones.filter(p => p.alumnoId === alumnoId);
  return TRIMESTRES.find(t => parts.some(p => p.trimestreId === t.id && abierta(p) && puedeEvaluar(yo, p)))?.id
    ?? [...TRIMESTRES].reverse().find(t => parts.some(p => p.trimestreId === t.id))?.id
    ?? TRIMESTRES[0].id;
}

