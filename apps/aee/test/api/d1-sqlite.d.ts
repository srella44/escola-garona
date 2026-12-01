/** D1 en memoria sobre node:sqlite (ver d1-sqlite.js). `db` es la base SQLite subyacente para comprobaciones directas. */
export function crearD1(): D1Database & { antesDeLote: ((sentencias: D1PreparedStatement[]) => Promise<void> | void) | null; db: { exec(sql: string): void; prepare(sql: string): { all(...p: unknown[]): Record<string, unknown>[]; run(...p: unknown[]): unknown } } };
