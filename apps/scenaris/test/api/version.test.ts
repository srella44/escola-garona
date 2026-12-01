import { describe, expect, it } from 'vitest';
import { montar, PIN_DEMO } from './ayuda';

/*
 * ADR 0011: la API conoce la versión desplegada (su /version.json, por ASSETS) y una app de otra
 * versión (cabecera X-Version distinta) no lee, no escribe y no entra: 409 VERSION.
 */
const conVersion = async (versio: string) => {
  const t = await montar();
  let lecturas = 0;
  t.env.ASSETS = { fetch: async () => { lecturas++; return Response.json({ versio }); } } as unknown as Fetcher;
  return { ...t, lecturas: () => lecturas };
};

describe('versión de la app', () => {
  it('app vieja: 409 VERSION al entrar, al leer y al escribir (también la web del alumnado); no se hace nada', async () => {
    const t = await conVersion('2026.12.01-120000-abc1234');
    const vella = { cabeceras: { 'X-Version': '2026.11.30-090000-0000000' } };
    const entrar = await t.pedir('POST', '/api/acceso/entrar', { usuari: 'direccio.demo', pin: PIN_DEMO }, vella);
    expect(entrar.estado).toBe(409);
    expect(entrar.datos).toMatchObject({ error: 'VERSION', versio: '2026.12.01-120000-abc1234' });
    expect(entrar.cabeceras.get('Set-Cookie')).toBeNull();
    const token = await t.entrar('d-admin');
    expect((await t.pedir('GET', '/api/estat', undefined, { cookie: token, ...vella })).datos.error).toBe('VERSION');
    const antes = t.sql('SELECT COUNT(*) AS n FROM registre')[0].n;
    const escribir = await t.pedir('POST', '/api/direccio/classes/c-4a/tutor', { docentId: 'd-m1' }, { cookie: token, ...vella });
    expect(escribir).toMatchObject({ estado: 409, datos: { error: 'VERSION' } });
    expect(t.sql('SELECT tutor_id FROM classes WHERE id = ?', 'c-4a')[0].tutor_id).toBe('d-t4a');
    expect(t.sql('SELECT COUNT(*) AS n FROM registre')[0].n).toBe(antes);
    expect((await t.pedir('GET', '/api/alumnat/web', undefined, vella)).estado).toBe(409);
    expect(t.lecturas()).toBe(1);
  });

  it('app al día o sin cabecera (imágenes, scripts): sigue como siempre', async () => {
    const t = await conVersion('v-actual');
    const al = await t.pedir('POST', '/api/acceso/entrar', { usuari: 'direccio.demo', pin: PIN_DEMO }, { cabeceras: { 'X-Version': 'v-actual' } });
    expect(al.estado).toBe(200);
    expect((await t.pedir('GET', '/api/acceso/sessio')).estado).toBe(200);
  });

  it('sin /version.json (local sin build, pruebas): no se comprueba', async () => {
    const t = await montar();
    expect((await t.pedir('GET', '/api/acceso/sessio', undefined, { cabeceras: { 'X-Version': 'qualsevol' } })).estado).toBe(200);
    t.env.ASSETS = { fetch: async () => new Response('', { status: 404 }) } as unknown as Fetcher;
    expect((await t.pedir('GET', '/api/acceso/sessio', undefined, { cabeceras: { 'X-Version': 'qualsevol' } })).estado).toBe(200);
  });
});
