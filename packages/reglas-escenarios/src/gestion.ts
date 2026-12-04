import { anotar, clase, docente, esDireccion, escenario, fallo, nombresDocentes, pl } from './base';
import { motivoNoBajaCuenta } from './sustituciones';
import { enlazarPendientesDe } from './elecciones';
import { ETAPAS, etapaDe, NIVELES, type Etapa, type Nivel } from './etapas';
import {
  FORMAS_CARATULA, ICONOS_ESCENARIO, type Alumno, type Docente, type Escenario, type EstadoEscenaris, type FormaCaratula, type IconoEscenario,
  type Resultado, type RolDocente,
} from './tipos';

/*
 * Consola de la dirección (Mès › Consòla): alumnado (altas, cambios, bajas y traslados de clase), tutorías,
 * responsables de cada escenario por etapa, catálogo de escenarios (con su carátula) y la forma de las
 * carátulas. Reglas puras sobre el estado: la demo las aplica en memoria y el servidor las vuelve a
 * ejecutar con sus datos (y la base repite lo duro: usuarios únicos, claves foráneas, registro de solo añadir).
 * Las cuentas del profesorado (solo administración) se validan aquí y se guardan en rutas propias.
 */

const SOLO_DIRECCION = 'Sonque era direccion pòt hèr aquerò.';
export const SOLO_ADMINISTRACION = 'Sonque era administracion gestione es compdes.';
const norm = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
const espacios = (t: string) => t.replace(/\s+/g, ' ').trim();

/* ---------------------------------------------------------------- Usuario escolar del alumnado */

/** Formato del usuario escolar (la parte del correo antes de @): minúsculas, cifras, punto, guion. */
export const RE_USUARIO_ESCOLAR = /^[a-z0-9][a-z0-9._-]{1,59}$/;
export function validarUsuarioEscolar(u: string): string | null {
  if (!u) return 'Manque er usatgèr.';
  return RE_USUARIO_ESCOLAR.test(u) ? null : 'Usatgèr non valid: letres sense accents, chifres, punt o guion (2–60).';
}
/** «A.Sèrra2017@…» → «a.serra2017». */
export const normalizarUsuarioAlumno = (t: string) => t.trim().split('@')[0].normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Edad al empezar el curso de cada nivel (I3 = 3 años … 6au = 11). */
const EDAD: Record<Nivel, number> = { I3: 3, I4: 4, I5: 5, '1èr': 6, '2au': 7, '3au': 8, '4au': 9, '5au': 10, '6au': 11 };
/** Año de nacimiento habitual de un nivel en un curso («2026–2027», 4au → 2017); null si el curso no lleva año. */
export function anyoNacimiento(nivel: Nivel, curso: string): number | null {
  const m = /(\d{4})/.exec(curso);
  return m ? Number(m[1]) - EDAD[nivel] : null;
}

const letras = (t: string) => norm(t).replace(/[^a-z0-9]/g, '');
/**
 * Usuarios posibles, en orden de preferencia, como los del correo escolar: inicial + «.» + primer apellido +
 * año («a.serra2017»); si está cogido, dos letras del nombre («ar.serra2017») y después un número («a.serra2017b»…).
 */
export function candidatosUsuario(nombrePila: string, apellidos: string, anyo: number | null): string[] {
  const n = letras(nombrePila.split(/\s+/)[0] ?? '');
  const a = letras(apellidos.split(/\s+/).find(x => letras(x).length > 2) ?? apellidos.split(/\s+/)[0] ?? '') || letras(nombrePila.split(/\s+/)[1] ?? '');
  if (!n) return [];
  const y = anyo ? String(anyo) : '';
  const base = a ? `${n[0]}.${a}${y}` : `${n}${y}`;
  const out = [base];
  if (a && n.length > 1) out.push(`${n.slice(0, 2)}.${a}${y}`);
  for (const l of 'bcdefgh') out.push(`${base}${l}`);
  return out.filter(u => RE_USUARIO_ESCOLAR.test(u));
}
/** Primer usuario libre (o '' si no se puede proponer ninguno). */
export function sugerirUsuario(nombrePila: string, apellidos: string, anyo: number | null, ocupado: (u: string) => boolean): string {
  return candidatosUsuario(nombrePila, apellidos, anyo).find(u => !ocupado(u)) ?? '';
}
/** Usuarios ya usados en el estado (alumnado activo y de baja), menos el de `excepto`. */
export function usuariosOcupados(s: EstadoEscenaris, excepto?: string): Set<string> {
  return new Set([...s.alumnos, ...(s.bajas ?? [])].filter(a => a.id !== excepto && a.usuario).map(a => a.usuario!));
}

/* ---------------------------------------------------------------- Alumnado */

export interface DatosAlumno { nombrePila: string; apellidos: string; claseId: string; usuario: string }

export const nombreCompleto = (nombrePila: string, apellidos: string) => espacios(`${nombrePila} ${apellidos}`);
/** Partes del nombre de un alumno (sin partes guardadas: todo es el nombre de pila). */
export const partesNombre = (a: Alumno) => ({ nombrePila: a.nombrePila ?? a.nombre, apellidos: a.apellidos ?? '' });

/** Comprueba y limpia los datos de un alumno (sin mirar unicidad). */
export function limpiarDatosAlumno(s: EstadoEscenaris, d: DatosAlumno): { ok: true; datos: DatosAlumno } | { ok: false; mensaje: string } {
  const nombrePila = espacios(d.nombrePila ?? '');
  const apellidos = espacios(d.apellidos ?? '');
  const usuario = normalizarUsuarioAlumno(d.usuario ?? '');
  if (!nombrePila) return fallo('Manque eth nòm.');
  if (nombrePila.length > 60 || apellidos.length > 120) return fallo('Eth nòm ei massa long.');
  if (!clase(s, d.claseId)) return fallo('Classa non trobada.');
  const eu = validarUsuarioEscolar(usuario);
  if (eu) return fallo(eu);
  return { ok: true, datos: { nombrePila, apellidos, claseId: d.claseId, usuario } };
}

/**
 * Alta (`id` nuevo) o cambio de un alumno: nombre, apellidos, clase (traslado) y usuario escolar (único).
 * Las elecciones ya hechas guardan la clase de entonces (el cupo se contó con ella). Solo la dirección.
 */
export function guardarAlumno(s: EstadoEscenaris, yo: Docente, id: string | null, d: DatosAlumno, idNuevo: string, instante: string): Resultado<{ alumno: Alumno }> {
  if (!esDireccion(yo)) return fallo(SOLO_DIRECCION);
  const l = limpiarDatosAlumno(s, d);
  if (!l.ok) return l;
  const x = l.datos;
  const previo = id ? [...s.alumnos, ...(s.bajas ?? [])].find(a => a.id === id) : undefined;
  if (id && !previo) return fallo('Alumne non trobat.');
  if (usuariosOcupados(s, previo?.id).has(x.usuario)) return fallo(`Er usatgèr «${x.usuario}» ja l’a un aute alumne.`);
  const nuevo: Alumno = { id: previo?.id ?? idNuevo, nombre: nombreCompleto(x.nombrePila, x.apellidos), claseId: x.claseId, usuario: x.usuario, nombrePila: x.nombrePila, apellidos: x.apellidos };
  const cl = clase(s, x.claseId)!;
  if (!previo) {
    const st = anotar({ ...s, alumnos: [...s.alumnos, nuevo] }, yo.nombre, 'Alumne creat', `${nuevo.nombre} · ${cl.nombre} · ${x.usuario}`, instante);
    return { ok: true, estado: st, alumno: nuevo };
  }
  const cambios: string[] = [];
  if (previo.nombre !== nuevo.nombre) cambios.push(`${previo.nombre} → ${nuevo.nombre}`);
  if (previo.claseId !== nuevo.claseId) cambios.push(`${clase(s, previo.claseId)?.nombre ?? '—'} → ${cl.nombre}`);
  if ((previo.usuario ?? '') !== nuevo.usuario) cambios.push(`usatgèr ${previo.usuario ?? '—'} → ${nuevo.usuario}`);
  const enBaja = (s.bajas ?? []).some(a => a.id === previo.id);
  const sust = (l: Alumno[]) => l.map(a => (a.id === previo.id ? nuevo : a));
  let st: EstadoEscenaris = enBaja ? { ...s, bajas: sust(s.bajas ?? []) } : { ...s, alumnos: sust(s.alumnos) };
  if (cambios.length) {
    const accion = previo.claseId !== nuevo.claseId ? 'Alumne cambiat de classa' : 'Alumne modificat';
    st = anotar(st, yo.nombre, accion, `${nuevo.nombre} · ${cambios.join(' · ')}`, instante);
  }
  return { ok: true, estado: st, alumno: nuevo };
}

/** Baja (`activo` false) o vuelta de un alumno. Sus elecciones y evaluaciones se conservan. Solo la dirección. */
export function alternarBajaAlumno(s: EstadoEscenaris, yo: Docente, id: string, activo: boolean, instante: string): Resultado {
  if (!esDireccion(yo)) return fallo(SOLO_DIRECCION);
  const bajas = s.bajas ?? [];
  const a = (activo ? bajas : s.alumnos).find(x => x.id === id);
  if (!a) return fallo(activo ? 'Aguest alumne non ei de baixa.' : 'Alumne non trobat.');
  const st = activo
    ? { ...s, alumnos: [...s.alumnos, a], bajas: bajas.filter(x => x.id !== id) }
    : { ...s, alumnos: s.alumnos.filter(x => x.id !== id), bajas: [...bajas, a] };
  return { ok: true, estado: anotar(st, yo.nombre, activo ? 'Alumne tornat d’alta' : 'Alumne de baixa', `${a.nombre} · ${clase(s, a.claseId)?.nombre ?? '—'}`, instante) };
}

/** Alumnos de baja que se pueden eliminar de una vez. */
export const MAX_ELIMINAR_ALUMNOS = 50;

/**
 * Eliminar DEFINITIVAMENTE alumnos de baja con todos sus datos (elecciones, evaluaciones con sus notas, textos,
 * informes, ajustes, sesiones, matrículas). No se puede deshacer; queda en el registro. Solo la dirección y solo
 * alumnos que hoy están de baja (un alumno activo primero se da de baja). El servidor lo repite en la base
 * (migración 0008: `alumnes.esborrant` y triggers).
 */
export function eliminarAlumnos(s: EstadoEscenaris, yo: Docente, ids: readonly string[], instante: string): Resultado<{ eliminados: Alumno[] }> {
  if (!esDireccion(yo)) return fallo(SOLO_DIRECCION);
  const unicos = [...new Set(ids)];
  if (!unicos.length) return fallo('Tria quin alumne vòs eliminar.');
  if (unicos.length > MAX_ELIMINAR_ALUMNOS) return fallo(`Coma maxim, ${MAX_ELIMINAR_ALUMNOS} alumnes de cada còp.`);
  const bajas = s.bajas ?? [];
  const eliminados: Alumno[] = [];
  for (const id of unicos) {
    const a = bajas.find(x => x.id === id);
    if (!a) return fallo(s.alumnos.some(x => x.id === id) ? 'Sonque se pòt eliminar un alumne de baixa: prumèr da-lo de baixa.' : 'Alumne non trobat.');
    eliminados.push(a);
  }
  const fuera = new Set(unicos);
  const de = <T extends { alumnoId: string }>(xs: T[]) => xs.filter(x => !fuera.has(x.alumnoId));
  let st: EstadoEscenaris = {
    ...s, bajas: bajas.filter(x => !fuera.has(x.id)),
    elecciones: de(s.elecciones), historico: de(s.historico), participaciones: de(s.participaciones),
    documentos: de(s.documentos), versiones: de(s.versiones), ajustes: de(s.ajustes),
    ...(s.plazasBajas ? { plazasBajas: de(s.plazasBajas) } : {}),
  };
  for (const a of eliminados) {
    st = anotar(st, yo.nombre, 'Alumne eliminat', `${a.nombre} · ${clase(s, a.claseId)?.nombre ?? '—'} · definitivament, damb totes es sues donades`, instante);
  }
  return { ok: true, estado: st, eliminados };
}

/* ---------------------------------------------------------------- Tutorías */

/** Tutor de una clase (o ninguno). Un docente puede ser tutor de más de una clase. Solo la dirección. */
export function asignarTutor(s: EstadoEscenaris, yo: Docente, claseId: string, docenteId: string | null, instante: string): Resultado {
  if (!esDireccion(yo)) return fallo(SOLO_DIRECCION);
  const c = clase(s, claseId);
  if (!c) return fallo('Classa non trobada.');
  if (docenteId !== null && !docente(s, docenteId)) return fallo('Docent non trobat o inactiu.');
  if (c.tutorId === docenteId) return { ok: true, estado: s };
  const st = { ...s, clases: s.clases.map(x => (x.id === claseId ? { ...x, tutorId: docenteId } : x)) };
  return { ok: true, estado: anotar(st, yo.nombre, 'Tutor assignat', `${c.nombre} · ${docenteId ? docente(s, docenteId)!.nombre : 'sense tutor'}`, instante) };
}

/* ---------------------------------------------------------------- Responsables y catálogo */

/** Lista de responsables válida: 1 o 2 docentes activos distintos (vacía = disponible, sin configurar). */
function limpiarResponsables(s: EstadoEscenaris, ids: readonly string[]): string[] | string {
  const l = [...new Set(ids.filter(Boolean))];
  if (l.length > 2) return 'Coma maxim dus responsables per etapa.';
  if (l.some(id => !docente(s, id))) return 'Docent non trobat o inactiu.';
  return l;
}

/**
 * Lleva los responsables nuevos a las evaluaciones aún abiertas (Pendent o En cors) del escenario en esa etapa,
 * en trimestres no barrados: quien las tiene que puntuar es quien ahora es responsable (baja, sustitución).
 */
function aplicarAbiertas(s: EstadoEscenaris, escenarioId: string, etapa: Etapa, ids: string[]): { estado: EstadoEscenaris; n: number } {
  if (!ids.length) return { estado: s, n: 0 };
  let n = 0;
  const participaciones = s.participaciones.map(p => {
    if (p.escenarioId !== escenarioId || (p.estado !== 'Pendent' && p.estado !== 'En cors')) return p;
    if (s.trimestres.find(t => t.id === p.trimestreId)?.cerrado) return p;
    const a = s.alumnos.find(x => x.id === p.alumnoId);
    const cl = a && clase(s, a.claseId);
    if (!cl || etapaDe(cl.nivel) !== etapa || JSON.stringify(p.responsables) === JSON.stringify(ids)) return p;
    n++;
    return { ...p, responsables: [...ids] };
  });
  return { estado: n ? { ...s, participaciones } : s, n };
}

/**
 * Responsables de un escenario en una etapa: `null` = no disponible en esa etapa; `[]` = disponible, sin
 * responsables (el enlace no crea evaluaciones hasta que los haya); 1 o 2 docentes. Con `abiertas`, también
 * pasan a las evaluaciones abiertas (las acabadas conservan quién las hizo). Solo la dirección.
 */
export function asignarResponsables(s: EstadoEscenaris, yo: Docente, escenarioId: string, etapa: Etapa, ids: readonly string[] | null, instante: string,
  op: { abiertas?: boolean } = {}): Resultado<{ actualizadas: number; enlazadas: number }> {
  if (!esDireccion(yo)) return fallo(SOLO_DIRECCION);
  const e = escenario(s, escenarioId);
  if (!e) return fallo('Scenari non trobat.');
  if (!ETAPAS.includes(etapa)) return fallo('Etapa non valida.');
  let lista: string[] | null = null;
  if (ids !== null) {
    const l = limpiarResponsables(s, ids);
    if (typeof l === 'string') return fallo(l);
    lista = l;
  }
  const responsables = { ...e.responsables };
  if (lista === null) delete responsables[etapa]; else responsables[etapa] = lista;
  let st: EstadoEscenaris = { ...s, escenarios: s.escenarios.map(x => (x.id === e.id ? { ...x, responsables } : x)) };
  const detalle = lista === null ? 'non disponible' : lista.length ? nombresDocentes(s, lista) : 'sense responsables';
  st = anotar(st, yo.nombre, 'Responsables de scenari', `${e.nombre} · ${etapa} · ${detalle}`, instante);
  let actualizadas = 0;
  if (op.abiertas && lista?.length) {
    const r = aplicarAbiertas(st, e.id, etapa, lista);
    actualizadas = r.n;
    st = r.n ? anotar(r.estado, yo.nombre, 'Responsables actualizadi', `${e.nombre} · ${etapa} · ${pl(r.n, 'avaloracion dubèrta', 'avaloracions dubèrtes')}`, instante) : st;
  }
  const en = enlazarNuevos(st, e.id, e.nombre, yo, instante);
  return { ok: true, estado: en.estado, actualizadas, enlazadas: en.enlazadas };
}

/** Con responsables nuevos, las elecciones que esperaban el enlace se enlazan ya. */
function enlazarNuevos(s: EstadoEscenaris, escenarioId: string, nombre: string, yo: Docente, instante: string) {
  const r = enlazarPendientesDe(s, escenarioId);
  return { estado: r.enlazadas ? anotar(r.estado, yo.nombre, 'Enlaç', `${nombre} · ${r.enlazadas} ${r.enlazadas === 1 ? 'avaloracion creada' : 'avaloracions creades'}`, instante) : r.estado, enlazadas: r.enlazadas };
}

export interface DatosEscenario {
  nombre: string;
  /** Frase corta para el alumnado (la tarjeta de la web de elección). */
  descripcion: string;
  espacio: string; color: string; icono: IconoEscenario; activo: boolean;
  /** Disponibilidad y responsables por etapa (etapa sin entrada = no disponible). */
  responsables: Partial<Record<Etapa, string[]>>;
}
export const MAX_FRASE_ESCENARIO = 140;
/** Colores propuestos para un escenario (se puede escribir otro). */
export const COLORES_ESCENARIO = ['#2779AE', '#527B2A', '#CB5B86', '#E0782B', '#7D5BB0', '#1A97B5', '#C42B3F', '#C48A12', '#238A52', '#3567A8', '#D4692A', '#5D6B82'];
export const esColor = (c: string) => /^#[0-9a-fA-F]{6}$/.test(c);

/**
 * Alta (`id` nulo) o cambio de un escenario: nombre único, frase para el alumnado, espacio, color, icono,
 * activo y disponibilidad + responsables por etapa. Con `abiertas`, los responsables nuevos pasan a las
 * evaluaciones abiertas. Solo la dirección.
 */
export function guardarEscenario(s: EstadoEscenaris, yo: Docente, id: string | null, d: DatosEscenario, idNuevo: string, instante: string,
  op: { abiertas?: boolean } = {}): Resultado<{ escenario: Escenario; actualizadas: number; enlazadas: number }> {
  if (!esDireccion(yo)) return fallo(SOLO_DIRECCION);
  const previo = id ? escenario(s, id) : undefined;
  if (id && !previo) return fallo('Scenari non trobat.');
  const nombre = espacios(d.nombre ?? '');
  const descripcion = espacios(d.descripcion ?? '');
  const espacio = espacios(d.espacio ?? '');
  if (!nombre) return fallo('Manque eth nòm deth scenari.');
  if (nombre.length > 40) return fallo('Eth nòm ei massa long (maxim 40).');
  if (descripcion.length > MAX_FRASE_ESCENARIO) return fallo(`Era frasa ei massa longa (maxim ${MAX_FRASE_ESCENARIO}).`);
  if (espacio.length > 60) return fallo('Er espai ei massa long.');
  if (!esColor(d.color)) return fallo('Color non valid (#RRGGBB).');
  if (!(ICONOS_ESCENARIO as readonly string[]).includes(d.icono)) return fallo('Icòna non valida.');
  if (s.escenarios.some(e => e.id !== previo?.id && norm(e.nombre) === norm(nombre))) return fallo(`Ja i a un scenari «${nombre}».`);
  const responsables: Partial<Record<Etapa, string[]>> = {};
  for (const [et, ids] of Object.entries(d.responsables ?? {}) as [Etapa, string[]][]) {
    if (!ETAPAS.includes(et)) return fallo('Etapa non valida.');
    const l = limpiarResponsables(s, ids ?? []);
    if (typeof l === 'string') return fallo(`${et}: ${l}`);
    responsables[et] = l;
  }
  const nuevo: Escenario = {
    id: previo?.id ?? idNuevo, nombre, descripcion, espacio, color: d.color.toUpperCase(), icono: d.icono, emoji: previo?.emoji ?? '',
    activo: !!d.activo, responsables, caratula: previo?.caratula ?? null,
  };
  let st: EstadoEscenaris = previo
    ? { ...s, escenarios: s.escenarios.map(e => (e.id === previo.id ? nuevo : e)) }
    : { ...s, escenarios: [...s.escenarios, nuevo].sort((a, b) => a.nombre.localeCompare(b.nombre)) };
  const etapas = ETAPAS.filter(et => responsables[et]).map(et => `${et}: ${responsables[et]!.length ? nombresDocentes(s, responsables[et]!) : 'sense responsables'}`);
  st = anotar(st, yo.nombre, previo ? 'Scenari modificat' : 'Scenari creat', `${nombre}${nuevo.activo ? '' : ' (inactiu)'} · ${etapas.join(' · ') || 'sense etapes'}`, instante);
  let actualizadas = 0;
  if (op.abiertas && previo) {
    for (const et of ETAPAS) {
      const l = responsables[et];
      if (!l?.length || JSON.stringify(l) === JSON.stringify(previo.responsables[et] ?? null)) continue;
      const r = aplicarAbiertas(st, nuevo.id, et, l);
      actualizadas += r.n;
      st = r.estado;
    }
    if (actualizadas) st = anotar(st, yo.nombre, 'Responsables actualizadi', `${nombre} · ${pl(actualizadas, 'avaloracion dubèrta', 'avaloracions dubèrtes')}`, instante);
  }
  const en = previo ? enlazarNuevos(st, nuevo.id, nombre, yo, instante) : { estado: st, enlazadas: 0 };
  return { ok: true, estado: en.estado, escenario: nuevo, actualizadas, enlazadas: en.enlazadas };
}

/* ---------------------------------------------------------------- Carátulas */

/** Tamaño máximo de una carátula guardada (la interfaz la reduce a WebP de ~300 KB, 1200 px). */
export const MAX_CARATULA = 600_000;
export const TIPOS_CARATULA = ['image/webp', 'image/jpeg', 'image/png'] as const;
export type TipoCaratula = (typeof TIPOS_CARATULA)[number];

/** Tipo real de la imagen por sus primeros bytes (nunca por lo que dice quien la sube). */
export function tipoImagen(b: Uint8Array): TipoCaratula | null {
  const ascii = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  if (b.length > 12 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'image/webp';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b[0] === 0x89 && ascii(1, 3) === 'PNG') return 'image/png';
  return null;
}
/** Carátula aceptable: imagen WebP, JPEG o PNG de verdad y como mucho `MAX_CARATULA` bytes. */
export function validarCaratula(bytes: Uint8Array, mime: string): string | null {
  if (!bytes.length) return 'Eth imatge ei vuet.';
  if (bytes.length > MAX_CARATULA) return `Eth imatge ei massa gran (maxim ${Math.round(MAX_CARATULA / 1000)} kB).`;
  const t = tipoImagen(bytes);
  if (!t) return 'Format non acceptat: WebP, JPEG o PNG.';
  if (t !== mime) return 'Eth tipe der imatge non correspon.';
  return null;
}

/** Carátula nueva (`version`) o vuelta a la ilustración (null). Solo la dirección. */
export function cambiarCaratula(s: EstadoEscenaris, yo: Docente, escenarioId: string, version: string | null, instante: string): Resultado {
  if (!esDireccion(yo)) return fallo(SOLO_DIRECCION);
  const e = escenario(s, escenarioId);
  if (!e) return fallo('Scenari non trobat.');
  const st = { ...s, escenarios: s.escenarios.map(x => (x.id === e.id ? { ...x, caratula: version } : x)) };
  return { ok: true, estado: anotar(st, yo.nombre, version ? 'Caratula pujada' : 'Caratula trèta', e.nombre, instante) };
}

/** Forma de las carátulas en toda la app (también en la web del alumnado). Solo la dirección. */
export function fijarFormaCaratula(s: EstadoEscenaris, yo: Docente, forma: FormaCaratula, instante: string): Resultado {
  if (!esDireccion(yo)) return fallo(SOLO_DIRECCION);
  if (!(FORMAS_CARATULA as readonly string[]).includes(forma)) return fallo('Forma non valida.');
  return { ok: true, estado: anotar({ ...s, config: { ...s.config, formaCaratula: forma } }, yo.nombre, 'Forma des caratules', forma, instante) };
}

/* ---------------------------------------------------------------- Cuentas del profesorado (solo administración) */

export const ROLES_DOCENTE: readonly RolDocente[] = ['mestre', 'direccio', 'admin'];
export interface DatosDocente { nombre: string; usuario: string; rol: RolDocente }

/** Datos de una cuenta del profesorado, limpios. El usuario: minúsculas, cifras, punto o guion. */
export function limpiarDocente(d: DatosDocente): { ok: true; datos: DatosDocente } | { ok: false; mensaje: string } {
  const nombre = espacios(d.nombre ?? '');
  const usuario = (d.usuario ?? '').trim().toLowerCase();
  if (!nombre) return fallo('Manque eth nòm.');
  if (nombre.length > 80) return fallo('Eth nòm ei massa long.');
  if (!/^[a-z0-9._-]{2,60}$/.test(usuario)) return fallo('Usatgèr non valid (letres, chifres, punt, guion).');
  if (!ROLES_DOCENTE.includes(d.rol)) return fallo('Ròtle non valid.');
  return { ok: true, datos: { nombre, usuario, rol: d.rol } };
}

/**
 * ¿Se puede dar de baja (o quitar la administración) a esta cuenta? No a uno mismo, no a la última
 * administración, ni a quien aún es tutor o responsable de un escenario (primero se cambia eso).
 */
export function motivoNoBaja(s: EstadoEscenaris, yo: Pick<Docente, 'id'>, id: string, admins: number, esAdmin: boolean): string | null {
  if (id === yo.id) return 'Non te pòs dar de baixa tu madeish.';
  if (esAdmin && admins <= 1) return 'Cau auer ath mens ua autra persona damb ròtle d’administracion.';
  const tutorias = s.clases.filter(c => c.tutorId === id).map(c => c.nombre);
  if (tutorias.length) return `Ei tutor de ${tutorias.join(', ')}: prumèr cambia era tutoria.`;
  const esc = s.escenarios.filter(e => Object.values(e.responsables).some(l => l?.includes(id))).map(e => e.nombre);
  if (esc.length) return `Ei responsable de ${esc.join(', ')}: prumèr cambia es responsables.`;
  return motivoNoBajaCuenta(s, id);
}
/** ¿Se puede cambiar el rol? Nadie se quita su propia administración y siempre queda alguna. */
export function motivoNoCambioRol(yo: Pick<Docente, 'id'>, id: string, rolAntes: RolDocente, rolNuevo: RolDocente, admins: number): string | null {
  if (rolAntes === 'admin' && rolNuevo !== 'admin') {
    if (id === yo.id) return 'Non te pòs trèir tu madeish eth ròtle d’administracion.';
    if (admins <= 1) return 'Cau auer ath mens ua autra persona damb ròtle d’administracion.';
  }
  return null;
}

/** Niveles por etapa (para mostrar la disponibilidad «I3–I5», «1èr–3au», «4au–6au»). */
export const NIVELES_ETAPA: Record<Etapa, Nivel[]> = Object.fromEntries(ETAPAS.map(et => [et, NIVELES.filter(n => etapaDe(n) === et)])) as Record<Etapa, Nivel[]>;
