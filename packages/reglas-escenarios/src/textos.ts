import { anotar, claseDe, esDireccion, esTutorDe, fallo, firma, nombreAlumno, puedeEvaluar, trimestre } from './base';
import { anotarPoder, comprobarPoder, poderInforme, poderParticipacion } from './poderes';
import type { DocumentoTexto, Docente, EstadoEscenaris, EstadoInforme, Participacion, Resultado, VersionTexto } from './tipos';

/*
 * 2.º trimestre: un único texto cualitativo por alumno, que escriben por turnos los responsables
 * de cada escenario (versiones con autoría, concurrencia optimista, cada uno aporta antes de cerrar
 * su turno) y el informe de cada alumno y trimestre (estados, validación del tutor, reapertura).
 */

/* ---------- Diff por palabras ---------- */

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
 * Qué turno escribió cada parte del documento: se aplican las versiones en orden; una palabra que
 * se mantiene conserva su autor y una nueva es del turno que la escribió. Tramos consecutivos del mismo turno.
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

/* ---------- Documento e informe ---------- */

export const MAX_TEXTO = 8000;

export function documentoDe(s: EstadoEscenaris, alumnoId: string, trimestreId: string): DocumentoTexto {
  return s.documentos.find(d => d.alumnoId === alumnoId && d.trimestreId === trimestreId)
    ?? { alumnoId, trimestreId, texto: '', revision: 0, estado: 'Pendent', textoFamilias: null };
}

export function versionesDe(s: EstadoEscenaris, alumnoId: string, trimestreId: string) {
  return s.versiones.filter(v => v.alumnoId === alumnoId && v.trimestreId === trimestreId).sort((a, b) => a.revision - b.revision);
}

function ponerDocumento(s: EstadoEscenaris, doc: DocumentoTexto): EstadoEscenaris {
  const resto = s.documentos.filter(d => !(d.alumnoId === doc.alumnoId && d.trimestreId === doc.trimestreId));
  return { ...s, documentos: [...resto, doc] };
}

/**
 * Estado del informe según sus evaluaciones: todas «Acabada» o «ABSENT» → «Entà revisar»; algo hecho →
 * «En cors»; nada → «Pendent». Un informe validado o barrado no cambia aquí (lo reabre la dirección).
 */
export function recalcularInforme(s: EstadoEscenaris, alumnoId: string, trimestreId: string): EstadoEscenaris {
  const doc = documentoDe(s, alumnoId, trimestreId);
  if (doc.estado === 'Validat' || doc.estado === 'Barrat') return s;
  const parts = s.participaciones.filter(p => p.alumnoId === alumnoId && p.trimestreId === trimestreId);
  const todas = parts.length > 0 && parts.every(p => p.estado === 'Acabada' || p.estado === 'ABSENT');
  const algo = doc.revision > 0 || parts.some(p => p.estado !== 'Pendent' || Object.keys(p.notas).length);
  const estado: EstadoInforme = todas ? 'Entà revisar' : algo ? 'En cors' : 'Pendent';
  return estado === doc.estado ? s : ponerDocumento(s, { ...doc, estado });
}

export type ResultadoTexto =
  | { ok: true; estado: EstadoEscenaris; revision: number }
  | { ok: false; mensaje: string; conflicto?: { texto: string; revision: number } };

function comprobarTurnoAbierto(s: EstadoEscenaris, yo: Docente, p: Participacion | undefined): string | null {
  if (!p) return 'Avaloracion non trobada.';
  const tri = trimestre(s, p.trimestreId);
  if (!tri) return 'Trimèstre non trobat.';
  if (tri.modo !== 'escrita') return 'Aguest trimèstre s’avalore damb rubrica.';
  if (tri.cerrado) return 'Eth trimèstre ei barrat.';
  if (!puedeEvaluar(s, yo, p)) return 'Sonque es responsables d’aguest scenari pòden escríuer en sòn torn.';
  const poder = comprobarPoder(yo, poderParticipacion(s, yo, p, 'avalorar'));
  if (poder) return poder;
  if (p.estado === 'Acabada') return 'Eth tòn torn ei barrat. Torna-lo a dubrir entà editar.';
  if (p.estado === 'ABSENT') return 'Aguest torn ei mercat coma absència.';
  if (documentoDe(s, p.alumnoId, p.trimestreId).estado === 'Validat') return 'Er informe ja ei validat.';
  return null;
}

export const MENSAJE_CONFLICTO_TEXTO = 'Un aute mèstre a sauvat eth document dempús que l’aubrisses. Non s’a sauvat arren: revisa eth tèxte actuau.';

/**
 * Guarda el documento compartido con control de concurrencia optimista: `revisionBase` es la revisión
 * que tenía el documento al abrir el editor. Si otro docente guardó entretanto, no se pisa: se devuelve
 * el texto actual. (En la base, la versión nueva tiene revisión única por alumno y trimestre.)
 */
export function guardarTexto(s: EstadoEscenaris, yo: Docente, partId: string, texto: string, revisionBase: number, instante: string): ResultadoTexto {
  const p = s.participaciones.find(x => x.id === partId);
  const error = comprobarTurnoAbierto(s, yo, p);
  if (error || !p) return { ok: false, mensaje: error ?? '' };
  const doc = documentoDe(s, p.alumnoId, p.trimestreId);
  if (doc.revision !== revisionBase) return { ok: false, conflicto: { texto: doc.texto, revision: doc.revision }, mensaje: MENSAJE_CONFLICTO_TEXTO };
  if (!texto.trim()) return { ok: false, mensaje: 'Eth tèxte non pòt èster vuet.' };
  if (texto.length > MAX_TEXTO) return { ok: false, mensaje: `Eth tèxte ei massa long (màxim ${MAX_TEXTO} caràcters).` };
  if (texto === doc.texto) return { ok: false, mensaje: 'Non i a cambis entà sauvar.' };
  const revision = doc.revision + 1;
  const version: VersionTexto = {
    id: `v-${p.alumnoId}-${p.trimestreId}-${revision}`, alumnoId: p.alumnoId, trimestreId: p.trimestreId, turno: p.turno,
    autorId: yo.id, texto, revision, at: instante, sustituyeA: firma(s, yo, p.responsables).sustituyeA,
  };
  const estado = ponerDocumento({
    ...s,
    versiones: [...s.versiones, version],
    participaciones: s.participaciones.map(x => (x.id === p.id ? { ...x, estado: 'En cors' as const } : x)),
  }, { ...doc, texto, revision, estado: 'En cors' });
  return { ok: true, estado: anotarPoder(estado, yo, poderParticipacion(s, yo, p, 'avalorar'), `${nombreAlumno(s, p.alumnoId)} · Torn ${p.turno} · tèxte`, instante), revision };
}

/** Para cerrar mi turno, el documento guardado tiene que ser la última revisión de mi turno (cada uno aporta). */
export function puedeBarrarTorn(s: EstadoEscenaris, p: Participacion): { ok: true } | { ok: false; mensaje: string } {
  const mias = versionesDe(s, p.alumnoId, p.trimestreId).filter(v => v.turno === p.turno);
  if (!mias.length) return { ok: false, mensaje: 'Encara non as escrit arren en aguest torn.' };
  if (mias.at(-1)!.revision !== documentoDe(s, p.alumnoId, p.trimestreId).revision) {
    return { ok: false, mensaje: 'Eth document a cambiat dempús dera tua darrèra revision: revisa-lo e sauva’u abans de barrar.' };
  }
  return { ok: true };
}

export function barrarTorn(s: EstadoEscenaris, yo: Docente, partId: string, instante: string): Resultado {
  const p = s.participaciones.find(x => x.id === partId);
  const error = comprobarTurnoAbierto(s, yo, p);
  if (error || !p) return fallo(error ?? '');
  const r = puedeBarrarTorn(s, p);
  if (!r.ok) return r;
  const estado = recalcularInforme({
    ...s, participaciones: s.participaciones.map(x => (x.id === p.id ? { ...x, estado: 'Acabada' as const } : x)),
  }, p.alumnoId, p.trimestreId);
  return { ok: true, estado: anotar(anotarPoder(estado, yo, poderParticipacion(s, yo, p, 'avalorar'), `${nombreAlumno(s, p.alumnoId)} · Torn ${p.turno} · barrat`, instante), firma(s, yo, p.responsables).nombre, 'Torn barrat', `${nombreAlumno(s, p.alumnoId)} · ${trimestre(s, p.trimestreId)?.nombre} · Torn ${p.turno}`, instante) };
}

/** Un turno cerrado se reabre (responsable o dirección) mientras el informe no esté validado. */
export function reabrirTorn(s: EstadoEscenaris, yo: Docente, partId: string, instante: string): Resultado {
  const p = s.participaciones.find(x => x.id === partId);
  if (!p || p.estado !== 'Acabada') return fallo('Aguest torn non ei barrat.');
  if (trimestre(s, p.trimestreId)?.modo !== 'escrita') return fallo('Aguesta avaloracion ei de rubrica: sonque era direccion la torne a dubrir.');
  if (trimestre(s, p.trimestreId)?.cerrado) return fallo('Eth trimèstre ei barrat.');
  if (!puedeEvaluar(s, yo, p)) return fallo('Sonque es responsables o era direccion pòden tornar a dubrir eth torn.');
  if (documentoDe(s, p.alumnoId, p.trimestreId).estado === 'Validat') return fallo('Er informe ja ei validat: sonque era direccion lo pòt tornar a dubrir.');
  const poder = poderParticipacion(s, yo, p, 'reobrirTorn');
  const errPoder = comprobarPoder(yo, poder);
  if (errPoder) return fallo(errPoder);
  const estado = recalcularInforme({
    ...s, participaciones: s.participaciones.map(x => (x.id === p.id ? { ...x, estado: 'En cors' as const } : x)),
  }, p.alumnoId, p.trimestreId);
  return { ok: true, estado: anotar(anotarPoder(estado, yo, poder, `${nombreAlumno(s, p.alumnoId)} · Torn ${p.turno} · tornat a dubrir`, instante), firma(s, yo, p.responsables).nombre, 'Torn tornat a dubrir', `${nombreAlumno(s, p.alumnoId)} · Torn ${p.turno}`, instante) };
}

/**
 * Revisión del tutor (o la dirección) con el informe «Entà revisar»: en el 2.º trimestre, la versión
 * unificada para las familias (obligatoria); con `validar`, el informe pasa a «Validat».
 */
export function revisarInforme(s: EstadoEscenaris, yo: Docente, alumnoId: string, trimestreId: string, textoFamilias: string | null, validar: boolean, instante: string): Resultado {
  const cl = claseDe(s, alumnoId);
  if (!cl || (!esTutorDe(s, yo, cl.id) && !esDireccion(yo))) return fallo('Sonque eth tutor dera classa o era direccion revisen er informe.');
  const tri = trimestre(s, trimestreId);
  if (!tri) return fallo('Trimèstre non trobat.');
  if (tri.cerrado) return fallo('Eth trimèstre ei barrat.');
  const doc = documentoDe(s, alumnoId, trimestreId);
  if (doc.estado !== 'Entà revisar') return fallo(doc.estado === 'Validat' ? 'Er informe ja ei validat.' : 'Encara manquen torns per barrar.');
  const poder = poderInforme(s, yo, alumnoId, 'revisar');
  const errPoder = comprobarPoder(yo, poder);
  if (errPoder) return fallo(errPoder);
  if (tri.modo === 'escrita') {
    if (!textoFamilias?.trim()) return fallo('Eth tèxte entàs families non pòt èster vuet.');
    if (textoFamilias.length > MAX_TEXTO) return fallo(`Eth tèxte ei massa long (màxim ${MAX_TEXTO} caràcters).`);
  }
  const nuevo: DocumentoTexto = {
    ...doc, textoFamilias: tri.modo === 'escrita' ? textoFamilias : doc.textoFamilias,
    ...(validar ? { estado: 'Validat' as const, validadoPor: firma(s, yo, [cl.tutorId]).nombre } : {}),
  };
  const estado = anotarPoder(ponerDocumento(s, nuevo), yo, poder, `${nombreAlumno(s, alumnoId)} · ${tri.nombre} · informe${validar ? ' validat' : ''}`, instante);
  return { ok: true, estado: validar ? anotar(estado, firma(s, yo, [cl.tutorId]).nombre, 'Informe validat', `${nombreAlumno(s, alumnoId)} · ${tri.nombre}`, instante) : estado };
}

/** Solo la dirección: un informe validado vuelve a su estado según las evaluaciones. */
export function reabrirInforme(s: EstadoEscenaris, yo: Docente, alumnoId: string, trimestreId: string, instante: string): Resultado {
  if (!esDireccion(yo)) return fallo('Sonque era direccion pòt tornar a dubrir un informe validat.');
  const doc = documentoDe(s, alumnoId, trimestreId);
  if (doc.estado !== 'Validat') return fallo('Er informe non ei validat.');
  if (trimestre(s, trimestreId)?.cerrado) return fallo('Eth trimèstre ei barrat.');
  const poder = poderInforme(s, yo, alumnoId, 'reobrir');
  const errPoder = comprobarPoder(yo, poder);
  if (errPoder) return fallo(errPoder);
  const estado = recalcularInforme(ponerDocumento(s, { ...doc, estado: 'En cors', validadoPor: undefined }), alumnoId, trimestreId);
  return { ok: true, estado: anotar(anotarPoder(estado, yo, poder, `${nombreAlumno(s, alumnoId)} · ${trimestre(s, trimestreId)?.nombre} · informe tornat a dubrir`, instante), yo.nombre, 'Informe tornat a dubrir', `${nombreAlumno(s, alumnoId)} · ${trimestre(s, trimestreId)?.nombre}`, instante) };
}
