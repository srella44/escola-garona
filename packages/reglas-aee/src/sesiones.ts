import { asignacionesVigentes, esNoLectivo, horarioVigente, mesCerrado, susTemporalPara } from './calendario';
import { diaSemana, maxF, mesDe, minF, minutosEntre, sumarDias } from './formato';
import type { Actividad, Actor, Ahora, EstadoAee, Sesion } from './tipos';

/* ---------- Generación de sesiones (idempotente, clave estable) ---------- */

export const claveSesion = (actividadId: string, fecha: string, plaza: number) => `${actividadId}|${fecha}|p${plaza}`;

/**
 * Crea las sesiones que falten hasta `ahora.fecha` y resincroniza las automáticas
 * que nadie ha tocado (horario, titular y sustitución temporal) en meses abiertos.
 * La clave es actividad|fecha|plaza: cambiar la hora de la actividad actualiza la
 * sesión existente en vez de crear otra (B-02/B-03).
 */
/** Clases programadas de una actividad en un día (una por plaza vigente), sin mirar si ya existen. */
export function planDia(s: EstadoAee, a: Actividad, f: string) {
  const t = s.temporada;
  if (a.estado !== 'Activa' || f < maxF(t.inicio, a.inicio ?? t.inicio) || f > minF(t.fin, a.fin ?? t.fin)) return [];
  const h = horarioVigente(a, f);
  if (!h || !h.dias.includes(diaSemana(f)) || esNoLectivo(s, f)) return [];
  return asignacionesVigentes(s, a.id, f).map(asig => {
    const st = susTemporalPara(s, a.id, asig.plaza, f);
    return {
      clave: claveSesion(a.id, f, asig.plaza), actividadId: a.id, fecha: f, plaza: asig.plaza,
      titularId: asig.monitorId, monitorId: st ? st.substitutoId : asig.monitorId, substitucion: !!st,
      validacion: st ? 'Validada' as const : null, susTemporalId: st?.id ?? null,
      inicio: h.inicio, fin: h.fin, minutos: minutosEntre(h.inicio, h.fin),
    };
  });
}
export type SesionPrevista = ReturnType<typeof planDia>[number];

/**
 * `desde` (opcional) limita la ventana de fechas que se revisa: el servidor genera por
 * meses y solo carga las sesiones de esa ventana. Sin `desde`, toda la temporada.
 */
export function generarSesiones(s: EstadoAee, ahora: Ahora, desde?: string): EstadoAee {
  const t = s.temporada;
  const porClave = new Map(s.sesiones.map(x => [x.clave, x]));
  const nuevas: Sesion[] = [];
  const cambiadas = new Map<string, Sesion>();
  for (const a of s.actividades) {
    if (a.estado !== 'Activa') continue;
    const hasta = minF(t.fin, ahora.fecha);
    for (let f = maxF(t.inicio, a.inicio ?? t.inicio, desde ?? t.inicio); f <= hasta; f = sumarDias(f, 1)) {
      const mes = mesDe(f);
      for (const p of planDia(s, a, f)) {
        const { clave, actividadId: _a, fecha: _f, plaza: _p, ...esperado } = p;
        const prev = porClave.get(clave);
        if (!prev) {
          if (mesCerrado(s, p.titularId, mes) || mesCerrado(s, p.monitorId, mes)) continue;
          nuevas.push({ id: clave, ...p, tipo: 'Ordinària', aprobacion: null, automatica: true, manual: false, detalle: '' });
          continue;
        }
        if (!prev.automatica || prev.manual || prev.tipo === 'Cancelada') continue;
        if ([prev.monitorId, prev.titularId, p.monitorId, p.titularId].some(m => mesCerrado(s, m, mes))) continue;
        const difiere = (Object.keys(esperado) as (keyof typeof esperado)[]).some(k => prev[k] !== esperado[k]);
        if (difiere) cambiadas.set(prev.id, { ...prev, ...esperado });
      }
    }
  }
  if (!nuevas.length && !cambiadas.size) return s;
  const sesiones = [...s.sesiones.map(x => cambiadas.get(x.id) ?? x), ...nuevas]
    .sort((x, y) => x.fecha.localeCompare(y.fecha) || x.inicio.localeCompare(y.inicio) || x.clave.localeCompare(y.clave));
  return { ...s, sesiones };
}

/**
 * Clases previstas (aún no generadas) entre dos fechas: el calendario y la
 * «Pròxima session programada» las calculan con las mismas reglas que el generador.
 */
export function sesionesPrevistas(s: EstadoAee, desde: string, hasta: string, ahora: Ahora): SesionPrevista[] {
  const out: SesionPrevista[] = [];
  const existentes = new Set(s.sesiones.map(x => x.clave));
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) {
    for (const a of s.actividades) {
      for (const p of planDia(s, a, f)) {
        if (existentes.has(p.clave)) continue;
        if (f < ahora.fecha) continue;
        out.push(p);
      }
    }
  }
  return out.sort((x, y) => x.fecha.localeCompare(y.fecha) || x.inicio.localeCompare(y.inicio));
}

/** Actividades visibles para pasar lista: las asignadas, las que cubre como sustituto (temporal o puntual), o todas si es admin. */
export function actividadesParaLista(s: EstadoAee, actor: Actor, ahora: Ahora): Actividad[] {
  if (actor.admin) return s.actividades.filter(a => a.estado === 'Activa');
  const ids = new Set<string>();
  for (const x of s.asignaciones) if (x.monitorId === actor.id && (x.hasta === null || x.hasta >= s.temporada.inicio)) ids.add(x.actividadId);
  for (const t of s.substituciones) if (t.substitutoId === actor.id && t.hasta >= mesDe(ahora.fecha) + '-01') ids.add(t.actividadId);
  for (const x of s.sesiones) if (x.monitorId === actor.id && mesDe(x.fecha) === mesDe(ahora.fecha)) ids.add(x.actividadId);
  return s.actividades.filter(a => ids.has(a.id) && a.estado !== 'Arxivada');
}

/** Sesiones de una actividad que el actor puede ver para pasar lista (admin: todas). */
export function sesionesParaLista(s: EstadoAee, actividadId: string, actor: Actor) {
  return s.sesiones.filter(x => x.actividadId === actividadId && x.tipo !== 'Cancelada' && x.aprobacion !== 'Refusada' && (actor.admin || x.monitorId === actor.id))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.inicio.localeCompare(b.inicio));
}
