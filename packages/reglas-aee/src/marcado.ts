import { actividad, anotar, bien, esMonitorQueImparte, fallo, monitor, nombreActividad, nombreMonitor, sig, SOLO_ADMIN } from './base';
import { mesCerrado, mesEnviado, susTemporalPara, vigente } from './calendario';
import { esFecha, esHora, mesDe, minutosEntre } from './formato';
import { pagoSesion } from './pagos';
import type { Actor, Ahora, EstadoAee, Monitor, Resultado, Sesion } from './tipos';

/* ---------- Sesiones: marcar, validar, clases extra ---------- */

function puedeTocarSesion(s: EstadoAee, ses: Sesion, actor: Actor, nuevoMonitor?: string): string | null {
  const mes = mesDe(ses.fecha);
  const implicados = [ses.titularId, ses.monitorId, ...(nuevoMonitor ? [nuevoMonitor] : [])];
  if (actor.admin) return implicados.some(m => mesCerrado(s, m, mes)) ? 'Eth mes ja ei barrat (Revisada o Pagada).' : null;
  if (ses.titularId !== actor.id && ses.monitorId !== actor.id) return 'Aguesta session non ei tua.';
  return implicados.some(m => mesEnviado(s, m, mes)) ? 'Era liquidacion d’aguest mes ja s’a enviat: parla damb era administracion.' : null;
}

export function candidatosSubstitucion(s: EstadoAee, excluir: string): Monitor[] {
  return s.monitores.filter(m => m.activo && esMonitorQueImparte(m) && m.id !== excluir);
}

export type AccionSesion = 'normal' | 'substitut' | 'anullada';
export function marcarSesion(s: EstadoAee, sesionId: string, accion: AccionSesion, actor: Actor, substitutoId?: string): Resultado {
  const ses = s.sesiones.find(x => x.id === sesionId);
  if (!ses) return fallo('Session non trobada.');
  if (ses.plaza === null) return fallo('Es classes extra s’aproven o se refusen; non se marquen.');
  let cambio: Partial<Sesion>;
  if (accion === 'normal') {
    const st = susTemporalPara(s, ses.actividadId, ses.plaza, ses.fecha);
    cambio = { tipo: 'Ordinària', monitorId: st?.substitutoId ?? ses.titularId, substitucion: !!st, validacion: st ? 'Validada' : null, susTemporalId: st?.id ?? null };
  } else if (accion === 'substitut') {
    const sub = substitutoId ? monitor(s, substitutoId) : undefined;
    if (!sub || !candidatosSubstitucion(s, ses.titularId).some(m => m.id === sub.id)) return fallo('Tria un companh actiu (diferent deth titular) coma substitut.');
    cambio = { tipo: 'Ordinària', monitorId: sub.id, substitucion: true, validacion: actor.admin ? 'Validada' : 'Pendenta', susTemporalId: null };
  } else {
    cambio = { tipo: 'Cancelada', monitorId: ses.titularId, substitucion: false, validacion: null, susTemporalId: null };
  }
  const err = puedeTocarSesion(s, ses, actor, cambio.monitorId);
  if (err) return fallo(err);
  const nueva = { ...ses, ...cambio, manual: true };
  const accionTxt = accion === 'normal' ? 'Classa normau' : accion === 'substitut' ? 'Substitucion marcada' : 'Classa anullada';
  return bien(anotar({ ...s, sesiones: s.sesiones.map(x => (x.id === ses.id ? nueva : x)) }, actor.nombre, accionTxt,
    `${nombreActividad(s, ses.actividadId)} · ${ses.fecha}${accion === 'substitut' ? ` · ${nombreMonitor(s, nueva.monitorId)}${nueva.validacion === 'Pendenta' ? ' (pendenta de validar)' : ''}` : ''}`));
}

export function validarSubstitucion(s: EstadoAee, sesionId: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const ses = s.sesiones.find(x => x.id === sesionId);
  if (!ses || !ses.substitucion || ses.validacion !== 'Pendenta') return fallo('Non i a cap substitucion pendenta en aguesta session.');
  const err = puedeTocarSesion(s, ses, actor);
  if (err) return fallo(err);
  return bien(anotar({ ...s, sesiones: s.sesiones.map(x => (x.id === sesionId ? { ...x, validacion: 'Validada' as const } : x)) }, actor.nombre,
    'Substitucion validada', `${nombreActividad(s, ses.actividadId)} · ${ses.fecha} · ${nombreMonitor(s, ses.monitorId)}`));
}

/** Corrige la hora real de una sesión: la clave NO cambia, así que nunca se duplica ni se paga dos veces. */
export function corregirHora(s: EstadoAee, sesionId: string, inicio: string, fin: string, actor: Actor): Resultado {
  const ses = s.sesiones.find(x => x.id === sesionId);
  if (!ses) return fallo('Session non trobada.');
  if (!esHora(inicio) || !esHora(fin) || minutosEntre(inicio, fin) <= 0) return fallo('Era ora de fin a d’èster posterior ara d’inici.');
  if (minutosEntre(inicio, fin) > 12 * 60) return fallo('Ua session non pòt passar de 12 ores.');
  const err = puedeTocarSesion(s, ses, actor);
  if (err) return fallo(err);
  return bien(anotar({ ...s, sesiones: s.sesiones.map(x => (x.id === sesionId ? { ...x, inicio, fin, minutos: minutosEntre(inicio, fin), manual: true } : x)) },
    actor.nombre, 'Registre corregit', `${nombreActividad(s, ses.actividadId)} · ${ses.fecha} · ${ses.inicio}→${inicio}`),
    'Ora corregida. Era session manten era madeisha clau: non se duplique.');
}

export interface ClaseExtra { actividadId: string; fecha: string; inicio: string; fin: string; tipo: 'Extraordinària' | 'Recuperacion'; monitorId: string; detalle: string }
export function registrarClaseExtra(s: EstadoAee, c: ClaseExtra, actor: Actor, ahora: Ahora): Resultado {
  const monitorId = actor.admin ? c.monitorId : actor.id;
  const a = actividad(s, c.actividadId);
  if (!a) return fallo('Tria ua activitat.');
  if (!esFecha(c.fecha) || c.fecha < s.temporada.inicio || c.fecha > s.temporada.fin) return fallo('Era data a d’èster dins dera temporada.');
  if (c.fecha > ahora.fecha) return fallo('Non se pòden registrar classes futures.');
  if (!esHora(c.inicio) || !esHora(c.fin) || minutosEntre(c.inicio, c.fin) <= 0) return fallo('Era ora de fin a d’èster posterior ara d’inici.');
  const min = minutosEntre(c.inicio, c.fin);
  if (min > 12 * 60) return fallo('Ua session non pòt passar de 12 ores.');
  const m = monitor(s, monitorId);
  if (!m || !m.activo || !esMonitorQueImparte(m)) return fallo('Monitor non valid.');
  if (!actor.admin && !s.asignaciones.some(x => x.actividadId === a.id && x.monitorId === monitorId && vigente(x.desde, x.hasta, c.fecha))) {
    return fallo('Sonque pòs registrar classes extra des tues activitats.');
  }
  const mes = mesDe(c.fecha);
  if (actor.admin ? mesCerrado(s, monitorId, mes) : mesEnviado(s, monitorId, mes)) return fallo('Eth mes d’aguesta data ja ei barrat entà tu.');
  const solapa = s.sesiones.some(x => x.actividadId === a.id && x.fecha === c.fecha && x.monitorId === monitorId && x.tipo !== 'Cancelada' &&
    x.aprobacion !== 'Refusada' && x.inicio < c.fin && c.inicio < x.fin);
  if (solapa) return fallo('Aguesta classa ja ei registrada (se solape damb ua auta session deth madeish dia).');
  const [s2, id] = sig(s, 'x');
  const ses: Sesion = {
    id, clave: `${a.id}|${c.fecha}|${id}`, actividadId: a.id, fecha: c.fecha, plaza: null, inicio: c.inicio, fin: c.fin, minutos: min,
    titularId: monitorId, monitorId, tipo: c.tipo, substitucion: false, validacion: null,
    aprobacion: actor.admin ? 'Aprovada' : 'Pendenta', automatica: false, manual: true, susTemporalId: null, detalle: c.detalle.trim(),
  };
  return bien(anotar({ ...s2, sesiones: [...s2.sesiones, ses] }, actor.nombre, 'Classa extra registrada',
    `${a.nombre} · ${c.fecha} · ${m.nombre}${actor.admin ? '' : ' (pendenta d’aprovar)'}`),
  actor.admin ? 'Classa extra registrada e aprovada.' : 'Classa extra registrada. Se pagarà quan l’aprove era administracion.');
}

export function resolverClaseExtra(s: EstadoAee, sesionId: string, aprobar: boolean, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const ses = s.sesiones.find(x => x.id === sesionId);
  if (!ses || ses.aprobacion !== 'Pendenta') return fallo('Aguesta classa non ei pendenta d’aprovar.');
  if (mesCerrado(s, ses.monitorId, mesDe(ses.fecha))) return fallo('Eth mes ja ei barrat.');
  const aprobacion = aprobar ? 'Aprovada' as const : 'Refusada' as const;
  return bien(anotar({ ...s, sesiones: s.sesiones.map(x => (x.id === sesionId ? { ...x, aprobacion } : x)) }, actor.nombre,
    aprobar ? 'Classa extra aprovada' : 'Classa extra refusada', `${nombreActividad(s, ses.actividadId)} · ${ses.fecha} · ${nombreMonitor(s, ses.monitorId)}`));
}

/** Sesiones de un monitor en un mes: las que imparte, las que cubre y las que ha cedido. */
export function sesionesDeMonitor(s: EstadoAee, monitorId: string, mes: string) {
  return s.sesiones
    .filter(x => mesDe(x.fecha) === mes && (x.monitorId === monitorId || x.titularId === monitorId))
    .map(x => ({ ses: x, papel: x.monitorId !== monitorId ? 'cedida' as const : x.substitucion ? 'substitucion' as const : 'propia' as const, pago: pagoSesion(s, x) }))
    .sort((a, b) => b.ses.fecha.localeCompare(a.ses.fecha) || a.ses.inicio.localeCompare(b.ses.inicio));
}
