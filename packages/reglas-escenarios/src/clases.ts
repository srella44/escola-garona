import { abierta } from './evaluacion';
import type { Alumno, Eleccion, EstadoEscenaris, Participacion, Trimestre, TurnoEleccion } from './tipos';

/*
 * Pestaña «Classes»: el centro de un vistazo (un nivel por fila, una pastilla por grupo con sus pendientes) y,
 * dentro de una clase, una fila por alumno con el escenario del turno y su estado, las cuatro cifras de la
 * cabecera y la agrupación por tareas («Per estat»). Consultas puras sobre el estado (nada se escribe).
 */

/** Trimestre «de ahora»: el primero sin barrar con evaluaciones abiertas o elecciones por hacer; si no, el último sin barrar. */
export function trimestreActual(s: EstadoEscenaris): Trimestre | undefined {
  const abiertos = s.trimestres.filter(t => !t.cerrado);
  return abiertos.find(t => s.participaciones.some(p => p.trimestreId === t.id && abierta(p)))
    ?? abiertos.find(t => s.turnos.some(x => x.trimestreId === t.id && x.abierto))
    ?? [...abiertos].reverse().find(t => s.elecciones.some(e => e.trimestreId === t.id))
    ?? abiertos[0] ?? s.trimestres.at(-1);
}

export const turnosTrimestre = (s: EstadoEscenaris, trimestreId: string): TurnoEleccion[] =>
  s.turnos.filter(t => t.trimestreId === trimestreId).sort((a, b) => a.numero - b.numero);

/**
 * Turno «de ahora» de un trimestre: el abierto al alumnado; en una clase, el primero con evaluaciones abiertas
 * de su alumnado; si no, el último con elecciones (de la clase, si se
 * da); si no, el primero. null si el trimestre no tiene turnos.
 */
export function turnoActual(s: EstadoEscenaris, trimestreId: string, claseId?: string): number | null {
  const ts = turnosTrimestre(s, trimestreId);
  if (!ts.length) return null;
  const abierto = ts.find(t => t.abierto);
  if (abierto) return abierto.numero;
  // En una clase, primero el turno con evaluaciones aún por hacer de su alumnado.
  if (claseId) {
    const ids = new Set(s.alumnos.filter(a => a.claseId === claseId).map(a => a.id));
    const pend = ts.find(t => s.participaciones.some(p => p.trimestreId === trimestreId && p.turno === t.numero && ids.has(p.alumnoId) && abierta(p)));
    if (pend) return pend.numero;
  }
  const con = ts.filter(t => s.elecciones.some(e => e.trimestreId === trimestreId && e.turno === t.numero && (!claseId || e.claseId === claseId)));
  return (con.at(-1) ?? ts[0]).numero;
}

/** Estado de un alumno en un turno: el de su evaluación, o lo que falta («enregistrada» sin ficha, «sense» sin escenario). */
export type EstadoFilaClase = 'Acabada' | 'En cors' | 'Pendent' | 'ABSENT' | 'no-realizat' | 'enregistrada' | 'sense';
export interface FilaClase { alumno: Alumno; eleccion?: Eleccion; participacion?: Participacion; estado: EstadoFilaClase }

/** Una fila por alumno de la clase (por nombre), con su escenario y estado en ese trimestre y turno. */
export function filasClase(s: EstadoEscenaris, claseId: string, trimestreId: string, turno: number | null): FilaClase[] {
  return s.alumnos.filter(a => a.claseId === claseId).sort((a, b) => a.nombre.localeCompare(b.nombre)).map(alumno => {
    const eleccion = turno === null ? undefined : s.elecciones.find(e => e.alumnoId === alumno.id && e.trimestreId === trimestreId && e.turno === turno);
    const participacion = turno === null ? undefined : s.participaciones.find(p => p.alumnoId === alumno.id && p.trimestreId === trimestreId && p.turno === turno);
    const estado: EstadoFilaClase = participacion ? participacion.estado
      : eleccion?.estado === 'ABSENT' ? 'no-realizat' : eleccion ? 'enregistrada' : 'sense';
    return { alumno, ...(eleccion ? { eleccion } : {}), ...(participacion ? { participacion } : {}), estado };
  });
}

/** Las cuatro cifras de la cabecera de la clase. */
export function cifrasClase(f: readonly FilaClase[]) {
  return {
    alumnes: f.length,
    avaloradi: f.filter(x => x.estado === 'Acabada').length,
    pendentes: f.filter(x => x.estado === 'Pendent' || x.estado === 'En cors').length,
    senseScenari: f.filter(x => x.estado === 'sense').length,
  };
}

/** «Per estat»: lo que toca hacer primero. */
export function gruposPorEstado(f: readonly FilaClase[]) {
  return {
    pendientes: f.filter(x => x.estado === 'En cors' || x.estado === 'Pendent').sort((a, b) => Number(b.estado === 'En cors') - Number(a.estado === 'En cors')),
    sinEscenario: f.filter(x => x.estado === 'sense'),
    sinFicha: f.filter(x => x.estado === 'enregistrada'),
    avaluados: f.filter(x => x.estado === 'Acabada'),
    otros: f.filter(x => x.estado === 'ABSENT' || x.estado === 'no-realizat'),
  };
}

/** «Per scenari»: los alumnos de cada escenario del turno (en orden de nombre de escenario) y, al final, sin escenario. */
export function gruposPorEscenario(s: EstadoEscenaris, f: readonly FilaClase[]) {
  const ids = [...new Set(f.map(x => x.eleccion?.escenarioId).filter((x): x is string => !!x))];
  const nombre = (id: string) => s.escenarios.find(e => e.id === id)?.nombre ?? '—';
  return {
    escenarios: ids.sort((a, b) => nombre(a).localeCompare(nombre(b))).map(id => ({ escenarioId: id, filas: f.filter(x => x.eleccion?.escenarioId === id) })),
    sin: f.filter(x => !x.eleccion?.escenarioId),
  };
}

/** Evaluaciones abiertas (Pendent o En cors) del alumnado de una clase en un trimestre: el número de cada pastilla. */
export function pendientesClase(s: EstadoEscenaris, claseId: string, trimestreId: string): { pendientes: number; total: number } {
  const ids = new Set(s.alumnos.filter(a => a.claseId === claseId).map(a => a.id));
  const ps = s.participaciones.filter(p => p.trimestreId === trimestreId && ids.has(p.alumnoId) && p.estado !== 'ABSENT');
  return { pendientes: ps.filter(abierta).length, total: ps.length };
}
