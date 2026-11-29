import { diaSemana } from './formato';
import type { Actividad, Asignacion, EstadoAee, EstadoLiq, Horario, SubstitucionTemporal } from './tipos';


export function horarioVigente(a: Actividad, fecha: string): Horario | null {
  const h = [...a.horarios].sort((x, y) => x.desde.localeCompare(y.desde)).filter(x => x.desde <= fecha);
  return h.length ? h[h.length - 1] : null;
}
export const vigente = (desde: string, hasta: string | null, fecha: string) => desde <= fecha && (hasta === null || fecha <= hasta);

export function asignacionesVigentes(s: EstadoAee, actividadId: string, fecha: string): Asignacion[] {
  return s.asignaciones
    .filter(x => x.actividadId === actividadId && vigente(x.desde, x.hasta, fecha))
    .sort((a, b) => a.plaza - b.plaza);
}
export function monitoresDeActividad(s: EstadoAee, actividadId: string, fecha: string): string[] {
  return asignacionesVigentes(s, actividadId, fecha).map(a => a.monitorId);
}
export function susTemporalPara(s: EstadoAee, actividadId: string, plaza: number, fecha: string): SubstitucionTemporal | undefined {
  const d = diaSemana(fecha);
  return s.substituciones.find(t => t.actividadId === actividadId && t.plaza === plaza &&
    t.desde <= fecha && fecha <= t.hasta && (t.dias.length === 0 || t.dias.includes(d)));
}
export const esNoLectivo = (s: EstadoAee, fecha: string) => s.noLectivos.some(n => n.fecha === fecha);

/* ---------- Liquidaciones: estado del mes ---------- */

export const claveLiq = (monitorId: string, mes: string) => `${monitorId}|${mes}`;
export function estadoLiq(s: EstadoAee, monitorId: string, mes: string): EstadoLiq {
  return s.liquidaciones.find(l => l.clave === claveLiq(monitorId, mes))?.estado ?? 'Borrador';
}
/** Cerrado = importes congelados (Revisada o Pagada). Nadie toca sesiones de ese monitor y mes. */
export const mesCerrado = (s: EstadoAee, monitorId: string, mes: string) => ['Revisada', 'Pagada'].includes(estadoLiq(s, monitorId, mes));
/** Para el monitor, el mes se bloquea en cuanto la liquidación sale de Borrador. */
export const mesEnviado = (s: EstadoAee, monitorId: string, mes: string) => estadoLiq(s, monitorId, mes) !== 'Borrador';
