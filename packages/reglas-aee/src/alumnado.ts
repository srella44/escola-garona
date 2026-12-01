import { alumno, anotar, bien, fallo, sig, SOLO_ADMIN } from './base';
import { normalizar } from './formato';
import { ESTADO_ALTA_TXT } from './textos';
import type { Actor, Alumno, EstadoAee, Resultado } from './tipos';

/* ---------- Censo propio ---------- */

export function historiaAlumno(s: EstadoAee, alumnoId: string) {
  return {
    inscripciones: s.inscripciones.filter(x => x.alumnoId === alumnoId).length,
    conceptos: s.conceptos.filter(x => x.alumnoId === alumnoId).length,
    cobros: s.cobros.filter(x => x.alumnoId === alumnoId).length,
    asistencias: s.asistencias.filter(x => x.alumnoId === alumnoId).length,
    socio: s.socios.filter(x => x.alumnoId === alumnoId).length,
  };
}
export const tieneHistoria = (s: EstadoAee, alumnoId: string) => Object.values(historiaAlumno(s, alumnoId)).some(n => n > 0);

/** Identidad de un alumno en el censo: nombre y grupo sin acentos ni mayúsculas (UNIQUE `alumnes.clau_nom` en D1). */
export const claveAlumno = (nombre: string, clase: string) => `${normalizar(nombre)}|${normalizar(clase)}`;

export function crearAlumno(s: EstadoAee, d: { nombre: string; clase: string; nivel: string }, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!d.nombre.trim() || !d.clase.trim()) return fallo('Nòm e grop son obligatòris.');
  if (s.alumnos.some(a => claveAlumno(a.nombre, a.clase) === claveAlumno(d.nombre, d.clase))) {
    return fallo('Ja i a un alumne damb aguest nòm en aguest grop. Tria er alumne que correspon.');
  }
  const [s2, id] = sig(s, 'al');
  return bien(anotar({ ...s2, alumnos: [...s2.alumnos, { id, nombre: d.nombre.trim(), clase: d.clase.trim(), nivel: d.nivel, estado: 'Actiu', archivado: false }] },
    actor.nombre, 'Alumne creat', `${d.nombre.trim()} · ${d.clase.trim()}`));
}
export function archivarAlumno(s: EstadoAee, alumnoId: string, archivar: boolean, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const a = alumno(s, alumnoId);
  if (!a) return fallo('Alumne non trobat.');
  return bien(anotar({ ...s, alumnos: s.alumnos.map(x => (x.id === alumnoId ? { ...x, archivado: archivar } : x)) }, actor.nombre,
    archivar ? 'Alumne archivat' : 'Alumne restablit', a.nombre));
}
/** Borrado físico solo sin historia; con historia solo se archiva (no se dejan registros huérfanos, B-19). */
export function eliminarAlumno(s: EstadoAee, alumnoId: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const a = alumno(s, alumnoId);
  if (!a) return fallo('Alumne non trobat.');
  if (tieneHistoria(s, alumnoId)) return fallo('Aguest alumne a istoriau (inscripcions, crubaments, assisténcia o sòci). Sonque se pòt archivar.');
  return bien(anotar({ ...s, alumnos: s.alumnos.filter(x => x.id !== alumnoId) }, actor.nombre, 'Alumne eliminat', a.nombre));
}

export interface DatosAlumno { nombre: string; clase: string; nivel: string; estado: Alumno['estado'] }
export const NIVELES = ['I3', 'I4', 'I5', '1èr', '2au', '3au', '4au', '5au', '6au'];

/**
 * Corregir la ficha (nombre, grupo, curso, estado escolar). La identidad nombre + grupo sigue
 * siendo única (también en D1: `alumnes.clau_nom`). El cambio queda en el registro con el antes
 * y el después de cada campo (la historia de la ficha es la del registro, entidad «alumne»).
 */
export function editarAlumno(s: EstadoAee, alumnoId: string, d: DatosAlumno, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const a = alumno(s, alumnoId);
  if (!a) return fallo('Alumne non trobat.');
  const nuevo: Alumno = { ...a, nombre: d.nombre.trim().replace(/\s+/g, ' '), clase: d.clase.trim().replace(/\s+/g, ' '), nivel: d.nivel.trim(), estado: d.estado };
  if (!nuevo.nombre || !nuevo.clase) return fallo('Nòm e grop son obligatòris.');
  if (nuevo.nombre.length > 120 || nuevo.clase.length > 40 || nuevo.nivel.length > 20) return fallo('Tèxte massa long.');
  if (!['Actiu', 'Baixa'].includes(nuevo.estado)) return fallo('Estat non valid.');
  const cambios = ([['nòm', 'nombre'], ['grop', 'clase'], ['cors', 'nivel'], ['estat', 'estado']] as const)
    .filter(([, k]) => a[k] !== nuevo[k])
    .map(([t, k]) => (k === 'estado' ? `${t}: ${ESTADO_ALTA_TXT[a.estado]} → ${ESTADO_ALTA_TXT[nuevo.estado]}` : `${t}: ${a[k] || '—'} → ${nuevo[k] || '—'}`));
  if (!cambios.length) return bien(s, 'Sense cambis.');
  const clave = claveAlumno(nuevo.nombre, nuevo.clase);
  if (s.alumnos.some(x => x.id !== a.id && claveAlumno(x.nombre, x.clase) === clave)) {
    return fallo('Ja i a un aute alumne damb aguest nòm en aguest grop.');
  }
  return bien(anotar({ ...s, alumnos: s.alumnos.map(x => (x.id === a.id ? nuevo : x)) }, actor.nombre, 'Ficha d’alumne modificada',
    `${nuevo.nombre} · ${cambios.join(' · ')}`), 'Ficha sauvada.');
}

export interface AsistenciaActividadAlumno {
  actividadId: string; presentes: number; ausentes: number;
  /** Últimas sesiones con lista (más reciente primero). */
  ultimas: { fecha: string; estado: 'PRESENT' | 'ABSENT'; sesionId: string }[];
}

/** Asistencia del alumno por actividad (solo listas pasadas: PRESENT/ABSENT) con sus últimas sesiones. */
export function historialAsistenciaAlumno(s: EstadoAee, alumnoId: string, ultimas = 5): AsistenciaActividadAlumno[] {
  const porAct = new Map<string, AsistenciaActividadAlumno>();
  const sesiones = new Map(s.sesiones.map(x => [x.id, x]));
  const filas = s.asistencias
    .filter(a => a.alumnoId === alumnoId && a.estado !== 'Pendent' && sesiones.has(a.sesionId))
    .map(a => ({ a, ses: sesiones.get(a.sesionId)! }))
    .sort((x, y) => y.ses.fecha.localeCompare(x.ses.fecha) || y.ses.inicio.localeCompare(x.ses.inicio));
  for (const { a, ses } of filas) {
    const h = porAct.get(ses.actividadId) ?? { actividadId: ses.actividadId, presentes: 0, ausentes: 0, ultimas: [] };
    if (a.estado === 'PRESENT') h.presentes += 1; else h.ausentes += 1;
    if (h.ultimas.length < ultimas) h.ultimas.push({ fecha: ses.fecha, estado: a.estado as 'PRESENT' | 'ABSENT', sesionId: ses.id });
    porAct.set(ses.actividadId, h);
  }
  return [...porAct.values()].sort((x, y) => (y.ultimas[0]?.fecha ?? '').localeCompare(x.ultimas[0]?.fecha ?? ''));
}

/** Pruebas del alumno (más reciente primero), sin las anuladas. */
export const pruebasDeAlumno = (s: EstadoAee, alumnoId: string) =>
  s.pruebas.filter(p => p.alumnoId === alumnoId && p.estado !== 'Anullada').sort((a, b) => b.fecha.localeCompare(a.fecha));
