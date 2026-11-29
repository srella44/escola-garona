/*
 * `npm run db:seed`: genera .wrangler/semilla-dev.sql con la semilla FICTICIA para la D1 local de
 * `wrangler pages dev`. Se siembra una D1 en memoria (node:sqlite, mismas migraciones) con la misma
 * capa de guardado del servidor (modo «migracio») y se apuntan, en orden, todas las sentencias que
 * escriben; luego `wrangler d1 execute aee --local --file` las repite en la D1 local (los triggers
 * se cumplen igual que en memoria). Los PIN se derivan con el PIN_PEBRE de .dev.vars.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { sembrar } from './sembrar';
import { crearD1 } from '../test/api/d1-sqlite.js';
// En JS (como test/api/d1-sqlite.js) para no depender de los tipos de Node; lo ejecuta vite-node.

const RAIZ = new URL('../', import.meta.url);
const vars = existsSync(new URL('.dev.vars', RAIZ)) ? '.dev.vars' : '.dev.vars.example';
const env = Object.fromEntries(readFileSync(new URL(vars, RAIZ), 'utf8').split('\n')
  .filter(l => /^[A-Z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));

const LECTORA = /^\s*(SELECT|WITH|PRAGMA|VALUES)\b|\bRETURNING\b/i;
const db = crearD1();
const sentencias = [];
const literal = v => (v === null || v === undefined ? 'NULL' : typeof v === 'number' || typeof v === 'bigint' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
// Apunta cada sentencia que escribe, con sus parámetros como literales, en el orden en que se ejecuta.
const proto = Object.getPrototypeOf(db.prepare('SELECT 1'));
const ejecutar = proto.ejecutar;
proto.ejecutar = function () {
  if (!LECTORA.test(this.sql)) {
    let i = 0;
    sentencias.push(`${this.sql.replace(/\?/g, () => literal(this.params[i++]))};`);
  }
  return ejecutar.call(this);
};

const s = await sembrar({ AEE: db, IBAN_CLAU: env.IBAN_CLAU, PIN_PEBRE: env.PIN_PEBRE, IP_CLAU: env.IP_CLAU }, {
  instante: new Date().toISOString(), uuid: () => crypto.randomUUID(),
});
mkdirSync(new URL('.wrangler/', RAIZ), { recursive: true });
writeFileSync(new URL('.wrangler/semilla-dev.sql', RAIZ), `-- Semilla FICTICIA de desarrollo (generada; no editar).\n${sentencias.join('\n')}\n`);
console.log(`Semilla ficticia: ${s.monitores.length} monitors, ${s.alumnos.length} alumnes, ${s.sesiones.length} sessions → .wrangler/semilla-dev.sql (${sentencias.length} sentències, PIN_PEBRE de ${vars}).`);
