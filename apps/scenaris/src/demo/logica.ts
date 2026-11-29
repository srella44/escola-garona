import {
  validarEleccion, ocupacion, yaRealizado, CUPO,
  type Plaza, type ResultadoEleccion, type Rol,
} from '@garona/reglas-escenarios';
import {
  ALUMNOS, CLASES, ESCENARIOS, HISTORICO, INDICADORES, TRIMESTRES,
  type Docente, type DocumentoTexto, type EstadoDemo, type Eleccion, type Participacion,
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
  if (TRIMESTRES.find(t => t.id === p.trimestreId)?.modo !== 'rubrica') {
    return { ok: false as const, mensaje: 'En aguest trimèstre era avaloracion ei escrita: cau barrar eth torn deth tèxte.' };
  }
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

/* ---------- Permisos y resúmenes ---------- */

/** Solo los responsables de la participación (o la administración) evalúan. */
export const puedeEvaluar = (yo: Docente, p: Participacion) => yo.rol === 'admin' || p.responsables.includes(yo.id);
export const esTutorDe = (yo: Docente, claseId: string) => CLASES.find(c => c.id === claseId)?.tutorId === yo.id;

/** La evaluación ya tiene trabajo del docente (notas, texto o estado distinto de «Pendent»). */
export function tieneDatos(s: EstadoDemo, p: Participacion) {
  return p.estado !== 'Pendent' || Object.keys(p.notas).length > 0 ||
    s.versiones.some(v => v.alumnoId === p.alumnoId && v.trimestreId === p.trimestreId && v.turno === p.turno);
}

export function contarEstados(parts: readonly Participacion[]) {
  const c: Record<Participacion['estado'], number> = { Pendent: 0, 'En cors': 0, Acabada: 0, ABSENT: 0 };
  for (const p of parts) c[p.estado]++;
  return c;
}

/* ---------- Elecciones: suprimir y abséncia ---------- */

/** Suprime la elección de un turno (o desmarca «ABSENT»). Una evaluación con datos queda protegida. */
export function suprimirEleccion(s: EstadoDemo, actor: string, alumnoId: string, trimestreId: string, turno: number) {
  const el = eleccionDe(s, alumnoId, trimestreId, turno);
  if (!el) return { ok: false as const, mensaje: 'Aguest torn non a cap d’eleccion.' };
  const part = participacionDe(s, alumnoId, trimestreId, turno);
  if (part && tieneDatos(s, part)) {
    return { ok: false as const, mensaje: 'Avaloracion protegida: ja a donades. Sonque era direccion la pòt anullar, damb còpia de seguretat.' };
  }
  const esc = escenario(el.escenarioId);
  return {
    ok: true as const,
    estado: anotar({
      ...s,
      elecciones: s.elecciones.filter(e => e.id !== el.id),
      participaciones: s.participaciones.filter(p => p.id !== part?.id),
    }, actor, el.estado === 'ABSENT' ? 'Torn non realizat desmercat' : 'Eleccion suprimida',
    `${alumno(alumnoId).nombre} · Torn ${turno}${esc ? ` · ${esc.nombre}` : ''}`),
  };
}

/** Abséncia en un escenario asignado (§ 5.4): responsable, tutor o administración. Se puede deshacer. */
export function alternarAbsencia(s: EstadoDemo, yo: Docente, partId: string) {
  const p = s.participaciones.find(x => x.id === partId);
  if (!p) return { ok: false as const, mensaje: 'Avaloracion non trobada.' };
  if (!puedeEvaluar(yo, p) && !esTutorDe(yo, claseDe(p.alumnoId).id)) {
    return { ok: false as const, mensaje: 'Sonque es responsables, eth tutor o era direccion pòden mercar absència.' };
  }
  if (documentoDe(s, p.alumnoId, p.trimestreId).estado === 'Validat' && yo.rol !== 'admin') {
    return { ok: false as const, mensaje: 'Er informe ja ei validat: sonque era direccion pòt cambiar-lo.' };
  }
  const marcar = p.estado !== 'ABSENT';
  const nueva: Participacion = marcar
    ? { ...p, estado: 'ABSENT', estadoAnterior: p.estado }
    : { ...p, estado: p.estadoAnterior ?? 'Pendent', estadoAnterior: undefined };
  const estado = recalcularInforme({ ...s, participaciones: s.participaciones.map(x => x.id === partId ? nueva : x) }, p.alumnoId, p.trimestreId);
  return {
    ok: true as const, marcada: marcar,
    estado: anotar(estado, yo.nombre, marcar ? 'Absència mercada' : 'Absència desmercada',
      `${alumno(p.alumnoId).nombre} · ${escenario(p.escenarioId)?.nombre} · Torn ${p.turno}`),
  };
}

/* ---------- Diff por palabras (2.º trimestre) ---------- */

export type OpDiff = { tipo: 'igual' | 'nuevo' | 'borrado'; token: string };

/** Palabras y espacios, en orden: unidos devuelven el texto original. */
export const tokens = (texto: string) => texto.match(/\S+|\s+/g) ?? [];

/** LCS clásica sobre tokens. Textos cortos (un informe): O(n·m) es suficiente. */
export function diffTokens(a: readonly string[], b: readonly string[]): OpDiff[] {
  const n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    }
  }
  const ops: OpDiff[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { ops.push({ tipo: 'igual', token: a[i] }); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) ops.push({ tipo: 'borrado', token: a[i++] });
    else ops.push({ tipo: 'nuevo', token: b[j++] });
  }
  while (i < n) ops.push({ tipo: 'borrado', token: a[i++] });
  while (j < m) ops.push({ tipo: 'nuevo', token: b[j++] });
  return ops;
}

export const diffPalabras = (antes: string, despues: string) => diffTokens(tokens(antes), tokens(despues));

export interface Tramo { texto: string; turno: number | null }

/**
 * Qué turno escribió cada parte del documento: se aplican las versiones en
 * orden; una palabra que se mantiene conserva su autor y una nueva es del
 * turno que la escribió. Devuelve tramos consecutivos del mismo turno.
 */
export function atribuirAutoria(versiones: readonly { texto: string; turno: number }[]): Tramo[] {
  let actual: { token: string; turno: number | null }[] = [];
  for (const v of versiones) {
    const ops = diffTokens(actual.map(t => t.token), tokens(v.texto));
    const siguiente: typeof actual = [];
    let i = 0;
    for (const op of ops) {
      if (op.tipo === 'igual') siguiente.push(actual[i++]);
      else if (op.tipo === 'borrado') i++;
      else siguiente.push({ token: op.token, turno: v.turno });
    }
    actual = siguiente;
  }
  const tramos: Tramo[] = [];
  let previo: number | null = null;
  for (const t of actual) {
    // Los espacios no tienen autor: se pegan al tramo anterior.
    const turno: number | null = /^\s+$/.test(t.token) ? (previo ?? t.turno) : t.turno;
    previo = turno;
    const ultimo = tramos.at(-1);
    if (ultimo && ultimo.turno === turno) ultimo.texto += t.token;
    else tramos.push({ texto: t.token, turno });
  }
  return tramos;
}

/* ---------- Texto compartido (2.º trimestre) ---------- */

export function documentoDe(s: EstadoDemo, alumnoId: string, trimestreId: string): DocumentoTexto {
  return s.documentos.find(d => d.alumnoId === alumnoId && d.trimestreId === trimestreId)
    ?? { alumnoId, trimestreId, texto: '', revision: 0, estado: 'Pendent', textoFamilias: null };
}

export function versionesDe(s: EstadoDemo, alumnoId: string, trimestreId: string) {
  return s.versiones.filter(v => v.alumnoId === alumnoId && v.trimestreId === trimestreId).sort((a, b) => a.revision - b.revision);
}

function ponerDocumento(s: EstadoDemo, doc: DocumentoTexto): EstadoDemo {
  const resto = s.documentos.filter(d => !(d.alumnoId === doc.alumnoId && d.trimestreId === doc.trimestreId));
  return { ...s, documentos: [...resto, doc] };
}

/** Todos los turnos «Acabada» o «ABSENT» → informe «Entà revisar». Un informe validado no cambia. */
function recalcularInforme(s: EstadoDemo, alumnoId: string, trimestreId: string): EstadoDemo {
  const doc = s.documentos.find(d => d.alumnoId === alumnoId && d.trimestreId === trimestreId);
  if (!doc || doc.estado === 'Validat') return s;
  const parts = s.participaciones.filter(p => p.alumnoId === alumnoId && p.trimestreId === trimestreId);
  const todas = parts.length > 0 && parts.every(p => p.estado === 'Acabada' || p.estado === 'ABSENT');
  const estado = todas ? 'Entà revisar' : doc.revision > 0 ? 'En cors' : 'Pendent';
  return estado === doc.estado ? s : ponerDocumento(s, { ...doc, estado });
}

export type ResultadoTexto =
  | { ok: true; estado: EstadoDemo; revision: number }
  | { ok: false; mensaje: string; conflicto?: { texto: string; revision: number } };

function comprobarTurnoAbierto(s: EstadoDemo, yo: Docente, p: Participacion | undefined): string | null {
  if (!p) return 'Avaloracion non trobada.';
  const tri = TRIMESTRES.find(t => t.id === p.trimestreId)!;
  if (tri.modo !== 'escrita') return 'Aguest trimèstre s’avalore damb rubrica.';
  if (tri.cerrado) return 'Eth trimèstre ei barrat.';
  if (!puedeEvaluar(yo, p)) return 'Sonque es responsables d’aguest scenari pòden escríuer en sòn torn.';
  if (p.estado === 'Acabada') return 'Eth tòn torn ei barrat. Torna-lo a dubrir entà editar.';
  if (p.estado === 'ABSENT') return 'Aguest torn ei mercat coma absència.';
  if (documentoDe(s, p.alumnoId, p.trimestreId).estado === 'Validat') return 'Er informe ja ei validat.';
  return null;
}

/**
 * Guarda el documento compartido con control de concurrencia optimista:
 * `revisionBase` es la revisión que tenía el documento al abrir el editor.
 * Si otro docente guardó entretanto, no se pisa: se devuelve el texto del servidor.
 */
export function guardarTexto(s: EstadoDemo, yo: Docente, partId: string, texto: string, revisionBase: number): ResultadoTexto {
  const p = s.participaciones.find(x => x.id === partId);
  const error = comprobarTurnoAbierto(s, yo, p);
  if (error || !p) return { ok: false, mensaje: error ?? '' };
  const doc = documentoDe(s, p.alumnoId, p.trimestreId);
  if (doc.revision !== revisionBase) {
    return {
      ok: false, conflicto: { texto: doc.texto, revision: doc.revision },
      mensaje: 'Un aute mèstre a sauvat eth document dempús que l’aubrisses. Non s’a sauvat arren: revisa eth tèxte actuau.',
    };
  }
  if (!texto.trim()) return { ok: false, mensaje: 'Eth tèxte non pòt èster vuet.' };
  if (texto === doc.texto) return { ok: false, mensaje: 'Non i a cambis entà sauvar.' };
  const revision = doc.revision + 1;
  const version = {
    id: `v-${p.id}-${revision}`, alumnoId: p.alumnoId, trimestreId: p.trimestreId, turno: p.turno,
    autorId: yo.id, texto, revision, at: new Date().toISOString(),
  };
  const estado = ponerDocumento({
    ...s,
    versiones: [...s.versiones, version],
    participaciones: s.participaciones.map(x => x.id === p.id ? { ...x, estado: 'En cors' as const } : x),
  }, { ...doc, texto, revision, estado: 'En cors' });
  return { ok: true, estado, revision };
}

/** Para cerrar mi turno, el documento guardado tiene que ser la última revisión de mi turno. */
export function puedeBarrarTorn(s: EstadoDemo, p: Participacion): { ok: true } | { ok: false; mensaje: string } {
  const mias = versionesDe(s, p.alumnoId, p.trimestreId).filter(v => v.turno === p.turno);
  if (!mias.length) return { ok: false, mensaje: 'Encara non as escrit arren en aguest torn.' };
  if (mias.at(-1)!.revision !== documentoDe(s, p.alumnoId, p.trimestreId).revision) {
    return { ok: false, mensaje: 'Eth document a cambiat dempús dera tua darrèra revision: revisa-lo e sauva’u abans de barrar.' };
  }
  return { ok: true };
}

export function barrarTorn(s: EstadoDemo, yo: Docente, partId: string) {
  const p = s.participaciones.find(x => x.id === partId);
  const error = comprobarTurnoAbierto(s, yo, p);
  if (error || !p) return { ok: false as const, mensaje: error ?? '' };
  const r = puedeBarrarTorn(s, p);
  if (!r.ok) return r;
  const estado = recalcularInforme({
    ...s, participaciones: s.participaciones.map(x => x.id === p.id ? { ...x, estado: 'Acabada' as const } : x),
  }, p.alumnoId, p.trimestreId);
  return { ok: true as const, estado: anotar(estado, yo.nombre, 'Torn barrat', `${alumno(p.alumnoId).nombre} · 2au trimèstre · Torn ${p.turno}`) };
}

/** Un turno cerrado se reabre (responsable o administración) mientras el informe no esté validado. */
export function reabrirTorn(s: EstadoDemo, yo: Docente, partId: string) {
  const p = s.participaciones.find(x => x.id === partId);
  if (!p || p.estado !== 'Acabada') return { ok: false as const, mensaje: 'Aguest torn non ei barrat.' };
  if (!puedeEvaluar(yo, p)) return { ok: false as const, mensaje: 'Sonque es responsables o era direccion pòden tornar a dubrir eth torn.' };
  if (documentoDe(s, p.alumnoId, p.trimestreId).estado === 'Validat') return { ok: false as const, mensaje: 'Er informe ja ei validat: sonque era direccion lo pòt tornar a dubrir.' };
  const estado = recalcularInforme({
    ...s, participaciones: s.participaciones.map(x => x.id === p.id ? { ...x, estado: 'En cors' as const } : x),
  }, p.alumnoId, p.trimestreId);
  return { ok: true as const, estado: anotar(estado, yo.nombre, 'Torn tornat a dubrir', `${alumno(p.alumnoId).nombre} · Torn ${p.turno}`) };
}

/** Versión unificada para las familias: la edita y la valida el tutor (o la administración). */
export function guardarTextoFamilias(s: EstadoDemo, yo: Docente, alumnoId: string, trimestreId: string, texto: string, validar: boolean) {
  if (!esTutorDe(yo, claseDe(alumnoId).id) && yo.rol !== 'admin') {
    return { ok: false as const, mensaje: 'Sonque eth tutor dera classa o era direccion revisen er informe.' };
  }
  const doc = documentoDe(s, alumnoId, trimestreId);
  if (doc.estado !== 'Entà revisar') {
    return { ok: false as const, mensaje: doc.estado === 'Validat' ? 'Er informe ja ei validat.' : 'Encara manquen torns per barrar.' };
  }
  if (!texto.trim()) return { ok: false as const, mensaje: 'Eth tèxte entàs families non pòt èster vuet.' };
  const nuevo: DocumentoTexto = validar
    ? { ...doc, textoFamilias: texto, estado: 'Validat', validadoPor: yo.nombre }
    : { ...doc, textoFamilias: texto };
  const estado = ponerDocumento(s, nuevo);
  return { ok: true as const, estado: validar ? anotar(estado, yo.nombre, 'Informe validat', `${alumno(alumnoId).nombre} · 2au trimèstre`) : estado };
}

/** Solo administración: un informe validado vuelve a «Entà revisar». */
export function reabrirInforme(s: EstadoDemo, yo: Docente, alumnoId: string, trimestreId: string) {
  if (yo.rol !== 'admin') return { ok: false as const, mensaje: 'Sonque era direccion pòt tornar a dubrir un informe validat.' };
  const doc = documentoDe(s, alumnoId, trimestreId);
  if (doc.estado !== 'Validat') return { ok: false as const, mensaje: 'Er informe non ei validat.' };
  const estado = recalcularInforme(ponerDocumento(s, { ...doc, estado: 'En cors', validadoPor: undefined }), alumnoId, trimestreId);
  return { ok: true as const, estado: anotar(estado, yo.nombre, 'Informe tornat a dubrir', `${alumno(alumnoId).nombre} · 2au trimèstre`) };
}

/** Solo demo: otro docente guarda el documento mientras lo editas (para ver el conflicto). */
export function edicionSimulada(s: EstadoDemo, partId: string): EstadoDemo {
  const p = s.participaciones.find(x => x.id === partId)!;
  const doc = documentoDe(s, p.alumnoId, p.trimestreId);
  const revision = doc.revision + 1;
  const texto = `${doc.texto}${doc.texto ? '\n\n' : ''}Nòta dera direccion: a participat damb entusiasme ena jornada de pòrtes dubèrtes.`;
  return ponerDocumento({
    ...s,
    versiones: [...s.versiones, { id: `v-${p.id}-${revision}`, alumnoId: p.alumnoId, trimestreId: p.trimestreId, turno: p.turno,
      autorId: 'd-admin', texto, revision, at: new Date().toISOString() }],
  }, { ...doc, texto, revision, estado: doc.estado === 'Pendent' ? 'En cors' : doc.estado });
}

/* ---------- Avisos (campana) ---------- */

export interface Aviso { id: string; titulo: string; detalle: string; alumnoId: string; trimestreId: string; partId?: string }

export function avisosDe(s: EstadoDemo, yo: Docente): Aviso[] {
  const out: Aviso[] = [];
  const tri = (id: string) => TRIMESTRES.find(t => t.id === id)!.nombre;
  if (yo.rol !== 'admin') {
    for (const p of s.participaciones.filter(p => p.estado === 'Pendent' && p.responsables.includes(yo.id))) {
      out.push({ id: `p-${p.id}`, titulo: `Avaloracion pendenta · ${alumno(p.alumnoId).nombre}`,
        detalle: `${escenario(p.escenarioId)?.nombre} · ${tri(p.trimestreId)} · Torn ${p.turno}`,
        alumnoId: p.alumnoId, trimestreId: p.trimestreId, partId: p.id });
    }
  }
  for (const d of s.documentos.filter(d => d.estado === 'Entà revisar' && (yo.rol === 'admin' || esTutorDe(yo, claseDe(d.alumnoId).id)))) {
    out.push({ id: `d-${d.alumnoId}-${d.trimestreId}`, titulo: `Informe entà revisar · ${alumno(d.alumnoId).nombre}`,
      detalle: `${claseDe(d.alumnoId).nombre} · ${tri(d.trimestreId)} · toti es torns barradi`, alumnoId: d.alumnoId, trimestreId: d.trimestreId });
  }
  return out;
}

/* ---------- Rúbrica rápida ---------- */

/** Rellena con `valor` solo los indicadores vacíos de un bloque; nunca pisa los ya valorados. */
export function rellenarBloque(notas: Participacion['notas'], bloque: string, valor: number | 'NO'): Participacion['notas'] {
  const out = { ...notas };
  for (const i of INDICADORES) if (i.bloque === bloque && out[i.id] === undefined) out[i.id] = valor;
  return out;
}

/** Primer indicador sin valor después de `desdeId` (en orden de la rúbrica, volviendo al principio). */
export function siguienteIndicadorVacio(notas: Participacion['notas'], desdeId?: string): string | null {
  const i0 = desdeId ? INDICADORES.findIndex(i => i.id === desdeId) : -1;
  const orden = [...INDICADORES.slice(i0 + 1), ...INDICADORES.slice(0, i0 + 1)];
  return orden.find(i => notas[i.id] === undefined)?.id ?? null;
}

/** Mèdia de un bloque (solo valores numéricos) y cuántos tienen valor. */
export function resumenBloque(notas: Participacion['notas'], bloque: string) {
  const inds = INDICADORES.filter(i => i.bloque === bloque);
  const nums = inds.map(i => notas[i.id]).filter((v): v is number => typeof v === 'number');
  return { hechos: inds.filter(i => notas[i.id] !== undefined).length, total: inds.length, media: media(nums) };
}

/**
 * Siguiente evaluación pendiente o en curso «mía» del mismo trimestre de rúbrica:
 * primero el mismo escenario y turno (el grupo que estoy evaluando), luego el resto.
 * Para la administración, solo el mismo escenario y turno.
 */
export function siguientePendiente(s: EstadoDemo, yo: Docente, actual: Participacion): Participacion | null {
  if (TRIMESTRES.find(t => t.id === actual.trimestreId)?.modo !== 'rubrica') return null;
  const mismoGrupo = (p: Participacion) => p.escenarioId === actual.escenarioId && p.turno === actual.turno;
  const orden = (p: Participacion) => ALUMNOS.findIndex(a => a.id === p.alumnoId);
  const candidatas = s.participaciones.filter(p => p.id !== actual.id && p.trimestreId === actual.trimestreId
    && (p.estado === 'Pendent' || p.estado === 'En cors')
    && (p.responsables.includes(yo.id) || (yo.rol === 'admin' && mismoGrupo(p))));
  candidatas.sort((a, b) => Number(mismoGrupo(b)) - Number(mismoGrupo(a)) || a.turno - b.turno
    || a.escenarioId.localeCompare(b.escenarioId) || orden(a) - orden(b));
  return candidatas[0] ?? null;
}
