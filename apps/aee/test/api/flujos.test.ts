import { describe, expect, it } from 'vitest';
import { guardaVersion } from '../../functions/_lib/guardar';
import { ibanFicticio, montar, PIN_DEMO } from './ayuda';

const enc = encodeURIComponent;
type T = Awaited<ReturnType<typeof montar>>;

describe('pasar lista', () => {
  it('ver y sauvar con versión; una versión vieja → 409 sin escribir nada', async () => {
    const t = await montar();
    const ck = await t.entrar('aina.portet');
    const ruta = `/api/lista/${enc('a-psico-dj|2026-11-26|p1')}`;
    const v = await t.pedir('GET', ruta, undefined, { cookie: ck });
    expect(v.estado).toBe(200);
    expect(v.datos.acceso.ok).toBe(true);
    const ids: string[] = v.datos.alumnes.map((a: { id: string }) => a.id);
    expect(ids.length).toBeGreaterThan(2);
    const canvis = Object.fromEntries(ids.map((id, i) => [id, i === 0 ? 'ABSENT' : 'PRESENT']));
    const s1 = await t.pedir('POST', ruta, { versio: v.datos.versio, canvis }, { cookie: ck });
    expect(s1.estado).toBe(200);
    expect(s1.datos.estado).toBe('Lista passada');
    expect(s1.datos.versio).not.toBe(v.datos.versio);
    expect(t.sql(`SELECT count(*) AS n FROM assistencia WHERE sessio_id = 'a-psico-dj|2026-11-26|p1' AND monitor_id = 'm-aina'`)[0].n).toBe(ids.length);
    // Otro dispositivo con la lista vieja:
    const s2 = await t.pedir('POST', ruta, { versio: v.datos.versio, canvis: { [ids[0]]: 'PRESENT' } }, { cookie: ck });
    expect(s2.estado).toBe(409);
    expect(t.sql(`SELECT estat FROM assistencia WHERE sessio_id = 'a-psico-dj|2026-11-26|p1' AND alumne_id = ?`, ids[0])[0].estat).toBe('ABSENT');
    // Alumno que no es de la lista → la regla lo rechaza (422).
    expect((await t.pedir('POST', ruta, { versio: s1.datos.versio, canvis: { 'al-30': 'PRESENT' } }, { cookie: ck })).estado).toBe(422);
  });

  it('lista futura cerrada; alumno a prueba: buscar, añadir y retirar', async () => {
    const t = await montar();
    const ck = await t.entrar('marta.sola');
    const ruta = `/api/lista/${enc('a-robotica|2026-11-26|p1')}`;
    t.reloj.instante = '2026-11-26T16:00:00.000Z'; // 17:00, la clase empieza a las 17:30
    expect((await t.pedir('GET', ruta, undefined, { cookie: ck })).datos.acceso.ok).toBe(false);
    t.reloj.instante = '2026-11-26T16:40:00.000Z';
    const c = await t.pedir('GET', `${ruta}/cerca?q=gal`, undefined, { cookie: ck });
    expect(c.datos.alumnes.map((a: { nombre: string }) => a.nombre)).toEqual(['Gal·la Exemple']);
    const p = await t.pedir('POST', `${ruta}/prova`, { alumneId: c.datos.alumnes[0].id }, { cookie: ck });
    expect(p.estado).toBe(200);
    expect(p.datos.alumnes.find((a: { id: string }) => a.id === c.datos.alumnes[0].id).prueba).toBe(true);
    const r = await t.pedir('POST', `${ruta}/prova/retirar`, { alumneId: c.datos.alumnes[0].id }, { cookie: ck });
    expect(r.estado).toBe(200);
    expect(t.sql(`SELECT estat FROM proves WHERE alumne_id = ? AND sessio_id = 'a-robotica|2026-11-26|p1'`, c.datos.alumnes[0].id)[0].estat).toBe('Anullada');
  });
});

describe('sustituciones, clases extra y pago una sola vez', () => {
  it('el monitor marca un sustituto (pendiente); la administración valida en bloque; se paga al sustituto', async () => {
    const t = await montar();
    const aina = await t.entrar('aina.portet');
    const id = 'a-psico-dl|2026-11-23|p1';
    const m = await t.pedir('POST', `/api/monitor/sessions/${enc(id)}/marcar`, { accio: 'substitut', substitutId: 'm-nuri' }, { cookie: aina });
    expect(m.estado).toBe(200);
    expect(m.datos.sesion).toMatchObject({ monitorId: 'm-nuri', titularId: 'm-aina', validacion: 'Pendenta', manual: true });
    const adm = await t.entrar('admin.demo');
    const inici = await t.pedir('GET', '/api/admin/inici', undefined, { cookie: adm });
    const pendientes: string[] = inici.datos.substituciones.map((x: { id: string }) => x.id);
    expect(pendientes).toEqual(expect.arrayContaining([id, 'a-multiesport|2026-11-10|p1']));
    const v = await t.pedir('POST', '/api/admin/substitucions/validar', { ids: pendientes }, { cookie: adm });
    expect(v.estado).toBe(200);
    expect(t.sql(`SELECT count(*) AS n FROM sessions WHERE validacio = 'Pendenta'`)[0].n).toBe(0);
    const liq = await t.pedir('GET', '/api/admin/liquidacions?mes=2026-11', undefined, { cookie: adm });
    const deAina = liq.datos.resumenes.find((r: { monitorId: string }) => r.monitorId === 'm-aina');
    const deNuri = liq.datos.resumenes.find((r: { monitorId: string }) => r.monitorId === 'm-nuri');
    expect(deAina.cedidas).toBe(1);
    expect(deNuri.sesiones).toBe(2);
    // Validar otra vez la misma → la regla lo rechaza, nada cambia.
    expect((await t.pedir('POST', '/api/admin/substitucions/validar', { ids: [id] }, { cookie: adm })).estado).toBe(422);
  });

  it('clase extra del monitor pendiente de aprobar; la administración la aprueba', async () => {
    const t = await montar();
    const aina = await t.entrar('aina.portet');
    const r = await t.pedir('POST', '/api/monitor/extra', { activitatId: 'a-psico-dl', data: '2026-11-25', inici: '17:30', fi: '18:30', tipus: 'Recuperacion', detall: 'proves' }, { cookie: aina });
    expect(r.estado).toBe(201);
    expect(r.datos.sesion).toMatchObject({ plaza: null, aprobacion: 'Pendenta', monitorId: 'm-aina' });
    expect(r.datos.sesion.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(r.datos.sesion.clave).toBe(`a-psico-dl|2026-11-25|${r.datos.sesion.id}`);
    // De una actividad que no es suya: no.
    expect((await t.pedir('POST', '/api/monitor/extra', { activitatId: 'a-teatre', data: '2026-11-25', inici: '17:30', fi: '18:30', tipus: 'Recuperacion' }, { cookie: aina })).estado).toBe(422);
    const adm = await t.entrar('admin.demo');
    expect((await t.pedir('POST', '/api/admin/extres/resoldre', { ids: [r.datos.sesion.id], aprovar: true }, { cookie: adm })).estado).toBe(200);
    expect(t.sql(`SELECT aprovacio FROM sessions WHERE id = ?`, r.datos.sesion.id)[0].aprovacio).toBe('Aprovada');
  });

  it('mes enviado: el monitor ya no puede tocar sus sesiones; mes cerrado: nadie (regla y trigger)', async () => {
    const t = await montar();
    const jep = await t.entrar('jep.calvet');
    expect((await t.pedir('POST', `/api/monitor/sessions/${enc('a-escacs|2026-11-03|p1')}/hora`, { inici: '16:40', fi: '17:40' }, { cookie: jep })).estado).toBe(422);
    const adm = await t.entrar('admin.demo');
    const r = await t.pedir('POST', `/api/admin/sessions/${enc('a-escacs|2026-10-06|p1')}/marcar`, { accio: 'anullada' }, { cookie: adm });
    expect(r.estado).toBe(422);
    expect(r.datos.missatge).toMatch(/barrat/);
    expect(() => t.sql(`UPDATE sessions SET minuts = 1 WHERE id = 'a-escacs|2026-10-06|p1'`)).toThrow(/mes barrat/);
  });
});

describe('liquidaciones', () => {
  const paso = (t: T, ck: string, cuerpo: object) => t.pedir('POST', '/api/admin/liquidacions/estat', { mes: '2026-11', ...cuerpo }, { cookie: ck });

  it('pasos permitidos, prohibidos y corrección de un pago', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    expect((await paso(t, adm, { monitorId: 'm-marta', desti: 'Pagada', dataPagament: '2026-11-30' })).estado).toBe(422);
    expect(t.sql(`SELECT count(*) AS n FROM liquidacions WHERE monitor_id = 'm-marta' AND mes = '2026-11'`)[0].n).toBe(0);
    expect((await paso(t, adm, { monitorId: 'm-marta', desti: 'Enviada' })).estado).toBe(200);
    expect(t.sql(`SELECT estat, data_enviament FROM liquidacions WHERE monitor_id = 'm-marta' AND mes = '2026-11'`)[0]).toEqual({ estat: 'Enviada', data_enviament: '2026-11-26' });
    // Nuri tiene una sustitución por validar: no se puede barrar; Marta sí (en bloque, se salta la de Nuri).
    await paso(t, adm, { monitorId: 'm-nuri', desti: 'Enviada' });
    const b = await t.pedir('POST', '/api/admin/liquidacions/avancar', { mes: '2026-11', monitors: ['m-marta', 'm-nuri'], desti: 'Revisada' }, { cookie: adm });
    expect(b.estado).toBe(200);
    expect(b.datos.saltades).toEqual([expect.objectContaining({ monitorId: 'm-nuri' })]);
    const snap = JSON.parse(String(t.sql(`SELECT instantania FROM liquidacions WHERE monitor_id = 'm-marta' AND mes = '2026-11'`)[0].instantania));
    expect(snap.total).toBeGreaterThan(0);
    expect((await paso(t, adm, { monitorId: 'm-marta', desti: 'Pagada' })).estado).toBe(422); // sin fecha
    expect((await paso(t, adm, { monitorId: 'm-marta', desti: 'Pagada', dataPagament: '2026-11-30' })).estado).toBe(200);
    expect((await paso(t, adm, { monitorId: 'm-marta', desti: 'Enviada', motiu: 'x' })).estado).toBe(422);
    expect((await t.pedir('POST', '/api/admin/liquidacions/corregir', { mes: '2026-11', monitorId: 'm-marta', motiu: 'no' }, { cookie: adm })).estado).toBe(422);
    expect((await t.pedir('POST', '/api/admin/liquidacions/corregir', { mes: '2026-11', monitorId: 'm-marta', motiu: 'Transferéncia doblada (proves)' }, { cookie: adm })).estado).toBe(200);
    const l = t.sql(`SELECT estat, data_pagament, correccions FROM liquidacions WHERE monitor_id = 'm-marta' AND mes = '2026-11'`)[0];
    expect(l.estat).toBe('Revisada');
    expect(JSON.parse(String(l.correccions))).toHaveLength(1);
    // La base también lo impide aunque un endpoint fallara.
    expect(() => t.sql(`UPDATE liquidacions SET estat = 'Borrador' WHERE monitor_id = 'm-marta' AND mes = '2026-11'`)).toThrow(/transicion non permetuda/);
    // Mes barrado: ni la regla ni la base dejan tocar sus sesiones.
    expect((await t.pedir('POST', `/api/admin/sessions/${enc('a-robotica|2026-11-23|p1')}/marcar`, { accio: 'anullada' }, { cookie: adm })).estado).toBe(422);
  });

  it('ajustes: añadir y eliminar en mes abierto; nunca en mes cerrado', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const a = await t.pedir('POST', '/api/admin/ajustos', { monitorId: 'm-marta', mes: '2026-11', motiu: 'Material (proves)', import: 1200 }, { cookie: adm });
    expect(a.estado).toBe(201);
    expect((await t.pedir('POST', `/api/admin/ajustos/${a.datos.ajuste.id}/eliminar`, {}, { cookie: adm })).estado).toBe(200);
    expect((await t.pedir('POST', '/api/admin/ajustos', { monitorId: 'm-aina', mes: '2026-10', motiu: 'Tard', import: 100 }, { cookie: adm })).estado).toBe(422);
  });

  it('el servidor nunca crea una liquidación ya revisada o pagada', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    // Observaciones en un mes sin liquidación → se crea en Borrador.
    expect((await t.pedir('POST', '/api/admin/liquidacions/observacions', { mes: '2026-12', monitorId: 'm-pau', text: 'Nòta' }, { cookie: adm })).estado).toBe(200);
    expect(t.sql(`SELECT estat FROM liquidacions WHERE monitor_id = 'm-pau' AND mes = '2026-12'`)[0].estat).toBe('Borrador');
  });
});

describe('familias y cobros', () => {
  it('cobrar es idempotente: la misma petición dos veces → un solo pago', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const conDeuda = await t.pedir('GET', '/api/admin/familhes?deute=1', undefined, { cookie: adm });
    const al = conDeuda.datos.alumnes[0].id as string;
    const f = await t.pedir('GET', `/api/admin/familhes/${al}`, undefined, { cookie: adm });
    expect(f.estado).toBe(200);
    const ids: string[] = f.datos.pendientes.map((x: { id: string }) => x.id);
    const deuda = f.datos.deuda;
    expect(ids.length).toBeGreaterThan(0);
    const cuerpo = { conceptes: ids, data: '2026-11-26', metode: 'Efectiu', peticio: 'peticio-proves-0001' };
    const r1 = await t.pedir('POST', '/api/admin/crubar', cuerpo, { cookie: adm });
    const r2 = await t.pedir('POST', '/api/admin/crubar', cuerpo, { cookie: adm });
    expect([r1.estado, r2.estado]).toEqual([200, 200]);
    expect(r2.datos.cobraments).toEqual(r1.datos.cobraments);
    expect(t.sql(`SELECT count(*) AS n, sum(import) AS s FROM cobraments WHERE clau LIKE '%peticio-proves-0001%'`)[0]).toEqual({ n: ids.length, s: deuda });
    expect((await t.pedir('GET', `/api/admin/familhes/${al}`, undefined, { cookie: adm })).datos.deuda).toBe(0);
    // Otra petición sobre lo ya pagado: nada pendiente.
    expect((await t.pedir('POST', '/api/admin/crubar', { ...cuerpo, peticio: 'peticio-proves-0002' }, { cookie: adm })).estado).toBe(422);
    // Anular con motivo: vuelve la deuda; el pago queda (anulado), nunca se borra.
    const an = await t.pedir('POST', '/api/admin/cobraments/anullar', { ids: r1.datos.cobraments, motiu: 'Error (proves)' }, { cookie: adm });
    expect(an.estado).toBe(200);
    expect(t.sql(`SELECT count(*) AS n FROM cobraments WHERE clau LIKE '%peticio-proves-0001%' AND anullat = 1`)[0].n).toBe(ids.length);
    expect((await t.pedir('GET', `/api/admin/familhes/${al}`, undefined, { cookie: adm })).datos.deuda).toBe(deuda);
    expect(() => t.sql(`DELETE FROM cobraments`)).toThrow();
  });

  it('inscripción, pack ⇄ pack = 1, socio ⇄ quota, y eliminar → Anullada', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const ins = await t.pedir('POST', '/api/admin/inscripcions', { alumneId: 'al-27', activitatId: 'a-teatre', frequencia: 'Mensuau', inici: '2026-12-01', exempt: false, motiu: '', peticio: 'ins-proves-1' }, { cookie: adm });
    expect(ins.estado).toBe(201);
    const otra = await t.pedir('POST', '/api/admin/inscripcions', { alumneId: 'al-27', activitatId: 'a-teatre', frequencia: 'Mensuau', inici: '2026-12-01', exempt: false, motiu: '', peticio: 'ins-proves-1' }, { cookie: adm });
    expect(otra.datos.id).toBe(ins.datos.id);
    expect(t.sql(`SELECT count(*) AS n FROM conceptes WHERE inscripcio_id = ?`, ins.datos.id)[0].n).toBe(6); // desembre–mai
    const pack = await t.pedir('POST', '/api/admin/inscripcions', { alumneId: 'al-28', activitatId: 'pack', inici: '2026-12-01', exempt: false, motiu: '' }, { cookie: adm });
    expect(pack.estado).toBe(201);
    expect(t.sql(`SELECT pack, activitat_id, frequencia FROM inscripcions WHERE id = ?`, pack.datos.id)[0]).toEqual({ pack: 1, activitat_id: null, frequencia: 'Pack' });
    expect(t.sql(`SELECT tipus FROM conceptes WHERE inscripcio_id = ?`, pack.datos.id)[0].tipus).toBe('pack');
    expect((await t.pedir('POST', '/api/admin/socis/al-27', { soci: true }, { cookie: adm })).estado).toBe(200);
    expect(t.sql(`SELECT tipus, activitat_id, periode FROM conceptes WHERE alumne_id = 'al-27' AND tipus = 'quota'`)[0]).toEqual({ tipus: 'quota', activitat_id: null, periode: 'annual' });
    const e = await t.pedir('POST', `/api/admin/inscripcions/${ins.datos.id}/eliminar`, {}, { cookie: adm });
    expect(e.estado).toBe(200);
    expect(t.sql(`SELECT estat FROM inscripcions WHERE id = ?`, ins.datos.id)[0].estat).toBe('Anullada');
    expect(t.sql(`SELECT DISTINCT anullat FROM conceptes WHERE inscripcio_id = ?`, ins.datos.id)).toEqual([{ anullat: 1 }]);
    // Ya no existe para las reglas: no se puede eliminar dos veces, y se puede volver a inscribir.
    expect((await t.pedir('POST', `/api/admin/inscripcions/${ins.datos.id}/eliminar`, {}, { cookie: adm })).estado).toBe(404);
    const ficha = await t.pedir('GET', '/api/admin/familhes/al-27', undefined, { cookie: adm });
    expect(ficha.datos.inscripciones).toHaveLength(0);
    expect(ficha.datos.anuladas).toBe(1);
  });

  it('lista paginada con total y filtro de deuda; CSV con BOM y registrado', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const l = await t.pedir('GET', '/api/admin/familhes', undefined, { cookie: adm });
    expect(l.datos.total).toBe(28); // 30 de la semilla, 2 archivados
    const d = await t.pedir('GET', '/api/admin/familhes?deute=1', undefined, { cookie: adm });
    expect(d.datos.alumnes.every((a: { deuda: number }) => a.deuda > 0)).toBe(true);
    const csv = await t.pedir('GET', '/api/admin/exportar/crubaments.csv', undefined, { cookie: adm });
    expect(csv.cabeceras.get('Content-Type')).toMatch(/text\/csv/);
    // Response.text() quita el BOM al decodificar: se mira la cabecera de columnas.
    expect(String(csv.datos).replace(/^\uFEFF/, '').startsWith('Alumne;Grop;Concèpte')).toBe(true);
    expect(t.sql(`SELECT accio FROM registre WHERE accio = 'Exportacion CSV' AND actor_id = 'm-admin'`)).toHaveLength(1);
  });
});

describe('IBAN', () => {
  it('se guarda cifrado (AES-GCM) con máscara; revelar devuelve el IBAN y queda en el registro', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const iban = ibanFicticio(4242);
    expect((await t.pedir('POST', '/api/admin/monitors', { nom: 'Monitor Ficticí', usuari: 'monitor.fictici', rol: 'Monitor', actiu: true, tarifaHora: 1500, iban: 'ES0000000000000000004242', pin: PIN_DEMO }, { cookie: adm })).estado).toBe(422);
    // Poner un IBAN pide el PIN de quien lo hace (M3).
    expect((await t.pedir('POST', '/api/admin/monitors', { nom: 'Monitor Ficticí', usuari: 'monitor.fictici', rol: 'Monitor', actiu: true, tarifaHora: 1500, iban }, { cookie: adm })).estado).toBe(422);
    const c = await t.pedir('POST', '/api/admin/monitors', { nom: 'Monitor Ficticí', usuari: 'monitor.fictici', rol: 'Monitor', actiu: true, tarifaHora: 1500, iban, pin: PIN_DEMO }, { cookie: adm });
    expect(c.estado).toBe(201);
    const id = c.datos.monitor.id;
    const fila = t.sql(`SELECT iban_cifrat, iban_mascara FROM monitors WHERE id = ?`, id)[0];
    expect(String(fila.iban_cifrat)).not.toContain(iban.slice(4));
    expect(fila.iban_mascara).toBe(`${iban.slice(0, 4)} •••• •••• 4242`);
    const lista = await t.pedir('GET', '/api/admin/monitors', undefined, { cookie: adm });
    expect(JSON.stringify(lista.datos)).not.toContain(iban);
    expect(lista.datos.monitors.find((m: { id: string }) => m.id === id).iban).toBe(fila.iban_mascara);
    const r = await t.pedir('POST', `/api/admin/monitors/${id}/iban`, {}, { cookie: adm });
    expect(r.datos.iban).toBe(iban);
    expect(t.sql(`SELECT actor_id, entitat_id FROM registre WHERE accio = 'IBAN consultat'`)).toEqual([{ actor_id: 'm-admin', entitat_id: id }]);
    // Guardar sin IBAN lo conserva; dos cifrados del mismo IBAN no son iguales (IV aleatorio).
    await t.pedir('POST', '/api/admin/monitors', { id, nom: 'Monitor Ficticí', usuari: 'monitor.fictici', rol: 'Monitor', actiu: true, tarifaHora: 1600, iban: '' }, { cookie: adm });
    expect(t.sql(`SELECT iban_cifrat FROM monitors WHERE id = ?`, id)[0].iban_cifrat).toBe(fila.iban_cifrat);
    // El mismo IBAN otra vez no es un cambio: ni pide PIN ni vuelve a cifrar.
    expect((await t.pedir('POST', '/api/admin/monitors', { id, nom: 'Monitor Ficticí', usuari: 'monitor.fictici', rol: 'Monitor', actiu: true, tarifaHora: 1600, iban }, { cookie: adm })).estado).toBe(200);
    expect(t.sql(`SELECT iban_cifrat FROM monitors WHERE id = ?`, id)[0].iban_cifrat).toBe(fila.iban_cifrat);
    expect((await t.pedir('POST', `/api/admin/monitors/${id}/iban`, {}, { cookie: adm })).datos.iban).toBe(iban);
  });
});

describe('registro de cambios', () => {
  it('cada escritura deja una entrada con el actor; solo se añade (ni UPDATE ni DELETE, ni endpoint para cambiarlo)', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const antes = Number(t.sql(`SELECT count(*) AS n FROM registre WHERE actor_id = 'm-admin'`)[0].n);
    await t.pedir('POST', '/api/admin/tarifes', { activitatId: 'a-robotica', frequencia: 'Annau', import: 12000 }, { cookie: adm });
    await t.pedir('POST', '/api/admin/alumnes', { nom: 'Alumna Nauva Exemple', classe: '2au A', nivell: '2au' }, { cookie: adm });
    await t.pedir('POST', '/api/admin/liquidacions/observacions', { mes: '2026-11', monitorId: 'm-aina', text: 'Proves' }, { cookie: adm });
    const despues = t.sql(`SELECT accio FROM registre WHERE actor_id = 'm-admin' ORDER BY id`).slice(antes).map(x => x.accio);
    expect(despues).toEqual(['Tarifa familhau sauvada', 'Alumne creat', 'Observacions sauvades']);
    expect(() => t.sql(`UPDATE registre SET detall = 'x'`)).toThrow(/sonque se pòt apondre/);
    expect(() => t.sql(`DELETE FROM registre`)).toThrow(/sonque se pòt apondre/);
    expect((await t.pedir('POST', '/api/admin/registre', {}, { cookie: adm })).estado).toBe(405);
    const g = await t.pedir('GET', '/api/admin/registre?q=Alumne', undefined, { cookie: adm });
    expect(g.datos.entrades[0]).toMatchObject({ accio: 'Alumne creat', actor_nom: 'Administracion AEE (demo)' });
  });

  it('guarda de versión: si una sesión cambió desde que se leyó, el lote entero se anula', async () => {
    const t = await montar();
    const id = 'a-teatre|2026-11-25|p1';
    const v = Number(t.sql(`SELECT versio FROM sessions WHERE id = ?`, id)[0].versio);
    t.sql(`UPDATE sessions SET detall = 'otro', versio = versio + 1 WHERE id = ?`, id);
    await expect(t.db.batch([
      guardaVersion(t.db, 'sessions', { id }, v),
      t.db.prepare(`UPDATE sessions SET detall = 'mío' WHERE id = ?`).bind(id),
    ])).rejects.toThrow(/malformed JSON/);
    expect(t.sql(`SELECT detall FROM sessions WHERE id = ?`, id)[0].detall).toBe('otro');
  });
});
