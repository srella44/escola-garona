import { describe, expect, it } from 'vitest';
import { abierta, agrupar, esResponsable, type EstadoEscenaris } from '@garona/reglas-escenarios';
import { montar } from './ayuda';

/*
 * Alumnado de baja contra la API real (D1 en memoria con la semilla ficticia). Fallo visto en producción:
 * «Avalorar» decía «Damb pendents 3» y la lista salía vacía (evaluaciones de alumnos de baja en el estado).
 */

const BAJAS = ['a-c-4a-4', 'a-c-4b-3'];
type Ids = { alumnoId: string }[];

describe('alumnado de baja: fuera de todo lo pendiente', () => {
  it('el estado (dirección y profesorado) no lleva nada suyo; recuentos = listas; sus plazas siguen contando', async () => {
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
    // Sus elecciones siguen ocupando plaza (la base las cuenta en el cupo): la pantalla también.
    const conEscenario = Number(m.sql(`SELECT count(*) AS n FROM eleccions WHERE alumne_id IN (?, ?) AND escenari_id IS NOT NULL
      AND trimestre_id IN (SELECT id FROM trimestres WHERE curs_id = ?)`, ...BAJAS, s.curso.id)[0].n);
    expect(s.plazasBajas?.length).toBe(conEscenario);
    // Nada se ha borrado: al volver de la baja, todo vuelve.
    for (const id of BAJAS) await m.pedir('POST', `/api/direccio/alumnes/${id}/actiu`, { actiu: true }, { cookie: admin });
    const vuelta: EstadoEscenaris = (await m.pedir('GET', '/api/estat', undefined, { cookie: admin })).datos.estado;
    expect(vuelta.participaciones.filter(p => BAJAS.includes(p.alumnoId)).length).toBe(Number(m.sql(`SELECT count(*) AS n FROM participacions WHERE alumne_id IN (?, ?)`, ...BAJAS)[0].n));
    expect(vuelta.plazasBajas).toBeUndefined();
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
