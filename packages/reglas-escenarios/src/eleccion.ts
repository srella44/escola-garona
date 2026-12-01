import type { Nivel } from './etapas';
import { CUPO, claseConCuartaPlaza, ocupacion, yaRealizado, type ClaseNivel, type Plaza } from './plazas';

export type Rol = 'alumno' | 'tutor' | 'admin';

export interface PeticionEleccion {
  rol: Rol;
  alumnoId: string;
  claseId: string;
  nivel: Nivel;
  escenarioId: string;
  trimestreId: string;
  turno: number;
  /** El docente pide expresamente superar el cupo. */
  plazaExcepcional?: boolean;
  /** Obligatorio cuando la administración supera la 4.ª plaza o la regla de nivel. */
  motivo?: string;
}

export interface ContextoEleccion {
  /** Plazas del curso actual (elecciones y evaluaciones no anuladas), con la clase actual del alumno. */
  plazasCurso: readonly Plaza[];
  /** Todas las plazas del alumno, de todos los cursos. Puede ser el mismo array que plazasCurso más cursos anteriores. */
  historial: readonly Plaza[];
  /** Clases del curso actual. */
  clases: readonly ClaseNivel[];
  /** El alumno ya tiene una elección en este turno (se está corrigiendo). */
  corrigiendo: boolean;
}

export type TipoPlaza = 'normal' | 'cuarta' | 'administracion';

export type ResultadoEleccion =
  | { ok: true; tipo: TipoPlaza; ocupadasDespues: number }
  | { ok: false; error: ErrorEleccion; claseConCuarta?: string };

export type ErrorEleccion =
  /** El alumno ya eligió o realizó el escenario. Sin excepción para nadie. */
  | 'JA_REALIZAT'
  /** Cupo lleno y la petición no pide (o no puede pedir) plaza excepcional. */
  | 'COMPLET'
  /** El tutor pide la 4.ª plaza pero otra clase del mismo nivel ya la usa. */
  | 'CUARTA_OCUPADA_EN_EL_NIVEL'
  /** El tutor pide pasar de 4: solo la administración. */
  | 'SOLO_ADMINISTRACION'
  /** La administración supera el cupo sin indicar motivo. */
  | 'MOTIVO_OBLIGATORIO'
  /** El alumno no puede corregir una elección confirmada. */
  | 'ELECCION_CONFIRMADA';

/**
 * Decide si se puede guardar una elección. Función pura: el servidor la
 * llama dentro de la misma transacción en la que escribe, con los datos
 * leídos en esa transacción, y la base de datos garantiza una elección por
 * alumno y turno con un índice único.
 *
 * Reglas (confirmadas por la dirección, 2026-11-29):
 * 1. Nadie repite un escenario, en ningún trimestre ni curso.
 * 2. 3 plazas por clase, escenario y turno.
 * 3. 4.ª plaza: tutor o administración; una sola clase de cada nivel.
 * 4. 5.ª en adelante, o 4.ª cuando otra clase del nivel ya la tiene: solo administración, con motivo.
 * 5. El alumno no usa plazas excepcionales ni corrige elecciones confirmadas.
 */
export function validarEleccion(p: PeticionEleccion, ctx: ContextoEleccion): ResultadoEleccion {
  if (p.rol === 'alumno' && ctx.corrigiendo) return { ok: false, error: 'ELECCION_CONFIRMADA' };

  const ignorar = ctx.corrigiendo ? { trimestreId: p.trimestreId, turno: p.turno } : undefined;
  if (yaRealizado(ctx.historial, p.alumnoId, p.escenarioId, ignorar)) {
    return { ok: false, error: 'JA_REALIZAT' };
  }

  const hueco = { claseId: p.claseId, escenarioId: p.escenarioId, trimestreId: p.trimestreId, turno: p.turno };
  // Si se corrige la elección del mismo turno, el alumno deja su plaza anterior.
  const ocupadas = ocupacion(ctx.plazasCurso, hueco, p.alumnoId);
  const despues = ocupadas + 1;

  if (ocupadas < CUPO) return { ok: true, tipo: 'normal', ocupadasDespues: despues };
  if (p.rol === 'alumno' || !p.plazaExcepcional) return { ok: false, error: 'COMPLET' };

  if (p.rol === 'admin') {
    if (!p.motivo?.trim()) return { ok: false, error: 'MOTIVO_OBLIGATORIO' };
    return { ok: true, tipo: 'administracion', ocupadasDespues: despues };
  }

  // Tutor: solo la 4.ª plaza y solo si ninguna otra clase del nivel la usa.
  if (despues > CUPO + 1) return { ok: false, error: 'SOLO_ADMINISTRACION' };
  const otra = claseConCuartaPlaza(ctx.plazasCurso, ctx.clases, hueco, p.nivel);
  if (otra) return { ok: false, error: 'CUARTA_OCUPADA_EN_EL_NIVEL', claseConCuarta: otra.id };
  return { ok: true, tipo: 'cuarta', ocupadasDespues: despues };
}
