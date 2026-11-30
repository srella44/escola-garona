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
 *  - dos navegadores con la misma lista: el segundo recibe el aviso de conflicto (409) y nada se pisa;
 *  - funciones nuevas: editar ficha e inscripción (previsión), documentos de pago (resumen, con IBAN,
 *    hoja; PDF), «Copiar IBAN», importar un .xlsx FICTICIO, informe y CSV de asistencia y «Nau cors».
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
  const ctx = await browser.newContext({ viewport: { width: ancho, height: ancho < 600 ? 844 : 900 }, acceptDownloads: true });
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
  const captura = async etiqueta => {
    const f = path.join(CAPTURAS, `${ancho}-${nombre}-${String(++n).padStart(2, '0')}-${etiqueta}.png`);
    await page.waitForTimeout(250);
    await page.screenshot({ path: f, fullPage: true });
    const ancho2 = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    if (ancho2[0] > ancho2[1]) errores.push(`desbordamiento horizontal en «${etiqueta}»: ${ancho2[0]} > ${ancho2[1]}`);
  };
  return { ctx, page, errores, captura };
}

/** Pase de lista: toca el botón de estado (que da la vuelta Pendent → Present → Absent) del primer alumno hasta dejarlo en `estado`. */
async function marcarPrimero(page, estado) {
  const boton = page.getByTestId('lista').locator('button[data-estado]').first();
  for (let i = 0; i < 3 && await boton.getAttribute('data-estado') !== estado; i++) await boton.click();
  if (await boton.getAttribute('data-estado') !== estado) throw new Error(`no se llega a ${estado}`);
  if (!/Tòca entà cambiar$/.test(await boton.getAttribute('aria-label'))) throw new Error('etiqueta accesible del botón de estado');
}
const aviso = (page, re) => page.locator('[role=status]').filter({ hasText: re }).first().waitFor({ timeout: 10000 });

async function entrar(page, usuari, pin) {
  await page.goto(BASE);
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
async function irA(page, ancho, seccion) {
  await page.getByRole('navigation', { name: 'Seccions' }).getByRole('button', { name: seccion, exact: true }).click();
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
/** Abre una fila de «Per hèr» (tras «Veir totes» si no está entre las 4 primeras) y devuelve su lista desplegada. */
async function tarea(page, fila, region) {
  const boton = page.getByTestId('per-her').getByRole('button', { name: fila });
  if (!await boton.count()) await page.getByTestId('per-her').getByRole('button', { name: /^Veir totes \(\d+\)/ }).click();
  await boton.click();
  return page.getByRole('region', { name: region });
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
    await page.getByText('Listes pendentes').waitFor();
    await soloUnNaranja(page);
    // La tarjeta del mes solo informa: «Es mies classes» está una sola vez (en la navegación).
    if (await page.getByRole('main').getByRole('button', { name: /mies classes/ }).count()) throw new Error('«Es mies classes» repetido en el inicio');
    await captura('ara');
  });
  await paso(`${ancho} monitor · pasar lista y sauvar`, async () => {
    await page.getByRole('main').getByRole('button', { name: /Passar/ }).first().click();
    await page.getByTestId('lista').waitFor();
    await captura('lista');
    await marcarPrimero(page, 'ABSENT');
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
  await paso(`${ancho} admin · entrar e «Inici»`, async () => {
    await entrar(page, 'admin.demo', PIN);
    await page.getByRole('heading', { name: /^Bon dia, / }).waitFor();
    // «Per hèr»: las 4 tareas más importantes y «Veir totes (N)» despliega el resto.
    const perHer = page.getByTestId('per-her');
    const tareas = perHer.locator(':scope > li > button:not([aria-expanded]), :scope > li > button[aria-controls]');
    const veirTotes = perHer.getByRole('button', { name: /^Veir totes \((\d+)\)/ });
    // La semilla tiene más de 4 tipos de tarea: «Veir totes» tiene que estar.
    if (!await veirTotes.count()) throw new Error('sin «Veir totes (N)»');
    {
      const n = Number((await veirTotes.innerText()).match(/\((\d+)\)/)[1]);
      if (await tareas.count() !== 4) throw new Error(`antes de «Veir totes»: ${await tareas.count()} filas`);
      await veirTotes.click();
      if (await tareas.count() !== n) throw new Error(`«Veir totes (${n})» muestra ${await tareas.count()}`);
      await perHer.getByRole('button', { name: 'Veir mens' }).waitFor();
    }
    // Una fila por tipo de tarea, cada una una sola vez; segunda línea en UNA línea; las cifras del mes, en una línea.
    const filas = await tareas.allInnerTexts();
    const altas = await perHer.locator(':scope > li > button span.truncate').evaluateAll(xs => xs.filter(x => x.scrollWidth > x.clientWidth + 1).map(x => x.textContent));
    if (altas.length) throw new Error(`segunda línea cortada: ${altas.join(' | ')}`);
    const tipos = filas.map(f => f.split('\n')[0].replace(/\d+([,.]\d+)?/g, '#'));
    if (new Set(tipos).size !== tipos.length) throw new Error(`tareas repetidas: ${tipos.join(' | ')}`);
    if (!filas.some(f => /^Validar \d+ substitucion/.test(f))) throw new Error(`sin «Validar»: ${tipos.join(' | ')}`);
    await page.getByRole('main').getByRole('button', { name: /sessions · .*€.*Informes/ }).waitFor();
    await soloUnNaranja(page);
    await captura('inici');
  });
  await paso(`${ancho} admin · validar sustituciones en bloque`, async () => {
    const sec = await tarea(page, /^Validar \d+ substitucions?/, 'Substitucions per validar');
    const todas = sec.getByRole('button', { name: 'Validar totes' });
    await (await todas.isVisible().catch(() => false) ? todas : sec.getByRole('button', { name: 'Validar' })).click();
    await aviso(page, /validad|Fèt|substituc/i);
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
    // «Pagaments» va dentro de «Mès».
    await irA(page, ancho, 'Mès');
    await page.getByRole('main').getByRole('button', { name: /^Pagaments/ }).click();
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
    await irA(page, ancho, 'Mès');
    await page.getByRole('button', { name: /Monitors/ }).first().click();
    await page.getByRole('button', { name: /Aina Portet/ }).click();
    await page.getByRole('button', { name: 'Mostrar er IBAN' }).click();
    await aviso(page, /IBAN consultat/);
    const iban = await page.getByTestId('iban-m-aina').innerText();
    if (!/^ES\d{2}( \d{4}){5}$/.test(iban.trim())) throw new Error(`IBAN: ${iban}`);
    await captura('iban');
    await page.getByRole('button', { name: 'Barrar', exact: true }).click();
    await irA(page, ancho, 'Mès');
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
    await page.getByRole('main').getByRole('button', { name: /Exemple/ }).first().click();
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
      await irA(page, ancho, 'Mès');
      await page.getByRole('main').getByRole('button', { name: re }).first().click();
      await page.getByRole('heading', { level: 1, name: titulo }).waitFor();
      await sinError(t);
      await soloUnNaranja(page);
    }
    await captura('informes');
    await irA(page, ancho, 'Mès');
    await page.getByRole('button', { name: /Tarifes dera temporada/ }).click();
    await page.getByRole('dialog', { name: /Tarifes/ }).waitFor();
    await page.getByRole('button', { name: 'Barrar', exact: true }).click();
  });
  await paso(`${ancho} admin · calendari escolar: pujar, interpretacion automatica, correccions, previsio e sauvar`, async () => {
    await irA(page, ancho, 'Mès');
    await page.getByRole('main').getByRole('button', { name: /Calendari escolar/ }).click();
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
    await page.getByRole('button', { name: /^Divendres 19 de hereuèr/ }).click();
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

/** Administración que también da clases: «Passar lista» solo en el botón central/lateral; su clase de hoy antes de «Per hèr». */
async function adminMonitor(browser, ancho) {
  const w = await abrir(browser, ancho, 'admin-monitor');
  const { page, captura } = w;
  await paso(`${ancho} admin + monitor · inicio sin duplicados`, async () => {
    await entrar(page, 'pau.arjo', PIN);
    await page.getByRole('heading', { name: /Bon dia, Pau/ }).waitFor();
    await captura('inici');
    const main = page.getByRole('main');
    // «Passar lista» grande: botón central de la barra (móvil) o de la lateral (escritorio), nunca dentro del inicio.
    const central = ancho < 1024
      ? page.getByRole('navigation', { name: 'Seccions' }).getByRole('button', { name: 'Passar lista', exact: true })
      : page.getByRole('button', { name: 'Passar lista', exact: true });
    if (await central.count() !== 1) throw new Error(`«Passar lista» central: ${await central.count()}`);
    if (await main.getByRole('button', { name: 'Passar lista', exact: true }).count()) throw new Error('«Passar lista» duplicado en el inicio');
    if (await main.getByText('Passar lista', { exact: true }).count()) throw new Error('«Passar lista» duplicado en el inicio');
    // Sin el botón grande de «Crubar»: se cobra desde su fila de «Per hèr» (o desde Familhes).
    if (await main.getByRole('button', { name: 'Crubar a ua familha' }).count()) throw new Error('«Crubar a ua familha» sigue');
    // La tarjeta de la clase es solo informativa: no abre la lista (eso es el botón central).
    if (await main.getByRole('button', { name: /^(Passar|Revisar) lista: / }).count()) throw new Error('La tarjeta de la clase duplica «Passar lista»');
    await soloUnNaranja(page);
    // Orden: los días con clase, su clase va antes de «Per hèr»; los otros días, «Per hèr» y luego la próxima clase.
    const orden = await page.evaluate(() => {
      const per = document.getElementById('per-her');
      const clase = document.querySelector('main [aria-label="Classa d’ara"]');
      const prox = document.querySelector('main [data-testid="proxima-classa"]');
      const antes = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      return { clase: clase ? antes(clase, per) : null, prox: prox ? antes(per, prox) : null };
    });
    if (orden.clase === null && orden.prox === null) throw new Error('ni clase de hoy ni próxima clase');
    if (orden.clase === false) throw new Error('la clase de hoy no va antes de «Per hèr»');
    if (orden.prox === false) throw new Error('la próxima clase va antes de «Per hèr»');
    console.log(`    (${orden.clase ? 'día con clase: la clase primero' : 'día sin clase: «Per hèr» y la próxima clase'})`);
    await central.click();
    await page.getByRole('heading', { name: /Bon dia, Pau/ }).or(page.getByTestId('lista')).first().waitFor();
  });
  await paso(`${ancho} admin + monitor · sin errores ni desbordamiento`, async () => comprobarErrores(w, 'admin+monitor'));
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
    await b.page.waitForFunction(() => document.querySelector('[data-testid=lista] button[data-estado]')?.getAttribute('data-estado') === 'ABSENT');
  });
  await paso(`${ancho} conflicto · sin errores inesperados`, async () => { comprobarErrores(a, 'A'); comprobarErrores(b, 'B'); });
  await a.ctx.close();
  await b.ctx.close();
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
  await paso(`${ancho} funcions · editar la fiche e veir era istòria`, async () => {
    await entrar(page, 'admin.demo', PIN);
    await page.getByRole('heading', { name: /^Bon dia, / }).waitFor();
    await irA(page, ancho, 'Familhes');
    await page.getByRole('main').getByPlaceholder(/Cercar per nòm/).fill('Lluc');
    await page.getByRole('main').getByRole('button', { name: /Lluc Provatèra/ }).first().click();
    await page.getByRole('heading', { name: 'Lluc Provatèra' }).waitFor();
    await page.getByRole('heading', { name: 'Assisténcia e pròves' }).waitFor();
    await soloUnNaranja(page);
    await captura('fiche');
    await page.getByRole('main').getByRole('button', { name: 'Editar', exact: true }).click();
    const d = page.getByRole('dialog', { name: 'Editar fiche' });
    await d.getByLabel('Grop').fill('I3 B');
    await captura('fiche-editar');
    await d.getByRole('button', { name: 'Sauvar' }).click();
    await aviso(page, /Fiche sauvada/);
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
    await page.getByRole('menuitem', { name: 'Istoriau de cambis dera fiche' }).click();
    await page.getByTestId('registre').getByText('Fiche d’alumne modificada').first().waitFor();
    await page.getByTestId('registre').getByText('Inscripcion modificada').first().waitFor();
    await captura('fiche-istoria');
  });
  await paso(`${ancho} funcions · documents de pagament, IBAN e «Copiar IBAN»`, async () => {
    await irA(page, ancho, 'Mès');
    await page.getByRole('main').getByRole('button', { name: /^Pagaments/ }).click();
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
    await irA(page, ancho, 'Mès');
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
    await irA(page, ancho, 'Mès');
    await page.getByRole('main').getByRole('button', { name: /^Assisténcia/ }).click();
    await page.getByRole('heading', { level: 1, name: 'Assisténcia' }).waitFor();
    await page.getByLabel('Des de').selectOption({ index: 0 });
    await page.getByRole('main').getByText(/Per mes/).first().waitFor();
    await soloUnNaranja(page);
    await captura('assistencia');
    const csv = (await descarga(() => page.getByRole('main').getByRole('button', { name: 'CSV', exact: true }).click(), 'assistencia.csv')).toString('utf8');
    if (!csv.startsWith('﻿Data;Dia;Activitat;') || csv.split('\r\n').length < 5) throw new Error(`CSV: ${csv.slice(0, 60)}`);
  });
  await paso(`${ancho} funcions · «Nau cors»: preparar, prètzi, activitats, calendari e activar`, async () => {
    await irA(page, ancho, 'Mès');
    await page.getByRole('main').getByRole('button', { name: /^Nau cors/ }).click();
    await page.getByRole('heading', { level: 1, name: 'Nau cors' }).waitFor();
    await soloUnNaranja(page);
    await captura('nau-cors');
    await page.getByRole('button', { name: 'Preparar Curs 2027/28' }).click();
    await aviso(page, /preparada/);
    await page.getByRole('button', { name: 'Revisar prètzi' }).click();
    let d = page.getByRole('dialog', { name: 'Prètzi dera temporada naua' });
    await d.getByLabel('Quòta sòci (€)').fill('35,00');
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
    await page.getByText(/^Curs 2027\/28 · /).first().waitFor();
    await page.locator('[data-fecha="2027-10-13"]').click();
    await page.getByRole('button', { name: 'Revisar e sauvar' }).click();
    await page.getByRole('dialog', { name: 'Sauvar dies non lectius' }).getByRole('button', { name: 'Confirmar' }).click();
    await aviso(page, /apondut|non lectiu/);
    await irA(page, ancho, 'Mès');
    await page.getByRole('main').getByRole('button', { name: /^Nau cors/ }).click();
    await page.getByText(/1 dia\(s\) non lectiu\(s\)/).waitFor();
    await page.getByText(/1 passaràn a inactives/).waitFor();
    await captura('nau-cors-passi');
    await page.getByRole('button', { name: 'Activar…' }).click();
    d = page.getByRole('dialog', { name: 'Activar Curs 2027/28' });
    await d.getByTestId('resum-activar').getByText(/Passaràn a inactives: Teatre/).waitFor();
    await captura('nau-cors-activar');
    await d.getByRole('button', { name: 'Activar Curs 2027/28' }).click();
    await aviso(page, /Curs 2027\/28 ei era temporada activa/);
    await page.getByText(/^Activa: Curs 2027\/28/).waitFor();
    await captura('nau-cors-activada');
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
        await monitor(browser, ancho);
        await administracion(browser, ancho);
        await conflicto(browser, ancho);
        await adminMonitor(browser, ancho);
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
