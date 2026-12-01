import { monitor, nombreActividad, nombreMonitor } from './base';
import { euros, enmascararIban, fechaTxt, formatearIban, horasTxt, mesDe, mesesEntre, mesTxt, minF } from './formato';
import { resumenLiquidacion, type ResumenLiq } from './liquidaciones';
import { resumenesMes } from './paneles';
import { pagoSesion } from './pagos';
import { anotar, bien, fallo, SOLO_ADMIN } from './base';
import type { Actor, EstadoAee, EstadoLiq, Resultado } from './tipos';

/*
 * Documentos de pago a los monitores: la hoja de liquidación de cada monitor y el resumen del mes
 * para hacer las transferencias. Aquí solo el CONTENIDO (un modelo neutro de títulos, datos y
 * tablas); la interfaz lo pinta igual en la página para imprimir y en el PDF (pdf-lib, en el
 * navegador). La versión «damb IBAN» recibe los IBAN completos, que el servidor solo da a la
 * administración y apunta en el registro.
 */

/**
 * Identidad de la AEE en la cabecera de los documentos (parámetros `aee.entitat_nom`,
 * `aee.entitat_nif` y `aee.entitat_adreca`). `direccion` es opcional (estados antiguos no la traen).
 */
export interface EntidadAee { nombre: string; nif: string; direccion?: string }
export const ENTIDAD_AEE_DEFECTO: EntidadAee = { nombre: 'AEE Escòla Garona', nif: '', direccion: '' };

/** NIF español (DNI, NIE o CIF, p. ej. el de una asociación: G + 7 cifras + control). Sin espacios ni guiones, en mayúsculas. */
export function nifValido(nif: string): boolean {
  const n = nif.replace(/[\s.-]/g, '').toUpperCase();
  const LETRAS = 'TRWAGMYFPDXBNJZSQVHLCKE';
  if (/^\d{8}[A-Z]$/.test(n)) return LETRAS[Number(n.slice(0, 8)) % 23] === n[8];
  if (/^[XYZ]\d{7}[A-Z]$/.test(n)) return LETRAS[Number('XYZ'.indexOf(n[0]) + n.slice(1, 8)) % 23] === n[8];
  const m = /^([ABCDEFGHJNPQRSUVW])(\d{7})([0-9A-J])$/.exec(n);
  if (!m) return false;
  let suma = 0;
  [...m[2]].forEach((ch, i) => {
    const d = Number(ch);
    if (i % 2 === 0) { const x = d * 2; suma += Math.floor(x / 10) + (x % 10); } else suma += d;
  });
  const c = (10 - (suma % 10)) % 10;
  const letra = 'JABCDEFGHI'[c];
  if ('PQRSNW'.includes(m[1])) return m[3] === letra;
  if ('ABEH'.includes(m[1])) return m[3] === String(c);
  return m[3] === String(c) || m[3] === letra;
}

/** Normaliza y valida la identidad (nombre obligatorio; NIF y dirección opcionales). */
export function validarEntidad(d: EntidadAee): { ok: true; entidad: EntidadAee } | { ok: false; mensaje: string } {
  const nombre = d.nombre.trim().replace(/\s+/g, ' ');
  const nif = d.nif.replace(/[\s.-]/g, '').toUpperCase();
  const direccion = (d.direccion ?? '').trim().replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, ', ');
  if (nombre.length < 3 || nombre.length > 120) return { ok: false, mensaje: 'Nòm legau non valid (3–120 caractèrs).' };
  if (nif && !nifValido(nif)) return { ok: false, mensaje: 'NIF non valid (CIF, DNI o NIE damb eth caractèr de contròl corrècte).' };
  if (direccion.length > 200) return { ok: false, mensaje: 'Adreça massa longa (màxim 200 caractèrs).' };
  return { ok: true, entidad: { nombre, nif, direccion } };
}

/**
 * Cambiar la identidad de la AEE que sale en los documentos: solo la administración y con el antes
 * y el después en el registro. El estado de las reglas no la guarda (vive en `parametres`): la
 * regla devuelve la entidad normalizada y la entrada de registro.
 */
export function guardarEntidad(s: EstadoAee, antes: EntidadAee, d: EntidadAee, actor: Actor): (Resultado & { entidad?: EntidadAee }) {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const v = validarEntidad(d);
  if (!v.ok) return fallo(v.mensaje);
  const e = v.entidad;
  const cambios = ([['nòm', 'nombre'], ['NIF', 'nif'], ['adreça', 'direccion']] as const)
    .filter(([, k]) => (antes[k] ?? '') !== (e[k] ?? '')).map(([t, k]) => `${t}: ${antes[k] || '—'} → ${e[k] || '—'}`);
  if (!cambios.length) return { ...bien(s, 'Sense cambis.'), entidad: e };
  return { ...bien(anotar(s, actor.nombre, 'Identitat dera AEE', cambios.join(' · ')), 'Identitat sauvada: s’aplique as documents naus.'), entidad: e };
}

export const ESTADO_LIQ_TXT: Record<EstadoLiq, string> = { Borrador: 'Borrolhon', Enviada: 'Manada', Revisada: 'Barrada', Pagada: 'Pagada' };

export interface TablaDoc {
  titulo: string;
  columnas: { t: string; derecha?: boolean; ancho: number }[];
  filas: string[][];
  /** Fila de totales (opcional). */
  pie?: string[];
  vacio?: string;
}
export interface DocumentoPago {
  tipo: 'liquidacion' | 'resumen' | 'anual-monitor' | 'anual';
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
        pie: ['Totau des ajustaments', euros(r.ajustes)],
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

/* ---------- Resúmenes anuales (temporada) ---------- */

/** Meses de la temporada hasta `hasta` (incluido), para los resúmenes anuales. */
export const mesesTemporadaHasta = (s: EstadoAee, hasta: string) => mesesEntre(s.temporada.inicio, minF(s.temporada.fin, hasta));
const periodoTxt = (meses: string[]) => (meses.length ? `${mesTxt(meses[0])} – ${mesTxt(meses.at(-1)!)}` : '—');

/**
 * Resumen anual de UN monitor en la temporada: una fila por mes (sesiones, horas, total, estado y
 * fecha de pago), lo cobrado por actividad y el total. Los meses cerrados usan su importe congelado;
 * los abiertos, provisionales (nota). Con `iban`, la versión con IBAN completo.
 */
export function documentoAnualMonitor(s: EstadoAee, monitorId: string, op: { entidad: EntidadAee; pie: string; hasta: string; iban?: string | null }): DocumentoPago {
  const meses = mesesTemporadaHasta(s, op.hasta);
  const m = monitor(s, monitorId);
  const nombre = m?.nombre ?? nombreMonitor(s, monitorId);
  const rs = meses.map(mes => resumenLiquidacion(s, monitorId, mes)).filter(r => r.sesiones || r.ajustes || r.pendientes || r.liq);
  const total = rs.reduce((t, r) => t + r.total, 0);
  const pagado = rs.filter(r => r.estado === 'Pagada').reduce((t, r) => t + r.total, 0);
  const porAct = new Map<string, { sesiones: number; minutos: number; importe: number }>();
  for (const r of rs) for (const l of r.lineas) {
    const x = porAct.get(l.actividadId) ?? { sesiones: 0, minutos: 0, importe: 0 };
    x.sesiones += l.sesiones; x.minutos += l.minutos; x.importe += l.importe;
    porAct.set(l.actividadId, x);
  }
  const ajustes = rs.reduce((t, r) => t + r.ajustes, 0);
  const conIban = !!op.iban;
  const notas: string[] = [];
  const abiertos = rs.filter(r => !r.congelado);
  if (abiertos.length) notas.push(`Impòrts provisionaus en ${abiertos.map(r => mesTxt(r.mes)).join(', ')} (liquidacion non barrada).`);
  const pend = rs.reduce((t, r) => t + r.pendientes, 0);
  if (pend) notas.push(`${pend} session(s) pendentes de validar o d’aprovar (non comptades).`);
  const sinTar = rs.reduce((t, r) => t + r.sinTarifa, 0);
  if (sinTar) notas.push(`${sinTar} session(s) sense tarifa (non comptades).`);
  for (const r of rs) for (const c of r.liq?.correcciones ?? []) notas.push(`Correccion de ${mesTxt(r.mes)} (${c.fecha}): abans ${euros(c.totalAnterior)} · ${c.motivo}`);
  return {
    tipo: 'anual-monitor', titulo: `Resum anuau · ${s.temporada.nombre}`, subtitulo: nombre, entidad: op.entidad, temporada: s.temporada.nombre, mes: meses.at(-1) ?? '',
    datos: [
      ['Monitor', nombre], ['Periòde', periodoTxt(meses)],
      ['IBAN', conIban ? formatearIban(op.iban!) : m?.iban ? enmascararIban(m.iban) : 'Sense IBAN'],
      ['Mesi pagadi', `${rs.filter(r => r.estado === 'Pagada').length} de ${rs.length}`],
      ['Pagat', euros(pagado)], ['Per pagar', euros(total - pagado)],
    ],
    total: { t: 'Totau dera temporada', v: euros(total) }, conIban, pie: op.pie,
    fichero: `resum-anuau-${slug(s.temporada.nombre)}-${slug(nombre)}${conIban ? '-damb-iban' : ''}`,
    tablas: [
      {
        titulo: 'Per mes',
        columnas: [{ t: 'Mes', ancho: 24 }, { t: 'Ses.', derecha: true, ancho: 9 }, { t: 'Ores', derecha: true, ancho: 12 }, { t: 'Totau', derecha: true, ancho: 17 }, { t: 'Estat', ancho: 14 }, { t: 'Pagada eth', ancho: 24 }],
        filas: rs.map(r => [mesTxt(r.mes), String(r.sesiones), horasTxt(r.minutos), euros(r.total), ESTADO_LIQ_TXT[r.estado], r.liq?.fechaPago ? fechaTxt(r.liq.fechaPago) : '—']),
        pie: ['Totau', String(rs.reduce((t, r) => t + r.sesiones, 0)), horasTxt(rs.reduce((t, r) => t + r.minutos, 0)), euros(total), '', ''],
        vacio: 'Cap session ne liquidacion en aguesta temporada.',
      },
      {
        titulo: 'Per activitat',
        columnas: [{ t: 'Activitat', ancho: 52 }, { t: 'Sessions', derecha: true, ancho: 14 }, { t: 'Ores', derecha: true, ancho: 14 }, { t: 'Impòrt', derecha: true, ancho: 20 }],
        filas: [...porAct].sort((a, b) => nombreActividad(s, a[0]).localeCompare(nombreActividad(s, b[0])))
          .map(([id, x]) => [nombreActividad(s, id), String(x.sesiones), horasTxt(x.minutos), euros(x.importe)]),
        pie: ajustes ? ['Ajustaments', '', '', euros(ajustes)] : undefined,
        vacio: 'Cap session pagabla.',
      },
    ],
    notas,
  };
}

/**
 * Resumen anual general de la temporada: una fila por monitor (sesiones, horas, total, pagado y por
 * pagar) y una por mes (monitores, sesiones, horas, total y pagado), con el total de la temporada.
 */
export function documentoAnualGeneral(s: EstadoAee, op: { entidad: EntidadAee; pie: string; hasta: string }): DocumentoPago {
  const meses = mesesTemporadaHasta(s, op.hasta);
  const porMes = meses.map(mes => ({ mes, rs: resumenesMes(s, mes) })).filter(x => x.rs.length);
  const todos: ResumenLiq[] = porMes.flatMap(x => x.rs);
  const porMon = new Map<string, { sesiones: number; minutos: number; total: number; pagado: number; abiertos: number }>();
  for (const r of todos) {
    const x = porMon.get(r.monitorId) ?? { sesiones: 0, minutos: 0, total: 0, pagado: 0, abiertos: 0 };
    x.sesiones += r.sesiones; x.minutos += r.minutos; x.total += r.total;
    if (r.estado === 'Pagada') x.pagado += r.total;
    if (!r.congelado) x.abiertos += 1;
    porMon.set(r.monitorId, x);
  }
  const total = todos.reduce((t, r) => t + r.total, 0);
  const pagado = todos.filter(r => r.estado === 'Pagada').reduce((t, r) => t + r.total, 0);
  const minutos = todos.reduce((t, r) => t + r.minutos, 0);
  const sesiones = todos.reduce((t, r) => t + r.sesiones, 0);
  const abiertos = porMes.filter(x => x.rs.some(r => !r.congelado)).map(x => mesTxt(x.mes));
  const sinIban = [...porMon].filter(([id, x]) => x.total - x.pagado > 0 && !monitor(s, id)?.iban).length;
  return {
    tipo: 'anual', titulo: `Resum anuau · ${s.temporada.nombre}`, subtitulo: 'Toti es monitors', entidad: op.entidad, temporada: s.temporada.nombre, mes: meses.at(-1) ?? '',
    datos: [['Periòde', periodoTxt(meses)], ['Monitors', String(porMon.size)], ['Sessions', String(sesiones)], ['Ores', horasTxt(minutos)], ['Pagat', euros(pagado)], ['Per pagar', euros(total - pagado)]],
    total: { t: 'Totau dera temporada', v: euros(total) }, conIban: false, pie: op.pie,
    fichero: `resum-anuau-${slug(s.temporada.nombre)}`,
    tablas: [
      {
        titulo: 'Per monitor',
        columnas: [{ t: 'Monitor', ancho: 30 }, { t: 'Ses.', derecha: true, ancho: 9 }, { t: 'Ores', derecha: true, ancho: 12 }, { t: 'Totau', derecha: true, ancho: 17 }, { t: 'Pagat', derecha: true, ancho: 16 }, { t: 'Per pagar', derecha: true, ancho: 16 }],
        filas: [...porMon].sort((a, b) => nombreMonitor(s, a[0]).localeCompare(nombreMonitor(s, b[0])))
          .map(([id, x]) => [nombreMonitor(s, id), String(x.sesiones), horasTxt(x.minutos), euros(x.total), euros(x.pagado), euros(x.total - x.pagado)]),
        pie: ['Totau', String(sesiones), horasTxt(minutos), euros(total), euros(pagado), euros(total - pagado)],
        vacio: 'Cap liquidacion en aguesta temporada.',
      },
      {
        titulo: 'Per mes',
        columnas: [{ t: 'Mes', ancho: 26 }, { t: 'Monitors', derecha: true, ancho: 13 }, { t: 'Ses.', derecha: true, ancho: 9 }, { t: 'Ores', derecha: true, ancho: 12 }, { t: 'Totau', derecha: true, ancho: 20 }, { t: 'Pagat', derecha: true, ancho: 20 }],
        filas: porMes.map(({ mes, rs }) => [mesTxt(mes), String(rs.length), String(rs.reduce((t, r) => t + r.sesiones, 0)), horasTxt(rs.reduce((t, r) => t + r.minutos, 0)),
          euros(rs.reduce((t, r) => t + r.total, 0)), euros(rs.filter(r => r.estado === 'Pagada').reduce((t, r) => t + r.total, 0))]),
        pie: ['Totau', String(porMon.size), String(sesiones), horasTxt(minutos), euros(total), euros(pagado)],
        vacio: 'Cap mes damb liquidacions.',
      },
    ],
    notas: [
      ...(abiertos.length ? [`Impòrts provisionaus en ${abiertos.join(', ')} (liquidacions non barrades).`] : []),
      ...(sinIban ? [`${sinIban} monitor(s) damb impòrt per pagar e sense IBAN.`] : []),
    ],
  };
}
