import { describe, expect, it } from 'vitest';
import { montar } from './ayuda';

/*
 * «Aplicar eth prètz nau as inscripcions existentes»: previsión y aplicación en un solo lote, con
 * guardas contra carreras, registro, idempotencia y permisos.
 */
type T = Awaited<ReturnType<typeof montar>>;
const uno = <R = Record<string, unknown>>(t: T, q: string, ...p: unknown[]) => t.sql(q, ...p)[0] as R;
const ESCACS_MES = { tipus: 'tarifa', activitatId: 'a-escacs', frequencia: 'Mensuau' };

/** Cargos de Escacs «per mes» que deben cambiar a `precio` según las reglas, calculado en SQL. */
const elegibles = (t: T, precio: number) => (t.sql(`SELECT c.id, c.import FROM conceptes c JOIN inscripcions i ON i.id = c.inscripcio_id
  WHERE i.activitat_id = 'a-escacs' AND i.frequencia = 'Mensuau' AND i.estat = 'Actiu' AND c.anullat = 0 AND c.exempt = 0 AND c.saldat = 0
    AND c.import = c.original AND c.import <> ? AND NOT EXISTS (SELECT 1 FROM cobraments k WHERE k.concepte_id = c.id AND k.anullat = 0)
  ORDER BY c.id`, precio) as { id: string; import: number }[]);

async function conTarifa(t: T, adm: string, importe: number) {
  const cfg = JSON.parse(String(uno<{ config: string }>(t, `SELECT config FROM temporades WHERE estat = 'Activa'`).config));
  const r = await t.pedir('POST', '/api/admin/temporada/tarifes', { config: cfg, tarifes: [{ activitatId: 'a-escacs', frequencia: 'Mensuau', import: importe }] }, { cookie: adm });
  expect(r.estado).toBe(200);
  return cfg;
}

describe('aplicar el precio nuevo a las inscripciones existentes', () => {
  it('previsión = lo que se aplica; un solo lote con registro; los excluidos no cambian; idempotente', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    await conTarifa(t, adm, 1400);
    const esperado = elegibles(t, 1400);
    expect(esperado.length).toBeGreaterThan(0);
    const antes = t.sql(`SELECT id, original, import, exempt, saldat FROM conceptes ORDER BY id`);

    const p = await t.pedir('POST', '/api/admin/temporada/pretz-nau/previsualitzar', { objectius: [ESCACS_MES] }, { cookie: adm });
    expect(p.estado).toBe(200);
    const [plan] = p.datos.plans;
    expect(plan).toMatchObject({ nombre: 'Escacs · per mes', precio: 1400 });
    expect(plan.cargos.map((c: { conceptoId: string }) => c.conceptoId).sort()).toEqual(esperado.map(c => c.id));
    expect(plan.diferencia).toBe(esperado.reduce((x, c) => x + 1400 - c.import, 0));
    // Los cargos de Escacs con pagos salen como excluidos (el seed tiene pagos de octubre y noviembre).
    expect(plan.excluidos.some((x: { motivo: string }) => x.motivo === 'pagat' || x.motivo === 'parciau')).toBe(true);
    // La previsión no escribe nada.
    expect(t.sql(`SELECT id, original, import, exempt, saldat FROM conceptes ORDER BY id`)).toEqual(antes);

    const r = await t.pedir('POST', '/api/admin/temporada/pretz-nau', { objectius: [ESCACS_MES] }, { cookie: adm });
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ ok: true, crubaments: esperado.length });
    expect(r.datos.aviso).toMatch(/^Prètz nau aplicat a \d+ crubament/);
    const ids = new Set(esperado.map(c => c.id));
    for (const c of t.sql(`SELECT id, original, import, exempt, saldat FROM conceptes ORDER BY id`) as { id: string; original: number; import: number }[]) {
      const a = (antes as typeof c[]).find(x => x.id === c.id)!;
      if (ids.has(c.id)) expect(c).toMatchObject({ original: 1400, import: 1400 });
      else expect(c).toEqual(a);
    }
    // Inscripciones con algún cargo actualizado: importe nuevo.
    const ins = t.sql(`SELECT DISTINCT i.import FROM inscripcions i JOIN conceptes c ON c.inscripcio_id = i.id WHERE c.id IN (${[...ids].map(() => '?').join(',')})`, ...ids);
    expect(ins).toEqual([{ import: 1400 }]);
    const reg = t.sql(`SELECT actor_nom, entitat, detall FROM registre WHERE accio = 'Prètz nau aplicat'`) as { detall: string; entitat: string }[];
    expect(reg).toHaveLength(1);
    expect(reg[0]).toMatchObject({ entitat: 'temporada' });
    expect(reg[0].detall).toMatch(/^Escacs · per mes · 14,00 € · \d+ inscripcion\(s\), \d+ crubament\(s\) · diferéncia \+/);

    // Otra vez: nada cambia, nada nuevo en el registro.
    const n = t.sql(`SELECT count(*) AS n FROM registre`);
    const r2 = await t.pedir('POST', '/api/admin/temporada/pretz-nau', { objectius: [ESCACS_MES] }, { cookie: adm });
    expect(r2.datos).toMatchObject({ ok: true, crubaments: 0 });
    expect(t.sql(`SELECT count(*) AS n FROM registre`)).toEqual(n);
  });

  it('carrera: si un cargo recibe un pago entre la lectura y el lote, no cambia nada (409)', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    await conTarifa(t, adm, 1400);
    const [c] = elegibles(t, 1400);
    const alumne = uno<{ alumne_id: string }>(t, `SELECT alumne_id FROM conceptes WHERE id = ?`, c.id).alumne_id;
    t.db.antesDeLote = async () => {
      t.db.antesDeLote = null;
      t.sql(`INSERT INTO cobraments (id, clau, concepte_id, alumne_id, data, metode, import) VALUES ('cb-carrera', 'carrera', ?, ?, '2026-11-26', 'Efectiu', 500)`, c.id, alumne);
    };
    const antes = t.sql(`SELECT id, import FROM conceptes WHERE import = 1400`);
    const r = await t.pedir('POST', '/api/admin/temporada/pretz-nau', { objectius: [ESCACS_MES] }, { cookie: adm });
    expect(r.estado).toBe(409);
    expect(t.sql(`SELECT id, import FROM conceptes WHERE import = 1400`)).toEqual(antes);
    expect(t.sql(`SELECT 1 FROM registre WHERE accio = 'Prètz nau aplicat'`)).toHaveLength(0);
  });

  it('cuota de socio y pack; validación y permisos', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const cfg = JSON.parse(String(uno<{ config: string }>(t, `SELECT config FROM temporades WHERE estat = 'Activa'`).config));
    expect((await t.pedir('POST', '/api/admin/temporada/tarifes', { config: { ...cfg, cuotaSocio: cfg.cuotaSocio + 500, precioPack: cfg.precioPack + 1000 }, tarifes: [] }, { cookie: adm })).estado).toBe(200);
    const p = await t.pedir('POST', '/api/admin/temporada/pretz-nau/previsualitzar', { objectius: [{ tipus: 'quota' }, { tipus: 'pack' }] }, { cookie: adm });
    expect(p.estado).toBe(200);
    const [quota, pack] = p.datos.plans;
    const socisElegibles = t.sql(`SELECT c.id FROM conceptes c JOIN socis s ON s.temporada_id = c.temporada_id AND s.alumne_id = c.alumne_id AND s.soci = 1
      WHERE c.tipus = 'quota' AND c.anullat = 0 AND c.exempt = 0 AND c.saldat = 0 AND c.import = c.original
        AND NOT EXISTS (SELECT 1 FROM cobraments k WHERE k.concepte_id = c.id AND k.anullat = 0)`);
    expect(quota.cargos).toHaveLength(socisElegibles.length);
    expect(quota.precio).toBe(cfg.cuotaSocio + 500);
    expect(pack.precio).toBe(cfg.precioPack + 1000);
    const r = await t.pedir('POST', '/api/admin/temporada/pretz-nau', { objectius: [{ tipus: 'quota' }, { tipus: 'pack' }] }, { cookie: adm });
    expect(r.estado).toBe(200);
    if (quota.cargos.length) {
      const al = quota.cargos[0].alumnoId as string;
      expect(uno(t, `SELECT import FROM socis WHERE alumne_id = ?`, al)).toEqual({ import: cfg.cuotaSocio + 500 });
      expect(uno(t, `SELECT original, import FROM conceptes WHERE tipus = 'quota' AND alumne_id = ?`, al)).toEqual({ original: cfg.cuotaSocio + 500, import: cfg.cuotaSocio + 500 });
    }

    expect((await t.pedir('POST', '/api/admin/temporada/pretz-nau', { objectius: [] }, { cookie: adm })).estado).toBe(400);
    expect((await t.pedir('POST', '/api/admin/temporada/pretz-nau', { objectius: [{ tipus: 'res' }] }, { cookie: adm })).estado).toBe(400);
    expect((await t.pedir('POST', '/api/admin/temporada/pretz-nau', { objectius: [{ tipus: 'tarifa', activitatId: 'a-robotica', frequencia: 'Annau' }] }, { cookie: adm })).estado).toBe(422);
    expect((await t.pedir('POST', '/api/admin/temporada/pretz-nau', { objectius: [ESCACS_MES, ESCACS_MES] }, { cookie: adm })).estado).toBe(422);
    const mon = await t.entrar('aina.portet');
    expect((await t.pedir('POST', '/api/admin/temporada/pretz-nau', { objectius: [ESCACS_MES] }, { cookie: mon })).estado).toBe(403);
    expect((await t.pedir('POST', '/api/admin/temporada/pretz-nau/previsualitzar', { objectius: [ESCACS_MES] }, { cookie: mon })).estado).toBe(403);
  });
});
