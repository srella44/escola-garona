import { describe, expect, it } from 'vitest';
import { montar } from './ayuda';

/* «Data d'inici d'usatge dera app» (parámetro `aee.generar_des_de`): el generador no crea sesiones antes. */

/** Borra todas las sesiones (como tras quitar las de prueba migradas): en la prueba se quita la guarda de mes cerrado. */
function borrarSesiones(t: Awaited<ReturnType<typeof montar>>) {
  t.db.db.exec(`DROP TRIGGER sessions_mes_barrat_del; DELETE FROM assistencia; DELETE FROM proves; DELETE FROM sessions;`);
}
async function leerPantallas(t: Awaited<ReturnType<typeof montar>>) {
  const adm = await t.entrar('admin.demo');
  const mon = await t.entrar('aina.portet');
  for (const [ck, ruta] of [[mon, '/api/monitor/ara'], [mon, '/api/monitor/mes?mes=2026-11'], [mon, '/api/monitor/mes?mes=2026-10'],
    [adm, '/api/admin/inici'], [adm, '/api/admin/sessions?desde=2026-10-01&fins=2026-11-30']] as const) {
    expect((await t.pedir('GET', ruta, undefined, { cookie: ck })).estado).toBe(200);
  }
  return adm;
}
const minimo = (t: Awaited<ReturnType<typeof montar>>) => t.sql(`SELECT min(data) AS d, count(*) AS n FROM sessions`)[0] as { d: string | null; n: number };

describe('data d’inici d’usatge', () => {
  it('con la fecha puesta, tras borrar las sesiones ninguna lectura crea sesiones antes de ella', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const r = await t.pedir('POST', '/api/admin/parametres/inici-usatge', { data: '2026-11-16' }, { cookie: adm });
    expect(r.estado).toBe(200);
    expect(t.sql(`SELECT accio, detall FROM registre WHERE accio = 'Data d’inici d’usatge'`)).toEqual([{ accio: 'Data d’inici d’usatge', detall: '— → 2026-11-16' }]);
    expect((await t.pedir('GET', '/api/admin/calendari', undefined, { cookie: adm })).datos.inicioUso).toBe('2026-11-16');
    borrarSesiones(t);
    await leerPantallas(t);
    // Forzar la generación (un cambio de horario) tampoco crea nada antes.
    await t.pedir('POST', '/api/admin/activitats/a-escacs/horari', { desde: '2026-10-01', dies: [2, 4], inici: '17:00', fi: '18:00' }, { cookie: adm });
    const m = minimo(t);
    expect(m.n).toBeGreaterThan(0);
    expect(m.d! >= '2026-11-16').toBe(true);
  });

  it('sin la fecha, el comportamiento no cambia: se regeneran desde el mes anterior', async () => {
    const t = await montar();
    borrarSesiones(t);
    await leerPantallas(t);
    expect(minimo(t).d! < '2026-11-16').toBe(true);
  });

  it('se puede quitar; valida la fecha y solo la administración', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    await t.pedir('POST', '/api/admin/parametres/inici-usatge', { data: '2026-12-01' }, { cookie: adm });
    expect((await t.pedir('POST', '/api/admin/parametres/inici-usatge', { data: null }, { cookie: adm })).estado).toBe(200);
    expect(t.sql(`SELECT count(*) AS n FROM parametres WHERE clau = 'aee.generar_des_de'`)[0].n).toBe(0);
    expect((await t.pedir('POST', '/api/admin/parametres/inici-usatge', { data: 'deman' }, { cookie: adm })).estado).toBe(400);
    const mon = await t.entrar('aina.portet');
    expect((await t.pedir('POST', '/api/admin/parametres/inici-usatge', { data: '2026-12-01' }, { cookie: mon })).estado).toBe(403);
  });
});
