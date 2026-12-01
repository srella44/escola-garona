/* Ayudas de D1: consultas filtradas (nunca tablas enteras de datos) y registro de solo añadir. */

export type R = Record<string, unknown>;
type Valor = string | number | null;
/** D1 admite hasta 100 parámetros por consulta. */
const TROZO = 90;

export async function filas(db: D1Database, sql: string, ...p: Valor[]): Promise<R[]> {
  return (await db.prepare(sql).bind(...p).all<R>()).results;
}
export async function fila(db: D1Database, sql: string, ...p: Valor[]): Promise<R | null> {
  return db.prepare(sql).bind(...p).first<R>();
}
/** `sql` con un `(?#)` que se sustituye por la lista de ids (en trozos de 90). */
export async function filasEn(db: D1Database, sql: string, ids: readonly string[], ...antes: Valor[]): Promise<R[]> {
  const out: R[] = [];
  const unicos = [...new Set(ids)];
  for (let i = 0; i < unicos.length; i += TROZO) {
    const t = unicos.slice(i, i + TROZO);
    out.push(...await filas(db, sql.replace('(?#)', `(${t.map(() => '?').join(',')})`), ...antes, ...t));
  }
  return out;
}

export const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

/** Entrada del registro de cambios (el instante lo pone la base). */
export function anotacion(db: D1Database, actor: { id: string | null; nombre: string }, accio: string, detall: string, entitat: [string | null, string | null] = [null, null]) {
  return db.prepare(`INSERT INTO registre (actor_id, actor_nom, accio, entitat, entitat_id, detall) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(actor.id, actor.nombre, accio, entitat[0], entitat[1], detall);
}
