import { anotar, bien, fallo, nombreActividad, SOLO_ADMIN } from './base';
import { claveAlumno, crearAlumno, NIVELES } from './alumnado';
import { frecuenciasDisponibles, inscribir } from './familias';
import { esFecha, normalizar } from './formato';
import { PACK_ID } from './textos';
import type { Actor, EstadoAee, Frecuencia, Resultado } from './tipos';

/*
 * Importación de alumnado (y, si se quiere, de sus inscripciones) desde una hoja de cálculo o un
 * CSV: el navegador lee el fichero (xlsx con un lector cargado solo en esa hoja; CSV aquí) y estas
 * reglas, puras, proponen qué columna es cada dato, preparan la vista previa (duplicados por nombre
 * + grupo normalizados, en el fichero y en la base, y errores fila a fila) y crean todo en un paso
 * con las reglas de siempre (`crearAlumno`, `inscribir`). El servidor vuelve a validarlo todo.
 */

export const MAX_FILAS_IMPORTACION = 500;

/** CSV (separador «;», «,» o tabulador, detectado en la primera línea; comillas dobles; BOM). */
export function parsearCsv(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, '');
  const primera = t.split(/\r?\n/, 1)[0] ?? '';
  const sep = [';', '\t', ','].map(c => [c, primera.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = '';
  let comillas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c === '"' && t[i + 1] === '"') { celda += '"'; i++; } else if (c === '"') comillas = false; else celda += c;
    } else if (c === '"' && !celda) comillas = true;
    else if (c === sep) { fila.push(celda); celda = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      fila.push(celda); filas.push(fila); fila = []; celda = '';
    } else celda += c;
  }
  if (celda || fila.length) { fila.push(celda); filas.push(fila); }
  return filas.map(f => f.map(x => x.trim())).filter(f => f.some(x => x));
}

/** Celda de una hoja (texto, número, fecha o booleano) → texto. */
export function textoCelda(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? '' : v.toISOString().slice(0, 10);
  return String(v).trim();
}

export type CampoImportacion = 'nombre' | 'apellidos' | 'clase' | 'nivel' | 'actividad';
export type Mapeo = Partial<Record<CampoImportacion, number>>;
export const CAMPOS_IMPORTACION: { campo: CampoImportacion; t: string; obligatorio: boolean }[] = [
  { campo: 'nombre', t: 'Nòm (o nòm complèt)', obligatorio: true },
  { campo: 'apellidos', t: 'Cognòms (opcionau)', obligatorio: false },
  { campo: 'clase', t: 'Grop', obligatorio: true },
  { campo: 'nivel', t: 'Cors (opcionau)', obligatorio: false },
  { campo: 'actividad', t: 'Activitat (opcionau)', obligatorio: false },
];
const PISTAS: Record<CampoImportacion, RegExp> = {
  nombre: /^(nom|nombre|name|nom complet|nom i cognoms|nombre completo|alumne|alumno|alumna|alumnat|estudiant|first name)/,
  apellidos: /^(cognom|apellido|surname|last name)/,
  clase: /^(grop|grup|grupo|classe|clase|class|aula)/,
  nivel: /^(cors|curs|curso|nivell|nivel|level|etapa)/,
  actividad: /^(activitat|actividad|activity|extraescolar)/,
};

/** Columna que parece cada dato según la cabecera (en aranés, catalán, castellano o inglés). */
export function sugerirMapeo(cabecera: string[]): Mapeo {
  const m: Mapeo = {};
  const usadas = new Set<number>();
  for (const campo of ['apellidos', 'nombre', 'clase', 'nivel', 'actividad'] as CampoImportacion[]) {
    const i = cabecera.findIndex((h, j) => !usadas.has(j) && PISTAS[campo].test(normalizar(h)));
    if (i >= 0) { m[campo] = i; usadas.add(i); }
  }
  return m;
}

/** «p4»→«I4», «1»/«1r»/«primer»→«1èr», «3º»→«3au»; si no se reconoce, tal cual. */
export function normalizarNivel(v: string): string {
  const t = normalizar(v).replace(/[º°.]/g, '').replace(/\s/g, '');
  const inf = /^(i|p)([345])$/.exec(t);
  if (inf) return `I${inf[2]}`;
  const prim = /^([1-6])(r|er|err|n|on|t|e|au|o|a|eme)?$/.exec(t);
  if (prim) return prim[1] === '1' ? '1èr' : `${prim[1]}au`;
  if (t === 'primer') return '1èr';
  return NIVELES.find(n => normalizar(n) === t) ?? v.trim();
}
/** Curso a partir del grupo («3au B» → «3au», «I4 A» → «I4») cuando no hay columna de curso. */
export function nivelDeGrupo(clase: string): string {
  const p = clase.trim().split(/\s+/)[0] ?? '';
  const n = normalizarNivel(p);
  return NIVELES.includes(n) ? n : '';
}

export interface FilaImportacion { nombre: string; clase: string; nivel: string; actividad: string }

/** Aplica el mapeo a las filas leídas (sin la cabecera si `conCabecera`). */
export function filasConMapeo(tabla: string[][], mapeo: Mapeo, conCabecera = true): FilaImportacion[] {
  const cel = (f: string[], c: CampoImportacion) => (mapeo[c] === undefined ? '' : (f[mapeo[c]!] ?? '').trim());
  return tabla.slice(conCabecera ? 1 : 0).map(f => {
    const nombre = [cel(f, 'nombre'), cel(f, 'apellidos')].filter(Boolean).join(' ').replace(/\s+/g, ' ');
    const clase = cel(f, 'clase').replace(/\s+/g, ' ');
    const nivel = cel(f, 'nivel') ? normalizarNivel(cel(f, 'nivel')) : nivelDeGrupo(clase);
    return { nombre, clase, nivel, actividad: cel(f, 'actividad') };
  }).filter(f => f.nombre || f.clase || f.actividad);
}

export type EstadoFilaImportacion = 'crear' | 'existent' | 'repetit' | 'error';
export interface FilaPrevista extends FilaImportacion {
  /** Posición en el fichero (1 = primera fila de datos). */
  n: number;
  estado: EstadoFilaImportacion;
  mensaje: string;
  /** Alumno ya existente con el mismo nombre y grupo. */
  alumnoId: string | null;
  /** Actividad reconocida (o el pack) y si se inscribirá. */
  actividadId: string | null;
  inscribir: boolean;
}
export interface OpcionesImportacion {
  /** Inscribir en la actividad de la columna «Activitat» desde esta fecha (si no, solo el alumnado). */
  inscribirDesde?: string | null;
}

/** Actividad por su nombre (sin acentos ni mayúsculas; también el pack por su etiqueta o «pack»). */
export function buscarActividad(s: EstadoAee, texto: string): string | null {
  const t = normalizar(texto);
  if (!t) return null;
  if (t === 'pack' || t === normalizar(s.temporada.config.etiquetaPack)) return PACK_ID;
  const vivas = s.actividades.filter(a => a.estado === 'Activa');
  return vivas.find(a => normalizar(a.nombre) === t)?.id
    ?? (vivas.filter(a => normalizar(a.nombre).startsWith(t)).length === 1 ? vivas.find(a => normalizar(a.nombre).startsWith(t))!.id : null);
}

/**
 * Vista previa: qué pasará con cada fila. Duplicados por nombre + grupo normalizados: si el alumno
 * ya existe → «existent» (no se crea; solo se inscribe si hay actividad); si se repite en el fichero
 * → «repetit» (se ignora). Errores: sin nombre o sin grupo, actividad desconocida o sin tarifa.
 * `s.alumnos` tiene que traer los alumnos con esas claves (el servidor los busca por `clau_nom`).
 */
export function preverImportacion(s: EstadoAee, filas: FilaImportacion[], op: OpcionesImportacion = {}): FilaPrevista[] {
  const existentes = new Map(s.alumnos.map(a => [claveAlumno(a.nombre, a.clase), a]));
  const vistas = new Set<string>();
  const inscribirDesde = op.inscribirDesde && esFecha(op.inscribirDesde) ? op.inscribirDesde : null;
  return filas.slice(0, MAX_FILAS_IMPORTACION).map((f, i) => {
    const base = { ...f, n: i + 1, alumnoId: null, actividadId: null, inscribir: false };
    if (!f.nombre) return { ...base, estado: 'error' as const, mensaje: 'Manque eth nòm.' };
    if (!f.clase) return { ...base, estado: 'error' as const, mensaje: 'Manque eth grop.' };
    if (f.nombre.length > 120 || f.clase.length > 40) return { ...base, estado: 'error' as const, mensaje: 'Tèxte massa long.' };
    const clave = claveAlumno(f.nombre, f.clase);
    if (vistas.has(clave)) return { ...base, estado: 'repetit' as const, mensaje: 'Repetit en fichèr: s’ignòre.' };
    vistas.add(clave);
    let actividadId: string | null = null;
    let inscribirFila = false;
    if (f.actividad && inscribirDesde) {
      actividadId = buscarActividad(s, f.actividad);
      if (!actividadId) return { ...base, estado: 'error' as const, mensaje: `Activitat desconeishuda: «${f.actividad}».` };
      if (!frecuenciasDisponibles(s, actividadId).length) return { ...base, actividadId, estado: 'error' as const, mensaje: `${nombreActividad(s, actividadId)}: sense tarifa.` };
      inscribirFila = true;
    }
    const prev = existentes.get(clave);
    if (prev) {
      const yaInscrito = !!actividadId && s.inscripciones.some(x => x.alumnoId === prev.id && x.actividadId === actividadId && x.temporadaId === s.temporada.id && x.estado === 'Actiu');
      return {
        ...base, alumnoId: prev.id, actividadId, inscribir: inscribirFila && !yaInscrito && !prev.archivado, estado: 'existent' as const,
        mensaje: prev.archivado ? 'Ja existís (archivat): non se tòque.' : yaInscrito ? 'Ja existís e ja ei inscrit.' : inscribirFila ? 'Ja existís: sonque s’inscriu.' : 'Ja existís: s’ignòre.',
      };
    }
    return { ...base, actividadId, inscribir: inscribirFila, estado: 'crear' as const, mensaje: inscribirFila ? `Alumne nau + ${nombreActividad(s, actividadId!)}` : 'Alumne nau' };
  });
}

/** Frecuencia por defecto al importar: la única disponible, o «Mensuau» si hay varias. */
export function frecuenciaImportacion(s: EstadoAee, actividadId: string): Frecuencia | null {
  const fs = frecuenciasDisponibles(s, actividadId);
  return fs.length === 1 ? fs[0] : fs.includes('Mensuau') ? 'Mensuau' : fs[0] ?? null;
}

/**
 * Importa de una vez: crea los alumnos nuevos y, si se pidió, sus inscripciones (con la tarifa
 * estándar de la temporada). Todo o nada: si una regla rechaza una fila, no se importa nada y se
 * dice cuál. Devuelve los ids creados por fila (para la idempotencia del servidor).
 */
export function importarAlumnos(s: EstadoAee, filas: FilaImportacion[], op: OpcionesImportacion, actor: Actor):
Resultado & { creados?: { n: number; alumnoId: string; inscripcionId: string | null }[] } {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!filas.length) return fallo('Eth fichèr non a cap fila.');
  if (filas.length > MAX_FILAS_IMPORTACION) return fallo(`Massa files (màxim ${MAX_FILAS_IMPORTACION}).`);
  if (op.inscribirDesde && (!esFecha(op.inscribirDesde) || op.inscribirDesde < s.temporada.inicio || op.inscribirDesde > s.temporada.fin)) {
    return fallo('Era data des inscripcions a d’èster dins dera temporada.');
  }
  const previstas = preverImportacion(s, filas, op);
  let estado = s;
  const creados: { n: number; alumnoId: string; inscripcionId: string | null }[] = [];
  let nuevos = 0;
  let inscritos = 0;
  for (const f of previstas) {
    if (f.estado === 'error' || f.estado === 'repetit') continue;
    if (f.estado === 'existent' && !f.inscribir) continue;
    let alumnoId = f.alumnoId;
    if (f.estado === 'crear') {
      const r = crearAlumno(estado, { nombre: f.nombre, clase: f.clase, nivel: f.nivel }, actor);
      if (!r.ok) return fallo(`Fila ${f.n}: ${r.mensaje}`);
      estado = r.estado;
      alumnoId = estado.alumnos.at(-1)!.id;
      nuevos += 1;
    }
    let inscripcionId: string | null = null;
    if (f.inscribir && f.actividadId && alumnoId) {
      const r = inscribir(estado, { alumnoId, actividadId: f.actividadId, frecuencia: frecuenciaImportacion(estado, f.actividadId) ?? undefined, inicio: op.inscribirDesde!, exento: false, motivo: '' }, actor);
      if (!r.ok) return fallo(`Fila ${f.n} (${f.nombre}): ${r.mensaje}`);
      estado = r.estado;
      inscripcionId = estado.inscripciones.at(-1)!.id;
      inscritos += 1;
    }
    creados.push({ n: f.n, alumnoId: alumnoId!, inscripcionId });
  }
  if (!creados.length) return fallo('Arren per importar: totes es files son repetides, ja existissen o an errors.');
  const ignoradas = previstas.length - creados.length;
  // El registro guarda un resumen (no una entrada por alumno: las altas ya dejan la suya).
  const conResumen = anotar(estado, actor.nombre, 'Importacion d’alumnes',
    `${nuevos} alumne(s) nau(s) · ${inscritos} inscripcion(s) · ${ignoradas} fila(s) ignorada(s)`);
  return { ...bien(conResumen, `Importat: ${nuevos} alumne(s) nau(s)${inscritos ? `, ${inscritos} inscripcion(s)` : ''}${ignoradas ? ` · ${ignoradas} fila(s) ignorada(s)` : ''}.`), creados };
}

