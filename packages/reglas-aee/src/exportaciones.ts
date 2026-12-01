import { alumno, nombreActividad, nombreMonitor } from './base';
import { asignacionesVigentes, horarioVigente } from './calendario';
import { estadoLista } from './asistencia';
import { tarifaDe } from './familias';
import { centimosATexto, diaSemana, mesDe, mesesEntre } from './formato';
import { celdaCsv } from './informes';
import { resumenLiquidacion, monitoresDelMes } from './liquidaciones';
import { ESTADO_PAGO_TXT, pagoSesion } from './pagos';
import { DIAS, DIAS_CORTOS, FRANJA_TXT, TIPO_SESION_TXT, TIPO_TARIFA_TXT } from './textos';
import { ESTADO_LIQ_TXT } from './documentos';
import type { Ahora, EstadoAee, Sesion } from './tipos';

/*
 * Exportaciones CSV (separador «;», CRLF, BOM para que Excel lo abra en UTF-8, celdas protegidas
 * contra fórmulas) e informe de asistencia con filtros. Cada exportación de la API queda en el
 * registro; nunca llevan IBAN ni datos de acceso.
 */

export type Celda = string | number;
export const aCsv = (filas: Celda[][]) => '\uFEFF' + filas.map(f => f.map(celdaCsv).join(';')).join('\r\n');
const horas = (min: number) => String(Math.round((min / 60) * 100) / 100).replace('.', ',');

/* ---------- Asistencia ---------- */

export interface FiltroAsistencia {
  /** Meses `YYYY-MM` (incluidos). */
  desde: string;
  hasta: string;
  actividadId?: string | null;
  alumnoId?: string | null;
}
export const MAX_MESES_INFORME = 12;

const viva = (x: Sesion) => x.tipo !== 'Cancelada' && x.aprobacion !== 'Refusada';
/** Sesiones del filtro (sin anuladas ni extras rechazadas), por fecha. */
export function sesionesDeFiltro(s: EstadoAee, f: FiltroAsistencia): Sesion[] {
  return s.sesiones
    .filter(x => viva(x) && mesDe(x.fecha) >= f.desde && mesDe(x.fecha) <= f.hasta && (!f.actividadId || x.actividadId === f.actividadId))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.inicio.localeCompare(b.inicio));
}

export interface InformeAsistencia {
  sesiones: number; realizadas: number; pendientes: number; presentes: number; ausentes: number; alumnos: number;
  porActividad: { actividadId: string; sesiones: number; pasadas: number; presentes: number; ausentes: number; alumnos: number }[];
  porAlumno: { alumnoId: string; presentes: number; ausentes: number }[];
  porMes: { mes: string; sesiones: number; presentes: number; ausentes: number }[];
}

/** Informe con filtros (actividad, meses, alumno). Con alumno, solo cuenta sus listas. */
export function informeAsistencia(s: EstadoAee, f: FiltroAsistencia, ahora: Ahora): InformeAsistencia {
  let ses = sesionesDeFiltro(s, f);
  const ids = new Set(ses.map(x => x.id));
  const asis = s.asistencias.filter(a => ids.has(a.sesionId) && a.estado !== 'Pendent' && (!f.alumnoId || a.alumnoId === f.alumnoId));
  if (f.alumnoId) { const con = new Set(asis.map(a => a.sesionId)); ses = ses.filter(x => con.has(x.id)); }
  const estados = new Map(ses.map(x => [x.id, estadoLista(s, x, ahora)]));
  const porSes = new Map<string, typeof asis>();
  for (const a of asis) porSes.set(a.sesionId, [...(porSes.get(a.sesionId) ?? []), a]);
  const cuenta = (xs: typeof asis) => ({ presentes: xs.filter(a => a.estado === 'PRESENT').length, ausentes: xs.filter(a => a.estado === 'ABSENT').length });
  const actividades = [...new Set(ses.map(x => x.actividadId))];
  const porAlumno = new Map<string, { presentes: number; ausentes: number }>();
  for (const a of asis) {
    const v = porAlumno.get(a.alumnoId) ?? { presentes: 0, ausentes: 0 };
    if (a.estado === 'PRESENT') v.presentes += 1; else v.ausentes += 1;
    porAlumno.set(a.alumnoId, v);
  }
  const meses = mesesEntre(`${f.desde}-01`, `${f.hasta}-01`);
  return {
    sesiones: ses.length,
    realizadas: ses.filter(x => estados.get(x.id) !== 'Futura').length,
    pendientes: ses.filter(x => estados.get(x.id) === 'Lista pendenta').length,
    ...cuenta(asis), alumnos: porAlumno.size,
    porActividad: actividades.map(id => {
      const ss = ses.filter(x => x.actividadId === id);
      const as = ss.flatMap(x => porSes.get(x.id) ?? []);
      return { actividadId: id, sesiones: ss.length, pasadas: ss.filter(x => estados.get(x.id) === 'Lista passada').length, ...cuenta(as), alumnos: new Set(as.map(a => a.alumnoId)).size };
    }).sort((a, b) => nombreActividad(s, a.actividadId).localeCompare(nombreActividad(s, b.actividadId))),
    porAlumno: [...porAlumno].map(([alumnoId, v]) => ({ alumnoId, ...v }))
      .sort((a, b) => (alumno(s, a.alumnoId)?.nombre ?? '').localeCompare(alumno(s, b.alumnoId)?.nombre ?? '')),
    porMes: meses.map(mes => {
      const ss = ses.filter(x => mesDe(x.fecha) === mes);
      return { mes, sesiones: ss.length, ...cuenta(ss.flatMap(x => porSes.get(x.id) ?? [])) };
    }),
  };
}

/** CSV de asistencia: una fila por alumno y sesión con lista (detalle para hojas de cálculo). */
export function csvAsistencia(s: EstadoAee, f: FiltroAsistencia): string {
  const ses = sesionesDeFiltro(s, f);
  const porId = new Map(ses.map(x => [x.id, x]));
  const pruebas = new Set(s.pruebas.filter(p => p.estado !== 'Anullada').map(p => `${p.sesionId}|${p.alumnoId}`));
  const filas: Celda[][] = [['Data', 'Dia', 'Activitat', 'Inici', 'Fin', 'Alumne', 'Grop', 'Estat', 'A pròva']];
  const asis = s.asistencias
    .filter(a => porId.has(a.sesionId) && a.estado !== 'Pendent' && (!f.alumnoId || a.alumnoId === f.alumnoId))
    .map(a => ({ a, x: porId.get(a.sesionId)!, al: alumno(s, a.alumnoId) }))
    .sort((p, q) => p.x.fecha.localeCompare(q.x.fecha) || p.x.inicio.localeCompare(q.x.inicio) || (p.al?.nombre ?? '').localeCompare(q.al?.nombre ?? ''));
  for (const { a, x, al } of asis) {
    filas.push([x.fecha, DIAS_CORTOS[diaSemana(x.fecha)], nombreActividad(s, x.actividadId), x.inicio, x.fin,
      al?.nombre ?? '—', al?.clase ?? '', a.estado === 'PRESENT' ? 'Present' : 'Absent', pruebas.has(`${x.id}|${a.alumnoId}`) ? 'Òc' : '']);
  }
  return aCsv(filas);
}

/* ---------- Sesiones, actividades, monitores, liquidaciones, registro ---------- */

export function csvSesiones(s: EstadoAee, desde: string, hasta: string): string {
  const filas: Celda[][] = [['Data', 'Activitat', 'Inici', 'Fin', 'Ores', 'Titular', 'Monitor', 'Tipe', 'Substitucion', 'Estat de pagament', 'Impòrt', 'Detalh']];
  for (const x of s.sesiones.filter(y => y.fecha >= desde && y.fecha <= hasta).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.inicio.localeCompare(b.inicio))) {
    const p = pagoSesion(s, x);
    filas.push([x.fecha, nombreActividad(s, x.actividadId), x.inicio, x.fin, x.tipo === 'Cancelada' ? '0' : horas(x.minutos), nombreMonitor(s, x.titularId),
      nombreMonitor(s, x.monitorId), TIPO_SESION_TXT[x.tipo], x.substitucion ? 'Òc' : '', ESTADO_PAGO_TXT[p.estado], p.estado === 'pagable' ? centimosATexto(p.importe) : '', x.detalle]);
  }
  return aCsv(filas);
}

export function csvActividades(s: EstadoAee, fecha: string): string {
  const filas: Celda[][] = [['Activitat', 'Grop', 'Franja', 'Estat', 'Dies', 'Orari', 'Inici', 'Fin', 'Tipe de tarifa', 'Tarifa', 'Monitors', 'Tarifa mensuau', 'Tarifa per cors']];
  for (const a of [...s.actividades].sort((x, y) => x.nombre.localeCompare(y.nombre))) {
    const h = horarioVigente(a, fecha) ?? a.horarios.at(-1);
    filas.push([a.nombre, a.grupo, FRANJA_TXT[a.franja], a.estado, h ? h.dias.map(d => DIAS[d]).join(', ') : '', h ? `${h.inicio}–${h.fin}` : '', a.inicio ?? '', a.fin ?? '',
      TIPO_TARIFA_TXT[a.tipoTarifa], centimosATexto(a.tarifa), asignacionesVigentes(s, a.id, fecha).map(x => nombreMonitor(s, x.monitorId)).join(', '),
      centimosATexto(tarifaDe(s, a.id, 'Mensuau')), centimosATexto(tarifaDe(s, a.id, 'Annau'))]);
  }
  return aCsv(filas);
}

/** Monitores SIN IBAN (solo si lo tienen o no) y sin datos de acceso. */
export function csvMonitores(s: EstadoAee): string {
  const filas: Celda[][] = [['Nòm', 'Usuari', 'Ròtle', 'Actiu', 'Tarifa per ora', 'IBAN']];
  for (const m of [...s.monitores].sort((a, b) => a.nombre.localeCompare(b.nombre))) {
    filas.push([m.nombre, m.usuario, m.rol, m.activo ? 'Òc' : 'Non', centimosATexto(m.tarifaHora), m.iban ? 'Òc' : 'Non']);
  }
  return aCsv(filas);
}

export function csvLiquidaciones(s: EstadoAee, meses: string[]): string {
  const filas: Celda[][] = [['Mes', 'Monitor', 'Estat', 'Sessions', 'Ores', 'Impòrt des sessions', 'Ajustaments', 'Totau', 'Manada', 'Pagada', 'Observacions']];
  for (const mes of meses) {
    for (const id of monitoresDelMes(s, mes)) {
      const r = resumenLiquidacion(s, id, mes);
      if (!r.sesiones && !r.ajustes && !r.liq) continue;
      filas.push([mes, nombreMonitor(s, id), ESTADO_LIQ_TXT[r.estado], r.sesiones, horas(r.minutos), centimosATexto(r.importeSesiones), centimosATexto(r.ajustes), centimosATexto(r.total),
        r.liq?.fechaEnvio ?? '', r.liq?.fechaPago ?? '', r.liq?.observaciones ?? '']);
    }
  }
  return aCsv(filas);
}

export interface FilaRegistroCsv { at: string; quien: string; accion: string; detalle: string }
export function csvRegistro(entradas: FilaRegistroCsv[]): string {
  return aCsv([['Data', 'Ora (UTC)', 'Qui', 'Accion', 'Detalh'], ...entradas.map(e => [e.at.slice(0, 10), e.at.slice(11, 19), e.quien, e.accion, e.detalle])]);
}
