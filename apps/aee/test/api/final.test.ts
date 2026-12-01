import { describe, expect, it } from 'vitest';
import { documentoAnualGeneral, documentoAnualMonitor, ENTIDAD_AEE_DEFECTO, type EstadoAee } from '@garona/reglas-aee';
import { montar } from './ayuda';

/*
 * Lo que faltaba respecto a Zite (2026-11-30), por la API: «Deishar saldat», «Revisat» en pruebas,
 * tarifas y pack en un solo guardado, eliminar monitores sin historia, descripción y «Duplicar»
 * actividad, «Familhes» de temporadas anteriores, descartar la temporada preparada, identidad de la
 * AEE y resúmenes anuales. Siempre: validación en el servidor, solo administración y registro.
 */
type T = Awaited<ReturnType<typeof montar>>;
const registro = (t: T, accio: string) => t.sql(`SELECT actor_nom, accio, entitat, entitat_id, detall FROM registre WHERE accio = ? ORDER BY id`, accio) as { detall: string; entitat_id: string }[];
const uno = <X = Record<string, unknown>>(t: T, q: string, ...p: unknown[]) => t.sql(q, ...p)[0] as X;

describe('«Deishar saldat»', () => {
  it('cierra lo pendiente con motivo, sin tocar los pagos; reversible; registro; solo administración', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const k = uno<{ id: string; import: number; alumne_id: string }>(t, `SELECT c.id, c.import, c.alumne_id FROM conceptes c WHERE c.anullat = 0 AND c.exempt = 0 AND c.saldat = 0 AND c.periode <= '2026-11'
      AND NOT EXISTS (SELECT 1 FROM cobraments k WHERE k.concepte_id = c.id) LIMIT 1`);
    expect((await t.pedir('POST', '/api/admin/cobraments', { concepte: k.id, import: 100, data: '2026-11-26', metode: 'Efectiu', peticio: 'saldat-api-001' }, { cookie: adm })).estado).toBe(200);
    const pagos = t.sql(`SELECT id, import, anullat FROM cobraments WHERE concepte_id = ?`, k.id);
    expect((await t.pedir('POST', `/api/admin/conceptes/${k.id}/saldar`, { saldat: true, motiu: '' }, { cookie: adm })).estado).toBe(422);
    const r = await t.pedir('POST', `/api/admin/conceptes/${k.id}/saldar`, { saldat: true, motiu: 'Acòrd damb era familha (ficticiu)' }, { cookie: adm });
    expect(r.estado).toBe(200);
    expect(r.datos.aviso).toMatch(/Es pagaments se consèrven/);
    expect(uno(t, `SELECT saldat, saldat_motiu FROM conceptes WHERE id = ?`, k.id)).toEqual({ saldat: 1, saldat_motiu: 'Acòrd damb era familha (ficticiu)' });
    expect(t.sql(`SELECT id, import, anullat FROM cobraments WHERE concepte_id = ?`, k.id)).toEqual(pagos);
    expect(registro(t, 'Crubament saldat')[0]).toMatchObject({ entitat_id: k.alumne_id });
    // La ficha lo enseña como «Saldat» y sin deuda de ese cargo.
    const f = await t.pedir('GET', `/api/admin/familhes/${k.alumne_id}`, undefined, { cookie: adm });
    expect(f.datos.conceptos.find((x: { id: string }) => x.id === k.id)).toMatchObject({ estado: 'Saldat', pendiente: 0, motivoSaldat: 'Acòrd damb era familha (ficticiu)' });
    // Ya no se puede cobrar; se reabre con motivo.
    expect((await t.pedir('POST', '/api/admin/cobraments', { concepte: k.id, import: 100, data: '2026-11-26', metode: 'Efectiu', peticio: 'saldat-api-002' }, { cookie: adm })).estado).toBe(422);
    expect((await t.pedir('POST', `/api/admin/conceptes/${k.id}/saldar`, { saldat: false, motiu: 'Era familha pagarà (ficticiu)' }, { cookie: adm })).estado).toBe(200);
    expect(uno(t, `SELECT saldat, saldat_motiu FROM conceptes WHERE id = ?`, k.id)).toEqual({ saldat: 0, saldat_motiu: '' });
    expect(registro(t, 'Crubament tornat a dubrir')).toHaveLength(1);
    const mon = await t.entrar('aina.portet');
    expect((await t.pedir('POST', `/api/admin/conceptes/${k.id}/saldar`, { saldat: true, motiu: 'X ficticiu' }, { cookie: mon })).estado).toBe(403);
    expect((await t.pedir('POST', '/api/admin/conceptes/no-hi-es/saldar', { saldat: true, motiu: 'X ficticiu' }, { cookie: adm })).estado).toBe(404);
    expect((await t.pedir('POST', `/api/admin/conceptes/${k.id}/saldar`, { saldat: 'si', motiu: 'X ficticiu' }, { cookie: adm })).estado).toBe(400);
  });
});

describe('alumnos a prueba: «Revisat» e «Inscrit» enlazado', () => {
  it('Pendent → Revisat (sigue en «Inici» como revisada) → Inscrit con la inscripción enlazada en D1', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const p = uno<{ id: string; alumne_id: string; activitat_id: string }>(t, `SELECT id, alumne_id, activitat_id FROM proves WHERE estat = 'Pendent' LIMIT 1`);
    expect((await t.pedir('POST', `/api/admin/proves/${p.id}`, { decisio: 'Revisat' }, { cookie: adm })).estado).toBe(200);
    expect(uno(t, `SELECT estat FROM proves WHERE id = ?`, p.id)).toEqual({ estat: 'Revisat' });
    expect((await t.pedir('POST', `/api/admin/proves/${p.id}`, { decisio: 'Revisat' }, { cookie: adm })).estado).toBe(422);
    const ini = await t.pedir('GET', '/api/admin/inici', undefined, { cookie: adm });
    expect(ini.datos.pruebas.some((x: { id: string }) => x.id === p.id)).toBe(false);
    expect(ini.datos.pruebasRevisadas.map((x: { id: string }) => x.id)).toContain(p.id);
    const r = await t.pedir('POST', `/api/admin/proves/${p.id}`, { decisio: 'Inscrit', inscripcio: { activitatId: p.activitat_id, frequencia: 'Mensuau', inici: '2026-12-01', exempt: false, motiu: '' } }, { cookie: adm });
    expect(r.estado).toBe(200);
    const pr = uno<{ estat: string; inscripcio_id: string }>(t, `SELECT estat, inscripcio_id FROM proves WHERE id = ?`, p.id);
    expect(pr.estat).toBe('Inscrit');
    expect(uno(t, `SELECT alumne_id, activitat_id FROM inscripcions WHERE id = ?`, pr.inscripcio_id)).toEqual({ alumne_id: p.alumne_id, activitat_id: p.activitat_id });
    expect(registro(t, 'Pròva: Revisat')).toHaveLength(1);
    const mon = await t.entrar('aina.portet');
    expect((await t.pedir('POST', `/api/admin/proves/${p.id}`, { decisio: 'Descartat' }, { cookie: mon })).estado).toBe(403);
  });
});

describe('tarifas de la temporada (un solo guardado) y pack', () => {
  it('guarda configuración, pack y tarifas en un lote; rechaza añadir al pack una actividad con inscripciones aparte de quien tiene el pack', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const cfg = JSON.parse(String(uno<{ config: string }>(t, `SELECT config FROM temporades WHERE estat = 'Activa'`).config));
    const r = await t.pedir('POST', '/api/admin/temporada/tarifes', {
      config: { ...cfg, precioPack: 19500, etiquetaPack: 'Pack ficticiu', packIncluye: ['a-psico-dl'] },
      tarifes: [{ activitatId: 'a-escacs', frequencia: 'Mensuau', import: 2300 }, { activitatId: 'a-teatre', frequencia: 'Annau', import: null }],
    }, { cookie: adm });
    expect(r.estado).toBe(200);
    expect(JSON.parse(String(uno<{ config: string }>(t, `SELECT config FROM temporades WHERE estat = 'Activa'`).config))).toMatchObject({ precioPack: 19500, etiquetaPack: 'Pack ficticiu', packIncluye: ['a-psico-dl'] });
    expect(uno(t, `SELECT import FROM tarifes WHERE activitat_id = 'a-escacs' AND frequencia = 'Mensuau'`)).toEqual({ import: 2300 });
    expect(t.sql(`SELECT 1 FROM tarifes WHERE activitat_id = 'a-teatre' AND frequencia = 'Annau'`)).toHaveLength(0);
    // Alguien con pack inscrito aparte en Escacs: no se puede añadir Escacs al pack (y no cambia nada: todo o nada).
    const pack = uno<{ alumne_id: string }>(t, `SELECT alumne_id FROM inscripcions WHERE pack = 1 AND estat = 'Actiu' LIMIT 1`);
    expect((await t.pedir('POST', '/api/admin/inscripcions', { alumneId: pack.alumne_id, activitatId: 'a-escacs', frequencia: 'Mensuau', inici: '2026-12-01', exempt: false, motiu: '' }, { cookie: adm })).estado).toBe(201);
    const mal = await t.pedir('POST', '/api/admin/temporada/tarifes', {
      config: { ...cfg, packIncluye: ['a-psico-dl', 'a-escacs'] }, tarifes: [{ activitatId: 'a-escacs', frequencia: 'Mensuau', import: 2400 }],
    }, { cookie: adm });
    expect(mal.estado).toBe(422);
    expect(mal.datos.missatge).toMatch(/Da de baisha/);
    expect(uno(t, `SELECT import FROM tarifes WHERE activitat_id = 'a-escacs' AND frequencia = 'Mensuau'`)).toEqual({ import: 2300 });
    expect((await t.pedir('POST', '/api/admin/temporada/tarifes', { config: { ...cfg, packIncluye: [] }, tarifes: [] }, { cookie: adm })).estado).toBe(422);
    expect((await t.pedir('POST', '/api/admin/temporada/tarifes', { config: cfg, tarifes: [{ activitatId: 'a-escacs', frequencia: 'Pack', import: 1 }] }, { cookie: adm })).estado).toBe(400);
    const mon = await t.entrar('aina.portet');
    expect((await t.pedir('POST', '/api/admin/temporada/tarifes', { config: cfg, tarifes: [] }, { cookie: mon })).estado).toBe(403);
  });
});

describe('eliminar un monitor', () => {
  it('sin ninguna historia se elimina (con su acceso); con historia 422 con la explicación; nunca a uno mismo', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const c = await t.pedir('POST', '/api/admin/monitors', { nom: 'Monitor Provisional (ficticiu)', usuari: 'provisional.demo', rol: 'Monitor', actiu: true, tarifaHora: null }, { cookie: adm });
    expect(c.estado).toBe(201);
    const id = c.datos.monitor.id as string;
    expect((await t.pedir('POST', `/api/admin/monitors/${id}/codi`, {}, { cookie: adm })).estado).toBe(200);
    const l = await t.pedir('GET', '/api/admin/monitors', undefined, { cookie: adm });
    expect(l.datos.historia[id]).toMatchObject({ sesiones: 0, asignaciones: 0, otros: 0 });
    expect(l.datos.historia['m-aina'].sesiones).toBeGreaterThan(0);
    expect((await t.pedir('POST', `/api/admin/monitors/${id}/eliminar`, {}, { cookie: adm })).estado).toBe(200);
    expect(t.sql(`SELECT 1 FROM monitors WHERE id = ?`, id)).toHaveLength(0);
    expect(t.sql(`SELECT 1 FROM credencials WHERE monitor_id = ?`, id)).toHaveLength(0);
    expect(registro(t, 'Monitor eliminat')[0]).toMatchObject({ entitat_id: id });
    const h = await t.pedir('POST', '/api/admin/monitors/m-aina/eliminar', {}, { cookie: adm });
    expect(h.estado).toBe(422);
    expect(h.datos.missatge).toMatch(/^Aina Portet a istoriau \(.*\): non se pòt eliminar, sonque desactivar/);
    const yo = uno<{ id: string }>(t, `SELECT id FROM monitors WHERE usuari = 'admin.demo'`).id;
    expect((await t.pedir('POST', `/api/admin/monitors/${yo}/eliminar`, {}, { cookie: adm })).estado).toBe(422);
    expect((await t.pedir('POST', '/api/admin/monitors/no-hi-es/eliminar', {}, { cookie: adm })).estado).toBe(404);
    const mon = await t.entrar('aina.portet');
    expect((await t.pedir('POST', '/api/admin/monitors/m-quim/eliminar', {}, { cookie: mon })).estado).toBe(403);
    // Quien solo guardó una lista (o registró pagos) también tiene historia.
    const otro = await t.pedir('POST', '/api/admin/monitors', { nom: 'Administracion Provisionau (ficticia)', usuari: 'adm2.demo', rol: 'Administrador AEE', actiu: true, tarifaHora: null }, { cookie: adm });
    t.sql(`UPDATE assistencia SET monitor_id = ? WHERE rowid = (SELECT min(rowid) FROM assistencia)`, otro.datos.monitor.id);
    expect((await t.pedir('POST', `/api/admin/monitors/${otro.datos.monitor.id}/eliminar`, {}, { cookie: adm })).datos.missatge).toMatch(/1 auta dada/);
  });
});

describe('actividades: descripción y «Duplicar»', () => {
  it('descripción guardada (y conservada si no se manda); duplicar copia horario sin monitores y queda en el registro', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const a = uno<Record<string, string | number | null>>(t, `SELECT * FROM activitats WHERE id = 'a-escacs'`);
    const base = { id: 'a-escacs', nom: a.nom, grup: a.grup, franja: a.franja, estat: a.estat, tipusTarifa: a.tipus_tarifa, tarifa: a.tarifa, inici: a.inici, fi: a.fi };
    expect((await t.pedir('POST', '/api/admin/activitats', { ...base, descripcio: 'Iniciacion as escacs (ficticia).' }, { cookie: adm })).estado).toBe(200);
    expect(uno(t, `SELECT descripcio FROM activitats WHERE id = 'a-escacs'`)).toEqual({ descripcio: 'Iniciacion as escacs (ficticia).' });
    expect((await t.pedir('POST', '/api/admin/activitats', base, { cookie: adm })).estado).toBe(200);
    expect(uno(t, `SELECT descripcio FROM activitats WHERE id = 'a-escacs'`)).toEqual({ descripcio: 'Iniciacion as escacs (ficticia).' });
    expect((await t.pedir('POST', '/api/admin/activitats', { ...base, descripcio: 'x'.repeat(2100) }, { cookie: adm })).estado).toBe(422);
    const d = await t.pedir('POST', '/api/admin/activitats/a-escacs/duplicar', { nom: 'Escacs (còpia)' }, { cookie: adm });
    expect(d.estado).toBe(201);
    const id = d.datos.actividad.id as string;
    expect(uno(t, `SELECT nom, descripcio, tipus_tarifa, estat FROM activitats WHERE id = ?`, id)).toEqual({ nom: 'Escacs (còpia)', descripcio: 'Iniciacion as escacs (ficticia).', tipus_tarifa: a.tipus_tarifa, estat: 'Activa' });
    expect(t.sql(`SELECT 1 FROM horaris WHERE activitat_id = ?`, id)).toHaveLength(1);
    expect(t.sql(`SELECT 1 FROM assignacions WHERE activitat_id = ?`, id)).toHaveLength(0);
    expect(registro(t, 'Activitat duplicada')).toHaveLength(1);
    // Al leer (generador perezoso) no aparecen sesiones de la copia.
    await t.pedir('GET', '/api/admin/inici', undefined, { cookie: adm });
    expect(t.sql(`SELECT 1 FROM sessions WHERE activitat_id = ?`, id)).toHaveLength(0);
    expect((await t.pedir('POST', '/api/admin/activitats/a-escacs/duplicar', { nom: 'Escacs (còpia)' }, { cookie: adm })).estado).toBe(422);
    const mon = await t.entrar('aina.portet');
    expect((await t.pedir('POST', '/api/admin/activitats/a-escacs/duplicar', { nom: 'Escacs bis' }, { cookie: mon })).estado).toBe(403);
  });
});

describe('«Nau cors»: descartar y «Familhes» de temporadas anteriores', () => {
  it('descartar tira la preparación sin tocar la activa; se puede volver a preparar con el mismo nombre', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const activa = uno(t, `SELECT id, nom, config FROM temporades WHERE estat = 'Activa'`);
    const c = await t.pedir('POST', '/api/admin/nau-cors', { nom: 'Cors 2027/28', inici: '2027-10-04', fi: '2028-06-02' }, { cookie: adm });
    expect(c.estado).toBe(201);
    t.sql(`INSERT INTO dies_non_lectius (data, motiu) VALUES ('2027-10-12', 'Hèsta (ficticia)')`);
    const v = await t.pedir('GET', '/api/admin/nau-cors', undefined, { cookie: adm });
    expect(v.datos.preparada.conserva).toEqual({ nonLectius: 1, documento: null });
    const mon = await t.entrar('aina.portet');
    expect((await t.pedir('POST', `/api/admin/nau-cors/${c.datos.id}/descartar`, {}, { cookie: mon })).estado).toBe(403);
    const r = await t.pedir('POST', `/api/admin/nau-cors/${c.datos.id}/descartar`, {}, { cookie: adm });
    expect(r.estado).toBe(200);
    expect(t.sql(`SELECT 1 FROM preparacio_temporada`)).toHaveLength(0);
    expect(uno(t, `SELECT descartada, estat FROM temporades WHERE id = ?`, c.datos.id)).toEqual({ descartada: 1, estat: 'Arxivada' });
    expect(uno(t, `SELECT id, nom, config FROM temporades WHERE estat = 'Activa'`)).toEqual(activa);
    expect(registro(t, 'Temporada preparada descartada')[0].detall).toContain('1 dia(s) non lectiu(s) conservat(s)');
    expect((await t.pedir('GET', '/api/admin/nau-cors', undefined, { cookie: adm })).datos.preparada).toBeNull();
    expect((await t.pedir('POST', `/api/admin/nau-cors/${c.datos.id}/descartar`, {}, { cookie: adm })).estado).toBe(404);
    expect((await t.pedir('POST', `/api/admin/nau-cors/${c.datos.id}/activar`, {}, { cookie: adm })).estado).toBe(404);
    // No sale en los selectores de temporada y se puede volver a preparar con el mismo nombre.
    const cal = await t.pedir('GET', '/api/admin/calendari', undefined, { cookie: adm });
    expect(cal.datos.temporadas.some((x: { id: string }) => x.id === c.datos.id)).toBe(false);
    expect((await t.pedir('GET', `/api/admin/calendari?temporada=${c.datos.id}`, undefined, { cookie: adm })).estado).toBe(404);
    expect((await t.pedir('POST', '/api/admin/nau-cors', { nom: 'Cors 2027/28', inici: '2027-10-04', fi: '2028-06-02' }, { cookie: adm })).estado).toBe(201);
  });

  it('tras activar, la temporada anterior se ve en «Familhes» en solo lectura con sus cargos', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const vieja = uno<{ id: string }>(t, `SELECT id FROM temporades WHERE estat = 'Activa'`).id;
    const deuda = uno<{ alumne_id: string }>(t, `SELECT alumne_id FROM conceptes WHERE temporada_id = ? AND anullat = 0 LIMIT 1`, vieja).alumne_id;
    const c = await t.pedir('POST', '/api/admin/nau-cors', { nom: 'Cors 2027/28', inici: '2027-10-04', fi: '2028-06-02' }, { cookie: adm });
    expect((await t.pedir('POST', `/api/admin/nau-cors/${c.datos.id}/activar`, {}, { cookie: adm })).estado).toBe(200);
    const ahora = await t.pedir('GET', '/api/admin/familhes', undefined, { cookie: adm });
    expect(ahora.datos.temporades.map((x: { id: string }) => x.id)).toEqual([vieja]);
    expect(ahora.datos.soloLectura).toBe(false);
    const antes = await t.pedir('GET', `/api/admin/familhes?temporada=${vieja}`, undefined, { cookie: adm });
    expect(antes.estado).toBe(200);
    expect(antes.datos.soloLectura).toBe(true);
    expect((antes.datos.estat as EstadoAee).temporada.id).toBe(vieja);
    expect(antes.datos.ids).toContain(deuda);
    expect(antes.datos.resumen.previsto).toBeGreaterThan(0);
    const f = await t.pedir('GET', `/api/admin/familhes/${deuda}?temporada=${vieja}`, undefined, { cookie: adm });
    expect(f.datos.soloLectura).toBe(true);
    expect((f.datos.estat as EstadoAee).conceptos.every(k => k.temporadaId === vieja)).toBe(true);
    expect((f.datos.estat as EstadoAee).conceptos.length).toBeGreaterThan(0);
    // Ni la activa ni una inexistente valen como «anterior».
    expect((await t.pedir('GET', `/api/admin/familhes?temporada=${c.datos.id}`, undefined, { cookie: adm })).estado).toBe(404);
    expect((await t.pedir('GET', '/api/admin/familhes?temporada=no-hi-es', undefined, { cookie: adm })).estado).toBe(404);
  });
});

describe('identidad de la AEE y resúmenes anuales', () => {
  it('editar nombre, NIF y dirección (validados, registro, solo administración); salen en los documentos', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    expect((await t.pedir('GET', '/api/admin/entitat', undefined, { cookie: adm })).datos.entitat).toEqual({ ...ENTIDAD_AEE_DEFECTO, direccion: '' });
    expect((await t.pedir('POST', '/api/admin/entitat', { nom: 'AEE Ficticia', nif: 'G12345675', adreca: '' }, { cookie: adm })).estado).toBe(422);
    const r = await t.pedir('POST', '/api/admin/entitat', { nom: 'Associacion AEE Ficticia', nif: 'g-1234567-4', adreca: 'Carrèr Inventat, 1 · 25530 Vielha (ficticia)' }, { cookie: adm });
    expect(r.estado).toBe(200);
    expect(t.sql(`SELECT clau, valor FROM parametres WHERE clau LIKE 'aee.entitat_%' ORDER BY clau`)).toEqual([
      { clau: 'aee.entitat_adreca', valor: 'Carrèr Inventat, 1 · 25530 Vielha (ficticia)' }, { clau: 'aee.entitat_nif', valor: 'G12345674' }, { clau: 'aee.entitat_nom', valor: 'Associacion AEE Ficticia' },
    ]);
    expect(registro(t, 'Identitat dera AEE')[0].detall).toContain('NIF: — → G12345674');
    const liq = await t.pedir('GET', '/api/admin/liquidacions?mes=2026-10', undefined, { cookie: adm });
    expect(liq.datos.entitat).toEqual({ nombre: 'Associacion AEE Ficticia', nif: 'G12345674', direccion: 'Carrèr Inventat, 1 · 25530 Vielha (ficticia)' });
    // Vaciar el NIF quita el parámetro; sin cambios, nada en el registro.
    expect((await t.pedir('POST', '/api/admin/entitat', { nom: 'Associacion AEE Ficticia', nif: '', adreca: 'Carrèr Inventat, 1 · 25530 Vielha (ficticia)' }, { cookie: adm })).estado).toBe(200);
    expect(t.sql(`SELECT 1 FROM parametres WHERE clau = 'aee.entitat_nif'`)).toHaveLength(0);
    await t.pedir('POST', '/api/admin/entitat', { nom: 'Associacion AEE Ficticia', nif: '', adreca: 'Carrèr Inventat, 1 · 25530 Vielha (ficticia)' }, { cookie: adm });
    expect(registro(t, 'Identitat dera AEE')).toHaveLength(2);
    const mon = await t.entrar('aina.portet');
    expect((await t.pedir('POST', '/api/admin/entitat', { nom: 'X ficticia', nif: '', adreca: '' }, { cookie: mon })).estado).toBe(403);
    expect((await t.pedir('GET', '/api/admin/entitat', undefined, { cookie: mon })).estado).toBe(403);
  });

  it('resúmenes anuales: el servidor da la temporada filtrada y el documento cuadra con las liquidaciones', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const g = await t.pedir('GET', '/api/admin/anual', undefined, { cookie: adm });
    expect(g.estado).toBe(200);
    const s = g.datos.estat as EstadoAee;
    const d = documentoAnualGeneral(s, { entidad: g.datos.entitat, pie: '', hasta: g.datos.hasta });
    expect(d.tablas[1].filas.map(f => f[0])).toEqual(['octobre 2026', 'noveme 2026']);
    const pagadas = Number(uno<{ n: number }>(t, `SELECT coalesce(sum(json_extract(instantania, '$.total')), 0) AS n FROM liquidacions WHERE estat = 'Pagada'`).n);
    expect(d.datos.find(x => x[0] === 'Pagat')![1].replace(/\D/g, '')).toBe(String(pagadas));
    const m = await t.pedir('GET', '/api/admin/anual?monitor=m-aina', undefined, { cookie: adm });
    const sm = m.datos.estat as EstadoAee;
    expect(sm.sesiones.every(x => x.monitorId === 'm-aina' || x.titularId === 'm-aina')).toBe(true);
    expect(documentoAnualMonitor(sm, 'm-aina', { entidad: m.datos.entitat, pie: '', hasta: m.datos.hasta }).total.v)
      .toBe(d.tablas[0].filas.find(f => f[0] === 'Aina Portet')![3]);
    expect((await t.pedir('GET', '/api/admin/anual?monitor=no-hi-es', undefined, { cookie: adm })).estado).toBe(404);
    const mon = await t.entrar('aina.portet');
    expect((await t.pedir('GET', '/api/admin/anual', undefined, { cookie: mon })).estado).toBe(403);
  });
});
