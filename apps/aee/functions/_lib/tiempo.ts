import type { Ahora } from '@garona/reglas-aee';

/* Hora de negocio: Europe/Madrid. Las reglas no leen el reloj; aquí se calcula una vez por petición. */

const FORMATO = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function ahoraMadrid(d: Date): Ahora {
  const p = Object.fromEntries(FORMATO.formatToParts(d).map(x => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}

/** Primer día del mes anterior a `fecha`. */
export function inicioMesAnterior(fecha: string): string {
  let [y, m] = [Number(fecha.slice(0, 4)), Number(fecha.slice(5, 7)) - 1];
  if (m === 0) { m = 12; y -= 1; }
  return `${y}-${String(m).padStart(2, '0')}-01`;
}
/** Último día del mes `YYYY-MM`. */
export function finDeMes(mes: string): string {
  const d = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0));
  return d.toISOString().slice(0, 10);
}
