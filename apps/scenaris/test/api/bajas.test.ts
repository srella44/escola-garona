import { describe, expect, it } from 'vitest';
import { abierta, agrupar, esResponsable, ocupadas, plazasCurso, type EstadoEscenaris } from '@garona/reglas-escenarios';
import { montar } from './ayuda';

/*
 * Alumnado de baja contra la API real (D1 en memoria con la semilla ficticia). Fallo visto en producción:
 * «Avalorar» decía «Damb pendents 3» y la lista salía vacía (evaluaciones de alumnos de baja en el estado).
 */

const BAJAS = ['a-c-4a-4', 'a-c-4b-3'];
type Ids = { alumnoId: string }[];

describe('alumnado de baja: fuera de todo lo pendiente', () => {
  it('el estado (dirección y profesorado) no lleva nada suyo; recuentos = listas; la baja libera su plaza (como la base)', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    const abiertas = m.sql(`SELECT count(*) AS n FROM participacions WHERE alumne_id IN (?, ?) AND estat IN ('Pendent', 'En cors')`, ...BAJAS)[0].n;
    expect(Number(abiertas)).toBeGreaterThan(0);
    const responsables = [...new Set(m.sql(`SELECT DISTINCT j.value AS d FROM participacions p, json_each(p.responsables) j WHERE p.alumne_id IN (?, ?)`, ...BAJAS)
      .map(r => String(r.d)))];
    for (const id of BAJAS) expect((await m.pedir('POST', `/api/direccio/alumnes/${id}/actiu`, { actiu: false }, { cookie: admin })).estado).toBe(200);

    for (const quien of ['d-admin', ...responsables]) {
      const s: EstadoEscenaris = (await m.pedir('GET', '/api/estat', undefined, { cookie: quien === 'd-admin' ? admin : await m.entrar(quien) })).datos.estado;
      const vivos = new Set(s.alumnos.map(a => a.id));
      for (const id of BAJAS) expect(vivos.has(id)).toBe(false);
      for (const k of ['elecciones', 'participaciones', 'documentos', 'versiones', 'ajustes', 'historico'] as const) {
        expect((s[k] as Ids).every(x => vivos.has(x.alumnoId)), `${quien} · ${k}`).toBe(true);
      }
      // «Avalorar»: los chips cuentan lo mismo que la lista (grupos con ciclo).
      const grupos = agrupar(s, s.participaciones.filter(p => esResponsable(s, quien, p)));
      expect(grupos.filter(g => g.parts.some(abierta)).length).toBe(grupos.filter(g => g.etapa && g.parts.some(abierta)).length);
      expect(grupos.every(g => g.etapa)).toBe(true);
      // Alumnos por clase (para quien no ve a todos): sin las bajas.
      for (const [claseId, n] of Object.entries(s.alumnosPorClase ?? {})) {
        if (quien === 'd-admin') expect(n, claseId).toBe(s.alumnos.filter(a => a.claseId === claseId).length);
      }
    }
    const s: EstadoEscenaris = (await m.pedir('GET', '/api/estat', undefined, { cookie: admin })).datos.estado;
    expect(s.bajas?.map(a => a.id).sort()).toEqual([...BAJAS].sort());
    // La baja libera su plaza al momento (ADR 0017): la pantalla cuenta lo mismo que los triggers de cupo
    // (solo alumnado activo), y las elecciones siguen en la base.
    const suyas = m.sql(`SELECT classe_id, escenari_id, trimestre_id, torn FROM eleccions WHERE alumne_id IN (?, ?) AND escenari_id IS NOT NULL
      AND trimestre_id IN (SELECT id FROM trimestres WHERE curs_id = ?)`, ...BAJAS, s.curso.id) as { classe_id: string; escenari_id: string; trimestre_id: string; torn: number }[];
    expect(suyas.length).toBeGreaterThan(0);
    expect(plazasCurso(s).some(p => BAJAS.includes(p.alumnoId))).toBe(false);
    for (const x of suyas) {
      const enBase = Number(m.sql(`SELECT count(*) AS n FROM eleccions WHERE classe_id = ? AND escenari_id = ? AND trimestre_id = ? AND torn = ?
        AND alumne_id IN (SELECT id FROM alumnes WHERE actiu = 1)`, x.classe_id, x.escenari_id, x.trimestre_id, x.torn)[0].n);
      expect(ocupadas(s, x.classe_id, x.escenari_id, x.trimestre_id, Number(x.torn))).toBe(enBase);
    }
    // Nada se ha borrado: al volver de la baja, todo vuelve.
    for (const id of BAJAS) await m.pedir('POST', `/api/direccio/alumnes/${id}/actiu`, { actiu: true }, { cookie: admin });
    const vuelta: EstadoEscenaris = (await m.pedir('GET', '/api/estat', undefined, { cookie: admin })).datos.estado;
    expect(vuelta.participaciones.filter(p => BAJAS.includes(p.alumnoId)).length).toBe(Number(m.sql(`SELECT count(*) AS n FROM participacions WHERE alumne_id IN (?, ?)`, ...BAJAS)[0].n));
    expect(plazasCurso(vuelta).filter(p => BAJAS.includes(p.alumnoId) && p.origen === 'eleccion').length).toBe(suyas.length);
  });

  it('a una elección por enlazar de un alumno de baja no se le crea evaluación (y al volver, sí)', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    const p = m.sql(`SELECT p.id, p.eleccio_id, p.alumne_id FROM participacions p JOIN trimestres t ON t.id = p.trimestre_id
      WHERE p.estat = 'Pendent' AND t.estat = 'Obèrt' AND NOT EXISTS (SELECT 1 FROM notes n WHERE n.participacio_id = p.id) LIMIT 1`)[0];
    const alumno = String(p.alumne_id);
    m.sql(`DELETE FROM participacions WHERE id = ?`, p.id);
    m.sql(`UPDATE eleccions SET estat = 'Enregistrada' WHERE id = ?`, p.eleccio_id);
    expect((await m.pedir('POST', `/api/direccio/alumnes/${alumno}/actiu`, { actiu: false }, { cookie: admin })).estado).toBe(200);
    await m.pedir('GET', '/api/estat', undefined, { cookie: admin });
    expect(m.sql(`SELECT count(*) AS n FROM participacions WHERE eleccio_id = ?`, p.eleccio_id)[0].n).toBe(0);
    expect((await m.pedir('POST', `/api/direccio/alumnes/${alumno}/actiu`, { actiu: true }, { cookie: admin })).estado).toBe(200);
    await m.pedir('GET', '/api/estat', undefined, { cookie: admin });
    expect(m.sql(`SELECT count(*) AS n FROM participacions WHERE eleccio_id = ?`, p.eleccio_id)[0].n).toBe(1);
  });
});

/** Tablas con una columna `alumne_id` (todas las que dependen de un alumno), leídas del esquema: si mañana hay otra, entra sola. */
const tablasDeAlumno = (m: Awaited<ReturnType<typeof montar>>) => m.sql(`SELECT m.name AS t FROM sqlite_master m WHERE m.type = 'table'
  AND EXISTS (SELECT 1 FROM pragma_table_info(m.name) c WHERE c.name = 'alumne_id')`).map(r => String(r.t));
const filasDe = (m: Awaited<ReturnType<typeof montar>>, id: string) => Object.fromEntries([
  ...tablasDeAlumno(m).map(t => [t, Number(m.sql(`SELECT count(*) AS n FROM ${t} WHERE alumne_id = ?`, id)[0].n)]),
  ['notes', Number(m.sql(`SELECT count(*) AS n FROM notes WHERE participacio_id IN (SELECT id FROM participacions WHERE alumne_id = ?)`, id)[0].n)],
  ['alumnes', Number(m.sql(`SELECT count(*) AS n FROM alumnes WHERE id = ?`, id)[0].n)],
]);

describe('eliminar definitivamente alumnos de baja', () => {
  it('permisos, solo de baja, confirmación; todo lo suyo fuera en un lote (también trimestre barrado y versiones); registro', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    const tutor = await m.entrar('d-t4a');
    const [a, b] = BAJAS;
    // Activo: no se elimina (la regla y, si se salta, la base).
    expect((await m.pedir('POST', '/api/direccio/alumnes/eliminar', { ids: [a], confirmar: true }, { cookie: admin })).estado).toBe(422);
    expect(() => m.sql(`DELETE FROM alumnes WHERE id = ?`, a)).toThrow(/sonque se pòt eliminar/);
    expect(() => m.sql(`UPDATE alumnes SET esborrant = 1 WHERE id = ?`, a)).toThrow(/sonque se pòt eliminar/);
    for (const id of BAJAS) await m.pedir('POST', `/api/direccio/alumnes/${id}/actiu`, { actiu: false }, { cookie: admin });
    // Aun de baja, sin la marca la base no deja borrar su historia.
    expect(() => m.sql(`DELETE FROM versions_text WHERE alumne_id = ?`, a)).toThrow(/sonque se pòt apondre/);
    expect(() => m.sql(`DELETE FROM alumnes WHERE id = ?`, a)).toThrow(/sonque se pòt eliminar/);
    // Que haya de todo: versiones del texto, evaluación acabada con notas, trimestre barrado, sesión de la web.
    const antes = filasDe(m, a);
    expect(antes.participacions).toBeGreaterThan(0);
    expect(antes.notes).toBeGreaterThan(0);
    m.sql(`INSERT INTO versions_text (id, alumne_id, trimestre_id, torn, autor_id, texte, revisio, at) VALUES ('v-x', ?, 't2', 1, 'd-admin', 'Tèxte ficticí', 999, '2026-12-01')`, a);
    m.sql(`INSERT INTO sessions_alumne (id, token_hash, alumne_id, caduca) VALUES ('s-x', 'h-x', ?, '2999-01-01')`, a);
    m.sql(`UPDATE trimestres SET estat = 'Barrat' WHERE id = 't1'`);
    // Permisos y confirmación.
    expect((await m.pedir('POST', '/api/direccio/alumnes/eliminar', { ids: [a], confirmar: true }, { cookie: tutor })).estado).toBe(403);
    expect((await m.pedir('POST', '/api/direccio/alumnes/eliminar', { ids: [a] }, { cookie: admin })).estado).toBe(400);
    expect((await m.pedir('POST', '/api/direccio/alumnes/eliminar', { ids: 'x', confirmar: true }, { cookie: admin })).estado).toBe(400);
    expect((await m.pedir('POST', '/api/direccio/alumnes/eliminar', { ids: [a, 'a-c-4a-1'], confirmar: true }, { cookie: admin })).estado).toBe(422);
    expect(filasDe(m, a).alumnes).toBe(1);
    const otros = Number(m.sql(`SELECT count(*) AS n FROM participacions WHERE alumne_id <> ?`, a)[0].n);
    // La dirección (no solo la administración) puede.
    m.sql(`UPDATE docents SET rol = 'direccio' WHERE id = 'd-t4b'`);
    const direccio = await m.entrar('d-t4b');
    const r = await m.pedir('POST', '/api/direccio/alumnes/eliminar', { ids: [a], confirmar: true }, { cookie: direccio });
    expect([r.estado, r.datos]).toEqual([200, { ok: true, eliminats: 1 }]);
    expect(Object.values(filasDe(m, a)).every(n => n === 0), JSON.stringify(filasDe(m, a))).toBe(true);
    expect(Number(m.sql(`SELECT count(*) AS n FROM participacions`)[0].n)).toBe(otros);
    expect(filasDe(m, b).alumnes).toBe(1);
    expect(m.sql(`SELECT accio, entitat, entitat_id, detall FROM registre ORDER BY id DESC LIMIT 1`)[0])
      .toMatchObject({ accio: 'Alumne eliminat', entitat: 'alumne', entitat_id: a, detall: expect.stringMatching(/definitivament/) });
    // Las protecciones siguen para los demás.
    expect(() => m.sql(`DELETE FROM versions_text WHERE alumne_id <> ?`, a)).toThrow(/sonque se pòt apondre/);
    const s: EstadoEscenaris = (await m.pedir('GET', '/api/estat', undefined, { cookie: admin })).datos.estado;
    expect(s.bajas?.map(x => x.id)).toEqual([b]);
    // Ya no existe: 422.
    expect((await m.pedir('POST', '/api/direccio/alumnes/eliminar', { ids: [a], confirmar: true }, { cookie: admin })).estado).toBe(422);
  });

  it('varios de una vez; si alguien da de alta a uno mientras tanto, no se elimina ninguno (409)', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    for (const id of BAJAS) await m.pedir('POST', `/api/direccio/alumnes/${id}/actiu`, { actiu: false }, { cookie: admin });
    // Carrera: la regla ve los dos de baja, pero la base ya tiene a uno de alta (trigger dentro del lote).
    m.sql(`CREATE TRIGGER prova_carrera BEFORE UPDATE OF esborrant ON alumnes WHEN NEW.id = '${BAJAS[1]}' BEGIN UPDATE alumnes SET actiu = 1 WHERE id = '${BAJAS[1]}'; END`);
    const r = await m.pedir('POST', '/api/direccio/alumnes/eliminar', { ids: BAJAS, confirmar: true }, { cookie: admin });
    expect(r.estado).toBe(409);
    for (const id of BAJAS) expect(filasDe(m, id).alumnes).toBe(1);
    expect(filasDe(m, BAJAS[0]).participacions).toBeGreaterThan(0);
    m.sql(`DROP TRIGGER prova_carrera`);
    m.sql(`UPDATE alumnes SET actiu = 0 WHERE id = ?`, BAJAS[1]);
    const ok = await m.pedir('POST', '/api/direccio/alumnes/eliminar', { ids: BAJAS, confirmar: true }, { cookie: admin });
    expect([ok.estado, ok.datos.eliminats]).toEqual([200, 2]);
    for (const id of BAJAS) expect(Object.values(filasDe(m, id)).every(n => n === 0)).toBe(true);
  });
});
