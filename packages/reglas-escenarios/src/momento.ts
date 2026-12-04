import { alumnosDeClase, clasesTutor, esDireccion, indicadoresDe, trimestre } from './base';
import { esResponsable, sustituidosPor } from './efectivo';
import { eleccionDe } from './elecciones';
import { abierta, agrupar, ordenTrabajo, type Grupo } from './evaluacion';
import type { Docente, EstadoEscenaris, Participacion, TurnoEleccion } from './tipos';

/*
 * «Ara»: el momento del curso para un docente, lo que la pantalla de inicio pone en grande.
 * Orden: 1) un turno abierto al alumnado con alumnos de mis clases aún sin escenario (período de elección);
 * 2) mi siguiente trabajo (rúbrica: el grupo; 2.º trimestre: mi parte del texto compartido);
 * 3) un turno de un trimestre abierto con alumnos de mis clases sin escenario; 4) todo al día.
 * Mis clases: la tutoría (la dirección, todas las que tienen alumnado).
 */

export type Momento =
  | { tipo: 'eleccions'; claseId: string; turno: TurnoEleccion; sinEscenario: number; total: number; abiertoAlumnado: boolean }
  | { tipo: 'avaluar'; grupo: Grupo; siguiente: Participacion; pendientes: number; total: number }
  | { tipo: 'texto'; trimestreId: string; siguiente: Participacion; pendientes: number; total: number }
  | { tipo: 'aldia' };

/** Clases que un docente gestiona en elecciones: su tutoría (la dirección, todas con alumnado). */
export function clasesDeEleccion(s: EstadoEscenaris, yo: Docente) {
  const conAlumnos = s.clases.filter(c => s.alumnos.some(a => a.claseId === c.id));
  return esDireccion(yo) ? conAlumnos : clasesTutor(s, yo).filter(c => conAlumnos.includes(c));
}

/**
 * Clases de «Assignar scenaris»: las de su tutoría (efectiva), AUNQUE aún no tengan alumnado (la pantalla dice
 * entonces que falta importarlo), y, para la dirección y la administración, además todas las que tienen alumnado.
 * En el orden del centro.
 */
export function clasesParaElecciones(s: EstadoEscenaris, yo: Docente) {
  const tut = new Set(clasesTutor(s, yo).map(c => c.id));
  return s.clases.filter(c => tut.has(c.id) || (esDireccion(yo) && s.alumnos.some(a => a.claseId === c.id)));
}

/**
 * «Es mèns scenaris»: SOLO los escenarios de los que el docente es responsable (en alguna etapa) o de los que
 * lo es alguien a quien sustituye; también los de sus evaluaciones (por si se asignaron a mano). Igual para
 * todos los roles: la vista de todo el centro es «Scenari» y «Seguiment».
 */
export function escenariosDe(s: EstadoEscenaris, yo: Pick<Docente, 'id'>) {
  const yoYSustituidos = new Set([yo.id, ...sustituidosPor(s, yo.id)]);
  const deEvaluaciones = new Set(s.participaciones.filter(p => p.responsables.includes(yo.id) || esResponsable(s, yo.id, p)).map(p => p.escenarioId));
  return s.escenarios.filter(e => deEvaluaciones.has(e.id) || Object.values(e.responsables).some(ids => ids?.some(id => yoYSustituidos.has(id))));
}

/** Evaluaciones de «Es mèns scenaris»: las suyas (como titular o como sustituto). */
export const esEvaluacionMia = (s: EstadoEscenaris, yo: Pick<Docente, 'id'>, p: Participacion) => p.responsables.includes(yo.id) || esResponsable(s, yo.id, p);

/** Alumnos de la clase sin elección (ni ABSENT) en un turno. */
export const sinEscenario = (s: EstadoEscenaris, claseId: string, t: TurnoEleccion) =>
  alumnosDeClase(s, claseId).filter(a => !eleccionDe(s, a.id, t.trimestreId, t.numero));

function turnoConHuecos(s: EstadoEscenaris, yo: Docente, turnos: TurnoEleccion[]): Extract<Momento, { tipo: 'eleccions' }> | null {
  for (const t of turnos) {
    for (const c of clasesDeEleccion(s, yo)) {
      const n = sinEscenario(s, c.id, t).length;
      if (n) return { tipo: 'eleccions', claseId: c.id, turno: t, sinEscenario: n, total: alumnosDeClase(s, c.id).length, abiertoAlumnado: t.abierto };
    }
  }
  return null;
}

/**
 * ¿Se puede evaluar ya? Abierta (Pendent o En cors), en un trimestre no barrado y con algo que rellenar:
 * la rúbrica con indicadores o, en el trimestre del texto compartido, el texto.
 */
export function evaluable(s: EstadoEscenaris, p: Participacion): boolean {
  const tri = trimestre(s, p.trimestreId);
  if (!abierta(p) || !tri || tri.cerrado) return false;
  return tri.modo === 'escrita' || indicadoresDe(s, p).length > 0;
}

/** Turnos ABIERTOS (y de trimestres no barrados) con alumnos de mis clases sin escenario: las tareas de elección. */
export function tareasEleccion(s: EstadoEscenaris, yo: Docente) {
  const out: { claseId: string; turno: TurnoEleccion; sinEscenario: number }[] = [];
  const abiertos = s.turnos.filter(t => t.abierto && !trimestre(s, t.trimestreId)?.cerrado)
    .sort((a, b) => a.trimestreId.localeCompare(b.trimestreId) || a.numero - b.numero);
  for (const c of clasesDeEleccion(s, yo)) {
    for (const t of abiertos) {
      const n = sinEscenario(s, c.id, t).length;
      if (n) out.push({ claseId: c.id, turno: t, sinEscenario: n });
    }
  }
  return out;
}

export function momentoDocente(s: EstadoEscenaris, yo: Docente): Momento {
  const vivos = s.turnos.filter(t => !trimestre(s, t.trimestreId)?.cerrado)
    .sort((a, b) => a.trimestreId.localeCompare(b.trimestreId) || a.numero - b.numero);
  const abiertoAlumnado = turnoConHuecos(s, yo, vivos.filter(t => t.abierto));
  if (abiertoAlumnado) return abiertoAlumnado;

  const mias = s.participaciones.filter(p => esResponsable(s, yo.id, p));
  const siguiente = mias.filter(p => evaluable(s, p)).sort(ordenTrabajo(s))[0];
  if (siguiente) {
    if (trimestre(s, siguiente.trimestreId)?.modo === 'escrita') {
      const del = mias.filter(p => p.trimestreId === siguiente.trimestreId && p.estado !== 'ABSENT');
      return { tipo: 'texto', trimestreId: siguiente.trimestreId, siguiente, pendientes: del.filter(p => evaluable(s, p)).length, total: del.length };
    }
    const grupo = agrupar(s, mias).find(g => g.parts.includes(siguiente))!;
    const validas = grupo.parts.filter(p => p.estado !== 'ABSENT');
    return { tipo: 'avaluar', grupo, siguiente, pendientes: validas.filter(p => evaluable(s, p)).length, total: validas.length };
  }
  // Los turnos cerrados no son tarea: con ellos nadie (salvo la dirección) puede registrar.
  return { tipo: 'aldia' };
}
