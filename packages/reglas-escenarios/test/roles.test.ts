import { describe, expect, it } from 'vitest';
import {
  alternarTurnoAlumnado, asignarResponsables, asignarTutor, cerrarTrimestre, clasesParaElecciones, crearSustitucion, crearTurno, esDireccion,
  fijarFormaCaratula, fijarModoMedia, guardarAlumno, importarDocentes, ponerNotas, previaImportacionDocentes, puedeAsignar, puedeEvaluar,
  enlazarPendientes, MOTIVO_EN_CAMIN, SOLO_ADMIN_WEB, pendientesDeEnlace, reabrirParticipacion, registrarEleccion, marcarNoRealizado, escenariosDe, tareasEleccion, momentoDocente, informesPorRevisar, pendientesConsola, evaluable, suprimirEleccion, MENSAJE_TORN_BARRAT, MENSAJE_CORRECCION, MENSAJE_FORA_TUTORIA, poderesNecesarios, ciclosDe, recortarACiclos, MENSAJE_FORA_GROP, MENSAJE_MOTIU_EXCEPCION, poderParticipacion, poderInforme, puedeRegistrarEnTurno, estadoTurno, fijarEstadoTurno, type Docente, type EstadoEscenaris, type Resultado, type RolDocente,
} from '../src';
import { INSTANTE_DEMO, estadoInicial } from '../src/semilla';

/*
 * La administración decide EXACTAMENTE lo mismo que la dirección en todas las reglas (más la gestión de cuentas,
 * solo suya). Cada acción de la dirección, con los dos roles; y un docente sin cargo no puede.
 */

const T = INSTANTE_DEMO;
const s0 = estadoInicial();
const como = (rol: RolDocente): Docente => ({ id: 'd-admin', nombre: 'Direccion (demo)', rol });
const sinCargo: Docente = { id: 'd-m2', nombre: 'Mèstra Elna', rol: 'mestre' };

/** 5 alumnos de 4au A que aún no han hecho un escenario, y ese escenario. */
function cinco(s: EstadoEscenaris) {
  for (const e of s.escenarios) {
    const hecho = new Set([...s.elecciones, ...s.historico].filter(x => x.escenarioId === e.id).map(x => x.alumnoId));
    const libres = s.alumnos.filter(a => a.claseId === 'c-4a' && !hecho.has(a.id) && !s.elecciones.some(x => x.alumnoId === a.id && x.trimestreId === 't3' && x.turno === 1));
    if (libres.length >= 5) return { esc: e.id, alumnos: libres.slice(0, 5) };
  }
  throw new Error('semilla sin hueco');
}

const acciones: [string, (s: EstadoEscenaris, d: Docente) => Resultado<object>][] = [
  ['turno nuevo', (s, d) => crearTurno(s, d, 't3', 'r-nou', T)],
  ['regla de la media', (s, d) => fijarModoMedia(s, d, 'celdas', T)],
  ['barrar el trimestre', (s, d) => cerrarTrimestre(s, d, 't3', true, T)],
  ['reabrir una evaluación acabada', (s, d) => reabrirParticipacion(s, { ...d, excepcion: { motivo: 'Prova' } }, s.participaciones.find(p => p.estado === 'Acabada')!.id, T)],
  ['evaluar cualquier escenario', (s, d) => ponerNotas(s, { ...d, excepcion: {} }, s.participaciones.find(p => p.estado === 'En cors' && !p.responsables.includes('d-m2'))!.id, { 'i-1': 3 })],
  ['5.ª plaza con motivo', (s, d) => {
    const { esc, alumnos } = cinco(s);
    let st = s;
    for (const [i, a] of alumnos.entries()) {
      const r = registrarEleccion(st, { alumnoId: a.id, escenarioId: esc, trimestreId: 't3', turno: 1, plazaExcepcional: i >= 3, motivo: i >= 3 ? 'Prova' : undefined, excepcion: { motivo: 'Prova de correccion' } }, d, T);
      if (!r.ok) return r;
      st = r.estado;
    }
    return { ok: true, estado: st };
  }],
  ['alta de alumno', (s, d) => guardarAlumno(s, d, null, { nombrePila: 'Nil', apellidos: 'Prova', claseId: 'c-4a', usuario: 'n.prova2017' }, 'a-nou', T)],
  ['tutor de una clase', (s, d) => asignarTutor(s, d, 'c-6au-a', 'd-m2', T)],
  ['responsables de un escenario', (s, d) => asignarResponsables(s, d, 'e-cuina', 'Infantila', ['d-m2', 'd-m1'], T)],
  ['forma de las carátulas', (s, d) => fijarFormaCaratula(s, d, 'arc', T)],
  ['baja temporal', (s, d) => crearSustitucion(s, d, { titularId: 'd-t4a', sustitutoId: 'd-m1', inicio: '2026-12-01', finPrevista: null }, 'b-1', T)],
];

describe('roles: administración = dirección', () => {
  it('esDireccion: dirección y administración, no el profesorado', () => {
    expect((['direccio', 'admin', 'mestre'] as const).map(r => esDireccion({ rol: r }))).toEqual([true, true, false]);
  });
  for (const rol of ['direccio', 'admin'] as const) {
    it.each(acciones)(`${rol} · %s`, (_n, f) => {
      const r = f(s0, como(rol));
      expect(r.ok ? '' : r.mensaje).toBe('');
    });
    it(`${rol} · registra en todas las clases con alumnado y evalúa todo`, () => {
      const d = como(rol);
      expect(s0.clases.filter(c => s0.alumnos.some(a => a.claseId === c.id)).every(c => puedeAsignar(s0, d, c.id))).toBe(true);
      expect(s0.participaciones.every(p => puedeEvaluar(s0, d, p))).toBe(true);
      expect(clasesParaElecciones(s0, d).map(c => c.id)).toEqual(['c-4a', 'c-4b', 'c-5a']);
    });
  }
  it.each(acciones.filter(([n]) => !['evaluar cualquier escenario', '5.ª plaza con motivo'].includes(n)))('mestre sense carga · %s: no', (_n, f) => {
    expect(f(s0, sinCargo).ok).toBe(false);
  });
  it('solo la administración gestiona cuentas (importar profesorado)', () => {
    const previa = previaImportacionDocentes(s0, [{ nombre: 'Lia Bosc', apellidos: '', usuario: '', rol: '', tutoria: '', escenarios: '' }]);
    expect(importarDocentes(s0, como('direccio'), previa, () => 'd-x', T).ok).toBe(false);
    expect(importarDocentes(s0, como('admin'), previa, () => 'd-x', T).ok).toBe(true);
  });
});

describe('«Assignar scenaris»: la tutoría aunque no tenga alumnado', () => {
  it('un tutor (también de la administración) ve su clase vacía; la dirección, además las que tienen alumnado', () => {
    const s = { ...s0, clases: s0.clases.map(c => (c.id === 'c-4au-b' || c.nombre === '6au A' ? { ...c, tutorId: 'd-admin' } : c)) };
    const ids = clasesParaElecciones(s, como('admin')).map(c => c.nombre);
    expect(ids).toEqual(['4au A', '4au B', '5au A', '6au A']);
    const sinAlumnado = { ...s0, alumnos: [], clases: s0.clases.map(c => (c.nombre === '6au A' ? { ...c, tutorId: 'd-admin' } : c)) };
    expect(clasesParaElecciones(sinAlumnado, como('admin')).map(c => c.nombre)).toEqual(['6au A']);
    expect(clasesParaElecciones(sinAlumnado, como('direccio')).map(c => c.nombre)).toEqual(['6au A']);
    const mestre: Docente = { id: 'd-m2', nombre: 'Mèstra Elna', rol: 'mestre' };
    expect(clasesParaElecciones(sinAlumnado, mestre)).toEqual([]);
    const tutorVacia = { ...sinAlumnado, clases: sinAlumnado.clases.map(c => (c.nombre === '5au B' ? { ...c, tutorId: 'd-m2' } : c)) };
    expect(clasesParaElecciones(tutorVacia, mestre).map(c => c.nombre)).toEqual(['5au B']);
    expect(puedeAsignar(tutorVacia, mestre, 'c-5au-b')).toBe(true);
  });
});

describe('«Es mèns scenaris»: elecciones sin evaluación y enlace al dar responsables', () => {
  /** Codina sin responsables en Cicle superior y una elección de 4au A en el 3.er trimestre, torn 1. */
  function preparar() {
    const s = { ...s0, escenarios: s0.escenarios.map(e => (e.id === 'e-cuina' ? { ...e, responsables: { ...e.responsables, 'Cicle superior': [] } } : e)) };
    const hecho = new Set([...s.elecciones, ...s.historico].filter(x => x.escenarioId === 'e-cuina').map(x => x.alumnoId));
    const a = s.alumnos.find(x => x.claseId === 'c-4a' && !hecho.has(x.id) && !s.elecciones.some(e => e.alumnoId === x.id && e.trimestreId === 't3' && e.turno === 1))!;
    const r = registrarEleccion(s, { alumnoId: a.id, escenarioId: 'e-cuina', trimestreId: 't3', turno: 1, excepcion: { motivo: 'Prova' } }, como('admin'), T);
    if (!r.ok) throw new Error(r.mensaje);
    return { s: r.estado, a };
  }
  it('sin responsables: la elección queda esperando, con su causa; al asignarlos se enlaza sola', () => {
    const { s, a } = preparar();
    expect(s.participaciones.some(p => p.alumnoId === a.id && p.trimestreId === 't3' && p.turno === 1)).toBe(false);
    expect(pendientesDeEnlace(s, 'e-cuina', 't3')).toEqual([{ turno: 1, etapa: 'Cicle superior', alumnoIds: [a.id], causa: 'responsables', motivo: expect.stringMatching(/responsables/) }]);
    const r = asignarResponsables(s, como('admin'), 'e-cuina', 'Cicle superior', ['d-m2'], T);
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.enlazadas).toBe(1);
    expect(r.estado.participaciones.find(p => p.alumnoId === a.id && p.trimestreId === 't3' && p.turno === 1)).toMatchObject({ escenarioId: 'e-cuina', responsables: ['d-m2'], estado: 'Pendent' });
    expect(pendientesDeEnlace(r.estado, 'e-cuina', 't3')).toEqual([]);
    expect(r.estado.registro[0]).toMatchObject({ accion: 'Enlaç', detalle: 'Codina · 1 avaloracion creada' });
  });
  it('enlace siempre activo: la elección enlazable crea su ficha en el acto; la que no, la crea enlazarPendientes en cuanto se puede', () => {
    const { s, a } = preparar();
    // Simula una ficha que no se creó (como la de producción): enlazable pero «Enregistrada».
    const conRubrica = { ...s, escenarios: s0.escenarios };
    expect(pendientesDeEnlace(conRubrica, 'e-cuina', 't3')).toEqual([{ turno: 1, etapa: 'Cicle superior', alumnoIds: [a.id], causa: 'otra', motivo: MOTIVO_EN_CAMIN }]);
    const r = enlazarPendientes(conRubrica);
    expect(r.pendientes).toEqual([]);
    expect(r.estado.participaciones.find(p => p.alumnoId === a.id && p.trimestreId === 't3' && p.turno === 1)).toMatchObject({ escenarioId: 'e-cuina', estado: 'Pendent' });
  });
});

describe('web del alumnado: abrir y cerrar turnos, SOLO la administración', () => {
  it('admin sí; dirección y profesorado no', () => {
    expect(alternarTurnoAlumnado(s0, como('admin'), 'r-6', true, T).ok).toBe(true);
    expect(alternarTurnoAlumnado(s0, como('direccio'), 'r-6', true, T)).toMatchObject({ ok: false, mensaje: SOLO_ADMIN_WEB });
    expect(alternarTurnoAlumnado(s0, como('mestre'), 'r-6', true, T)).toMatchObject({ ok: false, mensaje: SOLO_ADMIN_WEB });
  });
});

describe('elecciones del profesorado solo con el turno abierto (la dirección, siempre)', () => {
  const tutor: Docente = { id: 'd-t4a', nombre: 'Mèstra Aura', rol: 'mestre' };
  const conTurno = (abierto: boolean) => ({ ...s0, turnos: s0.turnos.map(t => (t.trimestreId === 't3' && t.numero === 1 ? { ...t, abierto } : t)) });
  const { esc, alumnos } = cinco(s0);
  const pet = { alumnoId: alumnos[0].id, escenarioId: esc, trimestreId: 't3', turno: 1 };

  it('el tutor: cerrado → «Eth torn ei barrat…»; abierto → sí', () => {
    expect(registrarEleccion(conTurno(false), pet, tutor, T)).toMatchObject({ ok: false, mensaje: MENSAJE_TORN_BARRAT });
    expect(MENSAJE_TORN_BARRAT).toBe('Eth torn ei barrat: era administracion l’a de daurir.');
    expect(registrarEleccion(conTurno(true), pet, tutor, T).ok).toBe(true);
    expect(marcarNoRealizado(conTurno(false), tutor, pet.alumnoId, 't3', 1, T)).toMatchObject({ ok: false, mensaje: MENSAJE_TORN_BARRAT });
    const conEleccion = registrarEleccion(conTurno(true), pet, tutor, T);
    if (!conEleccion.ok) throw new Error(conEleccion.mensaje);
    const cerrado = { ...conEleccion.estado, turnos: conTurno(false).turnos };
    expect(suprimirEleccion(cerrado, tutor, pet.alumnoId, 't3', 1, T)).toMatchObject({ ok: false, mensaje: MENSAJE_TORN_BARRAT });
  });

  it.each(['direccio', 'admin'] as const)('%s: con el turno no abierto, SOLO con la excepción confirmada y motivo, y queda en el registro', rol => {
    expect(puedeRegistrarEnTurno({ rol }, { abierto: false })).toBe(false);
    expect(puedeRegistrarEnTurno({ rol }, { abierto: false }, { motivo: '  ' })).toBe(false);
    expect(puedeRegistrarEnTurno({ rol }, { abierto: false, estado: 'Acabat' }, { motivo: 'Error de la tutora' })).toBe(true);
    expect(registrarEleccion(conTurno(false), pet, como(rol), T)).toMatchObject({ ok: false, mensaje: MENSAJE_CORRECCION });
    const r = registrarEleccion(conTurno(false), { ...pet, excepcion: { motivo: 'Error de la tutora' } }, como(rol), T);
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.estado.registro[0]).toMatchObject({ accion: 'Excepcion de direccion', detalle: expect.stringContaining('Excepcion confirmada (fòra dera tutoria, torn pròxim) · Motiu: Error de la tutora') });
    expect(marcarNoRealizado(conTurno(false), como(rol), pet.alumnoId, 't3', 1, T).ok).toBe(false);
    expect(marcarNoRealizado(conTurno(false), como(rol), pet.alumnoId, 't3', 1, T, { motivo: 'Absent tot eth torn' }).ok).toBe(true);
    expect(suprimirEleccion(r.estado, como(rol), pet.alumnoId, 't3', 1, T).ok).toBe(false);
    expect(suprimirEleccion(r.estado, como(rol), pet.alumnoId, 't3', 1, T, { motivo: 'Doble' }).ok).toBe(true);
  });

  it.each(['direccio', 'admin'] as const)('%s: fuera de su tutoría (turno abierto), con la excepción explícita (sin motivo)', rol => {
    expect(registrarEleccion(conTurno(true), pet, como(rol), T)).toMatchObject({ ok: false, mensaje: MENSAJE_FORA_TUTORIA });
    const r = registrarEleccion(conTurno(true), { ...pet, excepcion: {} }, como(rol), T);
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.estado.registro[0]).toMatchObject({ accion: 'Excepcion de direccion', detalle: expect.stringMatching(/Excepcion confirmada \(fòra dera tutoria\)$/) });
    expect(poderesNecesarios(s0, como(rol), 'c-4a', { abierto: false, estado: 'Acabat' })).toEqual(['tutoria', 'torn']);
    expect(poderesNecesarios(s0, tutor, 'c-4a', { abierto: false })).toEqual([]);
  });

  it('el tutor no registra en un turno «Pròxim» ni «Acabat», ni con motivo', () => {
    for (const estado of ['Pròxim', 'Acabat'] as const) {
      const s = { ...s0, turnos: s0.turnos.map(t => (t.trimestreId === 't3' && t.numero === 1 ? { ...t, abierto: false, estado } : t)) };
      expect(registrarEleccion(s, { ...pet, excepcion: { motivo: 'Jo' } }, tutor, T)).toMatchObject({ ok: false, mensaje: MENSAJE_TORN_BARRAT });
    }
  });
});

describe('estados del turno: Pròxim · Dubèrt · Acabat', () => {
  it('estadoTurno: «abierto» manda (compatibilidad); si no, Acabat o Pròxim', () => {
    expect(estadoTurno({ abierto: true })).toBe('Dubèrt');
    expect(estadoTurno({ abierto: true, estado: 'Acabat' })).toBe('Dubèrt');
    expect(estadoTurno({ abierto: false, estado: 'Acabat' })).toBe('Acabat');
    expect(estadoTurno({ abierto: false })).toBe('Pròxim');
    expect(estadoTurno({ abierto: false, estado: 'Dubèrt' })).toBe('Pròxim');
  });
  it('fijarEstadoTurno: solo la administración; deja «abierto» coherente y lo registra', () => {
    const t = s0.turnos.find(x => x.trimestreId === 't3' && x.numero === 1)!;
    expect(fijarEstadoTurno(s0, como('direccio'), t.id, 'Acabat', T)).toMatchObject({ ok: false, mensaje: SOLO_ADMIN_WEB });
    expect(fijarEstadoTurno(s0, sinCargo, t.id, 'Dubèrt', T)).toMatchObject({ ok: false, mensaje: SOLO_ADMIN_WEB });
    const a = fijarEstadoTurno(s0, como('admin'), t.id, 'Dubèrt', T);
    if (!a.ok) throw new Error(a.mensaje);
    expect(a.estado.turnos.find(x => x.id === t.id)).toMatchObject({ abierto: true, estado: 'Dubèrt' });
    const b = fijarEstadoTurno(a.estado, como('admin'), t.id, 'Acabat', T);
    if (!b.ok) throw new Error(b.mensaje);
    expect(b.estado.turnos.find(x => x.id === t.id)).toMatchObject({ abierto: false, estado: 'Acabat' });
    expect(b.estado.registro[0].accion).toBe('Torn acabat');
    expect(fijarEstadoTurno(s0, como('admin'), t.id, 'Nada' as never, T).ok).toBe(false);
  });
  it('no se abre un turno de un trimestre barrat', () => {
    const c = cerrarTrimestre(s0, como('admin'), 't3', true, T);
    if (!c.ok) throw new Error(c.mensaje);
    const t = s0.turnos.find(x => x.trimestreId === 't3')!;
    expect(fijarEstadoTurno(c.estado, como('admin'), t.id, 'Dubèrt', T).ok).toBe(false);
  });
});

describe('«Es mèns scenaris», tareas y turnos cerrados', () => {
  it('«Es mèns scenaris»: solo los suyos, también para la dirección y la administración', () => {
    const mios = (id: string) => escenariosDe(s0, { id }).map(e => e.id).sort();
    const esperado = (id: string) => s0.escenarios.filter(e => Object.values(e.responsables).flat().includes(id)
      || s0.participaciones.some(p => p.escenarioId === e.id && p.responsables.includes(id))).map(e => e.id).sort();
    for (const id of ['d-admin', 'd-t4a', 'd-m2']) expect(mios(id)).toEqual(esperado(id));
    expect(escenariosDe(s0, { id: 'nadie' })).toEqual([]);
  });

  it('tareas de elección solo de turnos abiertos; «Ara» no propone turnos cerrados', () => {
    const tutor: Docente = { id: 'd-t4a', nombre: 'Mèstra Aura', rol: 'mestre' };
    const cerrados = { ...s0, turnos: s0.turnos.map(t => ({ ...t, abierto: false })) };
    expect(tareasEleccion(cerrados, tutor)).toEqual([]);
    expect(momentoDocente(cerrados, tutor).tipo).not.toBe('eleccions');
    const t3 = s0.turnos.find(t => t.trimestreId === 't3' && t.numero === 1)!;
    const uno = { ...cerrados, turnos: cerrados.turnos.map(t => (t.id === t3.id ? { ...t, abierto: true } : t)) };
    expect(tareasEleccion(uno, tutor).map(x => x.turno.id)).toEqual([t3.id]);
  });

  it('«Per hèr» de la dirección: solo sus tareas de tutor y responsable; lo del centro, en la Consòla', () => {
    const abiertos = { ...s0, turnos: s0.turnos.map(t => ({ ...t, abierto: true })) };
    // Hay trabajo del centro (alumnos sin escenario en varias clases; informes por revisar de otras tutorías).
    const centro = pendientesConsola(abiertos);
    expect(new Set(centro.eleccions.map(x => x.claseId)).size).toBeGreaterThan(1);
    expect(centro.informes.length).toBeGreaterThan(0);
    for (const rol of ['admin', 'direccio'] as RolDocente[]) {
      // Sin tutoría: ni elecciones ni informes de otros como tarea; «Ara» no le manda a elegir.
      const dir = como(rol);
      expect(tareasEleccion(abiertos, dir)).toEqual([]);
      expect(informesPorRevisar(abiertos, dir)).toEqual([]);
      expect(momentoDocente(abiertos, dir).tipo).not.toBe('eleccions');
      // Dirección que además es tutora de 4au A: exactamente lo que ve la tutora de esa clase.
      const tutora = { ...abiertos, clases: abiertos.clases.map(c => (c.id === 'c-4a' ? { ...c, tutorId: 'd-admin' } : c)) };
      const comoTutora: Docente = { id: 'd-admin', nombre: 'Direccion (demo)', rol: 'mestre' };
      expect(tareasEleccion(tutora, dir)).toEqual(tareasEleccion(tutora, comoTutora));
      expect(tareasEleccion(tutora, dir).every(x => x.claseId === 'c-4a')).toBe(true);
      expect(informesPorRevisar(tutora, dir)).toEqual(informesPorRevisar(tutora, comoTutora));
      expect(momentoDocente(tutora, dir)).toEqual(momentoDocente(tutora, comoTutora));
      // Y puede seguir registrando en cualquier clase (lo que puede hacer no cambia).
      expect(puedeAsignar(abiertos, dir, 'c-4b')).toBe(true);
    }
    // La tutora de 4au A ve sus informes por revisar y los de las demás clases no.
    const aura: Docente = { id: 'd-t4a', nombre: 'Mèstra Aura', rol: 'mestre' };
    const deAura = informesPorRevisar(abiertos, aura);
    expect(deAura.every(d => abiertos.alumnos.find(a => a.id === d.alumnoId)?.claseId === 'c-4a')).toBe(true);
    expect(centro.informes.length).toBeGreaterThanOrEqual(deAura.length);
    // Con los turnos cerrados, la Consòla no pide elecciones.
    expect(pendientesConsola({ ...s0, turnos: s0.turnos.map(t => ({ ...t, abierto: false })) }).eleccions).toEqual([]);
  });

  it('evaluable: abierta, trimestre no barrado y con rúbrica o texto', () => {
    const p = s0.participaciones.find(x => x.estado === 'En cors' && x.rubricaId)!;
    expect(evaluable(s0, p)).toBe(true);
    expect(evaluable({ ...s0, trimestres: s0.trimestres.map(t => (t.id === p.trimestreId ? { ...t, cerrado: true } : t)) }, p)).toBe(false);
    expect(evaluable(s0, { ...p, estado: 'Acabada' })).toBe(false);
  });
});

describe('evaluable · trimestre del texto compartido', () => {
  it('en el trimestre «escrita» no hace falta rúbrica', () => {
    const p = s0.participaciones.find(x => x.trimestreId === 't2' && x.estado === 'Pendent')!;
    expect(evaluable(s0, p)).toBe(true);
  });
});

describe('ciclos de un docente y estado recortado a sus ciclos («Distribucion Scenaris»)', () => {
  // Darius (d-m1) solo en Cicle superior: Laboratòri y Robòtica, nada en los otros ciclos.
  const s = {
    ...s0, escenarios: s0.escenarios.map(e => (['e-labo', 'e-robot'].includes(e.id)
      ? { ...e, responsables: { ...e.responsables, Infantila: ['d-m2'], 'Cicle iniciau': ['d-m2'] } } : e)),
  };
  const darius: Docente = { id: 'd-m1', nombre: 'Mèstre Darius', rol: 'mestre' };
  it('responsable de un escenario del ciclo, tutor de una clase del ciclo o sustituto: ese ciclo; la dirección, todos', () => {
    expect(ciclosDe(s, darius)).toEqual(['Cicle superior']);
    expect(ciclosDe(s, como('admin'))).toEqual(['Infantila', 'Cicle iniciau', 'Cicle superior']);
    expect(ciclosDe(s, como('direccio'))).toHaveLength(3);
    expect(ciclosDe(s, { id: 'nadie', nombre: 'X', rol: 'mestre' })).toEqual([]);
    // Tutor de una clase de 1èr (Cicle iniciau) sin escenarios.
    const conTutoria = { ...s, clases: s.clases.map(c => (c.nivel === '1èr' ? { ...c, tutorId: 'nadie' } : c)) };
    expect(ciclosDe(conTutoria, { id: 'nadie', nombre: 'X', rol: 'mestre' })).toEqual(['Cicle iniciau']);
    // Con una baja vigente, el sustituto hereda los ciclos del titular.
    const b = crearSustitucion({ ...s, docentes: [...s.docentes, { id: 'nadie', nombre: 'X', rol: 'mestre' }] }, como('admin'), { titularId: 'd-m1', sustitutoId: 'nadie', inicio: '2026-01-01', finPrevista: null }, 'b-x', T);
    if (!b.ok) throw new Error(b.mensaje);
    expect(ciclosDe({ ...b.estado, hoy: '2026-12-04' }, { id: 'nadie', nombre: 'X', rol: 'mestre' })).toEqual(['Cicle superior']);
  });
  it('recortarACiclos: sin alumnado, elecciones ni responsables de otros ciclos', () => {
    const conInf = { ...s, alumnos: [...s.alumnos, { id: 'a-inf', nombre: 'Petit', nombrePila: 'Petit', apellidos: '', claseId: s.clases.find(c => c.nivel === 'I3')!.id }] } as EstadoEscenaris;
    const r = recortarACiclos(conInf, ['Cicle superior']);
    expect(r.alumnos.some(a => a.id === 'a-inf')).toBe(false);
    expect(r.alumnos.length).toBe(s.alumnos.length);
    expect(r.escenarios.every(e => Object.keys(e.responsables).every(k => k === 'Cicle superior'))).toBe(true);
    expect(recortarACiclos(conInf, ['Infantila']).alumnos.map(a => a.id)).toEqual(['a-inf']);
    expect(recortarACiclos(conInf, ['Infantila']).elecciones).toEqual([]);
  });
});

describe('evaluar fuera de sus grupos: la dirección confirma la excepción (CONFIRMADO)', () => {
  const ajena = s0.participaciones.find(p => p.estado === 'En cors' && !p.responsables.includes('d-admin'))!;
  const acabada = s0.participaciones.find(p => p.estado === 'Acabada' && !p.responsables.includes('d-admin'))!;
  it.each(['direccio', 'admin'] as const)('%s: notas sin excepción → no; con ella → sí y queda en el registro', rol => {
    expect(ponerNotas(s0, como(rol), ajena.id, { 'i-1': 3 })).toMatchObject({ ok: false, mensaje: MENSAJE_FORA_GROP });
    const r = ponerNotas(s0, { ...como(rol), excepcion: {} }, ajena.id, { 'i-1': 3 });
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.estado.registro[0]).toMatchObject({ accion: 'Excepcion de direccion', detalle: expect.stringContaining('Excepcion confirmada (fòra des sòns grops)') });
  });
  it('reabrir una evaluación acabada pide motivo (también con la excepción sin él)', () => {
    expect(reabrirParticipacion(s0, como('admin'), acabada.id, T)).toMatchObject({ ok: false, mensaje: MENSAJE_MOTIU_EXCEPCION });
    expect(reabrirParticipacion(s0, { ...como('admin'), excepcion: {} }, acabada.id, T)).toMatchObject({ ok: false, mensaje: MENSAJE_MOTIU_EXCEPCION });
    const r = reabrirParticipacion(s0, { ...como('admin'), excepcion: { motivo: 'Error de nòta' } }, acabada.id, T);
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.estado.registro[0].accion).toBe('Avaloracion tornada a dubrir');
    expect(r.estado.registro[1]).toMatchObject({ accion: 'Excepcion de direccion', detalle: expect.stringContaining('(tornar a dubrir) · Motiu: Error de nòta') });
  });
  it('un docente responsable no necesita nada; un docente ajeno no puede ni con «excepcion»', () => {
    const resp = s0.docentes.find(d => ajena.responsables.includes(d.id))!;
    expect(poderParticipacion(s0, resp, ajena, 'avalorar')).toBeNull();
    expect(ponerNotas(s0, resp, ajena.id, { 'i-1': 2 }).ok).toBe(true);
    const otro: Docente = { id: 'd-ningu', nombre: 'X', rol: 'mestre' };
    expect(ponerNotas(s0, { ...otro, excepcion: {} }, ajena.id, { 'i-1': 2 }).ok).toBe(false);
  });
  it('informes: revisar o ajustar fuera de su tutoría pide la excepción', () => {
    expect(poderInforme(s0, como('admin'), ajena.alumnoId, 'revisar')).toEqual({ poder: 'tutoria', conMotivo: false });
    expect(poderInforme(s0, { id: 'd-t4a', nombre: 'Aura', rol: 'direccio' }, s0.alumnos.find(a => a.claseId === 'c-4a')!.id, 'revisar')).toBeNull();
    expect(poderInforme(s0, como('admin'), ajena.alumnoId, 'reobrir')).toEqual({ poder: 'reobrir', conMotivo: true });
  });
});
