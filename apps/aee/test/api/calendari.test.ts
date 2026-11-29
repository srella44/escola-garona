import { describe, expect, it } from 'vitest';
import { MAX_DOCUMENTO } from '@garona/reglas-aee';
import { montar } from './ayuda';

/* «Calendari escolar»: documento de la temporada y días no lectivos en bloque (datos ficticios). */

const bytes = (t: string) => Uint8Array.from(t, c => c.charCodeAt(0));
function b64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
const PDF = bytes('%PDF-1.4\n% calendari ficticiu\n08/12/26 Hesta (ficticia)\n%%EOF\n');
const pujar = (t: Awaited<ReturnType<typeof montar>>, ck: string, o: { nom?: string; mime?: string; b?: Uint8Array; temporadaId?: string } = {}) =>
  t.pedir('POST', '/api/admin/calendari/document', { temporadaId: o.temporadaId ?? 't-2627', nom: o.nom ?? 'calendari-ficticiu.pdf', mime: o.mime ?? 'application/pdf', contingut: b64(o.b ?? PDF) }, { cookie: ck });

describe('calendari escolar · documento', () => {
  it('sube, lo sirve solo a la administración y lo apunta en el registro', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    const r = await pujar(t, ck);
    expect(r.estado).toBe(201);
    const id = r.datos.documento.id;
    const g = await t.pedir('GET', `/api/admin/documents/${id}`, undefined, { cookie: ck });
    expect(g.estado).toBe(200);
    expect(g.cabeceras.get('Content-Type')).toBe('application/pdf');
    expect(g.cabeceras.get('X-Content-Type-Options')).toBe('nosniff');
    expect(g.cabeceras.get('Cache-Control')).toContain('no-store');
    expect(g.datos).toBe(String.fromCharCode(...PDF));
    expect(t.sql(`SELECT accio, actor_id, entitat, entitat_id FROM registre WHERE accio = 'Calendari escolar pujat'`))
      .toEqual([{ accio: 'Calendari escolar pujat', actor_id: 'm-admin', entitat: 'temporada', entitat_id: 't-2627' }]);
    const cal = await t.pedir('GET', '/api/admin/calendari', undefined, { cookie: ck });
    expect(cal.datos.documento).toMatchObject({ id, nom: 'calendari-ficticiu.pdf', mime: 'application/pdf', mida: PDF.length, pujatPer: expect.any(String) });
    expect(cal.datos.temporadaSel.id).toBe('t-2627');
    expect(cal.datos.noLectivosSel.map((n: { fecha: string }) => n.fecha)).toEqual(['2026-10-12', '2026-11-20']);
    expect((await t.pedir('GET', '/api/admin/inici', undefined, { cookie: ck })).datos.calendariPendent).toBe(false);

    // Un monitor no lo ve ni lo puede subir; sin sesión, 401.
    const mon = await t.entrar('aina.portet');
    expect((await t.pedir('GET', `/api/admin/documents/${id}`, undefined, { cookie: mon })).estado).toBe(403);
    expect((await t.pedir('GET', '/api/admin/calendari', undefined, { cookie: mon })).estado).toBe(403);
    expect((await pujar(t, mon)).estado).toBe(403);
    expect((await t.pedir('GET', `/api/admin/documents/${id}`)).estado).toBe(401);
    expect((await t.pedir('GET', '/api/admin/documents/inexistent', undefined, { cookie: ck })).estado).toBe(404);
  });

  it('uno actual por temporada; los anteriores se conservan', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    expect((await t.pedir('GET', '/api/admin/inici', undefined, { cookie: ck })).datos.calendariPendent).toBe(true);
    const a = await pujar(t, ck, { nom: 'v1.pdf' });
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    t.reloj.instante = '2026-11-26T17:00:00.000Z';
    const b = await pujar(t, ck, { nom: 'v2.png', mime: 'image/png', b: png });
    expect(b.estado).toBe(201);
    const cal = (await t.pedir('GET', '/api/admin/calendari', undefined, { cookie: ck })).datos;
    expect(cal.documento).toMatchObject({ id: b.datos.documento.id, nom: 'v2.png', actual: true });
    expect(cal.anteriores.map((d: { id: string }) => d.id)).toEqual([a.datos.documento.id]);
    expect(t.sql(`SELECT count(*) AS n FROM documents WHERE actual = 1`)[0].n).toBe(1);
    // El anterior sigue disponible.
    expect((await t.pedir('GET', `/api/admin/documents/${a.datos.documento.id}`, undefined, { cookie: ck })).estado).toBe(200);
  });

  it('límites: tipo, contenido, tamaño (1,9 MB) y temporada', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    expect((await pujar(t, ck, { mime: 'text/html', b: bytes('<script>alert(1)</script>') })).estado).toBe(422);
    expect((await pujar(t, ck, { mime: 'image/png', b: PDF })).estado).toBe(422);
    expect((await pujar(t, ck, { b: new Uint8Array() })).estado).toBe(422);
    expect((await pujar(t, ck, { temporadaId: 't-inexistent' })).estado).toBe(404);
    const gran = new Uint8Array(MAX_DOCUMENTO + 1);
    gran.set(PDF);
    expect((await pujar(t, ck, { b: gran })).estado).toBe(413);
    expect((await t.pedir('POST', '/api/admin/calendari/document', { temporadaId: 't-2627', nom: 'x.pdf', mime: 'application/pdf', contingut: '%%%' }, { cookie: ck })).estado).toBe(400);
    expect(t.sql(`SELECT count(*) AS n FROM documents`)[0].n).toBe(0);
    // Justo en el límite, sí.
    const justo = gran.subarray(0, MAX_DOCUMENTO);
    const r = await pujar(t, ck, { b: justo });
    expect(r.estado).toBe(201);
    expect(t.sql(`SELECT mida, length(contingut) AS l FROM documents`)[0]).toEqual({ mida: MAX_DOCUMENTO, l: MAX_DOCUMENTO });
  });
});

describe('calendari escolar · días no lectivos en bloque', () => {
  const canvis = [{ data: '2026-11-05', motiu: 'Vaga (proves)' }, { data: '2026-10-15', motiu: 'Vaga (proves)' }];

  it('previsualizar no guarda; cuenta anuladas y sin tocar (mes cerrado o a mano)', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    const antes = t.sql(`SELECT id, tipus, versio FROM sessions ORDER BY id`);
    const p = await t.pedir('POST', '/api/admin/non-lectius/previsualitzar', { canvis }, { cookie: ck });
    expect(p.estado).toBe(200);
    expect(p.datos.efecte).toEqual({ anadits: 2, tirats: 0, renomenats: 0, anullades: 3, restablides: 0, senseTocar: 5 });
    expect(t.sql(`SELECT id, tipus, versio FROM sessions ORDER BY id`)).toEqual(antes);
    expect(t.sql(`SELECT count(*) AS n FROM dies_non_lectius`)[0].n).toBe(2);
  });

  it('guardar en bloque aplica lo previsto, no toca meses cerrados y es idempotente', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    const octubre = t.sql(`SELECT id, tipus, versio, modificat FROM sessions WHERE data = '2026-10-15' ORDER BY id`);
    const r = await t.pedir('POST', '/api/admin/non-lectius/lot', { canvis }, { cookie: ck });
    expect(r.estado).toBe(200);
    expect(r.datos.efecte).toMatchObject({ anullades: 3, senseTocar: 5 });
    expect(t.sql(`SELECT tipus, manual, count(*) AS n FROM sessions WHERE data = '2026-11-05' AND automatica = 1 GROUP BY tipus, manual ORDER BY tipus`))
      .toEqual([{ tipus: 'Cancelada', manual: 0, n: 3 }, { tipus: 'Ordinària', manual: 1, n: 1 }]);
    expect(t.sql(`SELECT id, tipus, versio, modificat FROM sessions WHERE data = '2026-10-15' ORDER BY id`)).toEqual(octubre);
    expect(t.sql(`SELECT data, motiu FROM dies_non_lectius WHERE motiu = 'Vaga (proves)' ORDER BY data`)).toHaveLength(2);
    expect(t.sql(`SELECT count(*) AS n FROM registre WHERE accio = 'Dies non lectius'`)[0].n).toBe(1);
    // Repetir: nada cambia, sin registro nuevo.
    const n = t.sql(`SELECT count(*) AS n FROM registre`)[0].n;
    const r2 = await t.pedir('POST', '/api/admin/non-lectius/lot', { canvis }, { cookie: ck });
    expect(r2.estado).toBe(200);
    expect(r2.datos.aviso).toBe('Sense cambis.');
    expect(t.sql(`SELECT count(*) AS n FROM registre`)[0].n).toBe(n);
    const p = await t.pedir('POST', '/api/admin/non-lectius/previsualitzar', { canvis }, { cookie: ck });
    expect(p.datos.efecte).toEqual({ anadits: 0, tirats: 0, renomenats: 0, anullades: 0, restablides: 0, senseTocar: 0 });
  });

  it('eliminar un día: las sesiones anuladas por él vuelven; el de la semilla genera las que faltaban', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    const original = t.sql(`SELECT id, tipus, monitor_id, detall FROM sessions WHERE data = '2026-11-05' ORDER BY id`);
    await t.pedir('POST', '/api/admin/non-lectius/lot', { canvis: [canvis[0]] }, { cookie: ck });
    const e = await t.pedir('POST', '/api/admin/non-lectius/2026-11-05/eliminar', {}, { cookie: ck });
    expect(e.estado).toBe(200);
    expect(e.datos.efecte).toMatchObject({ tirats: 1, restablides: 3 });
    expect(t.sql(`SELECT id, tipus, monitor_id, detall FROM sessions WHERE data = '2026-11-05' ORDER BY id`)).toEqual(original);
    expect((await t.pedir('POST', '/api/admin/non-lectius/2026-11-05/eliminar', {}, { cookie: ck })).estado).toBe(422);
    // 2026-11-20 era no lectivo en la semilla: sin sesiones; al quitarlo, se generan.
    expect(t.sql(`SELECT count(*) AS n FROM sessions WHERE data = '2026-11-20'`)[0].n).toBe(0);
    expect((await t.pedir('POST', '/api/admin/non-lectius/2026-11-20/eliminar', {}, { cookie: ck })).estado).toBe(200);
    expect(t.sql(`SELECT count(*) AS n FROM sessions WHERE data = '2026-11-20' AND tipus = 'Ordinària'`)[0].n).toBeGreaterThan(0);
    expect(t.sql(`SELECT accio FROM registre WHERE accio = 'Dia non lectiu tirat'`)).toHaveLength(2);
  });

  it('valida la entrada y solo deja a la administración', async () => {
    const t = await montar();
    const ck = await t.entrar('admin.demo');
    for (const c of [[], [{ data: '2026-11-07', motiu: 'x' }], [{ data: 'ahir', motiu: 'x' }], [{ data: '2026-11-09', motiu: 3 }], 'x']) {
      expect([400, 422]).toContain((await t.pedir('POST', '/api/admin/non-lectius/lot', { canvis: c }, { cookie: ck })).estado);
    }
    const mon = await t.entrar('aina.portet');
    expect((await t.pedir('POST', '/api/admin/non-lectius/lot', { canvis }, { cookie: mon })).estado).toBe(403);
    expect((await t.pedir('POST', '/api/admin/non-lectius/previsualitzar', { canvis }, { cookie: mon })).estado).toBe(403);
    expect((await t.pedir('POST', '/api/admin/non-lectius/2026-11-20/eliminar', {}, { cookie: mon })).estado).toBe(403);
  });
});
