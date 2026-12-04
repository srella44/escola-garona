import { anotar, claseDe, esDireccion, esTutorDe } from './base';
import { esResponsable } from './efectivo';
import type { Docente, EstadoEscenaris, Participacion } from './tipos';

/*
 * Poderes adicionales de la dirección y la administración al EVALUAR (CONFIRMADO por el usuario, 2026-12-04).
 * Ven lo mismo que un docente; cuando escriben en algo que un docente no podría (un grupo del que no son
 * responsables ni sustitutos, un informe de otra tutoría, reabrir lo acabado), la interfaz pide confirmarlo y la
 * petición lleva la excepción (`excepcio: true`, con motivo si se reabre). Sin ella, la regla lo rechaza; con ella,
 * queda en el registro. Ver es libre.
 */

/** El docente que actúa, con la excepción que ha confirmado en la interfaz (si la hay). */
export type ActorConExcepcion = Docente;

export type Poder = { poder: 'grop' | 'tutoria' | 'reobrir'; conMotivo: boolean };

export const MENSAJE_FORA_GROP = 'Non ès responsable d’aguest grop: coma direccion, cau confirmar era excepcion.';
export const MENSAJE_FORA_TUTORIA_INFORME = 'Aguest informe non ei dera tua tutoria: coma direccion, cau confirmar era excepcion.';
export const MENSAJE_MOTIU_EXCEPCION = 'Coma direccion, cau confirmar era excepcion damb un motiu.';

/**
 * Poder necesario para escribir en una evaluación: «avalorar» (notas, cerrar, texto del 2.º trimestre), «absencia»
 * (también el tutor), «reobrirTorn» (el responsable puede) y «reobrir» (una evaluación acabada: siempre de la
 * dirección, con motivo). null = lo haría también un docente (o quien actúa no es de la dirección).
 */
export function poderParticipacion(s: EstadoEscenaris, yo: Docente, p: Participacion, accion: 'avalorar' | 'absencia' | 'reobrirTorn' | 'reobrir'): Poder | null {
  if (!esDireccion(yo)) return null;
  if (accion === 'reobrir') return { poder: 'reobrir', conMotivo: true };
  if (esResponsable(s, yo.id, p)) return null;
  if (accion === 'absencia') {
    const cl = claseDe(s, p.alumnoId);
    if (cl && esTutorDe(s, yo, cl.id)) return null;
  }
  return accion === 'reobrirTorn' ? { poder: 'reobrir', conMotivo: true } : { poder: 'grop', conMotivo: false };
}

/** Poder necesario en el informe de un alumno: revisar/validar/ajustar fuera de su tutoría; reabrir, siempre con motivo. */
export function poderInforme(s: EstadoEscenaris, yo: Docente, alumnoId: string, accion: 'revisar' | 'reobrir'): Poder | null {
  if (!esDireccion(yo)) return null;
  if (accion === 'reobrir') return { poder: 'reobrir', conMotivo: true };
  const cl = claseDe(s, alumnoId);
  return cl && esTutorDe(s, yo, cl.id) ? null : { poder: 'tutoria', conMotivo: false };
}

/** Error si el poder hace falta y no viene la excepción confirmada (o falta su motivo). */
export function comprobarPoder(yo: Docente, poder: Poder | null): string | null {
  if (!poder) return null;
  const e = yo.excepcion;
  if (!e) return poder.poder === 'tutoria' ? MENSAJE_FORA_TUTORIA_INFORME : poder.poder === 'reobrir' ? MENSAJE_MOTIU_EXCEPCION : MENSAJE_FORA_GROP;
  if (poder.conMotivo && !e.motivo?.trim()) return MENSAJE_MOTIU_EXCEPCION;
  return null;
}

const ETIQUETA: Record<Poder['poder'], string> = { grop: 'fòra des sòns grops', tutoria: 'fòra dera tutoria', reobrir: 'tornar a dubrir' };

/** Línea del registro de la excepción usada (nada si no hacía falta). */
export function anotarPoder(s: EstadoEscenaris, yo: Docente, poder: Poder | null, detalle: string, instante: string): EstadoEscenaris {
  if (!poder) return s;
  const m = yo.excepcion?.motivo?.trim();
  return anotar(s, yo.nombre, 'Excepcion de direccion', `${detalle} · Excepcion confirmada (${ETIQUETA[poder.poder]})${m ? ` · Motiu: ${m}` : ''}`, instante);
}
