// Adaptador compatible con D1 (prepare/bind/first/all/run/raw/batch/exec) sobre node:sqlite, para
// probar la API en el mismo proceso. Aplica migrations/aee/*.sql, activa las claves foráneas (como D1),
// limita a 100 parámetros por consulta (como D1) y ejecuta `batch` en una transacción (todo o nada).
// En JS para no depender de los tipos de Node (como packages/reglas-aee/test/esquema.test.js).
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const DIR = new URL('../../../../migrations/aee/', import.meta.url);
const LECTORA = /^\s*(SELECT|WITH|PRAGMA|VALUES)\b|\bRETURNING\b/i;

class Sentencia {
  constructor(d1, sql, params = []) {
    this.d1 = d1;
    this.sql = sql;
    this.params = params;
  }
  bind(...valores) {
    if (valores.length > 100) throw new Error('D1_ERROR: too many SQL variables (máx. 100)');
    const v = valores.map(x => {
      if (x === undefined) throw new TypeError('D1_TYPE_ERROR: Type \'undefined\' not supported');
      return typeof x === 'boolean' ? (x ? 1 : 0) : x;
    });
    return new Sentencia(this.d1, this.sql, v);
  }
  ejecutar() {
    const st = this.d1.db.prepare(this.sql);
    if (LECTORA.test(this.sql)) {
      const results = st.all(...this.params).map(r => ({ ...r }));
      return { results, success: true, meta: { changes: 0, last_row_id: 0, rows_read: results.length, duration: 0 } };
    }
    const r = st.run(...this.params);
    return { results: [], success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid), duration: 0 } };
  }
  async first(columna) {
    const fila = this.ejecutar().results[0] ?? null;
    return columna ? (fila?.[columna] ?? null) : fila;
  }
  async all() { return this.ejecutar(); }
  async run() { return this.ejecutar(); }
  async raw() { return this.ejecutar().results.map(r => Object.values(r)); }
}

class BaseD1 {
  constructor(db) {
    this.db = db;
    // Pruebas de carreras: si existe, se espera ANTES de ejecutar cada lote (`batch`). Simula otra petición
    // que escribe entre la lectura y el lote de esta (p. ej. un pago que llega mientras se anula el cargo).
    this.antesDeLote = null;
  }
  prepare(sql) { return new Sentencia(this, sql); }
  async batch(sentencias) {
    if (this.antesDeLote) await this.antesDeLote(sentencias);
    this.db.exec('BEGIN');
    try {
      const out = sentencias.map(s => s.ejecutar());
      this.db.exec('COMMIT');
      return out;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
  async exec(sql) {
    this.db.exec(sql);
    return { count: 1, duration: 0 };
  }
}

export function crearD1() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  for (const f of readdirSync(DIR).filter(x => x.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, DIR), 'utf8'));
  return new BaseD1(db);
}
