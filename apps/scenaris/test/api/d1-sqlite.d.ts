export interface BaseD1Prueba extends D1Database {
  db: { prepare(sql: string): { all(...p: unknown[]): Record<string, unknown>[]; run(...p: unknown[]): unknown }; exec(sql: string): void };
  antesDeLote: ((s: unknown[]) => Promise<void> | void) | null;
}
export function crearD1(): BaseD1Prueba;
