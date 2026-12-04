import { describe, expect, it } from 'vitest';
import { manejar } from '../../functions/_lib/app';
import { montar } from './ayuda';

/*
 * Enlace con Tutoria (ADR 0022) contra la API real (D1 en memoria, semilla ficticia). Clave de un solo vistazo
 * (solo su hash en D1), alcance = tutoría efectiva del curso actual (también con sustituto), revocación, CORS
 * solo para Tutoria, límite de intentos y nada de datos de más.
 */

type M = Awaited<ReturnType<typeof montar>>;
const TUTORIA = 'https://tutoria.pretzhet.app';
const exportar = (m: M, clau: string | null, o: { origen?: string; ip?: string } = {}) =>
  m.pedir('GET', '/api/enllac/tutoria', undefined, { ip: o.ip, cabeceras: { ...(clau !== null ? { Authorization: `Bearer ${clau}` } : {}), ...(o.origen ? { Origin: o.origen } : {}) } });
async function clauDe(m: M, docenteId: string) {
  const cookie = await m.entrar(docenteId);
  const r = await m.pedir('POST', '/api/enllac/clau', {}, { cookie });
  expect(r.estado).toBe(201);
  return { cookie, clau: String(r.datos.clau) };
}

describe('enlace con Tutoria · clave', () => {
  it('se ve una sola vez; en D1 solo el hash; una sola activa; revocar la anula; queda en el registro', async () => {
    const m = await montar();
    const { cookie, clau } = await clauDe(m, 'd-t4a');
    expect(clau).toMatch(/^scn_[A-Za-z0-9_-]{43}$/);
    const filas = m.sql(`SELECT * FROM claus_enllac`);
    expect(filas).toHaveLength(1);
    expect(JSON.stringify(filas)).not.toContain(clau);
    expect(filas[0]).toMatchObject({ docent_id: 'd-t4a', revocada: null, darrer_us: null });
    const ver = await m.pedir('GET', '/api/enllac/clau', undefined, { cookie });
    expect(ver.datos.clau).toMatchObject({ pista: expect.stringMatching(/^scn_…/), darrerUs: null });
    expect(JSON.stringify(ver.datos)).not.toContain(clau);
    expect(m.sql(`SELECT accio FROM registre ORDER BY id DESC LIMIT 1`)[0].accio).toBe('Clau d’enllaç creada');

    expect((await exportar(m, clau)).estado).toBe(200);
    expect(m.sql(`SELECT darrer_us FROM claus_enllac`)[0].darrer_us).toBe(m.reloj.instante);
    // Otra clave: la anterior deja de valer.
    const otra = (await m.pedir('POST', '/api/enllac/clau', {}, { cookie })).datos.clau as string;
    expect((await exportar(m, clau)).estado).toBe(401);
    expect((await exportar(m, otra)).estado).toBe(200);
    expect(m.sql(`SELECT count(*) AS n FROM claus_enllac WHERE revocada IS NULL`)[0].n).toBe(1);
    // Revocar.
    expect((await m.pedir('POST', '/api/enllac/clau/revocar', {}, { cookie })).estado).toBe(200);
    const no = await exportar(m, otra);
    expect([no.estado, no.datos.error]).toEqual([401, 'clau_invalida']);
    expect((await m.pedir('GET', '/api/enllac/clau', undefined, { cookie })).datos.clau).toBeNull();
    expect(m.sql(`SELECT accio FROM registre ORDER BY id DESC LIMIT 1`)[0].accio).toBe('Clau d’enllaç revocada');
    // Sin sesión no se gestiona ninguna clave; sin CSRF tampoco se crea.
    expect((await m.pedir('POST', '/api/enllac/clau', {})).estado).toBe(401);
    expect((await m.pedir('POST', '/api/enllac/clau', {}, { cookie, csrf: false })).estado).toBe(403);
  });

  it('un código de activación nuevo (cuenta reiniciada) y una cuenta desactivada anulan la clave', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    const { clau } = await clauDe(m, 'd-t4a');
    expect((await m.pedir('POST', '/api/admin/docents/d-t4a/codi', {}, { cookie: admin })).estado).toBe(200);
    expect((await exportar(m, clau)).estado).toBe(401);
    const b = await clauDe(m, 'd-t4b');
    m.sql(`UPDATE docents SET actiu = 0 WHERE id = 'd-t4b'`);
    expect((await exportar(m, b.clau)).estado).toBe(401);
  });
});

describe('enlace con Tutoria · exportación', () => {
  it('solo la tutoría efectiva del curso actual, con escenarios, notas e informes; sin datos de más', async () => {
    const m = await montar();
    const { clau } = await clauDe(m, 'd-t4a');
    const r = await exportar(m, clau);
    expect(r.estado).toBe(200);
    expect(r.cabeceras.get('Cache-Control')).toBe('no-store');
    const d = r.datos;
    expect(d.versio).toBe(1);
    expect(d.curs.id).toBe('curs-2026');
    expect(d.classes.map((c: { id: string }) => c.id)).toEqual(['c-4a']);
    const deClase = m.sql(`SELECT a.id FROM alumnes a JOIN matricules m ON m.alumne_id = a.id WHERE m.classe_id = 'c-4a' AND m.curs_id = 'curs-2026' AND a.actiu = 1`).map(x => x.id).sort();
    expect(d.alumnes.map((a: { id: string }) => a.id).sort()).toEqual(deClase);
    const ids = new Set(deClase);
    expect(d.participacions.length).toBeGreaterThan(0);
    expect(d.participacions.every((p: { alumneId: string }) => ids.has(p.alumneId))).toBe(true);
    expect(d.informes.every((p: { alumneId: string }) => ids.has(p.alumneId))).toBe(true);
    const conNotas = d.participacions.find((p: { notes: object }) => Object.keys(p.notes).length);
    expect(conNotas).toBeTruthy();
    const ind = d.indicadors.find((i: { id: string }) => i.id === Object.keys(conNotas.notes)[0]);
    expect(ind).toMatchObject({ texte: expect.any(String), blocTitol: expect.any(String) });
    // Ni usuarios escolares, ni PIN, ni docentes, ni otras clases, ni nada de contacto.
    const texto = JSON.stringify(d);
    for (const x of ['usuari', 'pin', 'responsables', 'autor', 'tutor', 'docent', 'Mèstra', 'c-4b', '@']) expect(texto).not.toContain(x);
    const usuarios = m.sql(`SELECT usuari FROM alumnes WHERE usuari IS NOT NULL`).map(x => String(x.usuari));
    expect(usuarios.some(u => texto.includes(u))).toBe(false);
  });

  it('sin tutoría: nada; con una baja vigente, el sustituto exporta la tutoría y la titular nada', async () => {
    const m = await montar();
    const admin = await m.entrar('d-admin');
    const sinTutoria = await clauDe(m, 'd-m2');
    const vacio = await exportar(m, sinTutoria.clau);
    expect([vacio.estado, vacio.datos.classes, vacio.datos.alumnes, vacio.datos.participacions]).toEqual([200, [], [], []]);
    const aura = await clauDe(m, 'd-t4a');
    expect((await m.pedir('POST', '/api/direccio/baixes', { titularId: 'd-t4a', substitutId: 'd-m2', inici: '2027-02-15' }, { cookie: admin })).estado).toBe(201);
    expect((await exportar(m, sinTutoria.clau)).datos.classes.map((c: { id: string }) => c.id)).toEqual(['c-4a']);
    expect((await exportar(m, aura.clau)).datos.classes).toEqual([]);
    // La dirección exporta solo su propia tutoría (no tiene): nunca todo el centro.
    const dir = await clauDe(m, 'd-admin');
    expect((await exportar(m, dir.clau)).datos.alumnes).toEqual([]);
  });

  it('claves erróneas: 401 y cuentan como fallos por IP (pausa a los 20, también con la buena); solo GET', async () => {
    const m = await montar();
    const { clau } = await clauDe(m, 'd-t4a');
    const sin = await exportar(m, null);
    expect([sin.estado, sin.cabeceras.get('WWW-Authenticate')]).toEqual([401, 'Bearer']);
    expect((await exportar(m, 'scn_' + 'x'.repeat(43))).estado).toBe(401);
    expect((await exportar(m, clau, { ip: '198.51.100.4' })).estado).toBe(200);
    for (let i = 0; i < 18; i++) await exportar(m, 'mala');
    const pausa = await exportar(m, clau);
    expect(pausa.estado).toBe(429);
    expect((await exportar(m, clau, { ip: '198.51.100.4' })).estado).toBe(200);
    const post = await m.pedir('POST', '/api/enllac/tutoria', {}, { origen: null, cabeceras: { Authorization: `Bearer ${clau}` } });
    expect(post.estado).toBe(405);
  });

  it('CORS: preflight y respuestas solo para Tutoria (y localhost); otro origen, 403', async () => {
    const m = await montar();
    const { clau } = await clauDe(m, 'd-t4a');
    const pre = (origen: string) => manejar(new Request('https://scenaris.exemple.test/api/enllac/tutoria', {
      method: 'OPTIONS', headers: { Origin: origen, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' },
    }), m.env);
    const ok = await pre(TUTORIA);
    expect(ok.status).toBe(204);
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe(TUTORIA);
    expect(ok.headers.get('Access-Control-Allow-Headers')).toBe('Authorization');
    expect(ok.headers.get('Access-Control-Allow-Methods')).toBe('GET, OPTIONS');
    expect(ok.headers.get('Access-Control-Allow-Credentials')).toBeNull();
    expect((await pre('http://localhost:5173')).headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    const mala = await pre('https://tutoria.pretzhet.app.mala.test');
    expect([mala.status, mala.headers.get('Access-Control-Allow-Origin')]).toEqual([403, null]);

    const r = await exportar(m, clau, { origen: TUTORIA });
    expect([r.estado, r.cabeceras.get('Access-Control-Allow-Origin'), r.cabeceras.get('Vary')]).toEqual([200, TUTORIA, 'Origin']);
    const err = await exportar(m, 'mala', { origen: TUTORIA });
    expect([err.estado, err.cabeceras.get('Access-Control-Allow-Origin')]).toEqual([401, TUTORIA]);
    const otro = await exportar(m, clau, { origen: 'https://mala.test' });
    expect([otro.estado, otro.cabeceras.get('Access-Control-Allow-Origin')]).toEqual([403, null]);
    // El resto de la API sigue sin CORS.
    const ses = await m.pedir('GET', '/api/acceso/sessio', undefined, { cabeceras: { Origin: TUTORIA } });
    expect(ses.cabeceras.get('Access-Control-Allow-Origin')).toBeNull();
  });
});

describe('enlace con Tutoria · solo los docentes activados (TUTORIA_ENLLAC)', () => {
  it('fuera de la lista: no ve el apartado, no crea clave y una clave antigua deja de exportar', async () => {
    const m = await montar();
    const fuera = await m.entrar('d-t5a');
    const ver = await m.pedir('GET', '/api/enllac/clau', undefined, { cookie: fuera });
    expect(ver.datos).toMatchObject({ permes: false, clau: null });
    expect((await m.pedir('POST', '/api/enllac/clau', {}, { cookie: fuera })).estado).toBe(403);
    expect(m.sql(`SELECT count(*) AS n FROM claus_enllac`)[0].n).toBe(0);

    const { clau } = await clauDe(m, 'd-t4a');
    expect((await exportar(m, clau)).estado).toBe(200);
    m.env.TUTORIA_ENLLAC = 'd-admin';
    expect((await exportar(m, clau)).estado).toBe(401);
    const dentro = await m.entrar('d-t4a');
    expect((await m.pedir('GET', '/api/enllac/clau', undefined, { cookie: dentro })).datos).toMatchObject({ permes: false });
    m.env.TUTORIA_ENLLAC = undefined;
    expect((await exportar(m, clau)).estado).toBe(401);
  });
});
