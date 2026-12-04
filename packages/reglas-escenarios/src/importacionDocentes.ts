import { anotar, clase, docente, escenario, fallo, pl } from './base';
import { ETAPAS, esNivel, etapaDe, type Etapa } from './etapas';
import { asignarResponsables, asignarTutor, limpiarDocente, SOLO_ADMINISTRACION } from './gestion';
import { claseDeTexto, normCab, type EstadoFilaImportacion } from './importacion';
import type { Docente, EstadoEscenaris, Resultado, RolDocente } from './tipos';

/*
 * Importación del profesorado (Consòla › Professorat › «Importar», solo la administración), con el mismo camino
 * que la del alumnado: el navegador lee el Excel o el CSV, estas reglas proponen qué columna es cada dato, el
 * servidor rehace la vista previa con sus datos (usuarios y nombres de toda la base, también de cuentas de baja)
 * y la importación crea solo las filas buenas. Cada cuenta nueva recibe después su código de activación (como
 * «Nau docent»); una cuenta que ya existe no se toca. Opcionalmente, la tutoría de una clase sin tutor y la
 * responsabilidad de escenarios por etapa (sin pasar de dos responsables).
 */

export const MAX_FILAS_IMPORTACION_DOCENTES = 100;

const norm = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
const espacios = (t: string) => t.replace(/\s+/g, ' ').trim();

/* ---------------------------------------------------------------- Usuario propuesto */

const PALABRAS_TRATAMIENTO = ['mestre', 'mestra', 'senher', 'senhora'];
const palabras = (nombre: string) => nombre.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').split(/\s+/)
  .filter(x => x && !PALABRAS_TRATAMIENTO.includes(x));
/** «Mèstra Aura Sèrra» → «aura.serra» (lo que propone «Nau docent»). */
export function usuarioDocenteDe(nombre: string): string {
  const p = palabras(nombre);
  return p.length ? (p.length > 1 ? `${p[0]}.${p[1]}` : p[0]) : '';
}
/** Usuarios posibles en orden: «aura.serra», «aura.serrapont» (con segundo apellido), «aura.serra2»… «aura.serra9». */
export function candidatosUsuarioDocente(nombre: string): string[] {
  const base = usuarioDocenteDe(nombre);
  if (!base) return [];
  const p = palabras(nombre);
  const out = [base];
  if (p.length > 2) out.push(`${p[0]}.${p[1]}${p[2]}`);
  for (let i = 2; i <= 9; i++) out.push(`${base}${i}`);
  return [...new Set(out)].filter(u => /^[a-z0-9._-]{2,60}$/.test(u));
}
/** «Aura.Sèrra@escola…» → «aura.serra». */
export const normalizarUsuarioDocente = (t: string) => t.trim().split('@')[0].normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/* ---------------------------------------------------------------- Columnas */

export type CampoImportacionDocente = 'nombre' | 'apellidos' | 'apellidos2' | 'usuario' | 'rol' | 'tutoria' | 'escenarios';
export type MapeoDocentes = Partial<Record<CampoImportacionDocente, number>>;
export const CAMPOS_IMPORTACION_DOCENTES: { campo: CampoImportacionDocente; t: string; obligatorio: boolean }[] = [
  { campo: 'nombre', t: 'Nòm (o nòm complèt)', obligatorio: true },
  { campo: 'apellidos', t: 'Cognòms (o prumèr cognòm)', obligatorio: false },
  { campo: 'apellidos2', t: 'Segon cognòm', obligatorio: false },
  { campo: 'usuario', t: 'Usatgèr (o corrèu)', obligatorio: false },
  { campo: 'rol', t: 'Ròtle (mèstre, direccion, administracion)', obligatorio: false },
  { campo: 'tutoria', t: 'Tutoria (p. ex. 4au A)', obligatorio: false },
  { campo: 'escenarios', t: 'Scenaris deth quau ei responsable', obligatorio: false },
];
/*
 * Pistas por cabecera (aranés, catalán, castellano e inglés), en orden de prioridad: el usuario antes que el
 * nombre («Nom d'usuari»), el responsable de escenarios antes que la tutoría, el segundo apellido antes que «Cognoms».
 */
const PISTAS: [CampoImportacionDocente, RegExp][] = [
  ['usuario', /^(usatger|usuari|usuario|user ?name|user|login|nom d'?(usuari|usatger)|nombre de usuario|id (d'?)?usuari|id de usuario|compte|cuenta|account)/],
  ['usuario', /^(corr|correu|correo|email|e-mail|mail|adreca electronica)/],
  ['rol', /^(rotle|rol|role|carrec|cargo|perfil|permis|permisos|tipus|tipo|funcio|funcion)/],
  ['escenarios', /^(scenari|escenari|escenario|scenario|responsab|talher|taller|workshop)/],
  ['tutoria', /^(tutor|tutora|tutoria|classa|classe|clase|class|grup|grupo|grop|group|curs|curso)/],
  ['apellidos2', /^(segon cognom|segundo apellido|second surname|cognom ?2|apellido ?2|2n cognom|2o apellido|2º apellido)/],
  ['apellidos', /^(cognom|apellido|surname|last name|family name|primer cognom|primer apellido)/],
  ['nombre', /^(nom|nombre|name|first name|given name|docent|docente|mestre|mestra|maestro|maestra|professor|professora|profesor|profesora|teacher|persona)/],
];

/** Columna que parece cada dato según la cabecera. Sin cabecera reconocible, nada. */
export function sugerirMapeoDocentes(cabecera: string[]): MapeoDocentes {
  const m: MapeoDocentes = {};
  const usadas = new Set<number>();
  for (const [campo, re] of PISTAS) {
    if (m[campo] !== undefined) continue;
    const i = cabecera.findIndex((h, j) => !usadas.has(j) && re.test(normCab(h)));
    if (i >= 0) { m[campo] = i; usadas.add(i); }
  }
  return m;
}
/** ¿La primera fila parece una cabecera? (reconoce al menos el nombre). */
export const pareceCabeceraDocentes = (fila: string[]) => sugerirMapeoDocentes(fila).nombre !== undefined;
/** Sin cabecera: nombre, apellidos, usuario, rol, tutoría y escenarios, en ese orden (lo que dice el ejemplo). */
export function mapeoDocentesSinCabecera(columnas: number): MapeoDocentes {
  const orden: CampoImportacionDocente[] = ['nombre', 'apellidos', 'usuario', 'rol', 'tutoria', 'escenarios'];
  return Object.fromEntries(orden.slice(0, Math.max(1, columnas)).map((c, i) => [c, i]));
}

/** Una fila con sus datos (lo que la interfaz manda al servidor). */
export interface EntradaDocente { nombre: string; apellidos: string; usuario: string; rol: string; tutoria: string; escenarios: string }
export function entradasDocentesConMapeo(filas: string[][], m: MapeoDocentes): EntradaDocente[] {
  const c = (f: string[], k: CampoImportacionDocente) => (m[k] === undefined ? '' : (f[m[k]!] ?? '').trim());
  return filas.map(f => ({
    nombre: c(f, 'nombre'), apellidos: [c(f, 'apellidos'), c(f, 'apellidos2')].filter(Boolean).join(' '), usuario: c(f, 'usuario'),
    rol: c(f, 'rol'), tutoria: c(f, 'tutoria'), escenarios: c(f, 'escenarios'),
  }));
}

/* ---------------------------------------------------------------- Rol, etapa y escenarios escritos a mano */

/** «Mestra», «maestro», «profesora», «Direcció», «jefa de estudios», «Administrador»… → rol; vacío = mestre; null si no se reconoce. */
export function rolDeTexto(t: string): RolDocente | null {
  const n = norm(t).replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n) return 'mestre';
  if (/^(admin|administra)/.test(n)) return 'admin';
  if (/^(direc|cap d'? ?estudis|jef[ae] de estudios|secretari|head|principal|equip directiu|equipo directivo)/.test(n)) return 'direccio';
  if (/^(mestr|maestr|profes|docent|teacher|tutor|especialista|ensenyant|educador)/.test(n)) return 'mestre';
  return null;
}

/** «Cicle superior», «CS», «4au–6au», «Ciclo inicial», «Infantil», «I3-I5», «5au» → etapa; undefined si no se reconoce. */
export function etapaDeTexto(t: string): Etapa | undefined {
  const n = norm(t);
  const c = n.replace(/[^a-z0-9]/g, '');
  if (!c) return undefined;
  const directa = ETAPAS.find(e => norm(e).replace(/[^a-z0-9]/g, '') === c);
  if (directa) return directa;
  if (c.startsWith('infantil') || c.startsWith('educacioinfantil') || ['ei', 'inf', 'i3i5', 'p3p5', 'i3ai5', 'p3ap5'].includes(c)) return 'Infantila';
  if (c.includes('inicia') || c === 'ci' || /^1(er|r|o)?a?3(au|r|er|e|o)?$/.test(c)) return 'Cicle iniciau';
  if (c.includes('superior') || c === 'cs' || /^4(au|t|o)?a?6(au|e|o)?$/.test(c)) return 'Cicle superior';
  const nivel = /^(i|p)?(\d)(er|r|au|t|n|e|o)?$/.exec(c);
  if (nivel) {
    const k = Number(nivel[2]);
    const nv = nivel[1] ? `I${k}` : k === 1 ? '1èr' : `${k}au`;
    if (esNivel(nv)) return etapaDe(nv);
  }
  return undefined;
}

export interface Responsabilidad { escenarioId: string; escenario: string; etapa: Etapa }

/**
 * «Codina (Cicle superior); Teatre · Infantila» → escenarios y etapas. Sin etapa, vale la única en la que el
 * escenario está disponible; si hay más de una, hay que escribirla.
 */
export function responsabilidadesDeTexto(s: EstadoEscenaris, texto: string): { ok: true; lista: Responsabilidad[] } | { ok: false; mensaje: string } {
  const lista: Responsabilidad[] = [];
  for (const trozo of texto.split(/[;\n]+/).map(x => x.trim()).filter(Boolean)) {
    const t = norm(trozo);
    const e = [...s.escenarios].sort((a, b) => b.nombre.length - a.nombre.length).find(x => t.startsWith(norm(x.nombre)));
    if (!e) return fallo(`Scenari «${trozo}» desconeishut.`);
    const resto = t.slice(norm(e.nombre).length).replace(/^[\s()[\]·:,/–—-]+|[\s()[\]·:,/–—-]+$/g, '');
    let etapa: Etapa | undefined;
    if (resto) {
      etapa = etapaDeTexto(resto);
      if (!etapa) return fallo(`${e.nombre}: etapa «${resto}» desconeishuda (Infantila, Cicle iniciau o Cicle superior).`);
    } else {
      const disponibles = ETAPAS.filter(et => e.responsables[et] !== undefined);
      if (disponibles.length !== 1) return fallo(`${e.nombre}: cau indicar era etapa (p. ex. «${e.nombre} (Cicle superior)»).`);
      etapa = disponibles[0];
    }
    if (!lista.some(x => x.escenarioId === e.id && x.etapa === etapa)) lista.push({ escenarioId: e.id, escenario: e.nombre, etapa });
  }
  return { ok: true, lista };
}

/* ---------------------------------------------------------------- Vista previa e importación */

export interface FilaPreviaDocente {
  /** Número de fila en el fichero (1 = primera fila de datos). */
  n: number;
  nombre: string; usuario: string;
  /** El usuario lo ha propuesto la app (la celda venía vacía). */
  usuarioSugerido: boolean;
  rol: RolDocente;
  /** Tutorías y responsabilidades que se asignarán (las que no se pueden quedan en `avisos`). */
  tutorias: { claseId: string; clase: string }[];
  responsabilidades: Responsabilidad[];
  estado: EstadoFilaImportacion; mensaje: string;
  /** Lo que no se hará aunque la fila se importe (clase con tutor, escenario con dos responsables…). */
  avisos: string[];
}

export interface DatosServidorDocentes {
  /** Usuario ya usado en la base (también cuentas de baja). */
  ocupado?: (u: string) => boolean;
  /** Ya hay una cuenta con este nombre (también de baja). */
  nombreExiste?: (nombre: string) => boolean;
}

/**
 * Vista previa: por fila, «crear», «existent» (el usuario ya existe o, sin usuario, ya hay un docente con ese
 * nombre: no se toca), «repetit» (mismo usuario o nombre que otra fila) o «error» (falta el nombre, rol, clase o
 * escenario desconocido, usuario no válido). Sin usuario, propone uno libre como «Nau docent».
 */
export function previaImportacionDocentes(s: EstadoEscenaris, entradas: readonly EntradaDocente[], op: DatosServidorDocentes = {}): FilaPreviaDocente[] {
  const ocupado = op.ocupado ?? (() => false);
  const nombresEstado = new Set(s.docentes.map(d => norm(d.nombre)));
  const nombreExiste = (n: string) => nombresEstado.has(norm(n)) || (op.nombreExiste?.(n) ?? false);
  const delFichero = new Set(entradas.map(e => normalizarUsuarioDocente(e.usuario)).filter(Boolean));
  const usuarios = new Map<string, number>();
  const nombres = new Map<string, number>();
  const tutoriasFichero = new Map<string, number>();
  const ocupacion = new Map<string, number>();
  const plazasResp = (escenarioId: string, etapa: Etapa) => {
    const k = `${escenarioId}|${etapa}`;
    return (escenario(s, escenarioId)?.responsables[etapa]?.length ?? 0) + (ocupacion.get(k) ?? 0);
  };
  return entradas.map((e, i): FilaPreviaDocente => {
    const n = i + 1;
    const nombre = espacios(`${e.nombre} ${e.apellidos}`);
    const usuarioFichero = normalizarUsuarioDocente(e.usuario);
    const rol = rolDeTexto(e.rol);
    const base = { n, nombre, usuario: usuarioFichero, usuarioSugerido: false, rol: rol ?? 'mestre' as RolDocente, tutorias: [], responsabilidades: [], avisos: [] };
    const fila = (estado: EstadoFilaImportacion, mensaje: string): FilaPreviaDocente => ({ ...base, estado, mensaje });
    if (!nombre) return fila('error', 'Manque eth nòm.');
    // Ya existe: por usuario (si viene) o, sin usuario, por nombre. No se cambia nada.
    if (usuarioFichero && ocupado(usuarioFichero)) return fila('existent', `Er usatgèr «${usuarioFichero}» ja existís: non se cambie arren.`);
    if (!usuarioFichero && nombreExiste(nombre)) return fila('existent', 'Ja i a un docent damb aguest nòm: non se cambie arren.');
    const previaUsuario = usuarioFichero ? usuarios.get(usuarioFichero) : undefined;
    if (previaUsuario) return fila('repetit', `Madeish usatgèr qu’ena fila ${previaUsuario}.`);
    const previaNombre = nombres.get(norm(nombre));
    if (previaNombre) return fila('repetit', `Madeish docent qu’ena fila ${previaNombre}.`);
    if (!rol) return fila('error', `Ròtle «${e.rol.trim()}» desconeishut (mèstre, direccion o administracion).`);
    let usuario = usuarioFichero;
    let usuarioSugerido = false;
    if (!usuario) {
      usuario = candidatosUsuarioDocente(nombre).find(u => !ocupado(u) && !delFichero.has(u) && !usuarios.has(u)) ?? '';
      usuarioSugerido = true;
      if (!usuario) return fila('error', 'Non se pòt prepausar cap d’usatgèr: escriu-lo.');
    }
    const l = limpiarDocente({ nombre, usuario, rol });
    if (!l.ok) return { ...fila('error', l.mensaje), usuario, usuarioSugerido };
    // Tutorías: «4au A» (o varias, separadas por «;» o «,»). Clase con tutor → aviso, no se cambia.
    const tutorias: FilaPreviaDocente['tutorias'] = [];
    const avisos: string[] = [];
    for (const t of e.tutoria.split(/[;,\n]+/).map(x => x.trim()).filter(Boolean)) {
      const c = claseDeTexto(s.clases, t);
      if (!c) return { ...fila('error', `Classa «${t}» desconeishuda.`), usuario, usuarioSugerido };
      const otra = tutoriasFichero.get(c.id);
      if (otra) avisos.push(`${c.nombre}: ja ei tutoria dera fila ${otra}; non se l’assigne.`);
      else if (c.tutorId) avisos.push(`${c.nombre} ja a tutor (${docente(s, c.tutorId)?.nombre ?? 'un aute docent'}): non se cambie.`);
      else if (!tutorias.some(x => x.claseId === c.id)) tutorias.push({ claseId: c.id, clase: c.nombre });
    }
    const r = responsabilidadesDeTexto(s, e.escenarios);
    if (!r.ok) return { ...fila('error', r.mensaje), usuario, usuarioSugerido };
    const responsabilidades: Responsabilidad[] = [];
    for (const x of r.lista) {
      if (plazasResp(x.escenarioId, x.etapa) >= 2) avisos.push(`${x.escenario} (${x.etapa}) ja a dus responsables: non s’i ajuste.`);
      else responsabilidades.push(x);
    }
    // Todo bien: la fila reserva su usuario, su nombre, sus tutorías y sus plazas de responsable.
    usuarios.set(usuario, n);
    nombres.set(norm(nombre), n);
    for (const t of tutorias) tutoriasFichero.set(t.claseId, n);
    for (const x of responsabilidades) ocupacion.set(`${x.escenarioId}|${x.etapa}`, (ocupacion.get(`${x.escenarioId}|${x.etapa}`) ?? 0) + 1);
    return {
      ...base, usuario, usuarioSugerido, tutorias, responsabilidades, avisos, estado: 'crear',
      mensaje: usuarioSugerido ? 'Usatgèr prepausat.' : '',
    };
  });
}

/** Cuenta de filas por estado (resumen de la vista previa). */
export function resumenPreviaDocentes(f: readonly FilaPreviaDocente[]): Record<EstadoFilaImportacion, number> {
  const r: Record<EstadoFilaImportacion, number> = { crear: 0, existent: 0, repetit: 0, error: 0 };
  for (const x of f) r[x.estado]++;
  return r;
}

export interface DocenteImportado extends Docente { usuario: string }

/**
 * Importa las filas «crear» (las demás se saltan): las cuentas (sin acceso hasta su código de activación), las
 * tutorías de clases aún sin tutor y las responsabilidades que caben (máximo dos por escenario y etapa; si el
 * escenario no estaba disponible en la etapa, pasa a estarlo). Todo queda en el registro. Solo la administración.
 */
export function importarDocentes(s: EstadoEscenaris, yo: Docente, previa: readonly FilaPreviaDocente[], ids: () => string, instante: string):
Resultado<{ creados: DocenteImportado[]; tutorias: number; responsabilidades: number }> {
  if (yo.rol !== 'admin') return fallo(SOLO_ADMINISTRACION);
  const filas = previa.filter(f => f.estado === 'crear');
  if (filas.length > MAX_FILAS_IMPORTACION_DOCENTES) return fallo(`Massa files (maxim ${MAX_FILAS_IMPORTACION_DOCENTES}).`);
  if (!filas.length) return fallo('Non i a cap de fila entà importar.');
  if (new Set(filas.map(f => f.usuario)).size !== filas.length) return fallo('I a usatgèrs repetits.');
  const creados: DocenteImportado[] = [];
  let st = s;
  for (const f of filas) {
    const l = limpiarDocente({ nombre: f.nombre, usuario: f.usuario, rol: f.rol });
    if (!l.ok) return fallo(`Fila ${f.n}: ${l.mensaje}`);
    const d: DocenteImportado = { id: ids(), nombre: l.datos.nombre, rol: l.datos.rol, usuario: l.datos.usuario };
    creados.push(d);
    st = anotar({ ...st, docentes: [...st.docentes, { id: d.id, nombre: d.nombre, rol: d.rol }] }, yo.nombre, 'Docent creat',
      `${d.nombre} · ${d.usuario} · ${d.rol} (importacion)`, instante);
  }
  let tutorias = 0;
  let responsabilidades = 0;
  filas.forEach((f, i) => {
    const d = creados[i];
    for (const t of f.tutorias) {
      // Solo clases que siguen sin tutor (la vista previa ya lo miró; aquí, con el estado del momento).
      if (clase(st, t.claseId)?.tutorId !== null) continue;
      const r = asignarTutor(st, yo, t.claseId, d.id, instante);
      if (r.ok) { st = r.estado; tutorias++; }
    }
    for (const x of f.responsabilidades) {
      const actuales = escenario(st, x.escenarioId)?.responsables[x.etapa] ?? [];
      if (actuales.length >= 2 || actuales.includes(d.id)) continue;
      const r = asignarResponsables(st, yo, x.escenarioId, x.etapa, [...actuales, d.id], instante);
      if (r.ok) { st = r.estado; responsabilidades++; }
    }
  });
  const saltadas = previa.length - filas.length;
  st = anotar(st, yo.nombre, 'Professorat importat',
    `${pl(creados.length, 'docent nau', 'docents naui')}${tutorias ? ` · ${pl(tutorias, 'tutoria', 'tutories')}` : ''}${responsabilidades ? ` · ${pl(responsabilidades, 'responsabilitat', 'responsabilitats')}` : ''}${saltadas ? ` · ${pl(saltadas, 'fila sautada', 'files sautades')}` : ''}`, instante);
  return { ok: true, estado: st, creados, tutorias, responsabilidades };
}
