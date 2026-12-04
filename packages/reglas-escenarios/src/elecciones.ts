import {
  alumno, anotar, claseDe, nombreCorto, disponibleEnEtapa, esDireccion, escenario, esTutorDe, fallo, firma, nombreAlumno, puedeAsignar, responsablesDe, rubricaPara, trimCorto, trimestre,
} from './base';
import { esResponsable } from './efectivo';
import { CUPO, ocupacion, yaRealizado, type Plaza } from './plazas';
import { eligeElAlumno, etapaDe } from './etapas';
import { validarEleccion, type ErrorEleccion } from './eleccion';
import { turnoAdmiteNivel, turnoOfreceEscenario } from './turnos';
import type { Docente, Eleccion, FormaCaratula, IconoEscenario, EstadoEscenaris, Participacion, Resultado, TipoPlazaEleccion, TurnoEleccion } from './tipos';

/*
 * Elecciones sobre el estado: registrar (tutor, dirección o alumno), turno no realizado, suprimir,
 * enlace con la evaluación y web del alumnado. Todo pasa por `validarEleccion` (reglas confirmadas,
 * ADR 0002). El servidor ejecuta estas mismas funciones con las filas leídas y la base de datos
 * repite las reglas duras (índices únicos y triggers de cupo): ninguna petición simultánea se cuela.
 */

/** Quien registra: un docente o el propio alumno (web del alumnado). */
export type ActorEleccion = Docente | { id: string; nombre: string; rol: 'alumne' };
const esAlumno = (a: ActorEleccion): a is { id: string; nombre: string; rol: 'alumne' } => a.rol === 'alumne';

export const idEleccion = (alumnoId: string, trimestreId: string, turno: number) => `el-${alumnoId}-${trimestreId}-${turno}`;
export const idParticipacion = (eleccionId: string) => `p-${eleccionId}`;

export const eleccionDe = (s: EstadoEscenaris, alumnoId: string, trimestreId: string, turno: number) =>
  s.elecciones.find(e => e.alumnoId === alumnoId && e.trimestreId === trimestreId && e.turno === turno);
export const participacionDe = (s: EstadoEscenaris, alumnoId: string, trimestreId: string, turno: number) =>
  s.participaciones.find(p => p.alumnoId === alumnoId && p.trimestreId === trimestreId && p.turno === turno);
export const turnoDe = (s: EstadoEscenaris, trimestreId: string, numero: number) =>
  s.turnos.find(t => t.trimestreId === trimestreId && t.numero === numero);

/** Plazas del curso: elecciones con escenario y evaluaciones (se cuentan por alumno distinto). */
export function plazasCurso(s: EstadoEscenaris): Plaza[] {
  const deEleccion = s.elecciones.filter(e => e.escenarioId && e.estado !== 'ABSENT').map(e => ({
    alumnoId: e.alumnoId, escenarioId: e.escenarioId!, trimestreId: e.trimestreId, turno: e.turno, claseId: e.claseId, origen: 'eleccion' as const,
  }));
  const deEvaluacion = s.participaciones.map(p => ({
    alumnoId: p.alumnoId, escenarioId: p.escenarioId, trimestreId: p.trimestreId, turno: p.turno,
    claseId: s.elecciones.find(e => e.id === p.eleccionId)?.claseId ?? alumno(s, p.alumnoId)?.claseId ?? null, origen: 'evaluacion' as const,
  }));
  return [...deEleccion, ...deEvaluacion];
}

/** Todo lo que el alumno ha elegido o hecho, en este curso y en los anteriores. */
export function historial(s: EstadoEscenaris): Plaza[] {
  return [...plazasCurso(s), ...s.historico.map(h => ({
    alumnoId: h.alumnoId, escenarioId: h.escenarioId, trimestreId: `hist-${h.curso}`, turno: 0, claseId: null, origen: 'evaluacion' as const,
  }))];
}

export const ocupadas = (s: EstadoEscenaris, claseId: string, escenarioId: string, trimestreId: string, turno: number) =>
  ocupacion(plazasCurso(s), { claseId, escenarioId, trimestreId, turno });

export const realizado = (s: EstadoEscenaris, alumnoId: string, escenarioId: string, ignorarTurno?: { trimestreId: string; turno: number }) =>
  yaRealizado(historial(s), alumnoId, escenarioId, ignorarTurno);

/** La evaluación ya tiene trabajo del docente (notas, texto o estado distinto de «Pendent»). */
export function tieneDatos(s: EstadoEscenaris, p: Participacion) {
  return p.estado !== 'Pendent' || Object.keys(p.notas).length > 0 ||
    s.versiones.some(v => v.alumnoId === p.alumnoId && v.trimestreId === p.trimestreId && v.turno === p.turno);
}

export const MENSAJES: Record<ErrorEleccion, string> = {
  JA_REALIZAT: 'JA REALIZAT: aguest scenari ja s’a triat o realizat. Non se pòt repetir.',
  COMPLET: `COMPLÈT: ja i a ${CUPO} alumnes d’aguesta classa en aguest scenari e torn.`,
  CUARTA_OCUPADA_EN_EL_NIVEL: 'Era 4a plaça d’aguest scenari e torn ja l’utilize ua auta classa deth madeish nivèu. Sonque era direccion pòt autorizar-ne ua auta.',
  SOLO_ADMINISTRACION: 'Sonque era direccion pòt autorizar mès de 4 places.',
  MOTIVO_OBLIGATORIO: 'Cau indicar eth motiu dera excepcion.',
  ELECCION_CONFIRMADA: 'Ja as confirmat un scenari entad aguest torn.',
};
/** El profesorado (no la dirección) solo registra o cambia elecciones con el turno abierto. */
export const MENSAJE_TORN_BARRAT = 'Eth torn ei barrat: era direccion l’a de daurir.';
/**
 * ¿Puede este docente registrar o cambiar elecciones en el turno? El alumnado y el profesorado, solo con el
 * turno abierto (el interruptor «Web der alumnat»); la dirección y la administración, siempre (supuesto por
 * confirmar: para corregir y para los casos excepcionales).
 */
export const puedeRegistrarEnTurno = (actor: Pick<Docente, 'rol'>, turno: Pick<TurnoEleccion, 'abierto'>) => turno.abierto || esDireccion(actor);
export const MENSAJE_EVALUACION_EMPEZADA = 'Aguesta avaloracion ja s’a començat. Non se pòt cambiar eth scenari sense pèrder eth trabalh deth mèstre.';

export interface PeticionRegistro {
  alumnoId: string; escenarioId: string; trimestreId: string; turno: number;
  plazaExcepcional?: boolean; motivo?: string;
}

/** Guarda una elección si las reglas lo permiten (y la enlaza con la evaluación si el enlace está activo). */
export function registrarEleccion(s: EstadoEscenaris, p: PeticionRegistro, actor: ActorEleccion, instante: string): Resultado<{ tipo: TipoPlazaEleccion | 'sense cambi' }> {
  const a = alumno(s, p.alumnoId);
  const cl = claseDe(s, p.alumnoId);
  if (!a || !cl) return fallo('Alumne non trobat.');
  const tri = trimestre(s, p.trimestreId);
  if (!tri) return fallo('Trimèstre non trobat.');
  if (tri.cerrado) return fallo('Eth trimèstre ei barrat.');
  const turno = turnoDe(s, p.trimestreId, p.turno);
  if (!turno) return fallo('Torn non trobat.');
  const esc = escenario(s, p.escenarioId);
  const etapa = etapaDe(cl.nivel);
  if (!esc || !disponibleEnEtapa(esc, etapa)) return fallo('Aguest scenari non ei disponible entà aguesta etapa.');
  if (!turnoOfreceEscenario(turnoComoRegla(turno), esc.id)) return fallo('Aguest scenari non se trie en aguest torn.');
  if (!turnoAdmiteNivel(turnoComoRegla(turno), cl.nivel)) return fallo(`Aguest torn non ei entà ${cl.nivel}.`);
  if (esAlumno(actor)) {
    if (actor.id !== a.id) return fallo('Non pòs triar entà un aute alumne.');
    if (!turno.abierto) return fallo('Aguest torn non ei dubèrt.');
    if (!eligeElAlumno(cl.nivel)) return fallo('Es scenaris d’aguest nivèu les enregistre eth tutor.');
    if (p.plazaExcepcional) return fallo(MENSAJES.COMPLET);
  } else if (!puedeAsignar(s, actor, cl.id)) {
    return fallo('Sonque eth tutor dera classa o era direccion pòden enregistrar eleccions.');
  } else if (!puedeRegistrarEnTurno(actor, turno)) {
    return fallo(MENSAJE_TORN_BARRAT);
  }

  const previa = eleccionDe(s, a.id, p.trimestreId, p.turno);
  if (previa?.escenarioId === p.escenarioId) return { ok: true, estado: s, tipo: 'sense cambi' };
  const part = participacionDe(s, a.id, p.trimestreId, p.turno);
  if (part && tieneDatos(s, part)) return fallo(MENSAJE_EVALUACION_EMPEZADA);
  // La evaluación intacta del turno no ocupa plaza mientras se decide (si se cambia de escenario, se mueve).
  const sinEsta = part ? { ...s, participaciones: s.participaciones.filter(x => x.id !== part.id) } : s;

  const r = validarEleccion(
    {
      rol: esAlumno(actor) ? 'alumno' : esDireccion(actor) ? 'admin' : 'tutor', alumnoId: a.id, claseId: cl.id, nivel: cl.nivel,
      escenarioId: esc.id, trimestreId: p.trimestreId, turno: p.turno, plazaExcepcional: p.plazaExcepcional, motivo: p.motivo,
    },
    { plazasCurso: plazasCurso(sinEsta), historial: historial(sinEsta), clases: s.clases, corrigiendo: !!previa },
  );
  if (!r.ok) {
    const otra = r.claseConCuarta ? ` (${s.clases.find(c => c.id === r.claseConCuarta)?.nombre ?? ''})` : '';
    return fallo(MENSAJES[r.error] + otra);
  }

  const eleccion: Eleccion = {
    id: previa?.id ?? idEleccion(a.id, p.trimestreId, p.turno),
    alumnoId: a.id, claseId: cl.id, trimestreId: p.trimestreId, turno: p.turno, escenarioId: esc.id,
    origen: esAlumno(actor) ? 'Alumne' : 'Mèstre', estado: 'Enregistrada', plaza: r.tipo,
    ...(r.tipo === 'administracion' ? { motivo: p.motivo!.trim() } : {}),
    autorId: esAlumno(actor) ? null : actor.id, at: instante,
    ...(esAlumno(actor) ? {} : { sustituyeA: firma(s, actor, [cl.tutorId]).sustituyeA }),
  };
  const quien = esAlumno(actor) ? actor.nombre : firma(s, actor, [cl.tutorId]).nombre;
  let estado: EstadoEscenaris = { ...sinEsta, elecciones: [...s.elecciones.filter(e => e.id !== eleccion.id), eleccion] };
  const detalle = `${a.nombre} · ${cl.nombre} · ${esc.nombre} · ${tri.nombre} · Torn ${p.turno} · ${r.ocupadasDespues}/${CUPO}`;
  if (r.tipo === 'administracion') estado = anotar(estado, quien, 'Plaça excepcionau (direccion)', `${detalle} · Motiu: ${p.motivo!.trim()}`, instante);
  else if (r.tipo === 'cuarta') estado = anotar(estado, quien, '4a plaça (tutor)', detalle, instante);
  else if (previa) estado = anotar(estado, quien, 'Eleccion corregida', detalle, instante);
  else if (esAlumno(actor)) estado = anotar(estado, quien, 'Eleccion der alumne', detalle, instante);
  if (s.config.enlace) estado = enlazarEleccion(estado, eleccion.id).estado;
  return { ok: true, estado, tipo: r.tipo };
}

/** El paquete de turnos trabaja con su propio tipo (fechas incluidas); aquí la apertura la decide la dirección. */
const turnoComoRegla = (t: TurnoEleccion) => ({ abierto: t.abierto, forzarApertura: true, apertura: null, cierre: null, niveles: t.niveles, escenarios: t.escenarios });

function comprobarDocente(s: EstadoEscenaris, actor: Docente, alumnoId: string, trimestreId: string, turno: number) {
  const cl = claseDe(s, alumnoId);
  if (!cl) return 'Alumne non trobat.';
  if (!puedeAsignar(s, actor, cl.id)) return 'Sonque eth tutor dera classa o era direccion pòden cambiar eleccions.';
  if (trimestre(s, trimestreId)?.cerrado) return 'Eth trimèstre ei barrat.';
  const t = turnoDe(s, trimestreId, turno);
  if (t && !puedeRegistrarEnTurno(actor, t)) return MENSAJE_TORN_BARRAT;
  return null;
}

/** Turno no realizado («ABSENT»): alumno incorporado a mitad de curso. Solo tutor o dirección. */
export function marcarNoRealizado(s: EstadoEscenaris, actor: Docente, alumnoId: string, trimestreId: string, turno: number, instante: string): Resultado {
  const error = comprobarDocente(s, actor, alumnoId, trimestreId, turno);
  if (error) return fallo(error);
  if (!turnoDe(s, trimestreId, turno)) return fallo('Torn non trobat.');
  const part = participacionDe(s, alumnoId, trimestreId, turno);
  if (part && tieneDatos(s, part)) return fallo('Aguest torn a ua avaloracion començada: sonque era direccion la pòt anullar.');
  const previa = eleccionDe(s, alumnoId, trimestreId, turno);
  const eleccion: Eleccion = {
    id: previa?.id ?? idEleccion(alumnoId, trimestreId, turno), alumnoId, claseId: claseDe(s, alumnoId)!.id, trimestreId, turno,
    escenarioId: null, origen: 'Mèstre', estado: 'ABSENT', plaza: 'normal', autorId: actor.id, at: instante,
    sustituyeA: firma(s, actor, [claseDe(s, alumnoId)!.tutorId]).sustituyeA,
  };
  return {
    ok: true,
    estado: anotar({
      ...s,
      elecciones: [...s.elecciones.filter(e => e.id !== eleccion.id), eleccion],
      participaciones: s.participaciones.filter(p => p.id !== part?.id),
    }, firma(s, actor, [claseDe(s, alumnoId)!.tutorId]).nombre, 'Torn non realizat (ABSENT)', `${nombreAlumno(s, alumnoId)} · Torn ${turno}`, instante),
  };
}

/** Suprime la elección de un turno (o desmarca «ABSENT»). Una evaluación con datos queda protegida. */
export function suprimirEleccion(s: EstadoEscenaris, actor: Docente, alumnoId: string, trimestreId: string, turno: number, instante: string): Resultado {
  const error = comprobarDocente(s, actor, alumnoId, trimestreId, turno);
  if (error) return fallo(error);
  const el = eleccionDe(s, alumnoId, trimestreId, turno);
  if (!el) return fallo('Aguest torn non a cap d’eleccion.');
  const part = participacionDe(s, alumnoId, trimestreId, turno);
  if (part && tieneDatos(s, part)) return fallo('Avaloracion protegida: ja a donades. Sonque era direccion la pòt anullar, damb còpia de seguretat.');
  const esc = escenario(s, el.escenarioId);
  return {
    ok: true,
    estado: anotar({
      ...s,
      elecciones: s.elecciones.filter(e => e.id !== el.id),
      participaciones: s.participaciones.filter(p => p.id !== part?.id),
    }, firma(s, actor, [claseDe(s, alumnoId)!.tutorId]).nombre, el.estado === 'ABSENT' ? 'Torn non realizat desmercat' : 'Eleccion suprimida',
    `${nombreAlumno(s, alumnoId)} · Torn ${turno}${esc ? ` · ${esc.nombre}` : ''}`, instante),
  };
}

/* ---------- Enlace elección → evaluación ---------- */

/** Por qué una elección «Enregistrada» aún no tiene evaluación (null = se puede enlazar). */
export function motivoPendiente(s: EstadoEscenaris, e: Eleccion): string | null {
  if (e.estado !== 'Enregistrada' || !e.escenarioId) return 'Non cau enlaçar.';
  const cl = s.clases.find(c => c.id === e.claseId);
  if (!cl) return 'Classa non trobada.';
  const etapa = etapaDe(cl.nivel);
  const esc = escenario(s, e.escenarioId);
  if (!esc || !disponibleEnEtapa(esc, etapa)) return 'Scenari inactiu o non disponible ena etapa.';
  const resp = responsablesDe(esc, etapa);
  if (resp.length < 1 || resp.length > 2) return 'Eth scenari non a 1 o 2 responsables entà aguesta etapa.';
  if (resp.some(id => !s.docentes.some(d => d.id === id))) return 'Un responsable non ei actiu.';
  const tri = trimestre(s, e.trimestreId);
  if (!tri) return 'Trimèstre non trobat.';
  if (tri.modo === 'rubrica' && etapa !== 'Infantila' && !rubricaPara(s, etapa, tri.numero)) return 'Non i a rubrica activa entà aguesta etapa.';
  const otra = participacionDe(s, e.alumnoId, e.trimestreId, e.turno);
  if (otra && otra.eleccionId !== e.id && tieneDatos(s, otra)) return 'Conflicte: ja i a ua auta avaloracion damb donades en aguest torn.';
  return null;
}

/**
 * Crea (o mueve, si estaba intacta) la evaluación de una elección con los responsables del escenario
 * en la etapa. Si falta algo queda pendiente con el motivo; nunca sobrescribe una evaluación con datos.
 */
export function enlazarEleccion(s: EstadoEscenaris, eleccionId: string): { estado: EstadoEscenaris; motivo: string | null } {
  const e = s.elecciones.find(x => x.id === eleccionId);
  if (!e) return { estado: s, motivo: 'Eleccion non trobada.' };
  const motivo = motivoPendiente(s, e);
  if (motivo) return { estado: s, motivo };
  const cl = s.clases.find(c => c.id === e.claseId)!;
  const etapa = etapaDe(cl.nivel);
  const tri = trimestre(s, e.trimestreId)!;
  const esc = escenario(s, e.escenarioId)!;
  const previa = participacionDe(s, e.alumnoId, e.trimestreId, e.turno);
  const p: Participacion = {
    id: previa?.id ?? idParticipacion(e.id), eleccionId: e.id, alumnoId: e.alumnoId, trimestreId: e.trimestreId, turno: e.turno,
    escenarioId: esc.id, rubricaId: tri.modo === 'rubrica' ? rubricaPara(s, etapa, tri.numero)?.id ?? null : null,
    responsables: responsablesDe(esc, etapa), estado: 'Pendent', notas: {},
  };
  return {
    estado: {
      ...s,
      participaciones: [...s.participaciones.filter(x => x.id !== p.id), p],
      elecciones: s.elecciones.map(x => (x.id === e.id ? { ...x, estado: 'Enlaçada' as const } : x)),
    },
    motivo: null,
  };
}

/** Reintenta solo las elecciones pendientes de enlace. */
export function enlazarPendientes(s: EstadoEscenaris): { estado: EstadoEscenaris; pendientes: { eleccion: Eleccion; motivo: string }[] } {
  let estado = s;
  const pendientes: { eleccion: Eleccion; motivo: string }[] = [];
  for (const e of s.elecciones.filter(x => x.estado === 'Enregistrada' && x.escenarioId)) {
    const r = enlazarEleccion(estado, e.id);
    estado = r.estado;
    if (r.motivo) pendientes.push({ eleccion: e, motivo: r.motivo });
  }
  return { estado, pendientes };
}

/**
 * Con el enlace activo, enlaza las elecciones pendientes de UN escenario (al darle responsables, por ejemplo).
 * Devuelve cuántas evaluaciones se han creado; las que aún no se pueden siguen pendientes.
 */
export function enlazarPendientesDe(s: EstadoEscenaris, escenarioId: string): { estado: EstadoEscenaris; enlazadas: number } {
  if (!s.config.enlace) return { estado: s, enlazadas: 0 };
  let estado = s;
  let enlazadas = 0;
  for (const e of s.elecciones.filter(x => x.estado === 'Enregistrada' && x.escenarioId === escenarioId)) {
    const r = enlazarEleccion(estado, e.id);
    estado = r.estado;
    if (!r.motivo) enlazadas++;
  }
  return { estado, enlazadas };
}

export type CausaPendiente = 'enlace' | 'responsables' | 'otra';
export interface GrupoPendiente { turno: number; alumnoIds: string[]; causa: CausaPendiente; motivo: string }
export const MOTIVO_ENLACE_DESACTIVAT = 'Er enlaç eleccion → avaloracion ei desactivat.';

/**
 * Alumnado elegido en un escenario y trimestre que AÚN no tiene evaluación (elección «Enregistrada»), por turno
 * y causa: el enlace desactivado, el escenario sin responsables en la etapa, u otra (rúbrica, conflicto…).
 * «Es mèns scenaris» lo enseña bajo el escenario para que nadie desaparezca.
 */
export function pendientesDeEnlace(s: EstadoEscenaris, escenarioId: string, trimestreId: string): GrupoPendiente[] {
  const out: GrupoPendiente[] = [];
  const els = s.elecciones.filter(e => e.estado === 'Enregistrada' && e.escenarioId === escenarioId && e.trimestreId === trimestreId)
    .sort((a, b) => a.turno - b.turno);
  for (const e of els) {
    const m = s.config.enlace ? motivoPendiente(s, e) : MOTIVO_ENLACE_DESACTIVAT;
    if (!m) continue;
    const causa: CausaPendiente = !s.config.enlace ? 'enlace' : /responsable/.test(m) ? 'responsables' : 'otra';
    const g = out.find(x => x.turno === e.turno && x.motivo === m);
    if (g) g.alumnoIds.push(e.alumnoId); else out.push({ turno: e.turno, alumnoIds: [e.alumnoId], causa, motivo: m });
  }
  return out;
}

/* ---------- Dirección: enlace, turnos y web del alumnado ---------- */

const SOLO_DIRECCION = 'Sonque era direccion pòt hèr aquerò.';

export function fijarEnlace(s: EstadoEscenaris, actor: Docente, activo: boolean, instante: string): Resultado<{ pendientes: number }> {
  if (!esDireccion(actor)) return fallo(SOLO_DIRECCION);
  let estado: EstadoEscenaris = { ...s, config: { ...s.config, enlace: activo } };
  let pendientes = 0;
  if (activo) {
    const r = enlazarPendientes(estado);
    estado = r.estado;
    pendientes = r.pendientes.length;
  }
  return { ok: true, estado: anotar(estado, actor.nombre, activo ? 'Enlaç activat' : 'Enlaç desactivat', '', instante), pendientes };
}

/** Abre o cierra la web del alumnado para un turno. Solo la dirección (los tutores no lo necesitan). */
export function alternarTurnoAlumnado(s: EstadoEscenaris, actor: Docente, turnoId: string, abierto: boolean, instante: string): Resultado {
  if (!esDireccion(actor)) return fallo(SOLO_DIRECCION);
  const t = s.turnos.find(x => x.id === turnoId);
  if (!t) return fallo('Torn non trobat.');
  const tri = trimestre(s, t.trimestreId);
  if (abierto && tri?.cerrado) return fallo('Eth trimèstre ei barrat.');
  return {
    ok: true,
    estado: anotar({ ...s, turnos: s.turnos.map(x => (x.id === turnoId ? { ...x, abierto } : x)) },
      actor.nombre, abierto ? 'Web der alumnat dubèrta' : 'Web der alumnat barrada', `${tri?.nombre ?? ''} · ${t.nombre}`, instante),
  };
}

/** Turno nuevo (número siguiente) en un trimestre. Solo la dirección. */
export function crearTurno(s: EstadoEscenaris, actor: Docente, trimestreId: string, id: string, instante: string): Resultado<{ turno: TurnoEleccion }> {
  if (!esDireccion(actor)) return fallo(SOLO_DIRECCION);
  const tri = trimestre(s, trimestreId);
  if (!tri) return fallo('Trimèstre non trobat.');
  if (tri.cerrado) return fallo('Eth trimèstre ei barrat.');
  const numero = Math.max(0, ...s.turnos.filter(t => t.trimestreId === trimestreId).map(t => t.numero)) + 1;
  if (numero > 50) return fallo('Massa torns.');
  const turno: TurnoEleccion = { id, trimestreId, numero, nombre: `Torn ${numero}`, abierto: false, niveles: [], escenarios: [] };
  return { ok: true, turno, estado: anotar({ ...s, turnos: [...s.turnos, turno] }, actor.nombre, 'Torn creat', `${tri.nombre} · Torn ${numero}`, instante) };
}

/* ---------- Web del alumnado ---------- */

/** Turnos abiertos para el alumno: trimestre abierto, web abierta por la dirección y su nivel admitido. */
export function turnosAbiertosAlumno(s: EstadoEscenaris, alumnoId: string): TurnoEleccion[] {
  const cl = claseDe(s, alumnoId);
  if (!cl || !eligeElAlumno(cl.nivel)) return [];
  return s.turnos.filter(t => t.abierto && !trimestre(s, t.trimestreId)?.cerrado && turnoAdmiteNivel(turnoComoRegla(t), cl.nivel))
    .sort((a, b) => a.trimestreId.localeCompare(b.trimestreId) || a.numero - b.numero);
}

export interface OpcionAlumno { escenarioId: string; ocupadas: number; realizado: boolean; lleno: boolean }
/** Escenarios del turno para el alumno, con plazas de su clase y «JA REALIZAT». */
export function opcionesTurno(s: EstadoEscenaris, alumnoId: string, t: TurnoEleccion): OpcionAlumno[] {
  const cl = claseDe(s, alumnoId);
  if (!cl) return [];
  const etapa = etapaDe(cl.nivel);
  return s.escenarios.filter(e => disponibleEnEtapa(e, etapa) && turnoOfreceEscenario(turnoComoRegla(t), e.id)).map(e => {
    const n = ocupadas(s, cl.id, e.id, t.trimestreId, t.numero);
    return { escenarioId: e.id, ocupadas: n, realizado: realizado(s, alumnoId, e.id), lleno: n >= CUPO };
  });
}

/** ¿El docente puede ver la ficha del alumno? (tutor, dirección o responsable de alguna de sus evaluaciones). */
export function puedeVerAlumno(s: EstadoEscenaris, d: Docente, alumnoId: string) {
  const cl = claseDe(s, alumnoId);
  return esDireccion(d) || (!!cl && esTutorDe(s, d, cl.id)) || s.participaciones.some(p => p.alumnoId === alumnoId && esResponsable(s, d.id, p));
}

/* ---------- Vista del alumno (datos mínimos, ADR 0004) ---------- */

export interface EscenarioPublico {
  escenarioId: string; nombre: string; color: string; icono: IconoEscenario; emoji: string; descripcion: string; espacio: string;
  /** Versión de la carátula (null = ilustración generada). */
  caratula: string | null;
}
export interface VistaAlumno {
  obert: true;
  /** Forma de las carátulas que ha elegido la dirección. */
  forma: FormaCaratula;
  alumne: { nom: string; classe: string };
  torns: { id: string; nom: string; trimestre: string; eleccio: { escenariId: string | null } | null; opcions: (OpcionAlumno & EscenarioPublico)[] }[];
  escenaris: EscenarioPublico[];
  recorregut: { escenariId: string | null; quan: string }[];
}

export function escenarioPublico(s: EstadoEscenaris, id: string): EscenarioPublico {
  const e = escenario(s, id)!;
  return { escenarioId: e.id, nombre: e.nombre, color: e.color, icono: e.icono, emoji: e.emoji, descripcion: e.descripcion, espacio: e.espacio, caratula: e.caratula ?? null };
}

/**
 * Lo único que ve el alumno en su web: nombre de pila e inicial, clase, los turnos abiertos para su
 * nivel con los escenarios (plazas de su clase, «JA REALIZAT», «COMPLÈT») y su propio recorrido.
 * Nada de notas, textos, responsables ni otros alumnos.
 */
export function vistaAlumno(s: EstadoEscenaris, alumnoId: string): VistaAlumno | null {
  const a = alumno(s, alumnoId);
  const cl = claseDe(s, alumnoId);
  if (!a || !cl) return null;
  const tri = (id: string) => trimestre(s, id);
  return {
    obert: true,
    forma: s.config.formaCaratula ?? 'adhesiu',
    alumne: { nom: nombreCorto(a), classe: cl.nombre },
    torns: turnosAbiertosAlumno(s, a.id).map(t => {
      const el = eleccionDe(s, a.id, t.trimestreId, t.numero);
      return {
        id: t.id, nom: t.nombre, trimestre: tri(t.trimestreId)?.nombre ?? '', eleccio: el ? { escenariId: el.escenarioId } : null,
        opcions: opcionesTurno(s, a.id, t).map(o => ({ ...o, ...escenarioPublico(s, o.escenarioId) })),
      };
    }),
    escenaris: s.escenarios.filter(e => e.activo).map(e => escenarioPublico(s, e.id)),
    recorregut: [
      ...s.historico.filter(h => h.alumnoId === a.id).map(h => ({ escenariId: h.escenarioId, quan: h.curso })),
      ...s.elecciones.filter(e => e.alumnoId === a.id).sort((x, y) => x.trimestreId.localeCompare(y.trimestreId) || x.turno - y.turno)
        .map(e => ({ escenariId: e.escenarioId, quan: `${trimCorto(tri(e.trimestreId))} · Torn ${e.turno}` })),
    ],
  };
}
