import {
  alumno, anotar, claseDe, esDireccion, escenario, esTutorDe, fallo, firma, indicadoresDe, media, nombreAlumno, puedeEvaluar, trimestre,
} from './base';
import { esResponsable } from './efectivo';
import { etapaDe, type Etapa } from './etapas';
import { recalcularInforme, documentoDe } from './textos';
import { anotarPoder, comprobarPoder, poderParticipacion } from './poderes';
import type { Docente, EstadoEscenaris, Indicador, Nota, Participacion, Resultado } from './tipos';

/*
 * Evaluación con rúbrica (trimestres 1 y 3): notas, cierre, reapertura (dirección), abséncia y las
 * ayudas de la pantalla rápida (relleno por bloque, siguiente indicador vacío, siguiente alumno).
 */

export const esNotaValida = (v: unknown): v is Nota => v === 'NO' || (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 4);

function comprobarEditable(s: EstadoEscenaris, yo: Docente, p: Participacion | undefined): string | null {
  if (!p) return 'Avaloracion non trobada.';
  const tri = trimestre(s, p.trimestreId);
  if (!tri) return 'Trimèstre non trobat.';
  if (tri.cerrado) return 'Eth trimèstre ei barrat.';
  if (tri.modo !== 'rubrica') return 'En aguest trimèstre era avaloracion ei escrita.';
  if (!puedeEvaluar(s, yo, p)) return 'Sonque es responsables d’aguest scenari pòden avalorar.';
  const poder = comprobarPoder(yo, poderParticipacion(s, yo, p, 'avalorar'));
  if (poder) return poder;
  if (p.estado === 'Acabada') return 'Avaloracion acabada: sonque era direccion la pòt tornar a dubrir.';
  if (p.estado === 'ABSENT') return 'Absència mercada: aguesta avaloracion non s’edite.';
  if (documentoDe(s, p.alumnoId, p.trimestreId).estado === 'Validat' && !esDireccion(yo)) return 'Er informe ja ei validat.';
  return null;
}

/**
 * Cambia notas de una participación (`null` = desmarcar). Solo indicadores de su versión de rúbrica.
 * La primera nota pasa la evaluación a «En cors». Cada toque de la pantalla es una llamada.
 */
export function ponerNotas(s: EstadoEscenaris, yo: Docente, partId: string, cambios: Record<string, Nota | null>): Resultado {
  const p = s.participaciones.find(x => x.id === partId);
  const error = comprobarEditable(s, yo, p);
  if (error || !p) return fallo(error ?? '');
  const validos = new Set(indicadoresDe(s, p).map(i => i.id));
  const notas = { ...p.notas };
  for (const [id, v] of Object.entries(cambios)) {
    if (!validos.has(id)) return fallo('Indicador non valid entad aguesta rubrica.');
    if (v === null) delete notas[id];
    else if (!esNotaValida(v)) return fallo('Nòta non valida (1–4 o «Non avalorat»).');
    else notas[id] = v;
  }
  const nueva: Participacion = { ...p, notas, estado: 'En cors', ...autoria(s, yo, p) };
  const estado = recalcularInforme({ ...s, participaciones: s.participaciones.map(x => (x.id === p.id ? nueva : x)) }, p.alumnoId, p.trimestreId);
  return { ok: true, estado: anotarPoder(estado, yo, poderParticipacion(s, yo, p, 'avalorar'), `${detalleParticipacion(s, p)} · nòtes`, '') };
}

/** Indicadores puntuados (1..4) y con algún valor. */
export function progreso(s: EstadoEscenaris, p: Participacion) {
  const inds = indicadoresDe(s, p);
  return {
    total: inds.length,
    valorados: inds.filter(i => p.notas[i.id] !== undefined).length,
    puntuados: inds.filter(i => typeof p.notas[i.id] === 'number').length,
  };
}

/** Media de la participación (solo valores numéricos). */
export function mediaParticipacion(s: EstadoEscenaris, p: Participacion) {
  return media(indicadoresDe(s, p).map(i => p.notas[i.id]).filter((v): v is number => typeof v === 'number'));
}

/**
 * Cerrar («Acabada»): al menos un indicador puntuado; los vacíos pasan a «Non avalorat».
 * La interfaz avisa «N de M» y pide confirmación si faltan; la regla solo exige uno.
 */
export function cerrarParticipacion(s: EstadoEscenaris, yo: Docente, partId: string, instante: string): Resultado {
  const p = s.participaciones.find(x => x.id === partId);
  const error = comprobarEditable(s, yo, p);
  if (error || !p) return fallo(error ?? '');
  const inds = indicadoresDe(s, p);
  if (!inds.length) return fallo('Aguesta avaloracion non a rubrica.');
  if (!inds.some(i => typeof p.notas[i.id] === 'number')) return fallo('Cau avalorar aumens un indicador.');
  const notas = { ...p.notas };
  for (const i of inds) if (notas[i.id] === undefined) notas[i.id] = 'NO';
  const estado = recalcularInforme({ ...s, participaciones: s.participaciones.map(x => (x.id === partId ? { ...x, notas, estado: 'Acabada' as const, ...autoria(s, yo, p) } : x)) }, p.alumnoId, p.trimestreId);
  return { ok: true, estado: anotar(anotarPoder(estado, yo, poderParticipacion(s, yo, p, 'avalorar'), `${detalleParticipacion(s, p)} · barrada`, instante), firma(s, yo, p.responsables).nombre, 'Avaloracion barrada', detalleParticipacion(s, p), instante) };
}

/** Autoría de un cambio de notas: quién y, si sustituye a un responsable de baja, a quién (ADR 0013). */
const autoria = (s: EstadoEscenaris, yo: Docente, p: Participacion) => ({ autorId: yo.id, sustituyeA: firma(s, yo, p.responsables).sustituyeA });

/** Reabrir una evaluación acabada: solo la dirección, con registro. Un informe validado vuelve a «Entà revisar». */
export function reabrirParticipacion(s: EstadoEscenaris, yo: Docente, partId: string, instante: string): Resultado {
  if (!esDireccion(yo)) return fallo('Sonque era direccion pòt tornar a dubrir ua avaloracion acabada.');
  const p = s.participaciones.find(x => x.id === partId);
  if (!p || p.estado !== 'Acabada') return fallo('Aguesta avaloracion non ei acabada.');
  if (trimestre(s, p.trimestreId)?.cerrado) return fallo('Eth trimèstre ei barrat.');
  const poder = poderParticipacion(s, yo, p, 'reobrir');
  const errPoder = comprobarPoder(yo, poder);
  if (errPoder) return fallo(errPoder);
  let estado: EstadoEscenaris = { ...s, participaciones: s.participaciones.map(x => (x.id === partId ? { ...x, estado: 'En cors' as const } : x)) };
  const doc = documentoDe(estado, p.alumnoId, p.trimestreId);
  if (doc.estado === 'Validat') estado = { ...estado, documentos: estado.documentos.map(d => (d === doc ? { ...d, estado: 'En cors' as const, validadoPor: undefined } : d)) };
  estado = recalcularInforme(estado, p.alumnoId, p.trimestreId);
  return { ok: true, estado: anotar(anotarPoder(estado, yo, poder, `${detalleParticipacion(s, p)} · tornada a dubrir`, instante), yo.nombre, 'Avaloracion tornada a dubrir', detalleParticipacion(s, p), instante) };
}

export const detalleParticipacion = (s: EstadoEscenaris, p: Participacion) =>
  `${nombreAlumno(s, p.alumnoId)} · ${escenario(s, p.escenarioId)?.nombre ?? '—'} · ${trimestre(s, p.trimestreId)?.nombre ?? ''} · Torn ${p.turno}`;

/** Abséncia en un escenario asignado (§ 5.4): responsable, tutor o dirección. Se puede deshacer. */
export function alternarAbsencia(s: EstadoEscenaris, yo: Docente, partId: string, instante: string): Resultado<{ marcada: boolean }> {
  const p = s.participaciones.find(x => x.id === partId);
  if (!p) return fallo('Avaloracion non trobada.');
  const cl = claseDe(s, p.alumnoId);
  if (!puedeEvaluar(s, yo, p) && !(cl && esTutorDe(s, yo, cl.id))) return fallo('Sonque es responsables, eth tutor o era direccion pòden mercar absència.');
  if (trimestre(s, p.trimestreId)?.cerrado) return fallo('Eth trimèstre ei barrat.');
  if (documentoDe(s, p.alumnoId, p.trimestreId).estado === 'Validat' && !esDireccion(yo)) return fallo('Er informe ja ei validat: sonque era direccion pòt cambiar-lo.');
  const poder = poderParticipacion(s, yo, p, 'absencia');
  const errPoder = comprobarPoder(yo, poder);
  if (errPoder) return fallo(errPoder);
  const marcar = p.estado !== 'ABSENT';
  const nueva: Participacion = marcar
    ? { ...p, estado: 'ABSENT', estadoAnterior: p.estado }
    : { ...p, estado: p.estadoAnterior ?? 'Pendent', estadoAnterior: undefined };
  const estado = recalcularInforme({ ...s, participaciones: s.participaciones.map(x => (x.id === partId ? nueva : x)) }, p.alumnoId, p.trimestreId);
  return { ok: true, marcada: marcar, estado: anotar(anotarPoder(estado, yo, poder, `${detalleParticipacion(s, p)} · absència`, instante), firma(s, yo, [...p.responsables, cl?.tutorId]).nombre, marcar ? 'Absència mercada' : 'Absència desmercada', detalleParticipacion(s, p), instante) };
}

/* ---------- Rúbrica rápida ---------- */

/** Rellena con `valor` solo los indicadores vacíos de un bloque; nunca pisa los ya valorados. Devuelve los cambios. */
export function rellenarBloque(inds: readonly Indicador[], notas: Participacion['notas'], bloque: string, valor: Nota): Record<string, Nota> {
  const out: Record<string, Nota> = {};
  for (const i of inds) if (i.bloque === bloque && notas[i.id] === undefined) out[i.id] = valor;
  return out;
}

/** La evaluación admite notas de `yo` ahora mismo (las mismas comprobaciones que `ponerNotas`). */
/**
 * ¿Se ven las notas como editables? Para la dirección, como si ya hubiera confirmado la excepción: ve lo mismo que un
 * docente y la interfaz le pide confirmarla al tocar (poderes.ts).
 */
export const notasEditables = (s: EstadoEscenaris, yo: Docente, p: Participacion) =>
  comprobarEditable(s, esDireccion(yo) && !yo.excepcion ? { ...yo, excepcion: { motivo: '·' } } : yo, p) === null;

/* ---------- Evaluar por indicador (un indicador, todo el grupo) ---------- */

/**
 * «Tot eth blòc a N» sobre un grupo: en cada evaluación editable de `yo`, rellena con `valor` solo los
 * indicadores vacíos del bloque (nunca pisa lo valorado). Devuelve los cambios por evaluación (solo las que cambian).
 */
export function rellenarBloqueGrupo(s: EstadoEscenaris, yo: Docente, parts: readonly Participacion[], bloque: string, valor: Nota): Record<string, Record<string, Nota>> {
  const out: Record<string, Record<string, Nota>> = {};
  for (const p of parts) {
    if (!notasEditables(s, yo, p)) continue;
    const c = rellenarBloque(indicadoresDe(s, p), p.notas, bloque, valor);
    if (Object.keys(c).length) out[p.id] = c;
  }
  return out;
}

/** Deshacer un relleno: vacía solo las celdas que aún tienen el valor puesto (lo corregido después se respeta). */
export function deshacerRelleno(notas: Participacion['notas'], puestos: Record<string, Nota>): Record<string, null> {
  const out: Record<string, null> = {};
  for (const [id, v] of Object.entries(puestos)) if (notas[id] === v) out[id] = null;
  return out;
}

/** Cuántas evaluaciones del grupo tienen valor en un indicador (las ABSENT no cuentan). */
export function progresoIndicador(parts: readonly Participacion[], indicadorId: string) {
  const validas = parts.filter(p => p.estado !== 'ABSENT');
  return { valorados: validas.filter(p => p.notas[indicadorId] !== undefined).length, total: validas.length };
}

/**
 * Siguiente indicador (después de `desdeId`, dando la vuelta) que a alguna evaluación editable del grupo
 * le falta; null si no queda ninguno.
 */
export function siguienteIndicadorGrupo(s: EstadoEscenaris, yo: Docente, inds: readonly Indicador[], parts: readonly Participacion[], desdeId?: string): string | null {
  const editables = parts.filter(p => notasEditables(s, yo, p));
  const i0 = desdeId ? inds.findIndex(i => i.id === desdeId) : -1;
  const orden = [...inds.slice(i0 + 1), ...inds.slice(0, i0 + 1)];
  return orden.find(i => editables.some(p => p.notas[i.id] === undefined))?.id ?? null;
}

/** Primer indicador sin valor después de `desdeId` (en orden de la rúbrica, volviendo al principio). */
export function siguienteIndicadorVacio(inds: readonly Indicador[], notas: Participacion['notas'], desdeId?: string): string | null {
  const i0 = desdeId ? inds.findIndex(i => i.id === desdeId) : -1;
  const orden = [...inds.slice(i0 + 1), ...inds.slice(0, i0 + 1)];
  return orden.find(i => notas[i.id] === undefined)?.id ?? null;
}

/** Media de un bloque (solo valores numéricos) y cuántos tienen valor. */
export function resumenBloque(inds: readonly Indicador[], notas: Participacion['notas'], bloque: string) {
  const delBloque = inds.filter(i => i.bloque === bloque);
  const nums = delBloque.map(i => notas[i.id]).filter((v): v is number => typeof v === 'number');
  return { hechos: delBloque.filter(i => notas[i.id] !== undefined).length, total: delBloque.length, media: media(nums) };
}

/**
 * Siguiente evaluación pendiente o en curso «mía» del mismo trimestre de rúbrica:
 * primero el mismo escenario y turno (el grupo que estoy evaluando), luego el resto.
 * Para la dirección, solo el mismo escenario y turno.
 */
export function siguientePendiente(s: EstadoEscenaris, yo: Docente, actual: Participacion): Participacion | null {
  if (trimestre(s, actual.trimestreId)?.modo !== 'rubrica') return null;
  const mismoGrupo = (p: Participacion) => p.escenarioId === actual.escenarioId && p.turno === actual.turno;
  const orden = (p: Participacion) => s.alumnos.findIndex(a => a.id === p.alumnoId);
  const candidatas = s.participaciones.filter(p => p.id !== actual.id && p.trimestreId === actual.trimestreId
    && (p.estado === 'Pendent' || p.estado === 'En cors')
    && (esResponsable(s, yo.id, p) || (esDireccion(yo) && mismoGrupo(p))));
  candidatas.sort((a, b) => Number(mismoGrupo(b)) - Number(mismoGrupo(a)) || a.turno - b.turno
    || a.escenarioId.localeCompare(b.escenarioId) || orden(a) - orden(b));
  return candidatas[0] ?? null;
}

/** Evaluaciones abiertas (pendientes o en curso). */
export const abierta = (p: Pick<Participacion, 'estado'>) => p.estado === 'Pendent' || p.estado === 'En cors';
export const ordenEstado: Record<Participacion['estado'], number> = { 'En cors': 0, Pendent: 1, Acabada: 2, ABSENT: 3 };

export interface Grupo { clave: string; trimestreId: string; escenarioId: string; turno: number; etapa: Etapa | null; parts: Participacion[] }

/** Etapa del alumno de una evaluación (por el nivel de su clase); null si no se encuentra. */
export function etapaDeParticipacion(s: EstadoEscenaris, p: Pick<Participacion, 'alumnoId'>): Etapa | null {
  const cl = claseDe(s, p.alumnoId);
  return cl ? etapaDe(cl.nivel) : null;
}

/**
 * Agrupa evaluaciones por trimestre, escenario, turno y ETAPA (lo que un docente evalúa de una vez): el alumnado
 * de etapas distintas de un mismo escenario nunca se mezcla (otra rúbrica, a menudo otros responsables).
 */
export function agrupar(s: EstadoEscenaris, parts: readonly Participacion[]): Grupo[] {
  const orden = (id: string) => s.alumnos.findIndex(a => a.id === id);
  const m = new Map<string, Grupo>();
  for (const p of parts) {
    const etapa = etapaDeParticipacion(s, p);
    const clave = `${p.trimestreId}|${p.escenarioId}|${p.turno}|${etapa ?? ''}`;
    const g = m.get(clave) ?? { clave, trimestreId: p.trimestreId, escenarioId: p.escenarioId, turno: p.turno, etapa, parts: [] };
    g.parts.push(p);
    m.set(clave, g);
  }
  const grupos = [...m.values()];
  for (const g of grupos) g.parts.sort((a, b) => orden(a.alumnoId) - orden(b.alumnoId));
  const nEtapa = (e: Etapa | null) => (e ? ['Infantila', 'Cicle iniciau', 'Cicle superior'].indexOf(e) : 9);
  // Ciclo primero (orden de escuela), luego escenario y turno: nunca se intercalan ciclos.
  return grupos.sort((a, b) => a.trimestreId.localeCompare(b.trimestreId) || nEtapa(a.etapa) - nEtapa(b.etapa)
    || (escenario(s, a.escenarioId)?.nombre ?? '').localeCompare(escenario(s, b.escenarioId)?.nombre ?? '') || a.turno - b.turno);
}

/** Orden de trabajo: primero lo empezado, después lo pendiente; dentro, trimestre, turno y lista de clase. */
export function ordenTrabajo(s: EstadoEscenaris) {
  const orden = (id: string) => s.alumnos.findIndex(a => a.id === id);
  return (a: Participacion, b: Participacion) => ordenEstado[a.estado] - ordenEstado[b.estado] || a.trimestreId.localeCompare(b.trimestreId)
    || a.turno - b.turno || a.escenarioId.localeCompare(b.escenarioId) || orden(a.alumnoId) - orden(b.alumnoId);
}

/** Trimestre que abre la ficha si no se indica: el que tiene trabajo mío pendiente, si no el último con evaluaciones. */
export function trimestrePorDefecto(s: EstadoEscenaris, alumnoId: string, yo: Docente) {
  const parts = s.participaciones.filter(p => p.alumnoId === alumnoId);
  return s.trimestres.find(t => parts.some(p => p.trimestreId === t.id && abierta(p) && puedeEvaluar(s, yo, p)))?.id
    ?? [...s.trimestres].reverse().find(t => parts.some(p => p.trimestreId === t.id))?.id
    ?? s.trimestres[0]?.id ?? '';
}

/** Alumno existe (para mensajes). */
export const existeAlumno = (s: EstadoEscenaris, id: string) => !!alumno(s, id);
