import {
  validarEleccion, ocupacion, yaRealizado, CUPO,
  type Plaza, type ResultadoEleccion, type Rol,
} from '@garona/reglas-escenarios';
import {
  ALUMNOS, CLASES, ESCENARIOS, HISTORICO, INDICADORES, TRIMESTRES,
  type EstadoDemo, type Eleccion, type Participacion,
} from './datos';

/*
 * En la app real esto corre en el servidor, dentro de una transacción de D1.
 * En la demo corre en el navegador sobre datos ficticios en memoria.
 */

export const alumno = (id: string) => ALUMNOS.find(a => a.id === id)!;
export const claseDe = (alumnoId: string) => CLASES.find(c => c.id === alumno(alumnoId).claseId)!;
export const escenario = (id: string | null) => ESCENARIOS.find(e => e.id === id);

export function plazasCurso(s: EstadoDemo): Plaza[] {
  const deEleccion = s.elecciones.filter(e => e.escenarioId && e.estado !== 'ABSENT').map(e => ({
    alumnoId: e.alumnoId, escenarioId: e.escenarioId!, trimestreId: e.trimestreId, turno: e.turno,
    claseId: alumno(e.alumnoId).claseId, origen: 'eleccion' as const,
  }));
  const deEvaluacion = s.participaciones.map(p => ({
    alumnoId: p.alumnoId, escenarioId: p.escenarioId, trimestreId: p.trimestreId, turno: p.turno,
    claseId: alumno(p.alumnoId).claseId, origen: 'evaluacion' as const,
  }));
  return [...deEleccion, ...deEvaluacion];
}

export function historial(s: EstadoDemo): Plaza[] {
  return [...plazasCurso(s), ...HISTORICO.map(h => ({
    alumnoId: h.alumnoId, escenarioId: h.escenarioId, trimestreId: `hist-${h.curso}`, turno: 0,
    claseId: null, origen: 'evaluacion' as const,
  }))];
}

export function ocupadas(s: EstadoDemo, claseId: string, escenarioId: string, trimestreId: string, turno: number) {
  return ocupacion(plazasCurso(s), { claseId, escenarioId, trimestreId, turno });
}

export function realizado(s: EstadoDemo, alumnoId: string, escenarioId: string, ignorarTurno?: { trimestreId: string; turno: number }) {
  return yaRealizado(historial(s), alumnoId, escenarioId, ignorarTurno);
}

export function eleccionDe(s: EstadoDemo, alumnoId: string, trimestreId: string, turno: number) {
  return s.elecciones.find(e => e.alumnoId === alumnoId && e.trimestreId === trimestreId && e.turno === turno);
}

export function participacionDe(s: EstadoDemo, alumnoId: string, trimestreId: string, turno: number) {
  return s.participaciones.find(p => p.alumnoId === alumnoId && p.trimestreId === trimestreId && p.turno === turno);
}

export const MENSAJES: Record<Exclude<ResultadoEleccion, { ok: true }>['error'], string> = {
  JA_REALIZAT: 'JA REALIZAT: aguest scenari ja s’a trigat o realizat. Non se pòt repetir.',
  COMPLET: `COMPLÈT: ja i a ${CUPO} alumnes d’aguesta classa en aguest scenari e torn.`,
  CUARTA_OCUPADA_EN_EL_NIVEL: 'Era 4a plaça d’aguest scenari e torn ja l’utilize ua auta classa deth madeish nivèu. Sonque era direccion pòt autorizar-ne ua auta.',
  SOLO_ADMINISTRACION: 'Sonque era direccion pòt autorizar mès de 4 places.',
  MOTIVO_OBLIGATORIO: 'Cau indicar eth motiu dera excepcion.',
  ELECCION_CONFIRMADA: 'Ja as confirmat un scenari entad aguest torn.',
};

export interface Peticion {
  rol: Rol; actor: string; alumnoId: string; escenarioId: string; trimestreId: string; turno: number;
  plazaExcepcional?: boolean; motivo?: string;
}

/** Guarda una elección si las reglas lo permiten. Devuelve el nuevo estado o el error. */
export function registrarEleccion(s: EstadoDemo, p: Peticion, enlaceActivo: boolean):
  { ok: true; estado: EstadoDemo; tipo: string } | { ok: false; mensaje: string } {
  const clase = claseDe(p.alumnoId);
  const trimestre = TRIMESTRES.find(t => t.id === p.trimestreId)!;
  if (trimestre.cerrado) return { ok: false, mensaje: 'Eth trimèstre ei barrat.' };
  const previa = eleccionDe(s, p.alumnoId, p.trimestreId, p.turno);
  if (previa?.escenarioId === p.escenarioId) return { ok: true, estado: s, tipo: 'sense cambi' };

  // Una evaluación ya empezada no se cambia.
  const part = participacionDe(s, p.alumnoId, p.trimestreId, p.turno);
  if (part && (part.estado !== 'Pendent' || Object.keys(part.notas).length)) {
    return { ok: false, mensaje: 'Aguesta avaloracion ja s’a començat. Non se pòt cambiar eth scenari sense pèrder eth trabalh deth mèstre.' };
  }
  const sinEstaEvaluacion = part ? { ...s, participaciones: s.participaciones.filter(x => x.id !== part.id) } : s;

  const r = validarEleccion(
    { rol: p.rol, alumnoId: p.alumnoId, claseId: clase.id, nivel: clase.nivel, escenarioId: p.escenarioId,
      trimestreId: p.trimestreId, turno: p.turno, plazaExcepcional: p.plazaExcepcional, motivo: p.motivo },
    { plazasCurso: plazasCurso(sinEstaEvaluacion), historial: historial(sinEstaEvaluacion), clases: CLASES, corrigiendo: !!previa },
  );
  if (!r.ok) {
    const otra = r.claseConCuarta ? ` (${CLASES.find(c => c.id === r.claseConCuarta)?.nombre})` : '';
    return { ok: false, mensaje: MENSAJES[r.error] + otra };
  }

  const eleccion: Eleccion = {
    id: previa?.id ?? `el-${p.alumnoId}-${p.trimestreId}-${p.turno}`,
    alumnoId: p.alumnoId, trimestreId: p.trimestreId, turno: p.turno, escenarioId: p.escenarioId,
    origen: p.rol === 'alumno' ? 'Alumne' : 'Mèstre', estado: 'Enregistrada',
    ...(r.tipo !== 'normal' ? { excepcion: { tipo: r.tipo, motivo: p.motivo, por: p.actor } } : {}),
  };
  let estado: EstadoDemo = {
    ...sinEstaEvaluacion,
    elecciones: [...s.elecciones.filter(e => e.id !== eleccion.id), eleccion],
  };
  const esc = escenario(p.escenarioId)!;
  if (r.tipo !== 'normal' || previa) {
    estado = anotar(estado, p.actor,
      r.tipo === 'administracion' ? 'Plaça excepcionau (direccion)' : r.tipo === 'cuarta' ? '4a plaça (tutor)' : 'Eleccion corregida',
      `${clase.nombre} · ${esc.nombre} · Torn ${p.turno} · ${r.ocupadasDespues}/${CUPO}${p.motivo ? ` · Motiu: ${p.motivo}` : ''}`);
  }
  if (enlaceActivo) estado = enlazar(estado);
  return { ok: true, estado, tipo: r.tipo };
}

/** Marca un turno como no realizado (alumno incorporado a mitad de curso). Solo profesorado. */
export function marcarNoRealizado(s: EstadoDemo, actor: string, alumnoId: string, trimestreId: string, turno: number) {
  const part = participacionDe(s, alumnoId, trimestreId, turno);
  if (part && (part.estado !== 'Pendent' || Object.keys(part.notas).length)) {
    return { ok: false as const, mensaje: 'Aguest torn a ua avaloracion començada: sonque era direccion la pòt anullar.' };
  }
  const id = eleccionDe(s, alumnoId, trimestreId, turno)?.id ?? `el-${alumnoId}-${trimestreId}-${turno}`;
  const eleccion: Eleccion = { id, alumnoId, trimestreId, turno, escenarioId: null, origen: 'Mèstre', estado: 'ABSENT' };
  return {
    ok: true as const,
    estado: anotar({
      ...s,
      elecciones: [...s.elecciones.filter(e => e.id !== id), eleccion],
      participaciones: s.participaciones.filter(p => p.id !== part?.id),
    }, actor, 'Torn non realizat (ABSENT)', `${alumno(alumnoId).nombre} · Torn ${turno}`),
  };
}

/** Enlace elección → evaluación: crea la ficha con los responsables del escenario. */
export function enlazar(s: EstadoDemo): EstadoDemo {
  const nuevas: Participacion[] = [];
  const elecciones = s.elecciones.map(e => {
    if (e.estado !== 'Enregistrada' || !e.escenarioId) return e;
    if (participacionDe(s, e.alumnoId, e.trimestreId, e.turno)) return e;
    const esc = escenario(e.escenarioId)!;
    if (!esc.responsables.length) return e; // queda pendiente: sin responsables
    nuevas.push({ id: `p-${e.id}`, alumnoId: e.alumnoId, trimestreId: e.trimestreId, turno: e.turno,
      escenarioId: esc.id, responsables: esc.responsables, estado: 'Pendent', notas: {} });
    return { ...e, estado: 'Enlaçada' as const };
  });
  return { ...s, elecciones, participaciones: [...s.participaciones, ...nuevas] };
}

export function anotar(s: EstadoDemo, quien: string, accion: string, detalle: string): EstadoDemo {
  return { ...s, registro: [{ at: new Date().toISOString(), quien, accion, detalle }, ...s.registro] };
}

/* ---------- Evaluación ---------- */

export function cerrarParticipacion(s: EstadoDemo, id: string) {
  const p = s.participaciones.find(x => x.id === id)!;
  const puntuados = INDICADORES.filter(i => typeof p.notas[i.id] === 'number').length;
  if (!puntuados) return { ok: false as const, mensaje: 'Cau avalorar aumens un indicador.' };
  const notas = { ...p.notas };
  for (const i of INDICADORES) if (notas[i.id] === undefined) notas[i.id] = 'NO';
  return { ok: true as const, estado: { ...s, participaciones: s.participaciones.map(x => x.id === id ? { ...x, notas, estado: 'Acabada' as const } : x) } };
}

export type ModoMedia = 'celdas' | 'medias';
const r2 = (n: number) => Math.round(n * 100) / 100;
const media = (v: number[]) => v.length ? r2(v.reduce((a, b) => a + b, 0) / v.length) : null;

/** Informe trimestral: columnas = escenarios acabados, filas = indicadores. */
export function informe(s: EstadoDemo, alumnoId: string, trimestreId: string, modo: ModoMedia) {
  const partes = s.participaciones.filter(p => p.alumnoId === alumnoId && p.trimestreId === trimestreId)
    .sort((a, b) => a.turno - b.turno);
  const acabadas = partes.filter(p => p.estado === 'Acabada');
  const valor = (p: Participacion, ind: string) => {
    const v = p.notas[ind];
    return typeof v === 'number' ? v : null;
  };
  const filas = INDICADORES.map(ind => {
    const vals = acabadas.map(p => valor(p, ind.id)).filter((v): v is number => v !== null);
    return { ind, celdas: partes.map(p => ({ estado: p.estado, v: p.notas[ind.id] })), media: media(vals), n: vals.length };
  });
  const agrupar = (clave: 'bloque' | 'area') => [...new Set(INDICADORES.map(i => i[clave]))].map(codigo => {
    const fs = filas.filter(f => f.ind[clave] === codigo);
    const m = modo === 'celdas'
      ? media(fs.flatMap(f => acabadas.map(p => valor(p, f.ind.id)).filter((v): v is number => v !== null)))
      : media(fs.map(f => f.media).filter((v): v is number => v !== null));
    return { codigo, titulo: clave === 'bloque' ? fs[0].ind.bloqueTitulo : fs[0].ind.areaTitulo, media: m };
  });
  return { partes, filas, bloques: agrupar('bloque'), areas: agrupar('area') };
}
