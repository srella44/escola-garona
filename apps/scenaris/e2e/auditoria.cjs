/*
 * Auditoría de navegación (revisión L): base local sembrada y llevada a un estado como el de producción
 * (escenarios sin responsables, todos los turnos cerrados, una clase sin alumnado), y para cada
 * rol (administración, dirección, tutora, mestre responsable), a 390 y a 1280: cada entrada del menú, el «+», cada
 * tarea de «Per hèr» y cada aviso de la campana. Anota a dónde lleva, los estados vacíos, los errores de consola y
 * el desbordamiento. Uso: cd apps/scenaris && npm run build && node e2e/auditoria.cjs  (salida en SCENARIS_AUDIT_OUT).
 */
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const RAIZ = path.resolve(__dirname, '..');
const PUERTO = 8790;
const BASE = `http://localhost:${PUERTO}`;
const OUT = process.env.SCENARIS_AUDIT_OUT || '/tmp/scenaris-auditoria';
const PIN = '2580';
fs.mkdirSync(OUT, { recursive: true });

async function servidor() {
  const p = spawn('npx', ['-y', 'wrangler@4.159.0', 'pages', 'dev', 'dist', '--port', String(PUERTO)], { cwd: RAIZ, stdio: 'ignore', detached: true });
  for (let i = 0; i < 90; i++) {
    try { if ((await fetch(`${BASE}/api/acceso/sessio`)).ok) return p; } catch { /* aún no */ }
    await new Promise(r => setTimeout(r, 1000));
  }
  throw new Error('wrangler no arranca');
}
const sql = q => execSync(`npx -y wrangler@4.159.0 d1 execute escola --local --command "${q.replace(/"/g, '\\"')}"`, { cwd: RAIZ, stdio: 'ignore' });

async function main() {
  execSync('npm run db:seed', { cwd: RAIZ, stdio: 'ignore' });
  // Como producción: la mitad de los escenarios sin responsables, turnos cerrados (el enlace es automático), una directora.
  sql(`UPDATE escenaris_etapa SET responsables = '[]' WHERE escenari_id IN (SELECT id FROM escenaris ORDER BY nom LIMIT 5)`);
  sql(`UPDATE torns SET obert_alumnat = 0`);
  sql(`UPDATE docents SET rol = 'direccio' WHERE id = 'd-t5a'`);
  const srv = await servidor();
  const browser = await chromium.launch();
  const informe = [];
  try {
    for (const [rol, usuari] of [['admin', 'direccio.demo'], ['direccio', 'celia.demo'], ['tutora', 'aura.demo'], ['mestre-responsable', 'darius.demo']]) {
      for (const ancho of [390, 1280]) {
        const ctx = await browser.newContext({ viewport: { width: ancho, height: ancho > 400 ? 800 : 844 }, deviceScaleFactor: 1 });
        const page = await ctx.newPage();
        const errores = [];
        page.on('console', m => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) errores.push(m.text()); });
        page.on('pageerror', e => errores.push(e.message));
        await page.goto(BASE);
        await page.getByRole('button', { name: 'Continuar' }).waitFor();
        await page.getByLabel(/usatgèr/i).fill(usuari);
        await page.getByRole('button', { name: 'Continuar' }).click();
        for (const d of PIN) await page.getByRole('button', { name: d, exact: true }).click();
        await page.getByRole('region', { name: 'Ara' }).waitFor();
        const nota = async (que) => {
          await page.waitForTimeout(400);
          const h = (await page.locator('main h1').first().textContent({ timeout: 3000 }).catch(() => '—'))?.trim();
          const vacios = await page.locator('main').getByText(/Non ès|encara non|Sense |Arren|Cap de|non i a|Non i a/).allTextContents().catch(() => []);
          const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
          const f = `${rol}-${ancho}-${String(informe.length).padStart(3, '0')}.png`;
          await page.screenshot({ path: path.join(OUT, f) });
          informe.push({ rol, ancho, que, h1: h, vacios: [...new Set(vacios.map(x => x.trim().slice(0, 120)))].slice(0, 6), desborda: sw > iw, errores: errores.splice(0), captura: f });
        };
        await nota('Inici');
        const abrirMenu = async () => {
          if (ancho < 1024) await page.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Mès' }).click();
          const nav = page.getByRole('navigation', { name: 'Menú principal' });
          // Los grupos están cerrados por defecto: se abren todos.
          for (let i = 0; i < 8 && await nav.locator('button[aria-expanded="false"]').count(); i++) await nav.locator('button[aria-expanded="false"]').first().click();
          return nav;
        };
        let menu = await abrirMenu();
        const entradas = (await menu.getByRole('button').allTextContents()).map(x => x.trim()).filter(Boolean);
        if (ancho < 1024) await page.getByRole('button', { name: 'Barrar eth menú' }).click();
        for (const t of entradas) {
          menu = await abrirMenu();
          const b = menu.getByRole('button', { name: t, exact: true });
          if (await b.getAttribute('aria-expanded') !== null) { if (ancho < 1024) await page.getByRole('button', { name: 'Barrar eth menú' }).click(); continue; }
          await b.click();
          await nota(`menú › ${t}`);
        }
        const mas = page.locator('header').getByRole('button', { name: 'Assignar scenaris' });
        if (await mas.count()) { await mas.click(); await nota('+ › Assignar scenaris'); }
        // Tareas de «Per hèr».
        await page.goto(BASE);
        await page.getByRole('region', { name: 'Ara' }).waitFor();
        const vt = page.getByRole('button', { name: /^Veir totes/ });
        if (await vt.count()) await vt.click();
        const tareas = await page.locator('main section:has(h2:text("Per hèr")) li button').allTextContents();
        for (let i = 0; i < tareas.length; i++) {
          await page.goto(BASE);
          await page.getByRole('region', { name: 'Ara' }).waitFor();
          if (await vt.count()) await vt.click();
          await page.locator('main section:has(h2:text("Per hèr")) li button').nth(i).click();
          await nota(`Per hèr › ${tareas[i].trim().slice(0, 80)}`);
        }
        // Avisos.
        await page.goto(BASE);
        await page.getByRole('region', { name: 'Ara' }).waitFor();
        await page.getByRole('button', { name: /^Avisos/ }).click();
        const avisos = await page.getByRole('dialog', { name: 'Avisos' }).locator('li > button:first-child').allTextContents();
        await nota(`campana (${avisos.length})`);
        for (let i = 0; i < avisos.length; i++) {
          await page.goto(BASE);
          await page.getByRole('region', { name: 'Ara' }).waitFor();
          await page.getByRole('button', { name: /^Avisos/ }).click();
          await page.getByRole('dialog', { name: 'Avisos' }).locator('li > button:first-child').nth(i).click();
          await nota(`aviso › ${avisos[i].trim().slice(0, 80)}`);
        }
        // «Ara».
        await page.goto(BASE);
        const ara = page.getByRole('region', { name: 'Ara' });
        await ara.waitFor();
        const textoAra = (await ara.textContent()).replace(/\s+/g, ' ').slice(0, 160);
        const boton = ara.getByRole('button').first();
        if (await boton.count()) { await boton.click(); await nota(`Ara › ${textoAra}`); }
        await ctx.close();
      }
    }
  } finally {
    await browser.close();
    try { process.kill(-srv.pid, 'SIGTERM'); } catch { /* parado */ }
    fs.writeFileSync(path.join(OUT, 'informe.json'), JSON.stringify(informe, null, 1));
  }
  console.log(`auditoría: ${informe.length} pantallas · ${informe.filter(x => x.errores.length).length} con errores · ${informe.filter(x => x.desborda).length} con desbordamiento`);
}
main().catch(e => { console.error(e); process.exit(1); });
