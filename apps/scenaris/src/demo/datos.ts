import { NIVELES, type Nivel } from '@garona/reglas-escenarios';

/* Datos FICTICIOS para la demo. Ningún nombre corresponde a una persona real. */

export interface Clase { id: string; nombre: string; nivel: Nivel; grupo: string; tutorId: string | null }
export interface Alumno {
  id: string; nombre: string; claseId: string;
  /** Usuario del correo escolar (la parte antes de @), inventado: inicial + apellido + año. */
  usuario: string;
}
export interface Docente { id: string; nombre: string; rol: 'tutor' | 'mestre' | 'admin' }
export interface Escenario {
  id: string; nombre: string; color: string; emoji: string;
  descripcion: string; espacio: string;
  /** Docentes responsables de evaluarlo (1 o 2), por etapa. */
  responsables: string[];
}
export interface Trimestre {
  id: string; nombre: string; numero: 1 | 2 | 3; cerrado: boolean;
  /** 1.º y 3.º: rúbrica; 2.º: texto cualitativo compartido. */
  modo: 'rubrica' | 'escrita';
}
export interface TurnoDemo {
  id: string; trimestreId: string; numero: number; nombre: string;
  abierto: boolean; niveles: Nivel[]; escenarios: string[];
}
export interface Eleccion {
  id: string; alumnoId: string; trimestreId: string; turno: number;
  escenarioId: string | null; origen: 'Alumne' | 'Mèstre'; estado: 'Enregistrada' | 'Enlaçada' | 'ABSENT';
  excepcion?: { tipo: 'cuarta' | 'administracion'; motivo?: string; por: string };
}
/** Escenarios hechos en cursos anteriores (para «JA REALIZAT»). */
export interface Historico { alumnoId: string; escenarioId: string; curso: string }

export interface Indicador { id: string; codigo: string; texto: string; bloque: string; bloqueTitulo: string; area: string; areaTitulo: string }
export type EstadoParticipacion = 'Pendent' | 'En cors' | 'Acabada' | 'ABSENT';
export interface Participacion {
  id: string; alumnoId: string; trimestreId: string; turno: number; escenarioId: string;
  responsables: string[]; estado: EstadoParticipacion;
  /** Estado antes de marcar «ABSENT» (abséncia), para poder deshacer. */
  estadoAnterior?: EstadoParticipacion;
  /** indicadorId → 1..4 o 'NO' (Non avalorat) */
  notas: Record<string, number | 'NO'>;
}
export interface Ajuste { alumnoId: string; trimestreId: string; objetivo: string; valor: number; motivo: string; autor: string; calculada: number | null }
export interface Registro { at: string; quien: string; accion: string; detalle: string }

/** 2.º trimestre: una versión guardada del documento compartido (`Fragment Versions`). */
export interface VersionTexto {
  id: string; alumnoId: string; trimestreId: string; turno: number;
  autorId: string; texto: string; at: string;
  /** Revisión del documento que crea este guardado (1, 2, 3…). */
  revision: number;
}
export type EstadoInforme = 'Pendent' | 'En cors' | 'Entà revisar' | 'Validat';
/** 2.º trimestre: el documento único por alumno y trimestre (`Term Reports.familyText`). */
export interface DocumentoTexto {
  alumnoId: string; trimestreId: string;
  texto: string; revision: number; estado: EstadoInforme;
  /** Versión unificada para las familias (la edita el tutor antes de validar). */
  textoFamilias: string | null;
  validadoPor?: string;
}

export const DOCENTES: Docente[] = [
  { id: 'd-admin', nombre: 'Direccion (demo)', rol: 'admin' },
  { id: 'd-t4a', nombre: 'Mèstra Aura', rol: 'tutor' },
  { id: 'd-t4b', nombre: 'Mèstre Bòrt', rol: 'tutor' },
  { id: 'd-t5a', nombre: 'Mèstra Cèlia', rol: 'tutor' },
  { id: 'd-m1', nombre: 'Mèstre Dàrius', rol: 'mestre' },
  { id: 'd-m2', nombre: 'Mèstra Elna', rol: 'mestre' },
];
export const docente = (id: string) => DOCENTES.find(d => d.id === id);

/** Clases con alumnado en la demo. Las reglas de cupo trabajan con estas. */
export const CLASES: Clase[] = [
  { id: 'c-4a', nombre: '4au A', nivel: '4au', grupo: 'A', tutorId: 'd-t4a' },
  { id: 'c-4b', nombre: '4au B', nivel: '4au', grupo: 'B', tutorId: 'd-t4b' },
  { id: 'c-5a', nombre: '5au A', nivel: '5au', grupo: 'A', tutorId: 'd-t5a' },
];

/** Grupos de cada nivel del centro (para la cuadrícula «Alumnes per classa»). */
const GRUPOS: Record<Nivel, string[]> = {
  I3: ['A', 'B'], I4: ['A', 'B'], I5: ['A', 'B'], '1èr': ['A', 'B', 'C'], '2au': ['A', 'B', 'C'],
  '3au': ['A', 'B'], '4au': ['A', 'B'], '5au': ['A', 'B', 'C'], '6au': ['A', 'B', 'C'],
};
/** Todas las clases del centro; solo las de `CLASES` tienen alumnado en la demo. */
export const CLASES_CENTRE: Clase[] = NIVELES.flatMap(nivel => GRUPOS[nivel].map(grupo =>
  CLASES.find(c => c.nivel === nivel && c.grupo === grupo)
  ?? { id: `c-${nivel}-${grupo}`.toLowerCase(), nombre: `${nivel} ${grupo}`, nivel, grupo, tutorId: null }));

const NOMBRES = [
  'Arnau', 'Bruna', 'Carles', 'Dàlia', 'Eloi', 'Fèlix', 'Gina', 'Hug', 'Iris', 'Jan',
  'Laia', 'Marc', 'Nil', 'Olívia', 'Pau', 'Quim', 'Rita', 'Sergi', 'Tària', 'Uriel',
  'Vera', 'Xènia', 'Ona', 'Biel', 'Mia', 'Roc', 'Lia', 'Teo', 'Ada', 'Lèo',
];
const INICIALES = 'ABCDEFGHIJLMNOPRSTV';
/** Apellidos inventados para los usuarios ficticios. */
const APELLIDOS = [
  'sèrra', 'arriu', 'bòsc', 'calhau', 'fontan', 'garric', 'lana', 'mola', 'nhèu', 'pradèr',
  'ròca', 'sarrat', 'tuca', 'vath', 'agla', 'bòrda', 'clòt', 'estanh', 'faja', 'gèla',
  'lacòsta', 'malh', 'pèira', 'ribèra', 'sola', 'tèrme', 'ombrèr', 'casau', 'pont', 'bosquet',
];
const ANO_NACIMIENTO: Partial<Record<Nivel, number>> = { '4au': 2017, '5au': 2016, '6au': 2015 };

export const ALUMNOS: Alumno[] = CLASES.flatMap((c, ci) =>
  Array.from({ length: 10 }, (_, i) => {
    const n = ci * 10 + i;
    return {
      id: `a-${c.id}-${i + 1}`,
      nombre: `${NOMBRES[n]} ${INICIALES[(n * 7) % INICIALES.length]}.`,
      claseId: c.id,
      usuario: `${NOMBRES[n][0].toLowerCase()}.${APELLIDOS[n]}${ANO_NACIMIENTO[c.nivel] ?? 2016}`,
    };
  }));

export const ESCENARIOS: Escenario[] = [
  { id: 'e-labo', nombre: 'Laboratòri', color: '#2779AE', emoji: '🔬', espacio: 'Aula de ciéncies', responsables: ['d-m1'],
    descripcion: 'Experiments, ipotèsis e observacion: aquiu se hèn preguntes ara natura.' },
  { id: 'e-ort', nombre: 'Òrt', color: '#527B2A', emoji: '🌱', espacio: 'Òrt deth pati', responsables: ['d-m2'],
    descripcion: 'Semenar, regar e seguir eth creishement des plantes pendent eth trimèstre.' },
  { id: 'e-teatre', nombre: 'Teatre', color: '#CB5B86', emoji: '🎭', espacio: 'Sala de psicomotricitat', responsables: ['d-t4b'],
    descripcion: 'Còs, votz e emocions: preparam ua petita representacion.' },
  { id: 'e-robot', nombre: 'Robotica', color: '#5647AF', emoji: '🤖', espacio: 'Aula d’informatica', responsables: ['d-m1', 'd-t5a'],
    descripcion: 'Programar robòts e resòlver reptes pas a pas.' },
  { id: 'e-cuina', nombre: 'Codina', color: '#C26B22', emoji: '🍳', espacio: 'Codina dera escòla', responsables: ['d-m2'],
    descripcion: 'Mesurar, liéger recèptes e trabalhar en equip.' },
  { id: 'e-art', nombre: 'Talhèr d’art', color: '#AF3E62', emoji: '🎨', espacio: 'Aula de plastica', responsables: ['d-t4a'],
    descripcion: 'Explorar materiaus, colors e formes damb artistes de referéncia.' },
  { id: 'e-radio', nombre: 'Ràdio', color: '#0F947D', emoji: '🎙️', espacio: 'Estudi de ràdio', responsables: ['d-t5a'],
    descripcion: 'Entrevistar, escríuer e parlar en public en aranés.' },
  { id: 'e-bib', nombre: 'Bibliotèca viua', color: '#8058B4', emoji: '📚', espacio: 'Bibliotèca generau', responsables: ['d-t4b'],
    descripcion: 'Liéger, recomanar libres e crear istòries.' },
];

export const TRIMESTRES: Trimestre[] = [
  { id: 't1', nombre: '1èr trimèstre', numero: 1, cerrado: false, modo: 'rubrica' },
  { id: 't2', nombre: '2au trimèstre', numero: 2, cerrado: false, modo: 'escrita' },
  { id: 't3', nombre: '3au trimèstre', numero: 3, cerrado: false, modo: 'rubrica' },
];
export const trimestre = (id: string) => TRIMESTRES.find(t => t.id === id)!;

/** Hoy el alumnado dice su elección en voz alta y la registra el tutor: ningún turno abierto al alumnado por defecto. */
export const TURNOS_INICIALES: TurnoDemo[] = [
  { id: 'r-1', trimestreId: 't1', numero: 1, nombre: 'Torn 1', abierto: false, niveles: ['4au', '5au'], escenarios: [] },
  { id: 'r-2', trimestreId: 't1', numero: 2, nombre: 'Torn 2', abierto: false, niveles: ['4au', '5au'], escenarios: [] },
  { id: 'r-3', trimestreId: 't1', numero: 3, nombre: 'Torn 3', abierto: false, niveles: ['4au', '5au'], escenarios: [] },
  { id: 'r-4', trimestreId: 't2', numero: 1, nombre: 'Torn 1', abierto: false, niveles: ['4au', '5au'], escenarios: [] },
  { id: 'r-5', trimestreId: 't2', numero: 2, nombre: 'Torn 2', abierto: false, niveles: ['4au', '5au'], escenarios: [] },
];

/** Rúbrica ficticia de Cicle superior: 3 áreas, 6 bloques, 15 indicadores. */
export const INDICADORES: Indicador[] = [
  ['1', 'Mòstre curiositat per descobrir causes naues.', 'A1', 'Interès e curiositat per aprene', 'AA', 'Aprene a aprene'],
  ['2', 'Hè preguntes entà compréner çò que trabalham.', 'A1', 'Interès e curiositat per aprene', 'AA', 'Aprene a aprene'],
  ['3', 'Mantie er interès enquia acabar era activitat.', 'A1', 'Interès e curiositat per aprene', 'AA', 'Aprene a aprene'],
  ['4', 'Planifique es passi deth trabalh abans de començar.', 'A2', 'Organizacion deth pròpri aprendissatge', 'AA', 'Aprene a aprene'],
  ['5', 'Organize es materiaus e eth temps.', 'A2', 'Organizacion deth pròpri aprendissatge', 'AA', 'Aprene a aprene'],
  ['6', 'Revise eth trabalh e corregís es errors.', 'A2', 'Organizacion deth pròpri aprendissatge', 'AA', 'Aprene a aprene'],
  ['7', 'Prepause idèes naues ath grop.', 'B1', 'Iniciativa e creativitat', 'EM', 'Emprenedoria'],
  ['8', 'Cèrque solucions quan apareish un problèma.', 'B1', 'Iniciativa e creativitat', 'EM', 'Emprenedoria'],
  ['9', 'Pren decisions e les explique.', 'B1', 'Iniciativa e creativitat', 'EM', 'Emprenedoria'],
  ['10', 'Coopère e compartís es tasques.', 'B2', 'Trabalh en equip', 'EM', 'Emprenedoria'],
  ['11', 'Respècte es acòrds deth grop.', 'B2', 'Trabalh en equip', 'EM', 'Emprenedoria'],
  ['12', 'Ajude as companhs quan ne an besonh.', 'B2', 'Trabalh en equip', 'EM', 'Emprenedoria'],
  ['13', 'Explique çò qu’a hèt damb vocabulari adequat.', 'C1', 'Expression orau', 'CO', 'Comunicacion'],
  ['14', 'Parle dauant deth grop damb seguretat.', 'C1', 'Expression orau', 'CO', 'Comunicacion'],
  ['15', 'Escote es companhs e respècte es tòrns de paraula.', 'C2', 'Escota e respècte', 'CO', 'Comunicacion'],
].map(([codigo, texto, bloque, bloqueTitulo, area, areaTitulo]) =>
  ({ id: `i-${codigo}`, codigo, texto, bloque, bloqueTitulo, area, areaTitulo }));

/** Escenarios hechos el curso pasado (3au). */
export const HISTORICO: Historico[] = [
  ...ALUMNOS.filter((_, i) => i % 3 === 0).map(a => ({ alumnoId: a.id, escenarioId: 'e-ort', curso: '2025-2026' })),
  ...ALUMNOS.filter((_, i) => i % 4 === 1).map(a => ({ alumnoId: a.id, escenarioId: 'e-teatre', curso: '2025-2026' })),
];

const alumnosDe = (claseId: string) => ALUMNOS.filter(a => a.claseId === claseId);

/** Torns 1 y 2 (cerrados): elecciones enlazadas a evaluaciones. Torn 3 (abierto): algunas elecciones ya hechas. */
function eleccionesT1(): Eleccion[] {
  const out: Eleccion[] = [];
  const reparto = ['e-labo', 'e-robot', 'e-cuina', 'e-art', 'e-radio', 'e-bib', 'e-labo', 'e-robot', 'e-cuina', 'e-art'];
  for (const c of CLASES) {
    alumnosDe(c.id).forEach((a, i) => {
      const k = i + CLASES.indexOf(c);
      out.push({ id: `el-${a.id}-1`, alumnoId: a.id, trimestreId: 't1', turno: 1, escenarioId: reparto[k % 10], origen: 'Alumne', estado: 'Enlaçada' });
      out.push({ id: `el-${a.id}-2`, alumnoId: a.id, trimestreId: 't1', turno: 2, escenarioId: reparto[(k + 3) % 10], origen: 'Alumne', estado: 'Enlaçada' });
    });
  }
  // Torn 3: en 4au A el Teatre ya está lleno (3/3) y en 4au B se usa la 4.ª plaza de Ràdio.
  const a4 = alumnosDe('c-4a'), b4 = alumnosDe('c-4b');
  const t3: [string, string][] = [
    [a4[2].id, 'e-teatre'], [a4[3].id, 'e-teatre'], [a4[4].id, 'e-teatre'], [a4[5].id, 'e-ort'],
    [b4[1].id, 'e-radio'], [b4[2].id, 'e-radio'], [b4[5].id, 'e-radio'], [b4[6].id, 'e-radio'],
  ];
  t3.forEach(([alumnoId, escenarioId], i) => out.push({
    id: `el-${alumnoId}-3`, alumnoId, trimestreId: 't1', turno: 3, escenarioId, origen: 'Alumne', estado: 'Enregistrada',
    ...(i === 7 ? { origen: 'Mèstre' as const, excepcion: { tipo: 'cuarta' as const, por: 'd-t4b' } } : {}),
  }));
  return out;
}

/**
 * 2.º trimestre, torns 1 y 2: reparto determinista que respeta las reglas
 * (sin repetir escenario y como mucho 3 por clase, escenario y turno).
 */
function eleccionesT2(previas: Eleccion[]): Eleccion[] {
  const out: Eleccion[] = [];
  const usados = (alumnoId: string) => new Set([
    ...HISTORICO.filter(h => h.alumnoId === alumnoId).map(h => h.escenarioId),
    ...[...previas, ...out].filter(e => e.alumnoId === alumnoId && e.escenarioId).map(e => e.escenarioId!),
  ]);
  CLASES.forEach((c, ci) => {
    for (const turno of [1, 2]) {
      const cuenta = new Map<string, number>();
      alumnosDe(c.id).forEach((a, i) => {
        const ya = usados(a.id);
        const desde = (i * 3 + turno * 5 + ci) % ESCENARIOS.length;
        const orden = [...ESCENARIOS.slice(desde), ...ESCENARIOS.slice(0, desde)];
        const esc = orden.find(e => !ya.has(e.id) && (cuenta.get(e.id) ?? 0) < 3);
        if (!esc) return;
        cuenta.set(esc.id, (cuenta.get(esc.id) ?? 0) + 1);
        out.push({ id: `el-${a.id}-t2-${turno}`, alumnoId: a.id, trimestreId: 't2', turno, escenarioId: esc.id, origen: 'Alumne', estado: 'Enlaçada' });
      });
    }
  });
  return out;
}

function participacionesIniciales(elecciones: Eleccion[]): Participacion[] {
  const out: Participacion[] = [];
  let semilla = 7;
  const azar = () => { semilla = (semilla * 9301 + 49297) % 233280; return semilla / 233280; };
  for (const e of elecciones.filter(e => e.trimestreId === 't1' && e.turno <= 2 && e.escenarioId)) {
    const esc = ESCENARIOS.find(s => s.id === e.escenarioId)!;
    const acabada = e.turno === 1 || azar() > 0.35;
    const notas: Participacion['notas'] = {};
    for (const ind of INDICADORES) {
      if (!acabada && azar() > 0.5) continue;
      notas[ind.id] = azar() < 0.1 ? 'NO' : 1 + Math.floor(azar() * 4);
    }
    out.push({ id: `p-${e.id}`, alumnoId: e.alumnoId, trimestreId: 't1', turno: e.turno, escenarioId: esc.id,
      responsables: esc.responsables, estado: acabada ? 'Acabada' : Object.keys(notas).length ? 'En cors' : 'Pendent', notas });
  }
  for (const e of elecciones.filter(e => e.trimestreId === 't2' && e.escenarioId)) {
    const esc = ESCENARIOS.find(s => s.id === e.escenarioId)!;
    out.push({ id: `p-${e.id}`, alumnoId: e.alumnoId, trimestreId: 't2', turno: e.turno, escenarioId: esc.id,
      responsables: esc.responsables, estado: 'Pendent', notas: {} });
  }
  return out;
}

/** Frase de ejemplo por escenario (empieza en minúscula: va después del nombre). */
const FRASES: Record<string, string> = {
  'e-labo': 'formule preguntes e ipotèsis damb cura e explique çò qu’a observat.',
  'e-ort': 'a seguit eth creishement des plantes e a respectat es tòrns de trabalh.',
  'e-teatre': 's’exprimís damb seguretat dauant deth grop e escote as companhs.',
  'e-robot': 'resòlv es reptes pas a pas e demane ajuda quan ne cau.',
  'e-cuina': 'mesure es ingredients damb atencion e coopère ben en equip.',
  'e-art': 'explore materiaus naui e acabe es trabalhs damb paciéncia.',
  'e-radio': 'prepare es entrevistes e parle en public damb claretat.',
  'e-bib': 'recomane libres as companhs e participe enes lectures.',
};

/**
 * Textos del 2.º trimestre ya escritos para los primeros alumnos de cada clase:
 * 1.º alumno: los dos turnos escritos y cerrados (informe «Entà revisar»);
 * 2.º: torn 1 cerrado, torn 2 pendiente; 3.º: torn 1 en curso; 4.º: torn 2 escrito primero.
 */
function textosIniciales(participaciones: Participacion[]) {
  const versiones: VersionTexto[] = [];
  const documentos: DocumentoTexto[] = [];
  const parts = [...participaciones];
  const pila = (alumnoId: string) => ALUMNOS.find(a => a.id === alumnoId)!.nombre.split(' ')[0];
  const nombreEsc = (id: string) => ESCENARIOS.find(e => e.id === id)!.nombre;
  let minuto = 0;
  const escribir = (p: Participacion, texto: string) => {
    const doc = documentos.find(d => d.alumnoId === p.alumnoId && d.trimestreId === p.trimestreId);
    const revision = (doc?.revision ?? 0) + 1;
    minuto += 7;
    versiones.push({ id: `v-${p.id}-${revision}`, alumnoId: p.alumnoId, trimestreId: p.trimestreId, turno: p.turno,
      autorId: p.responsables[0], texto, revision,
      at: new Date(Date.UTC(2027, 1, 10 + (minuto % 20), 8 + (minuto % 6), minuto % 60)).toISOString() });
    if (doc) { doc.texto = texto; doc.revision = revision; doc.estado = 'En cors'; }
    else documentos.push({ alumnoId: p.alumnoId, trimestreId: p.trimestreId, texto, revision, estado: 'En cors', textoFamilias: null });
  };
  const fijar = (id: string, estado: Participacion['estado']) => {
    const i = parts.findIndex(p => p.id === id);
    parts[i] = { ...parts[i], estado };
  };
  for (const c of CLASES) {
    alumnosDe(c.id).slice(0, 4).forEach((a, i) => {
      const t1 = parts.find(p => p.alumnoId === a.id && p.trimestreId === 't2' && p.turno === 1);
      const t2 = parts.find(p => p.alumnoId === a.id && p.trimestreId === 't2' && p.turno === 2);
      if (!t1 || !t2) return;
      const n = pila(a.id);
      const texto1 = `${n} ${FRASES[t1.escenarioId]}`;
      if (i <= 2) {
        escribir(t1, texto1);
        fijar(t1.id, i <= 1 ? 'Acabada' : 'En cors');
      }
      if (i === 0) {
        // El responsable del torn 2 completa el texto y retoca la frase del torn 1.
        escribir(t2, `${n}, en ${nombreEsc(t1.escenarioId)}, ${FRASES[t1.escenarioId]}\n\nEn ${nombreEsc(t2.escenarioId)} tanben ${FRASES[t2.escenarioId]}`);
        fijar(t2.id, 'Acabada');
        documentos.at(-1)!.estado = 'Entà revisar';
      }
      if (i === 3) {
        escribir(t2, `En ${nombreEsc(t2.escenarioId)}, ${n} ${FRASES[t2.escenarioId]}`);
        fijar(t2.id, 'En cors');
      }
    });
  }
  return { versiones, documentos, participaciones: parts };
}

export function estadoInicial() {
  const t1 = eleccionesT1();
  const elecciones = [...t1, ...eleccionesT2(t1)];
  const textos = textosIniciales(participacionesIniciales(elecciones));
  return {
    turnos: TURNOS_INICIALES,
    elecciones,
    participaciones: textos.participaciones,
    versiones: textos.versiones,
    documentos: textos.documentos,
    ajustes: [] as Ajuste[],
    registro: [
      { at: '2026-11-20T09:12:00', quien: 'Mèstre Bòrt', accion: '4a plaça (tutor)', detalle: '4au B · Ràdio · Torn 3' },
    ] as Registro[],
  };
}
export type EstadoDemo = ReturnType<typeof estadoInicial>;
