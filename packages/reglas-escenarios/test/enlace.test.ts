import { describe, expect, it } from 'vitest';
import { estadoInicial } from '../src/semilla';
import { exportacionTutoria, type EstadoEscenaris } from '../src';

/* Exportación para Tutoria (ADR 0022): alcance = tutoría efectiva; datos mínimos. Semilla ficticia. */

const conHoy = (s: EstadoEscenaris): EstadoEscenaris => ({ ...s, hoy: '2027-02-15' });

describe('exportacionTutoria', () => {
  it('solo la tutoría efectiva; elecciones sin evaluación con estat null; sin elecciones ABSENT', () => {
    const s = conHoy(estadoInicial());
    const e = exportacionTutoria(s, 'd-t4a', '2027-02-15T09:00:00.000Z');
    expect(e.classes.map(c => c.id)).toEqual(['c-4a']);
    expect(e.alumnes.every(a => a.classeId === 'c-4a')).toBe(true);
    expect(e.participacions.length).toBeGreaterThan(0);
    const ids = new Set(e.alumnes.map(a => a.id));
    expect(e.participacions.every(p => ids.has(p.alumneId))).toBe(true);
    // Cada escenario e indicador citado viene en el catálogo de la exportación (y solo esos).
    expect(e.participacions.every(p => e.escenaris.some(x => x.id === p.escenariId))).toBe(true);
    const usados = new Set(e.participacions.flatMap(p => Object.keys(p.notes)));
    expect(new Set(e.indicadors.map(i => i.id))).toEqual(usados);
    const sinEval = { ...s, participaciones: [] };
    const e2 = exportacionTutoria(sinEval, 'd-t4a', '');
    expect(e2.participacions.every(p => p.estat === null && !Object.keys(p.notes).length)).toBe(true);
    const absent = { ...s, elecciones: s.elecciones.map(x => ({ ...x, estado: 'ABSENT' as const, escenarioId: null })), participaciones: [] };
    expect(exportacionTutoria(absent, 'd-t4a', '').participacions).toEqual([]);
  });

  it('con una baja vigente exporta el sustituto; la titular y la dirección sin tutoría, nada', () => {
    const s = conHoy({ ...estadoInicial(), sustituciones: [{ id: 'b1', titularId: 'd-t4a', sustitutoId: 'd-m2', inicio: '2027-02-01', finPrevista: null, fin: null }] });
    expect(exportacionTutoria(s, 'd-m2', '').classes.map(c => c.id)).toEqual(['c-4a']);
    expect(exportacionTutoria(s, 'd-t4a', '').alumnes).toEqual([]);
    expect(exportacionTutoria(s, 'd-admin', '').alumnes).toEqual([]);
    const texto = JSON.stringify(exportacionTutoria(s, 'd-m2', ''));
    for (const x of ['usuari', 'usuario', 'responsables', 'Mèstra']) expect(texto).not.toContain(x);
  });
});
