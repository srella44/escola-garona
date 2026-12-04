import { describe, expect, it } from 'vitest';
import {
  abierta, agrupar, alternarBajaAlumno, eliminarAlumnos, esResponsable, MAX_ELIMINAR_ALUMNOS, momentoDocente, ocupadas, plazasCurso, recortarACiclos, soloAlumnadoActivo, tareasEleccion,
  type EstadoEscenaris, type Resultado,
} from '../src';
import { INSTANTE_DEMO, estadoInicial } from '../src/semilla';

/*
 * Alumnado de baja (fallo visto en producción): «Avalorar › Per alumne» decía «Damb pendents 3 · Toti 3» y la lista
 * salía vacía. Los recuentos contaban las evaluaciones de dos alumnos de baja y la lista las descartaba porque el
 * alumno ya no estaba en `alumnos`. `soloAlumnadoActivo` deja recuentos y listas sobre las mismas filas.
 */

const T = INSTANTE_DEMO;
const s0 = { ...estadoInicial(), bajas: [] } as EstadoEscenaris;
const admin = s0.docentes.find(d => d.id === 'd-admin')!;
const ok = (r: Resultado): EstadoEscenaris => {
  if (!r.ok) throw new Error(r.mensaje);
  return r.estado;
};
/** Dos alumnos con evaluaciones abiertas, dados de baja (el estado «crudo», con todo lo suyo aún dentro). */
const conBajas = (ids: string[]) => ids.reduce((s, id) => ok(alternarBajaAlumno(s, admin, id, false, T)), s0);
const BAJAS = ['a-c-4a-4', 'a-c-4b-3'];
/** Lo que pinta «Avalorar»: los recuentos de los chips y los grupos que salen en la lista (los que tienen ciclo). */
function avalorar(s: EstadoEscenaris, docenteId: string) {
  const grupos = agrupar(s, s.participaciones.filter(p => esResponsable(s, docenteId, p)));
  const abiertos = grupos.filter(g => g.parts.some(abierta));
  return { pend: abiertos.length, toti: grupos.length, listaPend: abiertos.filter(g => g.etapa).length, listaToti: grupos.filter(g => g.etapa).length };
}
const responsablesDe = (s: EstadoEscenaris, alumnoIds: string[]) =>
  [...new Set(s.participaciones.filter(p => alumnoIds.includes(p.alumnoId) && abierta(p)).flatMap(p => p.responsables))];

describe('alumnado activo: recuentos y listas con alumnos de baja', () => {
  const crudo = conBajas(BAJAS);
  const s = soloAlumnadoActivo(crudo);

  it('reproduce el fallo sin el filtro: los recuentos cuentan grupos que la lista no enseña', () => {
    const fallan = responsablesDe(crudo, BAJAS).map(d => avalorar(crudo, d)).filter(a => a.pend !== a.listaPend || a.toti !== a.listaToti);
    expect(fallan.length).toBeGreaterThan(0);
  });

  it('con el filtro, para cada docente, «Damb pendents» y «Toti» = grupos de la lista', () => {
    for (const d of s.docentes) {
      const a = avalorar(s, d.id);
      expect(a.pend, d.id).toBe(a.listaPend);
      expect(a.toti, d.id).toBe(a.listaToti);
    }
  });

  it('nada del alumnado de baja queda como trabajo; el de los demás no cambia', () => {
    const vivos = new Set(s.alumnos.map(a => a.id));
    for (const k of ['elecciones', 'participaciones', 'documentos', 'versiones', 'ajustes', 'historico'] as const) {
      expect(s[k].every(x => vivos.has(x.alumnoId)), k).toBe(true);
      expect(s[k].length, k).toBe(crudo[k].filter(x => vivos.has(x.alumnoId)).length);
    }
    expect(s.bajas?.map(a => a.id).sort()).toEqual([...BAJAS].sort());
    for (const d of s.docentes) {
      const m = momentoDocente(s, d);
      if (m.tipo === 'avaluar') expect(m.grupo.parts.every(p => vivos.has(p.alumnoId))).toBe(true);
      for (const t of tareasEleccion(s, d)) expect(t.sinEscenario).toBeLessThanOrEqual(s.alumnos.filter(a => a.claseId === t.claseId).length);
    }
  });

  it('sus elecciones siguen ocupando plaza (como cuenta la base): mismo recuento que antes de la baja', () => {
    const e = crudo.elecciones.find(x => BAJAS.includes(x.alumnoId) && x.escenarioId)!;
    expect(ocupadas(s, e.claseId, e.escenarioId!, e.trimestreId, e.turno)).toBe(ocupadas(s0, e.claseId, e.escenarioId!, e.trimestreId, e.turno));
    expect(s.plazasBajas?.some(p => p.eleccionId === e.id)).toBe(true);
    expect(plazasCurso(s).filter(p => p.alumnoId === e.alumnoId).length).toBe(crudo.elecciones.filter(x => x.alumnoId === e.alumnoId && x.escenarioId).length);
    expect(s.elecciones.some(x => x.alumnoId === e.alumnoId)).toBe(false);
  });

  it('idempotente; sin bajas devuelve el mismo estado; el recorte por ciclos conserva solo sus plazas', () => {
    expect(soloAlumnadoActivo(s)).toBe(s);
    expect(soloAlumnadoActivo(soloAlumnadoActivo({ ...crudo, plazasBajas: s.plazasBajas }))).toEqual(s);
    expect(soloAlumnadoActivo(s0)).toBe(s0);
    const r = recortarACiclos(s, ['Infantila']);
    expect(r.plazasBajas ?? []).toEqual([]);
  });

  it('al volver de la baja, todo lo suyo vuelve (no se ha borrado nada)', () => {
    const vuelta = soloAlumnadoActivo(BAJAS.reduce((x, id) => ok(alternarBajaAlumno(x, admin, id, true, T)), crudo));
    expect(vuelta.participaciones.length).toBe(s0.participaciones.length);
    expect(vuelta.plazasBajas).toBeUndefined();
  });
});

describe('eliminar definitivamente alumnos de baja', () => {
  const crudo = conBajas(BAJAS);
  const tutor = s0.docentes.find(d => d.id === 'd-t4a')!;
  it('solo la dirección, solo alumnos de baja, sin repetir ni pasar del máximo', () => {
    expect(eliminarAlumnos(crudo, tutor, [BAJAS[0]], T)).toMatchObject({ ok: false, mensaje: expect.stringMatching(/direccion/) });
    expect(eliminarAlumnos(crudo, admin, [], T).ok).toBe(false);
    expect(eliminarAlumnos(crudo, admin, ['a-c-4a-1'], T)).toMatchObject({ ok: false, mensaje: expect.stringMatching(/de baixa/) });
    expect(eliminarAlumnos(crudo, admin, ['no-existis'], T)).toMatchObject({ ok: false, mensaje: 'Alumne non trobat.' });
    expect(eliminarAlumnos(crudo, admin, Array.from({ length: MAX_ELIMINAR_ALUMNOS + 1 }, (_, i) => `x${i}`), T).ok).toBe(false);
  });
  it('quita al alumno y todo lo suyo (también sus plazas); lo de los demás no cambia; queda en el registro', () => {
    const conPlazas = soloAlumnadoActivo(crudo);
    const r = eliminarAlumnos(conPlazas, admin, [BAJAS[0], BAJAS[0]], T);
    if (!r.ok) throw new Error(r.mensaje);
    const s = r.estado;
    expect(r.eliminados.map(a => a.id)).toEqual([BAJAS[0]]);
    expect(s.bajas?.map(a => a.id)).toEqual([BAJAS[1]]);
    for (const k of ['elecciones', 'participaciones', 'documentos', 'versiones', 'ajustes', 'historico', 'plazasBajas'] as const) {
      expect((s[k] ?? []).some(x => x.alumnoId === BAJAS[0]), k).toBe(false);
    }
    expect(s.plazasBajas?.some(p => p.alumnoId === BAJAS[1])).toBe(true);
    expect(s.alumnos).toEqual(conPlazas.alumnos);
    expect(s.registro[0]).toMatchObject({ quien: admin.nombre, accion: 'Alumne eliminat', detalle: expect.stringMatching(/definitivament/) });
    // Sobre el estado crudo (la demo): también sus evaluaciones y textos.
    const d = eliminarAlumnos(crudo, admin, BAJAS, T);
    if (!d.ok) throw new Error(d.mensaje);
    expect(d.estado.participaciones.some(p => BAJAS.includes(p.alumnoId))).toBe(false);
    expect(d.estado.registro.slice(0, 2).map(x => x.accion)).toEqual(['Alumne eliminat', 'Alumne eliminat']);
  });
});
