import { actividad, monitor } from './base';
import type { EstadoAee, Sesion } from './tipos';

/* ---------- Precio y quién cobra ---------- */

export function importeSesion(s: EstadoAee, ses: Sesion): number | null {
  if (ses.tipo === 'Cancelada') return 0;
  const st = ses.susTemporalId ? s.substituciones.find(t => t.id === ses.susTemporalId) : undefined;
  if (st && st.tarifaHora !== null && ses.monitorId === st.substitutoId) return Math.round(st.tarifaHora * ses.minutos / 60);
  const a = actividad(s, ses.actividadId);
  if (!a) return null;
  if (a.tipoTarifa === 'fix') return a.tarifa;
  if (a.tipoTarifa === 'activitat') return a.tarifa === null ? null : Math.round(a.tarifa * ses.minutos / 60);
  const m = monitor(s, ses.monitorId);
  return m?.tarifaHora == null ? null : Math.round(m.tarifaHora * ses.minutos / 60);
}

export type EstadoPago = 'pagable' | 'anullada' | 'pendent-validacion' | 'pendent-aprovacion' | 'refusada';
export const ESTADO_PAGO_TXT: Record<EstadoPago, string> = {
  pagable: 'Se paga', anullada: 'Anullada · non se paga', 'pendent-validacion': 'Substitucion pendenta de validar',
  'pendent-aprovacion': 'Classa extra pendenta d’aprovar', refusada: 'Classa extra refusada',
};

/** Una sesión se paga una sola vez, a quien la impartió de verdad, y solo cuando está validada/aprobada. */
export function pagoSesion(s: EstadoAee, ses: Sesion): { estado: EstadoPago; monitorId: string | null; importe: number | null } {
  if (ses.tipo === 'Cancelada') return { estado: 'anullada', monitorId: null, importe: 0 };
  if (ses.aprobacion === 'Refusada') return { estado: 'refusada', monitorId: null, importe: 0 };
  if (ses.aprobacion === 'Pendenta') return { estado: 'pendent-aprovacion', monitorId: null, importe: null };
  if (ses.substitucion && ses.validacion !== 'Validada') return { estado: 'pendent-validacion', monitorId: null, importe: null };
  return { estado: 'pagable', monitorId: ses.monitorId, importe: importeSesion(s, ses) };
}
