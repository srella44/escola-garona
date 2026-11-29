import { alumno, anotar, bien, fallo, sig, SOLO_ADMIN } from './base';
import { normalizar } from './formato';
import type { Actor, EstadoAee, Resultado } from './tipos';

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
    return fallo('Ja i a un alumne damb aguest nòm en aguest grop. Triga er alumne que correspon.');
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
  if (tieneHistoria(s, alumnoId)) return fallo('Aguest alumne a istoria (inscripcions, crubaments, assisténcia o sòci). Sonque se pòt archivar.');
  return bien(anotar({ ...s, alumnos: s.alumnos.filter(x => x.id !== alumnoId) }, actor.nombre, 'Alumne eliminat', a.nombre));
}
