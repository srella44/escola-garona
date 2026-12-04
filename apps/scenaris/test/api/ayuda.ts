/*
 * Banco de pruebas de la API: D1 en memoria (node:sqlite) con migrations/escola y la semilla FICTICIA
 * (scripts/sembrar.ts), y peticiones en el mismo proceso contra `manejar`.
 */
import { INSTANTE_DEMO, PIN_DEMO, USUARIOS_DOCENTES } from '@garona/reglas-escenarios/semilla';
import { manejar } from '../../functions/_lib/app';
import type { Env } from '../../functions/_lib/tipos';
import { sqlSemilla } from '../../scripts/sembrar';
import { crearD1 } from './d1-sqlite';

export const ORIGEN = 'https://scenaris.exemple.test';
export { PIN_DEMO, USUARIOS_DOCENTES };
const PEBRE = 'pebre-de-proves';

export interface Respuesta { estado: number; datos: any; cabeceras: Headers }

let semilla: string[] | null = null;

export async function montar(op: { sembrar?: boolean } = {}) {
  const db = crearD1();
  const env: Env = { ESCOLA: db, PIN_PEBRE: PEBRE, IP_CLAU: 'ip-de-proves', TUTORIA_ENLLAC: 'd-admin, d-t4a,d-t4b,d-m2' };
  const reloj = { instante: INSTANTE_DEMO };
  const azar = { valor: 1 };
  let n = 0;
  const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
  if (op.sembrar !== false) {
    semilla ??= await sqlSemilla(PEBRE);
    db.db.exec(semilla.join('\n'));
  }

  async function pedir(metodo: 'GET' | 'POST', ruta: string, cuerpo?: unknown, o: { cookie?: string | null; alumne?: string | null; csrf?: boolean; origen?: string | null; ip?: string; cabeceras?: Record<string, string> } = {}): Promise<Respuesta> {
    const h = new Headers();
    if (metodo === 'POST' && o.csrf !== false) {
      h.set('X-Scenaris', '1');
      h.set('Content-Type', 'application/json');
    }
    if (metodo === 'POST' && o.origen !== null) h.set('Origin', o.origen ?? ORIGEN);
    const cookies = [o.cookie ? `__Host-scenaris=${o.cookie}` : '', o.alumne ? `__Host-scenaris-alumne=${o.alumne}` : ''].filter(Boolean);
    if (cookies.length) h.set('Cookie', cookies.join('; '));
    h.set('CF-Connecting-IP', o.ip ?? '203.0.113.7');
    for (const [k, v] of Object.entries(o.cabeceras ?? {})) h.set(k, v);
    const res = await manejar(new Request(ORIGEN + ruta, { method: metodo, headers: h, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) }), env,
      { reloj: () => new Date(reloj.instante), uuid, azar: () => azar.valor });
    const tipo = res.headers.get('Content-Type') ?? '';
    return { estado: res.status, datos: tipo.includes('json') ? await res.json() : await res.text(), cabeceras: res.headers };
  }

  /** Entra con el usuario de un docente ficticio (id de la semilla) y devuelve el token de la cookie. */
  async function entrar(docenteId: string, pin = PIN_DEMO, ip?: string): Promise<string> {
    const r = await pedir('POST', '/api/acceso/entrar', { usuari: USUARIOS_DOCENTES[docenteId] ?? docenteId, pin }, { ip });
    if (r.estado !== 200) throw new Error(`entrar ${docenteId}: ${r.estado} ${JSON.stringify(r.datos)}`);
    return cookieDe(r);
  }

  const sql = (q: string, ...p: unknown[]) => db.db.prepare(q).all(...p);
  return { db, env, reloj, azar, pedir, entrar, sql };
}

export function cookieDe(r: Respuesta, nombre = '__Host-scenaris'): string {
  const c = r.cabeceras.get('Set-Cookie') ?? '';
  const m = new RegExp(`${nombre}=([^;]*)`).exec(c);
  if (!m) throw new Error('sense cookie');
  return m[1];
}

export const sumarMin = (instante: string, min: number) => new Date(Date.parse(instante) + min * 60_000).toISOString();
