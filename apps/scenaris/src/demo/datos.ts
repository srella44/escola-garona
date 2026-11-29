import type { Nivel } from '@garona/reglas-escenarios';

/* Datos FICTICIOS para la demo. Ningún nombre corresponde a una persona real. */

export interface Clase { id: string; nombre: string; nivel: Nivel; tutorId: string }
export interface Alumno { id: string; nombre: string; claseId: string; codigo: string }
export interface Docente { id: string; nombre: string; rol: 'tutor' | 'mestre' | 'admin' }
export interface Escenario {
  id: string; nombre: string; color: string; emoji: string;
  descripcion: string; espacio: string;
  /** Docentes responsables de evaluarlo (1 o 2), por etapa. */
  responsables: string[];
}
export interface Trimestre { id: string; nombre: string; numero: 1 | 2 | 3; cerrado: boolean }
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
export interface Participacion {
  id: string; alumnoId: string; trimestreId: string; turno: number; escenarioId: string;
  responsables: string[]; estado: 'Pendent' | 'En cors' | 'Acabada' | 'ABSENT';
  /** indicadorId → 1..4 o 'NO' (Non observat) */
  notas: Record<string, number | 'NO'>;
}
export interface Ajuste { alumnoId: string; trimestreId: string; objetivo: string; valor: number; motivo: string; autor: string; calculada: number | null }
export interface Registro { at: string; quien: string; accion: string; detalle: string }

export const DOCENTES: Docente[] = [
  { id: 'd-admin', nombre: 'Direccion (demo)', rol: 'admin' },
  { id: 'd-t4a', nombre: 'Mèstra Aura', rol: 'tutor' },
  { id: 'd-t4b', nombre: 'Mèstre Bòrt', rol: 'tutor' },
  { id: 'd-t5a', nombre: 'Mèstra Cèlia', rol: 'tutor' },
  { id: 'd-m1', nombre: 'Mèstre Dàrius', rol: 'mestre' },
  { id: 'd-m2', nombre: 'Mèstra Elna', rol: 'mestre' },
];

export const CLASES: Clase[] = [
  { id: 'c-4a', nombre: '4au A', nivel: '4au', tutorId: 'd-t4a' },
  { id: 'c-4b', nombre: '4au B', nivel: '4au', tutorId: 'd-t4b' },
  { id: 'c-5a', nombre: '5au A', nivel: '5au', tutorId: 'd-t5a' },
];

const NOMBRES = [
  'Arnau', 'Bruna', 'Carles', 'Dàlia', 'Eloi', 'Fèlix', 'Gina', 'Hug', 'Iris', 'Jan',
  'Laia', 'Marc', 'Nil', 'Olívia', 'Pau', 'Quim', 'Rita', 'Sergi', 'Tària', 'Uriel',
  'Vera', 'Xènia', 'Ona', 'Biel', 'Mia', 'Roc', 'Lia', 'Teo', 'Ada', 'Lèo',
];
const INICIALES = 'ABCDEFGHIJLMNOPRSTV';

export const ALUMNOS: Alumno[] = CLASES.flatMap((c, ci) =>
  Array.from({ length: 10 }, (_, i) => {
    const n = ci * 10 + i;
    return {
      id: `a-${c.id}-${i + 1}`,
      nombre: `${NOMBRES[n]} ${INICIALES[(n * 7) % INICIALES.length]}.`,
      claseId: c.id,
      codigo: `${c.nombre.replace(/\s/g, '')}-${String(i + 1).padStart(2, '0')}`.toUpperCase(),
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
  { id: 't1', nombre: '1èr trimèstre', numero: 1, cerrado: false },
  { id: 't2', nombre: '2au trimèstre', numero: 2, cerrado: false },
  { id: 't3', nombre: '3au trimèstre', numero: 3, cerrado: false },
];

export const TURNOS_INICIALES: TurnoDemo[] = [
  { id: 'r-1', trimestreId: 't1', numero: 1, nombre: 'Torn 1', abierto: false, niveles: ['4au', '5au'], escenarios: [] },
  { id: 'r-2', trimestreId: 't1', numero: 2, nombre: 'Torn 2', abierto: false, niveles: ['4au', '5au'], escenarios: [] },
  { id: 'r-3', trimestreId: 't1', numero: 3, nombre: 'Torn 3', abierto: true, niveles: ['4au', '5au'], escenarios: [] },
];

export const INDICADORES: Indicador[] = [
  ['1.1', 'Planifica eth trabalh e organize es materiaus', 'B1', 'Autonomia', 'A1', 'Aprene a aprene'],
  ['1.2', 'Persevère dauant des dificultats', 'B1', 'Autonomia', 'A1', 'Aprene a aprene'],
  ['2.1', 'Cooperé e escote es companhs', 'B2', 'Trabalh en equip', 'A2', 'Competéncia sociau'],
  ['2.2', 'Respècte es acòrds e es tòrns de paraula', 'B2', 'Trabalh en equip', 'A2', 'Competéncia sociau'],
  ['3.1', 'Explique çò qu’a hèt damb vocabulari adequat', 'B3', 'Comunicacion', 'A3', 'Comunicacion linguistica'],
  ['3.2', 'Formule preguntes e ipotèsis', 'B3', 'Comunicacion', 'A3', 'Comunicacion linguistica'],
].map(([codigo, texto, bloque, bloqueTitulo, area, areaTitulo]) =>
  ({ id: `i-${codigo}`, codigo, texto, bloque, bloqueTitulo, area, areaTitulo }));

/** Escenarios hechos el curso pasado (3au). */
export const HISTORICO: Historico[] = [
  ...ALUMNOS.filter((_, i) => i % 3 === 0).map(a => ({ alumnoId: a.id, escenarioId: 'e-ort', curso: '2025-2026' })),
  ...ALUMNOS.filter((_, i) => i % 4 === 1).map(a => ({ alumnoId: a.id, escenarioId: 'e-teatre', curso: '2025-2026' })),
];

const alumnosDe = (claseId: string) => ALUMNOS.filter(a => a.claseId === claseId);

/** Torns 1 y 2 (cerrados): elecciones enlazadas a evaluaciones. Torn 3 (abierto): algunas elecciones ya hechas. */
function eleccionesIniciales(): Eleccion[] {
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
  const t2: [string, string][] = [
    [a4[2].id, 'e-teatre'], [a4[3].id, 'e-teatre'], [a4[4].id, 'e-teatre'], [a4[5].id, 'e-ort'],
    [b4[1].id, 'e-radio'], [b4[2].id, 'e-radio'], [b4[5].id, 'e-radio'], [b4[6].id, 'e-radio'],
  ];
  t2.forEach(([alumnoId, escenarioId], i) => out.push({
    id: `el-${alumnoId}-3`, alumnoId, trimestreId: 't1', turno: 3, escenarioId, origen: 'Alumne', estado: 'Enregistrada',
    ...(i === 7 ? { origen: 'Mèstre' as const, excepcion: { tipo: 'cuarta' as const, por: 'd-t4b' } } : {}),
  }));
  return out;
}

function participacionesIniciales(elecciones: Eleccion[]): Participacion[] {
  const out: Participacion[] = [];
  let semilla = 7;
  const azar = () => { semilla = (semilla * 9301 + 49297) % 233280; return semilla / 233280; };
  for (const e of elecciones.filter(e => e.turno <= 2 && e.escenarioId)) {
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
  return out;
}

export function estadoInicial() {
  const elecciones = eleccionesIniciales();
  return {
    turnos: TURNOS_INICIALES,
    elecciones,
    participaciones: participacionesIniciales(elecciones),
    ajustes: [] as Ajuste[],
    registro: [
      { at: '2026-11-20T09:12:00', quien: 'Mèstre Bòrt', accion: '4a plaça (tutor)', detalle: '4au B · Ràdio · Torn 3' },
    ] as Registro[],
  };
}
export type EstadoDemo = ReturnType<typeof estadoInicial>;
