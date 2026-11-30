import { monitor, nombreActividad, nombreMonitor } from './base';
import { euros, enmascararIban, fechaTxt, formatearIban, horasTxt, mesDe, mesTxt } from './formato';
import { resumenLiquidacion } from './liquidaciones';
import { resumenesMes } from './paneles';
import { pagoSesion } from './pagos';
import type { EstadoAee, EstadoLiq } from './tipos';

/*
 * Documentos de pago a los monitores: la hoja de liquidación de cada monitor y el resumen del mes
 * para hacer las transferencias. Aquí solo el CONTENIDO (un modelo neutro de títulos, datos y
 * tablas); la interfaz lo pinta igual en la página para imprimir y en el PDF (pdf-lib, en el
 * navegador). La versión «damb IBAN» recibe los IBAN completos, que el servidor solo da a la
 * administración y apunta en el registro.
 */

/** Identidad de la AEE en la cabecera de los documentos (parámetros `aee.entitat_nom` y `aee.entitat_nif`). */
export interface EntidadAee { nombre: string; nif: string }
export const ENTIDAD_AEE_DEFECTO: EntidadAee = { nombre: 'AEE Escòla Garona', nif: '' };

export const ESTADO_LIQ_TXT: Record<EstadoLiq, string> = { Borrador: 'Borrador', Enviada: 'Manada', Revisada: 'Barrada', Pagada: 'Pagada' };

export interface TablaDoc {
  titulo: string;
  columnas: { t: string; derecha?: boolean; ancho: number }[];
  filas: string[][];
  /** Fila de totales (opcional). */
  pie?: string[];
  vacio?: string;
}
export interface DocumentoPago {
  tipo: 'liquidacion' | 'resumen';
  /** «Liquidacion de noveme 2026». */
  titulo: string;
  /** Monitor o «Resum entàs transferéncies». */
  subtitulo: string;
  entidad: EntidadAee;
  temporada: string;
  mes: string;
  /** Pares etiqueta–valor bajo el título. */
  datos: [string, string][];
  /** Cifra principal. */
  total: { t: string; v: string };
  tablas: TablaDoc[];
  notas: string[];
  conIban: boolean;
  /** «Generat eth … per …» (lo pone quien llama: las reglas no leen el reloj). */
  pie: string;
  /** Nombre de fichero sugerido, sin extensión. */
  fichero: string;
}

const slug = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function estadoSesion(s: EstadoAee, ses: EstadoAee['sesiones'][number], monitorId: string): string {
  if (ses.tipo === 'Cancelada') return 'Anullada';
  if (ses.monitorId !== monitorId) return 'Cedida';
  const p = pagoSesion(s, ses);
  if (p.estado === 'pendent-validacion' || p.estado === 'pendent-aprovacion') return 'Pendenta';
  if (p.estado === 'refusada') return 'Refusada';
  if (ses.aprobacion) return ses.tipo === 'Recuperacion' ? 'Recuperacion' : 'Extraordinària';
  return ses.substitucion ? 'Substitucion' : 'Normau';
}

/** Hoja de liquidación de un monitor y un mes. Con `iban` (completo) es la versión «damb IBAN». */
export function documentoLiquidacion(s: EstadoAee, monitorId: string, mes: string, op: { entidad: EntidadAee; pie: string; iban?: string | null }): DocumentoPago {
  const r = resumenLiquidacion(s, monitorId, mes);
  const m = monitor(s, monitorId);
  const nombre = m?.nombre ?? nombreMonitor(s, monitorId);
  const conIban = !!op.iban;
  const ajustes = s.ajustes.filter(a => a.monitorId === monitorId && a.mes === mes);
  const sesiones = s.sesiones
    .filter(x => mesDe(x.fecha) === mes && (x.monitorId === monitorId || x.titularId === monitorId))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.inicio.localeCompare(b.inicio));
  const datos: [string, string][] = [
    ['Monitor', nombre],
    ['Estat', ESTADO_LIQ_TXT[r.estado]],
    ['IBAN', conIban ? formatearIban(op.iban!) : m?.iban ? enmascararIban(m.iban) : 'Sense IBAN'],
  ];
  if (r.liq?.fechaEnvio) datos.push(['Manada eth', fechaTxt(r.liq.fechaEnvio)]);
  if (r.liq?.fechaPago) datos.push(['Pagada eth', fechaTxt(r.liq.fechaPago)]);
  const notas: string[] = [];
  if (!r.congelado) notas.push('Impòrts provisionaus: era liquidacion encara non ei barrada.');
  if (r.pendientes) notas.push(`${r.pendientes} session(s) pendentes de validar o d’aprovar (non comptades).`);
  if (r.sinTarifa) notas.push(`${r.sinTarifa} session(s) sense tarifa (non comptades).`);
  if (r.liq?.observaciones.trim()) notas.push(`Observacions: ${r.liq.observaciones.trim()}`);
  for (const c of r.liq?.correcciones ?? []) notas.push(`Correccion ${c.fecha} (${c.por}): abans ${euros(c.totalAnterior)} · ${c.motivo}`);
  return {
    tipo: 'liquidacion', titulo: `Liquidacion de ${mesTxt(mes)}`, subtitulo: nombre, entidad: op.entidad, temporada: s.temporada.nombre, mes,
    datos, total: { t: 'Totau a pagar', v: euros(r.total) }, conIban, pie: op.pie,
    fichero: `liquidacion-${mes}-${slug(nombre)}${conIban ? '-damb-iban' : ''}`,
    tablas: [
      {
        titulo: 'Per activitat',
        columnas: [{ t: 'Activitat', ancho: 52 }, { t: 'Sessions', derecha: true, ancho: 14 }, { t: 'Ores', derecha: true, ancho: 14 }, { t: 'Impòrt', derecha: true, ancho: 20 }],
        filas: r.lineas.map(l => [nombreActividad(s, l.actividadId), String(l.sesiones), horasTxt(l.minutos), euros(l.importe)]),
        pie: ['Sessions', String(r.sesiones), horasTxt(r.minutos), euros(r.importeSesiones)],
        vacio: 'Cap session pagabla.',
      },
      ...(ajustes.length || r.ajustes ? [{
        titulo: 'Ajustaments',
        columnas: [{ t: 'Motiu', ancho: 80 }, { t: 'Impòrt', derecha: true, ancho: 20 }],
        filas: ajustes.length ? ajustes.map(a => [a.motivo, euros(a.importe)]) : [['Ajustaments (barrats)', euros(r.ajustes)]],
        pie: ['Totau ajustaments', euros(r.ajustes)],
      }] : []),
      {
        titulo: 'Detalh des sessions',
        columnas: [{ t: 'Data', ancho: 24 }, { t: 'Activitat', ancho: 36 }, { t: 'Ores', derecha: true, ancho: 10 }, { t: 'Estat', ancho: 16 }, { t: 'Impòrt', derecha: true, ancho: 14 }],
        filas: sesiones.map(x => {
          const p = pagoSesion(s, x);
          const cuenta = p.estado === 'pagable' && p.monitorId === monitorId;
          return [fechaTxt(x.fecha), nombreActividad(s, x.actividadId), x.tipo === 'Cancelada' ? '—' : horasTxt(x.minutos), estadoSesion(s, x, monitorId), cuenta ? euros(p.importe) : '—'];
        }),
        vacio: 'Cap session.',
      },
    ],
    notas,
  };
}

/**
 * Resumen del mes para las transferencias: una fila por monitor con su total, estado e IBAN
 * (enmascarado, o completo con `ibanes`), y el total del mes.
 */
export function documentoResumenMes(s: EstadoAee, mes: string, op: { entidad: EntidadAee; pie: string; ibanes?: Record<string, string> | null }): DocumentoPago {
  const rs = resumenesMes(s, mes).sort((a, b) => nombreMonitor(s, a.monitorId).localeCompare(nombreMonitor(s, b.monitorId)));
  const conIban = !!op.ibanes;
  const total = rs.reduce((t, r) => t + r.total, 0);
  const pagado = rs.filter(r => r.estado === 'Pagada').reduce((t, r) => t + r.total, 0);
  const iban = (id: string) => {
    const completo = op.ibanes?.[id];
    if (completo) return formatearIban(completo);
    const m = monitor(s, id);
    return m?.iban ? enmascararIban(m.iban) : 'Sense IBAN';
  };
  const sinIban = rs.filter(r => r.total > 0 && !monitor(s, r.monitorId)?.iban).length;
  const notas = [
    `${rs.filter(r => r.estado === 'Pagada').length} de ${rs.length} pagades · ${euros(pagado)} pagat · ${euros(total - pagado)} per pagar.`,
    ...(rs.some(r => !r.congelado) ? ['Es liquidacions non barrades an impòrts provisionaus.'] : []),
    ...(sinIban ? [`${sinIban} monitor(s) damb impòrt e sense IBAN.`] : []),
  ];
  return {
    tipo: 'resumen', titulo: `Pagaments de ${mesTxt(mes)}`, subtitulo: 'Resum entàs transferéncies', entidad: op.entidad, temporada: s.temporada.nombre, mes,
    datos: [['Mes', mesTxt(mes)], ['Monitors', String(rs.length)], ['Ores', horasTxt(rs.reduce((t, r) => t + r.minutos, 0))]],
    total: { t: 'Totau deth mes', v: euros(total) }, conIban, pie: op.pie,
    fichero: `pagaments-${mes}${conIban ? '-damb-iban' : ''}`,
    tablas: [{
      titulo: 'Per monitor',
      columnas: [{ t: 'Monitor', ancho: 28 }, { t: 'Ses.', derecha: true, ancho: 8 }, { t: 'Totau', derecha: true, ancho: 15 }, { t: 'Estat', ancho: 12 }, { t: 'IBAN', ancho: 37 }],
      filas: rs.map(r => [nombreMonitor(s, r.monitorId), String(r.sesiones), euros(r.total), ESTADO_LIQ_TXT[r.estado], iban(r.monitorId)]),
      pie: ['Totau', String(rs.reduce((t, r) => t + r.sesiones, 0)), euros(total), '', ''],
      vacio: 'Cap liquidacion aguest mes.',
    }],
    notas,
  };
}

/** Monitores con importe en el resumen del mes (a quienes hay que transferir). */
export const monitoresConImporte = (s: EstadoAee, mes: string) => resumenesMes(s, mes).filter(r => r.total > 0).map(r => r.monitorId);
