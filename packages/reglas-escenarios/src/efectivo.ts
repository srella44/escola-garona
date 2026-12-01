import type { Clase, EstadoEscenaris, Participacion, Sustitucion } from './tipos';

/*
 * Quién es efectivamente responsable en el día D (bajas temporales del profesorado, ADR 0013).
 * Las asignaciones guardadas no cambian nunca por una baja (la tutoría sigue siendo del titular y la
 * evaluación conserva sus responsables): estas funciones las traducen al día `s.hoy`. Todas las
 * comprobaciones de permiso (tutor de la clase, responsable de la evaluación) pasan por aquí, en la
 * interfaz y en el servidor. Sin `s.hoy`, ninguna baja está vigente.
 */

/** Día «AAAA-MM-DD» del centro (Europe/Madrid) para un instante ISO. */
export function fechaLocal(instante: string | Date): string {
  const d = typeof instante === 'string' ? new Date(instante) : instante;
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

/** ¿La baja está vigente el día `d`? */
export function vigenteEn(x: Pick<Sustitucion, 'inicio' | 'finPrevista' | 'fin'>, d: string | undefined): boolean {
  if (!d) return false;
  return x.inicio <= d && (x.finPrevista === null || d <= x.finPrevista) && (x.fin === null || d < x.fin);
}

export type EstadoSustitucion = 'programada' | 'vigente' | 'acabada';
/** Programada (empieza más adelante), vigente o acabada (a mano o por la fecha prevista). */
export function estadoSustitucion(x: Sustitucion, d: string | undefined): EstadoSustitucion {
  if (vigenteEn(x, d)) return 'vigente';
  if (d && x.inicio > d && (x.fin === null || x.fin > x.inicio)) return 'programada';
  return 'acabada';
}

/** Baja vigente hoy del docente `titularId` (como mucho una: no se solapan). */
export const bajaVigente = (s: EstadoEscenaris, titularId: string): Sustitucion | undefined =>
  (s.sustituciones ?? []).find(x => x.titularId === titularId && vigenteEn(x, s.hoy));
/** ¿Está de baja hoy? */
export const estaDeBaja = (s: EstadoEscenaris, docenteId: string) => !!bajaVigente(s, docenteId);
/** Sustituto vigente hoy de un titular (o null). */
export const sustitutoDe = (s: EstadoEscenaris, titularId: string): string | null => bajaVigente(s, titularId)?.sustitutoId ?? null;
/** Titulares a los que `docenteId` sustituye hoy. */
export const sustituidosPor = (s: EstadoEscenaris, docenteId: string): string[] =>
  (s.sustituciones ?? []).filter(x => x.sustitutoId === docenteId && vigenteEn(x, s.hoy)).map(x => x.titularId);

/** Quién hace hoy el trabajo de `id`: su sustituto si está de baja; si no, él. */
export const efectivo = (s: EstadoEscenaris, id: string): string => sustitutoDe(s, id) ?? id;
/** Responsables efectivos hoy (los de baja, cambiados por su sustituto; sin repetir). */
export const responsablesEfectivos = (s: EstadoEscenaris, ids: readonly string[]): string[] => [...new Set(ids.map(id => efectivo(s, id)))];
/** ¿`docenteId` es hoy responsable efectivo de la evaluación? (sin contar la dirección). */
export const esResponsable = (s: EstadoEscenaris, docenteId: string, p: Pick<Participacion, 'responsables'>) =>
  p.responsables.some(id => efectivo(s, id) === docenteId);
/** Tutor efectivo hoy de una clase (el sustituto si el tutor está de baja). */
export const tutorEfectivo = (s: EstadoEscenaris, c: Pick<Clase, 'tutorId'> | undefined): string | null => (c?.tutorId ? efectivo(s, c.tutorId) : null);

/**
 * A quién sustituye `docenteId` al actuar sobre algo de estos titulares: el titular de baja cubierto por él
 * (si él mismo ya era uno de ellos, a nadie). Sirve para la autoría («Avalorat per X (substitucion de Y)»).
 */
export function sustituyeEn(s: EstadoEscenaris, docenteId: string, titulares: readonly (string | null | undefined)[]): string | null {
  const ids = titulares.filter((x): x is string => !!x);
  if (ids.includes(docenteId)) return null;
  return ids.find(id => sustitutoDe(s, id) === docenteId) ?? null;
}
