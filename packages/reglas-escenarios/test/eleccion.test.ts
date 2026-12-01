import { describe, expect, it } from 'vitest';
import {
  validarEleccion, ocupacion, turnoAbiertoParaAlumnado, etapaDe, textoOcupacion, estadoOcupacion,
  type Plaza, type ClaseNivel, type PeticionEleccion, type ContextoEleccion,
} from '../src';

// Datos ficticios.
const clases: ClaseNivel[] = [
  { id: '4A', nivel: '4au' }, { id: '4B', nivel: '4au' }, { id: '5A', nivel: '5au' },
];
const plaza = (alumnoId: string, claseId: string, escenarioId = 'taller', turno = 1, trimestreId = 'T1', origen: Plaza['origen'] = 'eleccion'): Plaza =>
  ({ alumnoId, claseId, escenarioId, trimestreId, turno, origen });
const llenar = (claseId: string, n: number, escenarioId = 'taller') =>
  Array.from({ length: n }, (_, i) => plaza(`${claseId}-${i}`, claseId, escenarioId));

const peticion = (over: Partial<PeticionEleccion> = {}): PeticionEleccion => ({
  rol: 'alumno', alumnoId: 'nou', claseId: '4A', nivel: '4au',
  escenarioId: 'taller', trimestreId: 'T1', turno: 1, ...over,
});
const contexto = (plazasCurso: Plaza[], extra: Partial<ContextoEleccion> = {}): ContextoEleccion =>
  ({ plazasCurso, historial: plazasCurso, clases, corrigiendo: false, ...extra });

describe('no repetir escenario', () => {
  it('bloquea un escenario hecho en un curso anterior, para cualquier rol', () => {
    const anterior = plaza('nou', '3A-antic', 'taller', 2, 'T-curs-passat', 'evaluacion');
    for (const rol of ['alumno', 'tutor', 'admin'] as const) {
      const r = validarEleccion(peticion({ rol, plazaExcepcional: true, motivo: 'x' }),
        contexto([], { historial: [anterior] }));
      expect(r).toEqual({ ok: false, error: 'JA_REALIZAT' });
    }
  });
  it('bloquea un escenario elegido en otro turno del mismo curso', () => {
    const r = validarEleccion(peticion({ turno: 2 }), contexto([plaza('nou', '4A', 'taller', 1)]));
    expect(r).toMatchObject({ ok: false, error: 'JA_REALIZAT' });
  });
  it('al corregir, la elección del mismo turno no cuenta contra sí misma', () => {
    const r = validarEleccion(peticion({ rol: 'tutor' }),
      contexto([plaza('nou', '4A', 'taller', 1)], { corrigiendo: true }));
    expect(r).toMatchObject({ ok: true, tipo: 'normal' });
  });
  it('al corregir, una evaluación del mismo turno sí cuenta', () => {
    const r = validarEleccion(peticion({ rol: 'tutor' }),
      contexto([plaza('nou', '4A', 'taller', 1, 'T1', 'evaluacion')], { corrigiendo: true }));
    expect(r).toMatchObject({ ok: false, error: 'JA_REALIZAT' });
  });
});

describe('cupo de 3 por clase, escenario y turno', () => {
  it('deja entrar hasta la 3.ª plaza', () => {
    expect(validarEleccion(peticion(), contexto(llenar('4A', 2)))).toMatchObject({ ok: true, ocupadasDespues: 3 });
  });
  it('la 4.ª es COMPLÈT para el alumno aunque pida excepción', () => {
    expect(validarEleccion(peticion({ plazaExcepcional: true }), contexto(llenar('4A', 3))))
      .toEqual({ ok: false, error: 'COMPLET' });
  });
  it('cada turno tiene sus propias 3 plazas', () => {
    expect(validarEleccion(peticion({ turno: 2 }), contexto(llenar('4A', 3)))).toMatchObject({ ok: true });
  });
  it('cada clase tiene su propio cupo', () => {
    expect(validarEleccion(peticion({ claseId: '4B' }), contexto(llenar('4A', 3)))).toMatchObject({ ok: true });
  });
  it('elección y evaluación del mismo alumno cuentan una sola vez', () => {
    const plazas = [plaza('a', '4A'), plaza('a', '4A', 'taller', 1, 'T1', 'evaluacion'), plaza('b', '4A')];
    expect(ocupacion(plazas, { claseId: '4A', escenarioId: 'taller', trimestreId: 'T1', turno: 1 })).toBe(2);
  });
  it('sin pedir excepción, el tutor también recibe COMPLÈT', () => {
    expect(validarEleccion(peticion({ rol: 'tutor' }), contexto(llenar('4A', 3))))
      .toEqual({ ok: false, error: 'COMPLET' });
  });
});

describe('4.ª plaza del tutor: una clase por nivel', () => {
  it('el tutor puede dar la 4.ª', () => {
    expect(validarEleccion(peticion({ rol: 'tutor', plazaExcepcional: true }), contexto(llenar('4A', 3))))
      .toEqual({ ok: true, tipo: 'cuarta', ocupadasDespues: 4 });
  });
  it('no si otra clase del mismo nivel ya la usa', () => {
    const plazas = [...llenar('4A', 3), ...llenar('4B', 4)];
    expect(validarEleccion(peticion({ rol: 'tutor', plazaExcepcional: true }), contexto(plazas)))
      .toEqual({ ok: false, error: 'CUARTA_OCUPADA_EN_EL_NIVEL', claseConCuarta: '4B' });
  });
  it('una clase de otro nivel no cuenta', () => {
    const plazas = [...llenar('4A', 3), ...llenar('5A', 4)];
    expect(validarEleccion(peticion({ rol: 'tutor', plazaExcepcional: true }), contexto(plazas)))
      .toMatchObject({ ok: true, tipo: 'cuarta' });
  });
  it('otro escenario u otro turno de la otra clase no cuenta', () => {
    const plazas = [...llenar('4A', 3), ...llenar('4B', 4, 'hort')];
    expect(validarEleccion(peticion({ rol: 'tutor', plazaExcepcional: true }), contexto(plazas)))
      .toMatchObject({ ok: true, tipo: 'cuarta' });
  });
  it('el tutor no puede dar la 5.ª', () => {
    expect(validarEleccion(peticion({ rol: 'tutor', plazaExcepcional: true }), contexto(llenar('4A', 4))))
      .toEqual({ ok: false, error: 'SOLO_ADMINISTRACION' });
  });
});

describe('administración: plazas sin tope, con motivo', () => {
  it('exige motivo', () => {
    expect(validarEleccion(peticion({ rol: 'admin', plazaExcepcional: true, motivo: '  ' }), contexto(llenar('4A', 3))))
      .toEqual({ ok: false, error: 'MOTIVO_OBLIGATORIO' });
  });
  it('puede dar la 5.ª o más', () => {
    expect(validarEleccion(peticion({ rol: 'admin', plazaExcepcional: true, motivo: 'Necessitat educativa' }), contexto(llenar('4A', 6))))
      .toEqual({ ok: true, tipo: 'administracion', ocupadasDespues: 7 });
  });
  it('puede dar la 4.ª aunque otra clase del nivel ya la tenga', () => {
    const plazas = [...llenar('4A', 3), ...llenar('4B', 4)];
    expect(validarEleccion(peticion({ rol: 'admin', plazaExcepcional: true, motivo: 'Motiu' }), contexto(plazas)))
      .toMatchObject({ ok: true, tipo: 'administracion' });
  });
  it('sin plaza libre ni excepción pedida, COMPLÈT', () => {
    expect(validarEleccion(peticion({ rol: 'admin' }), contexto(llenar('4A', 3))))
      .toEqual({ ok: false, error: 'COMPLET' });
  });
});

describe('alumno', () => {
  it('no puede corregir una elección confirmada', () => {
    expect(validarEleccion(peticion(), contexto([plaza('nou', '4A', 'hort')], { corrigiendo: true })))
      .toEqual({ ok: false, error: 'ELECCION_CONFIRMADA' });
  });
});

describe('turnos', () => {
  const base = { abierto: true, forzarApertura: false, apertura: null, cierre: null, niveles: [], escenarios: [] };
  const ahora = Date.parse('2026-12-01T10:00:00+01:00');
  it('respeta la ventana', () => {
    expect(turnoAbiertoParaAlumnado({ ...base, apertura: '2026-12-01T09:00:00+01:00', cierre: '2026-12-01T11:00:00+01:00' }, ahora)).toBe(true);
    expect(turnoAbiertoParaAlumnado({ ...base, cierre: '2026-12-01T10:00:00+01:00' }, ahora)).toBe(false);
    expect(turnoAbiertoParaAlumnado({ ...base, apertura: '2026-12-02T00:00:00+01:00' }, ahora)).toBe(false);
  });
  it('cerrado si no está abierto, aunque se fuerce', () => {
    expect(turnoAbiertoParaAlumnado({ ...base, abierto: false, forzarApertura: true }, ahora)).toBe(false);
  });
  it('forzar apertura ignora las fechas', () => {
    expect(turnoAbiertoParaAlumnado({ ...base, forzarApertura: true, cierre: '2020-01-01T00:00:00Z' }, ahora)).toBe(true);
  });
  it('una fecha inválida cierra el turno', () => {
    expect(turnoAbiertoParaAlumnado({ ...base, cierre: 'no es data' }, ahora)).toBe(false);
  });
});

describe('etapas y ocupación', () => {
  it('clasifica niveles', () => {
    expect(etapaDe('I5')).toBe('Infantila');
    expect(etapaDe('3au')).toBe('Cicle iniciau');
    expect(etapaDe('4au')).toBe('Cicle superior');
  });
  it('texto y estado', () => {
    expect(textoOcupacion(5)).toBe('5/3');
    expect([2, 3, 4].map(estadoOcupacion)).toEqual(['libre', 'completo', 'excepcion']);
  });
});
