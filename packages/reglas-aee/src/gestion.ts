import { actividad, anotar, bien, esAdminRol, esMonitorQueImparte, fallo, monitor, nombreActividad, nombreMonitor, sig, SOLO_ADMIN } from './base';
import { asignacionesVigentes, esNoLectivo, horarioVigente, mesCerrado } from './calendario';
import { diaSemana, esFecha, esHora, euros, mesDe, minutosEntre, mesTxt } from './formato';
import { candidatosSubstitucion } from './marcado';
import { DIAS } from './textos';
import type { Actividad, Actor, Asignacion, EstadoAee, Franja, Horario, Monitor, Resultado, Rol, SubstitucionTemporal, TipoTarifa } from './tipos';

/* ---------- Actividades, monitores, sustituciones temporales ---------- */

export interface DatosActividad {
  id?: string; nombre: string; grupo: string; franja: Franja; estado: Actividad['estado']; tipoTarifa: TipoTarifa; tarifa: number | null;
  inicio: string | null; fin: string | null; horario?: Horario;
  /** Descripción (opcional, hasta 2000 caracteres). Sin el campo, se conserva la que había. */
  descripcion?: string;
}
export const MAX_DESCRIPCION = 2000;
const limpiarDescripcion = (t: string) => t.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

export function guardarActividad(s: EstadoAee, d: DatosActividad, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!d.nombre.trim()) return fallo('Cau un nòm entara activitat.');
  if (d.nombre.trim().length > 120) return fallo('Nòm massa long (màxim 120 caractèrs).');
  const descripcion = d.descripcion === undefined ? undefined : limpiarDescripcion(d.descripcion);
  if (descripcion !== undefined && descripcion.length > MAX_DESCRIPCION) return fallo(`Descripcion massa longa (màxim ${MAX_DESCRIPCION} caractèrs).`);
  if (d.tarifa !== null && (!Number.isInteger(d.tarifa) || d.tarifa < 0 || d.tarifa > 99999)) return fallo('Tarifa non valida (0–999,99 €).');
  if (d.inicio && d.fin && d.fin < d.inicio) return fallo('Era data de fin a d’èster posterior ara d’inici.');
  if (d.id) {
    const prev = actividad(s, d.id);
    if (!prev) return fallo('Activitat non trobada.');
    const nueva: Actividad = {
      ...prev, nombre: d.nombre.trim(), grupo: d.grupo.trim(), franja: d.franja, estado: d.estado, tipoTarifa: d.tipoTarifa, tarifa: d.tarifa, inicio: d.inicio, fin: d.fin,
      ...(descripcion !== undefined ? { descripcion } : {}),
    };
    const cambioDesc = descripcion !== undefined && descripcion !== (prev.descripcion ?? '');
    return bien(anotar({ ...s, actividades: s.actividades.map(a => (a.id === d.id ? nueva : a)) }, actor.nombre, 'Activitat modificada', `${nueva.nombre}${cambioDesc ? ' · descripcion cambiada' : ''}`));
  }
  const h = d.horario;
  if (!h) return fallo('Cau un orari.');
  const eh = validarHorario(h);
  if (eh) return fallo(eh);
  const [s2, id] = sig(s, 'a');
  const nueva: Actividad = {
    id, nombre: d.nombre.trim(), grupo: d.grupo.trim(), franja: d.franja, estado: d.estado, tipoTarifa: d.tipoTarifa, tarifa: d.tarifa, inicio: d.inicio, fin: d.fin,
    horarios: [{ ...h, desde: s.temporada.inicio }], descripcion: descripcion ?? '',
  };
  return bien(anotar({ ...s2, actividades: [...s2.actividades, nueva] }, actor.nombre, 'Activitat creada', nueva.nombre));
}

/** Nombre propuesto para la copia: «Escacs» → «Escacs (còpia)», «Escacs (còpia)» → «Escacs (còpia 2)»… */
export function nombreCopia(s: EstadoAee, nombre: string): string {
  const base = nombre.replace(/ \(còpia(?: \d+)?\)$/, '');
  const usados = new Set(s.actividades.map(a => a.nombre));
  for (let n = 1; ; n++) {
    const t = n === 1 ? `${base} (còpia)` : `${base} (còpia ${n})`;
    if (!usados.has(t)) return t;
  }
}

/**
 * «Duplicar»: actividad nueva con los mismos datos (grupo, franja, tarifa, fechas, descripción) y el
 * horario vigente (desde el inicio de la temporada), SIN monitores ni sustituciones: así no genera
 * sesiones hasta que se le asigne un monitor. Queda activa y sale en «Per hèr» como «sense monitor».
 */
export function duplicarActividad(s: EstadoAee, id: string, nombre: string, actor: Actor, hoy?: string): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const a = actividad(s, id);
  if (!a) return fallo('Activitat non trobada.');
  const n = nombre.trim().replace(/\s+/g, ' ');
  if (!n) return fallo('Cau un nòm entara activitat.');
  if (s.actividades.some(x => x.nombre.toLowerCase() === n.toLowerCase())) return fallo('Ja i a ua activitat damb aguest nòm.');
  const h = (hoy ? horarioVigente(a, hoy) : null) ?? [...a.horarios].sort((x, y) => x.desde.localeCompare(y.desde)).at(-1);
  if (!h) return fallo('Era activitat non a orari.');
  const r = guardarActividad(s, {
    nombre: n, grupo: a.grupo, franja: a.franja, estado: a.estado === 'Arxivada' ? 'Activa' : a.estado, tipoTarifa: a.tipoTarifa, tarifa: a.tarifa,
    inicio: a.inicio, fin: a.fin, horario: { ...h, dias: [...h.dias] }, descripcion: a.descripcion ?? '',
  }, actor);
  if (!r.ok) return r;
  const nueva = r.estado.actividades.at(-1)!;
  return bien({ ...r.estado, registro: [{ at: '', quien: actor.nombre, accion: 'Activitat duplicada', detalle: `${a.nombre} → ${nueva.nombre} (orari copiat, sense monitors)` }, ...s.registro] },
    `Activitat duplicada: ${nueva.nombre}. Assigna-li un monitor.`);
}

function validarHorario(h: Horario): string | null {
  if (!h.dias.length || h.dias.some(d => !Number.isInteger(d) || d < 1 || d > 5)) return 'Tria es dies (deluns a diuendres).';
  if (!esHora(h.inicio) || !esHora(h.fin) || minutosEntre(h.inicio, h.fin) <= 0) return 'Era ora de fin a d’èster posterior ara d’inici.';
  if (!esFecha(h.desde)) return 'Data d’efècte non valida.';
  return null;
}

/** Nuevo horario con fecha de efecto. Las sesiones intactas de meses abiertos se actualizan sin duplicarse. */
export function cambiarHorario(s: EstadoAee, actividadId: string, h: Horario, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const a = actividad(s, actividadId);
  if (!a) return fallo('Activitat non trobada.');
  const e = validarHorario(h);
  if (e) return fallo(e);
  if (h.desde < s.temporada.inicio || h.desde > s.temporada.fin) return fallo('Era data d’efècte a d’èster dins dera temporada.');
  const horarios = [...a.horarios.filter(x => x.desde !== h.desde), { ...h, dias: [...h.dias].sort() }].sort((x, y) => x.desde.localeCompare(y.desde));
  return bien(anotar({ ...s, actividades: s.actividades.map(x => (x.id === a.id ? { ...x, horarios } : x)) }, actor.nombre, 'Orari cambiat',
    `${a.nombre} · a partir de ${h.desde} · ${h.dias.map(d => DIAS[d].slice(0, 2)).join(',')} ${h.inicio}–${h.fin}`));
}

export function asignarMonitor(s: EstadoAee, d: Omit<Asignacion, 'id'>, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const m = monitor(s, d.monitorId);
  if (!m || !m.activo || !esMonitorQueImparte(m)) return fallo('Tria un monitor actiu que hè classes.');
  if (!esFecha(d.desde) || (d.hasta !== null && (!esFecha(d.hasta) || d.hasta < d.desde))) return fallo('Dates de vigéncia non valides.');
  if (!Number.isInteger(d.plaza) || d.plaza < 1 || d.plaza > 4) return fallo('Plaça non valida (1–4).');
  const solapa = (x: Asignacion) => x.desde <= (d.hasta ?? '9999') && d.desde <= (x.hasta ?? '9999');
  if (s.asignaciones.some(x => x.actividadId === d.actividadId && x.plaza === d.plaza && solapa(x))) return fallo('Aguesta plaça ja a un monitor en aqueres dates. Finaliza era assignacion anteriora abans.');
  if (s.asignaciones.some(x => x.actividadId === d.actividadId && x.monitorId === d.monitorId && solapa(x))) return fallo('Aguest monitor ja ei assignat ara activitat en aqueres dates.');
  const [s2, id] = sig(s, 'as');
  return bien(anotar({ ...s2, asignaciones: [...s2.asignaciones, { ...d, id }] }, actor.nombre, 'Monitor assignat',
    `${nombreActividad(s, d.actividadId)} · plaça ${d.plaza} · ${m.nombre} · ${d.desde}${d.hasta ? `→${d.hasta}` : ''}`));
}
export function finalizarAsignacion(s: EstadoAee, id: string, hasta: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const a = s.asignaciones.find(x => x.id === id);
  if (!a) return fallo('Assignacion non trobada.');
  if (!esFecha(hasta) || hasta < a.desde) return fallo('Era data de fin a d’èster posterior ar inici.');
  return bien(anotar({ ...s, asignaciones: s.asignaciones.map(x => (x.id === id ? { ...x, hasta } : x)) }, actor.nombre, 'Assignacion finalizada',
    `${nombreActividad(s, a.actividadId)} · ${nombreMonitor(s, a.monitorId)} · enquia ${hasta}`));
}

export function guardarSubstitucionTemporal(s: EstadoAee, d: Omit<SubstitucionTemporal, 'id' | 'titularId'>, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!esFecha(d.desde) || !esFecha(d.hasta) || d.hasta < d.desde) return fallo('Era data de fin a d’èster igual o posterior ara d’inici.');
  const titular = asignacionesVigentes(s, d.actividadId, d.desde).find(x => x.plaza === d.plaza);
  if (!titular) return fallo('Aguesta plaça non a monitor titular ena data d’inici.');
  const sub = monitor(s, d.substitutoId);
  if (!sub || !candidatosSubstitucion(s, titular.monitorId).some(m => m.id === sub.id)) return fallo('Tria un substitut actiu e diferent deth titular.');
  if (d.tarifaHora !== null && (!Number.isInteger(d.tarifaHora) || d.tarifaHora < 0 || d.tarifaHora > 99999)) return fallo('Tarifa non valida (0–999,99 €/h).');
  const dias = d.dias.length ? d.dias : [1, 2, 3, 4, 5, 6, 7];
  const solapa = s.substituciones.some(t => t.actividadId === d.actividadId && t.plaza === d.plaza && t.desde <= d.hasta && d.desde <= t.hasta &&
    (t.dias.length === 0 || t.dias.some(x => dias.includes(x))));
  if (solapa) return fallo('Se solape damb ua auta substitucion temporau dera madeisha plaça.');
  const [s2, id] = sig(s, 'st');
  return bien(anotar({ ...s2, substituciones: [...s2.substituciones, { ...d, id, titularId: titular.monitorId }] }, actor.nombre,
    'Substitucion temporau sauvada', `${nombreActividad(s, d.actividadId)} · ${nombreMonitor(s, titular.monitorId)} → ${sub.nombre} · ${d.desde}→${d.hasta}`));
}
export function eliminarSubstitucionTemporal(s: EstadoAee, id: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const t = s.substituciones.find(x => x.id === id);
  if (!t) return fallo('Substitucion non trobada.');
  return bien(anotar({ ...s, substituciones: s.substituciones.filter(x => x.id !== id) }, actor.nombre, 'Substitucion temporau eliminada',
    `${nombreActividad(s, t.actividadId)} · ${nombreMonitor(s, t.substitutoId)}`), 'Es sessions intactes de mesi dubèrts tornen ath titular.');
}

/** Retroactivo en meses abiertos: las sesiones automáticas intactas de ese día quedan anuladas. */
export function anadirNoLectivo(s: EstadoAee, fecha: string, motivo: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!esFecha(fecha) || diaSemana(fecha) > 5) return fallo('Tria un dia laborable.');
  if (esNoLectivo(s, fecha)) return fallo('Aguest dia ja ei non lectiu.');
  let anuladas = 0;
  const sesiones = s.sesiones.map(x => {
    if (x.fecha !== fecha || !x.automatica || x.manual || x.tipo === 'Cancelada') return x;
    if ([x.monitorId, x.titularId].some(m => mesCerrado(s, m, mesDe(fecha)))) return x;
    anuladas += 1;
    return { ...x, tipo: 'Cancelada' as const, monitorId: x.titularId, substitucion: false, validacion: null, susTemporalId: null, detalle: `Dia non lectiu: ${motivo || 'Non lectiu'}` };
  });
  return bien(anotar({ ...s, sesiones, noLectivos: [...s.noLectivos, { fecha, motivo: motivo.trim() || 'Non lectiu' }].sort((a, b) => a.fecha.localeCompare(b.fecha)) },
    actor.nombre, 'Dia non lectiu apondut', `${fecha} · ${anuladas} session(s) anullada(s)`), anuladas ? `${anuladas} session(s) ja generades an quedat anullades.` : undefined);
}

export interface DatosMonitor { id?: string; nombre: string; usuario: string; rol: Rol; activo: boolean; tarifaHora: number | null; iban: string }
export function guardarMonitor(s: EstadoAee, d: DatosMonitor, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!d.nombre.trim()) return fallo('Cau un nòm.');
  const usuario = d.usuario.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(usuario)) return fallo('Usuari non valid (3–40: letres, chifres, . _ -).');
  if (s.monitores.some(m => m.usuario === usuario && m.id !== d.id)) return fallo('Aguest usuari ja existís.');
  if (d.tarifaHora !== null && (!Number.isInteger(d.tarifaHora) || d.tarifaHora < 0 || d.tarifaHora > 99999)) return fallo('Tarifa non valida (0–999,99 €/h).');
  const iban = d.iban.replace(/\s/g, '').toUpperCase();
  // La demo solo valida la forma (ES + 22 chifres) para aceptar IBAN ficticios ES00…; la app real valida también el módulo 97.
  if (iban && !/^ES\d{22}$/.test(iban)) return fallo('IBAN non valid (ES + 22 chifres).');
  if (d.id) {
    const prev = monitor(s, d.id);
    if (!prev) return fallo('Monitor non trobat.');
    if (d.id === actor.id && (!d.activo || !esAdminRol(d.rol))) return fallo('Non te pòs desactivar ne trèir-te eth ròtle d’administracion.');
    const nuevo: Monitor = { ...prev, nombre: d.nombre.trim(), usuario, rol: d.rol, activo: d.activo, tarifaHora: d.tarifaHora, iban: iban || prev.iban };
    return bien(anotar({ ...s, monitores: s.monitores.map(m => (m.id === d.id ? nuevo : m)) }, actor.nombre, 'Monitor modificat',
      `${nuevo.nombre}${prev.tarifaHora !== nuevo.tarifaHora ? ` · tarifa ${euros(prev.tarifaHora)}→${euros(nuevo.tarifaHora)}` : ''}${iban ? ' · IBAN cambiat' : ''}`));
  }
  const [s2, id] = sig(s, 'm');
  const nuevo: Monitor = { id, nombre: d.nombre.trim(), usuario, rol: d.rol, activo: d.activo, tarifaHora: d.tarifaHora, iban };
  return bien(anotar({ ...s2, monitores: [...s2.monitores, nuevo] }, actor.nombre, 'Monitor creat', nuevo.nombre));
}

/** Lo que un monitor tiene en la base: con algo de esto no se puede eliminar (solo desactivar). */
export interface HistoriaMonitor {
  asignaciones: number; sesiones: number; substituciones: number; liquidaciones: number; ajustes: number; pruebas: number;
  /** Lo que solo sabe el servidor (pagos, listas o documentos registrados por esta persona). */
  otros?: number;
}
export function historiaMonitor(s: EstadoAee, id: string): HistoriaMonitor {
  return {
    asignaciones: s.asignaciones.filter(x => x.monitorId === id).length,
    sesiones: s.sesiones.filter(x => x.monitorId === id || x.titularId === id).length,
    substituciones: s.substituciones.filter(x => x.titularId === id || x.substitutoId === id).length,
    liquidaciones: s.liquidaciones.filter(x => x.monitorId === id).length,
    ajustes: s.ajustes.filter(x => x.monitorId === id).length,
    pruebas: s.pruebas.filter(x => x.monitorId === id).length,
  };
}
export const tieneHistoriaMonitor = (h: HistoriaMonitor) => Object.values(h).some(n => (n ?? 0) > 0);

/** «12 sessions, 2 assignacions» (lo que impide eliminar), para explicar por qué solo se puede desactivar. */
export function textoHistoriaMonitor(h: HistoriaMonitor): string {
  const partes: [number | undefined, string, string][] = [
    [h.sesiones, 'session', 'sessions'], [h.asignaciones, 'assignacion', 'assignacions'], [h.substituciones, 'substitucion', 'substitucions'],
    [h.liquidaciones, 'liquidacion', 'liquidacions'], [h.ajustes, 'ajustament', 'ajustaments'], [h.pruebas, 'alumne a pròva', 'alumnes a pròva'],
    [h.otros, 'auta dada', 'autes dades'],
  ];
  return partes.filter(([n]) => (n ?? 0) > 0).map(([n, u, v]) => `${n} ${n === 1 ? u : v}`).join(', ');
}

/**
 * Eliminar un monitor SOLO si no tiene ninguna historia (ni asignaciones, ni sesiones, ni
 * sustituciones, liquidaciones, ajustes, pruebas ni nada registrado por él). Si la tiene, solo se
 * puede desactivar (se conserva todo). Nadie se elimina a sí mismo. El servidor suma a `historia` lo
 * que hay en tablas que las reglas no cargan.
 */
export function eliminarMonitor(s: EstadoAee, id: string, actor: Actor, historia: HistoriaMonitor = historiaMonitor(s, id)): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const m = monitor(s, id);
  if (!m) return fallo('Monitor non trobat.');
  if (id === actor.id) return fallo('Non te pòs eliminar a tu madeish.');
  if (tieneHistoriaMonitor(historia)) {
    return fallo(`${m.nombre} a istoriau (${textoHistoriaMonitor(historia)}): non se pòt eliminar, sonque desactivar. Desactivar li barre er accès e consèrve tot.`);
  }
  return bien(anotar({ ...s, monitores: s.monitores.filter(x => x.id !== id), credenciales: s.credenciales.filter(c => c.monitorId !== id) }, actor.nombre,
    'Monitor eliminat', `${m.nombre} (${m.usuario}) · sense istoriau`), `${m.nombre} eliminat.`);
}

export function revelarIban(s: EstadoAee, monitorId: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const m = monitor(s, monitorId);
  if (!m?.iban) return fallo('Aguest monitor non a IBAN.');
  return bien(anotar(s, actor.nombre, 'IBAN consultat', m.nombre));
}

/** «Copiar IBAN»: solo la administración; queda en el registro como la consulta. */
export function copiarIban(s: EstadoAee, monitorId: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const m = monitor(s, monitorId);
  if (!m?.iban) return fallo('Aguest monitor non a IBAN.');
  return bien(anotar(s, actor.nombre, 'IBAN copiat', m.nombre));
}

/**
 * IBAN completos de los monitores de un resumen de transferencias (documento «damb IBAN»):
 * solo la administración y una entrada en el registro con el mes y cuántos.
 */
export function revelarIbanesMes(s: EstadoAee, mes: string, monitorIds: string[], actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const con = monitorIds.map(id => monitor(s, id)).filter(m => !!m?.iban);
  if (!con.length) return fallo('Cap monitor damb IBAN en aguest resum.');
  return bien(anotar(s, actor.nombre, 'IBAN consultat (resum de transferéncies)', `${mesTxt(mes)} · ${con.length} monitor(s)`));
}
