import { anotar, docente, esDireccion, fallo } from './base';
import { estadoSustitucion, vigenteEn } from './efectivo';
import { ETAPAS, type Etapa } from './etapas';
import type { Clase, Docente, Escenario, EstadoEscenaris, Resultado, Sustitucion } from './tipos';

/*
 * Bajas temporales del profesorado (ADR 0013): «Baixa temporau» en Consòla › Professorat. Mientras dura, el
 * sustituto tiene TODAS las asignaciones del titular (tutorías y responsabilidades de escenario: evaluar,
 * escribir el texto del 2.º trimestre, informes y registro de elecciones de la tutoría) y el titular conserva
 * su cuenta, pero solo consulta. Nada guardado cambia de dueño: las comprobaciones de permiso traducen al día
 * (`efectivo.ts`) y lo que hace el sustituto queda firmado como suyo «(substitucion de …)». Al acabar (a mano
 * o el día después de la fecha prevista) todo vuelve al titular. Historial de solo añadir: una baja nunca se
 * borra; acabarla pone su `fin`.
 */

const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
export const esFecha = (t: unknown): t is string => typeof t === 'string' && RE_FECHA.test(t) && new Date(`${t}T00:00:00Z`).toISOString().slice(0, 10) === t;
/** Día siguiente («AAAA-MM-DD»). */
export const diaSiguiente = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
/** «2026-12-01» → «01/12/2026». */
export const fechaCorta = (d: string | null | undefined) => (d && RE_FECHA.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '');

/** Primer día en que ya NO está vigente (exclusivo); null = sin final. */
export function finExclusivo(x: Pick<Sustitucion, 'finPrevista' | 'fin'>): string | null {
  const prevista = x.finPrevista ? diaSiguiente(x.finPrevista) : null;
  if (x.fin && prevista) return x.fin < prevista ? x.fin : prevista;
  return x.fin ?? prevista;
}
/** Una baja anulada antes de empezar no ocupa ningún día. */
const vacia = (x: Sustitucion) => { const f = finExclusivo(x); return f !== null && f <= x.inicio; };
/** ¿Comparten algún día? */
export function seSolapan(a: Sustitucion, b: Sustitucion): boolean {
  if (vacia(a) || vacia(b)) return false;
  const fa = finExclusivo(a);
  const fb = finExclusivo(b);
  return (fb === null || a.inicio < fb) && (fa === null || b.inicio < fa);
}

export interface DatosSustitucion { titularId: string; sustitutoId: string; inicio: string; finPrevista: string | null }

const SOLO_DIRECCION = 'Sonque era direccion pòt gestionar es baixes.';
const nombreDe = (s: EstadoEscenaris, id: string) => docente(s, id)?.nombre ?? '—';

/** Lo que pasa al sustituto: tutorías y escenarios (con sus etapas) del titular. */
export function cargasDe(s: EstadoEscenaris, titularId: string): { clases: Clase[]; escenarios: { escenario: Escenario; etapas: Etapa[] }[] } {
  return {
    clases: s.clases.filter(c => c.tutorId === titularId),
    escenarios: s.escenarios.map(e => ({ escenario: e, etapas: ETAPAS.filter(et => e.responsables[et]?.includes(titularId)) })).filter(x => x.etapas.length),
  };
}
/** «tutoria de 4au A · Talhèr d’art» */
export function resumenCargas(s: EstadoEscenaris, titularId: string): string {
  const c = cargasDe(s, titularId);
  const partes = [
    ...(c.clases.length ? [`tutoria de ${c.clases.map(x => x.nombre).join(', ')}`] : []),
    ...c.escenarios.map(x => x.escenario.nombre),
  ];
  return partes.join(' · ') || 'sense tutoria ni scenaris';
}

/** Comprueba una baja nueva contra las demás (mismas reglas que la base). Devuelve el error o null. */
export function motivoNoSustitucion(s: EstadoEscenaris, d: DatosSustitucion): string | null {
  if (!d.titularId || !docente(s, d.titularId)) return 'Docent non trobat o inactiu.';
  if (!d.sustitutoId || !docente(s, d.sustitutoId)) return 'Tria eth substitut (un docent actiu).';
  if (d.titularId === d.sustitutoId) return 'Eth substitut a d’èster ua auta persona.';
  if (!esFecha(d.inicio)) return 'Data de començament non valida.';
  if (d.finPrevista !== null && !esFecha(d.finPrevista)) return 'Data de fin prevista non valida.';
  if (d.finPrevista !== null && d.finPrevista < d.inicio) return 'Era fin prevista non pòt èster abans deth començament.';
  const nueva: Sustitucion = { id: '', ...d, fin: null };
  const otras = (s.sustituciones ?? []).filter(x => seSolapan(x, nueva));
  if (otras.some(x => x.titularId === d.titularId)) return `${nombreDe(s, d.titularId)} ja a ua baixa en aguestes dates.`;
  if (otras.some(x => x.titularId === d.sustitutoId)) return `${nombreDe(s, d.sustitutoId)} ei de baixa en aguestes dates: non pòt substituïr.`;
  if (otras.some(x => x.sustitutoId === d.titularId)) return `${nombreDe(s, d.titularId)} ei substitut d’ua auta persona en aguestes dates: prumèr acaba aquera baixa.`;
  return null;
}

/** «Baixa temporau»: el titular deja sus asignaciones al sustituto desde `inicio`. Solo la dirección. */
export function crearSustitucion(s: EstadoEscenaris, yo: Docente, d: DatosSustitucion, id: string, instante: string): Resultado<{ sustitucion: Sustitucion }> {
  if (!esDireccion(yo)) return fallo(SOLO_DIRECCION);
  const datos: DatosSustitucion = { titularId: d.titularId, sustitutoId: d.sustitutoId, inicio: (d.inicio ?? '').trim(), finPrevista: d.finPrevista?.trim() || null };
  const m = motivoNoSustitucion(s, datos);
  if (m) return fallo(m);
  const x: Sustitucion = { id, ...datos, fin: null };
  const st = anotar({ ...s, sustituciones: [...(s.sustituciones ?? []), x] }, yo.nombre, 'Baixa temporau',
    `${nombreDe(s, x.titularId)} · substitut: ${nombreDe(s, x.sustitutoId)} · dempús ${fechaCorta(x.inicio)}${x.finPrevista ? ` enquia ${fechaCorta(x.finPrevista)}` : ''} · ${resumenCargas(s, x.titularId)}`,
    instante);
  return { ok: true, estado: st, sustitucion: x };
}

/**
 * «Fin dera baixa»: el titular recupera hoy sus asignaciones (`fin` = hoy; una baja programada se anula).
 * Lo hecho por el sustituto se queda, firmado por él. Solo la dirección.
 */
export function acabarSustitucion(s: EstadoEscenaris, yo: Docente, id: string, instante: string): Resultado<{ sustitucion: Sustitucion }> {
  if (!esDireccion(yo)) return fallo(SOLO_DIRECCION);
  const x = (s.sustituciones ?? []).find(y => y.id === id);
  if (!x) return fallo('Baixa non trobada.');
  if (!s.hoy) return fallo('Manque era data de uèi.');
  if (estadoSustitucion(x, s.hoy) === 'acabada') return fallo('Aguesta baixa ja ei acabada.');
  const fin = s.hoy < x.inicio ? x.inicio : s.hoy;
  const nueva: Sustitucion = { ...x, fin };
  const st = anotar({ ...s, sustituciones: (s.sustituciones ?? []).map(y => (y.id === id ? nueva : y)) }, yo.nombre,
    vigenteEn(x, s.hoy) ? 'Fin dera baixa' : 'Baixa anullada', `${nombreDe(s, x.titularId)} · substitut: ${nombreDe(s, x.sustitutoId)}`, instante);
  return { ok: true, estado: st, sustitucion: nueva };
}

/** Bajas de un docente (como titular o como sustituto), las últimas primero. */
export const sustitucionesDe = (s: EstadoEscenaris, docenteId: string) =>
  (s.sustituciones ?? []).filter(x => x.titularId === docenteId || x.sustitutoId === docenteId).sort((a, b) => b.inicio.localeCompare(a.inicio));

/** Motivo para no dar de baja la cuenta: una baja vigente o programada en la que participa. */
export function motivoNoBajaCuenta(s: EstadoEscenaris, id: string): string | null {
  const x = sustitucionesDe(s, id).find(y => estadoSustitucion(y, s.hoy) !== 'acabada');
  if (!x) return null;
  return x.titularId === id
    ? 'A ua baixa temporau dubèrta: prumèr acaba-la.'
    : `Ei substitut de ${nombreDe(s, x.titularId)}: prumèr acaba aquera baixa.`;
}
