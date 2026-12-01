import { describe, expect, it } from 'vitest';
import { cifrasClase, filasClase, gruposPorEscenario, gruposPorEstado, pendientesClase, trimestreActual, turnoActual } from '../src';
import { estadoInicial } from '../src/semilla';

const s0 = estadoInicial();

describe('pestaña «Classes»', () => {
  it('trimestre y turno de ahora', () => {
    const t = trimestreActual(s0)!;
    expect(s0.participaciones.some(p => p.trimestreId === t.id && (p.estado === 'Pendent' || p.estado === 'En cors'))).toBe(true);
    expect(turnoActual(s0, 't3')).toBe(1);
    expect(turnoActual(s0, 'no-hi-es')).toBeNull();
    const abierto = { ...s0, turnos: s0.turnos.map(x => (x.id === 'r-2' ? { ...x, abierto: true } : x)) };
    expect(turnoActual(abierto, 't1')).toBe(2);
  });

  it('una fila por alumno con su estado; cifras y grupos cuadran', () => {
    const t = trimestreActual(s0)!;
    const turno = turnoActual(s0, t.id, 'c-4a');
    const f = filasClase(s0, 'c-4a', t.id, turno);
    expect(f.length).toBe(s0.alumnos.filter(a => a.claseId === 'c-4a').length);
    const c = cifrasClase(f);
    const g = gruposPorEstado(f);
    expect(g.pendientes.length).toBe(c.pendentes);
    expect(g.avaluados.length).toBe(c.avaloradi);
    expect(g.pendientes.length + g.sinEscenario.length + g.sinFicha.length + g.avaluados.length + g.otros.length).toBe(f.length);
    const e = gruposPorEscenario(s0, f);
    expect(e.escenarios.reduce((n, x) => n + x.filas.length, 0) + e.sin.length).toBe(f.length);
    // T3 sin elecciones aún: todos «sense».
    const t3 = filasClase(s0, 'c-4a', 't3', 1);
    expect(cifrasClase(t3).senseScenari).toBe(t3.length);
    expect(pendientesClase(s0, 'c-4a', 't3')).toEqual({ pendientes: 0, total: 0 });
    expect(pendientesClase(s0, 'c-4a', t.id).pendientes).toBeGreaterThan(0);
    // El turno por defecto de la clase es uno con trabajo pendiente.
    expect(c.pendentes).toBeGreaterThan(0);
  });
});
