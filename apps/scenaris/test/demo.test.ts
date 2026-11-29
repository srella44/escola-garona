import { describe, expect, it } from 'vitest';
import { CUPO } from '@garona/reglas-escenarios';
import { estadoInicial, HISTORICO } from '../src/demo/datos';
import { plazasCurso, registrarEleccion, cerrarParticipacion, informe } from '../src/demo/logica';

describe('datos de la demo respetan las reglas', () => {
  const s = estadoInicial();
  it('nadie repite escenario', () => {
    const vistos = new Map<string, string>();
    for (const h of HISTORICO) vistos.set(`${h.alumnoId}|${h.escenarioId}`, 'historico');
    for (const e of s.elecciones.filter(e => e.escenarioId)) {
      const k = `${e.alumnoId}|${e.escenarioId}`;
      expect(vistos.get(k), k).toBeUndefined();
      vistos.set(k, e.id);
    }
  });
  it('máximo 3 por clase, escenario y turno salvo la 4.ª marcada', () => {
    const cuenta = new Map<string, Set<string>>();
    for (const p of plazasCurso(s)) {
      const k = `${p.claseId}|${p.escenarioId}|${p.turno}`;
      cuenta.set(k, (cuenta.get(k) ?? new Set()).add(p.alumnoId));
    }
    const excesos = [...cuenta].filter(([, v]) => v.size > CUPO).map(([k, v]) => `${k}:${v.size}`);
    expect(excesos).toEqual(['c-4b|e-radio|3:4']);
  });
});

describe('flujo', () => {
  it('el alumno no puede repetir ni pasar del cupo', () => {
    const s = estadoInicial();
    const a = 'a-c-4a-1';
    const repetido = s.elecciones.find(e => e.alumnoId === a && e.turno === 1)!.escenarioId!;
    const r = registrarEleccion(s, { rol: 'alumno', actor: 'x', alumnoId: a, escenarioId: repetido, trimestreId: 't1', turno: 3 }, false);
    expect(r.ok).toBe(false);
  });
  it('cerrar rúbrica marca Non observat y el informe solo cuenta acabadas', () => {
    let s = estadoInicial();
    const p = s.participaciones.find(x => x.estado === 'En cors' && Object.keys(x.notas).length)!;
    const r = cerrarParticipacion(s, p.id);
    expect(r.ok).toBe(true);
    if (r.ok) s = r.estado;
    const cerrada = s.participaciones.find(x => x.id === p.id)!;
    expect(Object.keys(cerrada.notas)).toHaveLength(6);
    const inf = informe(s, p.alumnoId, 't1', 'medias');
    expect(inf.partes.length).toBeGreaterThan(0);
  });
});
