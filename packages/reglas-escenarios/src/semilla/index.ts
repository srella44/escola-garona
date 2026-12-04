import { NIVELES, type Nivel } from '../etapas';
import { enlazarPendientes, idEleccion, idParticipacion } from '../elecciones';
import { MODO_MEDIA_POR_DEFECTO } from '../informes';
import type {
  Alumno, Clase, Docente, DocumentoTexto, Eleccion, Escenario, EstadoEscenaris, Historico, Indicador, Participacion,
  Rubrica, Trimestre, TurnoEleccion, VersionTexto,
} from '../tipos';

/*
 * Datos FICTICIOS para la demo, las pruebas y la base local de desarrollo. Ningún nombre, usuario ni
 * texto corresponde a una persona real. Nunca se cargan en producción.
 */

/** PIN de todas las cuentas ficticias (base local y pruebas). */
export const PIN_DEMO = '2580';
/** Instante fijo de la semilla (las pruebas lo usan como «ahora»). */
export const INSTANTE_DEMO = '2027-02-15T09:00:00.000Z';

export const DOCENTES: Docente[] = [
  { id: 'd-admin', nombre: 'Direccion (demo)', rol: 'admin' },
  { id: 'd-t4a', nombre: 'Mèstra Aura', rol: 'mestre' },
  { id: 'd-t4b', nombre: 'Mèstre Bòrt', rol: 'mestre' },
  { id: 'd-t5a', nombre: 'Mèstra Cèlia', rol: 'mestre' },
  { id: 'd-m1', nombre: 'Mèstre Dàrius', rol: 'mestre' },
  { id: 'd-m2', nombre: 'Mèstra Elna', rol: 'mestre' },
];
/** Usuarios ficticios del profesorado (base local y pruebas). */
export const USUARIOS_DOCENTES: Record<string, string> = {
  'd-admin': 'direccio.demo', 'd-t4a': 'aura.demo', 'd-t4b': 'bort.demo', 'd-t5a': 'celia.demo', 'd-m1': 'darius.demo', 'd-m2': 'elna.demo',
};

/** Clases con alumnado en la demo. */
const CON_ALUMNOS: Clase[] = [
  { id: 'c-4a', nombre: '4au A', nivel: '4au', grupo: 'A', tutorId: 'd-t4a' },
  { id: 'c-4b', nombre: '4au B', nivel: '4au', grupo: 'B', tutorId: 'd-t4b' },
  { id: 'c-5a', nombre: '5au A', nivel: '5au', grupo: 'A', tutorId: 'd-t5a' },
];
/** Grupos de cada nivel del centro. */
const GRUPOS: Record<Nivel, string[]> = {
  I3: ['A', 'B'], I4: ['A', 'B'], I5: ['A', 'B'], '1èr': ['A', 'B', 'C'], '2au': ['A', 'B', 'C'],
  '3au': ['A', 'B'], '4au': ['A', 'B'], '5au': ['A', 'B', 'C'], '6au': ['A', 'B', 'C'],
};
/** Todas las clases del centro; solo tres tienen alumnado en la demo. */
export const CLASES: Clase[] = NIVELES.flatMap(nivel => GRUPOS[nivel].map(grupo =>
  CON_ALUMNOS.find(c => c.nivel === nivel && c.grupo === grupo)
  ?? { id: `c-${nivel}-${grupo}`.toLowerCase().replace('è', 'e'), nombre: `${nivel} ${grupo}`, nivel, grupo, tutorId: null }));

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
const ANO: Partial<Record<Nivel, number>> = { '4au': 2017, '5au': 2016, '6au': 2015 };

export const ALUMNOS: Alumno[] = CON_ALUMNOS.flatMap((c, ci) =>
  Array.from({ length: 10 }, (_, i) => {
    const n = ci * 10 + i;
    return {
      id: `a-${c.id}-${i + 1}`,
      nombre: `${NOMBRES[n]} ${INICIALES[(n * 7) % INICIALES.length]}.`,
      claseId: c.id,
      // Como los correos escolares: sin acentos.
      usuario: `${NOMBRES[n][0].toLowerCase()}.${APELLIDOS[n]}${ANO[c.nivel] ?? 2016}`.normalize('NFD').replace(/\p{Diacritic}/gu, ''),
    };
  }));

const todasEtapas = (ids: string[]) => ({ Infantila: ids, 'Cicle iniciau': ids, 'Cicle superior': ids });
export const ESCENARIOS: Escenario[] = [
  { id: 'e-labo', icono: 'laboratori', nombre: 'Laboratòri', color: '#2779AE', emoji: '🔬', espacio: 'Aula de ciéncies', responsables: todasEtapas(['d-m1']),
    descripcion: 'Experiments, ipotèsis e observacion: aquiu se hèn preguntes ara natura.', activo: true },
  { id: 'e-ort', icono: 'ort', nombre: 'Òrt', color: '#527B2A', emoji: '🌱', espacio: 'Òrt deth pati', responsables: todasEtapas(['d-m2']),
    descripcion: 'Semenar, regar e seguir eth creishement des plantes pendent eth trimèstre.', activo: true },
  { id: 'e-teatre', icono: 'teatre', nombre: 'Teatre', color: '#CB5B86', emoji: '🎭', espacio: 'Sala de psicomotricitat', responsables: todasEtapas(['d-t4b']),
    descripcion: 'Còs, votz e emocions: preparam ua petita representacion.', activo: true },
  { id: 'e-robot', icono: 'robot', nombre: 'Robòtica', color: '#5647AF', emoji: '🤖', espacio: 'Aula d’informatica', responsables: todasEtapas(['d-m1', 'd-t5a']),
    descripcion: 'Programar robòts e resòlver reptes pas a pas.', activo: true },
  { id: 'e-cuina', icono: 'codina', nombre: 'Codina', color: '#C26B22', emoji: '🍳', espacio: 'Codina dera escòla', responsables: todasEtapas(['d-m2']),
    descripcion: 'Mesurar, liéger recèptes e trabalhar en equip.', activo: true },
  { id: 'e-art', icono: 'art', nombre: 'Talhèr d’art', color: '#AF3E62', emoji: '🎨', espacio: 'Aula de plastica', responsables: todasEtapas(['d-t4a']),
    descripcion: 'Explorar materiaus, colors e formes damb artistes de referéncia.', activo: true },
  { id: 'e-radio', icono: 'radio', nombre: 'Ràdio', color: '#0F947D', emoji: '🎙️', espacio: 'Estudi de ràdio', responsables: todasEtapas(['d-t5a']),
    descripcion: 'Entrevistar, escríuer e parlar en public en aranés.', activo: true },
  { id: 'e-bib', icono: 'libre', nombre: 'Bibliotèca viua', color: '#8058B4', emoji: '📚', espacio: 'Bibliotèca generau', responsables: todasEtapas(['d-t4b']),
    descripcion: 'Liéger, recomanar libres e crear istòries.', activo: true },
];

export const TRIMESTRES: Trimestre[] = [
  { id: 't1', nombre: '1èr trimèstre', numero: 1, cerrado: false, modo: 'rubrica' },
  { id: 't2', nombre: '2au trimèstre', numero: 2, cerrado: false, modo: 'escrita' },
  { id: 't3', nombre: '3au trimèstre', numero: 3, cerrado: false, modo: 'rubrica' },
];

/** Ningún turno abierto al alumnado: los de trimestres pasados, «Acabat»; el del 3.er trimestre, «Pròxim» (lo abre la administración). */
export const TURNOS: TurnoEleccion[] = [
  { id: 'r-1', trimestreId: 't1', numero: 1, nombre: 'Torn 1', abierto: false, estado: 'Acabat', niveles: ['4au', '5au'], escenarios: [] },
  { id: 'r-2', trimestreId: 't1', numero: 2, nombre: 'Torn 2', abierto: false, estado: 'Acabat', niveles: ['4au', '5au'], escenarios: [] },
  { id: 'r-3', trimestreId: 't1', numero: 3, nombre: 'Torn 3', abierto: false, estado: 'Acabat', niveles: ['4au', '5au'], escenarios: [] },
  { id: 'r-4', trimestreId: 't2', numero: 1, nombre: 'Torn 1', abierto: false, estado: 'Acabat', niveles: ['4au', '5au'], escenarios: [] },
  { id: 'r-5', trimestreId: 't2', numero: 2, nombre: 'Torn 2', abierto: false, estado: 'Acabat', niveles: ['4au', '5au'], escenarios: [] },
  { id: 'r-6', trimestreId: 't3', numero: 1, nombre: 'Torn 1', abierto: false, niveles: ['4au', '5au'], escenarios: [] },
];

/** Descriptores ficticios de nivel (1..4), solo en el bloque A1: la pantalla los enseña donde existen. */
const DESCRIPTORES: Record<string, [string, string, string, string]> = {
  '1': ['Encara non mòstre interès per çò de nau.', 'Mòstre interès quan l’ajudam.', 'Mòstre curiositat e pregunte sol.', 'Cèrque soleta causes naues e les compartís.'],
  '2': ['Non hè preguntes.', 'Hè preguntes quan l’ac demanam.', 'Hè preguntes entà compréner.', 'Hè preguntes que hèn pensar ath grop.'],
  '3': ['Lèu deishe era activitat.', 'Acabe se l’acompanham.', 'Mantie er interès enquia acabar.', 'Acabe e prepause anar mès luenh.'],
};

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
].map(([codigo, texto, bloque, bloqueTitulo, area, areaTitulo]) => ({
  id: `i-${codigo}`, codigo, texto, bloque, bloqueTitulo, area, areaTitulo, ...(DESCRIPTORES[codigo] ? { descriptores: DESCRIPTORES[codigo] } : {}),
}));
export const RUBRICAS: Rubrica[] = [{ id: 'rb-cs-1', etapa: 'Cicle superior', version: 1, nombre: 'Rubrica de Cicle superior', activa: true, indicadores: INDICADORES }];

/** Escenarios hechos el curso pasado (3au). */
export const HISTORICO: Historico[] = [
  ...ALUMNOS.filter((_, i) => i % 3 === 0).map(a => ({ alumnoId: a.id, escenarioId: 'e-ort', curso: '2025-2026' })),
  ...ALUMNOS.filter((_, i) => i % 4 === 1).map(a => ({ alumnoId: a.id, escenarioId: 'e-teatre', curso: '2025-2026' })),
];

const alumnosDe = (claseId: string) => ALUMNOS.filter(a => a.claseId === claseId);
const nueva = (alumnoId: string, claseId: string, trimestreId: string, turno: number, escenarioId: string, estado: Eleccion['estado'], extra: Partial<Eleccion> = {}): Eleccion => ({
  id: idEleccion(alumnoId, trimestreId, turno), alumnoId, claseId, trimestreId, turno, escenarioId, origen: 'Mèstre', estado, plaza: 'normal',
  autorId: CON_ALUMNOS.find(c => c.id === claseId)?.tutorId ?? null, at: '2026-10-05T08:30:00.000Z', ...extra,
});

/** Torns 1 y 2 del 1.er trimestre: elecciones enlazadas. Torn 3: algunas elecciones aún sin enlazar. */
function eleccionesT1(): Eleccion[] {
  const out: Eleccion[] = [];
  const reparto = ['e-labo', 'e-robot', 'e-cuina', 'e-art', 'e-radio', 'e-bib', 'e-labo', 'e-robot', 'e-cuina', 'e-art'];
  for (const c of CON_ALUMNOS) {
    alumnosDe(c.id).forEach((a, i) => {
      const k = i + CON_ALUMNOS.indexOf(c);
      out.push(nueva(a.id, c.id, 't1', 1, reparto[k % 10], 'Enlaçada'));
      out.push(nueva(a.id, c.id, 't1', 2, reparto[(k + 3) % 10], 'Enlaçada'));
    });
  }
  // Torn 3: en 4au A el Teatre ya está lleno (3/3) y en 4au B se usa la 4.ª plaza de Ràdio.
  const a4 = alumnosDe('c-4a'), b4 = alumnosDe('c-4b');
  const t3: [string, string, string][] = [
    [a4[2].id, 'c-4a', 'e-teatre'], [a4[3].id, 'c-4a', 'e-teatre'], [a4[4].id, 'c-4a', 'e-teatre'], [a4[5].id, 'c-4a', 'e-ort'],
    [b4[1].id, 'c-4b', 'e-radio'], [b4[2].id, 'c-4b', 'e-radio'], [b4[5].id, 'c-4b', 'e-radio'], [b4[6].id, 'c-4b', 'e-radio'],
  ];
  t3.forEach(([alumnoId, claseId, escenarioId], i) => out.push(nueva(alumnoId, claseId, 't1', 3, escenarioId, 'Enregistrada', i === 7 ? { plaza: 'cuarta' } : {})));
  return out;
}

/** 2.º trimestre, torns 1 y 2: reparto determinista que respeta las reglas. */
function eleccionesT2(previas: Eleccion[]): Eleccion[] {
  const out: Eleccion[] = [];
  const usados = (alumnoId: string) => new Set([
    ...HISTORICO.filter(h => h.alumnoId === alumnoId).map(h => h.escenarioId),
    ...[...previas, ...out].filter(e => e.alumnoId === alumnoId && e.escenarioId).map(e => e.escenarioId!),
  ]);
  CON_ALUMNOS.forEach((c, ci) => {
    for (const turno of [1, 2]) {
      const cuenta = new Map<string, number>();
      alumnosDe(c.id).forEach((a, i) => {
        const ya = usados(a.id);
        const desde = (i * 3 + turno * 5 + ci) % ESCENARIOS.length;
        const orden = [...ESCENARIOS.slice(desde), ...ESCENARIOS.slice(0, desde)];
        const esc = orden.find(e => !ya.has(e.id) && (cuenta.get(e.id) ?? 0) < 3);
        if (!esc) return;
        cuenta.set(esc.id, (cuenta.get(esc.id) ?? 0) + 1);
        out.push(nueva(a.id, c.id, 't2', turno, esc.id, 'Enlaçada'));
      });
    }
  });
  return out;
}

const responsables = (escenarioId: string) => ESCENARIOS.find(e => e.id === escenarioId)!.responsables['Cicle superior']!;

function participacionesIniciales(elecciones: Eleccion[]): Participacion[] {
  const out: Participacion[] = [];
  let semilla = 7;
  const azar = () => { semilla = (semilla * 9301 + 49297) % 233280; return semilla / 233280; };
  for (const e of elecciones.filter(e => e.trimestreId === 't1' && e.turno <= 2 && e.escenarioId)) {
    const acabada = e.turno === 1 || azar() > 0.35;
    const notas: Participacion['notas'] = {};
    for (const ind of INDICADORES) {
      if (!acabada && azar() > 0.5) continue;
      notas[ind.id] = azar() < 0.1 ? 'NO' : 1 + Math.floor(azar() * 4);
    }
    out.push({ id: idParticipacion(e.id), eleccionId: e.id, alumnoId: e.alumnoId, trimestreId: 't1', turno: e.turno, escenarioId: e.escenarioId!,
      rubricaId: 'rb-cs-1', responsables: responsables(e.escenarioId!), estado: acabada ? 'Acabada' : Object.keys(notas).length ? 'En cors' : 'Pendent', notas });
  }
  for (const e of elecciones.filter(e => e.trimestreId === 't2' && e.escenarioId)) {
    out.push({ id: idParticipacion(e.id), eleccionId: e.id, alumnoId: e.alumnoId, trimestreId: 't2', turno: e.turno, escenarioId: e.escenarioId!,
      rubricaId: null, responsables: responsables(e.escenarioId!), estado: 'Pendent', notas: {} });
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
 * 1.º: los dos turnos escritos y cerrados (informe «Entà revisar»); 2.º: torn 1 cerrado, torn 2
 * pendiente; 3.º: torn 1 en curso; 4.º: torn 2 escrito primero.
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
    versiones.push({ id: `v-${p.alumnoId}-${p.trimestreId}-${revision}`, alumnoId: p.alumnoId, trimestreId: p.trimestreId, turno: p.turno,
      autorId: p.responsables[0], texto, revision,
      at: new Date(Date.UTC(2027, 1, 1 + (minuto % 12), 8 + (minuto % 6), minuto % 60)).toISOString() });
    if (doc) { doc.texto = texto; doc.revision = revision; doc.estado = 'En cors'; }
    else documentos.push({ alumnoId: p.alumnoId, trimestreId: p.trimestreId, texto, revision, estado: 'En cors', textoFamilias: null });
  };
  const fijar = (id: string, estado: Participacion['estado']) => {
    const i = parts.findIndex(p => p.id === id);
    parts[i] = { ...parts[i], estado };
  };
  for (const c of CON_ALUMNOS) {
    alumnosDe(c.id).slice(0, 4).forEach((a, i) => {
      const t1 = parts.find(p => p.alumnoId === a.id && p.trimestreId === 't2' && p.turno === 1);
      const t2 = parts.find(p => p.alumnoId === a.id && p.trimestreId === 't2' && p.turno === 2);
      if (!t1 || !t2) return;
      const n = pila(a.id);
      if (i <= 2) {
        escribir(t1, `${n} ${FRASES[t1.escenarioId]}`);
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

/** Informes del 1.er trimestre según sus evaluaciones (los que tienen todo acabado, «Entà revisar»). */
function informesT1(parts: Participacion[]): DocumentoTexto[] {
  return ALUMNOS.flatMap(a => {
    const ps = parts.filter(p => p.alumnoId === a.id && p.trimestreId === 't1');
    if (!ps.length) return [];
    const todas = ps.every(p => p.estado === 'Acabada' || p.estado === 'ABSENT');
    return [{ alumnoId: a.id, trimestreId: 't1', texto: '', revision: 0, estado: todas ? 'Entà revisar' as const : 'En cors' as const, textoFamilias: null }];
  });
}

export function estadoInicial(): EstadoEscenaris {
  const t1 = eleccionesT1();
  const elecciones = [...t1, ...eleccionesT2(t1)];
  const textos = textosIniciales(participacionesIniciales(elecciones));
  // El enlace elección → evaluación está siempre activo: toda elección enlazable ya tiene su evaluación.
  return enlazarPendientes({
    curso: { id: 'curs-2026', nombre: '2026–2027' },
    trimestres: TRIMESTRES.map(t => ({ ...t })),
    clases: CLASES,
    alumnos: ALUMNOS,
    docentes: DOCENTES,
    escenarios: ESCENARIOS,
    rubricas: RUBRICAS,
    turnos: TURNOS.map(t => ({ ...t })),
    elecciones,
    historico: HISTORICO,
    participaciones: textos.participaciones,
    versiones: textos.versiones,
    documentos: [...informesT1(textos.participaciones), ...textos.documentos],
    ajustes: [],
    sustituciones: [],
    config: { modoMedia: MODO_MEDIA_POR_DEFECTO },
    registro: [{ at: '2026-11-20T09:12:00.000Z', quien: 'Mèstre Bòrt', accion: '4a plaça (tutor)', detalle: '4au B · Ràdio · Torn 3' }],
  }).estado;
}
