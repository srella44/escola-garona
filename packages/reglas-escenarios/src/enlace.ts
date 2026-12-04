import { clasesDeInformes } from './momento';
import type { EstadoEscenaris, Nota, Participacion } from './tipos';

/*
 * Enlace con Tutoria (ADR 0022): lo que un tutor exporta, solo lectura, de SU tutoría efectiva del curso actual
 * (`clasesDeInformes`: también el sustituto de un tutor de baja, en su lugar; la titular de baja, nada). Datos
 * mínimos: nombre del alumnado y su clase, escenarios por trimestre y turno, notas de la rúbrica con el texto del
 * indicador y los informes (texto compartido, texto para las familias y estado). Nunca usuarios escolares, PIN,
 * docentes, otras clases ni datos de contacto.
 */

export const VERSION_EXPORTACION = 1;

export interface ExportacionTutoria {
  versio: typeof VERSION_EXPORTACION;
  generat: string;
  curs: { id: string; nom: string };
  trimestres: { id: string; numero: 1 | 2 | 3; nom: string; mode: 'rubrica' | 'escrita'; barrat: boolean }[];
  classes: { id: string; nom: string; nivell: string; grup: string }[];
  alumnes: { id: string; nom: string; cognoms: string; nomComplet: string; classeId: string }[];
  escenaris: { id: string; nom: string }[];
  indicadors: { id: string; codi: string; texte: string; bloc: string; blocTitol: string; area: string; areaTitol: string }[];
  /** Un escenario de un alumno en un trimestre y turno; `estat` null = elegido y aún sin evaluación. */
  participacions: { alumneId: string; trimestreId: string; torn: number; escenariId: string; estat: Participacion['estado'] | null; notes: Record<string, Nota> }[];
  informes: { alumneId: string; trimestreId: string; estat: string; texteCompartit: string; texteFamilies: string | null }[];
}

export function exportacionTutoria(s: EstadoEscenaris, docenteId: string, instante: string): ExportacionTutoria {
  const classes = clasesDeInformes(s, { id: docenteId });
  const ids = new Set(classes.map(c => c.id));
  const alumnes = s.alumnos.filter(a => ids.has(a.claseId));
  const vivos = new Set(alumnes.map(a => a.id));
  const tris = new Set(s.trimestres.map(t => t.id));
  const participacions: ExportacionTutoria['participacions'] = [];
  for (const e of s.elecciones) {
    if (!vivos.has(e.alumnoId) || !tris.has(e.trimestreId) || !e.escenarioId || e.estado === 'ABSENT') continue;
    const p = s.participaciones.find(x => x.eleccionId === e.id)
      ?? s.participaciones.find(x => x.alumnoId === e.alumnoId && x.trimestreId === e.trimestreId && x.turno === e.turno);
    participacions.push({ alumneId: e.alumnoId, trimestreId: e.trimestreId, torn: e.turno, escenariId: e.escenarioId, estat: p?.estado ?? null, notes: { ...(p?.notas ?? {}) } });
  }
  // Evaluaciones sin elección a la vista (no debería pasar): también cuentan.
  for (const p of s.participaciones) {
    if (!vivos.has(p.alumnoId) || !tris.has(p.trimestreId)) continue;
    if (participacions.some(x => x.alumneId === p.alumnoId && x.trimestreId === p.trimestreId && x.torn === p.turno)) continue;
    participacions.push({ alumneId: p.alumnoId, trimestreId: p.trimestreId, torn: p.turno, escenariId: p.escenarioId, estat: p.estado, notes: { ...p.notas } });
  }
  participacions.sort((a, b) => a.alumneId.localeCompare(b.alumneId) || a.trimestreId.localeCompare(b.trimestreId) || a.torn - b.torn);
  const usados = new Set(participacions.flatMap(p => Object.keys(p.notes)));
  const indicadors = s.rubricas.flatMap(r => r.indicadores).filter((i, k, xs) => usados.has(i.id) && xs.findIndex(y => y.id === i.id) === k)
    .map(i => ({ id: i.id, codi: i.codigo, texte: i.texto, bloc: i.bloque, blocTitol: i.bloqueTitulo, area: i.area, areaTitol: i.areaTitulo }));
  const esc = new Set(participacions.map(p => p.escenariId));
  return {
    versio: VERSION_EXPORTACION,
    generat: instante,
    curs: { id: s.curso.id, nom: s.curso.nombre },
    trimestres: s.trimestres.map(t => ({ id: t.id, numero: t.numero, nom: t.nombre, mode: t.modo, barrat: t.cerrado })),
    classes: classes.map(c => ({ id: c.id, nom: c.nombre, nivell: c.nivel, grup: c.grupo })),
    alumnes: alumnes.map(a => ({
      id: a.id, nom: a.nombrePila ?? a.nombre, cognoms: a.apellidos ?? '', nomComplet: a.nombre, classeId: a.claseId,
    })),
    escenaris: s.escenarios.filter(e => esc.has(e.id)).map(e => ({ id: e.id, nom: e.nombre })),
    indicadors,
    participacions,
    informes: s.documentos.filter(d => vivos.has(d.alumnoId) && tris.has(d.trimestreId))
      .map(d => ({ alumneId: d.alumnoId, trimestreId: d.trimestreId, estat: d.estado, texteCompartit: d.texto, texteFamilies: d.textoFamilias })),
  };
}
