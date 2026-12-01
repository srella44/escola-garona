import { NIVELES, type Nivel } from './etapas';
import type { Alumno, Clase } from './tipos';

/*
 * Cambio de curso (§ 7): decisión por alumno (promociona, repite, baja, archiva). Paso automático de
 * nivel conservando la letra, salvo I5→1èr y 3au→4au, donde se mezclan grupos y la letra se asigna a
 * mano. 6au promocionado → archivado. Crea las clases del curso nuevo (I3–I5 siempre A y B).
 * Función pura: devuelve el plan; quien llama lo guarda (curso «Preparacion», 3 trimestres, matrículas).
 */

export type DecisionCurso = 'promociona' | 'repite' | 'baja' | 'archiva';

/** Niveles donde se rehacen los grupos: la letra del curso nuevo la pone la dirección. */
export const MEZCLA_GRUPOS: readonly Nivel[] = ['1èr', '4au'];

export const nivelSiguiente = (n: Nivel): Nivel | null => NIVELES[NIVELES.indexOf(n) + 1] ?? null;

export interface EntradaCambio { alumnoId: string; decision: DecisionCurso; /** Letra del grupo nuevo cuando se mezclan grupos. */ grupo?: string }

export interface PlanCurso {
  clases: Clase[];
  /** alumnoId → clase nueva */
  matriculas: { alumnoId: string; claseId: string }[];
  archivados: string[];
  bajas: string[];
  errores: { alumnoId: string; mensaje: string }[];
}

/** Grupos por nivel del curso nuevo: los del curso que acaba más los pedidos a mano; I3–I5 siempre A y B. */
export function planCambioCurso(
  clases: readonly Clase[], alumnos: readonly Alumno[], decisiones: readonly EntradaCambio[], idClase: (nivel: Nivel, grupo: string) => string,
): PlanCurso {
  const plan: PlanCurso = { clases: [], matriculas: [], archivados: [], bajas: [], errores: [] };
  const claseNueva = (nivel: Nivel, grupo: string) => {
    const id = idClase(nivel, grupo);
    let c = plan.clases.find(x => x.id === id);
    if (!c) {
      const previa = clases.find(x => x.nivel === nivel && x.grupo === grupo);
      c = { id, nombre: `${nivel} ${grupo}`, nivel, grupo, tutorId: previa?.tutorId ?? null };
      plan.clases.push(c);
    }
    return c;
  };
  for (const n of ['I3', 'I4', 'I5'] as const) for (const g of ['A', 'B']) claseNueva(n, g);
  const vistos = new Set<string>();
  for (const d of decisiones) {
    if (vistos.has(d.alumnoId)) { plan.errores.push({ alumnoId: d.alumnoId, mensaje: 'Decision repetida.' }); continue; }
    vistos.add(d.alumnoId);
    const a = alumnos.find(x => x.id === d.alumnoId);
    const c = a && clases.find(x => x.id === a.claseId);
    if (!a || !c) { plan.errores.push({ alumnoId: d.alumnoId, mensaje: 'Alumne o classa non trobada.' }); continue; }
    if (d.decision === 'baja') { plan.bajas.push(a.id); continue; }
    if (d.decision === 'archiva') { plan.archivados.push(a.id); continue; }
    if (d.decision === 'repite') { plan.matriculas.push({ alumnoId: a.id, claseId: claseNueva(c.nivel, c.grupo).id }); continue; }
    const sig = nivelSiguiente(c.nivel);
    if (!sig) { plan.archivados.push(a.id); continue; }
    let grupo = c.grupo;
    if (MEZCLA_GRUPOS.includes(sig)) {
      const g = d.grupo?.trim().toUpperCase();
      if (!g || !/^[A-Z]$/.test(g)) { plan.errores.push({ alumnoId: a.id, mensaje: `Cau trigar eth grop de ${sig} (se mesclen es grops).` }); continue; }
      grupo = g;
    }
    plan.matriculas.push({ alumnoId: a.id, claseId: claseNueva(sig, grupo).id });
  }
  for (const a of alumnos) if (!vistos.has(a.id)) plan.errores.push({ alumnoId: a.id, mensaje: 'Manca era decision.' });
  plan.clases.sort((x, y) => NIVELES.indexOf(x.nivel) - NIVELES.indexOf(y.nivel) || x.grupo.localeCompare(y.grupo));
  return plan;
}
