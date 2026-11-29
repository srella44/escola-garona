/*
 * Migración Zite → D1 `aee` (fase 6). Lee un volcado de Zite (un JSON por tabla, nombre del fichero =
 * nombre de la tabla en Zite), lo pasa por scripts/migrar-zite.ts y escribe en la carpeta de salida:
 *   - carga.sql          SQL para `wrangler d1 execute aee --remote --file` (sin IBAN, sin PIN ni códigos).
 *   - informe-datos.md   informe en castellano (recuentos, propuestas de no migrar, hallazgos, prueba en seco).
 *   - decisiones.json    plantilla con lo propuesto para no migrar (editar y volver a ejecutar con --decisiones).
 *   - mapa-ids.json      id de Zite → id nuevo, por tabla.
 *   - ibanes.json        SOLO si algún monitor tiene IBAN: id nuevo → IBAN (permisos 600). Se carga con
 *                        scripts/cargar-iban.js, que lo cifra en el servidor con la clave de producción.
 * El volcado y la salida contienen datos reales: NUNCA dentro del repositorio. Este script no toca
 * ninguna base remota: la prueba en seco usa una D1 en memoria (node:sqlite) con todas las migraciones.
 *
 *   npx vite-node scripts/migrar-zite-cli.js -- --volcado <dir> --salida <dir> [--decisiones <fichero>] [--hoy AAAA-MM-DD] [--hasta AAAA-MM-DD]
 */
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { cargar, GUARDA_BASE_VACIA, informe, mapear, probar, registrador } from './migrar-zite';
import { crearD1 } from '../test/api/d1-sqlite.js';

const args = process.argv.slice(2).filter(a => a !== '--');
const opcion = (n, def) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : def; };
const volcado = opcion('volcado');
const salida = opcion('salida');
if (!volcado || !salida) {
  console.error('Uso: vite-node scripts/migrar-zite-cli.js -- --volcado <dir> --salida <dir> [--decisiones <fichero>] [--hoy AAAA-MM-DD] [--hasta AAAA-MM-DD]');
  process.exit(1);
}
const repo = resolve(new URL('../../../', import.meta.url).pathname);
for (const d of [volcado, salida]) {
  if (resolve(d).startsWith(repo)) { console.error(`Los datos reales no pueden estar dentro del repositorio: ${d}`); process.exit(1); }
}
const hoy = opcion('hoy', new Date().toISOString().slice(0, 10));
const hasta = opcion('hasta', '2026-12-31');
const ficheroDecisiones = opcion('decisiones');

const entrada = Object.fromEntries(readdirSync(volcado).filter(f => f.endsWith('.json')).map(f => [f.slice(0, -5), JSON.parse(readFileSync(join(volcado, f), 'utf8'))]));
const decisiones = ficheroDecisiones && existsSync(ficheroDecisiones) ? JSON.parse(readFileSync(ficheroDecisiones, 'utf8')) : undefined;
const uuid = () => crypto.randomUUID();
// Ids nuevos estables: derivados del id de Zite (no secreto), iguales en cada ejecución.
const idPara = (tabla, ziteId) => {
  const h = createHash('sha256').update(`aee-zite|${tabla}|${ziteId}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const m = mapear(entrada, { uuid, idPara, decisiones });
mkdirSync(salida, { recursive: true, mode: 0o700 });

const escribir = (f, t, modo = 0o600) => { writeFileSync(join(salida, f), t, { mode: modo }); chmodSync(join(salida, f), modo); };
const bloqueos = m.hallazgos.filter(h => h.nivel === 'bloqueo');
const instante = new Date().toISOString();

// 1. SQL por la capa de guardado (modo «migracio») sobre una D1 en memoria, apuntando lo que escribe.
let sql = null;
if (!bloqueos.length) {
  const { db, sentencias } = registrador(crearD1());
  await cargar({ AEE: db, IBAN_CLAU: '', PIN_PEBRE: '', IP_CLAU: '' }, m, { instante, uuid });
  sql = [
    `-- Carga de la AEE desde Zite (${instante}). Generado por scripts/migrar-zite-cli.js. NO editar a mano.`,
    '-- Sin IBAN, sin PIN ni códigos. Aborta si la base de destino ya tiene datos de la AEE.',
    GUARDA_BASE_VACIA,
    ...sentencias,
    '',
  ].join('\n');
  escribir('carga.sql', sql);
}

// 2. Prueba en seco: D1 nueva en memoria, carga del SQL tal cual y reglas sobre el resultado.
let prueba = null;
if (sql) {
  const d1 = crearD1();
  d1.db.exec(sql);
  const meses = [...new Set([hoy.slice(0, 7), hasta.slice(0, 7)])];
  prueba = await probar({ AEE: d1, IBAN_CLAU: '', PIN_PEBRE: '', IP_CLAU: '' }, { hoy, hasta, meses, uuid });
}

escribir('informe-datos.md', informe(m, prueba, { fecha: instante.slice(0, 10), volcado }));
escribir('mapa-ids.json', JSON.stringify(m.mapa, null, 1));
const plantilla = { noMigrar: {}, migrar: {} };
for (const e of m.excluidos) (plantilla.noMigrar[e.tabla] ??= []).push(e.id);
escribir('decisiones.json', JSON.stringify({ ...plantilla, nota: 'noMigrar = lo propuesto. Para migrar algo, muévelo a «migrar».' }, null, 1));
if (Object.keys(m.ibanes).length) escribir('ibanes.json', JSON.stringify(m.ibanes));
if (prueba) escribir('prueba.json', JSON.stringify(prueba, null, 1));

console.log(`Migración: ${m.recuentos.map(r => `${r.tabla} ${r.zite}→${r.migrados}`).join(', ')}`);
console.log(`Excluidos: ${m.excluidos.length} · hallazgos: ${m.hallazgos.length} (bloqueos ${bloqueos.length}) · IBAN a cargar aparte: ${Object.keys(m.ibanes).length}`);
console.log(sql ? `SQL: ${join(salida, 'carga.sql')}` : 'Hay bloqueos: no se genera SQL (ver informe-datos.md).');
if (bloqueos.length) process.exit(2);
