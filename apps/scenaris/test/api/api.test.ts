import { describe, expect, it } from 'vitest';
import { historial, type EstadoEscenaris } from '@garona/reglas-escenarios';
import { manejar } from '../../functions/_lib/app';
import { cookieDe, montar, ORIGEN, PIN_DEMO, sumarMin } from './ayuda';

/* API de Scenaris de punta a punta en el mismo proceso: acceso, permisos, elecciones con cupos, web del
 * alumnado, rúbrica, texto compartido con conflicto, informes y registro. Datos ficticios. */

const estado = async (m: Awaited<ReturnType<typeof montar>>, cookie: string): Promise<EstadoEscenaris> => {
  const r = await m.pedir('GET', '/api/estat', undefined, { cookie });
  expect(r.estado).toBe(200);
  return r.datos.estado;
};
/** Alumnos de una clase que aún no han hecho el escenario. */
const candidatos = (s: EstadoEscenaris, claseId: string, escenarioId: string) =>
  s.alumnos.filter(a => a.claseId === claseId && !historial(s).some(p => p.alumnoId === a.id && p.escenarioId === escenarioId));

describe('arranque y cabeceras', () => {
  it('sin secretos la API no hace nada (500 genérico)', async () => {
    const m = await montar({ sembrar: false });
    const res = await manejar(new Request(`${ORIGEN}/api/acceso/sessio`), { ESCOLA: m.db, PIN_PEBRE: '', IP_CLAU: 'x' });
    expect(res.status).toBe(500);
  });
  it('respuestas sin caché, nosniff y CSP; 404 para rutas inexistentes', async () => {
    const m = await montar();
    const r = await m.pedir('GET', '/api/acceso/sessio');
    expect(r.datos).toEqual({ usuari: null });
    expect(r.cabeceras.get('Cache-Control')).toBe('no-store');
    expect(r.cabeceras.get('X-Content-Type-Options')).toBe('nosniff');
    expect((await m.pedir('GET', '/api/no-existe')).estado).toBe(404);
    expect((await m.pedir('POST', '/api/acceso/arrencada', {})).estado).toBe(404);
  });
});

describe('acceso del profesorado', () => {
  it('PIN correcto: cookie __Host HttpOnly; mismo error con usuario inexistente; CSRF y Origin', async () => {
    const m = await montar();
    const ok = await m.pedir('POST', '/api/acceso/entrar', { usuari: 'aura.demo', pin: PIN_DEMO });
    expect(ok.estado).toBe(200);
    expect(ok.cabeceras.get('Set-Cookie')).toMatch(/^__Host-scenaris=[^;]+; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=\d+$/);
    expect(ok.datos.usuari).toMatchObject({ id: 'd-t4a', rol: 'mestre' });
    const mal = await m.pedir('POST', '/api/acceso/entrar', { usuari: 'aura.demo', pin: '9999' });
    const nadie = await m.pedir('POST', '/api/acceso/entrar', { usuari: 'nadie.demo', pin: '9999' });
    expect([mal.estado, nadie.estado]).toEqual([401, 401]);
    expect(mal.datos.missatge).toBe(nadie.datos.missatge);
    expect((await m.pedir('POST', '/api/acceso/entrar', { usuari: 'aura.demo', pin: PIN_DEMO }, { csrf: false })).estado).toBe(403);
    expect((await m.pedir('POST', '/api/acceso/entrar', { usuari: 'aura.demo', pin: PIN_DEMO }, { origen: 'https://otra.test' })).estado).toBe(403);
    const sesion = await m.pedir('GET', '/api/acceso/sessio', undefined, { cookie: cookieDe(ok) });
    expect(sesion.datos.usuari.id).toBe('d-t4a');
  });

  it('bloqueos crecientes: pausa al 3.er fallo (también con usuario inexistente); la administración desbloquea', async () => {
    const m = await montar();
    for (let i = 0; i < 2; i++) expect((await m.pedir('POST', '/api/acceso/entrar', { usuari: 'bort.demo', pin: '0000' })).estado).toBe(401);
    expect((await m.pedir('POST', '/api/acceso/entrar', { usuari: 'bort.demo', pin: '0000' })).estado).toBe(401);
    const pausa = await m.pedir('POST', '/api/acceso/entrar', { usuari: 'bort.demo', pin: PIN_DEMO });
    expect(pausa.estado).toBe(429);
    for (let i = 0; i < 3; i++) await m.pedir('POST', '/api/acceso/entrar', { usuari: 'fantasma.demo', pin: '0000' }, { ip: '198.51.100.9' });
    const f = await m.pedir('POST', '/api/acceso/entrar', { usuari: 'fantasma.demo', pin: '0000' }, { ip: '198.51.100.9' });
    expect([f.estado, f.datos.missatge]).toEqual([429, pausa.datos.missatge]);
    // Pasado el minuto vuelve a poder entrar.
    m.reloj.instante = sumarMin(m.reloj.instante, 2);
    expect((await m.pedir('POST', '/api/acceso/entrar', { usuari: 'bort.demo', pin: PIN_DEMO })).estado).toBe(200);
    // Desbloqueo de la administración (solo rol admin).
    for (let i = 0; i < 3; i++) await m.pedir('POST', '/api/acceso/entrar', { usuari: 'elna.demo', pin: '0000' }, { ip: '198.51.100.10' });
    const admin = await m.entrar('d-admin');
    const tutor = await m.entrar('d-t4a');
    expect((await m.pedir('POST', '/api/admin/docents/d-m2/desblocar', {}, { cookie: tutor })).estado).toBe(403);
    expect((await m.pedir('POST', '/api/admin/docents/d-m2/desblocar', {}, { cookie: admin })).estado).toBe(200);
    expect((await m.pedir('POST', '/api/acceso/entrar', { usuari: 'elna.demo', pin: PIN_DEMO })).estado).toBe(200);
    expect(m.sql(`SELECT count(*) AS n FROM registre WHERE accio = 'Compde desblocat'`)[0].n).toBe(1);
  });

  it('alta de docente, código de activación de un solo uso y PIN nuevo', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    const alta = await m.pedir('POST', '/api/admin/docents', { nom: 'Mèstra Nova (demo)', usuari: 'nova.demo', rol: 'mestre' }, { cookie: admin });
    expect(alta.estado).toBe(200);
    const codi = await m.pedir('POST', `/api/admin/docents/${alta.datos.id}/codi`, {}, { cookie: admin });
    expect(codi.datos.codi).toMatch(/^\d{6}$/);
    expect((await m.pedir('POST', '/api/acceso/activar', { usuari: 'nova.demo', codi: '000000', pin: '3691', pin2: '3691' })).estado).toBe(401);
    expect((await m.pedir('POST', '/api/acceso/activar', { usuari: 'nova.demo', codi: codi.datos.codi, pin: '1111', pin2: '1111' })).estado).toBe(422);
    const act = await m.pedir('POST', '/api/acceso/activar', { usuari: 'nova.demo', codi: codi.datos.codi, pin: '3691', pin2: '3691' });
    expect(act.estado).toBe(200);
    expect((await m.pedir('POST', '/api/acceso/activar', { usuari: 'nova.demo', codi: codi.datos.codi, pin: '3692', pin2: '3692' })).estado).toBe(401);
    expect((await m.pedir('POST', '/api/acceso/entrar', { usuari: 'nova.demo', pin: '3691' })).estado).toBe(200);
    const lista = await m.pedir('GET', '/api/admin/docents', undefined, { cookie: admin });
    expect(lista.datos.docents.find((d: { usuari: string }) => d.usuari === 'nova.demo').acces).toBe('actiu');
  });
});

describe('estado visible por rol', () => {
  it('la dirección ve todo y los usuarios escolares; un docente, solo su alumnado y sin usuarios', async () => {
    const m = await montar();
    const dir = await estado(m, await m.entrar('d-admin'));
    const m2 = await estado(m, await m.entrar('d-m2'));
    expect(dir.alumnos.every(a => a.usuario)).toBe(true);
    expect(m2.alumnos.some(a => a.usuario)).toBe(false);
    expect(m2.participaciones.length).toBeGreaterThan(0);
    expect(m2.participaciones.length).toBeLessThan(dir.participaciones.length);
    const visibles = new Set(m2.participaciones.filter(p => p.responsables.includes('d-m2')).map(p => p.alumnoId));
    expect(m2.participaciones.every(p => visibles.has(p.alumnoId))).toBe(true);
    expect(m2.registro).toEqual([]);
    expect(dir.registro.length).toBeGreaterThan(0);
    // Histórico del curso anterior para «JA REALIZAT»; elecciones de todo el curso para los cupos.
    expect(dir.historico.length).toBeGreaterThan(0);
    expect(m2.elecciones.length).toBe(dir.elecciones.length);
    expect((await m.pedir('GET', '/api/estat')).estado).toBe(401);
  });
});

describe('elecciones: cupo, 4.ª, 5.ª y carreras', () => {
  it('3 → COMPLÈT → 4.ª del tutor → 5.ª solo dirección con motivo; nadie repite; otra clase no', async () => {
    const m = await montar();
    m.sql(`UPDATE torns SET obert_alumnat = 1`); // el profesorado solo registra con el turno abierto
    const tutor = await m.entrar('d-t4a');
    const admin = await m.entrar('d-admin');
    const s = await estado(m, admin);
    const esc = s.escenarios.find(e => candidatos(s, 'c-4a', e.id).length >= 5)!.id;
    const [a1, a2, a3, a4, a5] = candidatos(s, 'c-4a', esc);
    const elegir = (a: string, cookie: string, extra = {}) => m.pedir('POST', '/api/eleccions', { alumneId: a, trimestreId: 't3', torn: 1, escenariId: esc, ...extra }, { cookie });
    for (const a of [a1, a2, a3]) expect((await elegir(a.id, tutor)).estado).toBe(200);
    const complet = await elegir(a4.id, tutor);
    expect([complet.estado, complet.datos.missatge]).toEqual([422, expect.stringMatching(/COMPLÈT/)]);
    expect((await elegir(a4.id, tutor, { excepcional: true })).datos).toEqual({ ok: true, tipo: 'cuarta' });
    expect((await elegir(a5.id, tutor, { excepcional: true })).estado).toBe(422);
    expect((await elegir(a5.id, admin, { excepcional: true })).estado).toBe(422);
    // Fuera de su tutoría, la dirección necesita la excepción explícita (la interfaz la confirma antes).
    expect((await elegir(a5.id, admin, { excepcional: true, motiu: 'Excepcion ficticia' })).datos.missatge).toBe('Aguesta classa non ei era tua tutoria: coma direccion, cau confirmar era excepcion.');
    expect((await elegir(a5.id, admin, { excepcional: true, motiu: 'Excepcion ficticia', excepcio: true })).datos.tipo).toBe('administracion');
    expect(m.sql(`SELECT placa, motiu FROM eleccions WHERE alumne_id = ? AND trimestre_id = 't3'`, a5.id)[0]).toEqual({ placa: 'direccio', motiu: 'Excepcion ficticia' });
    expect(m.sql(`SELECT count(*) AS n FROM registre WHERE accio = 'Plaça excepcionau (direccion)'`)[0].n).toBe(1);
    // Nadie repite: tampoco la dirección.
    const hecho = s.elecciones.find(e => e.alumnoId === a1.id && e.trimestreId === 't1' && e.escenarioId)!.escenarioId!;
    const rep = await m.pedir('POST', '/api/eleccions', { alumneId: a1.id, trimestreId: 't3', torn: 1, escenariId: hecho, excepcional: true, motiu: 'x', excepcio: true }, { cookie: admin });
    expect([rep.estado, rep.datos.missatge]).toEqual([422, expect.stringMatching(/JA REALIZAT/)]);
    // Tutor de otra clase o un docente sin tutoría: no.
    const b = s.alumnos.find(x => x.claseId === 'c-4b')!;
    expect((await m.pedir('POST', '/api/eleccions', { alumneId: b.id, trimestreId: 't3', torn: 1, escenariId: esc }, { cookie: tutor })).estado).toBe(422);
    expect((await m.pedir('POST', '/api/eleccions', { alumneId: a1.id, trimestreId: 't3', torn: 1, escenariId: esc }, { cookie: await m.entrar('d-m1') })).estado).toBe(422);
  });

  it('carrera: otra elección entra entre la lectura y la escritura → 409, nunca 4/3', async () => {
    const m = await montar();
    m.sql(`UPDATE torns SET obert_alumnat = 1`); // el profesorado solo registra con el turno abierto
    const tutor = await m.entrar('d-t4a');
    const s = await estado(m, tutor);
    const esc = s.escenarios.find(e => candidatos(s, 'c-4a', e.id).length >= 4)!.id;
    const [a1, a2, a3, a4] = candidatos(s, 'c-4a', esc);
    for (const a of [a1, a2]) await m.pedir('POST', '/api/eleccions', { alumneId: a.id, trimestreId: 't3', torn: 1, escenariId: esc }, { cookie: tutor });
    // Otra petición escribe la 3.ª justo antes del lote de esta.
    m.db.antesDeLote = sentencias => {
      if (!sentencias.some(x => /INSERT INTO eleccions/.test((x as { sql: string }).sql))) return;
      m.db.antesDeLote = null;
      m.db.db.prepare(`INSERT INTO eleccions (id, alumne_id, classe_id, trimestre_id, torn, escenari_id, origen, estat) VALUES ('carrera', ?, 'c-4a', 't3', 1, ?, 'Mèstre', 'Enregistrada')`).run(a3.id, esc);
    };
    const r = await m.pedir('POST', '/api/eleccions', { alumneId: a4.id, trimestreId: 't3', torn: 1, escenariId: esc }, { cookie: tutor });
    expect(r.estado).toBe(409);
    expect(r.datos.error).toBe('complet');
    expect(m.sql(`SELECT count(*) AS n FROM eleccions WHERE classe_id = 'c-4a' AND trimestre_id = 't3' AND torn = 1 AND escenari_id = ?`, esc)[0].n).toBe(3);
  });

  it('ABSENT, suprimir y evaluación protegida', async () => {
    const m = await montar();
    m.sql(`UPDATE torns SET obert_alumnat = 1`); // el profesorado solo registra con el turno abierto
    const tutor = await m.entrar('d-t4a');
    const a = 'a-c-4a-1';
    expect((await m.pedir('POST', '/api/eleccions/absent', { alumneId: a, trimestreId: 't3', torn: 1 }, { cookie: tutor })).estado).toBe(200);
    expect(m.sql(`SELECT estat, escenari_id FROM eleccions WHERE alumne_id = ? AND trimestre_id = 't3'`, a)[0]).toEqual({ estat: 'ABSENT', escenari_id: null });
    expect((await m.pedir('POST', '/api/eleccions/suprimir', { alumneId: a, trimestreId: 't3', torn: 1 }, { cookie: tutor })).estado).toBe(200);
    expect((await m.pedir('POST', '/api/eleccions/suprimir', { alumneId: a, trimestreId: 't1', torn: 1 }, { cookie: tutor })).estado).toBe(422);
  });

  it('enlace siempre activo y autorreparable: una elección sin ficha la recibe en la próxima carga (sin interruptor)', async () => {
    const m = await montar();
    expect(m.sql(`SELECT count(*) AS n FROM eleccions WHERE estat = 'Enregistrada'`)[0].n).toBe(0);
    // El caso de producción: elección «Enregistrada» enlazable, sin su ficha.
    const el = m.sql(`SELECT e.id, e.alumne_id, e.trimestre_id, e.torn FROM eleccions e JOIN participacions p ON p.eleccio_id = e.id
      WHERE e.estat = 'Enlaçada' AND p.estat = 'Pendent' LIMIT 1`)[0];
    expect(el).toBeDefined();
    m.sql(`DELETE FROM participacions WHERE eleccio_id = ?`, el.id);
    m.sql(`UPDATE eleccions SET estat = 'Enregistrada' WHERE id = ?`, el.id);
    // Cualquier docente que cargue el estado lo repara (la ficha sale en el mismo GET).
    const est = (await m.pedir('GET', '/api/estat', undefined, { cookie: await m.entrar('d-t4a') })).datos.estado;
    expect(m.sql(`SELECT estat FROM eleccions WHERE id = ?`, el.id)[0].estat).toBe('Enlaçada');
    expect(m.sql(`SELECT count(*) AS n FROM participacions WHERE eleccio_id = ?`, el.id)[0].n).toBe(1);
    expect(m.sql(`SELECT accio, detall FROM registre ORDER BY id DESC LIMIT 1`)[0]).toEqual({ accio: 'Enlaç automatic', detall: '1 avaloracion creada' });
    expect(est.elecciones.find((e: { id: string }) => e.id === el.id).estado).toBe('Enlaçada');
    // Una segunda carga no hace nada más.
    await m.pedir('GET', '/api/estat', undefined, { cookie: await m.entrar('d-admin') });
    expect(m.sql(`SELECT count(*) AS n FROM registre WHERE accio = 'Enlaç automatic'`)[0].n).toBe(1);
    // El interruptor ya no existe.
    expect((await m.pedir('POST', '/api/direccio/enlac', { actiu: false }, { cookie: await m.entrar('d-admin') })).estado).toBe(404);
  });
});

describe('web del alumnado', () => {
  const USUARI = 'a.serra2017';

  it('cerrada por defecto; solo la dirección la abre; el alumno elige una vez; el tutor corrige', async () => {
    const m = await montar();
    expect((await m.pedir('GET', '/api/alumnat/web')).datos).toEqual({ obert: false, sessio: false });
    const cerrada = await m.pedir('POST', '/api/alumnat/entrar', { usuari: USUARI });
    expect([cerrada.estado, cerrada.datos.error]).toEqual([403, 'web_barrada']);
    const tutor = await m.entrar('d-t4a');
    expect((await m.pedir('POST', '/api/direccio/torns/r-6/alumnat', { obert: true }, { cookie: tutor })).estado).toBe(403);
    const admin = await m.entrar('d-admin');
    expect((await m.pedir('POST', '/api/direccio/torns/r-6/alumnat', { obert: true }, { cookie: admin })).estado).toBe(200);
    // Usuario escolar con mayúsculas, acentos y dominio.
    const ent = await m.pedir('POST', '/api/alumnat/entrar', { usuari: ' A.Sèrra2017@escola.example ' });
    expect(ent.estado).toBe(200);
    expect(ent.cabeceras.get('Set-Cookie')).toMatch(/^__Host-scenaris-alumne=[^;]+; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=1800$/);
    const alumne = cookieDe(ent, '__Host-scenaris-alumne');
    const jo = await m.pedir('GET', '/api/alumnat/jo', undefined, { alumne });
    expect(jo.datos.obert).toBe(true);
    expect(jo.datos.alumne).toEqual({ nom: 'Arnau A.', classe: '4au A' });
    expect(jo.datos.torns).toHaveLength(1);
    const opcions = jo.datos.torns[0].opcions as { escenarioId: string; realizado: boolean; lleno: boolean }[];
    expect(JSON.stringify(jo.datos)).not.toMatch(/usuario|notas|responsables/);
    const libre = opcions.find(o => !o.realizado && !o.lleno)!;
    const hecho = opcions.find(o => o.realizado)!;
    expect((await m.pedir('POST', '/api/alumnat/triar', { tornId: 'r-6', escenariId: hecho.escenarioId }, { alumne })).estado).toBe(422);
    expect((await m.pedir('POST', '/api/alumnat/triar', { tornId: 'r-6', escenariId: libre.escenarioId }, { alumne })).estado).toBe(200);
    const otra = opcions.find(o => !o.realizado && !o.lleno && o.escenarioId !== libre.escenarioId)!;
    const segunda = await m.pedir('POST', '/api/alumnat/triar', { tornId: 'r-6', escenariId: otra.escenarioId }, { alumne });
    expect([segunda.estado, segunda.datos.missatge]).toEqual([422, expect.stringMatching(/Ja as confirmat/)]);
    expect(m.sql(`SELECT origen, autor_id FROM eleccions WHERE alumne_id = 'a-c-4a-1' AND trimestre_id = 't3'`)[0]).toEqual({ origen: 'Alumne', autor_id: null });
    // El tutor revisa y corrige desde «+».
    expect((await m.pedir('POST', '/api/eleccions', { alumneId: 'a-c-4a-1', trimestreId: 't3', torn: 1, escenariId: otra.escenarioId }, { cookie: tutor })).estado).toBe(200);
    // Cerrada otra vez: ni datos ni elecciones, aunque haya sesión.
    await m.pedir('POST', '/api/direccio/torns/r-6/alumnat', { obert: false }, { cookie: admin });
    expect((await m.pedir('GET', '/api/alumnat/jo', undefined, { alumne })).datos).toEqual({ obert: false });
    expect((await m.pedir('POST', '/api/alumnat/triar', { tornId: 'r-6', escenariId: libre.escenarioId }, { alumne })).estado).toBe(403);
    // Un docente no usa la sesión del alumno ni al revés.
    expect((await m.pedir('GET', '/api/alumnat/jo', undefined, { cookie: tutor })).estado).toBe(401);
    expect((await m.pedir('GET', '/api/estat', undefined, { alumne })).estado).toBe(401);
  });

  it('límite de intentos por usuario: al 5.º fallo, pausa', async () => {
    const m = await montar();
    await m.pedir('POST', '/api/direccio/torns/r-6/alumnat', { obert: true }, { cookie: await m.entrar('d-admin') });
    for (let i = 0; i < 4; i++) expect((await m.pedir('POST', '/api/alumnat/entrar', { usuari: 'no.existeix2017' })).estado).toBe(401);
    const quinto = await m.pedir('POST', '/api/alumnat/entrar', { usuari: 'no.existeix2017' });
    expect([quinto.estado, quinto.datos.missatge]).toEqual([429, 'Massa intents. Demana ajuda ath tòn tutor.']);
    expect((await m.pedir('POST', '/api/alumnat/entrar', { usuari: 'no.existeix2017' })).estado).toBe(429);
    expect((await m.pedir('POST', '/api/alumnat/entrar', { usuari: USUARI })).estado).toBe(200);
  });
});

describe('evaluación y textos', () => {
  it('rúbrica: solo responsables; cerrar; acabada no cambia; la dirección reabre', async () => {
    const m = await montar();
    const s = await estado(m, await m.entrar('d-admin'));
    const p = s.participaciones.find(x => x.trimestreId === 't1' && x.estado === 'En cors' && x.responsables.length === 1)!;
    const resp = await m.entrar(p.responsables[0]);
    const otro = await m.entrar(s.docentes.find(d => d.rol === 'mestre' && !p.responsables.includes(d.id))!.id);
    expect((await m.pedir('POST', `/api/avaloracions/${p.id}/notes`, { canvis: { 'i-1': 4 } }, { cookie: otro })).estado).toBe(422);
    expect((await m.pedir('POST', `/api/avaloracions/${p.id}/notes`, { canvis: { 'i-1': 7 } }, { cookie: resp })).estado).toBe(400);
    expect((await m.pedir('POST', `/api/avaloracions/${p.id}/notes`, { canvis: { 'i-1': 4, 'i-2': 'NO' } }, { cookie: resp })).estado).toBe(200);
    expect(m.sql(`SELECT indicador_id, valor FROM notes WHERE participacio_id = ? AND indicador_id IN ('i-1', 'i-2') ORDER BY indicador_id`, p.id))
      .toEqual([{ indicador_id: 'i-1', valor: 4 }, { indicador_id: 'i-2', valor: 0 }]);
    expect((await m.pedir('POST', `/api/avaloracions/${p.id}/notes`, { canvis: { 'i-2': null } }, { cookie: resp })).estado).toBe(200);
    expect((await m.pedir('POST', `/api/avaloracions/${p.id}/barrar`, {}, { cookie: resp })).estado).toBe(200);
    expect(m.sql(`SELECT count(*) AS n FROM notes WHERE participacio_id = ?`, p.id)[0].n).toBe(15);
    expect((await m.pedir('POST', `/api/avaloracions/${p.id}/notes`, { canvis: { 'i-1': 1 } }, { cookie: resp })).estado).toBe(422);
    expect((await m.pedir('POST', `/api/avaloracions/${p.id}/reobrir`, {}, { cookie: resp })).estado).toBe(403);
    // La dirección: solo con la excepción confirmada y un motivo (queda en el registro).
    const adm = await m.entrar('d-admin');
    const sinMotivo = await m.pedir('POST', `/api/avaloracions/${p.id}/reobrir`, { excepcio: true }, { cookie: adm });
    expect([sinMotivo.estado, sinMotivo.datos.missatge]).toEqual([422, 'Coma direccion, cau confirmar era excepcion damb un motiu.']);
    expect((await m.pedir('POST', `/api/avaloracions/${p.id}/reobrir`, { excepcio: true, motiuExcepcio: 'Error de nòta' }, { cookie: adm })).estado).toBe(200);
    expect(String(m.sql(`SELECT detall FROM registre WHERE accio = 'Excepcion de direccion' ORDER BY id DESC LIMIT 1`)[0].detall)).toContain('(tornar a dubrir) · Motiu: Error de nòta');
  });

  it('texto compartido: versiones, conflicto (409 con el texto actual) y cerrar el turno', async () => {
    const m = await montar();
    const s = await estado(m, await m.entrar('d-admin'));
    const a = 'a-c-4a-2';
    const t2 = s.participaciones.find(p => p.alumnoId === a && p.trimestreId === 't2' && p.turno === 2)!;
    const doc = s.documentos.find(d => d.alumnoId === a && d.trimestreId === 't2')!;
    const autor = await m.entrar(t2.responsables[0]);
    expect((await m.pedir('POST', `/api/avaloracions/${t2.id}/barrar-torn`, {}, { cookie: autor })).estado).toBe(422);
    const r1 = await m.pedir('POST', `/api/avaloracions/${t2.id}/text`, { texte: `${doc.texto} Afegit deth torn 2.`, revisio: doc.revision }, { cookie: autor });
    expect(r1.datos).toEqual({ ok: true, revisio: doc.revision + 1 });
    // Otro guardado con la revisión vieja: conflicto, no se pisa nada.
    const c = await m.pedir('POST', `/api/avaloracions/${t2.id}/text`, { texte: 'Tèxte vielh', revisio: doc.revision }, { cookie: autor });
    expect(c.estado).toBe(409);
    expect(c.datos.conflicte).toEqual({ texto: `${doc.texto} Afegit deth torn 2.`, revision: doc.revision + 1 });
    // Guardar y cerrar en un solo paso → informe «Entà revisar».
    const r2 = await m.pedir('POST', `/api/avaloracions/${t2.id}/text`, { texte: `${doc.texto} Afegit deth torn 2, revisat.`, revisio: doc.revision + 1, barrar: true }, { cookie: autor });
    expect(r2.estado).toBe(200);
    expect(m.sql(`SELECT estat FROM informes WHERE alumne_id = ? AND trimestre_id = 't2'`, a)[0].estat).toBe('Entà revisar');
    expect(m.sql(`SELECT count(*) AS n FROM versions_text WHERE alumne_id = ? AND trimestre_id = 't2'`, a)[0].n).toBe(doc.revision + 2);
    // El tutor valida con el texto para las familias.
    const tutor = await m.entrar('d-t4a');
    expect((await m.pedir('POST', '/api/informes/revisar', { alumneId: a, trimestreId: 't2', texteFamilies: 'Tèxte entàs families (demo).', validar: true }, { cookie: tutor })).estado).toBe(200);
    expect(m.sql(`SELECT estat, validat_per FROM informes WHERE alumne_id = ? AND trimestre_id = 't2'`, a)[0]).toEqual({ estat: 'Validat', validat_per: 'Mèstra Aura' });
    expect((await m.pedir('POST', '/api/informes/reobrir', { alumneId: a, trimestreId: 't2' }, { cookie: tutor })).estado).toBe(403);
  });

  it('ajuste final con motivo; trimestre barrado lo bloquea todo', async () => {
    const m = await montar();
    const tutor = await m.entrar('d-t4a');
    const a = 'a-c-4a-1';
    expect((await m.pedir('POST', '/api/informes/ajust', { alumneId: a, trimestreId: 't1', objectiu: 'block:A1', valor: 3.25, motiu: ' ' }, { cookie: tutor })).estado).toBe(422);
    expect((await m.pedir('POST', '/api/informes/ajust', { alumneId: a, trimestreId: 't1', objectiu: 'block:A1', valor: 3.25, motiu: 'Progrés observat (demo)' }, { cookie: tutor })).estado).toBe(200);
    expect(m.sql(`SELECT valor, motiu FROM ajustos WHERE alumne_id = ?`, a)[0]).toEqual({ valor: 3.25, motiu: 'Progrés observat (demo)' });
    const admin = await m.entrar('d-admin');
    expect((await m.pedir('POST', '/api/direccio/trimestres/t1', { barrat: true }, { cookie: admin })).estado).toBe(200);
    expect((await m.pedir('POST', '/api/informes/ajust', { alumneId: a, trimestreId: 't1', objectiu: 'block:A1', valor: 2, motiu: 'x' }, { cookie: tutor })).estado).toBe(422);
    expect(m.sql(`SELECT count(*) AS n FROM registre WHERE accio = 'Trimèstre barrat'`)[0].n).toBe(1);
  });
});

describe('web del alumnado · turno nuevo sin filtros (regresión)', () => {
  it('un turno abierto con «nivèus: toti» y «catalòg complèt» abre la web y el alumno ve los escenarios', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    // Como en producción: todos los turnos cerrados; uno nuevo, sin niveles ni escenarios elegidos.
    m.sql(`UPDATE torns SET obert_alumnat = 0`);
    const nou = await m.pedir('POST', '/api/direccio/torns', { trimestreId: 't3' }, { cookie: admin });
    expect(nou.estado).toBe(200);
    const id = nou.datos.torn.id as string;
    expect(m.sql(`SELECT nivells, escenaris, obert_alumnat FROM torns WHERE id = ?`, id)[0]).toEqual({ nivells: '[]', escenaris: '[]', obert_alumnat: 0 });
    expect((await m.pedir('GET', '/api/alumnat/web')).datos.obert).toBe(false);
    expect((await m.pedir('POST', `/api/direccio/torns/${id}/alumnat`, { obert: true }, { cookie: admin })).estado).toBe(200);
    // El estado que ve la dirección y la web del alumnado dicen lo mismo.
    const est = (await m.pedir('GET', '/api/estat', undefined, { cookie: admin })).datos.estado;
    expect(est.turnos.find((t: { id: string }) => t.id === id).abierto).toBe(true);
    expect((await m.pedir('GET', '/api/alumnat/web')).datos.obert).toBe(true);
    const ent = await m.pedir('POST', '/api/alumnat/entrar', { usuari: 'a.serra2017' });
    expect(ent.estado).toBe(200);
    const jo = await m.pedir('GET', '/api/alumnat/jo', undefined, { alumne: cookieDe(ent, '__Host-scenaris-alumne') });
    expect(jo.datos.obert).toBe(true);
    const torn = jo.datos.torns.find((t: { id: string }) => t.id === id);
    expect(torn).toBeTruthy();
    expect(torn.opcions.length).toBeGreaterThan(3);
  });
});

describe('avisos de la campana borrados (por docente, en el servidor)', () => {
  it('se guardan por docente, vuelven en /api/estat y no se mezclan entre docentes', async () => {
    const m = await montar();
    const aura = await m.entrar('d-t4a');
    expect((await m.pedir('POST', '/api/avisos/descartar', { claus: ['g-x', 'inf-2', 'g-x'] }, { cookie: aura })).estado).toBe(200);
    expect((await m.pedir('POST', '/api/avisos/descartar', { claus: ['g-x'] }, { cookie: aura })).estado).toBe(200);
    const est = (await m.pedir('GET', '/api/estat', undefined, { cookie: aura })).datos.estado;
    expect([...est.avisosDescartados].sort()).toEqual(['g-x', 'inf-2']);
    const otra = (await m.pedir('GET', '/api/estat', undefined, { cookie: await m.entrar('d-t4b') })).datos.estado;
    expect(otra.avisosDescartados).toEqual([]);
    expect((await m.pedir('POST', '/api/avisos/descartar', { claus: [] }, { cookie: aura })).estado).toBe(400);
    expect((await m.pedir('POST', '/api/avisos/descartar', { claus: 'g-x' }, { cookie: aura })).estado).toBe(400);
    expect((await m.pedir('POST', '/api/avisos/descartar', { claus: ['g-y'] })).estado).toBe(401);
  });
});
