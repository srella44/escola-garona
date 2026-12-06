/*
 * Genera los ficheros de Apps Script que salen de otros sitios (ADR 0023):
 *  - `Regles.js`   las reglas de `@garona/reglas-evidencias` como objeto global `ReglasEvidencias` (servidor);
 *  - `ReglesPagina.html` las mismas reglas dentro de <script> (la página las incluye con `include_('ReglesPagina')`);
 *  - `Logo.html`   el logo de la escuela como `data:` (la página no carga imágenes de otros sitios).
 * `npm run build -w @garona/evidencias` los reescribe; un test comprueba que están al día.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const CABECERA = '// GENERADO por apps/evidencias/scripts/construir.ts a partir de packages/reglas-evidencias/src/index.ts. No editar a mano.\n';

/** Convierte el módulo de reglas (sin imports) en `var ReglasEvidencias = (function () { … })();`. */
export function reglasComoGlobal(fuente: string): string {
  if (/^\s*import\s/m.test(fuente)) throw new Error('Las reglas de evidencias no pueden importar nada.');
  const js = ts.transpileModule(fuente, { compilerOptions: { target: ts.ScriptTarget.ES2019, module: ts.ModuleKind.ESNext, removeComments: false } }).outputText;
  const nombres = [...js.matchAll(/^export (?:const|function|let|var) (\w+)/gm)].map((m) => m[1]);
  const cuerpo = js.replace(/^export \{\};?\s*$/m, '').replace(/^export (const|function|let|var) /gm, '$1 ');
  if (/^export /m.test(cuerpo)) throw new Error('Exportación no soportada en las reglas.');
  return `// oxlint-disable-next-line no-unused-vars -- global que usan Codi.js y la página\nvar ReglasEvidencias = (function () {\n${cuerpo.trim()}\nreturn { ${nombres.join(', ')} };\n})();\n`;
}

export function generar(raiz = RAIZ): Record<string, string> {
  const global = reglasComoGlobal(readFileSync(join(raiz, 'packages/reglas-evidencias/src/index.ts'), 'utf8'));
  const logo = readFileSync(join(raiz, 'apps/scenaris/public/logo-escola-garona.webp')).toString('base64');
  return {
    'Regles.js': CABECERA + global,
    'ReglesPagina.html': `<!-- GENERADO por apps/evidencias/scripts/construir.ts. No editar a mano. -->\n<script>\n${global}</script>\n`,
    'Logo.html': `data:image/webp;base64,${logo}`,
  };
}

/** Escribe los ficheros generados en `apps/evidencias/apps-script`. */
export function escribir(raiz = RAIZ): void {
  for (const [nombre, contenido] of Object.entries(generar(raiz))) writeFileSync(join(raiz, 'apps/evidencias/apps-script', nombre), contenido);
}
