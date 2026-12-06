/*
 * Reglas de «Evidéncies d’aprenentatge» (ADR 0023): qué pide cada tipo de ficha, validación, ruta de Drive, nombre
 * del PDF y texto del correo. Puras y sin reloj (la fecha de hoy llega como parámetro).
 *
 * Este fichero NO importa nada: `apps/evidencias/scripts/construir.ts` lo convierte en `ReglasEvidencias` (un
 * objeto global) para el servidor de Apps Script (`Regles.js`) y para la página (`ReglesPagina.html`). Así cliente y
 * servidor validan con el mismo código, y el servidor siempre valida.
 */

export const DOMINIO = 'escolagarona.com';
export const CURSOS = ['4au', '5au', '6au'] as const;
export const CARPETA_RAIZ = "Evidéncies d’aprenentatge";

/** Límites (bytes). La foto va dentro del PDF; el audio se guarda aparte en Drive. */
export const LIMITES = { pdf: 8_000_000, audio: 15_000_000, enviosPorHora: 20 };
export const MAX_TEXTO = 90;
export const MAX_AREA = 380;

export const ESCENARIOS = ['Miyamoto', 'Julia Otero', 'Arzak', 'Elisabetta Dami', 'Marie Curie', 'Coco Chanel', 'Pablo Picasso', 'Aula Gaudí', 'Shakespeare', 'Gutenberg'];
export const LENGUAS = ['Aranés', 'Catalan', 'Castelhan', 'Anglés', 'Francés'];
export const ASPECTOS_LENGUA = ['Ortografia', 'Expression escrita', 'Expression orau', 'Comprenença lectora', 'Comprenença orau'];
export const MODOS = ['Individuau', 'En parelha', 'En grop'];

export type TipoCampo = 'texto' | 'numero' | 'area' | 'opcion' | 'multi' | 'estrellas' | 'foto' | 'audio';

export interface Campo {
  id: string;
  k: TipoCampo;
  /** Etiqueta en aranés. */
  l: string;
  opcional?: boolean;
  max?: number;
  ayuda?: string;
  opciones?: string[];
  /** Solo se pide si `campo` tiene valor y es distinto de `distintoDe`. */
  cuando?: { campo: string; distintoDe: string };
}

export interface Tipo {
  id: string;
  nombre: string;
  /** Título de la ficha. */
  titulo: string;
  /** Documento del centro donde va la evidencia. */
  documento: "Carpeta d’aprenentatge" | 'Itinerari personalizat';
  trabajo: Campo[];
  reflexiones: Campo[];
}

const CA = "Carpeta d’aprenentatge";
const IP = 'Itinerari personalizat';
const FOTO: Campo = { id: 'foto', k: 'foto', l: 'Fòto deth tòn trabalh' };
const FOTO_OPCIONAL: Campo = { ...FOTO, opcional: true };
const ESTRELLAS: Campo = { id: 'stars', k: 'estrellas', l: 'Grad de satisfaccion' };
const ERROR_OPCIONAL: Campo = { id: 'err', k: 'area', l: 'Qué è aprés d’un error?', opcional: true };
const EN_EQUIPO = { campo: 'mode', distintoDe: 'Individuau' };

export const TIPOS: Tipo[] = [
  {
    id: 'projecte', nombre: 'Projècte', titulo: 'Projècte', documento: CA,
    trabajo: [
      { id: 'tit', k: 'texto', l: 'Nòm deth projècte', ayuda: "Exemple: Projècte dera Val d’Aran", max: 70 },
      { id: 'n', k: 'numero', l: 'Numèro de ficha', ayuda: 'Pòs hèr ua ficha naua cada còp qu’aprenes quauquarren nau.' },
      { id: 'mode', k: 'opcion', l: 'Com trabalhes?', opciones: MODOS },
      { id: 'comp', k: 'texto', l: 'Es tòns companhs', max: 90, cuando: EN_EQUIPO },
      FOTO,
    ],
    reflexiones: [
      { id: 'saber', k: 'area', l: 'Qué volem saber?' },
      { id: 'fet', k: 'area', l: 'Qué è hèt?' },
      { id: 'apres', k: 'area', l: 'Qué è aprés?' },
      { id: 'coop', k: 'area', l: 'Com auem trabalhat amassa?', cuando: EN_EQUIPO },
      { id: 'ara', k: 'area', l: 'E ara, qué voi saber?' },
      ESTRELLAS,
    ],
  },
  {
    id: 'scenaris', nombre: 'Scenaris', titulo: 'Scenaris', documento: IP,
    trabajo: [
      { id: 'sc', k: 'opcion', l: 'Scenari', opciones: ESCENARIOS },
      { id: 'act', k: 'texto', l: 'Activitat elaborada' },
      FOTO,
    ],
    reflexiones: [
      { id: 'q1', k: 'area', l: 'Com m’è organizat?' },
      { id: 'q2', k: 'area', l: 'Qué m’a costat mès pendent eth procès d’elaboracion?' },
      { id: 'q3', k: 'area', l: 'Qué m’a costat mens pendent eth procès d’elaboracion?' },
      { id: 'q4', k: 'area', l: 'Ès orgulhós o orgulhosa dera tua creacion finau? Per qué?' },
      ERROR_OPCIONAL,
      ESTRELLAS,
    ],
  },
  {
    id: 'prepauses', nombre: 'Prepauses scientifiques', titulo: 'Prepausa scientifica', documento: CA,
    trabajo: [
      { id: 'ci', k: 'texto', l: 'Centre d’interès', max: 70 },
      { id: 'prob', k: 'area', l: 'Era situacion problèma', ayuda: 'Quin problèma auíem de resòlver o a quina pregunta auíem de respóner?', max: 260 },
      FOTO,
    ],
    reflexiones: [
      { id: 'abans', k: 'area', l: 'Qué sabia abans?' },
      { id: 'fet', k: 'area', l: 'Qué è hèt entà trobar era solucion?', ayuda: 'Pensa ena caisha d’aprenentatge e enes activitats que as hèt.' },
      { id: 'apres', k: 'area', l: 'Qué è aprés?' },
      { id: 'servis', k: 'area', l: 'Entà qué me servís çò qu’è aprés?' },
      ERROR_OPCIONAL,
      ESTRELLAS,
    ],
  },
  {
    id: 'experts', nombre: 'Expèrts en lengües', titulo: 'Expèrts en lengües', documento: IP,
    trabajo: [
      { id: 'lang', k: 'opcion', l: 'Lengua', opciones: LENGUAS },
      { id: 'area', k: 'multi', l: 'Qué as trabalhat?', ayuda: 'Pòs triar mès d’ua opcion.', opciones: ASPECTOS_LENGUA },
      { id: 'tit', k: 'texto', l: 'Títol deth trabalh' },
      FOTO_OPCIONAL,
      { id: 'audio', k: 'audio', l: 'Àudio', opcional: true },
    ],
    reflexiones: [
      { id: 'fet', k: 'area', l: 'Qué è hèt?' },
      { id: 'voc', k: 'area', l: 'Paraules o expressions naues qu’è aprés', ayuda: 'Separa-les damb comes.', max: 200 },
      { id: 'cost', k: 'area', l: 'Qué m’a costat mès?' },
      { id: 'milh', k: 'area', l: 'Com ac poiria milhorar?' },
      ESTRELLAS,
    ],
  },
];

/** Lo que envía la página. `v` son los valores de los campos (multi: valores unidos con «|»). */
export interface Ficha {
  tipo: string;
  nom: string;
  curs: string;
  /** Fecha ISO `aaaa-mm-dd`. */
  data: string;
  /** Correo del maestro (opcional). */
  prof: string;
  v: Record<string, string>;
  /** Lleva foto (dentro del PDF). */
  foto: boolean;
  /** Lleva audio (archivo aparte en Drive). */
  audio: boolean;
}

export type Errores = Record<string, string>;

export const tipoDe = (id: string): Tipo | undefined => TIPOS.find((t) => t.id === id);

export function campoActivo(c: Campo, v: Record<string, string>): boolean {
  if (!c.cuando) return true;
  const x = (v[c.cuando.campo] ?? '').trim();
  return x !== '' && x !== c.cuando.distintoDe;
}

/** Campos que se piden en el paso 2 (trabajo) o 3 (reflexiones) con los valores actuales. */
export function camposActivos(t: Tipo, paso: 2 | 3, v: Record<string, string>): Campo[] {
  return (paso === 2 ? t.trabajo : t.reflexiones).filter((c) => campoActivo(c, v));
}

// oxlint-disable-next-line no-control-regex -- se quitan a propósito
const limpiarLinea = (s: unknown): string => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
// oxlint-disable-next-line no-control-regex -- se quitan a propósito
const limpiarArea = (s: unknown): string => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

/**
 * Deja solo lo que el tipo pide (campos activos), sin espacios sobrantes ni caracteres de control. El servidor
 * valida y guarda siempre la ficha normalizada, nunca lo que llega tal cual.
 */
export function normalizarFicha(f: Partial<Ficha> & { v?: Record<string, unknown> }): Ficha {
  const t = tipoDe(String(f.tipo ?? ''));
  const crudo = f.v && typeof f.v === 'object' ? f.v : {};
  const v: Record<string, string> = {};
  if (t) {
    const base: Record<string, string> = {};
    for (const c of [...t.trabajo, ...t.reflexiones]) base[c.id] = c.k === 'area' ? limpiarArea(crudo[c.id]) : limpiarLinea(crudo[c.id]);
    for (const c of [...t.trabajo, ...t.reflexiones]) {
      if (c.k === 'foto' || c.k === 'audio' || !campoActivo(c, base)) continue;
      v[c.id] = base[c.id];
    }
  }
  const tieneAudio = !!t && t.trabajo.some((c) => c.k === 'audio') && f.audio === true;
  return {
    tipo: t ? t.id : String(f.tipo ?? ''),
    nom: limpiarLinea(f.nom),
    curs: limpiarLinea(f.curs),
    data: limpiarLinea(f.data),
    prof: limpiarLinea(f.prof).toLowerCase(),
    v,
    foto: f.foto === true,
    audio: tieneAudio,
  };
}

export function correoValido(correo: string, dominio = DOMINIO): boolean {
  const m = /^[a-z0-9._%+-]+@([a-z0-9.-]+)$/i.exec(correo.trim());
  return !!m && m[1].toLowerCase() === dominio.toLowerCase();
}

const FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;
const diasDesdeEpoca = (iso: string): number => {
  const m = FECHA.exec(iso);
  if (!m) return NaN;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(t);
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? t / 86_400_000 : NaN;
};

/** Curso escolar de una fecha: de agosto a julio. `2026-12-06` → `2026-27`. */
export function cursoEscolar(iso: string): string {
  const m = FECHA.exec(iso);
  if (!m) return '';
  const a = +m[2] >= 8 ? +m[1] : +m[1] - 1;
  return `${a}-${String(a + 1).slice(2)}`;
}

export const MSG = {
  tipo: 'Tria un tipe de trabalh.',
  nom: 'Escriu eth nòm e es cognòms.',
  curs: 'Tria eth tòn cors.',
  data: 'Era data non ei corrècta.',
  prof: 'Eth correu deth mèstre o dera mèstra a d’èster dera escòla.',
  texto: 'Escriu-ac.',
  area: 'Respon ad aguesta pregunta.',
  opcion: 'Tria ua opcion.',
  massaLong: 'Eth tèxte ei massa long.',
  numero: 'Escriu un nombre.',
  foto: 'Ahig ua fòto deth tòn trabalh.',
};

/**
 * Valida la ficha ya normalizada. `hoy` en ISO (fecha local del centro). Devuelve un error por campo (clave = id del
 * campo, o `tipo`, `nom`, `curs`, `data`, `prof`, `foto`); vacío si está bien.
 */
export function validarFicha(f: Ficha, ctx: { hoy: string; dominio?: string }): Errores {
  const e: Errores = {};
  const t = tipoDe(f.tipo);
  if (!t) return { tipo: MSG.tipo };
  if (f.nom.split(' ').filter(Boolean).length < 2 || f.nom.length > 60) e.nom = MSG.nom;
  if (!(CURSOS as readonly string[]).includes(f.curs)) e.curs = MSG.curs;
  const d = diasDesdeEpoca(f.data), hoy = diasDesdeEpoca(ctx.hoy);
  if (!Number.isFinite(d) || !Number.isFinite(hoy) || d > hoy + 1 || d < hoy - 366) e.data = MSG.data;
  if (f.prof && !correoValido(f.prof, ctx.dominio)) e.prof = MSG.prof;
  for (const c of [...t.trabajo, ...t.reflexiones]) {
    if (!campoActivo(c, f.v)) continue;
    const x = f.v[c.id] ?? '';
    if (c.k === 'foto') { if (!c.opcional && !f.foto) e.foto = MSG.foto; continue; }
    if (c.k === 'audio') continue;
    if (x === '') { if (!c.opcional) e[c.id] = c.k === 'area' ? MSG.area : c.k === 'texto' || c.k === 'numero' ? MSG.texto : MSG.opcion; continue; }
    if (c.k === 'texto' && x.length > (c.max ?? MAX_TEXTO)) e[c.id] = MSG.massaLong;
    else if (c.k === 'area' && (x.length > (c.max ?? MAX_AREA))) e[c.id] = MSG.massaLong;
    else if (c.k === 'area' && x.length < 3 && !c.opcional) e[c.id] = MSG.area;
    else if (c.k === 'numero' && !/^[1-9]\d{0,2}$/.test(x)) e[c.id] = MSG.numero;
    else if (c.k === 'opcion' && !(c.opciones ?? []).includes(x)) e[c.id] = MSG.opcion;
    else if (c.k === 'multi') {
      const xs = x.split('|');
      if (new Set(xs).size !== xs.length || xs.some((y) => !(c.opciones ?? []).includes(y))) e[c.id] = MSG.opcion;
    } else if (c.k === 'estrellas' && !/^[1-5]$/.test(x)) e[c.id] = MSG.opcion;
  }
  return e;
}

/** Ids de los errores que corresponden a un paso de la página (0 tipo, 1 quién eres, 2 trabajo, 3 reflexiones). */
export function idsDelPaso(f: Ficha, paso: 0 | 1 | 2 | 3): string[] {
  if (paso === 0) return ['tipo'];
  if (paso === 1) return ['nom', 'curs', 'data', 'prof'];
  const t = tipoDe(f.tipo);
  return t ? (paso === 2 ? t.trabajo : t.reflexiones).map((c) => c.id) : [];
}

const sinAcentos = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const trozo = (s: string): string => sinAcentos(s).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Nombre del PDF: `Scenaris-Aina-Serra-Bonet-2026-12-06.pdf` (projècte: con el número de ficha). */
export function nombreArchivo(f: Ficha, extension = 'pdf'): string {
  const t = tipoDe(f.tipo);
  const partes = [t ? t.nombre : f.tipo, f.tipo === 'projecte' ? `${f.v.tit ?? ''} ${f.v.n ?? ''}` : '', f.nom, f.data];
  return `${partes.map(trozo).filter(Boolean).join('-')}.${extension}`;
}

/** Nombre de la carpeta del alumno: su nombre sin barras ni caracteres raros. */
export const nombreCarpetaAlumno = (nom: string): string => limpiarLinea(String(nom ?? '').replace(/[\\/:*?"<>|#]/g, ' ')).slice(0, 60);

/** Carpetas bajo la raíz: curso escolar › curso › alumno. */
export function rutaCarpeta(f: Ficha): string[] {
  return [cursoEscolar(f.data), f.curs, nombreCarpetaAlumno(f.nom)];
}

/** Límite de envíos por persona: marcas de tiempo (ms) de la última hora. Devuelve las marcas nuevas o null si se pasa. */
export function anotarEnvio(marcas: number[], ahora: number, max = LIMITES.enviosPorHora): number[] | null {
  const recientes = marcas.filter((m) => Number.isFinite(m) && m > ahora - 3_600_000 && m <= ahora);
  if (recientes.length >= max) return null;
  return [...recientes, ahora];
}

/** Tipos MIME de audio aceptados (los de grabadoras de móvil y ordenador). */
export function audioAceptado(mime: string, bytes: number): boolean {
  return /^audio\/(mpeg|mp3|mp4|x-m4a|m4a|aac|wav|x-wav|wave|webm|ogg|3gpp|amr)$/i.test(mime) && bytes > 0 && bytes <= LIMITES.audio;
}

export function extensionAudio(mime: string): string {
  const m = mime.toLowerCase();
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  if (m.includes('mp4') || m.includes('m4a') || m.includes('aac')) return 'm4a';
  if (m.includes('wav')) return 'wav';
  if (m.includes('webm')) return 'webm';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('3gpp')) return '3gp';
  return 'amr';
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

export function asuntoCorreo(f: Ficha): string {
  const t = tipoDe(f.tipo);
  return `Evidéncia d’aprenentatge · ${t ? t.nombre : ''} · ${f.nom}`;
}

/** Cuerpo HTML del correo (el PDF va adjunto; la carpeta de Drive es del centro y el alumno no la ve). */
export function cuerpoCorreo(f: Ficha, enlaces: { audio?: string } = {}): string {
  const t = tipoDe(f.tipo);
  const [d, m, a] = [f.data.slice(8, 10), f.data.slice(5, 7), f.data.slice(0, 4)];
  const linea = (s: string) => `<p style="margin:0 0 10px">${s}</p>`;
  return [
    linea(`Bon dia, ${esc(f.nom.split(' ')[0] ?? '')},`),
    linea(`Aciu as era tua evidéncia de <b>${esc(t ? t.nombre : '')}</b> (${esc(t ? t.documento : '')}) deth ${d}/${m}/${a}. T’enviam era ficha en PDF coma archiu adjunt. Tanben ei sauvada en dossièr dera escòla.`),
    enlaces.audio ? linea(`<a href="${esc(enlaces.audio)}">Escota er àudio</a>.`) : '',
    linea('Escòla Garona'),
  ].join('');
}
