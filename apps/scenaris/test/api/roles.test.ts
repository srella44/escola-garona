import { describe, expect, it } from 'vitest';
import { montar } from './ayuda';

/*
 * Roles contra la API real: la administración (admin) puede EXACTAMENTE lo mismo que la dirección (direccio) en
 * cada ruta de la dirección, y además las cuentas; el profesorado, ninguna de las dos cosas. Y «Assignar
 * scenaris»: el tutor de una clase sin alumnado (también si es de la administración) la tiene en su estado.
 */

type M = Awaited<ReturnType<typeof montar>>;
const acciones: [string, (m: M) => [string, unknown]][] = [
  ['turno nuevo', () => ['/api/direccio/torns', { trimestreId: 't3' }]],
  ['regla de la media', () => ['/api/direccio/mitjana', { mode: 'celdas' }]],
  ['barrar el trimestre', () => ['/api/direccio/trimestres/t3', { barrat: true }]],
  ['reabrir una evaluación', m => [`/api/avaloracions/${m.sql(`SELECT id FROM participacions WHERE estat = 'Acabada' LIMIT 1`)[0].id}/reobrir`, { excepcio: true, motiuExcepcio: 'Prova' }]],
  ['alta de alumno', () => ['/api/direccio/alumnes', { nom: 'Nil', cognoms: 'Prova', classeId: 'c-4a', usuari: 'n.prova2017' }]],
  ['tutor', () => ['/api/direccio/classes/c-6au-a/tutor', { docentId: 'd-m1' }]],
  ['responsables', () => ['/api/direccio/escenaris/e-cuina/responsables', { etapa: 'Infantila', docents: ['d-m1', 'd-m2'] }]],
  ['forma de las carátulas', () => ['/api/direccio/caratules/forma', { forma: 'arc' }]],
  ['baja temporal', () => ['/api/direccio/baixes', { titularId: 'd-t4a', substitutId: 'd-m1', inici: '2026-12-01' }]],
];

async function con(rol: 'admin' | 'direccio' | 'mestre') {
  const m = await montar();
  // d-t4b hace de persona con cada rol (la semilla solo tiene administración).
  m.sql(`UPDATE docents SET rol = ? WHERE id = 'd-t4b'`, rol);
  return { m, cookie: await m.entrar('d-t4b') };
}

describe('roles en la API: administración = dirección', () => {
  for (const rol of ['direccio', 'admin'] as const) {
    it.each(acciones)(`${rol} · %s`, async (_n, f) => {
      const { m, cookie } = await con(rol);
      const [ruta, cuerpo] = f(m);
      const r = await m.pedir('POST', ruta, cuerpo, { cookie });
      expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(300);
    });
    it(`${rol} · ve todo el curso (evaluaciones, usuarios escolares y registro)`, async () => {
      const { m, cookie } = await con(rol);
      const est = (await m.pedir('GET', '/api/estat', undefined, { cookie })).datos.estado;
      expect(est.participaciones.length).toBe(Number(m.sql(`SELECT count(*) AS n FROM participacions`)[0].n));
      expect(est.alumnos.every((a: { usuario?: string }) => a.usuario)).toBe(true);
      expect(est.registro.length).toBeGreaterThan(0);
    });
  }
  it.each(acciones.filter(([n]) => n !== 'reabrir una evaluación'))('mestre · %s → 403', async (_n, f) => {
    const { m, cookie } = await con('mestre');
    const [ruta, cuerpo] = f(m);
    expect((await m.pedir('POST', ruta, cuerpo, { cookie })).estado).toBe(403);
  });
  it('las cuentas, solo la administración', async () => {
    const d = await con('direccio');
    expect((await d.m.pedir('POST', '/api/admin/docents', { nom: 'X Y', usuari: 'x.y', rol: 'mestre' }, { cookie: d.cookie })).estado).toBe(403);
    const a = await con('admin');
    expect((await a.m.pedir('POST', '/api/admin/docents', { nom: 'X Y', usuari: 'x.y', rol: 'mestre' }, { cookie: a.cookie })).estado).toBe(200);
  });
});

describe('web del alumnado: abrir y cerrar turnos, SOLO la administración', () => {
  it.each([['admin', 200], ['direccio', 403], ['mestre', 403]] as const)('%s → %i', async (rol, esperado) => {
    const { m, cookie } = await con(rol);
    const r = await m.pedir('POST', '/api/direccio/torns/r-6/alumnat', { obert: true }, { cookie });
    expect(r.estado, JSON.stringify(r.datos)).toBe(esperado);
    expect(m.sql(`SELECT obert_alumnat FROM torns WHERE id = 'r-6'`)[0].obert_alumnat).toBe(esperado === 200 ? 1 : 0);
  });
});

describe('«Assignar scenaris» con una tutoría sin alumnado', () => {
  it('la administración, tutora de una clase vacía, la tiene en su estado y puede registrar en ella', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    expect((await m.pedir('POST', '/api/direccio/classes/c-6au-a/tutor', { docentId: 'd-admin' }, { cookie: admin })).estado).toBe(200);
    const est = (await m.pedir('GET', '/api/estat', undefined, { cookie: admin })).datos.estado;
    expect(est.clases.find((c: { id: string }) => c.id === 'c-6au-a').tutorId).toBe('d-admin');
    expect(est.alumnos.some((a: { claseId: string }) => a.claseId === 'c-6au-a')).toBe(false);
  });
});

describe('elección sin responsables → «enlaç pendent» → al asignarlos se crea la evaluación', () => {
  it('el servidor carga las elecciones que esperan y las enlaza en el mismo lote', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    expect((await m.pedir('POST', '/api/direccio/escenaris/e-cuina/responsables', { etapa: 'Cicle superior', docents: [] }, { cookie: admin })).estado).toBe(200);
    const a = String(m.sql(`SELECT m.alumne_id FROM matricules m WHERE m.classe_id = 'c-4a' AND m.alumne_id NOT IN (SELECT alumne_id FROM eleccions WHERE escenari_id = 'e-cuina'
      OR (trimestre_id = 't3' AND torn = 1)) LIMIT 1`)[0].alumne_id);
    const el = await m.pedir('POST', '/api/eleccions', { alumneId: a, trimestreId: 't3', torn: 1, escenariId: 'e-cuina', excepcio: true, motiuExcepcio: 'Prova' }, { cookie: admin });
    expect(el.estado, JSON.stringify(el.datos)).toBe(200);
    expect(m.sql(`SELECT estat FROM eleccions WHERE alumne_id = ? AND trimestre_id = 't3' AND torn = 1`, a)[0].estat).toBe('Enregistrada');
    expect(m.sql(`SELECT count(*) AS n FROM participacions WHERE alumne_id = ? AND trimestre_id = 't3' AND torn = 1`, a)[0].n).toBe(0);
    const r = await m.pedir('POST', '/api/direccio/escenaris/e-cuina/responsables', { etapa: 'Cicle superior', docents: ['d-m2'] }, { cookie: admin });
    expect([r.estado, r.datos.enlacades]).toEqual([200, 1]);
    expect(m.sql(`SELECT estat FROM eleccions WHERE alumne_id = ? AND trimestre_id = 't3' AND torn = 1`, a)[0].estat).toBe('Enlaçada');
    expect(m.sql(`SELECT escenari_id, responsables, estat FROM participacions WHERE alumne_id = ? AND trimestre_id = 't3' AND torn = 1`, a)[0])
      .toEqual({ escenari_id: 'e-cuina', responsables: '["d-m2"]', estat: 'Pendent' });
  });
  it('/api/estat da el número de alumnos de cada clase a todo el profesorado', async () => {
    const m = await montar();
    const est = (await m.pedir('GET', '/api/estat', undefined, { cookie: await m.entrar('d-m2') })).datos.estado;
    const n = Number(m.sql(`SELECT count(*) AS n FROM matricules m JOIN alumnes a ON a.id = m.alumne_id WHERE m.classe_id = 'c-4b' AND a.actiu = 1`)[0].n);
    expect(est.alumnosPorClase['c-4b']).toBe(n);
    expect(n).toBeGreaterThan(0);
    expect(est.alumnosPorClase['c-6au-a']).toBeUndefined();
  });
});

describe('elecciones del profesorado solo con el turno abierto', () => {
  it('tutor: 422 «Eth torn ei barrat…» con el turno cerrado; con él abierto, sí; la dirección, solo con «excepcio» y motivo', async () => {
    const m = await montar();
    m.sql(`UPDATE torns SET obert_alumnat = 0`);
    const libres = m.sql(`SELECT a.id FROM alumnes a JOIN matricules m ON m.alumne_id = a.id WHERE m.classe_id = 'c-4a'
      AND a.id NOT IN (SELECT alumne_id FROM eleccions WHERE trimestre_id = 't3' AND torn = 1) ORDER BY a.id`).map(r => String(r.id));
    const est = (await m.pedir('GET', '/api/estat', undefined, { cookie: await m.entrar('d-admin') })).datos.estado;
    const hechos = (id: string) => new Set([...est.elecciones, ...est.historico].filter((x: { alumnoId: string }) => x.alumnoId === id).map((x: { escenarioId: string }) => x.escenarioId));
    const escPara = (id: string) => est.escenarios.find((e: { id: string; activo: boolean; responsables: Record<string, unknown> }) => e.activo && e.responsables['Cicle superior'] && !hechos(id).has(e.id)).id;
    const tutor = await m.entrar('d-t4a');
    const pide = (cookie: string, alumneId: string, motiuExcepcio?: string, excepcio = !!motiuExcepcio) => m.pedir('POST', '/api/eleccions', { alumneId, trimestreId: 't3', torn: 1, escenariId: escPara(alumneId), excepcio, motiuExcepcio }, { cookie });
    const r = await pide(tutor, libres[0]);
    expect([r.estado, r.datos.missatge]).toEqual([422, 'Eth torn ei barrat: era administracion l’a de daurir.']);
    expect((await pide(tutor, libres[0], 'Jo')).estado).toBe(422);
    const admin = await m.entrar('d-admin');
    const sinMotivo = await pide(admin, libres[0]);
    expect([sinMotivo.estado, sinMotivo.datos.missatge]).toEqual([422, 'Torn non dubèrt: era direccion i pòt actuar sonque coma excepcion confirmada, damb un motiu.']);
    // «excepcio» sin motivo en un turno no abierto: tampoco.
    expect((await pide(admin, libres[0], undefined, true)).estado).toBe(422);
    expect((await pide(admin, libres[0], 'Error dera tutora')).estado).toBe(200);
    expect(m.sql(`SELECT detall FROM registre WHERE accio = 'Excepcion de direccion'`)[0].detall).toContain('Excepcion confirmada (fòra dera tutoria, torn pròxim) · Motiu: Error dera tutora');
    m.sql(`UPDATE torns SET obert_alumnat = 1, estat = 'Dubèrt' WHERE trimestre_id = 't3' AND numero = 1`);
    expect((await pide(tutor, libres[1])).estado).toBe(200);
  });
});

describe('estado de los turnos: /api/direccio/torns/:id/estat', () => {
  it('solo la administración; guarda «estat» y deja «obert_alumnat» coherente', async () => {
    const m = await montar();
    const id = String(m.sql(`SELECT id FROM torns WHERE trimestre_id = 't3' AND numero = 1`)[0].id);
    const dir = await m.pedir('POST', `/api/direccio/torns/${id}/estat`, { estat: 'Acabat' }, { cookie: await m.entrar('d-t4b') });
    expect(dir.estado).toBe(403);
    const admin = await m.entrar('d-admin');
    expect((await m.pedir('POST', `/api/direccio/torns/${id}/estat`, { estat: 'Nada' }, { cookie: admin })).estado).toBe(400);
    for (const [estat, obert] of [['Dubèrt', 1], ['Acabat', 0], ['Pròxim', 0]] as const) {
      expect((await m.pedir('POST', `/api/direccio/torns/${id}/estat`, { estat }, { cookie: admin })).estado).toBe(200);
      expect(m.sql(`SELECT estat, obert_alumnat FROM torns WHERE id = ?`, id)[0]).toEqual({ estat, obert_alumnat: obert });
    }
    const est = (await m.pedir('GET', '/api/estat', undefined, { cookie: admin })).datos.estado;
    expect(est.turnos.find((t: { id: string }) => t.id === id)).toMatchObject({ abierto: false, estado: 'Pròxim' });
  });
});

describe('/api/estat recortado a los ciclos del docente («Distribucion Scenaris»)', () => {
  it('un docente solo de Cicle superior no recibe alumnado, elecciones ni responsables de otros ciclos; la dirección, todo', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    // Darius (d-m1) deja de ser responsable en Infantila y Cicle iniciau.
    for (const esc of ['e-labo', 'e-robot']) for (const etapa of ['Infantila', 'Cicle iniciau']) {
      expect((await m.pedir('POST', `/api/direccio/escenaris/${esc}/responsables`, { etapa, docents: ['d-m2'] }, { cookie: admin })).estado).toBe(200);
    }
    // Un alumno nuevo en una clase de Infantila.
    const a = 'a-infantila-prova';
    const i3 = String(m.sql(`SELECT id FROM classes WHERE nivell = 'I3' LIMIT 1`)[0].id);
    const curs = String(m.sql(`SELECT curs_id FROM matricules LIMIT 1`)[0].curs_id);
    m.sql(`INSERT INTO alumnes (id, nom) VALUES (?, 'Petit Prova')`, a);
    m.sql(`INSERT INTO matricules (alumne_id, curs_id, classe_id) VALUES (?, ?, ?)`, a, curs, i3);
    const de = async (id: string) => (await m.pedir('GET', '/api/estat', undefined, { cookie: await m.entrar(id) })).datos.estado;
    const darius = await de('d-m1');
    expect(darius.alumnos.some((x: { id: string }) => x.id === a)).toBe(false);
    expect(darius.elecciones.some((x: { alumnoId: string }) => x.alumnoId === a)).toBe(false);
    expect(darius.historico.some((x: { alumnoId: string }) => x.alumnoId === a)).toBe(false);
    expect(darius.escenarios.every((e: { responsables: Record<string, unknown> }) => Object.keys(e.responsables).every(k => k === 'Cicle superior'))).toBe(true);
    expect(darius.alumnosPorClase[i3]).toBeUndefined();
    expect(darius.alumnos.length).toBeGreaterThan(0);
    const elna = await de('d-m2');
    expect(elna.alumnos.some((x: { id: string }) => x.id === a)).toBe(true);
    const dir = await de('d-admin');
    expect(dir.alumnos.some((x: { id: string }) => x.id === a)).toBe(true);
    expect(dir.alumnosPorClase[i3]).toBe(1);
  });
});

describe('evaluar fuera de sus grupos por la API: «excepcio» explícita', () => {
  it('la dirección sin «excepcio» → 422; con ella → 200 y registro; el responsable, sin nada', async () => {
    const m = await montar();
    const p = m.sql(`SELECT p.id, p.responsables FROM participacions p JOIN trimestres t ON t.id = p.trimestre_id
      WHERE p.estat = 'En cors' AND t.estat = 'Obèrt' AND t.mode = 'rubrica' AND p.responsables NOT LIKE '%d-admin%' LIMIT 1`)[0];
    const ind = String(m.sql(`SELECT i.id FROM indicadors i JOIN participacions p ON p.rubrica_id = i.rubrica_id WHERE p.id = ? LIMIT 1`, p.id)[0].id);
    const adm = await m.entrar('d-admin');
    const sin = await m.pedir('POST', `/api/avaloracions/${p.id}/notes`, { canvis: { [ind]: 3 } }, { cookie: adm });
    expect([sin.estado, sin.datos.missatge]).toEqual([422, 'Non ès responsable d’aguest grop: coma direccion, cau confirmar era excepcion.']);
    expect((await m.pedir('POST', `/api/avaloracions/${p.id}/notes`, { canvis: { [ind]: 3 }, excepcio: true }, { cookie: adm })).estado).toBe(200);
    expect(String(m.sql(`SELECT detall FROM registre WHERE accio = 'Excepcion de direccion' ORDER BY id DESC LIMIT 1`)[0].detall)).toContain('fòra des sòns grops');
    const resp = await m.entrar(JSON.parse(String(p.responsables))[0]);
    expect((await m.pedir('POST', `/api/avaloracions/${p.id}/notes`, { canvis: { [ind]: 2 } }, { cookie: resp })).estado).toBe(200);
  });
});
