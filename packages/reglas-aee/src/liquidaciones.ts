import { anotar, bien, fallo, nombreMonitor, sig, SOLO_ADMIN } from './base';
import { claveLiq, mesCerrado } from './calendario';
import { esFecha, euros, mesDe, mesTxt } from './formato';
import { pagoSesion } from './pagos';
import type { Actor, Ajuste, EstadoAee, EstadoLiq, Instantanea, LineaLiq, Liquidacion, Resultado } from './tipos';

/* ---------- Liquidación mensual ---------- */

export interface ResumenLiq {
  monitorId: string; mes: string; estado: EstadoLiq; liq: Liquidacion | null;
  lineas: LineaLiq[]; sesiones: number; minutos: number; importeSesiones: number; ajustes: number; total: number;
  sinTarifa: number; pendientes: number; cedidas: number; congelado: boolean;
}

function calcularVivo(s: EstadoAee, monitorId: string, mes: string) {
  const lineas = new Map<string, LineaLiq>();
  let sinTarifa = 0;
  for (const ses of s.sesiones) {
    if (mesDe(ses.fecha) !== mes) continue;
    const p = pagoSesion(s, ses);
    if (p.estado !== 'pagable' || p.monitorId !== monitorId) continue;
    if (p.importe === null) sinTarifa += 1;
    const l = lineas.get(ses.actividadId) ?? { actividadId: ses.actividadId, sesiones: 0, minutos: 0, importe: 0 };
    l.sesiones += 1; l.minutos += ses.minutos; l.importe += p.importe ?? 0;
    lineas.set(ses.actividadId, l);
  }
  const ls = [...lineas.values()];
  const ajustes = s.ajustes.filter(a => a.monitorId === monitorId && a.mes === mes).reduce((t, a) => t + a.importe, 0);
  const importeSesiones = ls.reduce((t, l) => t + l.importe, 0);
  const inst: Instantanea = {
    lineas: ls, sesiones: ls.reduce((t, l) => t + l.sesiones, 0), minutos: ls.reduce((t, l) => t + l.minutos, 0),
    importeSesiones, ajustes, total: importeSesiones + ajustes,
  };
  return { inst, sinTarifa };
}

export function resumenLiquidacion(s: EstadoAee, monitorId: string, mes: string): ResumenLiq {
  const liq = s.liquidaciones.find(l => l.clave === claveLiq(monitorId, mes)) ?? null;
  const delMes = s.sesiones.filter(x => mesDe(x.fecha) === mes);
  const pendientes = delMes.filter(x => x.monitorId === monitorId && ['pendent-validacion', 'pendent-aprovacion'].includes(pagoSesion(s, x).estado)).length;
  const cedidas = delMes.filter(x => x.titularId === monitorId && x.monitorId !== monitorId && x.tipo !== 'Cancelada').length;
  const base = { monitorId, mes, estado: liq?.estado ?? 'Borrador' as EstadoLiq, liq, pendientes, cedidas };
  if (liq?.instantanea) return { ...base, ...liq.instantanea, sinTarifa: 0, congelado: true };
  const { inst, sinTarifa } = calcularVivo(s, monitorId, mes);
  return { ...base, ...inst, sinTarifa, congelado: false };
}

export function monitoresDelMes(s: EstadoAee, mes: string): string[] {
  const ids = new Set<string>();
  for (const x of s.sesiones) if (mesDe(x.fecha) === mes) { ids.add(x.monitorId); ids.add(x.titularId); }
  for (const a of s.ajustes) if (a.mes === mes) ids.add(a.monitorId);
  for (const l of s.liquidaciones) if (l.mes === mes) ids.add(l.monitorId);
  return s.monitores.filter(m => ids.has(m.id)).map(m => m.id);
}

export const SIGUIENTE_ESTADO: Record<EstadoLiq, EstadoLiq | null> = { Borrador: 'Enviada', Enviada: 'Revisada', Revisada: 'Pagada', Pagada: null };

/**
 * Máquina de estados estricta: Borrador → Enviada → Revisada → Pagada.
 * Revisada congela los importes. Única vuelta atrás: Revisada → Enviada, con motivo.
 * Pagada solo se toca con `corregirLiquidacionPagada`.
 */
export function cambiarEstadoLiquidacion(
  s: EstadoAee, monitorId: string, mes: string, destino: EstadoLiq, actor: Actor,
  op: { fechaPago?: string; motivo?: string; hoy?: string } = {},
): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const r = resumenLiquidacion(s, monitorId, mes);
  const desde = r.estado;
  const reabrir = desde === 'Revisada' && destino === 'Enviada';
  if (SIGUIENTE_ESTADO[desde] !== destino && !reabrir) {
    return fallo(desde === 'Pagada'
      ? 'Ua liquidacion pagada non se pòt dubrir. Utilize «Correccion de pagament» damb motiu.'
      : `Transicion non permetuda: ${desde} → ${destino}.`);
  }
  const prev: Liquidacion = r.liq ?? { clave: claveLiq(monitorId, mes), monitorId, mes, estado: 'Borrador', fechaEnvio: null, fechaPago: null, instantanea: null, observaciones: '', correcciones: [] };
  let liq: Liquidacion = { ...prev, estado: destino };
  if (destino === 'Enviada' && !reabrir) liq.fechaEnvio = prev.fechaEnvio ?? op.hoy ?? null;
  if (destino === 'Revisada') {
    if (r.pendientes) return fallo(`I a ${r.pendientes} session(s) pendentes de validar o d’aprovar. Resolv-les abans de barrar.`);
    if (r.sinTarifa) return fallo(`I a ${r.sinTarifa} session(s) sense tarifa. Fixa era tarifa abans de barrar.`);
    const { inst } = calcularVivo(s, monitorId, mes);
    liq = { ...liq, instantanea: inst };
  }
  if (destino === 'Pagada') {
    if (!op.fechaPago || !esFecha(op.fechaPago)) return fallo('Cau indicar era data de pagament.');
    liq.fechaPago = op.fechaPago;
  }
  if (reabrir) {
    if (!op.motivo?.trim()) return fallo('Cau indicar eth motiu dera reobertura.');
    liq = { ...liq, instantanea: null };
  }
  const total = liq.instantanea?.total ?? r.total;
  const otras = s.liquidaciones.filter(l => l.clave !== liq.clave);
  return bien(anotar({ ...s, liquidaciones: [...otras, liq] }, actor.nombre, reabrir ? 'Liquidacion reobèrta' : `Pagament ${destino}`,
    `${nombreMonitor(s, monitorId)} · ${mesTxt(mes)} · ${euros(total)}${reabrir ? ` · motiu: ${op.motivo}` : ''}`));
}

/** Corrección explícita de una liquidación pagada: vuelve a Revisada, guarda el pago anterior y queda en el registro. */
export function corregirLiquidacionPagada(s: EstadoAee, monitorId: string, mes: string, motivo: string, actor: Actor, hoy: string): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const liq = s.liquidaciones.find(l => l.clave === claveLiq(monitorId, mes));
  if (!liq || liq.estado !== 'Pagada') return fallo('Sonque se pòt corregir ua liquidacion pagada.');
  if (motivo.trim().length < 5) return fallo('Cau un motiu clar entara correccion (minim 5 caractèrs).');
  const nueva: Liquidacion = {
    ...liq, estado: 'Revisada', fechaPago: null,
    correcciones: [...liq.correcciones, { fecha: hoy, motivo: motivo.trim(), totalAnterior: liq.instantanea?.total ?? 0, fechaPagoAnterior: liq.fechaPago, por: actor.nombre }],
  };
  return bien(anotar({ ...s, liquidaciones: s.liquidaciones.map(l => (l.clave === liq.clave ? nueva : l)) }, actor.nombre,
    'Correccion de pagament', `${nombreMonitor(s, monitorId)} · ${mesTxt(mes)} · ${euros(liq.instantanea?.total ?? 0)} · motiu: ${motivo.trim()}`));
}

export function guardarObservaciones(s: EstadoAee, monitorId: string, mes: string, texto: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const clave = claveLiq(monitorId, mes);
  const prev = s.liquidaciones.find(l => l.clave === clave) ?? { clave, monitorId, mes, estado: 'Borrador' as const, fechaEnvio: null, fechaPago: null, instantanea: null, observaciones: '', correcciones: [] };
  return bien({ ...s, liquidaciones: [...s.liquidaciones.filter(l => l.clave !== clave), { ...prev, observaciones: texto }] });
}

export function anadirAjuste(s: EstadoAee, a: Omit<Ajuste, 'id'>, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!a.motivo.trim()) return fallo('Cau indicar eth motiu der ajustament.');
  if (!Number.isInteger(a.importe) || a.importe === 0) return fallo('Er impòrt a d’èster diferent de 0.');
  if (mesCerrado(s, a.monitorId, a.mes)) return fallo('Eth mes ja ei barrat entad aguest monitor.');
  const [s2, id] = sig(s, 'aj');
  return bien(anotar({ ...s2, ajustes: [...s2.ajustes, { ...a, id, motivo: a.motivo.trim() }] }, actor.nombre, 'Ajustament apondut',
    `${nombreMonitor(s, a.monitorId)} · ${mesTxt(a.mes)} · ${euros(a.importe)} · ${a.motivo.trim()}`));
}
export function eliminarAjuste(s: EstadoAee, id: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const a = s.ajustes.find(x => x.id === id);
  if (!a) return fallo('Ajustament non trobat.');
  if (mesCerrado(s, a.monitorId, a.mes)) return fallo('Eth mes ja ei barrat entad aguest monitor.');
  return bien(anotar({ ...s, ajustes: s.ajustes.filter(x => x.id !== id) }, actor.nombre, 'Ajustament eliminat', `${nombreMonitor(s, a.monitorId)} · ${euros(a.importe)}`));
}
