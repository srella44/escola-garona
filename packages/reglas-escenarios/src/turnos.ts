import type { Nivel } from './etapas';

export interface Turno {
  abierto: boolean;
  forzarApertura: boolean;
  /** ISO 8601 con zona horaria; null = sin límite. */
  apertura: string | null;
  cierre: string | null;
  /** Vacío = todos los niveles. */
  niveles: Nivel[];
  /** Vacío = todo el catálogo activo de la etapa. */
  escenarios: string[];
}

/**
 * Ventana de elección del alumnado. Las fechas solo limitan al alumnado:
 * el profesorado puede registrar y corregir con el turno cerrado
 * mientras el trimestre no esté «Barrat».
 * Una fecha inválida cierra el turno (nunca lo deja abierto por error).
 */
export function turnoAbiertoParaAlumnado(turno: Turno, ahora: number = Date.now()): boolean {
  if (!turno.abierto) return false;
  if (turno.forzarApertura) return true;
  if (turno.apertura !== null) {
    const inicio = Date.parse(turno.apertura);
    if (!Number.isFinite(inicio) || ahora < inicio) return false;
  }
  if (turno.cierre !== null) {
    const fin = Date.parse(turno.cierre);
    if (!Number.isFinite(fin) || ahora >= fin) return false;
  }
  return true;
}

export function turnoAdmiteNivel(turno: Turno, nivel: Nivel): boolean {
  return turno.niveles.length === 0 || turno.niveles.includes(nivel);
}

export function turnoOfreceEscenario(turno: Turno, escenarioId: string): boolean {
  return turno.escenarios.length === 0 || turno.escenarios.includes(escenarioId);
}
