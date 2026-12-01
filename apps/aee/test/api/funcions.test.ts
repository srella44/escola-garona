import { describe, expect, it } from 'vitest';
import { historialAsistenciaAlumno, informeAsistencia, preverEdicionInscripcion, type EstadoAee } from '@garona/reglas-aee';
import { montar } from './ayuda';

/*
 * Funciones nuevas (antes de enero y siguientes): ficha del alumno, «Copiar IBAN», documentos de
 * pago con IBAN, modificar inscripciones, importación, exportaciones CSV, historial e informe de
 * asistencia y «Nau cors». Siempre: validación en el servidor, permisos y registro.
 */
type T = Awaited<ReturnType<typeof montar>>;
const registro = (t: T, accio: string) => t.sql(`SELECT actor_nom, accio, entitat, entitat_id, detall FROM registre WHERE accio = ? ORDER BY id`, accio) as { detall: string; entitat_id: string; actor_nom: string }[];

describe('ficha del alumno', () => {
  it('editar: guarda, deja el antes y el después en el registro; unicidad; solo administración', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const r = await t.pedir('POST', '/api/admin/alumnes/al-01', { nom: 'Arnau Exemple Corregit', classe: '1èr B', nivell: '1èr', estat: 'Actiu' }, { cookie: adm });
    expect(r.estado).toBe(200);
    expect(t.sql(`SELECT nom, classe, nivell, clau_nom FROM alumnes WHERE id = 'al-01'`)[0]).toMatchObject({ nom: 'Arnau Exemple Corregit', classe: '1èr B', clau_nom: 'arnau exemple corregit|1er b' });
    const e = registro(t, 'Ficha d’alumne modificada');
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ entitat_id: 'al-01' });
    expect(e[0].detall).toContain('grop: I3 A → 1èr B');
    // El mismo nombre y grupo que otro alumno: la regla lo rechaza (y D1 también, por `clau_nom`).
    const otro = t.sql(`SELECT nom, classe FROM alumnes WHERE id = 'al-02'`)[0] as { nom: string; classe: string };
    expect((await t.pedir('POST', '/api/admin/alumnes/al-01', { nom: otro.nom, classe: otro.classe, nivell: '', estat: 'Actiu' }, { cookie: adm })).estado).toBe(422);
    expect((await t.pedir('POST', '/api/admin/alumnes/al-01', { nom: 'X', classe: '1èr A', nivell: '', estat: 'Archivat' }, { cookie: adm })).estado).toBe(400);
    expect((await t.pedir('POST', '/api/admin/alumnes/no-hi-es', { nom: 'X Y', classe: '1èr A', nivell: '', estat: 'Actiu' }, { cookie: adm })).estado).toBe(404);
    const mon = await t.entrar('aina.portet');
    expect((await t.pedir('POST', '/api/admin/alumnes/al-01', { nom: 'X Y', classe: '1èr A', nivell: '', estat: 'Actiu' }, { cookie: mon })).estado).toBe(403);
  });

  it('historial: asistencia por actividad y pruebas en la ficha (calculado con las reglas sobre la instantánea)', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const id = String((t.sql(`SELECT alumne_id FROM assistencia WHERE estat = 'PRESENT' LIMIT 1`)[0] as { alumne_id: string }).alumne_id);
    const f = await t.pedir('GET', `/api/admin/familhes/${id}`, undefined, { cookie: adm });
    const s = f.datos.estat as EstadoAee;
    const h = historialAsistenciaAlumno(s, id);
    const total = Number((t.sql(`SELECT count(*) AS n FROM assistencia WHERE alumne_id = ? AND estat <> 'Pendent'`, id)[0] as { n: number }).n);
    expect(h.reduce((x, a) => x + a.presentes + a.ausentes, 0)).toBe(total);
    // Solo sus listas: ninguna asistencia de otros alumnos en la instantánea.
    expect(s.asistencias.every(a => a.alumnoId === id)).toBe(true);
    const p = await t.pedir('GET', '/api/admin/familhes/al-28', undefined, { cookie: adm });
    expect((p.datos.estat as EstadoAee).pruebas.map(x => x.actividadId)).toEqual(['a-psico-dl']);
  });
});

describe('IBAN para pagar', () => {
  it('«Copiar IBAN» queda en el registro; los IBAN del resumen del mes solo para la administración y en el registro', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    expect((await t.pedir('POST', '/api/admin/monitors/m-aina/iban/copiat', {}, { cookie: adm })).estado).toBe(200);
    expect(registro(t, 'IBAN copiat')).toMatchObject([{ detall: 'Aina Portet', entitat_id: 'm-aina' }]);
    expect((await t.pedir('POST', '/api/admin/monitors/m-quim/iban/copiat', {}, { cookie: adm })).estado).toBe(422);
    const r = await t.pedir('POST', '/api/admin/liquidacions/ibans', { mes: '2026-10' }, { cookie: adm });
    expect(r.estado).toBe(200);
    expect(r.datos.ibanes['m-aina']).toBe('ES0000000000000000000001');
    expect(Object.keys(r.datos.ibanes).length).toBeGreaterThan(1);
    expect(registro(t, 'IBAN consultat (resum de transferéncies)')[0].detall).toMatch(/^octobre 2026 · \d+ monitor\(s\)$/);
    const una = await t.pedir('POST', '/api/admin/liquidacions/ibans', { mes: '2026-10', monitors: ['m-jep'] }, { cookie: adm });
    expect(Object.keys(una.datos.ibanes)).toEqual(['m-jep']);
    const mon = await t.entrar('pau.arjo'); // administración + monitor: también puede
    expect((await t.pedir('POST', '/api/admin/liquidacions/ibans', { mes: '2026-10' }, { cookie: mon })).estado).toBe(200);
    const aina = await t.entrar('aina.portet');
    expect((await t.pedir('POST', '/api/admin/liquidacions/ibans', { mes: '2026-10' }, { cookie: aina })).estado).toBe(403);
    expect((await t.pedir('POST', '/api/admin/monitors/m-aina/iban/copiat', {}, { cookie: aina })).estado).toBe(403);
    // La pantalla de pagos trae la identidad de la AEE para la cabecera de los documentos.
    t.sql(`INSERT INTO parametres (clau, valor) VALUES ('aee.entitat_nif', 'G00000000')`);
    const liq = await t.pedir('GET', '/api/admin/liquidacions?mes=2026-10', undefined, { cookie: adm });
    expect(liq.datos.entitat).toEqual({ nombre: 'AEE Escòla Garona', nif: 'G00000000', direccion: '' });
  });
});

describe('modificar una inscripción', () => {
  it('previsión en el cliente = lo que hace el servidor; los cargos con pagos no se tocan', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const ins = t.sql(`SELECT id, inici, fi FROM inscripcions WHERE alumne_id = 'al-10' AND activitat_id = 'a-psico-dl'`)[0] as { id: string; inici: string; fi: string };
    const antes = t.sql(`SELECT c.id, c.periode, c.import, (SELECT coalesce(sum(k.import), 0) FROM cobraments k WHERE k.concepte_id = c.id AND k.anullat = 0) AS pagat
      FROM conceptes c WHERE c.inscripcio_id = ? AND c.anullat = 0`, ins.id) as { id: string; periode: string; import: number; pagat: number }[];
    const f = await t.pedir('GET', '/api/admin/familhes/al-10', undefined, { cookie: adm });
    const d = { inicio: ins.inici, fin: '2027-02-28', frecuencia: 'Mensuau' as const, importe: 1100, exento: false, motivo: 'Tarifa adaptada (proves)' };
    const pre = preverEdicionInscripcion(f.datos.estat as EstadoAee, ins.id, d, f.datos.ahora);
    if (!pre.ok) throw new Error(pre.mensaje);
    const r = await t.pedir('POST', `/api/admin/inscripcions/${ins.id}/editar`, { inici: d.inicio, fi: d.fin, frequencia: 'Mensuau', import: 1100, exempt: false, motiu: d.motivo }, { cookie: adm });
    expect(r.estado).toBe(200);
    const despues = t.sql(`SELECT id, periode, import, anullat FROM conceptes WHERE inscripcio_id = ?`, ins.id) as { id: string; periode: string; import: number; anullat: number }[];
    for (const c of antes.filter(x => x.pagat > 0)) expect(despues.find(x => x.id === c.id)).toMatchObject({ import: c.import, anullat: 0 });
    expect(despues.filter(x => x.anullat === 0 && x.import === 1100).map(x => x.periode).sort()).toEqual(pre.plan.actualizar.map(x => x.periodo).sort());
    expect(despues.filter(x => x.anullat === 1).map(x => x.id).sort()).toEqual(pre.plan.anular.map(x => x.conceptoId).sort());
    expect(t.sql(`SELECT fi, import, motiu FROM inscripcions WHERE id = ?`, ins.id)[0]).toMatchObject({ fi: '2027-02-28', import: 1100 });
    expect(registro(t, 'Inscripcion modificada')).toHaveLength(1);
    // Fuera de la temporada o sin motivo con tarifa adaptada: la regla lo rechaza.
    expect((await t.pedir('POST', `/api/admin/inscripcions/${ins.id}/editar`, { inici: '2026-01-01', fi: d.fin, frequencia: 'Mensuau', exempt: false, motiu: '' }, { cookie: adm })).estado).toBe(422);
    expect((await t.pedir('POST', `/api/admin/inscripcions/${ins.id}/editar`, { inici: d.inicio, fi: d.fin, frequencia: 'Mensuau', import: 900, exempt: false, motiu: '' }, { cookie: adm })).estado).toBe(422);
    const aina = await t.entrar('aina.portet');
    expect((await t.pedir('POST', `/api/admin/inscripcions/${ins.id}/editar`, { inici: d.inicio, fi: d.fin, frequencia: 'Mensuau', exempt: false, motiu: '' }, { cookie: aina })).estado).toBe(403);
  });
});

describe('importación de alumnado', () => {
  const files = [
    { nom: 'Nina Provatèra', classe: '3au B', nivell: '3au', activitat: 'Escacs' },
    { nom: 'Leo Inventat', classe: '4au A', nivell: '4au', activitat: '' },
    { nom: 'leo inventat', classe: '4AU a', nivell: '', activitat: '' },
    { nom: 'Arnau Exemple', classe: 'I3 A', nivell: 'I3', activitat: '' },
    { nom: '', classe: '1èr A', nivell: '', activitat: '' },
  ];
  it('vista previa con duplicados de la base y del fichero; importar en un lote, idempotente', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const p = await t.pedir('POST', '/api/admin/importacio/previsualitzar', { files, inscriureDes: '2026-12-01' }, { cookie: adm });
    expect(p.estado).toBe(200);
    expect(p.datos.files.map((x: { estado: string }) => x.estado)).toEqual(['crear', 'crear', 'repetit', 'existent', 'error']);
    const n0 = Number((t.sql(`SELECT count(*) AS n FROM alumnes`)[0] as { n: number }).n);
    const cuerpo = { peticio: 'proves-importacio-1', files, inscriureDes: '2026-12-01' };
    const r = await t.pedir('POST', '/api/admin/importacio', cuerpo, { cookie: adm });
    expect(r.estado).toBe(201);
    expect(r.datos.creats).toBe(2);
    expect(Number((t.sql(`SELECT count(*) AS n FROM alumnes`)[0] as { n: number }).n)).toBe(n0 + 2);
    const nina = t.sql(`SELECT id, clau_peticio FROM alumnes WHERE nom = 'Nina Provatèra'`)[0] as { id: string; clau_peticio: string };
    expect(nina.clau_peticio).toBe('imp:proves-importacio-1:1');
    expect(t.sql(`SELECT activitat_id, inici, clau_peticio FROM inscripcions WHERE alumne_id = ?`, nina.id)).toEqual([{ activitat_id: 'a-escacs', inici: '2026-12-01', clau_peticio: 'imp:proves-importacio-1:1' }]);
    expect(registro(t, 'Importacion d’alumnes')).toHaveLength(1);
    // Repetir la petición (doble clic, reintento): nada nuevo.
    const r2 = await t.pedir('POST', '/api/admin/importacio', cuerpo, { cookie: adm });
    expect(r2.datos).toMatchObject({ ok: true, repetida: true });
    expect(Number((t.sql(`SELECT count(*) AS n FROM alumnes`)[0] as { n: number }).n)).toBe(n0 + 2);
    // Otra petición con lo mismo: ya existen → nada que importar.
    expect((await t.pedir('POST', '/api/admin/importacio', { ...cuerpo, peticio: 'proves-importacio-2', inscriureDes: null }, { cookie: adm })).estado).toBe(422);
    const aina = await t.entrar('aina.portet');
    expect((await t.pedir('POST', '/api/admin/importacio/previsualitzar', { files }, { cookie: aina })).estado).toBe(403);
    expect((await t.pedir('POST', '/api/admin/importacio', { peticio: 'x', files }, { cookie: adm })).estado).toBe(400);
  });
});

describe('exportaciones CSV e informe de asistencia', () => {
  it('cada CSV con BOM y «;», sin IBAN, filtrado y en el registro; solo administración', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const rutas = [
      '/api/admin/exportar/assistencia.csv?desde=2026-11&fins=2026-11&activitat=a-escacs',
      '/api/admin/exportar/sessions.csv?desde=2026-11-01&fins=2026-11-30',
      '/api/admin/exportar/activitats.csv', '/api/admin/exportar/monitors.csv',
      '/api/admin/exportar/liquidacions.csv?desde=2026-10&fins=2026-11',
      '/api/admin/exportar/registre.csv?desde=2026-11-01&fins=2026-11-30',
    ];
    for (const r of rutas) {
      const x = await t.pedir('GET', r, undefined, { cookie: adm });
      expect(x.estado, r).toBe(200);
      expect(x.cabeceras.get('Content-Type')).toMatch(/text\/csv/);
      expect(x.cabeceras.get('Content-Disposition')).toMatch(/attachment; filename=".+\.csv"/);
      expect(x.datos.split('\r\n')[0]).toContain(';'); // (el BOM lo quita `text()`; lo comprueban las pruebas de las reglas)
      expect(x.datos).not.toMatch(/ES\d{2}\s?\d{4}/);
    }
    const asis = (await t.pedir('GET', rutas[0], undefined, { cookie: adm })).datos as string;
    expect(asis.split('\r\n').slice(1).every(l => l.includes(';Escacs;'))).toBe(true);
    expect(registro(t, 'Exportacion CSV').length).toBe(rutas.length + 1);
    expect((await t.pedir('GET', '/api/admin/exportar/sessions.csv?desde=2026-01-01&fins=2027-06-30', undefined, { cookie: adm })).estado).toBe(400);
    expect((await t.pedir('GET', '/api/admin/exportar/res.csv', undefined, { cookie: adm })).estado).toBe(404);
    const aina = await t.entrar('aina.portet');
    expect((await t.pedir('GET', '/api/admin/exportar/monitors.csv', undefined, { cookie: aina })).estado).toBe(403);
  });

  it('informe de asistencia de varios meses y una actividad', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const r = await t.pedir('GET', '/api/admin/assistencia?desde=2026-10&fins=2026-11&activitat=a-teatre', undefined, { cookie: adm });
    expect(r.estado).toBe(200);
    const s = r.datos.estat as EstadoAee;
    expect(s.sesiones.every(x => x.actividadId === 'a-teatre' && x.fecha >= '2026-10-01' && x.fecha <= '2026-11-30')).toBe(true);
    const inf = informeAsistencia(s, { desde: '2026-10', hasta: '2026-11', actividadId: 'a-teatre' }, r.datos.ahora);
    const n = Number((t.sql(`SELECT count(*) AS n FROM assistencia a JOIN sessions s ON s.id = a.sessio_id WHERE s.activitat_id = 'a-teatre' AND a.estat = 'PRESENT'`)[0] as { n: number }).n);
    expect(inf.presentes).toBe(n);
    expect((await t.pedir('GET', '/api/admin/assistencia?desde=2026-01&fins=2027-06', undefined, { cookie: adm })).estado).toBe(400);
    // Compatibilidad: ?mes= sigue valiendo.
    expect((await t.pedir('GET', '/api/admin/assistencia?mes=2026-11', undefined, { cookie: adm })).datos.mes).toBe('2026-11');
  });
});

describe('«Nau cors»', () => {
  it('preparar sin tocar la activa, guardar el plan, calendario aparte y activar en un lote', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const foto = () => JSON.stringify([t.sql(`SELECT * FROM activitats ORDER BY id`), t.sql(`SELECT * FROM assignacions ORDER BY id`), t.sql(`SELECT * FROM tarifes ORDER BY id`),
      t.sql(`SELECT id, estat, config FROM temporades WHERE estat = 'Activa'`)]);
    const antes = foto();
    // Fechas que se solapan con la activa: rechazadas.
    expect((await t.pedir('POST', '/api/admin/nau-cors', { nom: 'Cors 2027/28', inici: '2027-06-01', fi: '2028-06-20' }, { cookie: adm })).estado).toBe(422);
    const c = await t.pedir('POST', '/api/admin/nau-cors', { nom: 'Cors 2027/28', inici: '2027-09-13', fi: '2028-06-20' }, { cookie: adm });
    expect(c.estado).toBe(201);
    const id = c.datos.id as string;
    expect((await t.pedir('POST', '/api/admin/nau-cors', { nom: 'Cors 2028/29', inici: '2028-09-11', fi: '2029-06-20' }, { cookie: adm })).estado).toBe(409);
    const v = await t.pedir('GET', '/api/admin/nau-cors', undefined, { cookie: adm });
    const plan = v.datos.preparada.plan;
    expect(v.datos.preparada.error).toBeNull();
    // Cambios: Teatre no sigue; Escacs con tarifa nueva; cuota nueva.
    plan.actividades = plan.actividades.map((a: { actividadId: string }) => (a.actividadId === 'a-teatre' ? { ...a, mantener: false, asignaciones: [] }
      : a.actividadId === 'a-escacs' ? { ...a, tarifas: { Mensuau: 1400, Annau: 11000 } } : a));
    plan.config.cuotaSocio = 3500;
    expect((await t.pedir('POST', `/api/admin/nau-cors/${id}`, { pla: { ...plan, config: { ...plan.config, packIncluye: ['a-teatre'] } } }, { cookie: adm })).estado).toBe(422);
    expect((await t.pedir('POST', `/api/admin/nau-cors/${id}`, { pla: plan }, { cookie: adm })).estado).toBe(200);
    // Calendario de la nueva: días no lectivos en sus fechas (no tocan nada de la activa).
    const nl = await t.pedir('POST', '/api/admin/non-lectius/lot', { canvis: [{ data: '2027-10-12', motiu: 'Hèsta (proves)' }] }, { cookie: adm });
    expect(nl.estado).toBe(200);
    expect(foto()).toBe(antes);
    const v2 = await t.pedir('GET', '/api/admin/nau-cors', undefined, { cookie: adm });
    expect(v2.datos.preparada.calendari).toEqual({ nonLectius: 1, document: null });
    expect(v2.datos.preparada.resumen.acaban).toEqual(['a-teatre']);
    // Activar: solo administración.
    const aina = await t.entrar('aina.portet');
    expect((await t.pedir('POST', `/api/admin/nau-cors/${id}/activar`, {}, { cookie: aina })).estado).toBe(403);
    const a = await t.pedir('POST', `/api/admin/nau-cors/${id}/activar`, {}, { cookie: adm });
    expect(a.estado).toBe(200);
    expect(t.sql(`SELECT id, estat FROM temporades ORDER BY inici`)).toEqual([{ id: 't-2627', estat: 'Arxivada' }, { id, estat: 'Activa' }]);
    expect(JSON.parse(String((t.sql(`SELECT config FROM temporades WHERE id = ?`, id)[0] as { config: string }).config)).cuotaSocio).toBe(3500);
    expect(t.sql(`SELECT estat FROM activitats WHERE id = 'a-teatre'`)[0]).toEqual({ estat: 'Inactiva' });
    expect(t.sql(`SELECT fins FROM assignacions WHERE id = 'as-4'`)[0]).toEqual({ fins: '2027-06-22' });
    expect(t.sql(`SELECT frequencia, import FROM tarifes WHERE temporada_id = ? AND activitat_id = 'a-escacs' ORDER BY frequencia`, id)).toEqual([
      { frequencia: 'Annau', import: 11000 }, { frequencia: 'Mensuau', import: 1400 }]);
    expect(t.sql(`SELECT count(*) AS n FROM preparacio_temporada`)[0]).toEqual({ n: 0 });
    expect(registro(t, 'Temporada activada')).toHaveLength(1);
    // Lo económico de la temporada cerrada sigue con ella.
    expect(Number((t.sql(`SELECT count(*) AS n FROM inscripcions WHERE temporada_id = 't-2627'`)[0] as { n: number }).n)).toBeGreaterThan(10);
    const fam = await t.pedir('GET', '/api/admin/inscripcions', undefined, { cookie: adm });
    expect((fam.datos.estat as EstadoAee).inscripciones).toEqual([]);
    expect((await t.pedir('POST', `/api/admin/nau-cors/${id}/activar`, {}, { cookie: adm })).estado).toBe(404);
  });
});
