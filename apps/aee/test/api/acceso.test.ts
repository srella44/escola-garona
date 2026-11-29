import { ERROR_ACCESO, ERROR_ACTIVACION, MENSAJE_BLOQUEO, MENSAJE_PAUSA } from '@garona/reglas-aee';
import { describe, expect, it } from 'vitest';
import { CODIGO_DEMO, cookieDe, montar, PIN_DEMO, sumarMin } from './ayuda';

const entrarCon = (t: Awaited<ReturnType<typeof montar>>, usuari: string, pin: string, ip?: string) => t.pedir('POST', '/api/acceso/entrar', { usuari, pin }, { ip });

describe('entrar', () => {
  it('PIN correcto: cookie __Host-aee HttpOnly, Secure, SameSite=Lax; en D1 solo el SHA-256 del token', async () => {
    const t = await montar();
    const r = await entrarCon(t, ' Aina.Portet ', PIN_DEMO);
    expect(r.estado).toBe(200);
    expect(r.datos.usuari).toMatchObject({ id: 'm-aina', admin: false, imparte: true });
    const c = r.cabeceras.get('Set-Cookie')!;
    expect(c).toMatch(/^__Host-aee=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=\d+$/);
    const token = cookieDe(r);
    const filas = t.sql(`SELECT token_hash FROM sessions_auth WHERE monitor_id = 'm-aina'`);
    expect(filas).toHaveLength(1);
    expect(filas[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(filas[0].token_hash).not.toContain(token);
    const jo = await t.pedir('GET', '/api/acceso/jo', undefined, { cookie: token });
    expect(jo.datos.usuari.usuario).toBe('aina.portet');
    expect(t.sql(`SELECT accio FROM registre WHERE actor_id = 'm-aina'`).map(x => x.accio)).toContain('Accès');
  });

  it('mismo error y estado para usuario inexistente, cuenta sin activar y PIN erróneo', async () => {
    const t = await montar();
    for (const [u, p] of [['nadie.demo', PIN_DEMO], ['quim.rius', PIN_DEMO], ['aina.portet', '1357']]) {
      const r = await entrarCon(t, u, p, `198.51.100.${u.length}`);
      expect(r.estado).toBe(401);
      expect(r.datos).toEqual({ error: 'acces', missatge: ERROR_ACCESO });
    }
  });

  it('pausa de 1 minuto cada 3 fallos: ni el PIN correcto entra durante la pausa', async () => {
    const t = await montar();
    for (let i = 0; i < 3; i++) expect((await entrarCon(t, 'jep.calvet', '1357')).estado).toBe(401);
    const r = await entrarCon(t, 'jep.calvet', PIN_DEMO);
    expect(r.estado).toBe(429);
    expect(r.datos.missatge).toBe(MENSAJE_PAUSA);
    t.reloj.instante = sumarMin(t.reloj.instante, 1.1);
    expect((await entrarCon(t, 'jep.calvet', PIN_DEMO)).estado).toBe(200);
    expect(t.sql(`SELECT intents, bloquejada FROM credencials WHERE monitor_id = 'm-jep'`)[0]).toEqual({ intents: 0, bloquejada: 0 });
  });

  it('bloqueo al 10.º fallo hasta que la administración genera un código nuevo; el código desbloquea', async () => {
    const t = await montar();
    for (let i = 1; i <= 10; i++) {
      expect((await entrarCon(t, 'marta.sola', '1357', `192.0.2.${i}`)).estado).toBe(401);
      t.reloj.instante = sumarMin(t.reloj.instante, 1.1);
    }
    expect(t.sql(`SELECT intents, bloquejada FROM credencials WHERE monitor_id = 'm-marta'`)[0]).toEqual({ intents: 10, bloquejada: 1 });
    t.reloj.instante = sumarMin(t.reloj.instante, 600);
    const r = await entrarCon(t, 'marta.sola', PIN_DEMO);
    expect(r.estado).toBe(429);
    expect(r.datos.missatge).toBe(MENSAJE_BLOQUEO);
    expect(t.sql(`SELECT accio FROM registre WHERE entitat_id = 'm-marta'`).map(x => x.accio)).toContain('Compde blocat');

    const admin = await t.entrar('admin.demo');
    const cod = await t.pedir('POST', '/api/admin/monitors/m-marta/codi', {}, { cookie: admin });
    expect(cod.estado).toBe(200);
    expect(cod.datos.codi).toMatch(/^\d{6}$/);
    const cred = t.sql(`SELECT * FROM credencials WHERE monitor_id = 'm-marta'`)[0];
    expect(cred).toMatchObject({ pin_hash: null, bloquejada: 0, intents: 0 });
    expect(String(cred.codi_activacio_hash)).not.toContain(cod.datos.codi);
    // El PIN anterior ya no vale; el código sí.
    expect((await entrarCon(t, 'marta.sola', PIN_DEMO)).estado).toBe(401);
    const act = await t.pedir('POST', '/api/acceso/activar', { usuari: 'marta.sola', codi: cod.datos.codi, pin: '8642', pin2: '8642' });
    expect(act.estado).toBe(200);
    expect((await entrarCon(t, 'marta.sola', '8642')).estado).toBe(200);
  });

  it('generar un código revoca las sesiones abiertas del monitor', async () => {
    const t = await montar();
    const ck = await t.entrar('nuri.bonet');
    expect((await t.pedir('GET', '/api/acceso/jo', undefined, { cookie: ck })).estado).toBe(200);
    const admin = await t.entrar('admin.demo');
    await t.pedir('POST', '/api/admin/monitors/m-nuri/codi', {}, { cookie: admin });
    expect((await t.pedir('GET', '/api/acceso/jo', undefined, { cookie: ck })).estado).toBe(401);
  });

  it('límite por IP: 20 fallos en 15 minutos → rechazo sin mirar el PIN; otra IP sigue entrando', async () => {
    const t = await montar();
    const ip = '203.0.113.99';
    const usuarios = ['nadie.a', 'nadie.b', 'aina.portet', 'jep.calvet', 'nuri.bonet'];
    for (let i = 0; i < 20; i++) await entrarCon(t, usuarios[i % usuarios.length], '1357', ip);
    t.reloj.instante = sumarMin(t.reloj.instante, 2);
    const r = await entrarCon(t, 'pau.arjo', PIN_DEMO, ip);
    expect(r.estado).toBe(429);
    expect(t.sql(`SELECT ip FROM intents_ip LIMIT 1`)[0].ip).toMatch(/^[0-9a-f]{64}$/);
    expect((await entrarCon(t, 'pau.arjo', PIN_DEMO, '203.0.113.100')).estado).toBe(200);
    t.reloj.instante = sumarMin(t.reloj.instante, 16);
    expect((await entrarCon(t, 'pau.arjo', PIN_DEMO, ip)).estado).toBe(200);
  });
});

describe('activar (primer acceso)', () => {
  it('código de un solo uso + PIN dos veces; PIN trivial rechazado sin gastar el código', async () => {
    const t = await montar();
    const debil = await t.pedir('POST', '/api/acceso/activar', { usuari: 'quim.rius', codi: CODIGO_DEMO, pin: '1234', pin2: '1234' });
    expect(debil.estado).toBe(422);
    const distintos = await t.pedir('POST', '/api/acceso/activar', { usuari: 'quim.rius', codi: CODIGO_DEMO, pin: '2468', pin2: '2486' });
    expect(distintos.estado).toBe(422);
    const ok = await t.pedir('POST', '/api/acceso/activar', { usuari: 'quim.rius', codi: CODIGO_DEMO, pin: '2468', pin2: '2468' });
    expect(ok.estado).toBe(200);
    expect(ok.cabeceras.get('Set-Cookie')).toMatch(/__Host-aee=/);
    const otra = await t.pedir('POST', '/api/acceso/activar', { usuari: 'quim.rius', codi: CODIGO_DEMO, pin: '3579', pin2: '3579' });
    expect(otra.estado).toBe(401);
    expect(otra.datos.missatge).toBe(ERROR_ACTIVACION);
    expect((await entrarCon(t, 'quim.rius', '2468')).estado).toBe(200);
    expect(t.sql(`SELECT accio FROM registre WHERE actor_id = 'm-quim'`).map(x => x.accio)).toContain('Prumèr accès');
  });

  it('los códigos erróneos cuentan para la pausa y el bloqueo del usuario', async () => {
    const t = await montar();
    for (let i = 0; i < 3; i++) {
      expect((await t.pedir('POST', '/api/acceso/activar', { usuari: 'quim.rius', codi: '000000', pin: '2468', pin2: '2468' })).estado).toBe(401);
    }
    expect(t.sql(`SELECT intents FROM credencials WHERE monitor_id = 'm-quim'`)[0].intents).toBe(3);
    const r = await t.pedir('POST', '/api/acceso/activar', { usuari: 'quim.rius', codi: CODIGO_DEMO, pin: '2468', pin2: '2468' });
    expect(r.estado).toBe(429);
  });

  it('código caducado (72 h) no sirve', async () => {
    const t = await montar();
    t.reloj.instante = sumarMin(t.reloj.instante, 72 * 60 + 1);
    expect((await t.pedir('POST', '/api/acceso/activar', { usuari: 'quim.rius', codi: CODIGO_DEMO, pin: '2468', pin2: '2468' })).estado).toBe(401);
  });
});

describe('sesión', () => {
  it('sortir revoca la sesión y borra la cookie', async () => {
    const t = await montar();
    const ck = await t.entrar('aina.portet');
    const r = await t.pedir('POST', '/api/acceso/sortir', {}, { cookie: ck });
    expect(r.cabeceras.get('Set-Cookie')).toMatch(/Max-Age=0/);
    expect((await t.pedir('GET', '/api/monitor/ara', undefined, { cookie: ck })).estado).toBe(401);
    expect(t.sql(`SELECT revocada FROM sessions_auth`)[0].revocada).toBe(1);
  });
  it('caduca: administración a las 12 h', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    t.reloj.instante = sumarMin(t.reloj.instante, 11 * 60);
    expect((await t.pedir('GET', '/api/acceso/jo', undefined, { cookie: ck })).estado).toBe(200);
    t.reloj.instante = sumarMin(t.reloj.instante, 61);
    expect((await t.pedir('GET', '/api/acceso/jo', undefined, { cookie: ck })).estado).toBe(401);
  });
  it('un monitor desactivado pierde la sesión', async () => {
    const t = await montar();
    const ck = await t.entrar('nuri.bonet');
    const admin = await t.entrar('admin.demo');
    const r = await t.pedir('POST', '/api/admin/monitors', { id: 'm-nuri', nom: 'Nuri Bonet', usuari: 'nuri.bonet', rol: 'Monitor', actiu: false, tarifaHora: 1500 }, { cookie: admin });
    expect(r.estado).toBe(200);
    expect((await t.pedir('GET', '/api/acceso/jo', undefined, { cookie: ck })).estado).toBe(401);
    expect(t.sql(`SELECT revocada FROM sessions_auth WHERE monitor_id = 'm-nuri'`)[0].revocada).toBe(1);
  });
  it('token falso o sin cookie → 401 con {error, missatge}', async () => {
    const t = await montar();
    expect(await t.pedir('GET', '/api/monitor/ara')).toMatchObject({ estado: 401, datos: { error: 'no_autenticat' } });
    expect((await t.pedir('GET', '/api/monitor/ara', undefined, { cookie: 'x'.repeat(43) })).estado).toBe(401);
  });
});

describe('CSRF', () => {
  it('las peticiones que cambian datos exigen X-AEE, JSON y Origin propio', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    const cuerpo = { ids: ['x'], motiu: 'proves' };
    const ruta = '/api/admin/cobraments/anullar';
    expect((await t.pedir('POST', ruta, cuerpo, { cookie: ck, csrf: false, cabeceras: { 'Content-Type': 'application/json' } })).datos.error).toBe('csrf');
    expect((await t.pedir('POST', ruta, cuerpo, { cookie: ck, csrf: false, cabeceras: { 'X-AEE': '1', 'Content-Type': 'text/plain' } })).datos.error).toBe('csrf');
    expect((await t.pedir('POST', ruta, cuerpo, { cookie: ck, origen: 'https://dolent.exemple' })).estado).toBe(403);
    expect((await t.pedir('POST', ruta, cuerpo, { cookie: ck, origen: null })).estado).toBe(403);
    // También el propio acceso (login CSRF).
    expect((await t.pedir('POST', '/api/acceso/entrar', { usuari: 'aina.portet', pin: PIN_DEMO }, { origen: 'https://dolent.exemple' })).estado).toBe(403);
    // Con todo en regla, llega al manejador (pago inexistente → 404).
    expect((await t.pedir('POST', ruta, cuerpo, { cookie: ck })).estado).toBe(404);
  });
  it('ruta desconocida 404 y método equivocado 405', async () => {
    const t = await montar();
    expect((await t.pedir('GET', '/api/no-existis')).estado).toBe(404);
    expect((await t.pedir('GET', '/api/acceso/entrar')).estado).toBe(405);
  });
});
