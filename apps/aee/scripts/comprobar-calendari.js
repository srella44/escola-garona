/*
 * Comprobación LOCAL de la interpretación del calendario escolar con un PDF real (que no entra en el
 * repositorio): imprime los días no lectivos propuestos, los dudosos y las fechas de curso y de la AEE.
 *
 *   cd apps/aee && npx vite-node scripts/comprobar-calendari.js -- <ruta/calendari.pdf>
 */
import { readFileSync } from 'node:fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { propuestaDePdf } from '../src/pdfCalendario';

const ruta = process.argv.slice(2).filter(a => a !== '--')[0];
if (!ruta) {
  console.error('Ús: npx vite-node scripts/comprobar-calendari.js -- <calendari.pdf>');
  process.exit(1);
}
const fuentes = new URL('../../../node_modules/pdfjs-dist/standard_fonts/', import.meta.url).pathname;
const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(ruta)), standardFontDataUrl: fuentes }).promise;
const p = await propuestaDePdf(doc, pdfjs.OPS);
if (!p) {
  console.log('Plantilla non reconeishuda (era app passarà as suggeriments per tèxte).');
  process.exit(2);
} else {
  console.log(`Cors: ${p.curso.inicio ?? '?'} → ${p.curso.fin ?? '?'} · AEE: ${p.aee ? `${p.aee.inicio} → ${p.aee.fin}` : '?'}`);
  console.log(`\nDies non lectius (${p.noLectivos.length}):`);
  for (const x of p.noLectivos) console.log(`  ${x.fecha}  ${x.clase.padEnd(8)}  ${x.motivo}`);
  console.log(`\nDubtosi (${p.dubtosos.length}):`);
  for (const x of p.dubtosos) console.log(`  ${x.fecha}  ${x.motivo}`);
}
