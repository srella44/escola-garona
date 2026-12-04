import { anotar, esDireccion, fallo, pl } from './base';
import { esNivel } from './etapas';
import {
  anyoNacimiento, candidatosUsuario, limpiarDatosAlumno, nombreCompleto, normalizarUsuarioAlumno, usuariosOcupados,
} from './gestion';
import type { Alumno, Clase, Docente, EstadoEscenaris, Resultado } from './tipos';

/*
 * Importación de alumnado (consola de la dirección) desde una hoja de cálculo (.xlsx) o un CSV, pegado o
 * en fichero. Como en la AEE: el navegador lee el fichero, estas reglas proponen qué columna es cada dato
 * y preparan la vista previa (errores, repetidos en el fichero y alumnos que ya existen) y la importación
 * crea solo las filas buenas, en un paso. El servidor rehace la vista previa con sus datos (también los
 * usuarios escolares del alumnado de baja o de otros cursos) antes de escribir.
 */

export const MAX_FILAS_IMPORTACION = 500;

/** CSV (separador «;», «,» o tabulador, detectado en la primera línea; comillas dobles; BOM). */
export function parsearCsv(texto: string): string[][] {
  const t = texto.replace(/^﻿/, '');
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

export type CampoImportacion = 'nombre' | 'apellidos' | 'apellidos2' | 'clase' | 'grupo' | 'usuario';
export type Mapeo = Partial<Record<CampoImportacion, number>>;
export const CAMPOS_IMPORTACION: { campo: CampoImportacion; t: string; obligatorio: boolean }[] = [
  { campo: 'nombre', t: 'Nòm (o nòm complèt)', obligatorio: true },
  { campo: 'apellidos', t: 'Cognòms (o prumèr cognòm)', obligatorio: false },
  { campo: 'apellidos2', t: 'Segon cognòm', obligatorio: false },
  { campo: 'clase', t: 'Classa (p. ex. 4au A) o nivèu', obligatorio: true },
  { campo: 'grupo', t: 'Grop (letra), se va apart', obligatorio: false },
  { campo: 'usuario', t: 'Usatgèr escolar', obligatorio: false },
];
const norm = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
/** Cabecera normalizada: sin acentos, apóstrofo recto, «_» y «.» como espacio. */
export const normCab = (t: string) => norm(t).replace(/[’`´]/g, "'").replace(/[_.]+/g, ' ').replace(/\s+/g, ' ').trim();
/*
 * Pistas por cabecera (aranés, catalán, castellano e inglés), en orden de prioridad: primero el usuario escolar
 * («Nom d'usuari» no es el nombre), luego el correo (se queda la parte antes de @), el segundo apellido antes
 * que «Cognoms», y la letra del grupo solo si la columna se llama exactamente así.
 */
const PISTAS: [CampoImportacion, RegExp][] = [
  ['usuario', /^(usatger|usuari|usuario|user ?name|user|login|nom d'?(usuari|usatger)|nombre de usuario|id (d'?)?usuari|id de usuario|compte|cuenta|account)/],
  ['usuario', /^(corr|correu|correo|email|e-mail|mail|adreca electronica)/],
  ['apellidos2', /^(segon cognom|segundo apellido|second surname|cognom ?2|apellido ?2|2n cognom|2o apellido|2º apellido)/],
  ['apellidos', /^(cognom|apellido|surname|last name|family name|primer cognom|primer apellido)/],
  ['clase', /^(classa|classe|clase|class|grup ?classe|grupo ?clase|grup-classe|aula|curs|curso|nivell|nivel|nivèu|niveu|level|grade|etapa)/],
  ['grupo', /^(grup|grupo|grop|group|lletra|letra|seccio|seccion|section)$/],
  ['nombre', /^(nom|nombre|name|first name|given name|alumne|alumno|alumna|estudiant|estudiante|student|pupil)/],
];

/** Columna que parece cada dato según la cabecera (aranés, catalán, castellano o inglés). Sin cabecera, nada. */
export function sugerirMapeo(cabecera: string[]): Mapeo {
  const m: Mapeo = {};
  const usadas = new Set<number>();
  for (const [campo, re] of PISTAS) {
    if (m[campo] !== undefined) continue;
    const i = cabecera.findIndex((h, j) => !usadas.has(j) && re.test(normCab(h)));
    if (i >= 0) { m[campo] = i; usadas.add(i); }
  }
  // Una sola columna «Grup» con «4A»: es la clase.
  if (m.clase === undefined && m.grupo !== undefined) { m.clase = m.grupo; delete m.grupo; }
  return m;
}
/** ¿La primera fila parece una cabecera? (reconoce al menos el nombre o la clase). */
export const pareceCabecera = (fila: string[]) => { const m = sugerirMapeo(fila); return m.nombre !== undefined || m.clase !== undefined; };

/** Una fila ya con sus datos (lo que la interfaz manda al servidor). */
export interface EntradaImportacion { nombre: string; apellidos: string; clase: string; usuario: string }
/** Filas → entradas: los dos apellidos se juntan y el nivel + la letra del grupo forman la clase («4t» + «A»). */
export function entradasConMapeo(filas: string[][], m: Mapeo): EntradaImportacion[] {
  const c = (f: string[], k: CampoImportacion) => (m[k] === undefined ? '' : (f[m[k]!] ?? '').trim());
  return filas.map(f => {
    const clase = c(f, 'clase');
    const grupo = c(f, 'grupo');
    return {
      nombre: c(f, 'nombre'), apellidos: [c(f, 'apellidos'), c(f, 'apellidos2')].filter(Boolean).join(' '),
      clase: grupo && !clase.toLowerCase().replace(/\s+/g, '').endsWith(grupo.toLowerCase()) ? `${clase} ${grupo}` : clase, usuario: c(f, 'usuario'),
    };
  });
}

/** «4au A», «4A», «4t A», «4º B», «I3 A», «P4-B», «1r A», «1èr A» → la clase del curso; undefined si no se reconoce. */
export function claseDeTexto(clases: readonly Clase[], texto: string): Clase | undefined {
  const t = norm(texto).replace(/[º°ª.]/g, '').replace(/[-_/]/g, ' ').replace(/\s+/g, ' ').trim();
  const exacta = clases.find(c => norm(c.nombre) === t);
  if (exacta) return exacta;
  const m = /^(i|p)?\s*(\d)\s*(er|r|au|t|n|e|o)?\s*([a-z])$/.exec(t);
  if (!m) return undefined;
  const n = Number(m[2]);
  let nivel: string;
  if (m[1]) nivel = `I${n}`; else nivel = n === 1 ? '1èr' : `${n}au`;
  if (!esNivel(nivel)) return undefined;
  return clases.find(c => c.nivel === nivel && c.grupo.toLowerCase() === m[4]);
}

export type EstadoFilaImportacion = 'crear' | 'existent' | 'repetit' | 'error';
export interface FilaPrevista {
  /** Número de fila en el fichero (1 = primera fila de datos). */
  n: number;
  nombrePila: string; apellidos: string; claseId: string | null; clase: string; usuario: string;
  /** El usuario lo ha propuesto la app (la columna venía vacía). */
  usuarioSugerido: boolean;
  estado: EstadoFilaImportacion; mensaje: string;
}

/** Separa «Nòm Cognòm1 Cognòm2» cuando no hay columna de apellidos (la primera palabra es el nombre). */
function partir(nombre: string, apellidos: string) {
  const n = nombre.replace(/\s+/g, ' ').trim();
  const a = apellidos.replace(/\s+/g, ' ').trim();
  if (a || !n.includes(' ')) return { nombrePila: n, apellidos: a };
  const [p, ...r] = n.split(' ');
  return { nombrePila: p, apellidos: r.join(' ') };
}

/**
 * Vista previa: por fila, «crear», «existent» (mismo nombre y apellidos ya en la clase), «repetit» (otra
 * fila igual en el fichero) o «error» (falta el nombre, clase desconocida, usuario no válido o ya usado).
 * Sin usuario en el fichero, propone uno libre (`ocupado` añade los usuarios que solo conoce el servidor).
 */
export function previaImportacion(s: EstadoEscenaris, entradas: readonly EntradaImportacion[], ocupado: (u: string) => boolean = () => false): FilaPrevista[] {
  const usados = usuariosOcupados(s);
  const enUso = (u: string) => usados.has(u) || ocupado(u);
  const existentes = new Set([...s.alumnos, ...(s.bajas ?? [])].map(a => `${norm(a.nombre)}|${a.claseId}`));
  const vistos = new Map<string, number>();
  // Los usuarios escritos en el fichero mandan: ninguna propuesta los coge, aunque su fila venga después.
  const delFichero = new Set(entradas.map(e => normalizarUsuarioAlumno(e.usuario)).filter(Boolean));
  /** Usuario → fila que ya lo usa en este fichero. */
  const asignados = new Map<string, number>();
  return entradas.map((e, i): FilaPrevista => {
    const n = i + 1;
    const { nombrePila, apellidos } = partir(e.nombre, e.apellidos);
    const c = claseDeTexto(s.clases, e.clase);
    const base = { n, nombrePila, apellidos, claseId: c?.id ?? null, clase: c?.nombre ?? e.clase.trim(), usuario: '', usuarioSugerido: false };
    const err = (mensaje: string): FilaPrevista => ({ ...base, usuario: normalizarUsuarioAlumno(e.usuario), estado: 'error', mensaje });
    if (!nombrePila) return err('Manque eth nòm.');
    if (!c) return err(e.clase.trim() ? `Classa «${e.clase.trim()}» desconeishuda.` : 'Manque era classa.');
    const clave = `${norm(nombreCompleto(nombrePila, apellidos))}|${c.id}`;
    if (existentes.has(clave)) return { ...base, usuario: normalizarUsuarioAlumno(e.usuario), estado: 'existent', mensaje: 'Ja ei ena classa: non se tornarà a crear.' };
    const previa = vistos.get(clave);
    if (previa) return { ...base, usuario: normalizarUsuarioAlumno(e.usuario), estado: 'repetit', mensaje: `Madeish alumne qu’ena fila ${previa}.` };
    vistos.set(clave, n);
    let usuario = normalizarUsuarioAlumno(e.usuario);
    let usuarioSugerido = false;
    if (!usuario) {
      usuario = candidatosUsuario(nombrePila, apellidos, anyoNacimiento(c.nivel, s.curso.nombre)).find(u => !enUso(u) && !delFichero.has(u) && !asignados.has(u)) ?? '';
      usuarioSugerido = true;
      if (!usuario) return err('Non se pòt prepausar cap d’usatgèr: escriu-lo.');
    }
    const l = limpiarDatosAlumno(s, { nombrePila, apellidos, claseId: c.id, usuario });
    if (!l.ok) return err(l.mensaje);
    const fila = asignados.get(usuario);
    if (fila) return { ...err(`Er usatgèr «${usuario}» ja ei ena fila ${fila}.`), usuario };
    if (enUso(usuario)) return { ...err(`Er usatgèr «${usuario}» ja l’a un aute alumne.`), usuario };
    asignados.set(usuario, n);
    return { ...base, usuario, usuarioSugerido, estado: 'crear', mensaje: usuarioSugerido ? 'Usatgèr prepausat.' : '' };
  });
}

/** De las filas que se crearán: cuántas traen el usuario en el fichero y cuántas lo reciben propuesto. */
export function resumenUsuarios(f: readonly FilaPrevista[]) {
  const crear = f.filter(x => x.estado === 'crear');
  return { fichero: crear.filter(x => !x.usuarioSugerido).length, sugeridos: crear.filter(x => x.usuarioSugerido).length };
}

/** Cuenta de filas por estado (resumen de la vista previa). */
export function resumenPrevia(f: readonly FilaPrevista[]): Record<EstadoFilaImportacion, number> {
  const r: Record<EstadoFilaImportacion, number> = { crear: 0, existent: 0, repetit: 0, error: 0 };
  for (const x of f) r[x.estado]++;
  return r;
}

/**
 * Importa las filas «crear» de la vista previa (las demás se saltan), con un registro por importación.
 * `ids` da el id de cada alumno nuevo. Solo la dirección.
 */
export function importarAlumnos(s: EstadoEscenaris, yo: Docente, previa: readonly FilaPrevista[], ids: () => string, instante: string): Resultado<{ creados: Alumno[] }> {
  if (!esDireccion(yo)) return fallo('Sonque era direccion pòt hèr aquerò.');
  const filas = previa.filter(f => f.estado === 'crear' && f.claseId);
  if (filas.length > MAX_FILAS_IMPORTACION) return fallo(`Massa files (maxim ${MAX_FILAS_IMPORTACION}).`);
  if (!filas.length) return fallo('Non i a cap de fila entà importar.');
  const creados: Alumno[] = filas.map(f => ({
    id: ids(), nombre: nombreCompleto(f.nombrePila, f.apellidos), claseId: f.claseId!, usuario: f.usuario, nombrePila: f.nombrePila, apellidos: f.apellidos,
  }));
  const saltadas = previa.length - filas.length;
  const st = anotar({ ...s, alumnos: [...s.alumnos, ...creados] }, yo.nombre, 'Alumnat importat',
    `${pl(creados.length, 'alumne nau', 'alumnes naui')}${saltadas ? ` · ${pl(saltadas, 'fila sautada', 'files sautades')}` : ''}`, instante);
  return { ok: true, estado: st, creados };
}
