import { describe, expect, it } from 'vitest';
import { montar } from './ayuda';

const contar = (t: Awaited<ReturnType<typeof montar>>, w = '1 = 1') => Number(t.sql(`SELECT count(*) AS n FROM sessions WHERE ${w}`)[0].n);

describe('generación perezosa de sesiones', () => {
  it('idempotente: leer dos veces no duplica (la semilla ya está al día)', async () => {
    const t = await montar();
    const antes = contar(t);
    const ck = await t.entrar('admin.demo');
    expect((await t.pedir('GET', '/api/admin/inici', undefined, { cookie: ck })).estado).toBe(200);
    expect(contar(t)).toBe(antes);
    expect(t.sql(`SELECT valor FROM parametres WHERE clau = 'sessions:generades_fins'`)[0].valor).toBe('2026-11-26');
    expect((await t.pedir('GET', '/api/admin/sessions', undefined, { cookie: ck })).estado).toBe(200);
    expect(contar(t)).toBe(antes);
  });

  it('al día siguiente crea las de ese día una sola vez, con uuid y clave estable', async () => {
    const t = await montar();
    const ck = await t.entrar('marta.sola');
    await t.pedir('GET', '/api/monitor/ara', undefined, { cookie: ck });
    const antes = contar(t);
    t.reloj.instante = '2026-11-27T15:40:00.000Z'; // divendres 16:40
    const [r1, r2] = await Promise.all([
      t.pedir('GET', '/api/monitor/ara', undefined, { cookie: ck }),
      t.pedir('GET', '/api/monitor/ara', undefined, { cookie: ck }),
    ]);
    expect([r1.estado, r2.estado]).toEqual([200, 200]);
    expect(contar(t)).toBe(antes + 1);
    const nueva = t.sql(`SELECT * FROM sessions WHERE data = '2026-11-27'`)[0];
    expect(nueva).toMatchObject({ clau: 'a-multiesport|2026-11-27|p1', monitor_id: 'm-marta' });
    expect(String(nueva.id)).toMatch(/^[0-9a-f-]{36}$/);
    expect(r1.datos.hoy.map((x: { ses: { clave: string } }) => x.ses.clave)).toContain('a-multiesport|2026-11-27|p1');
    await t.pedir('GET', '/api/monitor/ara', undefined, { cookie: ck });
    expect(contar(t)).toBe(antes + 1);
    expect(t.sql(`SELECT accio FROM registre WHERE accio = 'Sessions generades'`).length).toBeGreaterThan(0);
  });

  it('cambiar el horario actualiza las sesiones intactas (misma sesión), no las tocadas a mano ni las de meses cerrados', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    const antes = contar(t);
    const id = 'a-escacs|2026-11-24|p1';
    const r = await t.pedir('POST', '/api/admin/activitats/a-escacs/horari', { desde: '2026-10-01', dies: [2, 4], inici: '17:00', fi: '18:00' }, { cookie: ck });
    expect(r.estado).toBe(200);
    expect(contar(t)).toBe(antes);
    expect(t.sql(`SELECT inici, fi, minuts, versio FROM sessions WHERE id = ?`, id)[0]).toEqual({ inici: '17:00', fi: '18:00', minuts: 60, versio: 2 });
    expect(t.sql(`SELECT inici FROM sessions WHERE id = 'a-escacs|2026-11-05|p1'`)[0].inici).toBe('16:45'); // corregida a mano
    expect(t.sql(`SELECT inici FROM sessions WHERE id = 'a-escacs|2026-10-06|p1'`)[0].inici).toBe('16:30'); // octubre cerrado
  });

  it('un día no lectivo anula las sesiones automáticas de ese día', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    const r = await t.pedir('POST', '/api/admin/non-lectius', { data: '2026-11-24', motiu: 'Hèsta (proves)' }, { cookie: ck });
    expect(r.estado).toBe(201);
    expect(t.sql(`SELECT DISTINCT tipus FROM sessions WHERE data = '2026-11-24' AND automatica = 1`).map(x => x.tipus)).toEqual(['Cancelada']);
    expect(t.sql(`SELECT tipus FROM sessions WHERE data = '2026-11-24' AND automatica = 0`).map(x => x.tipus)).toEqual(['Recuperacion']);
  });

  it('una sustitución temporal nueva reasigna las sesiones intactas; al eliminarla vuelven al titular', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    const r = await t.pedir('POST', '/api/admin/substitucions', { activitatId: 'a-robotica', placa: 1, substitutId: 'm-nuri', desde: '2026-11-23', fins: '2026-11-30', dies: [], tarifaHora: 1800 }, { cookie: ck });
    expect(r.estado).toBe(201);
    expect(t.sql(`SELECT monitor_id, substitucio, validacio FROM sessions WHERE id = 'a-robotica|2026-11-26|p1'`)[0]).toEqual({ monitor_id: 'm-nuri', substitucio: 1, validacio: 'Validada' });
    const e = await t.pedir('POST', `/api/admin/substitucions/${r.datos.substitucion.id}/eliminar`, {}, { cookie: ck });
    expect(e.estado).toBe(200);
    expect(t.sql(`SELECT monitor_id, substitucio, substitucio_temporal_id FROM sessions WHERE id = 'a-robotica|2026-11-26|p1'`)[0]).toEqual({ monitor_id: 'm-marta', substitucio: 0, substitucio_temporal_id: null });
  });
});
