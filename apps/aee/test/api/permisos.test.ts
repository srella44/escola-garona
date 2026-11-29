import { describe, expect, it } from 'vitest';
import { montar } from './ayuda';

const lista = (id: string) => `/api/lista/${encodeURIComponent(id)}`;

describe('autorización en el servidor', () => {
  it('un monitor no entra en ningún endpoint de administración', async () => {
    const t = await montar();
    const ck = await t.entrar('aina.portet');
    for (const r of ['/api/admin/inici', '/api/admin/familhes', '/api/admin/monitors', '/api/admin/liquidacions?mes=2026-11', '/api/admin/registre', '/api/admin/exportar/crubaments.csv']) {
      const res = await t.pedir('GET', r, undefined, { cookie: ck });
      expect(res.estado, r).toBe(403);
      expect(res.datos.error).toBe('prohibit');
    }
    for (const r of ['/api/admin/monitors/m-jep/iban', '/api/admin/monitors/m-jep/codi', '/api/admin/crubar', '/api/admin/liquidacions/avancar']) {
      expect((await t.pedir('POST', r, {}, { cookie: ck })).estado, r).toBe(403);
    }
  });

  it('la administración sin clases no usa las pantallas de monitor; administración + monitor usa las dos', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    expect((await t.pedir('GET', '/api/monitor/ara', undefined, { cookie: adm })).estado).toBe(403);
    const pau = await t.entrar('pau.arjo');
    expect((await t.pedir('GET', '/api/monitor/ara', undefined, { cookie: pau })).estado).toBe(200);
    expect((await t.pedir('GET', '/api/admin/inici', undefined, { cookie: pau })).estado).toBe(200);
  });

  it('un monitor solo ve sus sesiones; el sustituto temporal ve las de sus fechas y el titular no', async () => {
    const t = await montar();
    const aina = await t.entrar('aina.portet');
    expect((await t.pedir('GET', lista('a-psico-dj|2026-11-26|p1'), undefined, { cookie: aina })).estado).toBe(200);
    expect((await t.pedir('GET', lista('a-robotica|2026-11-26|p1'), undefined, { cookie: aina })).estado).toBe(403);
    expect((await t.pedir('POST', `/api/monitor/sessions/${encodeURIComponent('a-robotica|2026-11-26|p1')}/marcar`, { accio: 'anullada' }, { cookie: aina })).estado).toBe(403);
    // Escacs: titular Jèp, sustitución temporal de Pau del 16/11 al 4/12.
    const pau = await t.entrar('pau.arjo');
    const jep = await t.entrar('jep.calvet');
    const ses = 'a-escacs|2026-11-26|p1';
    const r = await t.pedir('GET', lista(ses), undefined, { cookie: jep });
    expect(r.estado).toBe(403);
    const aPau = await t.pedir('GET', '/api/monitor/ara', undefined, { cookie: await t.entrar('marta.sola') });
    expect(aPau.datos.hoy.every((x: { ses: { monitorId: string } }) => x.ses.monitorId === 'm-marta')).toBe(true);
    expect((await t.pedir('GET', lista(ses), undefined, { cookie: pau })).estado).toBe(200);
    // Pau es administrador + monitor: como monitor, su «Ara» incluye la clase que cubre.
    const ara = await t.pedir('GET', '/api/monitor/ara', undefined, { cookie: pau });
    expect(ara.datos.hoy.map((x: { ses: { id: string } }) => x.ses.id)).toContain(ses);
  });

  it('la ficha de una sesión inexistente es 404', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    expect((await t.pedir('GET', lista('no-existis'), undefined, { cookie: adm })).estado).toBe(404);
  });
});
