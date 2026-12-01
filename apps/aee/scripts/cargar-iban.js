/*
 * Paso aparte de la migración desde Zite: carga los IBAN de los monitores. La clave `IBAN_CLAU` solo
 * existe en Cloudflare, así que el cifrado lo hace el propio servidor: este script entra con una
 * cuenta de administración y guarda cada IBAN por `POST /api/admin/monitors` (validación módulo 97,
 * cifrado AES-GCM, máscara y entrada en el registro, igual que si se tecleara en la app). Cada IBAN
 * pide el PIN de la cuenta (reautenticación, ADR 0008): se manda `AEE_PIN`; cada monitor verá una vez
 * el aviso «Eth tòn IBAN a cambiat».
 *
 *   AEE_USUARI=<admin> AEE_PIN=<pin> node scripts/cargar-iban.js <ibanes.json> [https://aee.escolagarona.com]
 *
 * `ibanes.json` = { "<id nuevo del monitor>": "ES…" } (lo escribe migrar-zite-cli.js, permisos 600,
 * fuera del repositorio). Nunca imprime un IBAN completo. Cuando termine bien, BORRAR el fichero de forma
 * segura (`shred -u ibanes.json`) y no copiarlo nunca a copias de seguridad.
 */
import { readFileSync } from 'node:fs';

const [fichero, base = 'https://aee.escolagarona.com'] = process.argv.slice(2).filter(a => a !== '--');
const { AEE_USUARI: usuari, AEE_PIN: pin } = process.env;
if (!fichero || !usuari || !pin) {
  console.error('Uso: AEE_USUARI=<admin> AEE_PIN=<pin> node scripts/cargar-iban.js <ibanes.json> [url]');
  process.exit(1);
}
const mascara = iban => `${iban.slice(0, 2)}•• •••• ${iban.slice(-4)}`;
const ibanes = JSON.parse(readFileSync(fichero, 'utf8'));
const cabeceras = cookie => ({ 'Content-Type': 'application/json', 'X-AEE': '1', Origin: base, ...(cookie ? { Cookie: `__Host-aee=${cookie}` } : {}) });

const r = await fetch(`${base}/api/acceso/entrar`, { method: 'POST', headers: cabeceras(), body: JSON.stringify({ usuari, pin }) });
const cookie = /__Host-aee=([^;]*)/.exec(r.headers.get('set-cookie') ?? '')?.[1];
if (!r.ok || !cookie) { console.error(`No se ha podido entrar (${r.status}).`); process.exit(1); }

const lista = await (await fetch(`${base}/api/admin/monitors`, { headers: cabeceras(cookie) })).json();
let fallos = 0;
for (const [id, iban] of Object.entries(ibanes)) {
  const m = lista.monitors?.find(x => x.id === id);
  if (!m) { console.error(`Monitor ${id} no encontrado.`); fallos += 1; continue; }
  const cuerpo = { id, nom: m.nombre, usuari: m.usuario, rol: m.rol, actiu: m.activo, tarifaHora: m.tarifaHora, iban, pin };
  const g = await fetch(`${base}/api/admin/monitors`, { method: 'POST', headers: cabeceras(cookie), body: JSON.stringify(cuerpo) });
  if (g.ok) console.log(`${m.nombre}: ${mascara(iban)} guardado.`);
  else { fallos += 1; console.error(`${m.nombre}: error ${g.status} ${(await g.text()).slice(0, 200)}`); }
}
await fetch(`${base}/api/acceso/sortir`, { method: 'POST', headers: cabeceras(cookie), body: '{}' });
process.exit(fallos ? 2 : 0);
