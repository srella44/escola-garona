/*
 * `npm run db:seed`: genera .wrangler/semilla-dev.sql con la semilla FICTICIA para la D1 local de
 * `wrangler pages dev` (nunca para producción). Los PIN (todos el de demostración) se derivan con el
 * PIN_PEBRE de .dev.vars. Lo ejecuta vite-node (en JS, como el de la AEE, para no depender de los tipos de Node).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { sqlSemilla } from './sembrar';

const RAIZ = new URL('../', import.meta.url);
const vars = existsSync(new URL('.dev.vars', RAIZ)) ? '.dev.vars' : '.dev.vars.example';
const env = Object.fromEntries(readFileSync(new URL(vars, RAIZ), 'utf8').split('\n')
  .filter(l => /^[A-Z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const sql = await sqlSemilla(env.PIN_PEBRE);
mkdirSync(new URL('.wrangler/', RAIZ), { recursive: true });
writeFileSync(new URL('.wrangler/semilla-dev.sql', RAIZ), `-- Semilla FICTICIA de desarrollo (generada; no editar).\n${sql.join('\n')}\n`);
console.log(`Semilla ficticia: ${sql.length} sentències → .wrangler/semilla-dev.sql (PIN_PEBRE de ${vars}).`);
