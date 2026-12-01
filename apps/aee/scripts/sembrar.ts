/*
 * Siembra una base D1 (vacía y con las migraciones aplicadas) con la semilla FICTICIA de
 * @garona/reglas-aee/semilla, pasando por la misma capa de guardado que el servidor en modo
 * «migracio». La usan el banco de pruebas de la API (test/api/ayuda.ts) y la base local de
 * desarrollo (`npm run db:seed`). Nunca datos reales.
 */
import { caducidadCodigo, POLITICA_ACCESO_PRODUCCION } from '@garona/reglas-aee';
import { estadoInicial } from '@garona/reglas-aee/semilla';
import { Carga } from '../functions/_lib/carga';
import { derivar, salNueva } from '../functions/_lib/cripto';
import { guardar } from '../functions/_lib/guardar';
import { ahoraMadrid } from '../functions/_lib/tiempo';
import type { Ctx, Env } from '../functions/_lib/tipos';

export async function sembrar(env: Env, op: { instante: string; uuid: () => string; origen?: string }) {
  const db = env.AEE;
  const s = estadoInicial();
  await db.prepare(`INSERT INTO temporades (id, nom, inici, fi, estat, config) VALUES (?, ?, ?, ?, 'Activa', ?)`)
    .bind(s.temporada.id, s.temporada.nombre, s.temporada.inicio, s.temporada.fin, JSON.stringify(s.temporada.config)).run();
  const origen = op.origen ?? 'https://aee.exemple.test';
  const ctx: Ctx = {
    req: new Request(origen), env, db, url: new URL(origen), instante: op.instante, ahora: ahoraMadrid(new Date(op.instante)), uuid: op.uuid, azar: () => 1, usuario: null, params: {},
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
        .bind(m.id, await derivar(c.codigoActivacion, sal, env.PIN_PEBRE), sal, caducidadCodigo(op.instante, POLITICA_ACCESO_PRODUCCION)).run();
    }
  }
  return s;
}
