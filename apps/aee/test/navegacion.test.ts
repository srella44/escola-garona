import { describe, expect, it } from 'vitest';
import {
  barraInferior, caraDeVista, caraGuardada, entradasMonitor, guardarCara, inicioDe, resolverVista, rolesDeCara, tieneInterruptor, type Roles,
} from '../src/navegacion';

/*
 * Menú por rol (ADR 0020): «Inici» es el inicio de monitor de quien da clases; la administración que no da
 * clases entra en la Consòla; cada destino sale una sola vez en cada superficie del menú.
 */
const MONITOR: Roles = { admin: false, imparte: true };
const AMBOS: Roles = { admin: true, imparte: true };
const ADMIN: Roles = { admin: true, imparte: false };

describe('navegación por rol', () => {
  it('inicio: «Inici» para quien da clases, la Consòla para quien solo administra', () => {
    expect(inicioDe(MONITOR)).toBe('ara');
    expect(inicioDe(AMBOS)).toBe('ara');
    expect(inicioDe(ADMIN)).toBe('consola');
  });

  it('nombres antiguos y pantallas que el rol no tiene llevan a su inicio', () => {
    for (const r of [MONITOR, AMBOS, ADMIN]) {
      expect(resolverVista('inici', r)).toBe(inicioDe(r));
      expect(resolverVista('mas', r)).toBe(r.admin ? 'consola' : 'ara');
    }
    expect(resolverVista('familhes', MONITOR)).toBe('ara');
    expect(resolverVista('consola', MONITOR)).toBe('ara');
    expect(resolverVista('mes', ADMIN)).toBe('consola');
    expect(resolverVista('ara', ADMIN)).toBe('consola');
    expect(resolverVista('ara', AMBOS)).toBe('ara');
    expect(resolverVista('mes', AMBOS)).toBe('mes');
    expect(resolverVista('familhes', AMBOS)).toBe('familhes');
  });

  it('barra inferior: una por cara, sin repetir', () => {
    const ids = (r: Roles) => { const b = barraInferior(r); return [...b.izquierda, ...b.derecha].map(x => x.id); };
    expect(ids(MONITOR)).toEqual(['inici', 'mies']);
    expect(ids(ADMIN)).toEqual(['consola', 'familhes', 'sessions', 'mas']);
    for (const r of [MONITOR, ADMIN]) {
      const b = barraInferior(r);
      const destinos = [...b.izquierda, ...b.derecha].map(x => x.v ?? 'cajon');
      expect(new Set(destinos).size).toBe(destinos.length);
      if (!r.admin) expect(destinos.some(v => v === 'consola' || v === 'cajon')).toBe(false);
      if (!r.imparte) expect(destinos.some(v => v === 'ara' || v === 'mes')).toBe(false);
    }
  });

  it('interruptor de cara: solo administración + monitor; cada cara con los menús de un solo rol', () => {
    expect(tieneInterruptor(MONITOR)).toBe(false);
    expect(tieneInterruptor(ADMIN)).toBe(false);
    expect(tieneInterruptor(AMBOS)).toBe(true);
    expect(rolesDeCara(AMBOS, 'monitor')).toEqual(MONITOR);
    expect(rolesDeCara(AMBOS, 'consola')).toEqual(ADMIN);
    // Sin interruptor, la cara no cambia nada.
    expect(rolesDeCara(MONITOR, 'consola')).toEqual(MONITOR);
    expect(rolesDeCara(ADMIN, 'monitor')).toEqual(ADMIN);
    // Cara de monitor: «Inici»; cara de la Consòla: la Consòla; las pantallas de la otra cara llevan al inicio.
    expect(inicioDe(rolesDeCara(AMBOS, 'monitor'))).toBe('ara');
    expect(inicioDe(rolesDeCara(AMBOS, 'consola'))).toBe('consola');
    expect(resolverVista('familhes', rolesDeCara(AMBOS, 'monitor'))).toBe('ara');
    expect(resolverVista('mes', rolesDeCara(AMBOS, 'consola'))).toBe('consola');
    expect(caraDeVista('ara')).toBe('monitor');
    expect(caraDeVista('mes')).toBe('monitor');
    expect(caraDeVista('pagaments')).toBe('consola');
    expect(caraDeVista('inici')).toBeNull();
  });

  it('la cara se recuerda en el aparato (y sin almacenamiento, la de monitor)', () => {
    const datos = new Map<string, string>();
    const g = globalThis as { localStorage?: unknown };
    const antes = g.localStorage;
    g.localStorage = { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => { datos.set(k, v); } };
    try {
      expect(caraGuardada()).toBe('monitor');
      guardarCara('consola');
      expect(caraGuardada()).toBe('consola');
      g.localStorage = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('bloqueado'); } };
      expect(caraGuardada()).toBe('monitor');
      expect(() => guardarCara('consola')).not.toThrow();
    } finally {
      g.localStorage = antes;
    }
  });

  it('barra lateral: el bloque de monitor solo para quien da clases', () => {
    expect(entradasMonitor(MONITOR).map(e => e.v)).toEqual(['ara', 'mes']);
    expect(entradasMonitor(ADMIN)).toEqual([]);
  });
});
