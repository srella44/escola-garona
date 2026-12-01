// Esquema D1 de la AEE (migrations/aee): se aplica a un SQLite en memoria (node:sqlite) con las
// claves foráneas activas, como en D1, y se comprueba que la base rechaza lo que las reglas prohíben.
// En JS para no depender de los tipos de Node; datos ficticios.
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { SIGUIENTE_ESTADO, claveAlumno } from '../src/index';

const DIR = new URL('../../../migrations/aee/', import.meta.url);

function base() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  for (const f of readdirSync(DIR).filter(x => x.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, DIR), 'utf8'));
  const run = (sql, ...p) => db.prepare(sql).run(...p);
  const falla = (sql, ...p) => expect(() => run(sql, ...p)).toThrow();
  const config = JSON.stringify({ cuotaSocio: 3000, precioPack: 18000, etiquetaPack: 'Pack (demo)', packIncluye: ['a1'], anualEsperado: 10000, mensualSugerido: 1250, mensualSugeridoTarde: 1500, anualSugerido: 10000 });
  run(`INSERT INTO temporades (id, nom, inici, fi, config) VALUES ('t1', 'Curs demo', '2026-09-14', '2027-06-22', ?)`, config);
  run(`INSERT INTO activitats (id, nom, franja, tipus_tarifa) VALUES ('a1', 'Escacs (demo)', 'Primària', 'monitor')`);
  run(`INSERT INTO horaris (id, activitat_id, desde, dies, inici, fi) VALUES ('h1', 'a1', '2026-09-14', '[2,4]', '16:30', '17:30')`);
  for (const [id, u] of [['m1', 'aina.demo'], ['m2', 'jep.demo'], ['adm', 'admin.demo']]) {
    run(`INSERT INTO monitors (id, nom, usuari, rol) VALUES (?, ?, ?, 'Monitor')`, id, `${u} (demo)`, u);
  }
  run(`INSERT INTO assignacions (id, activitat_id, monitor_id, placa, desde) VALUES ('as1', 'a1', 'm1', 1, '2026-09-14')`);
  run(`INSERT INTO alumnes (id, nom, classe, clau_nom) VALUES ('al1', 'Arnau Exemple', '3au A', ?)`, claveAlumno('Arnau Exemple', '3au A'));
  return { db, run, falla };
}
const sesion = (run, clau, data, placa, monitor = 'm1', extra = {}) => run(
  `INSERT INTO sessions (id, clau, activitat_id, data, placa, inici, fi, minuts, titular_id, monitor_id, tipus, aprovacio)
   VALUES (?, ?, 'a1', ?, ?, '16:30', '17:30', 60, ?, ?, ?, ?)`,
  clau, clau, data, placa, monitor, monitor, extra.tipus ?? (placa === null ? 'Extraordinària' : 'Ordinària'), placa === null ? 'Pendenta' : null,
);

describe('esquema D1 de la AEE', () => {
  it('crea todas las tablas', () => {
    const { db } = base();
    const tablas = db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).all().map(r => r.name);
    expect(tablas).toEqual([
      'activitats', 'ajustos', 'alumnes', 'assignacions', 'assistencia', 'cobraments', 'conceptes', 'credencials', 'dies_non_lectius',
      'documents', 'horaris', 'inscripcions', 'intents_ip', 'intents_usuari', 'liquidacions', 'monitors', 'parametres', 'peticions_ip', 'preparacio_temporada', 'proves', 'registre', 'sessions', 'sessions_auth',
      'socis', 'substitucions_temporals', 'tarifes', 'temporades',
    ]);
  });

  it('«Nau cors»: una sola temporada preparada, nunca la activa, plan JSON', () => {
    const { run, falla } = base();
    run(`INSERT INTO temporades (id, nom, inici, fi, estat, config) VALUES ('t2', 'Curs 2', '2027-09-13', '2028-06-22', 'Arxivada', '{}')`);
    run(`INSERT INTO temporades (id, nom, inici, fi, estat, config) VALUES ('t3', 'Curs 3', '2028-09-13', '2029-06-22', 'Arxivada', '{}')`);
    falla(`INSERT INTO preparacio_temporada (temporada_id, pla) VALUES ('t1', '{}')`);
    falla(`INSERT INTO preparacio_temporada (temporada_id, pla) VALUES ('t2', '[]')`);
    run(`INSERT INTO preparacio_temporada (temporada_id, pla) VALUES ('t2', '{"config":{}}')`);
    falla(`INSERT INTO preparacio_temporada (temporada_id, pla) VALUES ('t3', '{}')`);
    falla(`INSERT INTO preparacio_temporada (temporada_id, pla) VALUES ('nada', '{}')`);
  });

  it('migración 0005: motivo de saldado, descripción, temporada descartada (nunca activa ni preparable)', () => {
    const { db, run, falla } = base();
    run(`UPDATE activitats SET descripcio = 'Descripcion ficticia' WHERE id = 'a1'`);
    falla(`UPDATE activitats SET descripcio = ? WHERE id = 'a1'`, 'x'.repeat(2001));
    run(`INSERT INTO temporades (id, nom, inici, fi, estat, config) VALUES ('t2', 'Curs 2', '2027-09-13', '2028-06-22', 'Arxivada', '{}')`);
    run(`INSERT INTO preparacio_temporada (temporada_id, pla) VALUES ('t2', '{}')`);
    run(`DELETE FROM preparacio_temporada WHERE temporada_id = 't2'`);
    run(`UPDATE temporades SET descartada = 1 WHERE id = 't2'`);
    falla(`INSERT INTO preparacio_temporada (temporada_id, pla) VALUES ('t2', '{}')`);
    run(`UPDATE temporades SET estat = 'Arxivada' WHERE id = 't1'`);
    falla(`UPDATE temporades SET estat = 'Activa' WHERE id = 't2'`);
    run(`UPDATE temporades SET estat = 'Activa' WHERE id = 't1'`);
    falla(`UPDATE temporades SET descartada = 1 WHERE id = 't1'`);
    const cols = db.prepare(`SELECT name FROM pragma_table_info('conceptes')`).all().map(r => r.name);
    expect(cols).toContain('saldat_motiu');
  });

  it('una sesión por actividad, fecha y plaza; las extras por clave', () => {
    const { run, falla } = base();
    sesion(run, 'a1|2026-11-03|p1', '2026-11-03', 1);
    falla(`INSERT INTO sessions (id, clau, activitat_id, data, placa, inici, fi, minuts, titular_id, monitor_id, tipus)
           VALUES ('otra', 'otra-clau', 'a1', '2026-11-03', 1, '17:00', '18:00', 60, 'm1', 'm1', 'Ordinària')`);
    sesion(run, 'a1|2026-11-03|x1', '2026-11-03', null);
    sesion(run, 'a1|2026-11-03|x2', '2026-11-03', null);
    falla(`UPDATE sessions SET clau = 'a1|2026-11-03|p1' WHERE id = 'a1|2026-11-03|x2'`);
    // Coherencia: una ordinaria no lleva aprobación; validación solo en sustituciones; tipos y fechas válidos.
    falla(`UPDATE sessions SET aprovacio = 'Aprovada' WHERE id = 'a1|2026-11-03|p1'`);
    falla(`UPDATE sessions SET validacio = 'Pendenta' WHERE id = 'a1|2026-11-03|p1'`);
    falla(`UPDATE sessions SET tipus = 'Normau' WHERE id = 'a1|2026-11-03|p1'`);
    falla(`UPDATE sessions SET data = '3/11/2026' WHERE id = 'a1|2026-11-03|p1'`);
    falla(`UPDATE sessions SET monitor_id = 'nadie' WHERE id = 'a1|2026-11-03|p1'`);
    run(`UPDATE sessions SET monitor_id = 'm2', substitucio = 1, validacio = 'Pendenta' WHERE id = 'a1|2026-11-03|p1'`);
  });

  it('el registro solo admite añadir', () => {
    const { run, falla } = base();
    run(`INSERT INTO registre (actor_id, actor_nom, accio, detall) VALUES ('adm', 'Admin (demo)', 'Prova', 'x')`);
    falla(`UPDATE registre SET detall = 'y'`);
    falla(`DELETE FROM registre`);
  });

  it('asignaciones sin solapes de plaza ni de monitor', () => {
    const { run, falla } = base();
    falla(`INSERT INTO assignacions (id, activitat_id, monitor_id, placa, desde) VALUES ('as2', 'a1', 'm2', 1, '2026-12-01')`);
    falla(`INSERT INTO assignacions (id, activitat_id, monitor_id, placa, desde) VALUES ('as2', 'a1', 'm1', 2, '2026-12-01')`);
    run(`UPDATE assignacions SET fins = '2026-11-30' WHERE id = 'as1'`);
    run(`INSERT INTO assignacions (id, activitat_id, monitor_id, placa, desde) VALUES ('as2', 'a1', 'm2', 1, '2026-12-01')`);
    falla(`UPDATE assignacions SET fins = NULL WHERE id = 'as1'`);
  });

  it('una sola temporada activa', () => {
    const { run, falla } = base();
    falla(`INSERT INTO temporades (id, nom, inici, fi, config) VALUES ('t2', 'Curs 2', '2027-09-13', '2028-06-22', '{}')`);
    run(`INSERT INTO temporades (id, nom, inici, fi, estat, config) VALUES ('t2', 'Curs 2', '2027-09-13', '2028-06-22', 'Arxivada', '{}')`);
    falla(`INSERT INTO temporades (id, nom, inici, fi, estat, config) VALUES ('t3', 'Mal', '2027-09-13', '2027-06-22', 'Arxivada', '{}')`);
  });

  it('liquidación: una por monitor y mes, los 4 estados y sin saltar pasos', () => {
    const { run, falla } = base();
    run(`INSERT INTO liquidacions (id, monitor_id, mes) VALUES ('l1', 'm1', '2026-11')`);
    falla(`INSERT INTO liquidacions (id, monitor_id, mes) VALUES ('l2', 'm1', '2026-11')`);
    falla(`INSERT INTO liquidacions (id, monitor_id, mes, estat) VALUES ('l3', 'm2', '2026-11', 'Manada')`);
    const pasa = (estat, extra = '') => run(`UPDATE liquidacions SET estat = '${estat}'${extra} WHERE id = 'l1'`);
    expect(() => pasa('Revisada', `, instantania = '{}'`)).toThrow();
    pasa('Enviada');
    expect(() => pasa('Revisada')).toThrow(); // sin instantánea
    pasa('Revisada', `, instantania = '{"total":1000}'`);
    expect(() => pasa('Pagada')).toThrow(); // sin fecha de pago
    pasa('Pagada', `, data_pagament = '2026-12-05'`);
    expect(() => pasa('Revisada')).toThrow(); // reabrir un pago exige corrección
    pasa('Revisada', `, data_pagament = NULL, correccions = json_array(json_object('motiu', 'Error (demo)'))`);
    pasa('Enviada');
    // Las transiciones de la base son las de la regla (más las dos vueltas atrás con motivo).
    expect(Object.entries(SIGUIENTE_ESTADO).filter(([, b]) => b).map(([a, b]) => `${a}→${b}`)).toEqual(['Borrador→Enviada', 'Enviada→Revisada', 'Revisada→Pagada']);
  });

  it('un mes cerrado no admite cambios en sesiones ni ajustes', () => {
    const { run, falla } = base();
    sesion(run, 'a1|2026-11-03|p1', '2026-11-03', 1);
    run(`INSERT INTO ajustos (id, monitor_id, mes, motiu, import) VALUES ('aj1', 'm1', '2026-11', 'Material (demo)', 1500)`);
    falla(`INSERT INTO ajustos (id, monitor_id, mes, motiu, import) VALUES ('aj2', 'm1', '2026-11', 'Sense import', 0)`);
    run(`INSERT INTO liquidacions (id, monitor_id, mes, estat) VALUES ('l1', 'm1', '2026-11', 'Enviada')`);
    run(`UPDATE liquidacions SET estat = 'Revisada', instantania = '{}' WHERE id = 'l1'`);
    falla(`UPDATE sessions SET tipus = 'Cancelada' WHERE id = 'a1|2026-11-03|p1'`);
    falla(`DELETE FROM sessions WHERE id = 'a1|2026-11-03|p1'`);
    expect(() => sesion(run, 'a1|2026-11-05|p1', '2026-11-05', 1)).toThrow();
    falla(`INSERT INTO ajustos (id, monitor_id, mes, motiu, import) VALUES ('aj3', 'm1', '2026-11', 'Tard (demo)', 500)`);
    falla(`DELETE FROM ajustos WHERE id = 'aj1'`);
    // Otro monitor u otro mes, sí.
    sesion(run, 'a1|2026-12-01|p1', '2026-12-01', 1);
    run(`UPDATE liquidacions SET estat = 'Enviada', instantania = NULL WHERE id = 'l1'`);
    run(`UPDATE sessions SET tipus = 'Cancelada' WHERE id = 'a1|2026-11-03|p1'`);
  });

  it('cargos y pagos: clave única, idempotencia, sin pasarse del pendiente, solo anular', () => {
    const { run, falla } = base();
    run(`INSERT INTO inscripcions (id, temporada_id, alumne_id, activitat_id, inici, fi, frequencia, import) VALUES ('i1', 't1', 'al1', 'a1', '2026-10-01', '2027-05-31', 'Mensuau', 1250)`);
    falla(`INSERT INTO inscripcions (id, temporada_id, alumne_id, activitat_id, inici, fi, frequencia, import) VALUES ('i2', 't1', 'al1', 'a1', '2027-01-01', '2027-05-31', 'Mensuau', 1250)`);
    falla(`INSERT INTO inscripcions (id, temporada_id, alumne_id, activitat_id, pack, inici, fi, frequencia, import) VALUES ('i3', 't1', 'al1', 'a1', 1, '2026-10-01', '2027-05-31', 'Pack', 18000)`);
    const concepte = (id, clau) => run(`INSERT INTO conceptes (id, clau, temporada_id, alumne_id, tipus, activitat_id, inscripcio_id, periode, etiqueta, original, import)
      VALUES (?, ?, 't1', 'al1', 'activitat', 'a1', 'i1', '2026-11', 'Escacs · noveme', 1250, 1250)`, id, clau);
    concepte('c1', 't1|al1|a1|i1|2026-11');
    expect(() => concepte('c2', 't1|al1|a1|i1|2026-11')).toThrow();
    falla(`DELETE FROM conceptes WHERE id = 'c1'`);
    falla(`DELETE FROM inscripcions WHERE id = 'i1'`);
    const cobro = (id, clau, imp) => run(`INSERT INTO cobraments (id, clau, concepte_id, alumne_id, data, metode, import) VALUES (?, ?, 'c1', 'al1', '2026-11-05', 'Efectiu', ?)`, id, clau, imp);
    cobro('cb1', 't1|req-1', 1000);
    falla(`INSERT INTO cobraments (id, clau, concepte_id, alumne_id, data, metode, import) VALUES ('cb6', 't1|req-5', 'c1', 'al1', '2026-11-05', 'Bizum', 1)`); // método no válido (queda pendiente)
    expect(() => cobro('cb2', 't1|req-1', 1000)).toThrow(); // misma petición
    expect(() => cobro('cb3', 't1|req-2', 251)).toThrow(); // supera el pendiente (250)
    cobro('cb4', 't1|req-3', 250);
    falla(`UPDATE cobraments SET import = 10 WHERE id = 'cb1'`);
    falla(`UPDATE cobraments SET anullat = 1 WHERE id = 'cb1'`); // sin motivo
    run(`UPDATE cobraments SET anullat = 1, motiu = 'Error (demo)' WHERE id = 'cb1'`);
    falla(`UPDATE cobraments SET anullat = 0, motiu = '' WHERE id = 'cb1'`);
    falla(`DELETE FROM cobraments WHERE id = 'cb4'`);
    cobro('cb5', 't1|req-4', 1000); // tras anular, vuelve a haber pendiente
  });

  it('socios, tarifas, asistencia, pruebas y censo sin duplicados', () => {
    const { run, falla } = base();
    run(`INSERT INTO socis (id, temporada_id, alumne_id, soci, import) VALUES ('s1', 't1', 'al1', 1, 3000)`);
    falla(`INSERT INTO socis (id, temporada_id, alumne_id, soci, import) VALUES ('s2', 't1', 'al1', 0, 0)`);
    run(`INSERT INTO tarifes (id, temporada_id, activitat_id, frequencia, import) VALUES ('tf1', 't1', 'a1', 'Mensuau', 1250)`);
    falla(`INSERT INTO tarifes (id, temporada_id, activitat_id, frequencia, import) VALUES ('tf2', 't1', 'a1', 'Mensuau', 1500)`);
    falla(`INSERT INTO tarifes (id, temporada_id, activitat_id, frequencia, import) VALUES ('tf3', 't1', 'a1', 'Pack', 1500)`);
    sesion(run, 'a1|2026-11-03|p1', '2026-11-03', 1);
    run(`INSERT INTO assistencia (id, sessio_id, alumne_id, estat) VALUES ('as-1', 'a1|2026-11-03|p1', 'al1', 'PRESENT')`);
    falla(`INSERT INTO assistencia (id, sessio_id, alumne_id, estat) VALUES ('as-2', 'a1|2026-11-03|p1', 'al1', 'ABSENT')`);
    const prova = id => run(`INSERT INTO proves (id, sessio_id, activitat_id, alumne_id, data, monitor_id) VALUES (?, 'a1|2026-11-03|p1', 'a1', 'al1', '2026-11-03', 'm1')`, id);
    prova('p1');
    expect(() => prova('p2')).toThrow();
    run(`UPDATE proves SET estat = 'Anullada' WHERE id = 'p1'`);
    prova('p3');
    falla(`UPDATE proves SET estat = 'Inscrit' WHERE id = 'p3'`); // sin inscripción
    falla(`INSERT INTO alumnes (id, nom, classe, clau_nom) VALUES ('al2', 'ARNAU exemple', '3au a', ?)`, claveAlumno('ARNAU exemple', '3au a'));
  });

  it('credenciales coherentes y tokens únicos', () => {
    const { run, falla } = base();
    run(`INSERT INTO credencials (monitor_id) VALUES ('m1')`);
    falla(`UPDATE credencials SET pin_hash = 'abc' WHERE monitor_id = 'm1'`); // sin sal ni iteraciones
    run(`UPDATE credencials SET pin_hash = 'abc', pin_salt = 'def', pin_iteracions = 100000 WHERE monitor_id = 'm1'`);
    falla(`UPDATE credencials SET codi_activacio_hash = 'x', codi_activacio_salt = 'y' WHERE monitor_id = 'm1'`); // código sin caducidad
    falla(`UPDATE credencials SET pin_iteracions = 1000 WHERE monitor_id = 'm1'`);
    run(`INSERT INTO sessions_auth (id, token_hash, monitor_id, caduca) VALUES ('sa1', 'h1', 'm1', '2099-01-01T00:00:00.000Z')`);
    falla(`INSERT INTO sessions_auth (id, token_hash, monitor_id, caduca) VALUES ('sa2', 'h1', 'm2', '2099-01-01T00:00:00.000Z')`);
    falla(`INSERT INTO sessions_auth (id, token_hash, monitor_id, caduca) VALUES ('sa3', 'h3', 'm2', '2000-01-01T00:00:00.000Z')`);
    falla(`INSERT INTO monitors (id, nom, usuari, rol) VALUES ('m9', 'Dup', 'aina.demo', 'Monitor')`);
    falla(`INSERT INTO monitors (id, nom, usuari, rol) VALUES ('m9', 'Majuscules', 'Aina.Demo2', 'Monitor')`);
  });

  it('documentos: uno actual por temporada, tipos y tamaño acotados, nunca se borran ni cambian', () => {
    const { run, falla } = base();
    const pdf = Uint8Array.from('%PDF-1.4 ficticiu', c => c.charCodeAt(0));
    const doc = (id, actual = 1, mime = 'application/pdf', b = pdf, mida = b.length) => run(
      `INSERT INTO documents (id, temporada_id, tipus, nom, mime, mida, contingut, actual, pujat_per) VALUES (?, 't1', 'calendari', 'calendari.pdf', ?, ?, ?, ?, 'adm')`,
      id, mime, mida, b, actual);
    doc('d1');
    expect(() => doc('d2')).toThrow(); // dos actuales
    run(`UPDATE documents SET actual = 0 WHERE id = 'd1'`);
    doc('d2');
    falla(`UPDATE documents SET actual = 1 WHERE id = 'd1'`);
    falla(`UPDATE documents SET nom = 'auta.pdf' WHERE id = 'd2'`);
    falla(`DELETE FROM documents WHERE id = 'd1'`);
    expect(() => doc('d3', 0, 'text/html')).toThrow();
    expect(() => doc('d4', 0, 'application/pdf', pdf, pdf.length + 1)).toThrow(); // mida ≠ contingut
    const gran = new Uint8Array(1_900_001);
    expect(() => doc('d5', 0, 'application/pdf', gran)).toThrow();
    falla(`INSERT INTO documents (id, temporada_id, tipus, nom, mime, mida, contingut) VALUES ('d6', 't9', 'calendari', 'x.pdf', 'application/pdf', 1, x'25')`);
  });
});
