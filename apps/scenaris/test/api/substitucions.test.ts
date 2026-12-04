import { describe, expect, it } from 'vitest';
import { abierta, historial, type EstadoEscenaris, type Participacion } from '@garona/reglas-escenarios';
import { cookieDe, montar } from './ayuda';

/*
 * Bajas temporales con sustituto (ADR 0013) contra la API real (D1 en memoria, semilla ficticia; «hoy» es el
 * 15/02/2027 del reloj de las pruebas). Cada permiso de tutor o responsable lo decide el servidor con el día
 * de la petición: el sustituto escribe, la titular de baja no (solo consulta) y al acabar, al revés.
 */

type M = Awaited<ReturnType<typeof montar>>;
const estado = async (m: M, cookie: string): Promise<EstadoEscenaris> => (await m.pedir('GET', '/api/estat', undefined, { cookie })).datos.estado;
const ultimo = (m: M) => m.sql(`SELECT actor_nom, accio, detall FROM registre ORDER BY id DESC LIMIT 1`)[0];
/** Una evaluación abierta de rúbrica de «Talhèr d’art» (responsable: Mèstra Aura, d-t4a) y su primer indicador. */
function deArte(s: EstadoEscenaris): { p: Participacion; ind: string } {
  const p = s.participaciones.find(x => x.responsables.includes('d-t4a') && abierta(x) && s.trimestres.find(t => t.id === x.trimestreId)?.modo === 'rubrica')!;
  return { p, ind: s.rubricas.find(r => r.id === p.rubricaId)!.indicadores[0].id };
}
const notas = (m: M, cookie: string, p: Participacion, ind: string, v: number) => m.pedir('POST', `/api/avaloracions/${p.id}/notes`, { canvis: { [ind]: v } }, { cookie });

describe('bajas temporales · API', () => {
  it('el sustituto evalúa y la titular no; la autoría queda guardada; al acabar la baja, al revés', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    const aura = await m.entrar('d-t4a');
    const elna = await m.entrar('d-m2');
    const { p, ind } = deArte(await estado(m, admin));
    expect((await m.pedir('POST', '/api/direccio/baixes', { titularId: 'd-t4a', substitutId: 'd-m2', inici: '2027-02-15' }, { cookie: aura })).estado).toBe(403);
    const alta = await m.pedir('POST', '/api/direccio/baixes', { titularId: 'd-t4a', substitutId: 'd-m2', inici: '2027-02-15', fiPrevista: '2027-03-15' }, { cookie: admin });
    expect(alta.estado).toBe(201);
    expect(m.sql(`SELECT titular_id, substitut_id, inici, fi_prevista, fi, creat_per, curs_id FROM substitucions`)).toEqual([
      { titular_id: 'd-t4a', substitut_id: 'd-m2', inici: '2027-02-15', fi_prevista: '2027-03-15', fi: null, creat_per: 'd-admin', curs_id: 'curs-2026' },
    ]);
    expect(ultimo(m)).toMatchObject({ accio: 'Baixa temporau', detall: expect.stringContaining('Mèstra Aura · substitut: Mèstra Elna') });
    // Nada guardado cambia de dueño.
    expect(m.sql(`SELECT tutor_id FROM classes WHERE id = 'c-4a'`)[0].tutor_id).toBe('d-t4a');
    // Solapada → la regla la rechaza (y la base también).
    expect((await m.pedir('POST', '/api/direccio/baixes', { titularId: 'd-t4a', substitutId: 'd-m1', inici: '2027-03-01' }, { cookie: admin })).estado).toBe(422);

    // La titular de baja: consulta (ve la evaluación) pero no escribe.
    expect((await estado(m, aura)).participaciones.some(x => x.id === p.id)).toBe(true);
    const no = await notas(m, aura, p, ind, 2);
    expect([no.estado, no.datos.missatge]).toEqual([422, expect.stringMatching(/responsables/)]);
    // El sustituto: ve el trabajo de la titular (también su tutoría) y lo hace como suyo.
    const sE = await estado(m, elna);
    expect(sE.sustituciones).toHaveLength(1);
    expect(sE.participaciones.some(x => x.id === p.id)).toBe(true);
    expect(sE.alumnos.filter(a => a.claseId === 'c-4a').every(a => sE.participaciones.some(x => x.alumnoId === a.id))).toBe(true);
    expect((await notas(m, elna, p, ind, 3)).estado).toBe(200);
    expect(m.sql(`SELECT avaluat_per, substitucio_de FROM participacions WHERE id = ?`, p.id)[0]).toEqual({ avaluat_per: 'd-m2', substitucio_de: 'd-t4a' });
    const leida = (await estado(m, admin)).participaciones.find(x => x.id === p.id)!;
    expect(leida).toMatchObject({ autorId: 'd-m2', sustituyeA: 'd-t4a', responsables: p.responsables });
    expect((await m.pedir('POST', `/api/avaloracions/${p.id}/barrar`, {}, { cookie: elna })).estado).toBe(200);
    expect(ultimo(m)).toMatchObject({ actor_nom: 'Mèstra Elna (substitucion de Mèstra Aura)', accio: 'Avaloracion barrada' });

    // Fin de la baja: vuelve todo a la titular; lo hecho se queda, firmado por el sustituto.
    const id = String(m.sql(`SELECT id FROM substitucions`)[0].id);
    expect((await m.pedir('POST', `/api/direccio/baixes/${id}/fi`, {}, { cookie: elna })).estado).toBe(403);
    expect((await m.pedir('POST', `/api/direccio/baixes/${id}/fi`, {}, { cookie: admin })).estado).toBe(200);
    expect(m.sql(`SELECT fi, acabat_per FROM substitucions`)[0]).toEqual({ fi: '2027-02-15', acabat_per: 'd-admin' });
    expect(ultimo(m)).toMatchObject({ accio: 'Fin dera baixa' });
    expect((await m.pedir('POST', `/api/direccio/baixes/${id}/fi`, {}, { cookie: admin })).estado).toBe(422);
    expect((await estado(m, aura)).participaciones.find(x => x.id === p.id)).toMatchObject({ estado: 'Acabada', autorId: 'd-m2', sustituyeA: 'd-t4a' });
    // La dirección la reabre: ahora escribe la titular y el sustituto ya no.
    expect((await m.pedir('POST', `/api/avaloracions/${p.id}/reobrir`, { excepcio: true, motiuExcepcio: 'Prova' }, { cookie: admin })).estado).toBe(200);
    expect((await notas(m, elna, p, ind, 2)).estado).toBe(422);
    expect((await notas(m, aura, p, ind, 4)).estado).toBe(200);
    expect(m.sql(`SELECT avaluat_per, substitucio_de FROM participacions WHERE id = ?`, p.id)[0]).toEqual({ avaluat_per: 'd-t4a', substitucio_de: null });
    // Las bajas no se borran.
    expect(() => m.sql(`DELETE FROM substitucions`)).toThrow(/s’esborren/);
  });

  it('tutoría: el sustituto registra elecciones de la clase; la titular de baja no; la fecha prevista la acaba sola', async () => {
    const m = await montar();
    m.sql(`UPDATE torns SET obert_alumnat = 1`);
    const admin = await m.entrar('d-admin');
    const aura = await m.entrar('d-t4a');
    const elna = await m.entrar('d-m2');
    expect((await m.pedir('POST', '/api/direccio/baixes', { titularId: 'd-t4a', substitutId: 'd-m2', inici: '2027-02-15', fiPrevista: '2027-02-16' }, { cookie: admin })).estado).toBe(201);
    const s = await estado(m, admin);
    const t = s.turnos.find(x => x.trimestreId === 't3')!;
    const esc = s.escenarios.find(e => e.activo && e.responsables['Cicle superior']?.length)!;
    const a = s.alumnos.find(x => x.claseId === 'c-4a' && !historial(s).some(h => h.alumnoId === x.id && h.escenarioId === esc.id))!;
    const pet = { alumneId: a.id, trimestreId: 't3', torn: t.numero, escenariId: esc.id };
    expect((await m.pedir('POST', '/api/eleccions', pet, { cookie: aura })).estado).toBe(422);
    expect((await m.pedir('POST', '/api/eleccions', pet, { cookie: elna })).estado).toBe(200);
    expect(m.sql(`SELECT autor_id, substitucio_de FROM eleccions WHERE alumne_id = ? AND trimestre_id = 't3' AND torn = ?`, a.id, t.numero)[0])
      .toEqual({ autor_id: 'd-m2', substitucio_de: 'd-t4a' });
    // El 17/02 la baja ya ha acabado (fin prevista el 16): la titular vuelve a ser la tutora.
    m.reloj.instante = '2027-02-17T09:00:00.000Z';
    const aura2 = await m.entrar('d-t4a');
    const elna2 = await m.entrar('d-m2');
    expect((await m.pedir('POST', '/api/eleccions/suprimir', { alumneId: a.id, trimestreId: 't3', torn: t.numero }, { cookie: elna2 })).estado).toBe(422);
    expect((await m.pedir('POST', '/api/eleccions/suprimir', { alumneId: a.id, trimestreId: 't3', torn: t.numero }, { cookie: aura2 })).estado).toBe(200);
  });

  it('sustituto nuevo (solo la administración): cuenta, código y baja en un paso; entra con el código y evalúa', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    const aura = await m.entrar('d-t4a');
    m.sql(`INSERT INTO docents (id, nom, usuari, rol) VALUES ('d-dir', 'Direccion 2 (demo)', 'direccio2.demo', 'direccio')`);
    const cuerpo = { titularId: 'd-t4a', nouSubstitut: { nom: 'Mèstra Nora', usuari: 'nora.demo' }, inici: '2027-02-15' };
    expect((await m.pedir('POST', '/api/direccio/baixes', cuerpo, { cookie: aura })).estado).toBe(403);
    expect((await m.pedir('POST', '/api/direccio/baixes', { ...cuerpo, nouSubstitut: { nom: 'X', usuari: 'aura.demo' } }, { cookie: admin })).estado).toBe(409);
    expect((await m.pedir('POST', '/api/direccio/baixes', { ...cuerpo, inici: '2027-02-31' }, { cookie: admin })).estado).toBe(422);
    expect(m.sql(`SELECT count(*) AS n FROM docents WHERE usuari = 'nora.demo'`)[0].n).toBe(0);
    const r = await m.pedir('POST', '/api/direccio/baixes', cuerpo, { cookie: admin });
    expect(r.estado).toBe(201);
    expect(r.datos.codi).toMatch(/^\d{6}$/);
    expect(m.sql(`SELECT nom, rol, actiu FROM docents WHERE id = ?`, r.datos.substitutId)[0]).toEqual({ nom: 'Mèstra Nora', rol: 'mestre', actiu: 1 });
    expect(m.sql(`SELECT substitut_id FROM substitucions`)[0].substitut_id).toBe(r.datos.substitutId);
    const act = await m.pedir('POST', '/api/acceso/activar', { usuari: 'nora.demo', codi: r.datos.codi, pin: '3691', pin2: '3691' });
    expect(act.estado).toBe(200);
    const nora = cookieDe(act);
    const s = await estado(m, nora);
    const { p, ind } = deArte(s);
    expect((await notas(m, nora, p, ind, 4)).estado).toBe(200);
    expect(m.sql(`SELECT avaluat_per, substitucio_de FROM participacions WHERE id = ?`, p.id)[0]).toEqual({ avaluat_per: r.datos.substitutId, substitucio_de: 'd-t4a' });
    // La dirección (no administración) solo elige entre cuentas existentes.
    const dir2 = await (async () => {
      const c = await m.pedir('POST', '/api/admin/docents/d-dir/codi', {}, { cookie: admin });
      return cookieDe(await m.pedir('POST', '/api/acceso/activar', { usuari: 'direccio2.demo', codi: c.datos.codi, pin: '3691', pin2: '3691' }));
    })();
    const otra = await m.pedir('POST', '/api/direccio/baixes', { titularId: 'd-t4b', nouSubstitut: { nom: 'Mèstre Pèir', usuari: 'peir.demo' }, inici: '2027-02-15' }, { cookie: dir2 });
    expect(otra.estado).toBe(403);
    expect((await m.pedir('POST', '/api/direccio/baixes', { titularId: 'd-t4b', substitutId: 'd-m1', inici: '2027-02-15' }, { cookie: dir2 })).estado).toBe(201);
    // No se da de baja la cuenta de quien sustituye.
    const baixaCompte = await m.pedir('POST', `/api/admin/docents/${r.datos.substitutId}/actiu`, { actiu: false }, { cookie: admin });
    expect([baixaCompte.estado, baixaCompte.datos.missatge]).toEqual([422, expect.stringMatching(/substitut de Mèstra Aura/)]);
  });
});
