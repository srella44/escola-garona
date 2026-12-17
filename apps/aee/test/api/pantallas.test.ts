import { agendaMonitor, cifrasInscripcion, compararClases, deudaVencida, mesMonitor, plantilla, tareasAdmin, type EstadoAee } from '@garona/reglas-aee';
import { estadoInicial } from '@garona/reglas-aee/semilla';
import { describe, expect, it } from 'vitest';
import { montar } from './ayuda';

/*
 * Fase 4: cada pantalla recibe su «instantánea» (estado parcial, filtrado y sin secretos) y la
 * interfaz pinta con las mismas reglas que la demo. Aquí: que lo calculado en el cliente coincide
 * con lo que calcula el servidor, que no se filtra nada sensible y las rutas nuevas.
 */
const enc = encodeURIComponent;

describe('instantáneas de pantalla', () => {
  it('una única marca no completa la lista ni la oculta al monitor o a la administración', async () => {
    const t = await montar();
    const cookie = await t.entrar('aina.portet');
    const admin = await t.entrar('admin.demo');
    const id = 'a-psico-dj|2026-11-26|p1';
    const ruta = `/api/lista/${enc(id)}`;
    const ver = async (url: string, quien = cookie) => {
      const r = await t.pedir('GET', url, undefined, { cookie: quien });
      expect(r.estado).toBe(200);
      return r.datos;
    };
    const inicial = await ver(ruta);
    const ids: string[] = inicial.alumnes.map((a: { id: string }) => a.id);
    expect(ids.length).toBeGreaterThan(1);
    const parcial = await t.pedir('POST', ruta, { versio: inicial.versio, canvis: { [ids[0]]: 'ABSENT' } }, { cookie });
    expect(parcial.datos.estado).toBe('Lista parciau');
    const ara = await ver('/api/monitor/ara');
    expect(ara.foco).toMatchObject({ ses: { id, totalLista: ids.length }, fase: 'lista-pendiente' });
    const mes = await ver('/api/monitor/mes?mes=2026-11');
    expect(mes.sesiones).toContainEqual(expect.objectContaining({ ses: expect.objectContaining({ id }), lista: 'Lista parciau' }));
    expect(mes.estat.alumnos).toEqual([]);
    expect(mes.estat.inscripciones).toEqual([]);
    const inicio = await ver('/api/admin/inici', admin);
    expect(inicio.listasHoy).toContainEqual(expect.objectContaining({ id }));
    const agenda = await ver('/api/admin/sessions', admin);
    expect(agenda.sesiones).toContainEqual(expect.objectContaining({ id, lista: 'Lista parciau' }));
    const resto = Object.fromEntries(ids.slice(1).map(k => [k, 'PRESENT']));
    const completa = await t.pedir('POST', ruta, { versio: parcial.datos.versio, canvis: resto }, { cookie });
    expect(completa.datos.estado).toBe('Lista passada');
    expect((await ver('/api/monitor/ara')).foco.fase).toBe('hecha');
    expect((await ver('/api/admin/inici', admin)).listasHoy).not.toContainEqual(expect.objectContaining({ id }));
  });

  it('«Ara» y «Eth mèn mes» del monitor: las reglas sobre la instantánea dan lo mismo que el servidor', async () => {
    const t = await montar();
    const ck = await t.entrar('aina.portet');
    const ara = await t.pedir('GET', '/api/monitor/ara', undefined, { cookie: ck });
    const s = ara.datos.estat as EstadoAee;
    const a = agendaMonitor(s, 'm-aina', ara.datos.ahora);
    expect(a.foco?.ses.id).toBe(ara.datos.foco?.ses.id);
    expect(a.listasPendientes.map(x => x.id)).toEqual(ara.datos.listasPendientes.map((x: { id: string }) => x.id));
    if (a.foco) expect(plantilla(s, a.foco.ses).length).toBeGreaterThan(0);
    const mes = await t.pedir('GET', '/api/monitor/mes?mes=2026-11', undefined, { cookie: ck });
    expect(mesMonitor(mes.datos.estat, 'm-aina', '2026-11').r.total).toBe(mes.datos.resumen.total);
    expect(Object.keys(mes.datos.versions).some(k => k.startsWith('s:'))).toBe(true);
  });

  it('un monitor no recibe datos de los demás: ni usuario, ni tarifa, ni IBAN, ni credenciales', async () => {
    const t = await montar();
    const ck = await t.entrar('aina.portet');
    for (const ruta of ['/api/monitor/ara', '/api/monitor/mes?mes=2026-11', `/api/lista/${enc('a-psico-dj|2026-11-26|p1')}`]) {
      const r = await t.pedir('GET', ruta, undefined, { cookie: ck });
      expect(r.estado).toBe(200);
      const s = r.datos.estat as EstadoAee;
      expect(s.credenciales).toEqual([]);
      expect(s.registro).toEqual([]);
      for (const m of s.monitores.filter(x => x.id !== 'm-aina')) expect(m).toMatchObject({ usuario: '', iban: '', tarifaHora: null });
      expect(s.monitores.find(x => x.id === 'm-aina')!.iban).toBe('');
      expect(JSON.stringify(r.datos)).not.toMatch(/pin_hash|iban_cifrat|token/);
    }
  });

  it('«Inici» de la administración: tareas iguales con las reglas en el cliente', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    const r = await t.pedir('GET', '/api/admin/inici', undefined, { cookie: ck });
    const tareas = tareasAdmin(r.datos.estat, r.datos.ahora);
    expect(tareas.substituciones.map(x => x.id)).toEqual(r.datos.substituciones.map((x: { id: string }) => x.id));
    expect(tareas.familias.length).toBe(r.datos.familias.length);
    expect(tareas.liquidaciones.map(x => x.mes)).toEqual(r.datos.liquidaciones.map((x: { mes: string }) => x.mes));
    // Cifras del inicio: la cuenta COUNT del servidor = la regla sobre la semilla completa.
    expect(r.datos.cifras).toEqual(cifrasInscripcion(estadoInicial(), r.datos.ahora.fecha));
    expect(r.datos.cifras.inscripcions).toBeGreaterThan(0);
  });

  it('monitores: estado de acceso sin hashes ni códigos', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    const r = await t.pedir('GET', '/api/admin/monitors', undefined, { cookie: ck });
    const cred = (r.datos.estat as EstadoAee).credenciales;
    expect(cred.find(c => c.monitorId === 'm-quim')).toMatchObject({ pin: null, codigoActivacion: '•' });
    expect(cred.find(c => c.monitorId === 'm-aina')).toMatchObject({ pin: '•', codigoActivacion: null });
    expect(JSON.stringify(r.datos)).not.toMatch(/[0-9a-f]{64}/);
  });

  it('familias: contadores y totales de temporada; filtro de socios; pantallas de inscripciones y asistencia', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    const r = await t.pedir('GET', '/api/admin/familhes', undefined, { cookie: ck });
    expect(r.datos.cuentas.deute).toBeGreaterThan(0);
    expect(r.datos.resumen.previsto).toBeGreaterThan(r.datos.resumen.cobrado);
    expect(r.datos.ids.length).toBe(r.datos.alumnes.length);
    // Una sola página con toda la escuela, en el orden de las clases (I3 A… 6au; «Sense classa» al final).
    expect(r.datos.mas).toBe(false);
    expect(r.datos.ids.length).toBe(r.datos.total);
    const clases = (r.datos.alumnes as { clase: string }[]).map(a => a.clase);
    expect(clases).toEqual([...clases].sort(compararClases));
    expect(clases[0]).toBe('I3 A');
    expect(r.datos.grops).toEqual([...r.datos.grops].sort(compararClases));
    // Deuda por fila: la misma que la regla alumno por alumno.
    const est = r.datos.estat as EstadoAee;
    for (const a of r.datos.alumnes as { id: string; deuda: number }[]) expect(a.deuda).toBe(deudaVencida(est, a.id, r.datos.ahora));
    const socis = await t.pedir('GET', '/api/admin/familhes?socis=1', undefined, { cookie: ck });
    expect(socis.datos.total).toBe(r.datos.cuentas.socis);
    const ins = await t.pedir('GET', '/api/admin/inscripcions', undefined, { cookie: ck });
    expect((ins.datos.estat as EstadoAee).inscripciones.length).toBeGreaterThan(0);
    const as = await t.pedir('GET', '/api/admin/assistencia?mes=2026-11', undefined, { cookie: ck });
    expect((as.datos.estat as EstadoAee).asistencias.length).toBeGreaterThan(0);
  });
});

describe('ediciones con versión (sin pisar en silencio)', () => {
  it('marcar con la versión vista: la segunda edición con la misma versión → 409', async () => {
    const t = await montar();
    const ck = await t.entrar('aina.portet');
    const id = 'a-psico-dl|2026-11-23|p1';
    const mes = await t.pedir('GET', '/api/monitor/mes?mes=2026-11', undefined, { cookie: ck });
    const versio = mes.datos.versions[`s:${id}`];
    expect(typeof versio).toBe('number');
    const a = await t.pedir('POST', `/api/monitor/sessions/${enc(id)}/marcar`, { accio: 'substitut', substitutId: 'm-nuri', versio, inici: '16:30', fi: '17:45' }, { cookie: ck });
    expect(a.estado).toBe(200);
    expect(a.datos.sesion).toMatchObject({ monitorId: 'm-nuri', fin: '17:45' });
    expect(a.datos.versio).toBe(versio + 1);
    const b = await t.pedir('POST', `/api/monitor/sessions/${enc(id)}/marcar`, { accio: 'anullada', versio }, { cookie: ck });
    expect(b.estado).toBe(409);
    expect(t.sql(`SELECT tipus FROM sessions WHERE id = ?`, id)[0].tipus).not.toBe('Cancelada');
    expect((await t.pedir('POST', `/api/monitor/sessions/${enc(id)}/marcar`, { accio: 'normal', versio: a.datos.versio }, { cookie: ck })).estado).toBe(200);
  });

  it('liquidación: cambiar de estado con una versión vieja → 409', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    const l = await t.pedir('GET', '/api/admin/liquidacions?mes=2026-10', undefined, { cookie: ck });
    const [k, v] = Object.entries(l.datos.versions as Record<string, number>).find(([x]) => x.startsWith('l:'))!;
    const [monitorId] = k.slice(2).split('|');
    const r = await t.pedir('POST', '/api/admin/liquidacions/estat', { mes: '2026-10', monitorId, desti: 'Borrador', versio: v + 5 }, { cookie: ck });
    expect(r.estado).toBe(409);
  });
});

describe('rutas nuevas de la administración', () => {
  it('pago parcial idempotente por petición', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    const lst = await t.pedir('GET', '/api/admin/familhes?deute=1', undefined, { cookie: ck });
    const al = lst.datos.alumnes[0].id as string;
    const f = await t.pedir('GET', `/api/admin/familhes/${al}`, undefined, { cookie: ck });
    const k = f.datos.pendientes[0];
    const cuerpo = { concepte: k.id, import: 100, data: '2026-11-26', metode: 'Efectiu', peticio: 'parcial-proves-01' };
    expect((await t.pedir('POST', '/api/admin/cobraments', cuerpo, { cookie: ck })).estado).toBe(200);
    expect((await t.pedir('POST', '/api/admin/cobraments', cuerpo, { cookie: ck })).estado).toBe(200);
    expect(t.sql(`SELECT count(*) AS n FROM cobraments WHERE clau LIKE '%parcial-proves-01'`)[0].n).toBe(1);
    expect((await t.pedir('POST', '/api/admin/cobraments', { ...cuerpo, import: 200 }, { cookie: ck })).estado).toBe(422);
    expect((await t.pedir('POST', '/api/admin/cobraments', { ...cuerpo, peticio: 'parcial-proves-02', import: k.pendiente + 1 }, { cookie: ck })).estado).toBe(422);
  });

  it('eliminar alumno: solo sin historia (en toda la base)', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    const nou = await t.pedir('POST', '/api/admin/alumnes', { nom: 'Prova Exemple', classe: '2au B', nivell: '2au' }, { cookie: ck });
    expect(nou.estado).toBe(201);
    const id = nou.datos.alumno.id;
    const lst = await t.pedir('GET', '/api/admin/familhes?deute=1', undefined, { cookie: ck });
    expect((await t.pedir('POST', `/api/admin/alumnes/${lst.datos.alumnes[0].id}/eliminar`, {}, { cookie: ck })).estado).toBe(422);
    expect((await t.pedir('POST', `/api/admin/alumnes/${id}/eliminar`, {}, { cookie: ck })).estado).toBe(200);
    expect(t.sql(`SELECT count(*) AS n FROM alumnes WHERE id = ?`, id)[0].n).toBe(0);
    expect(t.sql(`SELECT accio FROM registre ORDER BY id DESC LIMIT 1`)[0].accio).toBe('Alumne eliminat');
  });

  it('los monitores no llegan a las rutas nuevas de la administración', async () => {
    const t = await montar();
    const ck = await t.entrar('aina.portet');
    for (const r of ['/api/admin/inscripcions', '/api/admin/assistencia?mes=2026-11']) expect((await t.pedir('GET', r, undefined, { cookie: ck })).estado).toBe(403);
    expect((await t.pedir('POST', '/api/admin/cobraments', {}, { cookie: ck })).estado).toBe(403);
  });
});

