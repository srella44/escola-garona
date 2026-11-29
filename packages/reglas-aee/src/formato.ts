import { DIAS, MESES } from './textos';

/* Fechas, dinero y textos: funciones puras, sin reloj (las fechas fijas se interpretan en UTC). */


const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
export const esFecha = (f: string) => RE_FECHA.test(f) && !Number.isNaN(Date.parse(f + 'T00:00:00Z'));
export const esHora = (h: string) => RE_HORA.test(h);

/** 1 = deluns … 7 = dimenge (siempre 1..7, nunca getDay() crudo). */
export function diaSemana(fecha: string): number {
  const d = new Date(fecha + 'T00:00:00Z').getUTCDay();
  return d === 0 ? 7 : d;
}
export function sumarDias(fecha: string, n: number): string {
  const d = new Date(fecha + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function minutosEntre(inicio: string, fin: string): number {
  const m = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  return m(fin) - m(inicio);
}
export const mesDe = (fecha: string) => fecha.slice(0, 7);
export function mesesEntre(inicio: string, fin: string): string[] {
  const out: string[] = [];
  let [y, m] = [Number(inicio.slice(0, 4)), Number(inicio.slice(5, 7))];
  const fin7 = fin.slice(0, 7);
  for (;;) {
    const mes = `${y}-${String(m).padStart(2, '0')}`;
    if (mes > fin7) break;
    out.push(mes);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out;
}
export const maxF = (...f: string[]) => f.reduce((a, b) => (a > b ? a : b));
export const minF = (...f: string[]) => f.reduce((a, b) => (a < b ? a : b));

export function euros(c: number | null | undefined): string {
  if (c === null || c === undefined) return '—';
  const s = Math.abs(c);
  const ent = Math.floor(s / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${c < 0 ? '−' : ''}${ent},${String(s % 100).padStart(2, '0')} €`;
}
/** «12,50» → 1250. Devuelve null si no es un importe válido. */
export function aCentimos(txt: string): number | null {
  const t = txt.trim().replace(/\s|€/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}
export const centimosATexto = (c: number | null) => (c === null ? '' : (c / 100).toFixed(2).replace('.', ','));
export function horasTxt(min: number): string {
  const h = min / 60;
  return `${Number.isInteger(h) ? h : h.toFixed(2).replace(/0$/, '').replace('.', ',')} h`;
}
export function fechaTxt(f: string): string {
  return `${DIAS[diaSemana(f)]} ${Number(f.slice(8, 10))} de ${MESES[Number(f.slice(5, 7)) - 1]}`;
}
export const mesTxt = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;
export const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export function enmascararIban(iban: string): string {
  if (!iban) return 'Sense IBAN';
  return `${iban.slice(0, 4)} •••• •••• ${iban.slice(-4)}`;
}
export const formatearIban = (iban: string) => iban.replace(/(.{4})/g, '$1 ').trim();

/** Instante ISO + minutos (para caducidades y pausas). */
export function sumarMinutos(instante: string, minutos: number): string {
  return new Date(Date.parse(instante) + minutos * 60000).toISOString();
}
