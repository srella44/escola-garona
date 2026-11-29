import { alumno } from './base';
import { centimosATexto, mesDe } from './formato';
import { saldoConcepto } from './familias';
import { monitoresDelMes, resumenLiquidacion } from './liquidaciones';
import { pagoSesion } from './pagos';
import type { EstadoAee } from './tipos';

/* ---------- Informes ---------- */

export function informeMes(s: EstadoAee, mes: string) {
  const porActividad = new Map<string, { sesiones: number; minutos: number; importe: number; anuladas: number; presentes: number; ausentes: number }>();
  for (const ses of s.sesiones.filter(x => mesDe(x.fecha) === mes)) {
    const f = porActividad.get(ses.actividadId) ?? { sesiones: 0, minutos: 0, importe: 0, anuladas: 0, presentes: 0, ausentes: 0 };
    const p = pagoSesion(s, ses);
    if (p.estado === 'anullada') f.anuladas += 1;
    else if (p.estado === 'pagable') { f.sesiones += 1; f.minutos += ses.minutos; f.importe += p.importe ?? 0; }
    for (const a of s.asistencias) if (a.sesionId === ses.id) { if (a.estado === 'PRESENT') f.presentes += 1; else if (a.estado === 'ABSENT') f.ausentes += 1; }
    porActividad.set(ses.actividadId, f);
  }
  const porMonitor = monitoresDelMes(s, mes).map(id => resumenLiquidacion(s, id, mes)).filter(r => r.sesiones || r.ajustes || r.pendientes);
  return { porActividad: [...porActividad].map(([actividadId, v]) => ({ actividadId, ...v })), porMonitor };
}

/* ---------- Exportación CSV ---------- */

/** Celda CSV segura: comillas y protección contra inyección de fórmulas (=, +, -, @, tab). */
export function celdaCsv(v: string | number): string {
  let t = String(v);
  if (/^[=+\-@\t\r]/.test(t) && typeof v === 'string') t = `'${t}`;
  return /[";\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}
/** CSV de cargos a familias: separador «;», CRLF y BOM para que Excel lo abra en UTF-8. */
export function csvCrubaments(s: EstadoAee, alumnoIds?: string[]): string {
  const filas: (string | number)[][] = [['Alumne', 'Grop', 'Concèpte', 'Periòde', 'Impòrt', 'Pagat', 'Pendent', 'Estat']];
  for (const c of s.conceptos) {
    if (c.anulado || c.temporadaId !== s.temporada.id || (alumnoIds && !alumnoIds.includes(c.alumnoId))) continue;
    const a = alumno(s, c.alumnoId);
    const r = saldoConcepto(s, c);
    filas.push([a?.nombre ?? '—', a?.clase ?? '', c.etiqueta, c.periodo, centimosATexto(c.importe), centimosATexto(r.pagado), centimosATexto(r.pendiente), r.estado]);
  }
  return '﻿' + filas.map(f => f.map(celdaCsv).join(';')).join('\r\n');
}
