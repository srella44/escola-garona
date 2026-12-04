import { alumnosDeClase, clasesTutor, esDireccion, trimestre } from './base';
import { esResponsable } from './efectivo';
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

export function momentoDocente(s: EstadoEscenaris, yo: Docente): Momento {
  const vivos = s.turnos.filter(t => !trimestre(s, t.trimestreId)?.cerrado)
    .sort((a, b) => a.trimestreId.localeCompare(b.trimestreId) || a.numero - b.numero);
  const abiertoAlumnado = turnoConHuecos(s, yo, vivos.filter(t => t.abierto));
  if (abiertoAlumnado) return abiertoAlumnado;

  const mias = s.participaciones.filter(p => esResponsable(s, yo.id, p));
  const siguiente = mias.filter(abierta).sort(ordenTrabajo(s))[0];
  if (siguiente) {
    if (trimestre(s, siguiente.trimestreId)?.modo === 'escrita') {
      const del = mias.filter(p => p.trimestreId === siguiente.trimestreId && p.estado !== 'ABSENT');
      return { tipo: 'texto', trimestreId: siguiente.trimestreId, siguiente, pendientes: del.filter(abierta).length, total: del.length };
    }
    const grupo = agrupar(s, mias).find(g => g.parts.includes(siguiente))!;
    const validas = grupo.parts.filter(p => p.estado !== 'ABSENT');
    return { tipo: 'avaluar', grupo, siguiente, pendientes: validas.filter(abierta).length, total: validas.length };
  }
  return turnoConHuecos(s, yo, vivos) ?? { tipo: 'aldia' };
}
