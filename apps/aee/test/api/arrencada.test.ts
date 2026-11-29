import { describe, expect, it } from 'vitest';
import { montar } from './ayuda';

/* POST /api/acceso/arrencada: primeras cuentas de administración con el secreto ARRENCADA_CLAU (docs/despliegue-aee.md). */

const CLAU = 'clau-d-arrencada-de-proves-0123456789abcdef';
const ruta = '/api/acceso/arrencada';
const conClau = (clau = CLAU) => ({ cabeceras: { 'X-AEE-Arrencada': clau } });

describe('arrencada', () => {
  it('sin ARRENCADA_CLAU la ruta no existe: 404 como cualquier adreça, también sin CSRF o con GET', async () => {
    const t = await montar();
    const r = await t.pedir('POST', ruta, { usuaris: ['admin.demo'] }, conClau());
    expect(r.estado).toBe(404);
    expect(r.datos).toEqual((await t.pedir('POST', '/api/acceso/inexistenta', {})).datos);
    expect((await t.pedir('POST', ruta, { usuaris: ['admin.demo'] }, { ...conClau(), csrf: false })).estado).toBe(404);
    expect((await t.pedir('GET', ruta)).estado).toBe(404);
    // Un secreto demasiado corto cuenta como no puesto.
    t.env.ARRENCADA_CLAU = 'curta';
    expect((await t.pedir('POST', ruta, { usuaris: ['admin.demo'] }, conClau('curta'))).estado).toBe(404);
    expect(t.sql(`SELECT count(*) AS n FROM registre WHERE actor_nom = 'Arrencada'`)[0].n).toBe(0);
  });

  it('exige las cabeceras CSRF habituales', async () => {
    const t = await montar();
    t.env.ARRENCADA_CLAU = CLAU;
    expect((await t.pedir('POST', ruta, { usuaris: ['admin.demo'] }, { ...conClau(), csrf: false })).estado).toBe(403);
    expect((await t.pedir('POST', ruta, { usuaris: ['admin.demo'] }, { ...conClau(), origen: 'https://mau.exemple' })).datos.error).toBe('csrf');
  });

  it('secreto erróneo: 403, no cambia nada y cuenta en el límite por IP (429 al llegar)', async () => {
    const t = await montar();
    t.env.ARRENCADA_CLAU = CLAU;
    const antes = t.sql(`SELECT * FROM credencials WHERE monitor_id = 'm-admin'`)[0];
    for (const mala of ['', `${CLAU}x`, CLAU.slice(0, -1)]) {
      const r = await t.pedir('POST', ruta, { usuaris: ['admin.demo'] }, conClau(mala));
      expect(r.estado).toBe(403);
    }
    expect(t.sql(`SELECT * FROM credencials WHERE monitor_id = 'm-admin'`)[0]).toEqual(antes);
    for (let i = 0; i < 17; i++) await t.pedir('POST', ruta, { usuaris: ['admin.demo'] }, conClau('mala'));
    const r = await t.pedir('POST', ruta, { usuaris: ['admin.demo'] }, conClau());
    expect(r.estado).toBe(429);
    // Desde otra IP, el secreto bueno funciona.
    expect((await t.pedir('POST', ruta, { usuaris: ['admin.demo'] }, { ...conClau(), ip: '198.51.100.40' })).estado).toBe(200);
  });

  it('rechaza (todo o nada) usuarios que no son de administración o no existen', async () => {
    const t = await montar();
    t.env.ARRENCADA_CLAU = CLAU;
    for (const usuaris of [['aina.portet'], ['admin.demo', 'aina.portet'], ['ningun.demo'], [], 'admin.demo']) {
      const r = await t.pedir('POST', ruta, { usuaris }, conClau());
      expect([400, 422]).toContain(r.estado);
    }
    expect(t.sql(`SELECT count(*) AS n FROM registre WHERE actor_nom = 'Arrencada'`)[0].n).toBe(0);
    expect((await t.pedir('POST', '/api/acceso/entrar', { usuari: 'admin.demo', pin: '2580' })).estado).toBe(200);
  });

  it('da códigos que sirven en /activar (un solo uso), revoca sesiones y deja el registro', async () => {
    const t = await montar();
    t.env.ARRENCADA_CLAU = CLAU;
    const ck = await t.entrar('admin.demo');
    const r = await t.pedir('POST', ruta, { usuaris: [' Admin.Demo ', 'admin.demo'] }, conClau());
    expect(r.estado).toBe(200);
    expect(r.datos.codis).toHaveLength(1);
    const [c] = r.datos.codis;
    expect(c).toMatchObject({ usuari: 'admin.demo', codi: expect.stringMatching(/^\d{6}$/) });
    expect(r.cabeceras.get('Cache-Control')).toBe('no-store');
    // El código no está en claro en la base; el PIN anterior y la sesión abierta ya no valen.
    const cred = t.sql(`SELECT * FROM credencials WHERE monitor_id = 'm-admin'`)[0];
    expect(cred.pin_hash).toBeNull();
    expect(JSON.stringify(cred)).not.toContain(c.codi);
    expect((await t.pedir('GET', '/api/acceso/jo', undefined, { cookie: ck })).estado).toBe(401);
    expect((await t.pedir('POST', '/api/acceso/entrar', { usuari: 'admin.demo', pin: '2580' })).estado).toBe(401);
    const reg = t.sql(`SELECT actor_id, actor_nom, accio, entitat, entitat_id FROM registre WHERE actor_nom = 'Arrencada'`);
    expect(reg).toEqual([{ actor_id: null, actor_nom: 'Arrencada', accio: 'Arrencada: còdi d’accès', entitat: 'monitor', entitat_id: 'm-admin' }]);

    const act = await t.pedir('POST', '/api/acceso/activar', { usuari: 'admin.demo', codi: c.codi, pin: '8642', pin2: '8642' });
    expect(act.estado).toBe(200);
    expect(act.datos.usuari).toMatchObject({ usuario: 'admin.demo', admin: true });
    expect((await t.pedir('POST', '/api/acceso/activar', { usuari: 'admin.demo', codi: c.codi, pin: '9753', pin2: '9753' })).estado).toBe(401);
    expect((await t.pedir('POST', '/api/acceso/entrar', { usuari: 'admin.demo', pin: '8642' })).estado).toBe(200);
  });

  it('tras borrar el secreto, la ruta vuelve a no existir', async () => {
    const t = await montar();
    t.env.ARRENCADA_CLAU = CLAU;
    expect((await t.pedir('POST', ruta, { usuaris: ['admin.demo'] }, conClau())).estado).toBe(200);
    delete t.env.ARRENCADA_CLAU;
    expect((await t.pedir('POST', ruta, { usuaris: ['admin.demo'] }, conClau())).estado).toBe(404);
  });
});
