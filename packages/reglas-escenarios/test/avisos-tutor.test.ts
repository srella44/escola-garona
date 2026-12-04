import { describe, expect, it } from 'vitest';
import {
  clasesDeInformes, crearSustitucion, pendientesConsola, resumenInformesClase, soloAlumnadoActivo, tareasEleccion, type Docente, type EstadoEscenaris, type RolDocente,
} from '../src';
import { INSTANTE_DEMO, estadoInicial } from '../src/semilla';

/*
 * Avisos de elección para los tutores (pedido del usuario, 2026-12-04): cada tutor, de la dirección o no, tiene en
 * «Per hèr» y en la campana una tarea por cada turno ABIERTO con alumnos ACTIVOS de SU clase sin escenario; el
 * sustituto de un tutor de baja la recibe en su lugar. La cifra es la de la lista de «Assignar scenaris».
 */

const T = INSTANTE_DEMO;
const abiertos = (s: EstadoEscenaris): EstadoEscenaris => ({ ...s, hoy: '2027-02-15', turnos: s.turnos.map(t => ({ ...t, abierto: true })) });
const s0 = abiertos(estadoInicial());
const admin = s0.docentes.find(d => d.id === 'd-admin')!;

/** Lo que muestra «Assignar scenaris» para una clase y un turno: alumnado activo de la clase sin elección. */
const listaSinEscenario = (s: EstadoEscenaris, claseId: string, trimestreId: string, numero: number) =>
  s.alumnos.filter(a => a.claseId === claseId && !s.elecciones.some(e => e.alumnoId === a.id && e.trimestreId === trimestreId && e.turno === numero)).length;

const turnosVivos = (s: EstadoEscenaris) => s.turnos.filter(t => t.abierto && !s.trimestres.find(x => x.id === t.trimestreId)?.cerrado);

describe('avisos de elección de cada tutor', () => {
  it('cada tutor (cualquier rol): solo su clase, un aviso por turno abierto con huecos y la cifra de la lista', () => {
    const tutores = [...new Set(s0.clases.filter(c => c.tutorId && s0.alumnos.some(a => a.claseId === c.id)).map(c => c.tutorId!))];
    expect(tutores.length).toBeGreaterThan(1);
    for (const id of tutores) {
      for (const rol of ['mestre', 'direccio', 'admin'] as RolDocente[]) {
        const yo: Docente = { ...s0.docentes.find(d => d.id === id)!, rol };
        const mias = s0.clases.filter(c => c.tutorId === id).map(c => c.id);
        const tareas = tareasEleccion(s0, yo);
        expect(tareas.every(x => mias.includes(x.claseId))).toBe(true);
        const esperadas = mias.flatMap(c => turnosVivos(s0).map(t => ({ c, t, n: listaSinEscenario(s0, c, t.trimestreId, t.numero) }))).filter(x => x.n > 0);
        expect(tareas.length).toBe(esperadas.length);
        for (const e of esperadas) expect(tareas.find(x => x.claseId === e.c && x.turno.id === e.t.id)?.sinEscenario).toBe(e.n);
      }
    }
  });

  it('una administradora que es tutora ve el aviso de su clase (y no los de las demás)', () => {
    const s = { ...s0, clases: s0.clases.map(c => (c.id === 'c-4b' ? { ...c, tutorId: 'd-admin' } : c)) };
    const tareas = tareasEleccion(s, admin);
    expect(tareas.length).toBeGreaterThan(0);
    expect(tareas.every(x => x.claseId === 'c-4b')).toBe(true);
  });

  it('solo turnos abiertos: con los turnos «Pròxim» o «Acabat», ningún aviso', () => {
    const cerrados = { ...s0, turnos: s0.turnos.map(t => ({ ...t, abierto: false })) };
    const aura = s0.docentes.find(d => d.id === 'd-t4a')!;
    expect(tareasEleccion(s0, aura).length).toBeGreaterThan(0);
    expect(tareasEleccion(cerrados, aura)).toEqual([]);
  });

  it('solo alumnado activo: un alumno de baja (con o sin elección) no cuenta', () => {
    const aura = s0.docentes.find(d => d.id === 'd-t4a')!;
    const t = tareasEleccion(s0, aura)[0];
    const turno = t.turno;
    // De baja, uno que NO tiene escenario en ese turno: el aviso baja en uno (o desaparece).
    const sin = s0.alumnos.find(a => a.claseId === t.claseId && !s0.elecciones.some(e => e.alumnoId === a.id && e.trimestreId === turno.trimestreId && e.turno === turno.numero))!;
    const s = soloAlumnadoActivo({ ...s0, alumnos: s0.alumnos.filter(a => a.id !== sin.id), bajas: [sin] });
    const despues = tareasEleccion(s, aura).find(x => x.claseId === t.claseId && x.turno.id === turno.id)?.sinEscenario ?? 0;
    expect(despues).toBe(t.sinEscenario - 1);
    expect(despues).toBe(listaSinEscenario(s, t.claseId, turno.trimestreId, turno.numero));
    // La Consòla dice lo mismo para esa clase y turno.
    expect(pendientesConsola(s).eleccions.find(x => x.claseId === t.claseId && x.turno.id === turno.id)?.sinEscenario ?? 0).toBe(despues);
  });

  it('baja temporal del tutor: el aviso lo recibe el sustituto, no el titular', () => {
    const aura = s0.docentes.find(d => d.id === 'd-t4a')!;
    const elna = s0.docentes.find(d => d.id === 'd-m2')!;
    const antes = tareasEleccion(s0, aura);
    expect(antes.length).toBeGreaterThan(0);
    const r = crearSustitucion(s0, admin, { titularId: 'd-t4a', sustitutoId: 'd-m2', inicio: '2027-02-15', finPrevista: null }, 'b-1', T);
    if (!r.ok) throw new Error(r.mensaje);
    expect(tareasEleccion(r.estado, aura)).toEqual([]);
    const deElna = tareasEleccion(r.estado, elna).filter(x => antes.some(y => y.claseId === x.claseId));
    expect(deElna).toEqual(antes);
  });
});

describe('«Pendents dera consòla»: agrupados por clase y turno', () => {
  it('en el orden del centro, y dentro de cada clase por turno; misma cifra que la lista', () => {
    const p = pendientesConsola(s0);
    const orden = s0.clases.map(c => c.id);
    const idx = p.eleccions.map(x => orden.indexOf(x.claseId));
    expect(idx).toEqual([...idx].sort((a, b) => a - b));
    for (const x of p.eleccions) expect(x.sinEscenario).toBe(listaSinEscenario(s0, x.claseId, x.turno.trimestreId, x.turno.numero));
    expect(new Set(p.eleccions.map(x => x.claseId)).size).toBeGreaterThan(1);
  });
});

describe('informes: cada tutor los de su clase; la Consòla, todo el centro', () => {
  it('clasesDeInformes: solo la tutoría efectiva, también para la dirección; el sustituto en lugar del titular', () => {
    const aura = s0.docentes.find(d => d.id === 'd-t4a')!;
    expect(clasesDeInformes(s0, aura).map(c => c.id)).toEqual(['c-4a']);
    for (const rol of ['admin', 'direccio'] as RolDocente[]) expect(clasesDeInformes(s0, { ...admin, rol } as Docente)).toEqual([]);
    const conTutoria = { ...s0, clases: s0.clases.map(c => (c.id === 'c-4b' ? { ...c, tutorId: 'd-admin' } : c)) };
    expect(clasesDeInformes(conTutoria, admin).map(c => c.id)).toEqual(['c-4b']);
    const r = crearSustitucion(s0, admin, { titularId: 'd-t4a', sustitutoId: 'd-m2', inicio: '2027-02-15', finPrevista: null }, 'b-1', T);
    if (!r.ok) throw new Error(r.mensaje);
    expect(clasesDeInformes(r.estado, aura)).toEqual([]);
    expect(clasesDeInformes(r.estado, { id: 'd-m2' }).map(c => c.id)).toContain('c-4a');
  });

  it('resumenInformesClase: suma el alumnado activo de la clase y cuenta por estado', () => {
    for (const t of s0.trimestres) {
      for (const c of s0.clases) {
        const r = resumenInformesClase(s0, c.id, t.id);
        expect(r.total).toBe(s0.alumnos.filter(a => a.claseId === c.id).length);
        expect(r.validats + r.entaRevisar + r.pendents).toBe(r.total);
        const enDocs = s0.documentos.filter(d => d.trimestreId === t.id && d.estado === 'Entà revisar' && s0.alumnos.find(a => a.id === d.alumnoId)?.claseId === c.id).length;
        expect(r.entaRevisar).toBe(enDocs);
      }
    }
    // Hay algo por revisar en la semilla, así el selector tiene marcas.
    expect(s0.trimestres.some(t => s0.clases.some(c => resumenInformesClase(s0, c.id, t.id).entaRevisar > 0))).toBe(true);
  });
});
