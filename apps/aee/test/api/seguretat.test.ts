/*
 * Regresiones de la revisión de seguridad (2026-11-30, ADR 0008). Cada bloque reproduce un hallazgo
 * del informe (A1, M1–M6, B1–B9, I2) y comprueba el arreglo. Las carreras se reproducen de dos formas:
 * con peticiones simultáneas (`Promise.all`: el adaptador D1 de node:sqlite intercala las peticiones en
 * cada `await`, como las del informe) y, cuando hace falta un orden exacto, con `antesDeLote`: un gancho
 * del adaptador que escribe «otra petición» entre la lectura y el lote de la que se prueba.
 */
import { ERROR_ACCESO, MENSAJE_BLOQUEO, MENSAJE_PAUSA } from '@garona/reglas-aee';
import { describe, expect, it, vi } from 'vitest';
import { prefijoIp } from '../../functions/_lib/acceso';
import { manejar } from '../../functions/_lib/app';
import { cifrarIban, descifrarIban } from '../../functions/_lib/cripto';
import { leerCuerpo } from '../../functions/_lib/http';
import { leerFichero } from './ficheros';
import { CODIGO_DEMO, ibanFicticio, montar, ORIGEN, PIN_DEMO, sumarMin } from './ayuda';

type Banco = Awaited<ReturnType<typeof montar>>;
const entrarCon = (t: Banco, usuari: string, pin: string, ip?: string) => t.pedir('POST', '/api/acceso/entrar', { usuari, pin }, { ip });
const cuenta = (rs: { estado: number }[]) => rs.reduce<Record<number, number>>((o, r) => ({ ...o, [r.estado]: (o[r.estado] ?? 0) + 1 }), {});
const cred = (t: Banco, id: string) => t.sql(`SELECT intents, bloquejada, bloquejat_fins FROM credencials WHERE monitor_id = ?`, id)[0];
/** Cambios de filas en la base (sqlite `total_changes()`): cuántas escrituras hace una petición. */
const escrituras = (t: Banco) => Number(t.sql(`SELECT total_changes() AS n`)[0].n);

describe('A1 · carreras en la verificación de PIN y código', () => {
  it('PoC del informe: 60 PIN erróneos + el bueno en paralelo desde una IP → como mucho 3 se evalúan y el bloqueo se queda', async () => {
    const t = await montar();
    const pins = Array.from({ length: 60 }, (_, i) => String(3000 + i).padStart(4, '0')).filter(p => p !== PIN_DEMO);
    pins.push(PIN_DEMO); // el bueno, al final del lote
    const rs = await Promise.all(pins.map(p => entrarCon(t, 'jep.calvet', p, '203.0.113.50')));
    const n = cuenta(rs);
    // Antes del arreglo: 60 × 401 y 1 × 200, y los contadores a cero.
    expect(n[200] ?? 0).toBe(0);
    expect(n[401]).toBe(3);
    expect(n[429]).toBe(rs.length - 3);
    expect(rs.at(-1)!.estado).toBe(429);
    const c = cred(t, 'm-jep');
    expect(c).toMatchObject({ intents: 3, bloquejada: 0 });
    expect(c.bloquejat_fins).toBe(sumarMin(t.reloj.instante, 1));
  }, 60_000);

  it('rotando IP (una por intento) tampoco: la reserva por cuenta deja evaluar solo hasta el bloqueo', async () => {
    const t = await montar();
    const rs = await Promise.all(Array.from({ length: 40 }, (_, i) => entrarCon(t, 'pau.arjo', i === 39 ? PIN_DEMO : String(4000 + i), `198.51.100.${i + 1}`)));
    const n = cuenta(rs);
    expect((n[401] ?? 0) + (n[200] ?? 0)).toBe(3);
    expect(rs.at(-1)!.estado).toBe(429);
  }, 60_000);

  it('el límite por IP cuenta las peticiones en vuelo (insertar y luego contar): 20 evaluadas como mucho', async () => {
    const t = await montar();
    const usuarios = Array.from({ length: 30 }, (_, i) => `ningu.${i}`);
    const rs = await Promise.all(usuarios.map(u => entrarCon(t, u, '1357', '203.0.113.77')));
    const n = cuenta(rs);
    expect(n[401]).toBe(20);
    expect(n[429]).toBe(10);
  }, 60_000);

  it('activación: códigos erróneos en paralelo + el bueno → como mucho 3 evaluados; el bueno no entra', async () => {
    const t = await montar();
    const codis = [...Array.from({ length: 20 }, (_, i) => String(100000 + i)), CODIGO_DEMO];
    const rs = await Promise.all(codis.map((codi, i) => t.pedir('POST', '/api/acceso/activar', { usuari: 'quim.rius', codi, pin: '2468', pin2: '2468' }, { ip: `192.0.2.${i + 1}` })));
    const n = cuenta(rs);
    expect(n[200] ?? 0).toBe(0);
    expect(n[401]).toBe(3);
    expect(cred(t, 'm-quim').intents).toBe(3);
  }, 60_000);

  it('cambio de PIN: PIN actual erróneo en paralelo → como mucho 3 evaluados', async () => {
    const t = await montar();
    const ck = await t.entrar('nuri.bonet');
    const rs = await Promise.all(Array.from({ length: 15 }, (_, i) => t.pedir('POST', '/api/acceso/pin', { actual: String(5000 + i), pin: '3691', pin2: '3691' }, { cookie: ck, ip: `192.0.2.${i + 1}` })));
    const n = cuenta(rs);
    expect(n[422]).toBe(3);
    expect(n[429]).toBe(12);
  }, 60_000);

  it('usuario inexistente: la misma reserva atómica (3 evaluados) y los mismos estados', async () => {
    const t = await montar();
    const rs = await Promise.all(Array.from({ length: 15 }, (_, i) => entrarCon(t, 'ningun.usuari', String(6000 + i), `192.0.2.${i + 1}`)));
    expect(cuenta(rs)).toEqual({ 401: 3, 429: 12 });
    expect(t.sql(`SELECT intents FROM intents_usuari`)[0].intents).toBe(3);
  }, 60_000);

  it('un acierto solo pone a cero si nadie ha fallado entre medias; si no, devuelve solo su intento', async () => {
    const t = await montar();
    // Otra petición falla mientras esta (con el PIN bueno) ya ha reservado su intento.
    let hecho = false;
    t.db.antesDeLote = sentencias => {
      if (hecho || !sentencias.some(s => /INSERT INTO sessions_auth/.test((s as unknown as { sql: string }).sql))) return;
      hecho = true;
      t.db.db.prepare(`UPDATE credencials SET intents = intents + 1 WHERE monitor_id = 'm-aina'`).run();
    };
    expect((await entrarCon(t, 'aina.portet', PIN_DEMO)).estado).toBe(200);
    // Reserva propia (1) + fallo ajeno (1) → el acierto devuelve solo el suyo: queda 1.
    expect(cred(t, 'm-aina').intents).toBe(1);
    t.db.antesDeLote = null;
    expect((await entrarCon(t, 'aina.portet', PIN_DEMO)).estado).toBe(200);
    expect(cred(t, 'm-aina')).toEqual({ intents: 0, bloquejada: 0, bloquejat_fins: null });
  });
});

describe('M1 · sin bloqueos permanentes', () => {
  it('PoC del informe: 10 peticiones simultáneas contra admin.demo ya no la bloquean para siempre (1 min)', async () => {
    const t = await montar();
    const rs = await Promise.all(Array.from({ length: 10 }, (_, i) => entrarCon(t, 'admin.demo', String(1000 + i * 7), `2001:db8:${i}::1`)));
    expect(cuenta(rs)).toEqual({ 401: 3, 429: 7 });
    const c = t.sql(`SELECT c.intents, c.bloquejada, c.bloquejat_fins FROM credencials c JOIN monitors m ON m.id = c.monitor_id WHERE m.usuari = 'admin.demo'`)[0];
    expect(c).toEqual({ intents: 3, bloquejada: 0, bloquejat_fins: sumarMin(t.reloj.instante, 1) });
    t.reloj.instante = sumarMin(t.reloj.instante, 1);
    expect((await entrarCon(t, 'admin.demo', PIN_DEMO)).estado).toBe(200);
  }, 60_000);

  it('la administración desbloquea antes de tiempo (registro); un monitor no puede', async () => {
    const t = await montar();
    for (let i = 0; i < 3; i++) await entrarCon(t, 'pau.arjo', '1357', `192.0.2.${i + 1}`);
    expect((await entrarCon(t, 'pau.arjo', PIN_DEMO)).datos.missatge).toBe(MENSAJE_PAUSA);
    const mon = await t.entrar('aina.portet');
    expect((await t.pedir('POST', '/api/admin/monitors/m-pau/desblocar', {}, { cookie: mon })).estado).toBe(403);
    const adm = await t.entrar('admin.demo');
    const lista = await t.pedir('GET', '/api/admin/monitors', undefined, { cookie: adm });
    expect(lista.datos.estat.credenciales.find((c: { monitorId: string }) => c.monitorId === 'm-pau').bloqueado).toBe(true);
    const r = await t.pedir('POST', '/api/admin/monitors/m-pau/desblocar', {}, { cookie: adm });
    expect(r.estado).toBe(200);
    expect(cred(t, 'm-pau')).toEqual({ intents: 0, bloquejada: 0, bloquejat_fins: null });
    expect(t.sql(`SELECT actor_id, accio FROM registre WHERE entitat_id = 'm-pau' AND accio = 'Compde desblocat'`)).toEqual([{ actor_id: 'm-admin', accio: 'Compde desblocat' }]);
    expect((await entrarCon(t, 'pau.arjo', PIN_DEMO)).estado).toBe(200);
  });

  it('la migración 0006 convierte los bloqueos permanentes antiguos en temporales', () => {
    const sql = leerFichero('../../migrations/aee/0006_seguretat.sql');
    expect(sql).toMatch(/UPDATE credencials SET bloquejada = 0/);
    expect(sql).toMatch(/UPDATE intents_usuari SET bloquejada = 0/);
  });
});

describe('M2 · instantáneas de monitor con lista blanca', () => {
  const CAMPOS_INSCRIPCION = ['actividadId', 'alumnoId', 'estado', 'fin', 'id', 'inicio', 'temporadaId'];
  const comprobar = (estat: any, yo: string) => {
    for (const i of estat.inscripciones) expect(Object.keys(i).sort()).toEqual(CAMPOS_INSCRIPCION);
    for (const s of estat.substituciones) {
      expect([s.titularId, s.substitutoId]).toContain(yo);
      if (s.substitutoId !== yo) expect({ tarifaHora: s.tarifaHora, observaciones: s.observaciones }).toEqual({ tarifaHora: null, observaciones: '' });
    }
    for (const k of ['conceptos', 'cobros', 'socios', 'tarifas', 'credenciales', 'registro']) expect(estat[k]).toEqual([]);
    for (const l of estat.liquidaciones) expect(l.monitorId).toBe(yo);
    for (const a of estat.ajustes) expect(a.monitorId).toBe(yo);
    for (const m of estat.monitores) if (m.id !== yo) expect({ usuario: m.usuario, iban: m.iban, tarifaHora: m.tarifaHora }).toEqual({ usuario: '', iban: '', tarifaHora: null });
    for (const s of estat.sesiones) expect([s.monitorId, s.titularId]).toContain(yo);
  };

  it('PoC del informe: «Ara» de Aina no lleva sustituciones ajenas (st-101: titular Jep, sustituto Pau) ni sus observaciones', async () => {
    const t = await montar();
    expect(t.sql(`SELECT titular_id, substitut_id FROM substitucions_temporals WHERE id = 'st-101'`)).toEqual([{ titular_id: 'm-jep', substitut_id: 'm-pau' }]);
    const tok = await t.entrar('aina.portet');
    const r = await t.pedir('GET', '/api/monitor/ara', undefined, { cookie: tok });
    expect(r.estado).toBe(200);
    expect(r.datos.estat.substituciones.map((x: { id: string }) => x.id)).not.toContain('st-101');
    expect(JSON.stringify(r.datos)).not.toContain('Baisha temporau');
    comprobar(r.datos.estat, 'm-aina');
  });

  it('PoC del informe: la lista de Aina no lleva importes, exenciones ni motivos de las inscripciones', async () => {
    const t = await montar();
    expect(Number(t.sql(`SELECT count(*) AS n FROM inscripcions WHERE exempt = 1 OR motiu <> ''`)[0].n)).toBeGreaterThan(0);
    const tok = await t.entrar('aina.portet');
    const ara = await t.pedir('GET', '/api/monitor/ara', undefined, { cookie: tok });
    const ses = ara.datos.estat.sesiones.find((s: { monitorId: string }) => s.monitorId === 'm-aina');
    expect(ses).toBeTruthy();
    const r = await t.pedir('GET', `/api/lista/${ses.id}`, undefined, { cookie: tok });
    expect(r.estado).toBe(200);
    expect(r.datos.estat.inscripciones.length).toBeGreaterThan(0);
    comprobar(r.datos.estat, 'm-aina');
    expect(JSON.stringify(r.datos.estat)).not.toMatch(/"(importe|exento|motivo|frecuencia)"/);
    expect(JSON.stringify(r.datos)).not.toContain('Ajuda sociau');
  });

  it('«Eth mèn mes» del titular Jep: ve la sustitución de su plaza, pero sin la tarifa ni las observaciones del sustituto', async () => {
    const t = await montar();
    t.db.db.prepare(`UPDATE substitucions_temporals SET tarifa_hora = 1750 WHERE id = 'st-101'`).run();
    const jep = await t.entrar('jep.calvet');
    const j = await t.pedir('GET', '/api/monitor/mes?mes=2026-11', undefined, { cookie: jep });
    expect(j.estado).toBe(200);
    comprobar(j.datos.estat, 'm-jep');
    expect(j.datos.estat.substituciones.map((x: { id: string }) => x.id)).toContain('st-101');
    expect(JSON.stringify(j.datos)).not.toContain('1750');
    expect(JSON.stringify(j.datos)).not.toContain('Baisha temporau');
  });

  it('estadoVisible: el sustituto (no administración) ve SU tarifa; nada de cargos, pagos, socios ni tarifas', async () => {
    const t = await montar();
    const { Carga } = await import('../../functions/_lib/carga');
    const { estadoVisible } = await import('../../functions/_lib/instantanea');
    t.db.db.prepare(`UPDATE substitucions_temporals SET tarifa_hora = 1750, substitut_id = 'm-marta' WHERE id = 'st-101'`).run();
    const ctx = { db: t.db, env: t.env, instante: t.reloj.instante, ahora: { fecha: '2026-11-26', hora: '17:40' }, uuid: () => 'x', azar: () => 1, usuario: null, params: {} } as never;
    const c = await Carga.abrir(ctx);
    await c.substitucionesDesde('2026-01-01');
    await c.finanzasTemporada();
    const marta = { id: 'm-marta', nombre: 'Marta', usuario: 'marta.sola', rol: 'Monitor', admin: false, imparte: true, sesionAuthId: 's' } as const;
    const s = estadoVisible(c.estado(), marta);
    expect(s.substituciones.find(x => x.id === 'st-101')?.tarifaHora).toBe(1750);
    expect([s.conceptos, s.cobros, s.socios, s.tarifas]).toEqual([[], [], [], []]);
    expect(c.estado().conceptos.length).toBeGreaterThan(0);
  });
});

describe('M3 · cambio de IBAN', () => {
  const datos = (iban: string, pin?: string) => ({ id: 'm-aina', nom: 'Aina Portet', usuari: 'aina.portet', rol: 'Monitor', actiu: true, tarifaHora: 1500, iban, ...(pin ? { pin } : {}) });

  it('exige el PIN actual de la administración; un PIN erróneo cuenta como fallo y no cambia nada', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const antes = t.sql(`SELECT iban_cifrat, iban_mascara FROM monitors WHERE id = 'm-aina'`)[0];
    const nuevo = ibanFicticio(777);
    expect((await t.pedir('POST', '/api/admin/monitors', datos(nuevo), { cookie: adm })).estado).toBe(422);
    expect((await t.pedir('POST', '/api/admin/monitors', datos(nuevo, '1357'), { cookie: adm })).estado).toBe(422);
    expect(cred(t, 'm-admin').intents).toBe(2);
    expect(t.sql(`SELECT iban_cifrat, iban_mascara FROM monitors WHERE id = 'm-aina'`)[0]).toEqual(antes);
    const ok = await t.pedir('POST', '/api/admin/monitors', datos(nuevo, PIN_DEMO), { cookie: adm });
    expect(ok.estado).toBe(200);
    expect(cred(t, 'm-admin').intents).toBe(0);
    const reg = t.sql(`SELECT actor_id, detall FROM registre WHERE accio = 'IBAN cambiat' AND entitat_id = 'm-aina'`);
    expect(reg).toEqual([{ actor_id: 'm-admin', detall: `Aina Portet · ${antes.iban_mascara} → ${nuevo.slice(0, 4)} •••• •••• ${nuevo.slice(-4)}` }]);
    expect(JSON.stringify(reg)).not.toContain(nuevo);
  });

  it('el monitor ve el aviso «a cambiat» en su app hasta que lo lee', async () => {
    const t = await montar();
    const aina = await t.entrar('aina.portet');
    expect((await t.pedir('GET', '/api/monitor/ara', undefined, { cookie: aina })).datos.avisoIban).toBeNull();
    const adm = await t.entrar('admin.demo');
    expect((await t.pedir('POST', '/api/admin/monitors', datos(ibanFicticio(778), PIN_DEMO), { cookie: adm })).estado).toBe(200);
    const r = await t.pedir('GET', '/api/monitor/ara', undefined, { cookie: aina });
    expect(r.datos.avisoIban).toEqual({ fecha: t.reloj.instante });
    expect((await t.pedir('GET', '/api/monitor/mes?mes=2026-11', undefined, { cookie: aina })).datos.avisoIban).toEqual({ fecha: t.reloj.instante });
    expect((await t.pedir('POST', '/api/monitor/iban/vist', {}, { cookie: aina })).estado).toBe(200);
    expect((await t.pedir('GET', '/api/monitor/ara', undefined, { cookie: aina })).datos.avisoIban).toBeNull();
    expect(t.sql(`SELECT accio FROM registre WHERE actor_id = 'm-aina'`).map(x => x.accio)).toContain('Avís de cambi d’IBAN vist');
  });

  it('I2 · AES-GCM con el id del monitor como AAD; el formato antiguo (sin AAD) se sigue leyendo', async () => {
    const t = await montar();
    const clave = t.env.IBAN_CLAU;
    const iban = ibanFicticio(31);
    const c = await cifrarIban(iban, clave, 'm-aina');
    expect(c.startsWith('v2:')).toBe(true);
    expect(await descifrarIban(c, clave, 'm-aina')).toBe(iban);
    await expect(descifrarIban(c, clave, 'm-pau')).rejects.toThrow();
    // Formato antiguo: base64(iv ‖ texto cifrado), sin AAD.
    const raw = Uint8Array.from(atob(clave), x => x.charCodeAt(0));
    const k = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(iban)));
    const viejo = btoa(String.fromCharCode(...iv, ...ct));
    expect(await descifrarIban(viejo, clave, 'm-cualquiera')).toBe(iban);
    // En la base, lo nuevo se guarda con AAD: copiarlo a otro monitor no sirve.
    const adm = await t.entrar('admin.demo');
    await t.pedir('POST', '/api/admin/monitors', datos(iban, PIN_DEMO), { cookie: adm });
    const fila = t.sql(`SELECT iban_cifrat FROM monitors WHERE id = 'm-aina'`)[0];
    expect(String(fila.iban_cifrat).startsWith('v2:')).toBe(true);
    t.db.db.prepare(`UPDATE monitors SET iban_cifrat = ?, iban_mascara = 'ES00 •••• •••• 0000' WHERE id = 'm-pau'`).run(fila.iban_cifrat);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect((await t.pedir('POST', '/api/admin/monitors/m-pau/iban', {}, { cookie: adm })).estado).toBe(500);
    vi.restoreAllMocks();
  });
});

describe('M4 · previsualizaciones sin la D1 de producción', () => {
  it('wrangler.toml declara [env.preview] con otra base (nunca el id de producción)', () => {
    const toml = leerFichero('wrangler.toml');
    const prod = /^database_id = "([^"]+)"/m.exec(toml)![1];
    const preview = toml.slice(toml.indexOf('[env.preview]'));
    expect(toml).toContain('[env.preview]');
    expect(preview).toMatch(/\[\[env\.preview\.d1_databases\]\]/);
    const ids = [...preview.matchAll(/database_id = "([^"]+)"/g)].map(m => m[1]);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).not.toContain(prod);
  });
});

describe('M5 · integridad de cargos y pagos', () => {
  const cargoSinPagos = (t: Banco, min = 0) => t.sql(`SELECT k.id, k.import, k.alumne_id FROM conceptes k WHERE k.anullat = 0 AND k.exempt = 0 AND k.saldat = 0 AND k.import > ?
    AND NOT EXISTS (SELECT 1 FROM cobraments c WHERE c.concepte_id = k.id) LIMIT 1`, min)[0] as { id: string; import: number; alumne_id: string };
  const pagoDirecto = (t: Banco, k: { id: string; alumne_id: string }, importe: number, clau = 'directe-1') =>
    t.db.db.prepare(`INSERT INTO cobraments (id, clau, concepte_id, alumne_id, data, metode, import) VALUES (?, ?, ?, ?, '2026-11-26', 'Efectiu', ?)`).run(`cb-${clau}`, clau, k.id, k.alumne_id, importe);

  it('PoC del informe (carrera): el pago llega entre la lectura y el lote de «anullar» → 409, el cargo sigue vivo', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const k = cargoSinPagos(t);
    t.db.antesDeLote = () => { t.db.antesDeLote = null; pagoDirecto(t, k, k.import); };
    const r = await t.pedir('POST', `/api/admin/conceptes/${k.id}/anullar`, { motiu: 'proves' }, { cookie: adm });
    expect(r.estado).toBe(409);
    expect(t.sql(`SELECT anullat FROM conceptes WHERE id = ?`, k.id)[0].anullat).toBe(0);
  });

  it('PoC del informe (carrera): rebajar por debajo de lo pagado entre medias → 409', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const k = cargoSinPagos(t, 100);
    t.db.antesDeLote = () => { t.db.antesDeLote = null; pagoDirecto(t, k, k.import); };
    const r = await t.pedir('POST', `/api/admin/conceptes/${k.id}/ajustar`, { import: 1, exempt: false, motiu: 'proves' }, { cookie: adm });
    expect(r.estado).toBe(409);
    expect(t.sql(`SELECT import FROM conceptes WHERE id = ?`, k.id)[0].import).toBe(k.import);
  });

  it('triggers: ni anular, ni eximir, ni rebajar bajo lo pagado; ni pagar un cargo anulado, exento o saldado', () => {
    return montar().then(t => {
      const k = cargoSinPagos(t, 100);
      pagoDirecto(t, k, 50);
      const falla = (sql: string, ...p: unknown[]) => expect(() => t.db.db.prepare(sql).run(...p)).toThrow(/supèra eth pagat|crubament barrat/);
      falla(`UPDATE conceptes SET anullat = 1 WHERE id = ?`, k.id);
      falla(`UPDATE conceptes SET exempt = 1 WHERE id = ?`, k.id);
      falla(`UPDATE conceptes SET import = 49 WHERE id = ?`, k.id);
      t.db.db.prepare(`UPDATE conceptes SET import = 50 WHERE id = ?`).run(k.id);
      // Con el pago anulado, sí.
      t.db.db.prepare(`UPDATE cobraments SET anullat = 1, motiu = 'proves' WHERE concepte_id = ?`).run(k.id);
      t.db.db.prepare(`UPDATE conceptes SET saldat = 1 WHERE id = ?`).run(k.id);
      falla(`INSERT INTO cobraments (id, clau, concepte_id, alumne_id, data, metode, import) VALUES ('x1', 'x1', ?, ?, '2026-11-26', 'Efectiu', 1)`, k.id, k.alumne_id);
      t.db.db.prepare(`UPDATE conceptes SET saldat = 0, anullat = 1 WHERE id = ?`).run(k.id);
      expect(() => t.db.db.prepare(`INSERT INTO cobraments (id, clau, concepte_id, alumne_id, data, metode, import) VALUES ('x2', 'x2', ?, ?, '2026-11-26', 'Efectiu', 1)`).run(k.id, k.alumne_id)).toThrow();
    });
  });

  it('temporadas pasadas, solo lectura: cobrar, crubar, ajustar, anular y deshacer pagos → 422', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const k = cargoSinPagos(t, 100);
    pagoDirecto(t, k, 10, 'pasada-1');
    t.db.db.exec(`INSERT INTO temporades (id, nom, inici, fi, estat, config) VALUES ('t-pasada', 'Curs passat', '2024-09-01', '2025-06-30', 'Arxivada', '{}')`);
    t.db.db.prepare(`UPDATE conceptes SET temporada_id = 't-pasada' WHERE id = ?`).run(k.id);
    const cobro = { concepte: k.id, import: 10, data: '2026-11-26', metode: 'Efectiu', peticio: 'pasada-0001' };
    expect((await t.pedir('POST', '/api/admin/cobraments', cobro, { cookie: adm })).estado).toBe(422);
    expect((await t.pedir('POST', '/api/admin/crubar', { conceptes: [k.id], data: '2026-11-26', metode: 'Efectiu', peticio: 'pasada-0002' }, { cookie: adm })).estado).toBe(422);
    expect((await t.pedir('POST', `/api/admin/conceptes/${k.id}/ajustar`, { import: 20, exempt: false, motiu: 'proves' }, { cookie: adm })).estado).toBe(422);
    expect((await t.pedir('POST', `/api/admin/conceptes/${k.id}/anullar`, { motiu: 'proves' }, { cookie: adm })).estado).toBe(422);
    expect((await t.pedir('POST', '/api/admin/cobraments/anullar', { ids: ['cb-pasada-1'], motiu: 'proves' }, { cookie: adm })).estado).toBe(422);
    expect(t.sql(`SELECT count(*) AS n FROM cobraments WHERE concepte_id = ? AND anullat = 0`, k.id)[0].n).toBe(1);
  });
});

describe('M6 · coste del acceso anónimo', () => {
  it('un fallo con una cuenta real escribe como mucho 3 filas (petición por minuto, intento por IP, contador)', async () => {
    const t = await montar();
    await entrarCon(t, 'jep.calvet', '1357');
    const antes = escrituras(t);
    expect((await entrarCon(t, 'jep.calvet', '1357')).estado).toBe(401);
    expect(escrituras(t) - antes).toBeLessThanOrEqual(3);
    const antes2 = escrituras(t);
    expect((await entrarCon(t, 'nadie.existeix', '1357')).estado).toBe(401);
    expect(escrituras(t) - antes2).toBeLessThanOrEqual(3);
  });

  it('intents_usuari se olvida a las 24 h (purga oportunista y al reservar)', async () => {
    const t = await montar();
    for (let i = 0; i < 15; i++) await entrarCon(t, `x${i}-inventat`, '1111', `198.51.100.${i}`);
    expect(t.sql(`SELECT count(*) AS n FROM intents_usuari`)[0].n).toBe(15);
    t.reloj.instante = sumarMin(t.reloj.instante, 24 * 60 + 1);
    // Un acceso correcto purga lo caducado.
    expect((await entrarCon(t, 'aina.portet', PIN_DEMO)).estado).toBe(200);
    expect(t.sql(`SELECT count(*) AS n FROM intents_usuari`)[0].n).toBe(0);
    // Con un bloqueo vigente no se olvida: 3 fallos → 1 min; tampoco antes de 24 h.
    for (let i = 0; i < 3; i++) await entrarCon(t, 'ningun.usuari', '1111', `198.51.100.${50 + i}`);
    t.reloj.instante = sumarMin(t.reloj.instante, 60);
    t.azar.valor = 0;
    await entrarCon(t, 'altre.inexistent', '1111', '198.51.100.99');
    expect(t.sql(`SELECT count(*) AS n FROM intents_usuari`)[0].n).toBe(2);
    // Y al reservar, uno caducado empieza de cero.
    t.reloj.instante = sumarMin(t.reloj.instante, 24 * 60 + 1);
    t.azar.valor = 1;
    await entrarCon(t, 'ningun.usuari', '1111', '198.51.100.100');
    expect(t.sql(`SELECT intents FROM intents_usuari ORDER BY modificat DESC LIMIT 1`)[0].intents).toBe(1);
  });

  it('IPv6: se cuenta por prefijo /64 (los 2^64 direcciones de quien ataca son una sola)', async () => {
    expect(prefijoIp('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1:2::/64');
    expect(prefijoIp('2001:DB8:0001:0002::ffff')).toBe('2001:db8:1:2::/64');
    expect(prefijoIp('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(prefijoIp('::ffff:192.0.2.1')).toBe('192.0.2.1');
    expect(prefijoIp('203.0.113.7')).toBe('203.0.113.7');
    const t = await montar();
    for (let i = 0; i < 20; i++) await entrarCon(t, `ningu.${i}`, '1357', `2001:db8:aa:bb::${(i + 1).toString(16)}`);
    expect((await entrarCon(t, 'pau.arjo', PIN_DEMO, '2001:db8:aa:bb:ffff:ffff:ffff:ffff')).estado).toBe(429);
    expect((await entrarCon(t, 'pau.arjo', PIN_DEMO, '2001:db8:aa:bc::1')).estado).toBe(200);
  });

  it('límite global: 120 peticiones a /api/acceso/* por IP y minuto; el minuto siguiente, otra vez', async () => {
    const t = await montar();
    const rs = await Promise.all(Array.from({ length: 125 }, () => t.pedir('GET', '/api/acceso/sessio', undefined, { ip: '203.0.113.200' })));
    expect(cuenta(rs)).toEqual({ 200: 120, 429: 5 });
    // Otra IP no se ve afectada; tampoco las rutas que no son de acceso.
    expect((await t.pedir('GET', '/api/acceso/sessio', undefined, { ip: '203.0.113.201' })).estado).toBe(200);
    t.reloj.instante = sumarMin(t.reloj.instante, 1);
    expect((await t.pedir('GET', '/api/acceso/sessio', undefined, { ip: '203.0.113.200' })).estado).toBe(200);
  }, 60_000);
});

describe('B1 · secretos ausentes: falla cerrada', () => {
  it('sin PIN_PEBRE, IP_CLAU o IBAN_CLAU válido → 500 genérico y registro en consola (ni código ni activación)', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    for (const [k, v] of [['PIN_PEBRE', undefined], ['PIN_PEBRE', ''], ['IP_CLAU', undefined], ['IBAN_CLAU', 'corta']] as const) {
      const t = await montar();
      const adm = await t.entrar('admin.demo');
      (t.env as unknown as Record<string, unknown>)[k] = v;
      const c = await t.pedir('POST', '/api/admin/monitors/m-quim/codi', {}, { cookie: adm });
      expect(c).toMatchObject({ estado: 500, datos: { error: 'intern', missatge: 'Error deth servidor. Torna-i a ensajar.' } });
      expect((await t.pedir('POST', '/api/acceso/activar', { usuari: 'quim.rius', codi: CODIGO_DEMO, pin: '2468', pin2: '2468' })).estado).toBe(500);
      expect((await entrarCon(t, 'aina.portet', PIN_DEMO)).estado).toBe(500);
    }
    expect(err.mock.calls.some(c => String(c[0]).includes('manca un secret'))).toBe(true);
    vi.restoreAllMocks();
  });
});

describe('B3 · liquidaciones congeladas', () => {
  it('triggers: lo congelado de una liquidación Pagada (o Revisada) no cambia sin transición; las observaciones sí', async () => {
    const t = await montar();
    const db = t.db.db;
    db.exec(`INSERT INTO liquidacions (id, monitor_id, mes, estat, instantania, data_pagament) VALUES ('lq', 'm-aina', '2026-09', 'Pagada', '{"total":1000}', '2026-10-05')`);
    for (const set of [`instantania = '{"total":5}'`, `data_pagament = '2026-10-06'`, `correccions = '[{"x":1}]'`, `data_enviament = '2026-10-01'`]) {
      expect(() => db.exec(`UPDATE liquidacions SET ${set} WHERE id = 'lq'`)).toThrow(/barrada/);
    }
    db.exec(`UPDATE liquidacions SET observacions = 'Transferéncia feta' WHERE id = 'lq'`);
    // Corrección (Pagada → Revisada con una corrección nueva): permitida, sin tocar la instantánea.
    expect(() => db.exec(`UPDATE liquidacions SET estat = 'Revisada', data_pagament = NULL, correccions = '[{"motiu":"x"}]', instantania = '{"total":1}' WHERE id = 'lq'`)).toThrow(/barrada/);
    db.exec(`UPDATE liquidacions SET estat = 'Revisada', data_pagament = NULL, correccions = '[{"motiu":"x"}]' WHERE id = 'lq'`);
    expect(() => db.exec(`UPDATE liquidacions SET instantania = '{"total":2}' WHERE id = 'lq'`)).toThrow(/barrada/);
  });

  it('pasar a Revisada con una sesión cambiada entre la lectura y el lote → 409 (no se congela nada desfasado)', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const mes = '2026-11';
    const liq = await t.pedir('GET', `/api/admin/liquidacions?mes=${mes}`, undefined, { cookie: adm });
    const r = liq.datos.resumenes.find((x: { estado: string; pendientes: number; sinTarifa: number; sesiones: number }) => x.estado === 'Borrador' && !x.pendientes && !x.sinTarifa && x.sesiones > 0);
    expect(r).toBeTruthy();
    expect((await t.pedir('POST', '/api/admin/liquidacions/estat', { mes, monitorId: r.monitorId, desti: 'Enviada' }, { cookie: adm })).estado).toBe(200);
    const ses = t.sql(`SELECT id FROM sessions WHERE monitor_id = ? AND substr(data, 1, 7) = ? LIMIT 1`, r.monitorId, mes)[0];
    t.db.antesDeLote = () => {
      t.db.antesDeLote = null;
      t.db.db.prepare(`UPDATE sessions SET minuts = minuts + 30, versio = versio + 1 WHERE id = ?`).run(ses.id);
    };
    const res = await t.pedir('POST', '/api/admin/liquidacions/estat', { mes, monitorId: r.monitorId, desti: 'Revisada' }, { cookie: adm });
    expect(res.estado).toBe(409);
    expect(t.sql(`SELECT estat FROM liquidacions WHERE monitor_id = ? AND mes = ?`, r.monitorId, mes)[0].estat).toBe('Enviada');
    // Sin cambios entre medias, sí.
    expect((await t.pedir('POST', '/api/admin/liquidacions/estat', { mes, monitorId: r.monitorId, desti: 'Revisada' }, { cookie: adm })).estado).toBe(200);
  });

  it('un monitor no cambia una sesión si su mes pasa a Enviada entre la lectura y el lote → 409', async () => {
    const t = await montar();
    const aina = await t.entrar('aina.portet');
    const ses = t.sql(`SELECT id, data FROM sessions WHERE monitor_id = 'm-aina' AND data <= '2026-11-26' AND tipus = 'Ordinària' ORDER BY data DESC LIMIT 1`)[0] as { id: string; data: string };
    t.db.antesDeLote = () => {
      t.db.antesDeLote = null;
      t.db.db.prepare(`INSERT INTO liquidacions (id, monitor_id, mes, estat) VALUES ('lq-env', 'm-aina', ?, 'Enviada')`).run(ses.data.slice(0, 7));
    };
    const r = await t.pedir('POST', `/api/monitor/sessions/${ses.id}/hora`, { inici: '17:00', fi: '18:15' }, { cookie: aina });
    expect(r.estado).toBe(409);
    expect(t.sql(`SELECT fi FROM sessions WHERE id = ?`, ses.id)[0].fi).not.toBe('18:15');
  });
});

describe('B4 y cabeceras', () => {
  it('_headers: CSP estricta, frame-ancestors, Referrer-Policy, Permissions-Policy, nosniff y HSTS para todo el sitio', () => {
    const h = leerFichero('public/_headers');
    const csp = /Content-Security-Policy: (.+)/.exec(h)![1];
    for (const d of ["default-src 'self'", "script-src 'self'", "img-src 'self' data: blob:", "connect-src 'self'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'self'", "object-src 'none'"]) expect(csp).toContain(d);
    expect(csp).not.toMatch(/googleapis|gstatic|unsafe-eval/);
    expect(h).toMatch(/Referrer-Policy: no-referrer/);
    expect(h).toMatch(/Permissions-Policy: .*camera=\(\).*microphone=\(\).*geolocation=\(\)/);
    expect(h).toMatch(/X-Content-Type-Options: nosniff/);
    expect(h).toMatch(/Strict-Transport-Security: max-age=\d+/);
    const html = leerFichero('index.html');
    expect(html).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
  });

  it('el documento del calendario: CSP sandbox, nosniff y PDF como descarga', async () => {
    const t = await montar();
    const adm = await t.entrar('admin.demo');
    const pdf = `%PDF-1.4\n${'x'.repeat(200)}\n%%EOF`;
    const temporadaId = String(t.sql(`SELECT id FROM temporades WHERE estat = 'Activa'`)[0].id);
    const sub = await t.pedir('POST', '/api/admin/calendari/document', { temporadaId, nom: 'calendari.pdf', mime: 'application/pdf', contingut: btoa(pdf) }, { cookie: adm });
    expect(sub.estado).toBe(201);
    const r = await t.pedir('GET', `/api/admin/documents/${sub.datos.documento.id}`, undefined, { cookie: adm });
    expect(r.estado).toBe(200);
    expect(r.cabeceras.get('Content-Security-Policy')).toMatch(/^sandbox; default-src 'none'/);
    expect(r.cabeceras.get('Content-Disposition')).toMatch(/^attachment; filename="calendari.pdf"/);
    expect(r.cabeceras.get('X-Content-Type-Options')).toBe('nosniff');
  });

  it('las respuestas JSON de la API llevan nosniff y una CSP que no deja pintarlas ni enmarcarlas', async () => {
    const t = await montar();
    const r = await t.pedir('GET', '/api/acceso/sessio');
    expect(r.cabeceras.get('X-Content-Type-Options')).toBe('nosniff');
    expect(r.cabeceras.get('Content-Security-Policy')).toBe("default-src 'none'; frame-ancestors 'none'");
  });
});

describe('B5 · sesiones de monitor: 14 días sin usarla', () => {
  it('se mantiene viva usándola; a los 14 días sin usarla caduca; nunca más de 30 días', async () => {
    const t = await montar();
    const ck = await t.entrar('aina.portet');
    const jo = () => t.pedir('GET', '/api/acceso/jo', undefined, { cookie: ck });
    t.reloj.instante = sumarMin(t.reloj.instante, 13 * 24 * 60);
    expect((await jo()).estado).toBe(200);
    t.reloj.instante = sumarMin(t.reloj.instante, 13 * 24 * 60);
    expect((await jo()).estado).toBe(200);
    // 30 días desde la entrada: caducidad absoluta aunque se use.
    t.reloj.instante = sumarMin(t.reloj.instante, 4 * 24 * 60 + 1);
    expect((await jo()).estado).toBe(401);

    const ck2 = await t.entrar('pau.arjo');
    t.reloj.instante = sumarMin(t.reloj.instante, 14 * 24 * 60 + 1);
    expect((await t.pedir('GET', '/api/acceso/jo', undefined, { cookie: ck2 })).estado).toBe(401);
  });
  it('el último uso se apunta como mucho una vez por hora', async () => {
    const t = await montar();
    const ck = await t.entrar('aina.portet');
    const antes = escrituras(t);
    for (let i = 0; i < 5; i++) await t.pedir('GET', '/api/acceso/jo', undefined, { cookie: ck });
    // Solo el contador de peticiones por minuto (una fila, UPSERT): ninguna de sesión.
    expect(escrituras(t) - antes).toBe(5);
  });
});

describe('B6, B7 · entrada mal formada', () => {
  it('PoC del informe: «%» mal formado en la ruta → 400 (no 500)', async () => {
    const t = await montar();
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = await t.pedir('GET', '/api/lista/%E0%A4%A');
    expect(r.estado).toBe(400);
    expect(err).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
  it('cuerpo por trozos sin Content-Length: se corta al pasar el límite mientras se lee (413)', async () => {
    let enviados = 0;
    const trozo = new TextEncoder().encode('x'.repeat(64 * 1024));
    const cuerpo = new ReadableStream<Uint8Array>({
      pull(c) {
        enviados += trozo.byteLength;
        if (enviados > 10 * 1024 * 1024) c.close(); else c.enqueue(trozo);
      },
    });
    const req = new Request(`${ORIGEN}/api/x`, { method: 'POST', body: cuerpo, duplex: 'half' } as RequestInit);
    await expect(leerCuerpo(req, 1000)).rejects.toMatchObject({ estado: 413 });
    expect(enviados).toBeLessThan(200 * 1024);
    // Y por la API entera: un POST de acceso con cuerpo enorme por trozos.
    const t = await montar();
    const grande = new ReadableStream<Uint8Array>({ pull(c) { c.enqueue(trozo); } });
    const r = await manejar(new Request(`${ORIGEN}/api/acceso/entrar`, {
      method: 'POST', body: grande, duplex: 'half', headers: { 'X-AEE': '1', 'Content-Type': 'application/json', Origin: ORIGEN, 'CF-Connecting-IP': '192.0.2.9' },
    } as RequestInit), t.env);
    expect(r.status).toBe(413);
  });
});

describe('B8 · búsqueda «a pròva»', () => {
  it('≥ 3 letras, máx. 10, solo nombre y grupo; cada búsqueda queda en el registro', async () => {
    const t = await montar();
    const tok = await t.entrar('aina.portet');
    const ara = await t.pedir('GET', '/api/monitor/ara', undefined, { cookie: tok });
    const ses = ara.datos.estat.sesiones.find((s: { monitorId: string }) => s.monitorId === 'm-aina');
    const ruta = `/api/lista/${ses.id}/cerca`;
    expect((await t.pedir('GET', `${ruta}?q=al`, undefined, { cookie: tok })).datos.alumnes).toEqual([]);
    const r = await t.pedir('GET', `${ruta}?q=exe`, undefined, { cookie: tok });
    expect(r.datos.alumnes.length).toBeLessThanOrEqual(10);
    for (const a of r.datos.alumnes) expect(Object.keys(a).sort()).toEqual(['clase', 'id', 'nombre']);
    expect(t.sql(`SELECT actor_id, detall FROM registre WHERE accio = 'Cèrca d’alumne a pròva'`)).toEqual([{ actor_id: 'm-aina', detall: `«exe» · ${r.datos.alumnes.length} resultat(s)` }]);
  });
});

describe('B9 · ningún fallo se pierde con contención', () => {
  it('2 fallos simultáneos → 2 intentos contados (incremento atómico, sin bucle de reintentos)', async () => {
    const t = await montar();
    const rs = await Promise.all([entrarCon(t, 'nuri.bonet', '1357', '192.0.2.1'), entrarCon(t, 'nuri.bonet', '2468', '192.0.2.2')]);
    expect(rs.map(r => r.estado)).toEqual([401, 401]);
    expect(rs[0].datos.missatge).toBe(ERROR_ACCESO);
    expect(cred(t, 'm-nuri').intents).toBe(2);
    const bloq = await Promise.all(Array.from({ length: 4 }, (_, i) => entrarCon(t, 'nuri.bonet', String(7000 + i), `192.0.2.${10 + i}`)));
    expect(cuenta(bloq)).toEqual({ 401: 1, 429: 3 });
    expect(bloq.filter(r => r.estado === 429).every(r => r.datos.missatge === MENSAJE_PAUSA || r.datos.missatge === MENSAJE_BLOQUEO)).toBe(true);
  });
});
