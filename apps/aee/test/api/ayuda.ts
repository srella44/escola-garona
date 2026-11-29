/*
 * Banco de pruebas de la API: D1 en memoria (node:sqlite) con las migraciones, sembrada con la
 * semilla FICTICIA de @garona/reglas-aee/semilla pasando por la misma capa de guardado que usa
 * el servidor (modo «migracio»), y peticiones en el mismo proceso contra `manejar`.
 */
import { caducidadCodigo, POLITICA_ACCESO_PRODUCCION } from '@garona/reglas-aee';
import { CODIGO_DEMO, estadoInicial, INSTANTE_DEMO, PIN_DEMO } from '@garona/reglas-aee/semilla';
import { manejar } from '../../functions/_lib/app';
import { Carga } from '../../functions/_lib/carga';
import { derivar, salNueva } from '../../functions/_lib/cripto';
import { guardar } from '../../functions/_lib/guardar';
import { ahoraMadrid } from '../../functions/_lib/tiempo';
import type { Ctx, Env } from '../../functions/_lib/tipos';
import { crearD1 } from './d1-sqlite';

export const ORIGEN = 'https://aee.exemple.test';
/** Clave AES de prueba (32 bytes ficticios). */
const IBAN_CLAU = btoa(String.fromCharCode(...Array.from({ length: 32 }, (_, i) => i + 1)));
export { PIN_DEMO, CODIGO_DEMO };

export interface Respuesta { estado: number; datos: any; cabeceras: Headers }

export async function montar(op: { sembrar?: boolean } = {}) {
  const db = crearD1();
  const env: Env = { AEE: db, IBAN_CLAU, PIN_PEBRE: 'pebre-de-proves', IP_CLAU: 'ip-de-proves' };
  const reloj = { instante: INSTANTE_DEMO };
  let n = 0;
  const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

  if (op.sembrar !== false) {
    const s = estadoInicial();
    await db.prepare(`INSERT INTO temporades (id, nom, inici, fi, estat, config) VALUES (?, ?, ?, ?, 'Activa', ?)`)
      .bind(s.temporada.id, s.temporada.nombre, s.temporada.inicio, s.temporada.fin, JSON.stringify(s.temporada.config)).run();
    const ctx: Ctx = {
      req: new Request(ORIGEN), env, db, url: new URL(ORIGEN), instante: reloj.instante, ahora: ahoraMadrid(new Date(reloj.instante)), uuid, usuario: null, params: {},
    };
    const carga = await Carga.abrir(ctx);
    await guardar(carga, carga.estado(), { ...s, registro: [] }, { actor: { id: null, nombre: 'Semilla' }, modo: 'migracio', accion: 'Carga de proves' });
    for (const m of s.monitores) {
      const c = s.credenciales.find(x => x.monitorId === m.id)!;
      const sal = salNueva();
      if (c.pin) {
        await db.prepare(`INSERT INTO credencials (monitor_id, pin_hash, pin_salt, pin_iteracions) VALUES (?, ?, ?, 100000)`)
          .bind(m.id, await derivar(c.pin, sal, env.PIN_PEBRE), sal).run();
      } else if (c.codigoActivacion) {
        await db.prepare(`INSERT INTO credencials (monitor_id, codi_activacio_hash, codi_activacio_salt, codi_caduca) VALUES (?, ?, ?, ?)`)
          .bind(m.id, await derivar(c.codigoActivacion, sal, env.PIN_PEBRE), sal, caducidadCodigo(reloj.instante, POLITICA_ACCESO_PRODUCCION)).run();
      }
    }
  }

  async function pedir(metodo: 'GET' | 'POST', ruta: string, cuerpo?: unknown, o: { cookie?: string | null; csrf?: boolean; origen?: string | null; ip?: string; cabeceras?: Record<string, string> } = {}): Promise<Respuesta> {
    const h = new Headers(o.cabeceras ?? {});
    if (metodo === 'POST' && o.csrf !== false) {
      h.set('X-AEE', '1');
      h.set('Content-Type', 'application/json');
    }
    if (metodo === 'POST' && o.origen !== null) h.set('Origin', o.origen ?? ORIGEN);
    if (o.cookie) h.set('Cookie', `__Host-aee=${o.cookie}`);
    h.set('CF-Connecting-IP', o.ip ?? '203.0.113.7');
    const res = await manejar(new Request(ORIGEN + ruta, { method: metodo, headers: h, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) }), env,
      { reloj: () => new Date(reloj.instante), uuid });
    const tipo = res.headers.get('Content-Type') ?? '';
    return { estado: res.status, datos: tipo.includes('json') ? await res.json() : await res.text(), cabeceras: res.headers };
  }

  /** Entra y devuelve el token de la cookie. */
  async function entrar(usuari: string, pin = PIN_DEMO, ip?: string): Promise<string> {
    const r = await pedir('POST', '/api/acceso/entrar', { usuari, pin }, { ip });
    if (r.estado !== 200) throw new Error(`entrar ${usuari}: ${r.estado} ${JSON.stringify(r.datos)}`);
    return cookieDe(r);
  }

  const sql = (q: string, ...p: unknown[]) => db.db.prepare(q).all(...p);
  return { db, env, reloj, pedir, entrar, sql };
}

export function cookieDe(r: Respuesta): string {
  const c = r.cabeceras.get('Set-Cookie') ?? '';
  const m = /__Host-aee=([^;]*)/.exec(c);
  if (!m) throw new Error('sense cookie');
  return m[1];
}

/** IBAN español ficticio con dígitos de control válidos (cuenta de ceros + n). */
export function ibanFicticio(n: number): string {
  const bban = String(n).padStart(20, '0');
  const num = `${bban}142800`; // E=14, S=28, 00
  let r = 0;
  for (const d of num) r = (r * 10 + Number(d)) % 97;
  return `ES${String(98 - r).padStart(2, '0')}${bban}`;
}

export const sumarMin = (instante: string, min: number) => new Date(Date.parse(instante) + min * 60_000).toISOString();
