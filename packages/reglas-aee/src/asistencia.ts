import { alumno, anotar, bien, fallo, nombreActividad, sig, SOLO_ADMIN } from './base';
import { normalizar } from './formato';
import { inscribir, type DatosInscripcion } from './familias';
import { PACK_ID } from './textos';
import type { Actor, Ahora, Alumno, Asistencia, EstadoAee, EstadoAsistencia, Inscripcion, Resultado, Sesion } from './tipos';

/* ---------- Asistencia ---------- */

export const sesionEmpezada = (ses: Sesion, ahora: Ahora) => ses.fecha < ahora.fecha || (ses.fecha === ahora.fecha && ses.inicio <= ahora.hora);

/** Acceso por sesión: la administración o quien la imparte (también el sustituto puntual, B-07). */
export function puedePasarLista(_s: EstadoAee, ses: Sesion, actor: Actor, ahora: Ahora): { ok: boolean; motivo: string } {
  if (!actor.admin && ses.monitorId !== actor.id) return { ok: false, motivo: 'Aguesta session non la hès tu.' };
  if (ses.tipo === 'Cancelada') return { ok: false, motivo: 'Classa anullada.' };
  if (!sesionEmpezada(ses, ahora)) return { ok: false, motivo: `Era lista se dubrís a ${ses.inicio}.` };
  return { ok: true, motivo: '' };
}

/** La agenda usa inscripciones y pruebas de alumnado no archivado, sin cargar fichas.
 * La asistencia previa siempre conserva al alumno, incluso tras archivar su ficha. */
export function miembrosLista(s: Pick<EstadoAee, 'temporada' | 'inscripciones' | 'asistencias' | 'pruebas'>, ses: Sesion) {
  const cubre = (i: Inscripcion) => i.inicio <= ses.fecha && ses.fecha <= i.fin &&
    (i.actividadId === ses.actividadId || (i.actividadId === PACK_ID && s.temporada.config.packIncluye.includes(ses.actividadId)));
  const ids = new Set(s.inscripciones.filter(cubre).map(i => i.alumnoId));
  const previas = s.asistencias.filter(a => a.sesionId === ses.id);
  for (const a of previas) ids.add(a.alumnoId);
  const pruebas = new Set(s.pruebas.filter(p => p.sesionId === ses.id && p.estado !== 'Anullada').map(p => p.alumnoId));
  for (const id of pruebas) ids.add(id);
  return { ids, previas, pruebas };
}

export function plantilla(s: EstadoAee, ses: Sesion): { alumno: Alumno; estado: EstadoAsistencia; prueba: boolean }[] {
  const { ids, previas, pruebas } = miembrosLista(s, ses);
  return [...ids]
    .map(id => alumno(s, id))
    .filter((a): a is Alumno => !!a && (!a.archivado || previas.some(p => p.alumnoId === a.id)))
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
    .map(a => ({ alumno: a, estado: previas.find(p => p.alumnoId === a.id)?.estado ?? 'Pendent', prueba: pruebas.has(a.id) }));
}

/** Búsqueda «a pròva»: mínimo de letras y máximo de resultados (no se puede recorrer el censo con 2 letras). */
export const BUSQUEDA_PRUEBA = { minLetras: 3, max: 10 };
/** Busca alumnado para una prueba: mínimo 3 letras, solo activos y no archivados, máximo 10 resultados. */
export function buscarParaPrueba(s: EstadoAee, ses: Sesion, texto: string): Alumno[] {
  if (normalizar(texto).length < BUSQUEDA_PRUEBA.minLetras) return [];
  const ya = new Set(plantilla(s, ses).map(p => p.alumno.id));
  return s.alumnos.filter(a => a.estado === 'Actiu' && !a.archivado && !ya.has(a.id) && normalizar(a.nombre).includes(normalizar(texto))).slice(0, BUSQUEDA_PRUEBA.max);
}

export function anadirPrueba(s: EstadoAee, sesionId: string, alumnoId: string, actor: Actor, ahora: Ahora): Resultado {
  const ses = s.sesiones.find(x => x.id === sesionId);
  if (!ses) return fallo('Session non trobada.');
  const p = puedePasarLista(s, ses, actor, ahora);
  if (!p.ok) return fallo(p.motivo);
  const al = alumno(s, alumnoId);
  if (!al || al.archivado || al.estado !== 'Actiu') return fallo('Alumne non valid.');
  if (plantilla(s, ses).some(x => x.alumno.id === alumnoId)) return fallo('Er alumne ja ei ena lista.');
  const [s2, id] = sig(s, 'pr');
  return bien(anotar({ ...s2, pruebas: [...s2.pruebas, { id, sesionId, actividadId: ses.actividadId, alumnoId, fecha: ses.fecha, monitorId: actor.id, estado: 'Pendent' }] },
    actor.nombre, 'Alumne a pròva', `${al.nombre} · ${nombreActividad(s, ses.actividadId)} · ${ses.fecha}`), 'Alumne a pròva apondut. Aguesta pròva non cree ua inscripcion ne ua quòta.');
}
export function retirarPrueba(s: EstadoAee, sesionId: string, alumnoId: string, actor: Actor, ahora: Ahora): Resultado {
  const ses = s.sesiones.find(x => x.id === sesionId);
  const pr = s.pruebas.find(x => x.sesionId === sesionId && x.alumnoId === alumnoId && x.estado !== 'Anullada');
  if (!ses || !pr) return fallo('Pròva non trobada.');
  const p = puedePasarLista(s, ses, actor, ahora);
  if (!p.ok) return fallo(p.motivo);
  return bien(anotar({
    ...s, pruebas: s.pruebas.map(x => (x.id === pr.id ? { ...x, estado: 'Anullada' as const } : x)),
    asistencias: s.asistencias.filter(a => !(a.sesionId === sesionId && a.alumnoId === alumnoId)),
  }, actor.nombre, 'Pròva retirada', alumno(s, alumnoId)?.nombre ?? ''));
}
/**
 * Revisión de una prueba por la administración (como en Zite): Pendent → Revisat (vista; se espera
 * la respuesta de la familia), Inscrit (crea la inscripción con las reglas normales y la enlaza) o
 * Descartat. Una revisada todavía se puede inscribir o descartar; una inscrita o anulada ya no cambia.
 */
export function revisarPrueba(s: EstadoAee, pruebaId: string, decision: 'Revisat' | 'Descartat' | 'Inscrit', actor: Actor, inscripcion?: DatosInscripcion): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const pr = s.pruebas.find(x => x.id === pruebaId);
  if (!pr || pr.estado === 'Anullada' || pr.estado === 'Inscrit') return fallo('Aguesta pròva ja non se pòt cambiar.');
  if (pr.estado === decision) return fallo(decision === 'Revisat' ? 'Aguesta pròva ja ei revisada.' : 'Aguesta pròva ja ei descartada.');
  if (decision === 'Revisat' && pr.estado !== 'Pendent') return fallo('Sonque se pòt marcar coma revisada ua pròva pendenta.');
  let estado = s;
  let inscripcionId: string | null = pr.inscripcionId ?? null;
  if (decision === 'Inscrit') {
    if (!inscripcion) return fallo('Manquen es donades dera inscripcion.');
    if (inscripcion.alumnoId !== pr.alumnoId) return fallo('Era inscripcion a d’èster der alumne dera pròva.');
    const r = inscribir(s, inscripcion, actor);
    if (!r.ok) return r;
    estado = r.estado;
    inscripcionId = estado.inscripciones.find(i => !s.inscripciones.some(x => x.id === i.id))?.id ?? null;
  }
  const txt = { Revisat: 'revisada', Descartat: 'descartada', Inscrit: 'inscrit' }[decision];
  return bien(anotar({ ...estado, pruebas: estado.pruebas.map(x => (x.id === pr.id ? { ...x, estado: decision, inscripcionId } : x)) }, actor.nombre,
    `Pròva: ${decision}`, `${alumno(s, pr.alumnoId)?.nombre} · ${nombreActividad(s, pr.actividadId)} · ${pr.fecha} (${pr.estado} → ${txt})`));
}

export function guardarLista(s: EstadoAee, sesionId: string, cambios: Record<string, EstadoAsistencia>, actor: Actor, ahora: Ahora): Resultado {
  const ses = s.sesiones.find(x => x.id === sesionId);
  if (!ses) return fallo('Session non trobada.');
  const p = puedePasarLista(s, ses, actor, ahora);
  if (!p.ok) return fallo(p.motivo);
  const validos = new Set(plantilla(s, ses).map(x => x.alumno.id));
  const ids = Object.keys(cambios);
  if (!ids.length) return fallo('Non i a cap cambi.');
  if (ids.some(id => !validos.has(id))) return fallo('I a alumnes que non son ena lista d’aguesta session.');
  const nuevas = new Map(s.asistencias.map(a => [a.clave, a]));
  for (const id of ids) {
    const clave = `${sesionId}|${id}`;
    nuevas.set(clave, { clave, sesionId, alumnoId: id, estado: cambios[id] } satisfies Asistencia);
  }
  return bien(anotar({ ...s, asistencias: [...nuevas.values()] }, actor.nombre, 'Lista d’assisténcia sauvada',
    `${nombreActividad(s, ses.actividadId)} · ${ses.fecha} · ${ids.length} cambi(s)`), 'Lista sauvada.');
}

export type EstadoLista = 'Anullada' | 'Futura' | 'Lista passada' | 'Lista pendenta';
export function estadoLista(s: EstadoAee, ses: Sesion, ahora: Ahora): EstadoLista {
  if (ses.tipo === 'Cancelada') return 'Anullada';
  if (!sesionEmpezada(ses, ahora)) return 'Futura';
  return s.asistencias.some(a => a.sesionId === ses.id && a.estado !== 'Pendent') ? 'Lista passada' : 'Lista pendenta';
}

/** Avance del pase de lista. El criterio histórico de los informes (una marca) sigue en estadoLista. */
export function estadoPase(s: EstadoAee, ses: Sesion, ahora: Ahora): EstadoLista | 'Lista parciau' {
  const estado = estadoLista(s, ses, ahora);
  if (estado !== 'Lista passada') return estado;
  const marcados = s.asistencias.filter(a => a.sesionId === ses.id && a.estado !== 'Pendent').length;
  return marcados < (ses.totalLista ?? plantilla(s, ses).length) ? 'Lista parciau' : estado;
}

export function faltaCompletar(s: EstadoAee, ses: Sesion, ahora: Ahora): boolean {
  const pase = estadoPase(s, ses, ahora);
  return pase === 'Lista pendenta' || pase === 'Lista parciau';
}
