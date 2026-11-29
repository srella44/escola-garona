/* Respuestas JSON y errores con el formato {error, missatge}. Mensajes en aranés, como la demo. */

export class ErrorApi extends Error {
  readonly estado: number;
  readonly codigo: string;
  readonly cabeceras: Record<string, string>;
  constructor(estado: number, codigo: string, missatge: string, cabeceras: Record<string, string> = {}) {
    super(missatge);
    this.estado = estado;
    this.codigo = codigo;
    this.cabeceras = cabeceras;
  }
}

export const MSG = {
  noAutenticat: 'Cau tornar a entrar.',
  prohibit: 'Non as permís entà hèr aquerò.',
  noTrobat: 'Non trobat.',
  invalid: 'Donades non valides.',
  csrf: 'Peticion non permetuda.',
  conflicte: 'Quauquarrés a cambiat mentre i trabalhaves: torna a cargar.',
  intern: 'Error deth servidor. Torna-i a ensajar.',
};

export const noAutenticat = () => new ErrorApi(401, 'no_autenticat', MSG.noAutenticat);
export const prohibit = (m = MSG.prohibit) => new ErrorApi(403, 'prohibit', m);
export const noTrobat = (m = MSG.noTrobat) => new ErrorApi(404, 'no_trobat', m);
export const invalid = (m = MSG.invalid) => new ErrorApi(400, 'invalid', m);
export const conflicte = (m = MSG.conflicte) => new ErrorApi(409, 'conflicte', m);
/** Una regla del paquete ha rechazado la operación (mensaje de la regla). */
export const regla = (m: string) => new ErrorApi(422, 'regla', m);

const SIN_CACHE = { 'Cache-Control': 'no-store' };

export function json(datos: unknown, estado = 200, cabeceras: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(datos), { status: estado, headers: { 'Content-Type': 'application/json; charset=utf-8', ...SIN_CACHE, ...cabeceras } });
}

export function respuestaError(e: ErrorApi): Response {
  return json({ error: e.codigo, missatge: e.message }, e.estado, e.cabeceras);
}

/* ---------- Errores de la base → mensajes ---------- */

const ERRORES_BD: [RegExp, number, string, string][] = [
  [/malformed JSON/i, 409, 'conflicte', MSG.conflicte],
  [/mes barrat/, 409, 'mes_barrat', 'Eth mes ja ei barrat (Revisada o Pagada).'],
  [/supèra eth pendent/, 409, 'conflicte', 'Er impòrt supère eth pendent.'],
  [/transicion non permetuda/, 409, 'conflicte', 'Transicion non permetuda.'],
  [/sonque se pòden anullar|se anullen|sonque se pòt apondre|non s'esborren|sonque se pòt esborrar/, 409, 'conflicte', 'Aguesta dada non se pòt modificar ne esborrar.'],
  [/solape/, 409, 'conflicte', 'Se solape damb ua auta dada.'],
  [/UNIQUE constraint/i, 409, 'conflicte', 'Ja existís.'],
  [/FOREIGN KEY constraint/i, 409, 'conflicte', 'I a dades que en depenen.'],
  [/CHECK constraint/i, 400, 'invalid', MSG.invalid],
];

/** Traduce un error de D1 (trigger, clave única, CHECK) a una respuesta; null si no es de la base. */
export function errorDeBase(e: unknown): ErrorApi | null {
  const t = e instanceof Error ? `${e.message} ${(e as { cause?: Error }).cause?.message ?? ''}` : String(e);
  for (const [re, estado, codigo, m] of ERRORES_BD) if (re.test(t)) return new ErrorApi(estado, codigo, m);
  return null;
}

/* ---------- Validación de entrada ---------- */

export type Cuerpo = Record<string, unknown>;

export async function leerCuerpo(req: Request, max = 100_000): Promise<Cuerpo> {
  const largo = Number(req.headers.get('Content-Length') ?? 0);
  if (largo > max * 4) throw new ErrorApi(413, 'massa_gran', 'Peticion massa grana.');
  const texto = await req.text();
  if (texto.length > max) throw new ErrorApi(413, 'massa_gran', 'Peticion massa grana.');
  if (!texto) return {};
  try {
    const v = JSON.parse(texto) as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error();
    return v as Cuerpo;
  } catch {
    throw invalid('JSON non valid.');
  }
}

export const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
export const RE_MES = /^\d{4}-(0[1-9]|1[0-2])$/;

export function texto(c: Cuerpo, k: string, op: { max?: number; opcional?: boolean } = {}): string {
  const v = c[k];
  if (v === undefined || v === null) {
    if (op.opcional) return '';
    throw invalid(`Manca «${k}».`);
  }
  if (typeof v !== 'string' || v.length > (op.max ?? 500)) throw invalid(`«${k}» non valid.`);
  return v;
}
export function entero(c: Cuerpo, k: string, op: { min?: number; max?: number; nulo?: boolean } = {}): number {
  const v = c[k];
  if (v === null && op.nulo) return null as unknown as number;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < (op.min ?? -1e9) || v > (op.max ?? 1e9)) throw invalid(`«${k}» non valid.`);
  return v;
}
export function enteroONulo(c: Cuerpo, k: string, max = 99999): number | null {
  const v = c[k];
  if (v === null || v === undefined) return null;
  return entero(c, k, { min: 0, max });
}
export function booleano(c: Cuerpo, k: string, def?: boolean): boolean {
  const v = c[k];
  if (v === undefined && def !== undefined) return def;
  if (typeof v !== 'boolean') throw invalid(`«${k}» non valid.`);
  return v;
}
export function fecha(c: Cuerpo, k: string): string {
  const v = texto(c, k, { max: 10 });
  if (!RE_FECHA.test(v)) throw invalid(`«${k}» a d’èster ua data (AAAA-MM-DD).`);
  return v;
}
export function mes(v: string | null, k = 'mes'): string {
  if (!v || !RE_MES.test(v)) throw invalid(`«${k}» a d’èster un mes (AAAA-MM).`);
  return v;
}
export function lista(c: Cuerpo, k: string, max = 200): string[] {
  const v = c[k];
  if (!Array.isArray(v) || !v.length || v.length > max || v.some(x => typeof x !== 'string' || x.length > 200)) throw invalid(`«${k}» non valid.`);
  return [...new Set(v as string[])];
}
export function uno<T extends string>(c: Cuerpo, k: string, valores: readonly T[]): T {
  const v = c[k];
  if (typeof v !== 'string' || !valores.includes(v as T)) throw invalid(`«${k}» non valid.`);
  return v as T;
}
