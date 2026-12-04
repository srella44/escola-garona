import { alumnosDeClase, clasesTutor, esDireccion, indicadoresDe, trimestre } from './base';
import { esResponsable, sustituidosPor } from './efectivo';
import { eleccionDe } from './elecciones';
import { documentoDe } from './textos';
import { abierta, agrupar, etapaDeParticipacion, ordenTrabajo, type Grupo } from './evaluacion';
import { ETAPAS, etapaDe, type Etapa } from './etapas';
import type { Docente, EstadoEscenaris, Participacion, TurnoEleccion } from './tipos';

/*
 * «Ara»: el momento del curso para un docente, lo que la pantalla de inicio pone en grande.
 * Orden: 1) un turno abierto al alumnado con alumnos de mis clases aún sin escenario (período de elección);
 * 2) mi siguiente trabajo (rúbrica: el grupo; 2.º trimestre: mi parte del texto compartido);
 * 3) un turno de un trimestre abierto con alumnos de mis clases sin escenario; 4) todo al día.
 * Mis clases: la tutoría (también para la dirección: lo del centro está en la Consòla, `pendientesConsola`).
 */

export type Momento =
  | { tipo: 'eleccions'; claseId: string; turno: TurnoEleccion; sinEscenario: number; total: number; abiertoAlumnado: boolean }
  | { tipo: 'avaluar'; grupo: Grupo; siguiente: Participacion; pendientes: number; total: number }
  | { tipo: 'texto'; trimestreId: string; siguiente: Participacion; pendientes: number; total: number }
  | { tipo: 'aldia' };

/**
 * Clases que son TAREA de elección de un docente («Ara», «Per hèr», campana): solo su tutoría (efectiva), con
 * alumnado. Igual para la dirección y la administración (pedido del usuario, 2026-12-04): sus tareas son las de
 * tutor y responsable; lo de todo el centro sale en la Consòla (`pendientesConsola`). Lo que PUEDEN hacer no
 * cambia (`clasesParaElecciones`, `puedeAsignar`).
 */
export function clasesDeEleccion(s: EstadoEscenaris, yo: Pick<Docente, 'id'>) {
  const conAlumnos = new Set(s.alumnos.map(a => a.claseId));
  return clasesTutor(s, yo).filter(c => conAlumnos.has(c.id));
}

/** Informes «Entà revisar» de las clases de las que el docente es tutor (efectivo): tarea de tutor, también para la dirección. */
export function informesPorRevisar(s: EstadoEscenaris, yo: Pick<Docente, 'id'>) {
  const mias = new Set(clasesTutor(s, yo).map(c => c.id));
  const claseDe = new Map(s.alumnos.map(a => [a.id, a.claseId]));
  return s.documentos.filter(d => d.estado === 'Entà revisar' && mias.has(claseDe.get(d.alumnoId) ?? ''));
}

/**
 * «Pendents dera consòla» (solo dirección y administración): lo del centro entero que ya no sale en «Per hèr».
 * Turnos ABIERTOS (de trimestres no barrados) con alumnos sin escenario, por clase y turno; informes «Entà revisar» de
 * clases sin tutor o de otros tutores. Las de la propia tutoría también salen aquí (es la vista del centro).
 */
export function pendientesConsola(s: EstadoEscenaris) {
  const abiertos = s.turnos.filter(t => t.abierto && !trimestre(s, t.trimestreId)?.cerrado)
    .sort((a, b) => a.trimestreId.localeCompare(b.trimestreId) || a.numero - b.numero);
  const conAlumnos = s.clases.filter(c => s.alumnos.some(a => a.claseId === c.id));
  // Por clase (en el orden del centro) y, dentro, por turno: la Consòla los agrupa así.
  const eleccions: { claseId: string; turno: TurnoEleccion; sinEscenario: number }[] = [];
  for (const c of conAlumnos) {
    for (const t of abiertos) {
      const n = sinEscenario(s, c.id, t).length;
      if (n) eleccions.push({ claseId: c.id, turno: t, sinEscenario: n });
    }
  }
  const activos = new Set(s.alumnos.map(a => a.id));
  const informes = s.documentos.filter(d => d.estado === 'Entà revisar' && activos.has(d.alumnoId));
  return { eleccions, informes };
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

/**
 * Ciclos (etapas) a los que está asignado un docente (SUPUESTO por confirmar): es responsable de algún escenario
 * activo en ese ciclo, o lo es alguien a quien hoy sustituye; es tutor de una clase del ciclo (efectivo o titular);
 * o figura como responsable en una evaluación de un alumno del ciclo. La dirección y la administración: todos.
 * En el orden de la escuela.
 */
export function ciclosDe(s: EstadoEscenaris, yo: Docente): Etapa[] {
  if (esDireccion(yo)) return [...ETAPAS];
  const ids = new Set([yo.id, ...sustituidosPor(s, yo.id)]);
  const set = new Set<Etapa>();
  for (const e of s.escenarios) {
    if (!e.activo) continue;
    for (const et of ETAPAS) if (e.responsables[et]?.some(id => ids.has(id))) set.add(et);
  }
  for (const c of s.clases) if (c.tutorId === yo.id || clasesTutor(s, yo).includes(c)) set.add(etapaDe(c.nivel));
  for (const p of s.participaciones) {
    if (!p.responsables.some(id => ids.has(id))) continue;
    const et = etapaDeParticipacion(s, p);
    if (et) set.add(et);
  }
  return ETAPAS.filter(et => set.has(et));
}

/**
 * El estado que se envía a un docente, recortado a sus ciclos: alumnado, elecciones, histórico, evaluaciones,
 * informes y ajustes solo de alumnos de clases de esos ciclos; de los escenarios, solo los responsables de esos
 * ciclos. Clases, docentes, turnos y catálogo quedan (estructura del centro, sin alumnado).
 */
export function recortarACiclos<S extends EstadoEscenaris>(s: S, ciclos: readonly Etapa[]): S {
  const clases = new Set(s.clases.filter(c => ciclos.includes(etapaDe(c.nivel))).map(c => c.id));
  const alumnos = s.alumnos.filter(a => clases.has(a.claseId));
  const vivos = new Set(alumnos.map(a => a.id));
  const de = <T extends { alumnoId: string }>(xs: T[]) => xs.filter(x => vivos.has(x.alumnoId));
  return {
    ...s,
    alumnos,
    elecciones: de(s.elecciones), historico: de(s.historico), participaciones: de(s.participaciones),
    documentos: de(s.documentos), versiones: de(s.versiones), ajustes: de(s.ajustes),
    escenarios: s.escenarios.map(e => ({ ...e, responsables: Object.fromEntries(Object.entries(e.responsables).filter(([et]) => ciclos.includes(et as Etapa))) })),
  };
}

/**
 * Clases cuyos informes ve un docente en «Avaloracion › Informes»: SOLO su tutoría efectiva (también la dirección y
 * la administración; el sustituto de un tutor de baja, en su lugar), con alumnado. Los de todo el centro, en la
 * Consòla («Informes deth centre»). Pedido del usuario, 2026-12-04.
 */
export const clasesDeInformes = (s: EstadoEscenaris, yo: Pick<Docente, 'id'>) => clasesDeEleccion(s, yo);

/** Recuento de informes de una clase en un trimestre (alumnado activo): para el selector de la Consòla. */
export function resumenInformesClase(s: EstadoEscenaris, claseId: string, trimestreId: string) {
  const alumnos = alumnosDeClase(s, claseId);
  const estados = alumnos.map(a => documentoDe(s, a.id, trimestreId).estado);
  const n = (...e: string[]) => estados.filter(x => e.includes(x)).length;
  return { total: alumnos.length, validats: n('Validat', 'Barrat'), entaRevisar: n('Entà revisar'), pendents: n('Pendent', 'En cors') };
}
