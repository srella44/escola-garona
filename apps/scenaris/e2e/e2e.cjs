/*
 * Pruebas de extremo a extremo de Scenaris (fase 5): interfaz construida (`vite build`) + API de Pages
 * Functions + D1 LOCAL con la semilla FICTICIA, servidas por `wrangler pages dev`, y un Chromium de
 * Playwright a 390 px (móvil, deviceScaleFactor 2).
 *
 *   cd apps/scenaris && npm run build && npm run e2e
 *
 * Variables: SCENARIS_E2E_CAPTURES (carpeta de capturas; por defecto <tmp>/scenaris-e2e),
 * SCENARIS_E2E_PUERTO (8789). Playwright no es dependencia del repositorio: se usa el de la máquina.
 *
 * Recorre: acceso del profesorado y primer acceso con código; registro de elecciones con cupo, 4.ª del
 * tutor y 5.ª de la dirección con motivo; web del alumnado cerrada → abierta por la dirección → el
 * alumno elige → el tutor lo ve y lo revisa; rúbrica del 1.er trimestre; texto compartido del 2.º con
 * conflicto (409) y cierre del turno; validación del informe; bloqueo por intentos. En cada pantalla:
 * sin errores en la consola ni de la página (salvo los 4xx provocados a propósito) y sin desbordamiento.
 */
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const RAIZ = path.resolve(__dirname, '..');
const PUERTO = Number(process.env.SCENARIS_E2E_PUERTO || 8789);
const BASE = `http://localhost:${PUERTO}`;
const CAPTURAS = process.env.SCENARIS_E2E_CAPTURES || path.join(os.tmpdir(), 'scenaris-e2e');
const PIN = '2580';
const PIN_NOU = '3691';
const WRANGLER = 'wrangler@4.159.0';

fs.mkdirSync(CAPTURAS, { recursive: true });
let fallos = 0;
const resultados = [];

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
const pararServidor = s => { try { process.kill(-s.p.pid, 'SIGTERM'); } catch { /* ya parado */ } };

/** Contexto vigilado: errores de consola/página y desbordamiento horizontal en cada captura. */
async function abrir(browser, nombre, op = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errores = [];
  page.on('console', m => {
    if (m.type() !== 'error') return;
    if (op.permitidos && op.permitidos.some(re => re.test(m.text()))) return;
    errores.push(`consola: ${m.text()}`);
  });
  page.on('pageerror', e => errores.push(`página: ${e.message}`));
  let n = 0;
  const captura = async (etiqueta, completa = false) => {
    const f = path.join(CAPTURAS, `${nombre}-${String(++n).padStart(2, '0')}-${etiqueta}.png`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: f, fullPage: completa });
    const [a, b] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    if (a > b) errores.push(`desbordamiento horizontal en «${etiqueta}»: ${a} > ${b}`);
  };
  return { ctx, page, errores, captura };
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
    console.log(`  ✗ ${nombre}\n    ${String(e && e.stack || e).split('\n').slice(0, 5).join('\n    ')}`);
  }
}
const sinErrores = (w, cual) => { if (w.errores.length) throw new Error(`${cual}: ${w.errores.join(' | ')}`); };
const aviso = (page, re) => page.locator('[role=status]').filter({ hasText: re }).first().waitFor({ timeout: 10000 });

async function entrar(page, usuari, pin = PIN) {
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Continuar' }).waitFor();
  await page.getByLabel(/usatgèr/i).fill(usuari);
  await page.getByRole('button', { name: 'Continuar' }).click();
  for (const d of pin) await page.getByRole('button', { name: d, exact: true }).click();
}
async function salir(page) {
  await page.getByRole('button', { name: /^Eth mèn perfil · / }).click();
  await page.getByRole('dialog', { name: 'Eth mèn perfil' }).getByRole('button', { name: 'Barrar session' }).click();
  await page.getByRole('button', { name: 'Continuar' }).waitFor();
}
/** Estado del docente con sesión (mismas cookies que la página). */
async function estado(page) {
  const r = await page.request.get(`${BASE}/api/estat`);
  if (!r.ok()) throw new Error(`estat ${r.status()}`);
  return (await r.json()).estado;
}
async function post(page, ruta, cuerpo) {
  return page.request.post(`${BASE}${ruta}`, { data: cuerpo, headers: { 'X-Scenaris': '1', Origin: BASE } });
}
/** Alumnos de una clase que aún no han hecho el escenario (este curso ni el anterior). */
function candidatos(s, claseId, escenarioId) {
  const hecho = new Set([...s.elecciones, ...s.historico].filter(e => e.escenarioId === escenarioId).map(e => e.alumnoId));
  return s.alumnos.filter(a => a.claseId === claseId && !hecho.has(a.id));
}
async function menuMes(page, entrada) {
  await page.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Mès' }).click();
  await page.getByRole('navigation', { name: 'Menú principal' }).getByRole('button', { name: entrada, exact: true }).click();
}
/** Pantalla de elecciones en el 3.er trimestre, torn 1. */
async function eleccionesT3(page, clase) {
  await page.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Eleccions' }).click();
  await page.getByRole('heading', { name: 'Eleccions' }).waitFor();
  if (clase) await page.getByRole('main').getByRole('button', { name: clase, exact: true }).click();
  await page.getByRole('group', { name: 'Trimèstre' }).getByRole('button', { name: '3au trim.' }).click();
  await page.getByRole('group', { name: 'Torn' }).getByRole('button', { name: /Torn 1/ }).click();
}
/** Abre la hoja de un alumno (lista del móvil) y toca un escenario. */
async function elegirEn(page, alumno, escenario) {
  const hoja = page.getByRole('dialog', { name: /Torn 1 · 3au trimèstre/ });
  await hoja.waitFor({ state: 'detached' });
  try {
    await page.getByRole('main').locator('li > button', { hasText: alumno }).first().click({ timeout: 8000 });
  } catch (e) {
    throw new Error(`fila de ${alumno}: ${String(e.message).split('\n').filter(l => /intercept|waiting|retrying/.test(l)).slice(0, 4).join(' / ')}`);
  }
  try {
    await hoja.getByText(alumno, { exact: true }).waitFor({ timeout: 8000 });
  } catch {
    throw new Error(`hoja de ${alumno}: ${await hoja.textContent().catch(() => 'sense fuelha')}`);
  }
  await hoja.getByRole('button', { name: new RegExp(escenario) }).click();
  return hoja;
}
/** Espera a que la fila del alumno muestre un texto (el escenario guardado o la marca de excepción). */
const filaCon = (page, alumno, texto) => page.getByRole('main').locator('li > button', { hasText: alumno }).first().getByText(texto, { exact: true }).waitFor();
/** Cierra la hoja abierta y espera a que desaparezca. */
async function cerrarHoja(page) {
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
}

async function main() {
  console.log('Scenaris e2e: sembrando la D1 local (datos ficticios)…');
  execSync('npm run db:seed', { cwd: RAIZ, stdio: ['ignore', 'ignore', 'inherit'] });
  const servidor = await arrancarServidor();
  const browser = await chromium.launch();
  const ctxs = [];
  try {
    // ---------------------------------------------------------------- Profesorado
    const tutor = await abrir(browser, 'tutor', { permitidos: [/status of 4\d\d/] });
    ctxs.push(tutor);
    const t = tutor.page;
    let s0;
    await paso('tutor · entrar con usuario y PIN; «Auei»', async () => {
      await t.goto(BASE);
      await tutor.captura('acces');
      await entrar(t, 'aura.demo');
      await t.getByRole('heading', { name: 'Auei' }).waitFor();
      await t.getByText('Informes entà revisar').waitFor();
      await tutor.captura('auei');
      await tutor.captura('auei-completa', true);
      s0 = await estado(t);
      if (s0.alumnos.some(a => a.usuario)) throw new Error('un tutor ve usuarios escolares');
    });

    const esc = s0.escenarios.find(e => candidatos(s0, 'c-4a', e.id).length >= 5);
    const [a1, a2, a3, a4, a5] = candidatos(s0, 'c-4a', esc.id);
    await paso('elecciones · cupo 3/3 → COMPLÈT → 4.ª del tutor → la 5.ª solo la dirección', async () => {
      await eleccionesT3(t);
      await tutor.captura('eleccions');
      for (const a of [a1, a2, a3]) {
        await elegirEn(t, a.nombre, esc.nombre);
        await filaCon(t, a.nombre, esc.nombre);
        await cerrarHoja(t);
      }
      const hoja = await elegirEn(t, a4.nombre, esc.nombre);
      await hoja.getByText(/ja a 3\/3 alumnes/).waitFor();
      await tutor.captura('eleccions-4a-placa');
      await hoja.getByRole('button', { name: 'Autorizar 4a plaça' }).click();
      await aviso(t, /4a plaça autorizada/);
      await filaCon(t, a4.nombre, '4a');
      await cerrarHoja(t);
      const h5 = await elegirEn(t, a5.nombre, esc.nombre);
      await h5.getByText(/Sonque era direccion pòt autorizar-ne mès/).waitFor();
      await cerrarHoja(t);
    });

    const dir = await abrir(browser, 'direccio', { permitidos: [/status of 4\d\d/] });
    ctxs.push(dir);
    const d = dir.page;
    await paso('elecciones · la dirección autoriza la 5.ª con motivo («5/3»)', async () => {
      await entrar(d, 'direccio.demo');
      await d.getByRole('heading', { name: 'Auei' }).waitFor();
      await eleccionesT3(d, '4au A');
      const hoja = await elegirEn(d, a5.nombre, esc.nombre);
      await hoja.getByLabel('Motiu dera excepcion').fill('Projècte de grop (prova ficticia)');
      await hoja.getByRole('button', { name: 'Autorizar', exact: true }).click();
      await aviso(d, /Plaça excepcionau enregistrada/);
      await filaCon(d, a5.nombre, 'exc.');
      await cerrarHoja(d);
      await d.getByRole('main').locator('tr', { hasText: esc.nombre }).getByText('5/3').first().waitFor();
      await dir.captura('eleccions-5a-placa', true);
      const s = await estado(d);
      const e5 = s.elecciones.find(e => e.alumnoId === a5.id && e.trimestreId === 't3');
      if (!e5 || e5.plaza !== 'administracion' || !e5.motivo) throw new Error('5.ª sin motivo');
    });

    // ---------------------------------------------------------------- Web del alumnado
    const s1 = await estado(d);
    const alumno = s1.alumnos.find(a => a.claseId === 'c-4b' && !s1.elecciones.some(e => e.alumnoId === a.id && e.trimestreId === 't3'));
    const web = await abrir(browser, 'alumnat', { permitidos: [/status of 4\d\d/] });
    ctxs.push(web);
    const w = web.page;
    await paso('alumnado · web cerrada por defecto', async () => {
      await w.goto(`${BASE}/alumnat`);
      await w.getByRole('heading', { name: 'Era web ei barrada' }).waitFor();
      await web.captura('barrada');
    });
    await paso('dirección · abre la web del alumnado para un turno', async () => {
      await menuMes(d, 'Scenaris');
      await d.getByRole('heading', { name: 'Scenaris', exact: true }).waitFor();
      await d.getByRole('switch', { name: '3au trimèstre · Torn 1: web der alumnat' }).click();
      await aviso(d, /Web der alumnat dubèrta/);
      await d.getByTestId('estat-web').getByText('Web der alumnat dubèrta').waitFor();
      await dir.captura('consola-scenaris');
    });
    let trigat;
    await paso('alumnado · entra con su usuario escolar y elige (una sola vez)', async () => {
      await w.getByRole('button', { name: 'Tornar a mirar' }).click();
      await w.getByLabel('Er usatgèr').fill('no.existeix2017');
      await w.getByRole('button', { name: 'Entrar' }).click();
      await w.getByText('Er usatgèr non ei corrècte').waitFor();
      await w.getByLabel('Er usatgèr').fill(alumno.usuario.toUpperCase());
      await w.getByRole('button', { name: 'Entrar' }).click();
      await w.getByRole('heading', { name: new RegExp(`Òla, ${alumno.nombre.split(' ')[0]}`) }).waitFor();
      await web.captura('tria');
      const tarjeta = w.getByRole('main').locator('button[aria-pressed]').first();
      trigat = (await tarjeta.locator('span.text-lg').textContent()).trim();
      await tarjeta.click();
      await web.captura('confirma');
      await w.getByRole('region', { name: 'Confirmar era eleccion' }).getByRole('button', { name: 'Confirmar' }).click();
      await w.getByText(/Fèt! ·/).waitFor();
      await web.captura('fet');
    });
    await paso('tutor de 4au B · ve la elección del alumno («alumne») y la puede revisar', async () => {
      const b = await abrir(browser, 'tutor-b');
      ctxs.push(b);
      await entrar(b.page, 'bort.demo');
      await b.page.getByRole('heading', { name: 'Auei' }).waitFor();
      await eleccionesT3(b.page);
      const fila = b.page.getByRole('main').locator('li > button', { hasText: alumno.nombre });
      await fila.getByText(trigat).waitFor();
      await fila.getByText('alumne', { exact: true }).waitFor();
      await b.captura('revisa-alumne');
      sinErrores(b, 'tutor-b');
    });
    await paso('dirección · cierra la web: el alumno ya no ve nada', async () => {
      await d.getByRole('switch', { name: '3au trimèstre · Torn 1: web der alumnat' }).click();
      await aviso(d, /Web der alumnat barrada/);
      await w.reload();
      await w.getByRole('heading', { name: 'Era web ei barrada' }).waitFor();
    });

    // ---------------------------------------------------------------- Primer acceso con código
    const dar = await abrir(browser, 'darius', { permitidos: [/status of 4\d\d/] });
    ctxs.push(dar);
    const m = dar.page;
    let codi;
    await paso('administración · código de activación de un solo uso', async () => {
      await menuMes(d, 'Centre');
      await d.getByRole('heading', { name: 'Centre' }).waitFor();
      await d.getByRole('button', { name: 'Còdi d’accès entà Mèstre Dàrius' }).click();
      codi = (await d.getByTestId('codi-acces').textContent()).trim();
      if (!/^\d{6}$/.test(codi)) throw new Error(`código ${codi}`);
      await cerrarHoja(d);
    });
    await paso('docente · primer acceso: código + PIN nuevo; el PIN viejo ya no vale', async () => {
      await m.goto(BASE);
      await m.getByRole('button', { name: /Prumèr accès/ }).click();
      const f = m.locator('form');
      await f.getByLabel('Usatgèr').fill('darius.demo');
      await f.getByLabel('Còdi d’activacion').fill(codi);
      await f.getByLabel('PIN nau').fill(PIN_NOU);
      await f.getByLabel('Repetís-lo').fill(PIN_NOU);
      await f.getByRole('button', { name: 'Activar e entrar' }).click();
      await m.getByRole('heading', { name: 'Auei' }).waitFor();
      await salir(m);
      await entrar(m, 'darius.demo', PIN);
      await m.getByText('Usuari o PIN incorrècte.').waitFor();
      await m.getByRole('button', { name: /Cambiar d’usatgèr/ }).click();
      await entrar(m, 'darius.demo', PIN_NOU);
      await m.getByRole('heading', { name: 'Auei' }).waitFor();
    });

    // ---------------------------------------------------------------- Rúbrica (1.er trimestre)
    await paso('rúbrica T1 · tocar notas, «Tot eth blòc» y barrar; la acabada no cambia', async () => {
      const grupo = m.getByRole('main').locator('li', { hasText: '1èr trim.' }).getByRole('button', { name: /^Avalorar / }).first();
      await grupo.click();
      await m.getByTestId('barra-rubrica').waitFor();
      const primero = m.getByRole('group', { name: /^Indicador / }).first();
      await primero.getByRole('button', { name: '4', exact: true }).click();
      await m.getByText('Se sauve sol.').waitFor();
      const bloque = m.getByRole('button', { name: /^Tot eth blòc .*: 3$/ }).first();
      if (await bloque.count()) await bloque.click();
      await dar.captura('rubrica');
      await m.getByRole('button', { name: 'Barrar avaloracion' }).click();
      const conf = m.getByRole('dialog', { name: 'Rubrica incompleta' });
      if (await conf.isVisible().catch(() => false)) await conf.getByRole('button', { name: 'Barrar parièr' }).click();
      await m.getByText('Avaloracion acabada.').waitFor();
      await dar.captura('rubrica-acabada');
      if (await m.getByRole('button', { name: 'Barrar avaloracion' }).count()) throw new Error('acabada con «Barrar»');
      await m.locator('button[aria-expanded="false"]', { hasText: /mèdia/ }).first().click();
      if (!await m.getByRole('group', { name: /^Indicador / }).first().getByRole('button', { name: '1', exact: true }).isDisabled()) throw new Error('acabada editable');
      sinErrores(dar, 'darius');
    });

    // ---------------------------------------------------------------- Texto compartido (2.º trimestre)
    const sd = await estado(d);
    const objetivo = 'a-c-4a-2';
    const part = sd.participaciones.find(p => p.alumnoId === objetivo && p.trimestreId === 't2' && p.turno === 2);
    const nomObj = sd.alumnos.find(a => a.id === objetivo).nombre;
    const usuarios = { 'd-t4a': 'aura.demo', 'd-t4b': 'bort.demo', 'd-t5a': 'celia.demo', 'd-m1': 'darius.demo', 'd-m2': 'elna.demo' };
    const resp = part.responsables[0];
    const txt = await abrir(browser, 'text', { permitidos: [/status of 409/] });
    ctxs.push(txt);
    const x = txt.page;
    await paso('texto T2 · otro guarda mientras escribo → conflicto 409, nada se pisa', async () => {
      await entrar(x, usuarios[resp], resp === 'd-m1' ? PIN_NOU : PIN);
      await x.getByRole('heading', { name: 'Auei' }).waitFor();
      await x.getByRole('main').getByLabel('Cercar un alumne…').fill(nomObj.split(' ')[0]);
      await x.getByRole('main').locator('ul li button', { hasText: nomObj }).first().click();
      await x.getByRole('group', { name: 'Trimèstre' }).getByRole('button', { name: /^2au/ }).click();
      await x.getByRole('list', { name: 'Scenaris deth trimèstre' }).getByRole('button', { name: /Torn 2/ }).click();
      const area = x.getByLabel('Tèxte compartit', { exact: true });
      await area.waitFor();
      await area.fill(`${await area.inputValue()} Eth mèn tèxte (prova).`);
      // La dirección guarda el mismo documento antes (otro navegador).
      const doc = sd.documentos.find(dd => dd.alumnoId === objetivo && dd.trimestreId === 't2');
      const r = await post(d, `/api/avaloracions/${part.id}/text`, { texte: `${doc.texto} Nòta dera direccion (prova).`, revisio: doc.revision });
      if (!r.ok()) throw new Error(`direccion ${r.status()}`);
      await x.getByRole('button', { name: 'Sauvar', exact: true }).click();
      await x.getByText('Conflicte: non s’a sauvat arren').waitFor();
      await txt.captura('text-conflicte');
      const s = await estado(d);
      if (s.documentos.find(dd => dd.alumnoId === objetivo && dd.trimestreId === 't2').texto.includes('Eth mèn tèxte')) throw new Error('se ha pisado');
    });
    await paso('texto T2 · partir del texto actual, aportar y «Sauvar e barrar»', async () => {
      await x.getByRole('button', { name: 'Partir deth tèxte actuau' }).click();
      const area = x.getByLabel('Tèxte compartit', { exact: true });
      await area.fill(`${await area.inputValue()} Coopère damb es companhs (prova).`);
      await txt.captura('text-editar');
      await x.getByRole('button', { name: 'Sauvar e barrar' }).click();
      await aviso(x, /torn barrat/);
      await x.getByText('Eth tòn torn ei barrat. Gràcies!').waitFor();
      await txt.captura('text-barrat');
      sinErrores(txt, 'text');
    });

    // ---------------------------------------------------------------- Informe
    await paso('informe · el tutor valida con el texto para las familias', async () => {
      await t.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Auei' }).click();
      await t.getByRole('main').getByLabel('Cercar un alumne…').fill(nomObj.split(' ')[0]);
      await t.getByRole('main').locator('ul li button', { hasText: nomObj }).first().click();
      await t.getByRole('group', { name: 'Trimèstre' }).getByRole('button', { name: /^2au/ }).click();
      await t.getByRole('button', { name: /^Informe deth/ }).click();
      await t.getByLabel('Version unificada entàs families').fill('Tèxte unificat entàs families (prova ficticia).');
      await t.getByRole('button', { name: 'Validar', exact: true }).click();
      await t.getByRole('dialog', { name: 'Validar er informe?' }).getByRole('button', { name: 'Validar' }).click();
      await t.getByText('Validat per Mèstra Aura').waitFor();
      await tutor.captura('informe-validat');
      sinErrores(tutor, 'tutor');
    });

    // ---------------------------------------------------------------- Bloqueos
    await paso('acceso · 3 PIN erróneos → pausa («Massa intents»), también con el correcto', async () => {
      const b = await abrir(browser, 'bloqueig', { permitidos: [/status of 4\d\d/] });
      ctxs.push(b);
      await entrar(b.page, 'celia.demo', '0000');
      for (let i = 0; i < 2; i++) {
        await b.page.getByText('Usuari o PIN incorrècte.').waitFor();
        for (const dd of '0000') await b.page.getByRole('button', { name: dd, exact: true }).click();
      }
      await b.page.getByText(/Usuari o PIN incorrècte|Massa intents/).waitFor();
      for (const dd of PIN) await b.page.getByRole('button', { name: dd, exact: true }).click();
      await b.page.getByText(/Massa intents/).waitFor();
      await b.captura('bloqueig');
      sinErrores(b, 'bloqueig');
    });
    sinErrores(dir, 'direccio');
    sinErrores(web, 'alumnat');
  } finally {
    for (const c of ctxs) await c.ctx.close().catch(() => undefined);
    await browser.close();
    pararServidor(servidor);
  }
  const ok = resultados.filter(r => r.ok).length;
  console.log(`\nScenaris e2e: ${ok}/${resultados.length} pasos correctos · capturas en ${CAPTURAS}`);
  if (fallos) process.exit(1);
}

main().catch(e => { console.error(e); process.exit(1); });
