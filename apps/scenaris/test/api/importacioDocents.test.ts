import { describe, expect, it } from 'vitest';
import { cookieDe, montar } from './ayuda';

/*
 * Importación del profesorado (Consòla › Professorat › «Importar») contra la API real: solo la administración,
 * vista previa con los usuarios y nombres de toda la base (también cuentas de baja), importación de las filas
 * buenas con tutoría y responsable en un lote, y código de activación de cada cuenta nueva (una petición por
 * cuenta) con el que entra.
 */

const files = [
  { nom: 'Nora', cognoms: 'Pradèr', usuari: '', rol: '', tutoria: '6au A', scenaris: 'Codina (Cicle superior)' },
  { nom: 'Pau', cognoms: 'Tuca', usuari: '', rol: 'conserge', tutoria: '', scenaris: '' },
  { nom: 'Ona', cognoms: 'Sèrra', usuari: 'Ona.Serra@escola.test', rol: 'Direcció', tutoria: '', scenaris: '' },
  { nom: 'Elna', cognoms: 'Antiga', usuari: 'elna.antiga', rol: '', tutoria: '', scenaris: '' },
];

describe('importación del profesorado', () => {
  it('vista previa del servidor, importa las filas buenas con tutoría y responsable; códigos uno a uno', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    // Una cuenta de baja con el usuario que propondría la fila 1 y otra con el de la fila 4.
    m.sql(`INSERT INTO docents (id, nom, usuari, rol, actiu) VALUES ('d-vielh', 'Nora Vielha', 'nora.prader', 'mestre', 0), ('d-vielh2', 'Elna Antiga', 'elna.antiga', 'mestre', 0)`);
    const n0 = Number(m.sql(`SELECT count(*) AS n FROM docents`)[0].n);
    const previa = await m.pedir('POST', '/api/admin/docents/importar', { files }, { cookie: admin });
    expect(previa.estado).toBe(200);
    expect(previa.datos.files.map((f: { estado: string }) => f.estado)).toEqual(['crear', 'error', 'crear', 'existent']);
    expect(previa.datos.files[0]).toMatchObject({ usuario: 'nora.prader2', usuarioSugerido: true, tutorias: [{ clase: '6au A' }] });
    expect(previa.datos.files[2]).toMatchObject({ usuario: 'ona.serra', rol: 'direccio' });
    expect(Number(m.sql(`SELECT count(*) AS n FROM docents`)[0].n)).toBe(n0);
    // Solo la administración (ni la dirección ni el profesorado).
    m.sql(`UPDATE docents SET rol = 'direccio' WHERE id = 'd-t5a'`);
    expect((await m.pedir('POST', '/api/admin/docents/importar', { files, importar: true }, { cookie: await m.entrar('d-t5a') })).estado).toBe(403);
    expect((await m.pedir('POST', '/api/admin/docents/importar', { files, importar: true }, { cookie: await m.entrar('d-t4a') })).estado).toBe(403);

    const imp = await m.pedir('POST', '/api/admin/docents/importar', { files, importar: true }, { cookie: admin });
    expect(imp.estado).toBe(200);
    expect(imp.datos.creats.map((d: { usuari: string; rol: string }) => [d.usuari, d.rol])).toEqual([['nora.prader2', 'mestre'], ['ona.serra', 'direccio']]);
    expect(Number(m.sql(`SELECT count(*) AS n FROM docents`)[0].n)).toBe(n0 + 2);
    const nora = imp.datos.creats[0].id;
    expect(m.sql(`SELECT tutor_id FROM classes WHERE id = 'c-6au-a'`)[0].tutor_id).toBe(nora);
    expect(JSON.parse(String(m.sql(`SELECT responsables FROM escenaris_etapa WHERE escenari_id = 'e-cuina' AND etapa = 'Cicle superior'`)[0].responsables))).toEqual(['d-m2', nora]);
    const reg = m.sql(`SELECT accio, detall FROM registre ORDER BY id DESC LIMIT 5`).map(r => r.accio);
    expect(reg).toEqual(['Professorat importat', 'Responsables de scenari', 'Tutor assignat', 'Docent creat', 'Docent creat']);
    // Sin acceso hasta el código; ningún código en claro en la base.
    expect(m.sql(`SELECT count(*) AS n FROM credencials WHERE docent_id = ?`, nora)[0].n).toBe(0);
    const codi = await m.pedir('POST', `/api/admin/docents/${nora}/codi`, {}, { cookie: admin });
    expect(codi.estado).toBe(200);
    expect(codi.datos.codi).toMatch(/^\d{6}$/);
    expect(Date.parse(codi.datos.caduca) - Date.parse(m.reloj.instante)).toBe(72 * 3600_000);
    expect(JSON.stringify(m.sql(`SELECT * FROM credencials WHERE docent_id = ?`, nora))).not.toContain(codi.datos.codi);
    const act = await m.pedir('POST', '/api/acceso/activar', { usuari: 'nora.prader2', codi: codi.datos.codi, pin: '4826', pin2: '4826' });
    expect(act.estado).toBe(200);
    const est = (await m.pedir('GET', '/api/estat', undefined, { cookie: cookieDe(act) })).datos.estado;
    expect(est.clases.find((c: { id: string }) => c.id === 'c-6au-a').tutorId).toBe(nora);
    // Reimportar el mismo fichero no duplica: las cuentas ya existen.
    const otra = await m.pedir('POST', '/api/admin/docents/importar', { files }, { cookie: admin });
    expect(otra.datos.files.map((f: { estado: string }) => f.estado)).toEqual(['existent', 'error', 'existent', 'existent']);
    expect((await m.pedir('POST', '/api/admin/docents/importar', { files, importar: true }, { cookie: admin })).estado).toBe(422);
  });

  it('filas no válidas y límites', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    expect((await m.pedir('POST', '/api/admin/docents/importar', { files: [] }, { cookie: admin })).estado).toBe(400);
    expect((await m.pedir('POST', '/api/admin/docents/importar', { files: Array(101).fill(files[0]) }, { cookie: admin })).estado).toBe(400);
    expect((await m.pedir('POST', '/api/admin/docents/importar', { files: ['x'] }, { cookie: admin })).estado).toBe(400);
  });
});
