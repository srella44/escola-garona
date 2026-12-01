import { describe, expect, it } from 'vitest';
import {
  ICONOS_ESCENARIO, abierta, agrupar, alternarTurnoAlumnado, cerrarParticipacion, deshacerRelleno, escenarioPublico, indicadoresDe, momentoDocente,
  notasEditables, ponerNotas, progresoIndicador, rellenarBloqueGrupo, siguienteIndicadorGrupo, type EstadoEscenaris, type Resultado,
} from '../src';
import { INSTANTE_DEMO, estadoInicial } from '../src/semilla';

const T = INSTANTE_DEMO;
const s0 = estadoInicial();
const yo = (id: string) => s0.docentes.find(d => d.id === id)!;
const ok = (r: Resultado): EstadoEscenaris => {
  if (!r.ok) throw new Error(r.mensaje);
  return r.estado;
};
/** Un grupo de rúbrica (1.er trimestre) con evaluaciones abiertas de un docente. */
function grupoAbierto(s: EstadoEscenaris, docenteId: string) {
  return agrupar(s, s.participaciones.filter(p => p.responsables.includes(docenteId) && p.trimestreId === 't1'))
    .find(g => g.parts.filter(abierta).length >= 2)!;
}

describe('escenarios: color e icono', () => {
  it('cada escenario de la semilla tiene un icono de la lista y un color #RRGGBB, y la vista del alumno los lleva', () => {
    for (const e of s0.escenarios) {
      expect(ICONOS_ESCENARIO).toContain(e.icono);
      expect(e.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(escenarioPublico(s0, e.id)).toMatchObject({ icono: e.icono, color: e.color });
    }
    expect(new Set(s0.escenarios.map(e => e.icono)).size).toBe(s0.escenarios.length);
  });
  it('descriptores de nivel solo donde la rúbrica los tiene (4 niveles)', () => {
    const inds = s0.rubricas[0].indicadores;
    expect(inds.some(i => i.descriptores)).toBe(true);
    expect(inds.some(i => !i.descriptores)).toBe(true);
    for (const i of inds) if (i.descriptores) expect(i.descriptores).toHaveLength(4);
  });
});

describe('evaluar por indicador', () => {
  const docente = 'd-m1';
  const g = grupoAbierto(s0, docente);
  const inds = indicadoresDe(s0, g.parts[0]);
  const bloque = inds[0].bloque;

  it('«Tot eth blòc a 3» en el grupo: solo vacíos de evaluaciones editables, nunca pisa', () => {
    const conNota = g.parts.find(abierta)!;
    let s = ok(ponerNotas(s0, yo(docente), conNota.id, { [inds[0].id]: 1 }));
    const cambios = rellenarBloqueGrupo(s, yo(docente), s.participaciones.filter(p => g.parts.some(q => q.id === p.id)), bloque, 3);
    expect(cambios[conNota.id]?.[inds[0].id]).toBeUndefined();
    for (const [partId, c] of Object.entries(cambios)) {
      const p = s.participaciones.find(x => x.id === partId)!;
      expect(abierta(p)).toBe(true);
      for (const [indId, v] of Object.entries(c)) {
        expect(v).toBe(3);
        expect(p.notas[indId]).toBeUndefined();
        expect(inds.find(i => i.id === indId)!.bloque).toBe(bloque);
      }
      s = ok(ponerNotas(s, yo(docente), partId, c));
    }
    // Las acabadas no se tocan.
    for (const p of g.parts.filter(p => p.estado === 'Acabada')) expect(cambios[p.id]).toBeUndefined();
    // Otro docente sin responsabilidad no rellena nada.
    expect(Object.keys(rellenarBloqueGrupo(s, yo('d-t4a'), g.parts, bloque, 3)).length).toBe(0);
  });

  it('deshacer vacía solo lo que aún tiene el valor puesto', () => {
    const notas = { a: 3 as const, b: 2 as const };
    expect(deshacerRelleno(notas, { a: 3, b: 3, c: 3 })).toEqual({ a: null });
  });

  it('progreso del indicador y siguiente indicador con huecos', () => {
    const parts = g.parts;
    const p = progresoIndicador(parts, inds[0].id);
    expect(p.total).toBe(parts.filter(x => x.estado !== 'ABSENT').length);
    let s = s0;
    for (const x of parts.filter(q => notasEditables(s0, yo(docente), q))) s = ok(ponerNotas(s, yo(docente), x.id, { [inds[0].id]: 2 }));
    const ahora = s.participaciones.filter(x => parts.some(q => q.id === x.id));
    expect(siguienteIndicadorGrupo(s, yo(docente), inds, ahora, inds[0].id)).not.toBe(inds[0].id);
    // Todo completo → null.
    for (const x of ahora.filter(q => notasEditables(s, yo(docente), q))) {
      const c = Object.fromEntries(inds.filter(i => x.notas[i.id] === undefined).map(i => [i.id, 3]));
      s = ok(ponerNotas(s, yo(docente), x.id, c));
    }
    expect(siguienteIndicadorGrupo(s, yo(docente), inds, s.participaciones.filter(x => parts.some(q => q.id === x.id)))).toBeNull();
  });

  it('una evaluación acabada deja de ser editable', () => {
    const p = g.parts.find(abierta)!;
    let s = ok(ponerNotas(s0, yo(docente), p.id, { [inds[0].id]: 4 }));
    s = ok(cerrarParticipacion(s, yo(docente), p.id, T));
    expect(notasEditables(s, yo(docente), s.participaciones.find(x => x.id === p.id)!)).toBe(false);
  });
});

describe('momento del curso («Ara»)', () => {
  it('con trabajo de rúbrica abierto: el grupo con pendientes de total', () => {
    const m = momentoDocente(s0, yo('d-m1'));
    if (m.tipo !== 'avaluar' && m.tipo !== 'texto') throw new Error(m.tipo);
    expect(m.pendientes).toBeGreaterThan(0);
    expect(m.pendientes).toBeLessThanOrEqual(m.total);
    expect(m.siguiente.responsables).toContain('d-m1');
  });
  it('turno abierto al alumnado con alumnos de la tutoría sin escenario → elecciones primero', () => {
    const t = s0.turnos.find(x => x.trimestreId === 't3')!;
    const s = ok(alternarTurnoAlumnado(s0, s0.docentes.find(d => d.rol === 'admin')!, t.id, true, T));
    const m = momentoDocente(s, yo('d-t4a'));
    expect(m.tipo).toBe('eleccions');
    if (m.tipo === 'eleccions') {
      expect(m.claseId).toBe('c-4a');
      expect(m.abiertoAlumnado).toBe(true);
      expect(m.sinEscenario).toBeGreaterThan(0);
    }
  });
  it('sin evaluaciones ni huecos → al día', () => {
    const s: EstadoEscenaris = { ...s0, participaciones: [], turnos: [] };
    expect(momentoDocente(s, yo('d-m1')).tipo).toBe('aldia');
  });
});
