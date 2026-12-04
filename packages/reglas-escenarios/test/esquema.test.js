// Esquema D1 «escola» (migrations/escola): se aplica a un SQLite en memoria (node:sqlite) con las claves
// foráneas activas, como en D1, y se comprueba que la base rechaza lo que las reglas prohíben aunque un
// endpoint se equivoque: una elección por turno, nadie repite, cupos 3/4.ª/dirección, trimestre barrado,
// evaluación acabada, versiones y registro de solo añadir. En JS para no depender de los tipos de Node.
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';

const DIR = new URL('../../../migrations/escola/', import.meta.url);

function base() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  for (const f of readdirSync(DIR).filter(x => x.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, DIR), 'utf8'));
  const run = (sql, ...p) => db.prepare(sql).run(...p);
  const falla = (re, sql, ...p) => expect(() => run(sql, ...p)).toThrow(re);
  run(`INSERT INTO cursos (id, nom, estat) VALUES ('c26', '2026–2027', 'Actiu')`);
  run(`INSERT INTO trimestres (id, curs_id, numero, nom, mode) VALUES ('t1', 'c26', 1, '1èr trimèstre', 'rubrica'), ('t2', 'c26', 2, '2au trimèstre', 'escrita')`);
  run(`INSERT INTO docents (id, nom, usuari, rol) VALUES ('d1', 'Mèstra demo', 'mestra.demo', 'mestre'), ('d2', 'Direccion demo', 'direccio.demo', 'admin')`);
  for (const [id, nivell, grup] of [['4a', '4au', 'A'], ['4b', '4au', 'B'], ['5a', '5au', 'A']]) {
    run(`INSERT INTO classes (id, curs_id, nivell, grup, nom, tutor_id) VALUES (?, 'c26', ?, ?, ?, 'd1')`, id, nivell, grup, `${nivell} ${grup}`);
  }
  for (let i = 1; i <= 8; i++) {
    for (const c of ['4a', '4b', '5a']) {
      run(`INSERT INTO alumnes (id, nom, usuari) VALUES (?, ?, ?)`, `${c}-${i}`, `Alumne ficticí ${c}-${i}`, `x.demo${c}${i}`);
      run(`INSERT INTO matricules (alumne_id, curs_id, classe_id) VALUES (?, 'c26', ?)`, `${c}-${i}`, c);
    }
  }
  run(`INSERT INTO escenaris (id, nom, color) VALUES ('e1', 'Laboratòri', '#2779AE'), ('e2', 'Òrt', '#527B2A')`);
  run(`INSERT INTO rubriques (id, etapa, versio, nom) VALUES ('r1', 'Cicle superior', 1, 'Rubrica demo')`);
  run(`INSERT INTO indicadors (id, rubrica_id, ordre, codi, texte, bloc, bloc_titol, area, area_titol) VALUES ('i1', 'r1', 1, '1', 'Indicador demo', 'A1', 'Blòc', 'AA', 'Area')`);
  /** Elección de `alumne` en el turno 1 del 1.er trimestre. */
  const elegir = (alumne, escenari = 'e1', placa = 'normal', motiu = null, torn = 1, trimestre = 't1') => run(
    `INSERT INTO eleccions (id, alumne_id, classe_id, trimestre_id, torn, escenari_id, origen, estat, placa, motiu) VALUES (?, ?, ?, ?, ?, ?, 'Mèstre', 'Enregistrada', ?, ?)`,
    `el-${alumne}-${trimestre}-${torn}`, alumne, alumne.split('-')[0], trimestre, torn, escenari, placa, motiu);
  return { db, run, falla, elegir };
}

describe('esquema D1 «escola»', () => {
  it('crea las tablas', () => {
    const { db } = base();
    const tablas = db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).all().map(r => r.name);
    expect(tablas).toEqual([
      'ajustos', 'alumnes', 'avisos_descartats', 'caratules', 'classes', 'claus_enllac', 'configuracio', 'credencials', 'cursos', 'docents', 'eleccions', 'escenaris', 'escenaris_etapa', 'indicadors',
      'informes', 'intents_ip', 'intents_usuari', 'matricules', 'notes', 'participacions', 'peticions_ip', 'registre', 'rubriques', 'sessions_alumne',
      'sessions_auth', 'substitucions', 'torns', 'trimestres', 'versions_text',
    ]);
  });

  it('carátulas: tipo, tamaño y versión; forma de las carátulas en la configuración', () => {
    const { db, run, falla } = base();
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47]);
    run(`INSERT INTO caratules (escenari_id, mime, mida, contingut, versio) VALUES ('e1', 'image/png', 4, ?, 'abcdef0123456789')`, png);
    falla(/UNIQUE|PRIMARY/, `INSERT INTO caratules (escenari_id, mime, mida, contingut, versio) VALUES ('e1', 'image/png', 4, ?, 'abcdef0123456789')`, png);
    falla(/CHECK/, `INSERT INTO caratules (escenari_id, mime, mida, contingut, versio) VALUES ('e2', 'image/svg+xml', 4, ?, 'abcdef0123456789')`, png);
    falla(/CHECK/, `INSERT INTO caratules (escenari_id, mime, mida, contingut, versio) VALUES ('e2', 'image/png', 5, ?, 'abcdef0123456789')`, png);
    falla(/CHECK/, `INSERT INTO caratules (escenari_id, mime, mida, contingut, versio) VALUES ('e2', 'image/png', 4, ?, 'NO-HEX!!')`, png);
    falla(/FOREIGN KEY/, `INSERT INTO caratules (escenari_id, mime, mida, contingut, versio) VALUES ('e9', 'image/png', 4, ?, 'abcdef0123456789')`, png);
    expect(db.prepare(`SELECT valor FROM configuracio WHERE clau = 'forma_caratula'`).get().valor).toBe('adhesiu');
    run(`UPDATE configuracio SET valor = 'arc' WHERE clau = 'forma_caratula'`);
    falla(/CHECK/, `UPDATE configuracio SET valor = 'cercle' WHERE clau = 'forma_caratula'`);
    falla(/CHECK/, `INSERT INTO configuracio (clau, valor) VALUES ('auta', '1')`);
    expect(db.prepare(`SELECT cognoms FROM alumnes WHERE id = '4a-1'`).get().cognoms).toBe('');
  });

  it('icono del escenario (clave corta) y descriptores de nivel (4 textos o nada)', () => {
    const { db, run, falla } = base();
    expect(db.prepare(`SELECT icona FROM escenaris WHERE id = 'e1'`).get().icona).toBe('estela');
    run(`UPDATE escenaris SET icona = 'robot' WHERE id = 'e1'`);
    falla(/CHECK/, `UPDATE escenaris SET icona = 'Robot!' WHERE id = 'e1'`);
    falla(/CHECK/, `UPDATE escenaris SET icona = '' WHERE id = 'e1'`);
    run(`UPDATE indicadors SET descriptors = ? WHERE id = 'i1'`, JSON.stringify(['a', 'b', 'c', 'd']));
    falla(/CHECK/, `UPDATE indicadors SET descriptors = ? WHERE id = 'i1'`, JSON.stringify(['a', 'b']));
    falla(/CHECK/, `UPDATE indicadors SET descriptors = 'non' WHERE id = 'i1'`);
    run(`UPDATE indicadors SET descriptors = NULL WHERE id = 'i1'`);
  });

  it('una elección por alumno y turno; nadie repite escenario (tampoco en otro trimestre)', () => {
    const { elegir } = base();
    elegir('4a-1');
    expect(() => elegir('4a-1', 'e2')).toThrow(/UNIQUE/);
    expect(() => elegir('4a-1', 'e1', 'normal', null, 2)).toThrow(/UNIQUE/);
    elegir('4a-1', 'e2', 'normal', null, 2);
  });

  it('cupo: 3 por clase; 4.ª del tutor solo con 3; una clase por nivel; dirección con motivo', () => {
    const { elegir, run } = base();
    for (const a of ['4a-1', '4a-2', '4a-3']) elegir(a);
    expect(() => elegir('4a-4')).toThrow(/cupo: COMPLET/);
    // Otra clase: su propio cupo.
    elegir('4b-1');
    // 4.ª sin la clase llena: no.
    expect(() => elegir('4b-2', 'e1', 'quarta')).toThrow(/cupo: QUARTA/);
    elegir('4a-4', 'e1', 'quarta');
    expect(() => elegir('4a-5', 'e1', 'quarta')).toThrow(/cupo: QUARTA/);
    // 4.ª en 4au B cuando 4au A ya la usa: no; 5au es otro nivel: sí.
    for (const a of ['4b-2', '4b-3']) elegir(a);
    expect(() => elegir('4b-4', 'e1', 'quarta')).toThrow(/cupo: QUARTA/);
    for (const a of ['5a-1', '5a-2', '5a-3']) elegir(a);
    elegir('5a-4', 'e1', 'quarta');
    // Dirección: sin motivo no; con motivo, las que hagan falta.
    expect(() => elegir('4a-5', 'e1', 'direccio')).toThrow(/CHECK/);
    elegir('4a-5', 'e1', 'direccio', 'Excepcion ficticia');
    elegir('4b-4', 'e1', 'direccio', 'Excepcion ficticia');
    // Cambiar de escenario una elección cuenta como entrar en el nuevo.
    for (const a of ['4a-6', '4a-7', '4a-8']) elegir(a, 'e2');
    expect(() => run(`UPDATE eleccions SET escenari_id = 'e2' WHERE id = 'el-4a-1-t1-1'`)).toThrow(/cupo: COMPLET/);
    // Actualizar otra columna de una fila ya dentro no vuelve a contar.
    run(`UPDATE eleccions SET estat = 'Enlaçada' WHERE id = 'el-4a-1-t1-1'`);
  });

  it('cupo: la elección de un alumno de baja no ocupa plaza; al volver de alta cuenta otra vez (0009, ADR 0017)', () => {
    const { elegir, run } = base();
    for (const a of ['4a-1', '4a-2', '4a-3']) elegir(a);
    expect(() => elegir('4a-4')).toThrow(/cupo: COMPLET/);
    // Baja de 4a-1: su plaza queda libre al momento; su elección se conserva.
    run(`UPDATE alumnes SET actiu = 0 WHERE id = '4a-1'`);
    elegir('4a-4');
    // Vuelve de alta: nada falla (no se toca su elección) y la clase queda a 4 de 3.
    run(`UPDATE alumnes SET actiu = 1 WHERE id = '4a-1'`);
    expect(() => elegir('4a-5')).toThrow(/cupo: COMPLET/);
    expect(() => elegir('4a-5', 'e1', 'quarta')).toThrow(/cupo: QUARTA/);
    // Esa clase por encima de 3 cuenta como «4.ª del nivel» para 4au B…
    for (const a of ['4b-1', '4b-2', '4b-3']) elegir(a);
    expect(() => elegir('4b-4', 'e1', 'quarta')).toThrow(/cupo: QUARTA/);
    // …pero no si quien la pasa de 3 está de baja.
    run(`UPDATE alumnes SET actiu = 0 WHERE id = '4a-2'`);
    elegir('4b-4', 'e1', 'quarta');
    // Cambiar de escenario hacia uno lleno solo de bajas: entra.
    for (const a of ['4a-6', '4a-7', '4a-8']) elegir(a, 'e2');
    run(`UPDATE alumnes SET actiu = 0 WHERE id IN ('4a-6', '4a-7')`);
    run(`UPDATE eleccions SET escenari_id = 'e2' WHERE id = 'el-4a-3-t1-1'`);
    // Dirección: sigue pudiendo pasar del cupo con motivo.
    run(`UPDATE alumnes SET actiu = 1 WHERE id = '4a-2'`);
    elegir('4a-5', 'e1', 'direccio', 'Excepcion ficticia');
  });

  it('ABSENT sin escenario y nunca del alumno; el alumno no usa plazas excepcionales', () => {
    const { run } = base();
    const ins = (estat, escenari, origen, placa = 'normal') => run(
      `INSERT INTO eleccions (id, alumne_id, classe_id, trimestre_id, torn, escenari_id, origen, estat, placa) VALUES ('x', '4a-1', '4a', 't1', 1, ?, ?, ?, ?)`,
      escenari, origen, estat, placa);
    expect(() => ins('ABSENT', 'e1', 'Mèstre')).toThrow(/CHECK/);
    expect(() => ins('ABSENT', null, 'Alumne')).toThrow(/CHECK/);
    expect(() => ins('Enregistrada', 'e1', 'Alumne', 'quarta')).toThrow(/CHECK|cupo/);
    ins('ABSENT', null, 'Mèstre');
  });

  it('notas: evaluación acabada o trimestre barrado no cambian; una evaluación con notas no se borra', () => {
    const { run, elegir, falla } = base();
    elegir('4a-1');
    run(`INSERT INTO participacions (id, eleccio_id, alumne_id, trimestre_id, torn, escenari_id, rubrica_id, responsables) VALUES ('p1', 'el-4a-1-t1-1', '4a-1', 't1', 1, 'e1', 'r1', '["d1"]')`);
    run(`INSERT INTO notes (participacio_id, indicador_id, valor) VALUES ('p1', 'i1', 3)`);
    falla(/CHECK/, `UPDATE notes SET valor = 5 WHERE participacio_id = 'p1'`);
    falla(/avaloracio damb donades/, `DELETE FROM participacions WHERE id = 'p1'`);
    run(`UPDATE participacions SET estat = 'Acabada' WHERE id = 'p1'`);
    falla(/avaloracio barrada/, `UPDATE notes SET valor = 2 WHERE participacio_id = 'p1'`);
    falla(/avaloracio barrada/, `DELETE FROM notes WHERE participacio_id = 'p1'`);
    run(`UPDATE participacions SET estat = 'En cors' WHERE id = 'p1'`);
    run(`UPDATE notes SET valor = 2 WHERE participacio_id = 'p1'`);
    run(`UPDATE trimestres SET estat = 'Barrat' WHERE id = 't1'`);
    falla(/trimestre barrat/, `UPDATE participacions SET estat = 'Acabada' WHERE id = 'p1'`);
    falla(/trimestre barrat/, `INSERT INTO eleccions (id, alumne_id, classe_id, trimestre_id, torn, escenari_id, origen, estat) VALUES ('y', '4a-2', '4a', 't1', 1, 'e2', 'Mèstre', 'Enregistrada')`);
    falla(/trimestre barrat/, `DELETE FROM eleccions WHERE id = 'el-4a-1-t1-1'`);
  });

  it('versiones del texto: revisión única por alumno y trimestre y solo añadir', () => {
    const { run, falla } = base();
    const v = (id, rev) => run(`INSERT INTO versions_text (id, alumne_id, trimestre_id, torn, autor_id, texte, revisio, at) VALUES (?, '4a-1', 't2', 1, 'd1', 'Tèxte ficticí', ?, '2027-02-01T09:00:00Z')`, id, rev);
    v('v1', 1);
    expect(() => v('v1b', 1)).toThrow(/UNIQUE/);
    falla(/sonque se pòt apondre/, `UPDATE versions_text SET texte = 'x'`);
    falla(/sonque se pòt apondre/, `DELETE FROM versions_text`);
  });

  it('ajustes con motivo y entre 1 y 4; registro de solo añadir; un solo curso activo', () => {
    const { run, falla } = base();
    falla(/CHECK/, `INSERT INTO ajustos (alumne_id, trimestre_id, objectiu, valor, motiu, autor) VALUES ('4a-1', 't1', 'block:A1', 3, ' ', 'x')`);
    falla(/CHECK/, `INSERT INTO ajustos (alumne_id, trimestre_id, objectiu, valor, motiu, autor) VALUES ('4a-1', 't1', 'block:A1', 4.5, 'm', 'x')`);
    run(`INSERT INTO ajustos (alumne_id, trimestre_id, objectiu, valor, motiu, autor) VALUES ('4a-1', 't1', 'block:A1', 3.5, 'Motiu ficticí', 'x')`);
    run(`INSERT INTO registre (actor_nom, accio) VALUES ('x', 'Prova')`);
    falla(/sonque se pòt apondre/, `UPDATE registre SET accio = 'y'`);
    falla(/sonque se pòt apondre/, `DELETE FROM registre`);
    falla(/UNIQUE/, `INSERT INTO cursos (id, nom, estat) VALUES ('c27', '2027–2028', 'Actiu')`);
  });

  it('bajas temporales: historial de solo añadir, sin solapes y acabar una sola vez', () => {
    const { run, falla } = base();
    run(`INSERT INTO docents (id, nom, usuari, rol) VALUES ('d3', 'Mèstre demo 3', 'mestre3.demo', 'mestre'), ('d4', 'Mèstre demo 4', 'mestre4.demo', 'mestre')`);
    const baixa = (id, titular, substitut, inici, prevista = null) => run(
      `INSERT INTO substitucions (id, curs_id, titular_id, substitut_id, inici, fi_prevista) VALUES (?, 'c26', ?, ?, ?, ?)`, id, titular, substitut, inici, prevista);
    falla(/CHECK/, `INSERT INTO substitucions (id, curs_id, titular_id, substitut_id, inici) VALUES ('x', 'c26', 'd1', 'd1', '2027-02-01')`);
    falla(/CHECK/, `INSERT INTO substitucions (id, curs_id, titular_id, substitut_id, inici) VALUES ('x', 'c26', 'd1', 'd3', '2027-02-30')`);
    falla(/CHECK/, `INSERT INTO substitucions (id, curs_id, titular_id, substitut_id, inici, fi_prevista) VALUES ('x', 'c26', 'd1', 'd3', '2027-02-10', '2027-02-01')`);
    baixa('b1', 'd1', 'd3', '2027-02-01', '2027-02-10');
    expect(() => baixa('b2', 'd1', 'd4', '2027-02-10')).toThrow(/ja i a ua baixa/);
    expect(() => baixa('b2', 'd3', 'd4', '2027-02-05')).toThrow(/ja i a ua baixa/); // el sustituto no se va de baja a la vez
    expect(() => baixa('b2', 'd4', 'd1', '2027-02-05')).toThrow(/ja i a ua baixa/); // el titular de baja no sustituye
    baixa('b2', 'd1', 'd4', '2027-02-11'); // bajas seguidas
    baixa('b3', 'd2', 'd4', '2027-02-11'); // un sustituto cubre a dos
    falla(/sonque se pòt acabar/, `UPDATE substitucions SET substitut_id = 'd2' WHERE id = 'b2'`);
    falla(/sonque se pòt acabar/, `UPDATE substitucions SET inici = '2027-02-12' WHERE id = 'b2'`);
    run(`UPDATE substitucions SET fi = '2027-02-20', acabat_per = 'd2', acabat_at = '2027-02-20T08:00:00Z' WHERE id = 'b2'`);
    falla(/sonque se pòt acabar/, `UPDATE substitucions SET fi = '2027-02-21' WHERE id = 'b2'`);
    falla(/s’esborren/, `DELETE FROM substitucions WHERE id = 'b1'`);
    baixa('b4', 'd1', 'd3', '2027-02-20'); // el día de «fi» el titular ya ha vuelto
  });

  it('claves de enlace con Tutoria: hash único y una sola activa por docente', () => {
    const { run, falla } = base();
    const clau = (id, hash, revocada = null) => run(`INSERT INTO claus_enllac (id, docent_id, hash, pista, creat, revocada) VALUES (?, 'd1', ?, 'scn_…abcd', '2027-02-15', ?)`, id, hash, revocada);
    clau('k1', 'h1');
    falla(/UNIQUE/, `INSERT INTO claus_enllac (id, docent_id, hash, pista, creat) VALUES ('k2', 'd1', 'h2', 'p', '2027-02-15')`);
    falla(/UNIQUE/, `INSERT INTO claus_enllac (id, docent_id, hash, pista, creat, revocada) VALUES ('k3', 'd2', 'h1', 'p', '2027-02-15', '2027-02-16')`);
    clau('k4', 'h4', '2027-02-15');
    run(`UPDATE claus_enllac SET revocada = '2027-02-16' WHERE id = 'k1'`);
    clau('k5', 'h5');
    falla(/FOREIGN KEY/, `INSERT INTO claus_enllac (id, docent_id, hash, pista, creat) VALUES ('k6', 'd9', 'h6', 'p', '2027-02-15')`);
  });
});
