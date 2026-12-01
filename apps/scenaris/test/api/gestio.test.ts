import { describe, expect, it } from 'vitest';
import { cookieDe, montar } from './ayuda';

/*
 * Consola de la dirección (ADR 0011) contra la API real (D1 en memoria con la semilla ficticia): permisos en
 * el servidor, alumnado (alta, traslado, baja e importación con vista previa), tutorías, responsables,
 * catálogo, carátulas (tipo por los bytes, caché con ETag, sesión de docente o de alumno) y cuentas.
 */

/** PNG de 1×1 generado (nunca imágenes reales en el repositorio). */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const nAlumnes = (m: Awaited<ReturnType<typeof montar>>) => Number(m.sql(`SELECT count(*) AS n FROM alumnes`)[0].n);
const ultimo = (m: Awaited<ReturnType<typeof montar>>) => m.sql(`SELECT accio, detall FROM registre ORDER BY id DESC LIMIT 1`)[0];

describe('consola · alumnado', () => {
  it('alta con usuario único, traslado de clase y baja (fuera de la web al momento); solo la dirección', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    const tutor = await m.entrar('d-t4a');
    const datos = { nom: 'Nora', cognoms: 'Pradèr Lana', classeId: 'c-4a', usuari: 'N.Prader2017' };
    expect((await m.pedir('POST', '/api/direccio/alumnes', datos, { cookie: tutor })).estado).toBe(403);
    const alta = await m.pedir('POST', '/api/direccio/alumnes', datos, { cookie: admin });
    expect(alta.estado).toBe(200);
    const id = alta.datos.id;
    expect(m.sql(`SELECT nom, cognoms, usuari, actiu FROM alumnes WHERE id = ?`, id)[0]).toEqual({ nom: 'Nora', cognoms: 'Pradèr Lana', usuari: 'n.prader2017', actiu: 1 });
    expect(ultimo(m)).toMatchObject({ accio: 'Alumne creat' });
    // Usuario repetido (también uno de otro curso): rechazado por la regla o por la base.
    const rep = await m.pedir('POST', '/api/direccio/alumnes', { ...datos, nom: 'Altra' }, { cookie: admin });
    expect(rep.estado).toBe(422);
    m.sql(`INSERT INTO alumnes (id, nom, usuari, actiu) VALUES ('vielh', 'Ancian', 'o.vielh2016', 1)`);
    const base = await m.pedir('POST', '/api/direccio/alumnes', { ...datos, nom: 'Altra', usuari: 'o.vielh2016' }, { cookie: admin });
    expect([base.estado, base.datos.missatge]).toEqual([409, expect.stringMatching(/ja l’a un aute alumne/)]);
    // Traslado de clase.
    expect((await m.pedir('POST', '/api/direccio/alumnes', { ...datos, id, classeId: 'c-4b' }, { cookie: admin })).estado).toBe(200);
    expect(m.sql(`SELECT classe_id FROM matricules WHERE alumne_id = ?`, id)[0].classe_id).toBe('c-4b');
    expect(ultimo(m)).toMatchObject({ accio: 'Alumne cambiat de classa', detall: 'Nora Pradèr Lana · 4au A → 4au B' });
    // La dirección ve el alumno nuevo con sus partes; el tutor, sin usuario.
    const est = (await m.pedir('GET', '/api/estat', undefined, { cookie: admin })).datos.estado;
    expect(est.alumnos.find((a: { id: string }) => a.id === id)).toMatchObject({ nombre: 'Nora Pradèr Lana', nombrePila: 'Nora', apellidos: 'Pradèr Lana', usuario: 'n.prader2017' });
    // Baja: el alumno con sesión en la web la pierde.
    await m.pedir('POST', '/api/direccio/torns/r-6/alumnat', { obert: true }, { cookie: admin });
    const alumne = cookieDe(await m.pedir('POST', '/api/alumnat/entrar', { usuari: 'n.prader2017' }), '__Host-scenaris-alumne');
    expect((await m.pedir('GET', '/api/alumnat/jo', undefined, { alumne })).datos.alumne.nom).toBe('Nora P.');
    expect((await m.pedir('POST', `/api/direccio/alumnes/${id}/actiu`, { actiu: false }, { cookie: admin })).estado).toBe(200);
    expect((await m.pedir('GET', '/api/alumnat/jo', undefined, { alumne })).estado).toBe(401);
    const est2 = (await m.pedir('GET', '/api/estat', undefined, { cookie: admin })).datos.estado;
    expect(est2.alumnos.some((a: { id: string }) => a.id === id)).toBe(false);
    expect(est2.bajas.map((a: { id: string }) => a.id)).toEqual([id]);
    expect((await m.pedir('GET', '/api/estat', undefined, { cookie: tutor })).datos.estado.bajas).toBeUndefined();
    expect((await m.pedir('POST', `/api/direccio/alumnes/${id}/actiu`, { actiu: true }, { cookie: admin })).estado).toBe(200);
    expect(m.sql(`SELECT actiu FROM alumnes WHERE id = ?`, id)[0].actiu).toBe(1);
  });

  it('importación: vista previa del servidor (usuarios de toda la base) y crea solo las filas buenas', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    m.sql(`INSERT INTO alumnes (id, nom, usuari, actiu) VALUES ('vielh', 'Ancian', 'n.sola2017', 0)`);
    const files = [
      { nom: 'Nil Sola', cognoms: '', classe: '4au A', usuari: '' },
      { nom: 'Pau', cognoms: 'Tuca', classe: '9au Z', usuari: '' },
      { nom: 'Ona', cognoms: 'Sèrra', classe: '4B', usuari: 'o.serra2017' },
    ];
    const antes = nAlumnes(m);
    const previa = await m.pedir('POST', '/api/direccio/alumnes/importar', { files }, { cookie: admin });
    expect(previa.estado).toBe(200);
    expect(previa.datos.files.map((f: { estado: string }) => f.estado)).toEqual(['crear', 'error', 'crear']);
    // «n.sola2017» lo tiene un alumno de baja (solo lo sabe el servidor): propone otro.
    expect(previa.datos.files[0].usuario).toBe('ni.sola2017');
    expect(nAlumnes(m)).toBe(antes);
    expect((await m.pedir('POST', '/api/direccio/alumnes/importar', { files, importar: true }, { cookie: await m.entrar('d-t4b') })).estado).toBe(403);
    const imp = await m.pedir('POST', '/api/direccio/alumnes/importar', { files, importar: true }, { cookie: admin });
    expect([imp.estado, imp.datos.creats]).toEqual([200, 2]);
    expect(nAlumnes(m)).toBe(antes + 2);
    expect(m.sql(`SELECT m.classe_id FROM alumnes a JOIN matricules m ON m.alumne_id = a.id WHERE a.usuari = 'o.serra2017'`)[0].classe_id).toBe('c-4b');
    expect(ultimo(m)).toMatchObject({ accio: 'Alumnat importat', detall: '2 alumnes naui · 1 files sautades' });
    expect((await m.pedir('POST', '/api/direccio/alumnes/importar', { files: Array(501).fill(files[0]) }, { cookie: admin })).estado).toBe(400);
  });
});

describe('consola · tutorías, responsables y catálogo', () => {
  it('tutor de una clase y responsables por etapa (con las evaluaciones abiertas)', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    expect((await m.pedir('POST', '/api/direccio/classes/c-4a/tutor', { docentId: 'd-m1' }, { cookie: await m.entrar('d-t4a') })).estado).toBe(403);
    expect((await m.pedir('POST', '/api/direccio/classes/c-4a/tutor', { docentId: 'd-m1' }, { cookie: admin })).estado).toBe(200);
    expect(m.sql(`SELECT tutor_id FROM classes WHERE id = 'c-4a'`)[0].tutor_id).toBe('d-m1');
    expect((await m.pedir('POST', '/api/direccio/classes/c-4a/tutor', { docentId: null }, { cookie: admin })).estado).toBe(200);
    expect(m.sql(`SELECT tutor_id FROM classes WHERE id = 'c-4a'`)[0].tutor_id).toBeNull();
    const abiertas = Number(m.sql(`SELECT count(*) AS n FROM participacions p JOIN trimestres t ON t.id = p.trimestre_id
      WHERE p.escenari_id = 'e-labo' AND p.estat IN ('Pendent', 'En cors') AND t.estat = 'Obèrt'`)[0].n);
    expect(abiertas).toBeGreaterThan(0);
    const r = await m.pedir('POST', '/api/direccio/escenaris/e-labo/responsables', { etapa: 'Cicle superior', docents: ['d-m2'], obertes: true }, { cookie: admin });
    expect([r.estado, r.datos.actualizades]).toEqual([200, abiertas]);
    expect(m.sql(`SELECT responsables FROM escenaris_etapa WHERE escenari_id = 'e-labo' AND etapa = 'Cicle superior'`)[0].responsables).toBe('["d-m2"]');
    expect(Number(m.sql(`SELECT count(*) AS n FROM participacions WHERE escenari_id = 'e-labo' AND responsables = '["d-m2"]'`)[0].n)).toBe(abiertas);
    expect((await m.pedir('POST', '/api/direccio/escenaris/e-labo/responsables', { etapa: 'Infantila', docents: null }, { cookie: admin })).estado).toBe(200);
    expect(m.sql(`SELECT count(*) AS n FROM escenaris_etapa WHERE escenari_id = 'e-labo' AND etapa = 'Infantila'`)[0].n).toBe(0);
    expect((await m.pedir('POST', '/api/direccio/escenaris/e-labo/responsables', { etapa: 'Infantila', docents: ['a', 'b', 'c'] }, { cookie: admin })).estado).toBe(400);
  });

  it('escenario nuevo y cambio; nombre único', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    const datos = { nom: 'Astronomia', descripcio: 'Mirar es estèles.', espai: 'Sala gran', color: '#3567a8', icona: 'mon', actiu: true, responsables: { 'Cicle superior': ['d-m1'], Infantila: [] } };
    const r = await m.pedir('POST', '/api/direccio/escenaris', datos, { cookie: admin });
    expect(r.estado).toBe(200);
    expect(m.sql(`SELECT nom, color, icona, actiu FROM escenaris WHERE id = ?`, r.datos.id)[0]).toEqual({ nom: 'Astronomia', color: '#3567A8', icona: 'mon', actiu: 1 });
    expect(m.sql(`SELECT etapa, responsables FROM escenaris_etapa WHERE escenari_id = ? ORDER BY etapa`, r.datos.id))
      .toEqual([{ etapa: 'Cicle superior', responsables: '["d-m1"]' }, { etapa: 'Infantila', responsables: '[]' }]);
    expect((await m.pedir('POST', '/api/direccio/escenaris', { ...datos, nom: 'LABORATÒRI' }, { cookie: admin })).estado).toBe(422);
    const ed = await m.pedir('POST', '/api/direccio/escenaris', { ...datos, id: r.datos.id, actiu: false, responsables: { 'Cicle superior': ['d-m2'] } }, { cookie: admin });
    expect(ed.estado).toBe(200);
    expect(m.sql(`SELECT count(*) AS n FROM escenaris_etapa WHERE escenari_id = ?`, r.datos.id)[0].n).toBe(1);
    expect(m.sql(`SELECT actiu FROM escenaris WHERE id = ?`, r.datos.id)[0].actiu).toBe(0);
    expect((await m.pedir('POST', '/api/direccio/escenaris', datos, { cookie: await m.entrar('d-m1') })).estado).toBe(403);
    expect((await m.pedir('POST', '/api/direccio/caratules/forma', { forma: 'polaroid' }, { cookie: admin })).estado).toBe(200);
    expect((await m.pedir('GET', '/api/estat', undefined, { cookie: admin })).datos.estado.config.formaCaratula).toBe('polaroid');
  });
});

describe('consola · carátulas', () => {
  it('se sube (tipo por los bytes), se sirve con sesión, caché larga y ETag, y se quita', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    const tutor = await m.entrar('d-t4a');
    const subir = (cuerpo: object, cookie = admin) => m.pedir('POST', '/api/direccio/escenaris/e-labo/caratula', cuerpo, { cookie });
    expect((await subir({ mime: 'image/png', contingut: PNG }, tutor)).estado).toBe(403);
    expect((await subir({ mime: 'image/png', contingut: btoa('<svg onload="alert(1)"/>') })).estado).toBe(422);
    expect((await subir({ mime: 'image/webp', contingut: PNG })).estado).toBe(422);
    const r = await subir({ mime: 'image/png', contingut: PNG, amplada: 1, nautada: 1 });
    expect(r.estado).toBe(201);
    const v = r.datos.versio;
    expect(v).toMatch(/^[0-9a-f]{32}$/);
    expect(ultimo(m)).toMatchObject({ accio: 'Caratula pujada' });
    const est = (await m.pedir('GET', '/api/estat', undefined, { cookie: tutor })).datos.estado;
    expect(est.escenarios.find((e: { id: string }) => e.id === 'e-labo').caratula).toBe(v);
    // Sin sesión, nada.
    expect((await m.pedir('GET', `/api/caratules/e-labo?v=${v}`)).estado).toBe(401);
    const g = await m.pedir('GET', `/api/caratules/e-labo?v=${v}`, undefined, { cookie: tutor });
    expect(g.estado).toBe(200);
    expect(g.cabeceras.get('Content-Type')).toBe('image/png');
    expect(g.cabeceras.get('ETag')).toBe(`"${v}"`);
    expect(g.cabeceras.get('Cache-Control')).toBe('private, max-age=31536000, immutable');
    expect(g.cabeceras.get('Content-Security-Policy')).toMatch(/^sandbox/);
    expect(g.cabeceras.get('X-Content-Type-Options')).toBe('nosniff');
    const sinV = await m.pedir('GET', '/api/caratules/e-labo', undefined, { cookie: tutor });
    expect(sinV.cabeceras.get('Cache-Control')).toBe('private, no-cache');
    const h = new Headers({ Cookie: `__Host-scenaris=${tutor}`, 'If-None-Match': `"${v}"` });
    const { manejar } = await import('../../functions/_lib/app');
    const c304 = await manejar(new Request(`https://scenaris.exemple.test/api/caratules/e-labo?v=${v}`, { headers: h }), m.env);
    expect(c304.status).toBe(304);
    // El alumnado con sesión también la ve (tarjetas de su web); la vista lleva la versión y la forma.
    await m.pedir('POST', '/api/direccio/torns/r-6/alumnat', { obert: true }, { cookie: admin });
    const alumne = cookieDe(await m.pedir('POST', '/api/alumnat/entrar', { usuari: 'a.serra2017' }), '__Host-scenaris-alumne');
    expect((await m.pedir('GET', `/api/caratules/e-labo?v=${v}`, undefined, { alumne })).estado).toBe(200);
    const jo = (await m.pedir('GET', '/api/alumnat/jo', undefined, { alumne })).datos;
    expect(jo.forma).toBe('adhesiu');
    expect(jo.escenaris.find((e: { escenarioId: string }) => e.escenarioId === 'e-labo').caratula).toBe(v);
    // Quitar: vuelve a la ilustración.
    expect((await m.pedir('POST', '/api/direccio/escenaris/e-labo/caratula/treir', {}, { cookie: admin })).estado).toBe(200);
    expect((await m.pedir('GET', '/api/caratules/e-labo', undefined, { cookie: tutor })).estado).toBe(404);
    expect(ultimo(m)).toMatchObject({ accio: 'Caratula trèta' });
  });

  it('demasiado grande → 413', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    const grande = btoa(String.fromCharCode(0x89, 0x50, 0x4e, 0x47) + 'x'.repeat(600_100));
    const r = await m.pedir('POST', '/api/direccio/escenaris/e-labo/caratula', { mime: 'image/png', contingut: grande }, { cookie: admin });
    expect(r.estado).toBe(413);
  });
});

describe('consola · cuentas del profesorado', () => {
  it('cambio de nombre y rol, baja protegida y vuelta; solo la administración', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    const mestre = await m.entrar('d-m2');
    expect((await m.pedir('POST', '/api/admin/docents/d-m2', { nom: 'X', rol: 'admin' }, { cookie: mestre })).estado).toBe(403);
    expect((await m.pedir('POST', '/api/admin/docents/d-m2', { nom: 'Mèstra Elna Nòva', rol: 'direccio' }, { cookie: admin })).estado).toBe(200);
    expect(m.sql(`SELECT nom, rol FROM docents WHERE id = 'd-m2'`)[0]).toEqual({ nom: 'Mèstra Elna Nòva', rol: 'direccio' });
    // La única administración no se quita su rol ni se da de baja.
    expect((await m.pedir('POST', '/api/admin/docents/d-admin', { nom: 'Direccion (demo)', rol: 'mestre' }, { cookie: admin })).estado).toBe(422);
    expect((await m.pedir('POST', '/api/admin/docents/d-admin/actiu', { actiu: false }, { cookie: admin })).estado).toBe(422);
    // Responsable de un escenario: primero se cambia.
    const r = await m.pedir('POST', '/api/admin/docents/d-m2/actiu', { actiu: false }, { cookie: admin });
    expect([r.estado, r.datos.missatge]).toEqual([422, expect.stringMatching(/responsable/)]);
    const alta = await m.pedir('POST', '/api/admin/docents', { nom: 'Mèstre Provisionau', usuari: 'provisionau.demo', rol: 'mestre' }, { cookie: admin });
    const id = alta.datos.id;
    expect((await m.pedir('POST', `/api/admin/docents/${id}/actiu`, { actiu: false }, { cookie: admin })).estado).toBe(200);
    expect(m.sql(`SELECT actiu FROM docents WHERE id = ?`, id)[0].actiu).toBe(0);
    expect(ultimo(m)).toMatchObject({ accio: 'Docent de baixa' });
    expect((await m.pedir('POST', `/api/admin/docents/${id}/codi`, {}, { cookie: admin })).estado).toBe(400);
    expect((await m.pedir('POST', `/api/admin/docents/${id}/actiu`, { actiu: true }, { cookie: admin })).estado).toBe(200);
    // «Restablir eth PIN» = código nuevo: el PIN anterior deja de valer.
    expect((await m.pedir('POST', '/api/admin/docents/d-m2/codi', {}, { cookie: admin })).estado).toBe(200);
    expect((await m.pedir('POST', '/api/acceso/entrar', { usuari: 'elna.demo', pin: '2580' })).estado).toBe(401);
  });
});
