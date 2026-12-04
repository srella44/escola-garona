/* Respuestas JSON y errores con el formato {error, missatge}. Mensajes en aranés (como la AEE). */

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
  conflicte: 'Quauquarren a cambiat mentre i trabalhaves: torna a cargar.',
  intern: 'Error deth servidor. Torna-i a ensajar.',
};

export const noAutenticat = () => new ErrorApi(401, 'no_autenticat', MSG.noAutenticat);
export const prohibit = (m = MSG.prohibit) => new ErrorApi(403, 'prohibit', m);
export const noTrobat = (m = MSG.noTrobat) => new ErrorApi(404, 'no_trobat', m);
export const invalid = (m = MSG.invalid) => new ErrorApi(400, 'invalid', m);
export const conflicte = (m = MSG.conflicte) => new ErrorApi(409, 'conflicte', m);
/** Una regla del paquete ha rechazado la operación (mensaje de la regla). */
export const regla = (m: string) => new ErrorApi(422, 'regla', m);

/** Respuestas de la API: sin caché, sin «sniffing» y sin poder pintarse como página ni enmarcarse. */
const SIN_CACHE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'" };

export function json(datos: unknown, estado = 200, cabeceras: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(datos), { status: estado, headers: { 'Content-Type': 'application/json; charset=utf-8', ...SIN_CACHE, ...cabeceras } });
}

export function respuestaError(e: ErrorApi): Response {
  return json({ error: e.codigo, missatge: e.message }, e.estado, e.cabeceras);
}

/* ---------- Errores de la base → mensajes ---------- */

const ERRORES_BD: [RegExp, number, string, string][] = [
  [/malformed JSON/i, 409, 'conflicte', MSG.conflicte],
  [/cupo: COMPLET/, 409, 'complet', 'COMPLÈT: aguesta classa ja a 3 alumnes en aguest scenari e torn (quauqu’un a enregistrat ara madeish). Torna a cargar.'],
  [/cupo: QUARTA/, 409, 'complet', 'Era 4a plaça ja non ei disponibla (ua auta classa deth nivèu la utilize o eth cupo a cambiat). Torna a cargar.'],
  [/eleccions_sense_repetir|eleccions\.alumne_id, eleccions\.escenari_id/, 409, 'ja_realizat', 'JA REALIZAT: aguest scenari ja s’a triat o realizat. Non se pòt repetir.'],
  [/eleccions\.alumne_id, eleccions\.trimestre_id, eleccions\.torn/, 409, 'conflicte', 'Aguest alumne ja a un scenari en aguest torn. Torna a cargar.'],
  [/versions_text\.alumne_id/, 409, 'conflicte_text', 'Un aute mèstre a sauvat eth document ara madeish. Non s’a sauvat arren: torna a cargar.'],
  [/trimestre barrat/, 409, 'barrat', 'Eth trimèstre ei barrat.'],
  [/avaloracio barrada/, 409, 'barrat', 'Avaloracion acabada: sonque era direccion la pòt tornar a dubrir.'],
  [/avaloracio damb donades/, 409, 'conflicte', 'Avaloracion protegida: ja a donades.'],
  [/alumne: sonque se pòt eliminar/, 409, 'conflicte', 'Aguest alumne ja non ei de baixa: non s’a eliminat arren. Torna a cargar.'],
  [/sonque se pòt apondre|non s'esborren/, 409, 'conflicte', 'Aguesta dada non se pòt modificar ne esborrar.'],
  [/alumnes\.usuari/, 409, 'conflicte', 'Aguest usatgèr ja l’a un aute alumne (tanben de baixa o d’un aute cors).'],
  [/docents\.usuari/, 409, 'conflicte', 'Aguest usatgèr ja existís.'],
  [/escenaris\.nom/, 409, 'conflicte', 'Ja i a un scenari damb aguest nòm.'],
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

/**
 * Cuerpo JSON con un máximo de `max` caracteres. El límite se aplica MIENTRAS se lee (B7): con o sin
 * `Content-Length` (cuerpo por trozos), en cuanto llegan más de `max * 4` bytes (lo más que ocupan
 * `max` caracteres en UTF-8) se corta la lectura y se responde 413.
 */
export async function leerCuerpo(req: Request, max = 100_000): Promise<Cuerpo> {
  const maxBytes = max * 4;
  const largo = Number(req.headers.get('Content-Length') ?? 0);
  if (largo > maxBytes) throw massaGran();
  let texto = '';
  if (req.body) {
    const lector = req.body.getReader();
    const trozos: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await lector.cancel().catch(() => undefined);
        throw massaGran();
      }
      trozos.push(value);
    }
    const todo = new Uint8Array(total);
    let o = 0;
    for (const t of trozos) { todo.set(t, o); o += t.byteLength; }
    texto = new TextDecoder().decode(todo);
  }
  if (texto.length > max) throw massaGran();
  if (!texto) return {};
  try {
    const v = JSON.parse(texto) as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error();
    return v as Cuerpo;
  } catch {
    throw invalid('JSON non valid.');
  }
}
const massaGran = () => new ErrorApi(413, 'massa_gran', 'Peticion massa grana.');

export function texto(c: Cuerpo, k: string, op: { max?: number; opcional?: boolean } = {}): string {
  const v = c[k];
  if (v === undefined || v === null) {
    if (op.opcional) return '';
    throw invalid(`Manque «${k}».`);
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
