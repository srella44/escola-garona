/*
 * Pruebas de extremo a extremo de la AEE (fase 5): interfaz construida (`vite build`) + API de Pages
 * Functions + D1 LOCAL con la semilla FICTICIA, servidas por `wrangler pages dev`, y un Chromium
 * de Playwright a 390 px (móvil) y 1280 px (escritorio).
 *
 *   cd apps/aee && npm run e2e
 *
 * Variables: AEE_E2E_CAPTURES (carpeta de capturas; por defecto <tmp>/aee-e2e), AEE_E2E_PUERTO (8788),
 * AEE_E2E_ANCHOS ("390,1280"). Playwright no es dependencia del repositorio: se usa el instalado en la
 * máquina (`require('playwright')`, con NODE_PATH si hace falta).
 *
 * Cada ancho empieza con la base local recién sembrada y recorre:
 *  - monitor: entrar con PIN, «Ara», pasar y sauvar una lista, marcar una sustitución, clase extra,
 *    cambiar el propio PIN, salir (y volver a entrar con el PIN nuevo; «Desbrembar»);
 *  - administración: validar sustituciones en bloque, aprobar la clase extra, cobrar a una familia
 *    (doble clic → un solo cobro), pasos de la liquidación del mes, ver un IBAN (y verlo en el
 *    registro), exportar el CSV;
 *  - «Calendari escolar»: subir un PDF FICTICIO con la estructura de la plantilla de la escuela
 *    (`e2e/pdf-calendari-ficticiu.cjs`), días no lectivos marcados solos al interpretarlo, dudosos a
 *    mano, correcciones (intervalo, día, arrastre), previsión («N sessions s’anullaràn»), guardar,
 *    quitar un día y usar las fechas de la AEE como inicio y fin de la temporada;
 *  - actualización obligatoria (ADR 0011): una app vieja (X-Version de otro build) recibe 409 VERSION al
 *    entrar y al sauvar, ve la pantalla «Ia ua version naua» y «Actualizar ara» la recarga a la desplegada;
 *    un despliegue nuevo (version.json distinto) la enseña al volver a la app y, mientras no llega,
 *    «Actualizant…» reintenta solo;
 *  - dos navegadores con la misma lista: el segundo recibe el aviso de conflicto (409) y nada se pisa;
 *  - funciones nuevas: editar ficha e inscripción (previsión), documentos de pago (resumen, con IBAN,
 *    hoja; PDF), «Copiar IBAN», importar un .xlsx FICTICIO, informe y CSV de asistencia y «Nau cors»;
 *  - funciones finales («finals»): PWA, «Revisat», «Deishar saldat», tarifas y pack (y «Aplicar eth prètz nau»), eliminar monitor,
 *    descripción y «Duplicar», identidad de la AEE, resúmenes anuales, descartar temporada, calendario a
 *    1280 px y el perfil; y «Familhes» de la temporada anterior tras activar la nueva.
 * En cada pantalla: sin errores en la consola ni de la página y sin desbordamiento horizontal.
 */
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const { pdfCalendariFicticiu } = require('./pdf-calendari-ficticiu.cjs');
const { xlsxFicticiu } = require('./xlsx-ficticiu.cjs');

const RAIZ = path.resolve(__dirname, '..');
const PUERTO = Number(process.env.AEE_E2E_PUERTO || 8788);
const BASE = `http://localhost:${PUERTO}`;
const CAPTURAS = process.env.AEE_E2E_CAPTURES || path.join(os.tmpdir(), 'aee-e2e');
const ANCHOS = (process.env.AEE_E2E_ANCHOS || '390,1280').split(',').map(Number);
const PIN = '2580';
const PIN_NOU = '3691';
const WRANGLER = 'wrangler@4.159.0';

fs.mkdirSync(CAPTURAS, { recursive: true });
const resultados = [];
let fallos = 0;

function sh(cmd) {
  execSync(cmd, { cwd: RAIZ, stdio: ['ignore', 'ignore', 'inherit'] });
}

async function arrancarServidor() {
  const p = spawn('npx', ['-y', WRANGLER, 'pages', 'dev', 'dist', '--port', String(PUERTO)], { cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let log = '';
  p.stdout.on('data', d => { log += d; });
  p.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 90; i++) {
    try {
      const r = await fetch(`${BASE}/api/acceso/sessio`);
      if (r.ok) return { p, log: () => log };
    } catch { /* aún no */ }
    await new Promise(r => setTimeout(r, 1000));
  }
  throw new Error(`wrangler pages dev no arranca:\n${log}`);
}
function pararServidor(s) {
  try { process.kill(-s.p.pid, 'SIGTERM'); } catch { /* ya parado */ }
}

/** Contexto con vigilancia: errores de consola/página y desbordamiento horizontal. */
async function abrir(browser, ancho, nombre, op = {}) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: ancho < 600 ? 844 : 900 }, acceptDownloads: true, deviceScaleFactor: op.escala || 1 });
  const page = await ctx.newPage();
  const errores = [];
  page.on('console', m => {
    if (m.type() !== 'error') return;
    // Respuestas 4xx esperadas en una prueba concreta (p. ej. el 409 del conflicto).
    if (op.permitidos && op.permitidos.some(re => re.test(m.text()))) return;
    errores.push(`consola: ${m.text()}`);
  });
  page.on('pageerror', e => errores.push(`página: ${e.message}`));
  let n = 0;
  const captura = async (etiqueta, o = {}) => {
    const f = path.join(CAPTURAS, `${ancho}-${nombre}-${String(++n).padStart(2, '0')}-${etiqueta}.png`);
    await page.waitForTimeout(250);
    await page.screenshot({ path: f, fullPage: !o.soloPantalla });
    const ancho2 = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    if (ancho2[0] > ancho2[1]) errores.push(`desbordamiento horizontal en «${etiqueta}»: ${ancho2[0]} > ${ancho2[1]}`);
  };
  return { ctx, page, errores, captura };
}

/** Cada estado es accesible en un toque, incluso con el filtro de pendientes. */
async function marcarPrimero(page, estado) {
  const fila = page.getByTestId('lista').locator('li[data-estado]').first();
  const boton = fila.locator(`button[data-marca="${estado}"]`);
  if (await boton.getAttribute('aria-pressed') !== 'true') await boton.click();
  if (await fila.getAttribute('data-estado') !== estado || await boton.getAttribute('aria-pressed') !== 'true') throw new Error(`no se llega a ${estado}`);
  if (!(await boton.getAttribute('aria-label'))?.includes(' · ')) throw new Error('falta el nombre en el botón de estado');
}
const aviso = (page, re) => page.locator('[role=status]').filter({ hasText: re }).first().waitFor({ timeout: 10000 });

async function entrar(page, usuari, pin) {
  await page.goto(BASE);
  // La pantalla de acceso ya pintada (con usuarios recordados o sin ellos) antes de mirar.
  await page.getByRole('button', { name: 'Continuar' }).waitFor();
  const recordado = page.getByRole('button', { name: new RegExp(`^${usuari.slice(0, 2).toUpperCase()} ${usuari.replace('.', '\\.')}$`) });
  if (await recordado.isVisible().catch(() => false)) await recordado.click();
  else {
    await page.getByLabel(/Usuari/).fill(usuari);
    await page.getByRole('button', { name: 'Continuar' }).click();
  }
  for (const d of pin) await page.getByRole('button', { name: d, exact: true }).click();
}
async function salir(page) {
  // «Barrar session» solo está en el perfil (avatar de la cabecera / pie de la barra lateral).
  await page.getByRole('button', { name: /^Eth mèn perfil · / }).filter({ visible: true }).first().click();
  await page.getByRole('dialog', { name: 'Eth mèn perfil' }).getByRole('button', { name: 'Barrar session' }).click();
  await page.getByRole('button', { name: 'Continuar' }).waitFor();
}
/** Pantallas de gestión: dentro de la Consòla (la entrada «Consòla» del menú y, allí, su tarjeta). */
const DE_CONSOLA = ['Familhes', 'Sessions', 'Activitats', 'Monitors', 'Pagaments', 'Informes'];
async function irA(page, ancho, seccion) {
  const nav = page.getByRole('navigation', { name: 'Seccions' });
  if (DE_CONSOLA.includes(seccion)) {
    await nav.getByRole('button', { name: 'Consòla', exact: true }).click();
    await page.getByRole('heading', { level: 1, name: 'Consòla' }).waitFor();
    await page.getByTestId('seccions-consola').getByRole('button', { name: new RegExp(`^${seccion}`) }).first().click();
    return;
  }
  await nav.getByRole('button', { name: seccion, exact: true }).click();
}

/**
 * Menú (ADR 0016, 0020): lo de monitor arriba (solo quien da clases) y la Consòla separada (solo la
 * administración). En el móvil, la barra inferior según el rol y «Mès» SOLO con las secciones de la Consòla.
 * Cada destino, una vez por superficie (barra, cajón, barra lateral); el perfil, una vez (el avatar de arriba).
 * Ninguna pantalla de gestión queda fuera de la Consòla.
 */
async function comprobarMenu(page, ancho, { admin, imparte }) {
  const nav = page.getByRole('navigation', { name: 'Seccions' });
  const consola = await nav.getByRole('button', { name: 'Consòla', exact: true }).count();
  if (consola !== (admin ? 1 : 0)) throw new Error(`entrada «Consòla»: ${consola} (admin=${admin})`);
  // Sin la cara de la Consòla, nada de ella (salvo el interruptor de quien es las dos cosas).
  if (!admin && await page.getByText('Consòla').filter({ visible: true }).count() !== await page.getByTestId('interruptor-cara').getByText('Consòla').count()) throw new Error('un monitor ve la Consòla');
  if (await nav.getByRole('button', { name: 'Es mies classes', exact: true }).count() !== (imparte ? 1 : 0)) throw new Error('«Es mies classes» en el menú');
  if (await nav.getByRole('button', { name: 'Inici', exact: true }).count() !== (imparte ? 1 : 0)) throw new Error('«Inici» en el menú');
  // Sin repeticiones en la superficie visible (barra inferior o barra lateral) y el perfil una sola vez.
  const textos = (await nav.getByRole('button').filter({ visible: true }).allInnerTexts()).map(t => t.trim().replace(/\s+/g, ' ')).filter(Boolean);
  if (new Set(textos).size !== textos.length) throw new Error(`entradas repetidas: ${textos.join(' | ')}`);
  const perfiles = await page.getByRole('button', { name: /^Eth mèn perfil · / }).filter({ visible: true }).count();
  if (perfiles !== 1) throw new Error(`«Eth mèn perfil»: ${perfiles}`);
  if (ancho < 1024) {
    const esperada = !admin ? ['Inici', 'Passar lista', 'Es mies classes']
      : imparte ? ['Inici', 'Es mies classes', 'Passar lista', 'Consòla', 'Mès'] : ['Consòla', 'Familhes', 'Crubar', 'Sessions', 'Mès'];
    if (textos.join(' | ') !== esperada.join(' | ')) throw new Error(`barra inferior: ${textos.join(' | ')}`);
  }
  if (!admin) return;
  if (ancho < 1024) {
    await nav.getByRole('button', { name: 'Mès', exact: true }).click();
    const menu = page.getByRole('dialog', { name: 'Mès' });
    await menu.getByTestId('menu-consola').waitFor();
    // En «Mès», solo las secciones de la Consòla (lo de la barra y el perfil no se repiten).
    for (const t of ['Inici', 'Es mies classes', 'Consòla', 'Passar lista', 'Crubar']) {
      if (await menu.getByRole('button', { name: t, exact: true }).count()) throw new Error(`«${t}» repetido en «Mès»`);
    }
    if (await menu.getByRole('button', { name: /^Eth mèn perfil/ }).count()) throw new Error('perfil repetido en «Mès»');
    if (await menu.locator('[data-grupo]').count() !== 4) throw new Error('«Mès» sin los 4 grupos de la Consòla');
    await menu.getByRole('button', { name: 'Barrar eth menú' }).click();
  } else {
    await page.getByTestId('menu-consola').waitFor();
    if (await page.getByTestId('menu-monitor').count() !== (imparte ? 1 : 0)) throw new Error('bloque de monitor en la barra lateral');
  }
  await nav.getByRole('button', { name: 'Consòla', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Consòla' }).waitFor();
  const entradas = await page.getByTestId('seccions-consola').locator('li > button').count();
  if (entradas !== 13) throw new Error(`Consòla: ${entradas} secciones`);
  // Una sección de la Consòla lleva la fila de accesos («‹ Consòla» y las demás).
  await page.getByTestId('seccions-consola').getByRole('button', { name: /^Activitats/ }).click();
  await page.getByRole('navigation', { name: 'Consòla' }).getByRole('button', { name: /Consòla/ }).click();
  await page.getByRole('heading', { level: 1, name: 'Consòla' }).waitFor();
  if (imparte) {
    await nav.getByRole('button', { name: 'Inici', exact: true }).click();
    await page.getByRole('heading', { name: /^Bon dia, / }).waitFor();
  }
}

/** El naranja es SOLO para la acción del día (botón central / lateral, `data-accion-dia`): ningún otro botón visible. */
async function soloUnNaranja(page) {
  const otros = await page.evaluate(() => [...document.querySelectorAll('button')]
    .filter(b => b.offsetParent && !b.closest('[data-accion-dia]'))
    .filter(b => [b, ...b.querySelectorAll('*')].some(el => ['rgb(238, 102, 51)', 'rgb(201, 78, 31)', 'rgb(227, 93, 42)'].includes(getComputedStyle(el).backgroundColor)))
    .map(b => b.textContent.trim()));
  if (otros.length) throw new Error(`botones naranjas fuera del central: ${otros.join(' | ')}`);
  const dia = await page.locator('[data-accion-dia]').filter({ visible: true }).count();
  if (dia !== 1) throw new Error(`acción del día visible: ${dia}`);
}
/** Carpeta «Pendents dera consòla» (en la página de la Consòla) abierta. */
async function abrirPendents(page) {
  const cap = page.getByTestId('pendents-consola').getByRole('button', { name: /^Pendents dera consòla/ });
  if (await cap.getAttribute('aria-expanded') !== 'true') await cap.click();
  await page.getByTestId('per-her').waitFor();
}
/** Abre una fila de «Pendents dera consòla» (abriendo la carpeta si está cerrada) y devuelve su lista desplegada. */
async function tarea(page, fila, region) {
  await abrirPendents(page);
  const boton = page.getByTestId('per-her').getByRole('button', { name: fila });
  await boton.click();
  return page.getByTestId('per-her').getByRole('region', { name: region, exact: true });
}

async function paso(nombre, fn) {
  const t0 = Date.now();
  try {
    await fn();
    resultados.push({ nombre, ok: true, ms: Date.now() - t0 });
    console.log(`  ✓ ${nombre}`);
  } catch (e) {
    fallos++;
    resultados.push({ nombre, ok: false, error: String(e && e.message || e).split('\n')[0] });
    console.log(`  ✗ ${nombre}\n    ${String(e && e.stack || e).split('\n').slice(0, 4).join('\n    ')}`);
  }
}
const comprobarErrores = (w, cual) => { if (w.errores.length) throw new Error(`${cual}: ${w.errores.join(' | ')}`); };

async function monitor(browser, ancho) {
  // 422 (PIN actual erróneo, a propósito) y 401 (PIN viejo tras cambiarlo, a propósito).
  const w = await abrir(browser, ancho, 'monitor', { permitidos: [/status of 422/, /status of 401/] });
  const { page, captura } = w;
  await paso(`${ancho} monitor · entrar con PIN y «Ara»`, async () => {
    await page.goto(BASE);
    await captura('acces');
    await entrar(page, 'aina.portet', PIN);
    await page.getByRole('heading', { name: /Bon dia, Aina/ }).waitFor();
    // «Per hèr» del monitor: solo lo suyo (listas por pasar, substituciones); nada de la administración.
    await page.getByTestId('per-her-monitor').waitFor();
    if (await page.getByTestId('pendents-consola').count() || await page.getByTestId('cifres').count()) throw new Error('cosas de la administración en «Inici»');
    if (await page.getByTestId('interruptor-cara').count()) throw new Error('interruptor de cara para un monitor');
    await soloUnNaranja(page);
    // La tarjeta del mes solo informa: «Es mies classes» está una sola vez (en la navegación).
    if (await page.getByRole('main').getByRole('button', { name: /mies classes/ }).count()) throw new Error('«Es mies classes» repetido en el inicio');
    await captura('ara');
    await comprobarMenu(page, ancho, { admin: false, imparte: true });
  });
  await paso(`${ancho} monitor · pasar lista y sauvar`, async () => {
    await page.getByRole('main').getByRole('button', { name: /Passar/ }).first().click();
    await page.getByTestId('lista').waitFor();
    await captura('lista');
    await marcarPrimero(page, 'ABSENT');
    await page.getByRole('button', { name: 'Tornar', exact: true }).click();
    const salir = page.getByRole('dialog', { name: 'Cambis sense sauvar' });
    await salir.getByRole('button', { name: 'Contunhar' }).click();
    if (await page.getByTestId('lista').locator('li[data-estado]').first().getAttribute('data-estado') !== 'ABSENT') throw new Error('se perdió la ausencia al continuar');
    const todos = page.getByRole('button', { name: /Marcar es \d+ pendents coma presents/ });
    if (await todos.isVisible().catch(() => false)) await todos.click();
    await page.getByRole('button', { name: /^Sauvar lista \(\d+\)$/ }).click();
    await aviso(page, /Lista sauvada/);
    await page.getByRole('heading', { name: /Bon dia, Aina/ }).waitFor();
    await captura('lista-sauvada');
  });
  await paso(`${ancho} monitor · marcar una sustitución`, async () => {
    await irA(page, ancho, 'Es mies classes');
    await page.getByRole('region', { name: 'Resum deth mes' }).waitFor();
    await soloUnNaranja(page);
    await captura('mes');
    const filas = page.locator('section', { has: page.locator('h2', { hasText: /^Sessions/ }) }).locator('li > button');
    // El primer día de mes (hora de Madrid) aún no hay sesiones: se mira el mes anterior.
    if (!await filas.count()) {
      await page.getByRole('button', { name: 'Mes anterior' }).click();
      await page.getByRole('region', { name: 'Resum deth mes' }).waitFor();
      await filas.first().waitFor({ timeout: 5000 }).catch(() => undefined);
    }
    const n = await filas.count();
    let hecho = false;
    for (let i = n - 1; i >= 0 && !hecho; i--) {
      await filas.nth(i).click();
      const corregir = page.getByRole('button', { name: /^Corregir/ });
      if (await corregir.isVisible().catch(() => false)) {
        await corregir.click();
        await page.getByRole('button', { name: 'Un companh' }).click();
        // Nuri: su mes no está enviado (con un compañero de mes enviado la regla lo rechaza, 422).
        await page.getByLabel('Companh que l’a hèta').selectOption({ label: 'Nuri Bonet' });
        await captura('substitucion');
        await page.getByRole('dialog').getByRole('button', { name: 'Sauvar' }).click();
        await aviso(page, /substitucion queda pendenta de validar/);
        hecho = true;
      } else {
        await page.getByRole('button', { name: 'Barrar', exact: true }).click();
      }
    }
    if (!hecho) throw new Error('cap session editable');
  });
  await paso(`${ancho} monitor · en tornar deth pas de lista, «Es mies classes» està coma se deishèc`, async () => {
    // El pase de lista se abre encima de la pantalla (que sigue montada): al sauvar y volver, el mismo mes y el
    // mismo desplazamiento, con los datos ya refrescados.
    const anterior = page.getByRole('button', { name: 'Mes anterior' });
    if (await anterior.isDisabled()) { console.log('    (sense mes anterior: non se comprova)'); return; }
    await anterior.click();
    await page.locator('main [aria-busy="true"]').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    const textoMes = anterior.locator('xpath=following-sibling::span[1]');
    const mes = await textoMes.innerText();
    const filas = page.locator('section', { has: page.locator('h2', { hasText: /^Sessions/ }) }).locator('li > button');
    await filas.first().waitFor({ timeout: 5000 });
    let y = null;
    for (let i = await filas.count() - 1; i >= 0 && y === null; i--) {
      await filas.nth(i).click();
      const lista = page.getByRole('dialog').getByRole('button', { name: /^((Passar|Revisar) lista|Contunhar)$/ });
      if (await lista.isVisible().catch(() => false)) {
        y = await page.evaluate(() => window.scrollY);
        await lista.click();
      } else {
        await page.getByRole('button', { name: 'Barrar', exact: true }).click();
      }
    }
    if (y === null) throw new Error('cap session damb lista en mes anterior');
    await page.getByTestId('lista').waitFor();
    const primero = page.getByTestId('lista').locator('li[data-estado]').first();
    await marcarPrimero(page, await primero.getAttribute('data-estado') === 'PRESENT' ? 'ABSENT' : 'PRESENT');
    await page.getByRole('button', { name: /^Sauvar lista \(\d+\)$/ }).click();
    await aviso(page, /Lista sauvada/);
    await page.getByRole('region', { name: 'Resum deth mes' }).waitFor();
    if (await textoMes.innerText() !== mes) throw new Error(`mes cambiat: ${mes} → ${await textoMes.innerText()}`);
    const y2 = await page.evaluate(() => window.scrollY);
    if (Math.abs(y2 - y) > 80) throw new Error(`desplaçament perdut: ${y} → ${y2}`);
    await captura('mes-en-tornar-dera-lista');
  });
  await paso(`${ancho} monitor · clase extra`, async () => {
    await page.getByRole('button', { name: 'Classa extra' }).click();
    const d = page.getByRole('dialog');
    await d.getByRole('button', { name: 'Recuperacion' }).click();
    await d.getByLabel('Data').fill('2026-11-27');
    await d.getByLabel('Inici').fill('18:00');
    await d.getByLabel('Fin').fill('19:00');
    await d.getByLabel('Observacions (opcionau)').fill('Recuperacion (e2e, ficticia)');
    await captura('extra');
    await d.getByRole('button', { name: 'Registrar classa extra' }).click();
    await aviso(page, /registrada|pendenta d’aprovar/);
  });
  await paso(`${ancho} monitor · cambiar el propio PIN`, async () => {
    // El cambio de PIN solo está en el perfil (avatar, arriba a la derecha / pie del menú lateral).
    await page.getByRole('button', { name: /^Eth mèn perfil · / }).filter({ visible: true }).first().click();
    const d = page.getByRole('dialog', { name: 'Eth mèn perfil' });
    await d.getByLabel('PIN actuau').fill('1111');
    await d.getByLabel('PIN nau').fill(PIN_NOU);
    await d.getByLabel('Repetís-lo').fill(PIN_NOU);
    await d.getByRole('button', { name: 'Cambiar PIN' }).click();
    await d.getByRole('alert').filter({ hasText: /PIN actuau non ei corrècte/ }).waitFor();
    await d.getByLabel('PIN actuau').fill(PIN);
    await captura('pin');
    await d.getByRole('button', { name: 'Cambiar PIN' }).click();
    await aviso(page, /PIN cambiat/);
  });
  await paso(`${ancho} monitor · salir, entrar con el PIN nuevo y «Desbrembar»`, async () => {
    await salir(page);
    await page.getByRole('button', { name: 'AI aina.portet', exact: true }).waitFor();
    await captura('sortida');
    await entrar(page, 'aina.portet', PIN);
    await page.getByRole('alert').filter({ hasText: /incorrècte/ }).waitFor();
    for (const d of PIN_NOU) await page.getByRole('button', { name: d, exact: true }).click();
    await page.getByRole('heading', { name: /Bon dia, Aina/ }).waitFor();
    await salir(page);
    await page.getByRole('button', { name: 'Desbrembar aina.portet' }).click();
    if (await page.getByRole('button', { name: 'AI aina.portet', exact: true }).count()) throw new Error('encara recordat');
    const guardado = await page.evaluate(() => localStorage.getItem('aee_usuaris'));
    if (guardado && guardado.includes('aina')) throw new Error(`localStorage: ${guardado}`);
  });
  await paso(`${ancho} monitor · sin errores ni desbordamiento`, async () => comprobarErrores(w, 'monitor'));
  await w.ctx.close();
}

async function administracion(browser, ancho) {
  const w = await abrir(browser, ancho, 'admin');
  const { page, captura } = w;
  await paso(`${ancho} admin · entrar ena Consòla (sense classes, era Consòla ei eth sòn inici)`, async () => {
    await entrar(page, 'admin.demo', PIN);
    await page.getByRole('heading', { level: 1, name: 'Consòla' }).waitFor();
    // «Pendents dera consòla»: carpeta cerrada por defecto, con el total y una línea de resumen.
    if (await page.getByTestId('interruptor-cara').count()) throw new Error('interruptor de cara sin clases');
    const carpeta = page.getByTestId('pendents-consola');
    const cap = carpeta.getByRole('button', { name: /^Pendents dera consòla/ });
    if (await cap.getAttribute('aria-expanded') !== 'false') throw new Error('la carpeta no empieza cerrada');
    if (await page.getByTestId('per-her').count()) throw new Error('tareas visibles con la carpeta cerrada');
    const total = Number(await carpeta.getByTestId('pendents-consola-total').innerText());
    const resum = await carpeta.getByTestId('pendents-consola-resum').innerText();
    if (!total || !/per crubar/.test(resum)) throw new Error(`carpeta: ${total} · ${resum}`);
    await captura('consola-pendents-barrat');
    await cap.click();
    const perHer = page.getByTestId('per-her');
    const tareas = perHer.locator('ul > li > button');
    if (await tareas.count() !== total) throw new Error(`carpeta: ${total} en el total y ${await tareas.count()} filas`);
    // Agrupadas como la Consòla; una fila por tipo de tarea, cada una una sola vez; segunda línea en UNA línea.
    if (!await perHer.getByRole('list', { name: 'Familhes e crubaments' }).count()) throw new Error('sin el grupo «Familhes e crubaments»');
    const filas = await tareas.allInnerTexts();
    const altas = await perHer.locator('ul > li > button span.truncate').evaluateAll(xs => xs.filter(x => x.scrollWidth > x.clientWidth + 1).map(x => x.textContent));
    if (altas.length) throw new Error(`segunda línea cortada: ${altas.join(' | ')}`);
    const tipos = filas.map(f => f.split('\n')[0].replace(/\d+([,.]\d+)?/g, '#'));
    if (new Set(tipos).size !== tipos.length) throw new Error(`tareas repetidas: ${tipos.join(' | ')}`);
    if (!filas.some(f => /^Validar \d+ substitucion/.test(f))) throw new Error(`sin «Validar»: ${tipos.join(' | ')}`);
    // Las cifras de la AEE en teselas (cada una lleva a su pantalla).
    await page.getByTestId('cifres').getByRole('button', { name: /Alumnes inscrits/ }).waitFor();
    await page.getByTestId('cifres').getByRole('button', { name: /Classes de .*€ monitors · Informes/ }).waitFor();
    await soloUnNaranja(page);
    await captura('consola-pendents-dubert');
    // Abierta o cerrada se recuerda en el aparato.
    await page.reload();
    await page.getByRole('heading', { level: 1, name: 'Consòla' }).waitFor();
    if (await page.getByTestId('pendents-consola').getByRole('button', { name: /^Pendents dera consòla/ }).getAttribute('aria-expanded') !== 'true') throw new Error('la carpeta no se recuerda abierta');
    await comprobarMenu(page, ancho, { admin: true, imparte: false });
  });
  await paso(`${ancho} admin · validar sustituciones en bloque`, async () => {
    const sec = await tarea(page, /^Validar \d+ substitucions?/, 'Substitucions per validar');
    const todas = sec.getByRole('button', { name: 'Validar totes' });
    await (await todas.isVisible().catch(() => false) ? todas : sec.getByRole('button', { name: 'Validar' })).click();
    await aviso(page, /validad|Hèt|substituc/i);
    await sec.waitFor({ state: 'detached' });
    if (await page.getByTestId('per-her').getByRole('button', { name: /^Validar \d+ substitucion/ }).count()) throw new Error('la fila sigue');
  });
  await paso(`${ancho} admin · aprobar la clase extra del monitor`, async () => {
    const sec = await tarea(page, /^Aprovar \d+ class/, 'Classes extra per aprovar');
    const fila = sec.locator('li', { hasText: 'Recuperacion (e2e, ficticia)' });
    await fila.getByRole('button', { name: 'Aprovar' }).click();
    await aviso(page, /Classa extra aprovada/);
    await fila.waitFor({ state: 'detached' });
    await captura('inici-resolt');
  });
  await paso(`${ancho} admin · cobrar a una familia (doble clic → un solo cobro)`, async () => {
    const sec = await tarea(page, /^Crubar \d+ famil/, 'Familhes damb deute');
    await sec.getByRole('button', { name: 'Crubar', exact: true }).first().click();
    const d = page.getByRole('dialog');
    const boton = d.getByRole('button', { name: /^Crubar \d/ });
    await boton.waitFor();
    await captura('crubar');
    const respuestas = [];
    page.on('response', r => { if (r.url().endsWith('/api/admin/crubar')) respuestas.push(r); });
    await boton.dblclick();
    await aviso(page, /Crubat/);
    await page.waitForTimeout(800);
    const cuerpos = await Promise.all(respuestas.map(r => r.json()));
    if (!respuestas.every(r => r.status() === 200)) throw new Error(`estados ${respuestas.map(r => r.status())}`);
    const ids = cuerpos.map(c => JSON.stringify(c.cobraments));
    if (new Set(ids).size !== 1) throw new Error(`cobros distintos: ${ids.join(' / ')}`);
    const peticiones = respuestas.map(r => JSON.parse(r.request().postData()).peticio);
    if (new Set(peticiones).size !== 1) throw new Error('peticio distinta');
    // Reenvío de la misma petición (p. ej. la red reintenta): el servidor no vuelve a cobrar.
    const r2 = await page.request.post(`${BASE}/api/admin/crubar`, {
      headers: { 'Content-Type': 'application/json', 'X-AEE': '1', Origin: BASE }, data: respuestas[0].request().postData(),
    });
    const c2 = await r2.json();
    if (r2.status() !== 200 || JSON.stringify(c2.cobraments) !== ids[0]) throw new Error(`reenvío: ${r2.status()} ${JSON.stringify(c2)}`);
    console.log(`    (${respuestas.length} petición(es) desde la interfaz + 1 reenvío con la misma «peticio» → ${cuerpos[0].cobraments.length} cobro(s), sin duplicar)`);
  });
  await paso(`${ancho} admin · pasos de la liquidación del mes`, async () => {
    // «Pagaments» va dentro de la Consòla.
    await irA(page, ancho, 'Consòla');
    await page.getByTestId('seccions-consola').getByRole('button', { name: /^Pagaments/ }).click();
    await page.getByRole('region', { name: 'Resum deth mes' }).waitFor();
    await captura('pagaments');
    const pasos = [/^Enviar \d+$/, /^Barrar \d+$/, /^Marcar \d+ coma pagades$/];
    let hechos = 0;
    for (const re of pasos) {
      const b = page.getByRole('button', { name: re });
      if (await b.isVisible().catch(() => false)) {
        await b.click();
        await aviso(page, /./);
        await page.waitForTimeout(600);
        hechos++;
      }
    }
    // Mes anterior: lo barrado se paga.
    await page.getByRole('button', { name: 'Mes anterior' }).click();
    const pagar = page.getByRole('button', { name: /^Marcar \d+ coma pagades$/ });
    await pagar.waitFor({ timeout: 8000 }).catch(() => {});
    if (await pagar.isVisible().catch(() => false)) {
      await pagar.click();
      await aviso(page, /./);
      hechos++;
    }
    await captura('pagaments-fets');
    if (!hechos) throw new Error('cap pas fet');
    console.log(`    (${hechos} paso(s) de liquidación)`);
  });
  await paso(`${ancho} admin · ver un IBAN y verlo en el registro`, async () => {
    await irA(page, ancho, 'Consòla');
    await page.getByTestId('seccions-consola').getByRole('button', { name: /^Monitors/ }).click();
    // Fila de una línea: se despliega y «Veir ficha» abre la hoja (IBAN, código, eliminar).
    await page.getByRole('button', { name: /Aina Portet/ }).click();
    await page.getByRole('main').getByRole('button', { name: 'Veir ficha' }).click();
    await page.getByRole('button', { name: 'Mostrar er IBAN' }).click();
    await aviso(page, /IBAN consultat/);
    const iban = await page.getByTestId('iban-m-aina').innerText();
    if (!/^ES\d{2}( \d{4}){5}$/.test(iban.trim())) throw new Error(`IBAN: ${iban}`);
    await captura('iban');
    await page.getByRole('button', { name: 'Barrar', exact: true }).click();
    await irA(page, ancho, 'Consòla');
    await page.getByRole('button', { name: /Registre de cambis/ }).click();
    await page.getByPlaceholder(/Filtrar/).fill('IBAN');
    await page.getByTestId('registre').getByText('IBAN consultat').first().waitFor();
    await captura('registre');
  });
  await paso(`${ancho} admin · exportar CSV`, async () => {
    await irA(page, ancho, 'Familhes');
    await soloUnNaranja(page);
    await page.getByRole('main').getByRole('button', { name: /^Filtres/ }).click();
    const [descarga] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar CSV' }).click()]);
    const f = path.join(CAPTURAS, `${ancho}-crubaments.csv`);
    await descarga.saveAs(f);
    const t = fs.readFileSync(f, 'utf8');
    if (!t.startsWith('﻿') || !t.includes(';') || t.split('\n').length < 3) throw new Error(`CSV: ${t.slice(0, 80)}`);
    await captura('familhes');
  });
  await paso(`${ancho} admin · resto de pantallas sin errores (API)`, async () => {
    const sinError = async etiqueta => {
      await page.getByText('Cargant…').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
      if (await page.getByRole('alert').count()) throw new Error(`${etiqueta}: ${await page.getByRole('alert').first().innerText()}`);
    };
    await page.getByRole('main').getByRole('button', { name: 'Inscripcions' }).click();
    await sinError('inscripcions');
    await page.getByRole('main').getByRole('button', { name: 'Alumnes', exact: true }).click();
    // «Familhes» agrupada por clase (orden de la escuela), grupos cerrados sin buscar; al buscar, abiertos.
    const grops = page.getByTestId('grop-familhes');
    await grops.first().waitFor();
    const titols = await grops.locator('> button').evaluateAll(xs => xs.map(x => x.getAttribute('aria-label')));
    const ordre = ['I3', 'I4', 'I5', '1èr', '2au', '3au', '4au', '5au', '6au'];
    const pos = titols.map(t => ordre.indexOf(t.split(' ')[0]));
    if (pos.some(x => x < 0) || pos.some((x, i) => i && x < pos[i - 1]) || !/^I3 A · \d+ alumnes?$/.test(titols[0])) throw new Error(`grops: ${titols.join(' | ')}`);
    if (await grops.locator('> button[aria-expanded=true]').count()) throw new Error('grops dubèrti sense cercar');
    await page.getByRole('main').getByLabel('Cercar familha').fill('Bruna');
    await page.locator('main [aria-busy="true"]').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    await page.getByTestId('lista-familhes').getByRole('button', { name: /^Bruna/ }).first().waitFor();
    if (await grops.count() !== 1 || await grops.locator('> button[aria-expanded=true]').count() !== 1) throw new Error('era cerca non deishe sonque eth grop damb resultats, dubèrt');
    await captura('familhes-cerca');
    await page.getByRole('main').getByLabel('Cercar familha').fill('');
    await page.locator('main [aria-busy="true"]').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    await page.getByRole('main').getByRole('button', { name: /^I3 A · / }).click();
    await page.getByRole('main').getByRole('button', { name: /Exemple/ }).first().click();
    await page.getByRole('main').getByRole('button', { name: /^Daurir ficha/ }).click();
    await page.getByRole('heading', { name: /Exemple/ }).waitFor();
    await sinError('ficha');
    await soloUnNaranja(page);
    await captura('ficha');
    await irA(page, ancho, 'Sessions');
    await page.getByRole('button', { name: /^Per resòlver/ }).waitFor();
    await sinError('sessions');
    await soloUnNaranja(page);
    await captura('sessions');
    for (const [t, re, titulo] of [['Activitats', /Activitats/, /^Activitats$/], ['Substitucions', /Substitucions temporaus/, /^Substitucions$/], ['Assistencia', /Assisténcia/, /^Assisténcia$/], ['Informes', /Informes/, /^Informes$/], ['Monitors', /^Monitors/, /^Monitors$/], ['Pagaments', /^Pagaments/, /^Pagaments$/]]) {
      await irA(page, ancho, 'Consòla');
      await page.getByTestId('seccions-consola').getByRole('button', { name: re }).first().click();
      await page.getByRole('heading', { level: 1, name: titulo }).waitFor();
      await sinError(t);
      await soloUnNaranja(page);
    }
    await captura('informes');
    await irA(page, ancho, 'Consòla');
    await page.getByRole('button', { name: /Tarifes dera temporada/ }).click();
    await page.getByRole('dialog', { name: /Tarifes/ }).waitFor();
    await page.getByRole('button', { name: 'Barrar', exact: true }).click();
  });
  await paso(`${ancho} admin · calendari escolar: pujar, interpretacion automatica, correccions, previsio e sauvar`, async () => {
    await irA(page, ancho, 'Consòla');
    await page.getByTestId('seccions-consola').getByRole('button', { name: /Calendari escolar/ }).click();
    await page.getByRole('heading', { name: 'Calendari escolar' }).waitFor();
    await soloUnNaranja(page);
    await captura('calendari-vuet');
    // PDF FICTICIO con la estructura de la plantilla de la escuela, para el curso de la semilla (2026/27).
    await page.getByTestId('fichèr-calendari').setInputFiles({ name: 'calendari-ficticiu.pdf', mimeType: 'application/pdf', buffer: pdfCalendariFicticiu(2026) });
    await aviso(page, /Calendari escolar pujat/);
    // En el móvil el documento va plegado (sale abierto mientras no hay ninguno subido).
    const doc = page.getByRole('button', { name: /Calendari dera escòla/ });
    if (ancho < 1024 && await doc.getAttribute('aria-expanded') === 'false') await doc.click();
    await page.getByTestId('visor-pdf').locator('canvas').first().waitFor();
    // Interpretado y marcado solo (sin guardar): Nadau (12 laborables), 17/02 y Setmana Santa (3), todo futuro.
    const interp = page.getByRole('region', { name: 'Calendari interpretat' });
    await interp.getByTestId('interpretacio').filter({ hasText: /^16 de 16 marcats/ }).waitFor();
    await page.getByRole('button', { name: /^Dimars 29 de deseme · non lectiu: Vacances de Nadau · cambi sense sauvar$/ }).waitFor();
    await page.getByText('16 cambi(s) sense sauvar').waitFor();
    await captura('calendari-interpretat');
    // Lo dudoso (ataronjat) solo si se pide.
    await interp.getByRole('button', { name: 'Marcar dubtós 2027-06-09' }).click();
    // Correcciones a mano: un intervalo con su motivo, un día suelto y (escritorio) arrastrar.
    await page.getByRole('button', { name: 'Interval', exact: true }).click();
    await page.getByLabel('Motiu').fill('Vacances (e2e)');
    await page.getByRole('button', { name: /^Deluns 15 de hereuèr/ }).click();
    await page.getByRole('button', { name: /^Diuendres 19 de hereuèr/ }).click();
    await page.getByRole('button', { name: 'Dia', exact: true }).click();
    await page.getByRole('button', { name: 'Dimèrcles 25 de noveme', exact: true }).click();
    if (ancho >= 1024) {
      await page.getByRole('button', { name: 'Deluns 1 de març', exact: true }).scrollIntoViewIfNeeded();
      const a = await page.getByRole('button', { name: 'Deluns 1 de març', exact: true }).boundingBox();
      const b = await page.getByRole('button', { name: 'Dimèrcles 3 de març', exact: true }).boundingBox();
      await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
      await page.mouse.up();
      if (await page.getByRole('button', { name: /^Dimars 2 de març · non lectiu: / }).count() !== 1) throw new Error('arrastrar no marca el intervalo');
    }
    await captura('calendari-cambis');
    await page.getByRole('button', { name: 'Revisar e sauvar' }).click();
    const d = page.getByRole('dialog', { name: 'Sauvar dies non lectius' });
    const previsio = await d.getByTestId('previsio').innerText();
    if (!/\d+ session\(s\) s’anullaràn/.test(previsio)) throw new Error(`previsió: ${previsio}`);
    await captura('calendari-previsio');
    await d.getByRole('button', { name: 'Confirmar' }).click();
    await aviso(page, /apondut|anullada|non lectiu/);
    await page.getByRole('button', { name: /^Deluns 15 de hereuèr · non lectiu: Vacances \(e2e\)$/ }).waitFor();
    await page.getByRole('button', { name: /^Dimars 29 de deseme · non lectiu: Vacances de Nadau$/ }).waitFor();
    if (await page.getByText(/cambi\(s\) sense sauvar/).count()) throw new Error('encara i a cambis');
    console.log(`    (${previsio.trim()})`);
    // Quitar un día desde la lista, con «Desfèr».
    await page.getByRole('button', { name: 'Tirar Dimèrcles 25 de noveme' }).click();
    await aviso(page, /tirat/);
    await page.getByRole('button', { name: 'Dimèrcles 25 de noveme', exact: true }).waitFor();
    // Fechas de la AEE de la nota al pie → inicio y fin de la temporada.
    await interp.getByRole('button', { name: 'Utilizar-les coma inici e fin dera temporada' }).click();
    await aviso(page, /Dates dera temporada/);
    await page.getByText(/7 oct\. 2026 – 6 jun\. 2027/).first().waitFor();
    // El fichero solo lo sirve la API a la administración (con sesión).
    const fichero = await page.evaluate(async () => {
      const r = await fetch('/api/admin/calendari');
      const j = await r.json();
      const f = await fetch(`/api/admin/documents/${j.documento.id}`);
      return { tipo: f.headers.get('Content-Type'), inicio: new TextDecoder().decode((await f.arrayBuffer()).slice(0, 5)) };
    });
    if (fichero.tipo !== 'application/pdf' || fichero.inicio !== '%PDF-') throw new Error(`document: ${JSON.stringify(fichero)}`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await captura('calendari');
  });
  await paso(`${ancho} admin · salir`, async () => salir(page));
  await paso(`${ancho} admin · sin errores ni desbordamiento`, async () => comprobarErrores(w, 'admin'));
  await w.ctx.close();
}

/**
 * Administración que también da clases (ADR 0020): un interruptor «Monitor | Consòla» en la barra superior cambia
 * la app entera de cara. Cara de monitor: «Inici» de monitor y los menús de monitor, nada de la administración.
 * Cara de la Consòla: la Consòla (carpeta y cifras) y los menús de la administración, sin «Passar lista».
 * La cara se recuerda en el aparato.
 */
async function adminMonitor(browser, ancho) {
  const w = await abrir(browser, ancho, 'admin-monitor');
  const { page, captura } = w;
  const interruptor = () => page.getByTestId('interruptor-cara');
  const pulsado = async t => (await interruptor().getByRole('button', { name: t, exact: true }).getAttribute('aria-pressed')) === 'true';
  await paso(`${ancho} admin + monitor · cara de monitor: «Inici» de monitor, sense arren dera administracion`, async () => {
    await entrar(page, 'pau.arjo', PIN);
    await page.getByRole('heading', { name: /Bon dia, Pau/ }).waitFor();
    if (!await pulsado('Monitor') || await pulsado('Consòla')) throw new Error('no empieza en la cara de monitor');
    const main = page.getByRole('main');
    await main.getByTestId('per-her-monitor').waitFor();
    if (!await main.locator('[aria-label="Classa d’ara"], [data-testid="proxima-classa"]').count()) throw new Error('ni clase de hoy ni próxima clase');
    for (const id of ['pendents-consola', 'cifres', 'per-her']) if (await main.getByTestId(id).count()) throw new Error(`«${id}» en «Inici»`);
    if (await main.getByText(/^Crubar \d+ famil/).count()) throw new Error('cobros en «Inici»');
    await captura('inici');
    // Acción del día más un acceso contextual en la tarjeta de la clase ya empezada.
    const central = page.getByRole('button', { name: 'Passar lista', exact: true }).filter({ visible: true });
    if (await central.count() !== 1) throw new Error(`«Passar lista» central: ${await central.count()}`);
    const tarjeta = main.getByRole('region', { name: 'Classa d’ara' });
    if (await tarjeta.count()) {
      const habilitada = !(await tarjeta.getByText(/Era lista se dubrís/).count());
      const acceso = tarjeta.getByRole('button', { name: /^(Passar lista|Contunhar|Revisar) · / });
      if (await acceso.count() !== Number(habilitada)) throw new Error('Acceso a la lista en la tarjeta de clase');
    }
    await soloUnNaranja(page);
    await comprobarMenu(page, ancho, { admin: false, imparte: true });
  });
  await paso(`${ancho} admin + monitor · interruptor: cara dera Consòla (menús dera administracion) e se brembe`, async () => {
    await interruptor().getByRole('button', { name: 'Consòla', exact: true }).click();
    await page.getByRole('heading', { level: 1, name: 'Consòla' }).waitFor();
    if (!await pulsado('Consòla')) throw new Error('interruptor sin marcar');
    await page.getByTestId('pendents-consola').waitFor();
    await page.getByTestId('cifres').waitFor();
    if (await page.getByRole('button', { name: 'Passar lista', exact: true }).filter({ visible: true }).count()) throw new Error('«Passar lista» en la cara de la Consòla');
    if (await page.getByTestId('per-her-monitor').count()) throw new Error('lo de monitor en la cara de la Consòla');
    await soloUnNaranja(page);
    await captura('consola');
    await comprobarMenu(page, ancho, { admin: true, imparte: false });
    await page.reload();
    await page.getByRole('heading', { level: 1, name: 'Consòla' }).waitFor();
    if (!await pulsado('Consòla')) throw new Error('la cara no se recuerda');
    await interruptor().getByRole('button', { name: 'Monitor', exact: true }).click();
    await page.getByRole('heading', { name: /Bon dia, Pau/ }).waitFor();
    if (await page.getByRole('navigation', { name: 'Seccions' }).getByRole('button', { name: 'Consòla', exact: true }).count()) throw new Error('la Consòla en el menú de la cara de monitor');
  });
  await paso(`${ancho} admin + monitor · sin errores ni desbordamiento`, async () => comprobarErrores(w, 'admin+monitor'));
  await w.ctx.close();
}

/*
 * Actualización obligatoria (ADR 0011). Simula un despliegue nuevo sin reconstruir: la «app vieja» es la
 * misma app con su cabecera X-Version cambiada (page.route) y el «despliegue nuevo» es un version.json
 * distinto servido por page.route. Nada se guarda con la versión vieja.
 */
async function actualizacion(browser, ancho) {
  const w = await abrir(browser, ancho, 'actualizacion', { permitidos: [/status of 409/], escala: ancho < 600 ? 2 : 1 });
  const { page, captura } = w;
  const VELLA = '2000.01.01-000000';
  const pantalla = () => page.getByTestId('actualizacion');
  /** Espera (a través de recargas) a que la app esté al día: sin pantalla y sin actualización a medias. */
  const alDia = async () => {
    for (let i = 0; i < 80; i++) {
      try {
        const ok = await page.evaluate(() => sessionStorage.getItem('aee-actualizacion') === null && !document.querySelector('[data-testid=actualizacion]') && !!document.querySelector('main h1, main h2'));
        if (ok) { await page.waitForTimeout(600); if (!await pantalla().count()) return; }
      } catch { /* recargando */ }
      await page.waitForTimeout(250);
    }
    throw new Error('la app no llega a la versión desplegada');
  };
  let actual = '';
  await paso(`${ancho} actualizacion · version.json sense caché e 409 VERSION entà ua app vielha (tanben en entrar)`, async () => {
    const v = await fetch(`${BASE}/version.json`);
    if (!/no-cache/.test(v.headers.get('cache-control') || '')) throw new Error(`version.json: Cache-Control ${v.headers.get('cache-control')}`);
    actual = (await v.json()).versio;
    if (!/^\d{4}\.\d{2}\.\d{2}-\d{6}/.test(actual)) throw new Error(`versio: ${actual}`);
    const r = await fetch(`${BASE}/api/acceso/entrar`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-AEE': '1', Origin: BASE, 'X-Version': VELLA },
      body: JSON.stringify({ usuari: 'aina.portet', pin: PIN }),
    });
    const d = await r.json();
    if (r.status !== 409 || d.error !== 'VERSION' || d.versio !== actual || r.headers.get('set-cookie')) throw new Error(`entrar damb version vielha: ${r.status} ${JSON.stringify(d)}`);
    const ok = await fetch(`${BASE}/api/acceso/sessio`, { headers: { 'X-Version': actual } });
    if (ok.status !== 200) throw new Error(`version actuau: ${ok.status}`);
  });
  await paso(`${ancho} actualizacion · app vielha: en sauvar ua lista, 409 VERSION e pantalla «Ia ua version naua» (non s’apunte arren)`, async () => {
    const primera = page.waitForRequest(r => r.url().includes('/api/'));
    await entrar(page, 'aina.portet', PIN);
    const cab = (await primera).headers()['x-version'];
    if (cab !== actual) throw new Error(`X-Version dera app: ${cab} (desplegada ${actual})`);
    await page.getByRole('heading', { name: /Bon dia, Aina/ }).waitFor();
    await page.getByRole('main').getByRole('button', { name: /Passar/ }).first().click();
    await page.getByTestId('lista').waitFor();
    await marcarPrimero(page, 'ABSENT');
    // Desde aquí la app es «vieja»: su X-Version ya no es la desplegada.
    await page.route('**/api/**', r => r.continue({ headers: { ...r.request().headers(), 'x-version': VELLA } }));
    const resp = page.waitForResponse(r => /\/api\/lista\//.test(r.url()) && r.request().method() === 'POST');
    await page.getByRole('button', { name: /^Sauvar lista \(\d+\)$/ }).click();
    const r = await resp;
    const d = await r.json();
    if (r.status() !== 409 || d.error !== 'VERSION') throw new Error(`sauvar damb version vielha: ${r.status()} ${JSON.stringify(d)}`);
    await page.getByRole('alertdialog', { name: 'Ia ua version naua' }).waitFor();
    await pantalla().getByTestId('actualizacion-sin-sauvar').waitFor();
    // Ni el aviso genérico de conflicto ni otro error: solo la pantalla.
    if (await page.locator('[role=status]').filter({ hasText: /cambiat|Error/ }).count()) throw new Error('avís d’error damb era pantalla');
    await captura('app-vielha', { soloPantalla: true });
  });
  await paso(`${ancho} actualizacion · «Actualizar ara» recarga ena version desplegada`, async () => {
    await page.unroute('**/api/**');
    await pantalla().getByRole('button', { name: 'Actualizar ara' }).click();
    await alDia();
    await page.getByRole('heading', { name: /Bon dia, Aina/ }).waitFor();
    // La lista no se guardó con la versión vieja: sigue pendiente.
    await page.getByRole('main').getByRole('button', { name: /Passar/ }).first().waitFor();
  });
  await paso(`${ancho} actualizacion · desplegament nau: pantalla en tornar ara app; «Actualizant…» mentre non arribe; après, era naua`, async () => {
    await page.route('**/version.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ versio: '2099.01.01-000000' }) }));
    // Al volver a la app (focus / visibilitychange) se mira version.json (como mucho una vez cada 5 s).
    await page.waitForTimeout(5200);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.getByRole('alertdialog', { name: 'Ia ua version naua' }).waitFor();
    await pantalla().getByText('Es cambis son sauvadi.').waitFor();
    await captura('version-naua', { soloPantalla: true });
    await pantalla().getByRole('button', { name: 'Actualizar ara' }).click();
    // Tras recargar sigue llegando la «vieja» (propagación): «Actualizant…» y reintento solo, sin bucle.
    await page.getByRole('alertdialog', { name: 'Actualizant…' }).waitFor({ timeout: 15000 });
    await pantalla().getByText(/encara s’està publicant/).waitFor();
    await captura('actualizant', { soloPantalla: true });
    await page.unroute('**/version.json*');
    await alDia();
  });
  await paso(`${ancho} actualizacion · sin errores ni desbordamiento`, async () => comprobarErrores(w, 'actualizacion'));
  await w.ctx.close();
}

async function conflicto(browser, ancho) {
  const permitidos = [/status of 409/];
  const a = await abrir(browser, ancho, 'conflicte-a', { permitidos });
  const b = await abrir(browser, ancho, 'conflicte-b', { permitidos });
  await paso(`${ancho} conflicto · dos navegadores con la misma lista`, async () => {
    let rutaLista = '';
    for (const w of [a, b]) {
      await entrar(w.page, 'marta.sola', PIN);
      await w.page.getByRole('heading', { name: /Bon dia, Marta/ }).waitFor();
      const resp = w.page.waitForResponse(r => /\/api\/lista\/[^/]+$/.test(new URL(r.url()).pathname) && r.request().method() === 'GET');
      await w.page.getByRole('main').getByRole('button', { name: /Passar/ }).first().click();
      rutaLista = (await resp).url();
      await w.page.getByTestId('lista').waitFor();
    }
    const titulo = async w => w.page.locator('header h1').first().innerText();
    if (await titulo(a) !== await titulo(b)) throw new Error('listas distintas');
    await marcarPrimero(a.page, 'ABSENT');
    await a.page.getByRole('button', { name: /^Sauvar lista/ }).click();
    await aviso(a.page, /Lista sauvada/);
    await marcarPrimero(b.page, 'PRESENT');
    await b.page.getByRole('button', { name: /^Sauvar lista/ }).click();
    await aviso(b.page, /Era lista a cambiat/);
    await b.captura('conflicte');
    // Lo de A no se ha pisado: en la base el primer alumno sigue ABSENT.
    const actual = await (await b.page.request.get(rutaLista)).json();
    if (actual.alumnes[0].estado !== 'ABSENT') throw new Error(`pisado: ${actual.alumnes[0].estado}`);
    // B ya ve lo guardado por A (su borrador se descarta: tiene que volver a marcar a sabiendas).
    await b.page.waitForFunction(() => document.querySelector('[data-testid=lista] li[data-estado]')?.getAttribute('data-estado') === 'ABSENT');
  });
  await paso(`${ancho} conflicto · sin errores inesperados`, async () => { comprobarErrores(a, 'A'); comprobarErrores(b, 'B'); });
  await a.ctx.close();
  await b.ctx.close();
}

/**
 * Lo que faltaba respecto a Zite (2026-11-30): resúmenes anuales (página y PDF), «Deishar saldat» (y
 * reabrir), «Revisat» en pruebas, tarifas y pack con un solo «Sauvar», eliminar un monitor sin historia
 * (y la explicación cuando la tiene), descripción y «Duplicar» actividad, descartar la temporada
 * preparada, identidad de la AEE en los documentos, avisos dentro de las hojas, «Calendari escolar» en
 * dos columnas desde 1280 px y la PWA (manifiesto, iconos y el aviso de instalación del perfil).
 * Va antes de «funcions» (que activa una temporada nueva).
 */
async function finals(browser, ancho) {
  const w = await abrir(browser, ancho, 'finals');
  const { page, captura } = w;
  const main = () => page.getByRole('main');
  const mas = async re => { await irA(page, ancho, 'Consòla'); await page.getByTestId('seccions-consola').getByRole('button', { name: re }).first().click(); };
  await paso(`${ancho} finals · PWA: manifiesto e iconos`, async () => {
    const m = await (await fetch(`${BASE}/manifest.webmanifest`)).json();
    if (m.short_name !== 'AEE' || m.name !== 'AEE Escòla Garona' || m.display !== 'standalone' || m.start_url !== '/' || m.theme_color !== '#18654c') throw new Error(`manifest: ${JSON.stringify(m)}`);
    for (const i of [...m.icons.map(x => x.src), '/icons/apple-touch-icon.png', '/sw.js']) {
      const r = await fetch(BASE + i);
      if (!r.ok) throw new Error(`${i}: ${r.status}`);
    }
    if (!m.icons.some(x => x.purpose === 'maskable' && x.sizes === '512x512')) throw new Error('sense icona maskable');
  });
  await paso(`${ancho} finals · «Revisat» en un alumne a pròva`, async () => {
    await entrar(page, 'admin.demo', PIN);
    await page.getByRole('heading', { level: 1, name: 'Consòla' }).waitFor();
    const sec = await tarea(page, /a pròva/, 'Alumnes a pròva');
    await sec.getByRole('button', { name: /^Marcar revisada/ }).first().click();
    await aviso(page, /Pròva revisada/);
    await sec.getByText('Revisada', { exact: true }).first().waitFor();
    await page.getByTestId('per-her').getByRole('button', { name: /pròva revisada en espèra/ }).waitFor();
    await soloUnNaranja(page);
    await captura('inici-prova-revisada');
  });
  await paso(`${ancho} finals · «Deishar saldat» e tornar a dubrir (avís dins dera fuelha)`, async () => {
    await irA(page, ancho, 'Familhes');
    await main().getByRole('button', { name: /^Damb deute/ }).click();
    // La lista filtrada llega del servidor (mientras, se ve la anterior atenuada).
    await page.locator('main [aria-busy="true"]').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    await page.getByTestId('lista-familhes').locator('li > div > button').first().click();
    await main().getByRole('button', { name: /^Daurir ficha/ }).click();
    await main().getByRole('heading', { name: 'Crubaments' }).waitFor();
    const fila = main().getByRole('button', { name: /Pendent|Pagament parciau/ }).first();
    try {
      await fila.click();
      await main().getByRole('button', { name: 'Deishar saldat' }).click({ timeout: 8000 });
    } catch (e) { await captura('error-saldar'); throw e; }
    const d = page.getByRole('dialog', { name: 'Deishar saldat' });
    await d.getByTestId('previsio-saldar').waitFor();
    // Sin motivo: el aviso sale DENTRO de la hoja (encima de su barra), no encima del título ni de los botones.
    await d.getByRole('button', { name: 'Confirmar' }).click();
    await d.locator('[role=status]').filter({ hasText: /motiu/ }).waitFor();
    const [cab, av, pie] = await Promise.all([d.locator('h2').boundingBox(), d.locator('[role=status]').first().boundingBox(), d.getByRole('button', { name: 'Confirmar' }).boundingBox()]);
    if (!(av.y > cab.y + cab.height && av.y + av.height <= pie.y)) throw new Error(`avís mau plaçat: ${JSON.stringify({ cab, av, pie })}`);
    await captura('saldar-avis-dins-fuelha');
    await d.getByLabel(/^Motiu/).fill('Acòrd damb era familha (e2e, ficticiu)');
    await captura('saldar');
    await d.getByRole('button', { name: 'Confirmar' }).click();
    await aviso(page, /Saldat: se dèishen de crubar/);
    await main().getByText('Saldat', { exact: true }).first().waitFor();
    await captura('fiche-saldat');
    // La fila sigue desplegada: al refrescarse los datos sale «Tornar a dubrir» (si no, se despliega).
    await main().getByRole('button', { name: 'Tornar a dubrir' }).waitFor({ timeout: 6000 }).catch(() => main().getByRole('button', { name: /Saldat/ }).first().click());
    await main().getByRole('button', { name: 'Tornar a dubrir' }).click();
    const r = page.getByRole('dialog', { name: /^Tornar a dubrir/ });
    await r.getByLabel(/^Motiu/).fill('Era familha pagarà (e2e, ficticiu)');
    await r.getByRole('button', { name: 'Confirmar' }).click();
    await aviso(page, /tornat a dubrir/);
  });
  await paso(`${ancho} finals · tarifes e pack damb un solet «Sauvar»`, async () => {
    await mas(/Tarifes dera temporada/);
    const d = page.getByRole('dialog', { name: /^Tarifes/ });
    // Las actividades del pack, plegadas: un toque las despliega.
    if (await d.getByTestId('pack-activitats').getByRole('checkbox').count()) throw new Error('activitats deth pack non plegades');
    await d.getByTestId('pack-activitats').getByRole('button', { name: /^Activitats incluses \(\d+\)/ }).click();
    await d.getByTestId('pack-activitats').getByRole('checkbox').first().waitFor();
    if (await d.getByRole('button', { name: /Sauvar|Sense cambis/ }).count() !== 1) throw new Error('mès d’un botón «Sauvar»');
    await d.getByLabel('Prètz (€)').fill('185,00');
    await d.getByRole('button', { name: /^Sauvar \(1 cambi\)$/ }).waitFor();
    await captura('tarifes');
    await d.getByRole('button', { name: /^Sauvar/ }).click();
    await aviso(page, /Tarifes sauvades/);
    // Prètz cambiat: se ofrece llevarlo a las inscripciones existentes, con previsión; aplicar = un lote.
    const a = page.getByRole('dialog', { name: 'Aplicar eth prètz nau as inscripcions existentes' });
    await a.getByTestId('previsio-pretz').waitFor();
    await captura('pretz-nau-previsio');
    const aplicar = a.getByRole('button', { name: /^Aplicar \(/ });
    if (await aplicar.count()) {
      await aplicar.click();
      await aviso(page, /Prètz nau aplicat/);
    } else await a.getByRole('button', { name: 'Ara non' }).click();
    await a.waitFor({ state: 'detached' });
  });
  await paso(`${ancho} finals · eliminar un monitor sense istoria; damb istoria, sonque desactivar`, async () => {
    await mas(/^Monitors/);
    await page.getByRole('heading', { level: 1, name: 'Monitors' }).waitFor();
    const altas = await page.getByTestId('lista-monitors').locator('li > button').evaluateAll(xs => xs.filter(x => x.getBoundingClientRect().height > 60).map(x => x.textContent));
    if (altas.length) throw new Error(`files de mès d’ua linha: ${altas.join(' | ')}`);
    await captura('monitors');
    await main().getByRole('button', { name: /Aina Portet/ }).click();
    await main().getByRole('button', { name: 'Veir ficha' }).click();
    await page.getByTestId('eliminar-monitor').getByText(/Non se pòt eliminar: a istoriau/).waitFor();
    await captura('monitor-damb-istoria');
    await page.getByRole('button', { name: 'Barrar', exact: true }).click();
    await main().getByRole('button', { name: /Monitor$/ }).first().click();
    const n = page.getByRole('dialog', { name: 'Monitor nau' });
    await n.getByLabel('Nòm').fill('Monitor Provisional E2e');
    await n.getByLabel('Usuari').fill('provisional.e2e');
    await n.getByRole('button', { name: 'Sauvar' }).click();
    await aviso(page, /Monitor sauvat/);
    await main().getByRole('button', { name: /Monitor Provisional E2e/ }).click();
    await main().getByRole('button', { name: 'Veir ficha' }).click();
    await page.getByRole('button', { name: /^Eliminar monitor/ }).click();
    const c = page.getByRole('dialog', { name: /^Eliminar Monitor Provisional E2e/ });
    await captura('monitor-eliminar');
    await c.getByRole('button', { name: 'Eliminar', exact: true }).click();
    await aviso(page, /eliminat/);
    await main().getByRole('button', { name: /Monitor Provisional E2e/ }).waitFor({ state: 'detached', timeout: 10000 });
  });
  await paso(`${ancho} finals · activitats deth pack plegades (Activitats e Inscripcions)`, async () => {
    await mas(/^Activitats/);
    const pack = page.getByTestId('pack-activitats-lista');
    const fila = pack.locator('> button');
    if (await fila.getAttribute('aria-expanded') !== 'false') throw new Error('eth pack non ei plegat');
    if (!/Pack · 2 activitats/.test(await fila.innerText())) throw new Error(`fila deth pack: ${await fila.innerText()}`);
    if (await main().getByRole('button', { name: /^Psicomotricitat · deluns/ }).count()) throw new Error('activitat deth pack visible ath plegar');
    await fila.click();
    await main().getByRole('button', { name: /^Psicomotricitat · deluns/ }).waitFor();
    await main().getByRole('button', { name: /^Psicomotricitat · dijaus/ }).waitFor();
    await captura('activitats-pack-dubèrt');
    await fila.click();
    await main().getByRole('button', { name: /^Psicomotricitat · deluns/ }).waitFor({ state: 'detached' });
    await irA(page, ancho, 'Familhes');
    await main().getByRole('button', { name: 'Inscripcions' }).click();
    const ins = page.getByTestId('inscripcions-pack');
    await ins.getByRole('button', { expanded: false }).click();
    await ins.getByRole('button', { expanded: true }).waitFor();
    await main().getByRole('button', { name: 'Alumnes', exact: true }).click();
  });
  await paso(`${ancho} finals · activitat: descripcion e «Duplicar»`, async () => {
    await mas(/^Activitats/);
    await main().getByRole('button', { name: /^Escacs/ }).first().click();
    await main().getByRole('button', { name: 'Editar', exact: true }).click();
    const e = page.getByRole('dialog', { name: /^Editar · Escacs/ });
    await e.getByLabel(/^Descripcion/).fill('Iniciacion as escacs (e2e, ficticia).');
    await e.getByRole('button', { name: 'Sauvar' }).click();
    await aviso(page, /Activitat sauvada/);
    await main().getByText('Iniciacion as escacs (e2e, ficticia).').waitFor();
    // Refrescar tras escribir no vuelve a montar la lista: la fila de «Escacs» sigue abierta.
    await page.waitForTimeout(500);
    if (!await main().getByRole('region', { name: 'Escacs', exact: true }).isVisible()) throw new Error('era fila de «Escacs» s’a barrat en refrescar');
    await main().getByRole('button', { name: /Duplicar/ }).click();
    const d = page.getByRole('dialog', { name: /^Duplicar · Escacs/ });
    await captura('activitat-duplicar');
    await d.getByRole('button', { name: 'Duplicar', exact: true }).click();
    await aviso(page, /Activitat duplicada/);
    await main().getByRole('button', { name: /^Escacs \(còpia\)/ }).waitFor();
    await captura('activitat-duplicada');
  });
  await paso(`${ancho} finals · identitat dera AEE ena capçalera des documents`, async () => {
    await mas(/Identitat dera AEE/);
    const d = page.getByRole('dialog', { name: 'Identitat dera AEE' });
    await d.getByLabel(/^NIF/).fill('G12345675');
    await d.getByRole('alert').filter({ hasText: /NIF non valid/ }).waitFor();
    await d.getByLabel(/^NIF/).fill('G12345674');
    await d.getByLabel(/^Adreça/).fill('Carrèr Inventat, 1 · 25530 Vielha (ficticia)');
    await captura('identitat');
    await d.getByRole('button', { name: 'Sauvar' }).click();
    await aviso(page, /Identitat sauvada/);
  });
  await paso(`${ancho} finals · resum anuau (generau e d’un monitor) e PDF`, async () => {
    await mas(/^Pagaments/);
    await page.getByRole('region', { name: 'Resum deth mes' }).waitFor();
    await main().getByRole('button', { name: 'Mès accions' }).click();
    await page.getByRole('menuitem', { name: /Resum anuau/ }).click();
    const doc = page.getByTestId('document-pagament');
    await doc.getByText('Toti es monitors').waitFor();
    await doc.getByText('NIF G12345674').waitFor();
    await doc.getByText('Carrèr Inventat, 1 · 25530 Vielha (ficticia)').waitFor();
    await doc.getByText('Per mes').waitFor();
    await captura('resum-anuau');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF', exact: true }).click()]);
    const f = path.join(CAPTURAS, `${ancho}-resum-anuau.pdf`);
    await dl.saveAs(f);
    const pdf = fs.readFileSync(f);
    if (pdf.subarray(0, 5).toString() !== '%PDF-' || pdf.length < 3000) throw new Error('PDF anuau');
    await page.getByRole('button', { name: 'Tornar' }).click();
    await page.getByRole('button', { name: 'Mes anterior' }).click();
    await main().getByRole('button', { name: /^Aina Portet/ }).click();
    await main().getByRole('button', { name: 'Mès accions', exact: true }).last().click();
    await main().getByRole('button', { name: 'Resum anuau' }).click();
    await doc.getByText('Aina Portet').first().waitFor();
    await doc.getByText('Totau dera temporada').waitFor();
    await captura('resum-anuau-monitor');
    await page.getByRole('button', { name: 'Tornar' }).click();
  });
  await paso(`${ancho} finals · «Nau cors»: preparar e descartar`, async () => {
    await mas(/^Nau cors/);
    await page.getByRole('button', { name: /^Preparar Cors/ }).click();
    await aviso(page, /preparada/);
    await main().getByRole('button', { name: 'Mès accions' }).click();
    await page.getByRole('menuitem', { name: /^Descartar/ }).click();
    const d = page.getByRole('dialog', { name: /^Descartar Cors/ });
    await d.getByTestId('resum-descartar').waitFor();
    await captura('nau-cors-descartar');
    await d.getByRole('button', { name: 'Descartar', exact: true }).click();
    await aviso(page, /descartada/);
    await page.getByRole('button', { name: /^Preparar Cors/ }).waitFor();
  });
  await paso(`${ancho} finals · calendari escolar${ancho >= 1280 ? ' en dues colomnes' : ''}`, async () => {
    await mas(/Calendari escolar/);
    await page.getByRole('heading', { name: 'Calendari escolar' }).waitFor();
    const m = await page.getByTestId('meses-calendari').evaluate(g => {
      const hijos = [...g.children].slice(0, 2).map(x => x.getBoundingClientRect());
      const celda = g.querySelector('button[data-fecha]').getBoundingClientRect();
      return { tops: hijos.map(r => Math.round(r.top)), ancho: celda.width, alto: celda.height };
    });
    if (m.alto < 44 || (ancho >= 1280 && m.ancho < 44)) throw new Error(`celdas de ${m.ancho}×${m.alto}`);
    if (ancho >= 1280 && m.tops[0] !== m.tops[1]) throw new Error(`una sola colomna: ${m.tops}`);
    await captura('calendari');
  });
  await paso(`${ancho} finals · perfil: «Installar ena pantalha d’inici»`, async () => {
    await page.getByRole('button', { name: /^Eth mèn perfil · / }).filter({ visible: true }).first().click();
    const d = page.getByRole('dialog', { name: 'Eth mèn perfil' });
    await d.getByRole('button', { name: /Installar ena pantalha/ }).click();
    await d.getByTestId('instalar-pasos-ios').getByText(/Ahíger ara pantalha d’inici/).first().waitFor();
    await d.getByTestId('instalar-pasos-android').getByText(/Instalar aplicación/).first().waitFor();
    await captura('perfil-installar');
    await page.getByRole('button', { name: 'Barrar', exact: true }).click();
  });
  await paso(`${ancho} finals · sin errores ni desbordamiento`, async () => comprobarErrores(w, 'finals'));
  await w.ctx.close();
}

/**
 * Funciones nuevas (administración): editar la ficha y una inscripción (con previsión), historial de la
 * ficha, documentos de pago (resumen, con IBAN, hoja de un monitor; imprimir y PDF), «Copiar IBAN»,
 * importar alumnado desde un .xlsx FICTICIO generado aquí, CSV de asistencia y «Nau cors» hasta activar.
 * Va al final: activar la temporada nueva cambia la temporada activa de la base local.
 */
async function funcions(browser, ancho) {
  const w = await abrir(browser, ancho, 'funcions');
  const { page, captura } = w;
  await w.ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const descarga = async (accion, nombre) => {
    const [d] = await Promise.all([page.waitForEvent('download'), accion()]);
    const f = path.join(CAPTURAS, `${ancho}-${nombre}`);
    await d.saveAs(f);
    return fs.readFileSync(f);
  };
  await paso(`${ancho} funcions · editar la ficha e veir era istòria`, async () => {
    await entrar(page, 'admin.demo', PIN);
    await page.getByRole('heading', { level: 1, name: 'Consòla' }).waitFor();
    await irA(page, ancho, 'Familhes');
    await page.getByRole('main').getByPlaceholder(/Cercar per nòm/).fill('Lluc');
    await page.getByRole('main').getByRole('button', { name: /Lluc Provatèra/ }).first().click();
    await page.getByRole('main').getByRole('button', { name: /^Daurir ficha/ }).click();
    await page.getByRole('heading', { name: 'Lluc Provatèra' }).waitFor();
    await page.getByRole('heading', { name: 'Assisténcia e pròves' }).waitFor();
    await soloUnNaranja(page);
    await captura('fiche');
    await page.getByRole('main').getByRole('button', { name: 'Editar', exact: true }).click();
    const d = page.getByRole('dialog', { name: 'Editar ficha' });
    await d.getByLabel('Grop').fill('I3 B');
    await captura('fiche-editar');
    await d.getByRole('button', { name: 'Sauvar' }).click();
    await aviso(page, /Ficha sauvada/);
    await page.getByRole('main').getByText(/^I3 B/).first().waitFor();
  });
  await paso(`${ancho} funcions · modificar ua inscripcion damb previsión`, async () => {
    await page.getByRole('main').getByRole('button', { name: /^Psicomotricitat · deluns Actiu/ }).click();
    await page.getByRole('main').getByRole('button', { name: 'Modificar' }).click();
    const d = page.getByRole('dialog', { name: /^Modificar/ });
    await d.getByLabel(/^Tarifa/).fill('11,00');
    await d.getByLabel(/^Motiu/).fill('Tarifa adaptada (e2e, ficticia)');
    await d.getByTestId('previsio-inscripcio').getByText(/actualizat/).first().waitFor();
    await captura('inscripcio-previsio');
    await d.getByRole('button', { name: 'Sauvar cambis' }).click();
    await aviso(page, /Inscripcion modificada/);
    // La historia de la ficha está en el registro (antes y después).
    await page.getByRole('main').getByRole('button', { name: 'Mès accions' }).click();
    await page.getByRole('menuitem', { name: 'Istoriau de cambis dera ficha' }).click();
    await page.getByTestId('registre').getByText('Ficha d’alumne modificada').first().waitFor();
    await page.getByTestId('registre').getByText('Inscripcion modificada').first().waitFor();
    await captura('fiche-istoria');
  });
  await paso(`${ancho} funcions · Familhes: en tornar dera ficha (après de sauvar), era cerca e era fila dubèrta se mantenen`, async () => {
    await irA(page, ancho, 'Familhes');
    const cerca = page.getByRole('main').getByLabel('Cercar familha');
    await cerca.fill('Lluc');
    const fila = page.getByTestId('lista-familhes').getByRole('button', { name: /^Lluc Provatèra/ });
    await fila.click();
    if (await fila.getAttribute('aria-expanded') !== 'true') throw new Error('fila non dubèrta');
    await page.getByRole('main').getByRole('button', { name: /^Daurir ficha/ }).click();
    await page.getByRole('heading', { name: 'Lluc Provatèra' }).waitFor();
    // Dos escrituras (cada una relee la ficha y la lista de debajo) que dejan la ficha como estaba.
    for (const grop of ['I3 C', 'I3 B']) {
      await page.getByRole('main').getByRole('button', { name: 'Editar', exact: true }).click();
      const d = page.getByRole('dialog', { name: 'Editar ficha' });
      await d.getByLabel('Grop').fill(grop);
      await d.getByRole('button', { name: 'Sauvar' }).click();
      await aviso(page, /Ficha sauvada/);
      await d.waitFor({ state: 'detached' });
    }
    await page.getByRole('main').getByRole('button', { name: 'Familhes', exact: true }).click();
    await fila.waitFor();
    if (await cerca.inputValue() !== 'Lluc') throw new Error(`cerca perduda: «${await cerca.inputValue()}»`);
    if (await fila.getAttribute('aria-expanded') !== 'true') throw new Error('era fila de Lluc s’a barrat');
    await page.getByRole('main').getByRole('button', { name: /^Daurir ficha/ }).waitFor();
    await captura('familhes-en-tornar-dera-ficha');
  });
  await paso(`${ancho} funcions · documents de pagament, IBAN e «Copiar IBAN»`, async () => {
    await irA(page, ancho, 'Consòla');
    await page.getByTestId('seccions-consola').getByRole('button', { name: /^Pagaments/ }).click();
    await page.getByRole('region', { name: 'Resum deth mes' }).waitFor();
    await page.getByRole('button', { name: 'Mes anterior' }).click();
    await page.getByRole('main').getByRole('button', { name: /^Aina Portet/ }).waitFor();
    await soloUnNaranja(page);
    await page.getByRole('main').getByRole('button', { name: 'Resum', exact: true }).click();
    const doc = page.getByTestId('document-pagament');
    await doc.getByText('Resum entàs transferéncies').waitFor();
    if (await doc.getByText(/ES\d{2} \d{4} \d{4}/).count()) throw new Error('IBAN complèt sense demanar-lo');
    await captura('resum');
    const pdf = await descarga(() => page.getByRole('button', { name: 'PDF', exact: true }).click(), 'pagaments.pdf');
    if (pdf.subarray(0, 5).toString() !== '%PDF-' || pdf.length < 3000) throw new Error(`PDF: ${pdf.subarray(0, 8)}`);
    await page.getByRole('button', { name: 'Tornar' }).click();
    await page.getByRole('main').getByRole('button', { name: 'Mès accions' }).click();
    await page.getByRole('menuitem', { name: /Resum damb IBAN/ }).click();
    await doc.getByText('Damb IBAN complèt · document confidenciau').waitFor();
    await doc.getByText(/^ES\d{2} \d{4} \d{4} \d{4} \d{4} \d{4}$/).first().waitFor();
    await captura('resum-damb-iban');
    await page.getByRole('button', { name: 'Tornar' }).click();
    await page.getByRole('main').getByRole('button', { name: /^Aina Portet/ }).click();
    await page.getByRole('main').getByRole('button', { name: 'Mostrar', exact: true }).click();
    await aviso(page, /IBAN consultat/);
    await page.getByRole('button', { name: 'Copiar er IBAN de Aina Portet' }).click();
    await aviso(page, /IBAN copiat/);
    const copiat = await page.evaluate(() => navigator.clipboard.readText());
    if (!/^ES\d{22}$/.test(copiat)) throw new Error(`porta-papèrs: ${copiat}`);
    await captura('iban-copiat');
    await page.getByRole('main').getByRole('button', { name: 'Fuelha', exact: true }).click();
    await doc.getByText('Aina Portet').first().waitFor();
    await doc.getByText('Detalh des sessions').waitFor();
    await captura('fuelha');
    await page.getByRole('button', { name: 'Tornar' }).click();
    await irA(page, ancho, 'Consòla');
    await page.getByRole('button', { name: /Registre de cambis/ }).click();
    await page.getByPlaceholder(/Filtrar/).fill('IBAN');
    await page.getByTestId('registre').getByText('IBAN copiat').first().waitFor();
    await page.getByTestId('registre').getByText('IBAN consultat (resum de transferéncies)').first().waitFor();
  });
  await paso(`${ancho} funcions · importar alumnes d’un .xlsx (previsualizacion e duplicats)`, async () => {
    await irA(page, ancho, 'Familhes');
    await page.getByRole('main').getByRole('button', { name: 'Mès accions' }).click();
    await page.getByRole('menuitem', { name: /Importar alumnes/ }).click();
    const d = page.getByRole('dialog', { name: 'Importar alumnes' });
    await captura('importar');
    await d.getByTestId('fichèr-importacio').setInputFiles({
      name: 'alumnes-ficticis.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: xlsxFicticiu([
        ['Nom', 'Cognoms', 'Classe', 'Activitat'],
        ['Nina', 'Provatèra', '3au B', 'Escacs'],
        ['Leo', 'Inventat', '4au A', ''],
        ['nina', 'provatera', '3AU B', ''],
        ['Bruna', 'Ficticí', 'I4 A', ''],
        ['Pèp', 'Simulat', '5au A', 'Natacion (ficticia)'],
      ]),
    });
    await d.getByRole('button', { name: /^Previsualizar/ }).waitFor();
    await d.getByText('Inscriuer tanben ena activitat').click();
    await captura('importar-colomnes');
    await d.getByRole('button', { name: /^Previsualizar 5 fila/ }).click();
    const resum = d.getByTestId('resum-importacio');
    await resum.getByText('2 naus').waitFor();
    await resum.getByText('1 ja existissen').waitFor();
    await resum.getByText('1 repetits').waitFor();
    await resum.getByText('1 damb errors').waitFor();
    await captura('importar-previsualizacion');
    await d.getByRole('button', { name: 'Importar 2' }).click();
    await aviso(page, /Importat: 2 alumne/);
  });
  await paso(`${ancho} funcions · informe d’assisténcia e CSV`, async () => {
    await irA(page, ancho, 'Consòla');
    await page.getByTestId('seccions-consola').getByRole('button', { name: /^Assisténcia/ }).click();
    await page.getByRole('heading', { level: 1, name: 'Assisténcia' }).waitFor();
    await page.getByLabel('Des de').selectOption({ index: 0 });
    await page.getByRole('main').getByText(/Per mes/).first().waitFor();
    await soloUnNaranja(page);
    await captura('assistencia');
    const csv = (await descarga(() => page.getByRole('main').getByRole('button', { name: 'CSV', exact: true }).click(), 'assistencia.csv')).toString('utf8');
    if (!csv.startsWith('﻿Data;Dia;Activitat;') || csv.split('\r\n').length < 5) throw new Error(`CSV: ${csv.slice(0, 60)}`);
  });
  await paso(`${ancho} funcions · «Nau cors»: preparar, prètzi, activitats, calendari e activar`, async () => {
    await irA(page, ancho, 'Consòla');
    await page.getByTestId('seccions-consola').getByRole('button', { name: /^Nau cors/ }).click();
    await page.getByRole('heading', { level: 1, name: 'Nau cors' }).waitFor();
    await soloUnNaranja(page);
    await captura('nau-cors');
    await page.getByRole('button', { name: 'Preparar Cors 2027/28' }).click();
    await aviso(page, /preparada/);
    await page.getByRole('button', { name: 'Revisar prètzi' }).click();
    let d = page.getByRole('dialog', { name: 'Prètzi dera temporada naua' });
    await d.getByLabel('Quòta de sòci (€)').fill('35,00');
    await d.getByRole('button', { name: 'Sauvar prètzi' }).click();
    await aviso(page, /Preparacion sauvada/);
    await page.getByRole('button', { name: 'Triar activitats e monitors' }).click();
    d = page.getByRole('dialog', { name: 'Activitats e monitors' });
    await d.getByRole('checkbox', { name: 'Teatre' }).uncheck();
    await captura('nau-cors-activitats');
    await d.getByRole('button', { name: 'Sauvar' }).click();
    await aviso(page, /Preparacion sauvada/);
    await page.getByRole('button', { name: 'Daurir eth calendari dera temporada' }).click();
    await page.getByRole('heading', { name: 'Calendari escolar' }).waitFor();
    await page.getByText(/^Cors 2027\/28 · /).first().waitFor();
    await page.locator('[data-fecha="2027-10-13"]').click();
    await page.getByRole('button', { name: 'Revisar e sauvar' }).click();
    await page.getByRole('dialog', { name: 'Sauvar dies non lectius' }).getByRole('button', { name: 'Confirmar' }).click();
    await aviso(page, /apondut|non lectiu/);
    await irA(page, ancho, 'Consòla');
    await page.getByTestId('seccions-consola').getByRole('button', { name: /^Nau cors/ }).click();
    await page.getByText(/1 dia\(s\) non lectiu\(s\)/).waitFor();
    await page.getByText(/1 passaràn a inactives/).waitFor();
    await captura('nau-cors-passi');
    await page.getByRole('button', { name: 'Activar…' }).click();
    d = page.getByRole('dialog', { name: 'Activar Cors 2027/28' });
    await d.getByTestId('resum-activar').getByText(/Passaràn a inactives: Teatre/).waitFor();
    await captura('nau-cors-activar');
    await d.getByRole('button', { name: 'Activar Cors 2027/28' }).click();
    await aviso(page, /Cors 2027\/28 ei era temporada activa/);
    await page.getByText(/^Activa: Cors 2027\/28/).waitFor();
    await captura('nau-cors-activada');
  });
  await paso(`${ancho} funcions · «Familhes» dera temporada anteriora (sonque lectura)`, async () => {
    await irA(page, ancho, 'Familhes');
    await page.getByRole('main').getByRole('combobox', { name: 'Temporada' }).selectOption({ label: 'Cors 2026/27 · sonque lectura' });
    await page.getByTestId('sonque-lectura').waitFor();
    if (await page.getByRole('main').getByRole('button', { name: /^Crubar/ }).count()) throw new Error('«Crubar» en ua temporada barrada');
    await captura('familhes-temporada-anteriora');
    await page.getByTestId('grop-familhes').first().locator('> button').click();
    await page.getByTestId('lista-familhes').locator('li > div > button').first().click();
    await page.getByRole('main').getByRole('button', { name: /^Daurir ficha/ }).click();
    await page.getByTestId('sonque-lectura').filter({ visible: true }).waitFor(); // la lista sigue debajo, oculta
    if (await page.getByRole('main').getByRole('button', { name: 'Editar', exact: true }).count()) throw new Error('«Editar» en sonque lectura');
    await captura('fiche-temporada-anteriora');
  });
  await paso(`${ancho} funcions · sin errores ni desbordamiento`, async () => comprobarErrores(w, 'funcions'));
  await w.ctx.close();
}

(async () => {
  const preparar = !process.argv.includes('--sin-preparar');
  if (preparar) {
    console.log('Build de la interfaz…');
    sh('npx vite build');
  }
  const browser = await chromium.launch();
  try {
    for (const ancho of ANCHOS) {
      console.log(`\n== ${ancho} px ==`);
      console.log('Base local: semilla ficticia…');
      sh('npm run db:seed --silent');
      const srv = await arrancarServidor();
      try {
        await paso(`${ancho} cabeceras de seguretat (CSP estricta, sense marcs, nosniff)`, async () => {
          const r = await fetch(BASE);
          const csp = r.headers.get('content-security-policy') || '';
          for (const d of ["default-src 'self'", "script-src 'self'", "frame-ancestors 'none'"]) if (!csp.includes(d)) throw new Error(`CSP sense «${d}»: ${csp}`);
          if (r.headers.get('x-content-type-options') !== 'nosniff' || r.headers.get('referrer-policy') !== 'no-referrer') throw new Error('cabeceras');
        });
        await actualizacion(browser, ancho);
        await monitor(browser, ancho);
        await administracion(browser, ancho);
        await conflicto(browser, ancho);
        await adminMonitor(browser, ancho);
        await finals(browser, ancho);
        await funcions(browser, ancho);
      } finally {
        pararServidor(srv);
        await new Promise(r => setTimeout(r, 1500));
      }
    }
  } finally {
    await browser.close();
  }
  fs.writeFileSync(path.join(CAPTURAS, 'resultats.json'), JSON.stringify(resultados, null, 2));
  console.log(`\n${resultados.length - fallos} de ${resultados.length} pasos correctos · capturas en ${CAPTURAS}`);
  process.exit(fallos ? 1 : 0);
})();
