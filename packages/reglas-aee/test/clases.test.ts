import { describe, expect, it } from 'vitest';
import { agruparPorClase, compararClases, deudasVencidas, deudaVencida, SIN_CLASE_TXT, type Alumno } from '../src/index';
import { AHORA_DEMO, estadoInicial } from '../src/semilla';

describe('orden de las clases de la escuela', () => {
  it('I3 A, I3 B, I4…, 1èr…, 6au C; desconocidas después y sin clase al final', () => {
    const desordenadas = ['6au C', '1èr A', '', 'I4 A', '2au B', 'I3 B', 'Aula TEA', '10au', 'I3 A', '2au A', 'I5 A', '6au A', ' '];
    expect([...desordenadas].sort(compararClases)).toEqual(
      ['I3 A', 'I3 B', 'I4 A', 'I5 A', '1èr A', '2au A', '2au B', '6au A', '6au C', '10au', 'Aula TEA', '', ' '],
    );
  });
  it('acepta las formas que reconoce la importación («P4 B», «3º A»)', () => {
    expect(['3º A', 'P4 B', '1èr A'].sort(compararClases)).toEqual(['P4 B', '1èr A', '3º A']);
  });
});

describe('agruparPorClase', () => {
  const al = (id: string, clase: string): Alumno => ({ id, nombre: id, clase, nivel: '', estado: 'Actiu', archivado: false });
  it('grupos en el orden de la escuela, filas en el orden de entrada y «Sense classa» al final', () => {
    const filas = [al('z', '1èr A'), al('y', ''), al('x', 'I3 A'), al('w', '1èr A'), al('v', '  ')];
    const g = agruparPorClase(filas, a => a.clase);
    expect(g.map(x => x.titulo)).toEqual(['I3 A', '1èr A', SIN_CLASE_TXT]);
    expect(g[1].filas.map(a => a.id)).toEqual(['z', 'w']);
    expect(g[2].clase).toBe('');
    expect(g[2].filas.map(a => a.id)).toEqual(['y', 'v']);
  });
  it('460 alumnos en 22 clases: un solo recorrido, rápido', () => {
    const clases = ['I3', 'I4', 'I5', '1èr', '2au', '3au', '4au', '5au', '6au'].flatMap(n => ['A', 'B', 'C'].map(l => `${n} ${l}`)).slice(0, 22);
    const muchos = Array.from({ length: 460 }, (_, i) => al(`a${i}`, clases[(i * 7) % clases.length]));
    const t0 = Date.now();
    const g = agruparPorClase(muchos, a => a.clase);
    expect(Date.now() - t0).toBeLessThan(50);
    expect(g).toHaveLength(22);
    expect(g.reduce((t, x) => t + x.filas.length, 0)).toBe(460);
    expect(g[0].titulo).toBe('I3 A');
  });
});

describe('deudasVencidas', () => {
  it('da lo mismo que `deudaVencida` alumno por alumno', () => {
    const s = estadoInicial();
    const m = deudasVencidas(s, AHORA_DEMO);
    expect(m.size).toBeGreaterThan(0);
    for (const a of s.alumnos) expect(m.get(a.id) ?? 0).toBe(deudaVencida(s, a.id, AHORA_DEMO));
  });
});
