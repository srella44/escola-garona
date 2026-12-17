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
 * conflicto (409) y cierre del turno; validación del informe; consola de la dirección (docente nuevo y su
 * activación, alumno nuevo, importación con una fila errónea, tutor, responsable de escenario y carátula
 * generada al vuelo que se ve en la tarjeta del alumno; importación del profesorado con sus códigos y el código escrito en el PIN que
 * lleva a «Prumèr accès»; tutoría sin alumnado en «Assignar scenaris»); baja temporal con sustituto nuevo (código, evalúa como suyo, «Fin dera baixa» y
 * la titular ve la autoría); pestaña «Classes» con «Agrupar» recordado; actualización obligatoria (app vieja → 409 VERSION y
 * pantalla «Ia ua version naua» con aviso de rúbrica o texto sin sauvar; despliegue nuevo → «Actualizant…»);
 * bloqueo por intentos; perfil con la clave de enlace con Tutoria (ADR 0022). En cada pantalla:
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
  const p = spawn('npx', ['-y', WRANGLER, 'pages', 'dev', 'dist', '--port', String(PUERTO), '--binding', 'TUTORIA_ENLLAC=d-t4a'], { cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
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
    if (a > b) {
      const culpable = await page.evaluate(() => {
        const w = window.innerWidth;
        const el = [...document.querySelectorAll('body *')].reverse().find(x => x.getBoundingClientRect().right > w + 1 && x.getBoundingClientRect().width > 0);
        return el ? `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 80)} «${(el.textContent || '').trim().slice(0, 40)}»` : '';
      });
      errores.push(`desbordamiento horizontal en «${etiqueta}»: ${a} > ${b} ${culpable}`);
    }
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
/** El logo de l'Escòla Garona de esa zona se ha cargado de verdad (naturalWidth > 0), con su texto alternativo. */
async function logoCargado(zona, cual) {
  const img = zona.getByRole('img', { name: 'Escòla Garona' }).first();
  await img.waitFor();
  await img.evaluate(el => el.complete || new Promise(ok => { el.onload = ok; el.onerror = ok; }));
  const ancho = await img.evaluate(el => el.naturalWidth);
  if (!(ancho > 0)) throw new Error(`logo de l'Escòla Garona sin cargar en ${cual}`);
}
/** La pantalla de inicio (tarjeta «Ara»). */
const inici = page => page.getByRole('region', { name: 'Ara' }).waitFor();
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
const SECCIONS_CONSOLA = ['Alumnat', 'Professorat', 'Tutories', 'Scenaris', 'Informes deth centre', 'Torns', 'Trimèstres', 'Progrès', 'Configuracion'];
/** Abre los grupos cerrados del menú (cerrados por defecto). */
async function abrirGrupos(nav) {
  for (let i = 0; i < 8 && await nav.locator('button[aria-expanded="false"]').count(); i++) await nav.locator('button[aria-expanded="false"]').first().click();
}
/** «Mès» → entrada del menú; las secciones de la Consòla, por la entrada única «Consòla» y su página «Seccions». */
async function menuMes(page, entrada) {
  await page.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Mès' }).click();
  const nav = page.getByRole('navigation', { name: 'Menú principal' });
  if (entrada === 'Seccions' || entrada === 'Consòla' || SECCIONS_CONSOLA.includes(entrada)) {
    await nav.getByRole('button', { name: 'Consòla', exact: true }).click();
    if (entrada === 'Seccions' || entrada === 'Consòla') return;
    await page.getByRole('list', { name: 'Seccions dera consòla' }).getByRole('button', { name: new RegExp(`^${entrada}`) }).click();
    return;
  }
  await abrirGrupos(nav);
  await nav.getByRole('button', { name: entrada, exact: true }).click();
}
/** Pantalla de elecciones en el 3.er trimestre, torn 1 (botón «+» de la barra de arriba). */
async function eleccionesT3(page, clase) {
  await page.locator('header').getByRole('button', { name: 'Assignar scenaris' }).click();
  await page.getByRole('heading', { name: 'Eleccions' }).waitFor();
  if (clase) await page.getByRole('main').getByRole('button', { name: clase, exact: true }).click();
  await page.getByRole('group', { name: 'Trimèstre' }).getByRole('button', { name: '3au trim.' }).click();
  await page.getByRole('group', { name: 'Torn' }).getByRole('button', { name: /Torn 1/ }).click();
}
/** Diálogo «Confirmar era excepcion» de la dirección: motivo (si lo pide) y «Contunhar». */
async function confirmarPoder(page, motivo = '') {
  const dlg = page.getByRole('dialog', { name: 'Confirmar era excepcion' });
  await dlg.waitFor();
  if (motivo) await dlg.getByRole('textbox').fill(motivo);
  await dlg.getByRole('button', { name: 'Contunhar' }).click();
  await dlg.waitFor({ state: 'detached' });
}
/** Estado de un turno por la API de la administración (Pròxim · Dubèrt · Acabat). */
async function estatTorn(page, id, estat) {
  const r = await post(page, `/api/direccio/torns/${id}/estat`, { estat });
  if (!r.ok()) throw new Error(`estat ${estat}: ${r.status()}`);
}
/** Abre la hoja de un alumno (lista del móvil) y toca un escenario. */
async function elegirEn(page, alumno, escenario, excepcion = false, poder = null) {
  const hoja = page.getByRole('dialog', { name: /Torn 1 · 3au trimèstre/ });
  await hoja.waitFor({ state: 'detached' });
  try {
    await page.getByRole('main').locator('li > button', { hasText: alumno }).first().click({ timeout: 8000 });
  } catch (e) {
    throw new Error(`fila de ${alumno}: ${String(e.message).split('\n').filter(l => /intercept|waiting|retrying/.test(l)).slice(0, 4).join(' / ')}`);
  }
  // Dirección: lo que un tutor no podría (otra clase, turno no abierto) pide confirmar la excepción.
  if (poder !== null) await confirmarPoder(page, poder);
  try {
    await hoja.getByText(alumno, { exact: true }).waitFor({ timeout: 8000 });
  } catch {
    throw new Error(`hoja de ${alumno}: ${await hoja.textContent().catch(() => 'sense fuelha')}`);
  }
  // Las tarjetas de la web del alumnado; sin plaza, solo con «Plaça excepcionau (4a)» / «Excepcion».
  if (excepcion) await hoja.getByRole('button', { name: /^(Plaça excepcionau \(4a\)|Excepcion)$/ }).click();
  await hoja.getByRole('button', { name: new RegExp(`^${escenario}`) }).click();
  await hoja.getByRole('region', { name: 'Confirmar era eleccion' }).waitFor();
  return hoja;
}
/** «2 · Confirmar» en la hoja. */
const confirmar = hoja => hoja.getByRole('region', { name: 'Confirmar era eleccion' }).getByRole('button', { name: 'Confirmar' }).click();
/** Espera a que la fila del alumno muestre un texto (el escenario guardado o la marca de excepción). */
const filaCon = (page, alumno, texto) => page.getByRole('main').locator('li > button', { hasText: alumno }).first().getByText(texto, { exact: true }).waitFor();
/** Cierra la hoja abierta y espera a que desaparezca. */
async function cerrarHoja(page) {
  await page.keyboard.press('Escape');
  // A veces el Escape llega antes de que la hoja escuche el teclado: entonces, su botón «Barrar».
  try { await page.getByRole('dialog').waitFor({ state: 'detached', timeout: 3000 }); } catch {
    await page.getByRole('dialog').getByRole('button', { name: 'Barrar', exact: true }).first().click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
  }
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
    await paso('tutor · entrar con usuario y PIN; «Inici» con la tarjeta «Ara»', async () => {
      await t.goto(BASE);
      await logoCargado(t.locator('body'), 'el acceso');
      await tutor.captura('acces');
      await entrar(t, 'aura.demo');
      await inici(t);
      await logoCargado(t.locator('header').first(), 'la barra superior');
      await t.getByText(/^Revisar \d+ informes$/).waitFor();
      await tutor.captura('inici');
      await tutor.captura('inici-completa', true);
      s0 = await estado(t);
      if (s0.alumnos.some(a => a.usuario)) throw new Error('un tutor ve usuarios escolares');
    });

    await paso('perfil · «Enllaç damb Tutoria»: clave vista una vez, exporta solo la tutoría con CORS de Tutoria, revocar', async () => {
      await t.getByRole('button', { name: /^Eth mèn perfil · / }).click();
      const hoja = t.getByRole('dialog', { name: 'Eth mèn perfil' });
      await hoja.getByText('Enllaç damb Tutoria').click();
      await hoja.getByText('Non as cap clau activa.').waitFor();
      await hoja.getByRole('button', { name: 'Crear era clau' }).click();
      const clau = (await hoja.getByLabel('Clau d’enllaç').textContent()).trim();
      if (!/^scn_[A-Za-z0-9_-]{43}$/.test(clau)) throw new Error(`clau: ${clau}`);
      await hoja.getByText('Encara non s’a utilizat').waitFor();
      await tutor.captura('perfil-clau-tutoria');
      const r = await fetch(`${BASE}/api/enllac/tutoria`, { headers: { Authorization: `Bearer ${clau}`, Origin: 'http://localhost:5173' } });
      if (r.status !== 200 || r.headers.get('access-control-allow-origin') !== 'http://localhost:5173') throw new Error(`exportació ${r.status}`);
      const d = await r.json();
      if (d.classes.map(c => c.id).join() !== 'c-4a' || !d.alumnes.length || JSON.stringify(d).includes('usuari')) throw new Error('abast de l’exportació');
      const mala = await fetch(`${BASE}/api/enllac/tutoria`, { headers: { Authorization: `Bearer ${clau}`, Origin: 'https://mala.test' } });
      if (mala.status !== 403) throw new Error(`origen aliè ${mala.status}`);
      // Al volver a abrir el perfil, la clave ya no se ve: solo la pista y el último uso.
      await cerrarHoja(t);
      await t.getByRole('button', { name: /^Eth mèn perfil · / }).click();
      await hoja.getByText('Enllaç damb Tutoria').click();
      await hoja.getByText(/^scn_…/).waitFor();
      if (await hoja.getByText(clau).count()) throw new Error('la clave se ve otra vez');
      await hoja.getByRole('button', { name: 'Revocar' }).click();
      await t.getByRole('dialog', { name: 'Revocar era clau' }).getByRole('button', { name: 'Revocar' }).click();
      await hoja.getByText('Non as cap clau activa.').waitFor();
      const revocada = await fetch(`${BASE}/api/enllac/tutoria`, { headers: { Authorization: `Bearer ${clau}` } });
      if (revocada.status !== 401) throw new Error(`revocada ${revocada.status}`);
      await cerrarHoja(t);
    });

    const esc = s0.escenarios.find(e => candidatos(s0, 'c-4a', e.id).length >= 5);
    const [a1, a2, a3, a4, a5] = candidatos(s0, 'c-4a', esc.id);
    const dir = await abrir(browser, 'direccio', { permitidos: [/status of 4\d\d/] });
    ctxs.push(dir);
    const d = dir.page;
    const tornT3 = s0.turnos.find(x => x.trimestreId === 't3' && x.numero === 1);
    await paso('elecciones · turno «Pròxim»: candado y no se elige; «Acabat»: solo consulta (sin asignar)', async () => {
      await entrar(d, 'direccio.demo');
      await inici(d);
      await estatTorn(d, tornT3.id, 'Pròxim');
      await t.reload();
      await inici(t);
      await t.locator('header').getByRole('button', { name: 'Assignar scenaris' }).click();
      await t.getByRole('heading', { name: 'Eleccions' }).waitFor();
      await t.getByRole('group', { name: 'Trimèstre' }).getByRole('button', { name: '3au trim.' }).click();
      const proxim = t.getByRole('group', { name: 'Torn' }).getByRole('button', { name: /Torn 1 · Pròxim/ });
      if (!(await proxim.isDisabled())) throw new Error('turno «Pròxim» seleccionable para el tutor');
      await t.getByTestId('sense-torns').waitFor();
      await tutor.captura('eleccions-torn-proxim');
      await estatTorn(d, tornT3.id, 'Acabat');
      await t.reload();
      await inici(t);
      await eleccionesT3(t);
      await t.getByTestId('torn-barrat').getByText('Torn acabat: sonque se pòt consultar.').waitFor();
      { // La pestaña del turno acabado se distingue a simple vista: verde (como «Acabat»), no blanca como un turno cualquiera.
        const fondo = await t.locator('button[data-estat="Acabat"]').first().evaluate(b => getComputedStyle(b).backgroundColor);
        if (!/rgb\((23, 128, 78|226, 245, 234)\)/.test(fondo)) throw new Error(`pestaña de turno acabado sin el verde: ${fondo}`);
      }
      if (!(await t.getByRole('main').locator('li > button', { hasText: a1.nombre }).first().isDisabled())) throw new Error('fila activa con el turno acabado');
      if (await t.getByRole('button', { name: /^Enregistrar/ }).count()) throw new Error('«Enregistrar N pendents» en un turno acabado');
      await t.getByRole('main').locator('li > button', { hasText: a1.nombre }).first().getByText('Sense scenari').waitFor();
      await tutor.captura('eleccions-torn-acabat');
      await t.setViewportSize({ width: 1280, height: 800 });
      await tutor.captura('eleccions-torn-acabat-ample');
      await t.setViewportSize({ width: 390, height: 844 });
      const r = await post(t, '/api/eleccions', { alumneId: a1.id, trimestreId: 't3', torn: 1, escenariId: esc.id, excepcio: true, motiuExcepcio: 'Jo' });
      if (r.status() !== 422) throw new Error(`API con turno acabado: ${r.status()}`);
      // La dirección ve lo mismo; al tocar un alumno, confirma la excepción con motivo.
      await eleccionesT3(d, '4au A');
      await d.getByTestId('torn-barrat').waitFor();
      if (await d.getByRole('button', { name: /^Enregistrar/ }).count()) throw new Error('la dirección ve otra pantalla');
      await d.getByRole('main').locator('li > button', { hasText: a1.nombre }).first().click();
      const dlg = d.getByRole('dialog', { name: 'Confirmar era excepcion' });
      await dlg.getByText(/Aguest torn ei acabat\. Coma administracion, pòs corregir-lo\. Vòs contunhar\?/).waitFor();
      if (!(await dlg.getByRole('button', { name: 'Contunhar' }).isDisabled())) throw new Error('sin motivo obligatorio');
      await dlg.getByRole('textbox').fill('Correccion de prova');
      await dir.captura('eleccions-confirmar-excepcion');
      await d.setViewportSize({ width: 1280, height: 800 });
      await dir.captura('eleccions-confirmar-excepcion-ample');
      await d.setViewportSize({ width: 390, height: 844 });
      await dlg.getByRole('button', { name: 'Anullar' }).click();
      await estatTorn(d, tornT3.id, 'Dubèrt');
    });
    await paso('elecciones · alumno → tarjetas de la web → confirmar; 3/3 → 4.ª del tutor → la 5.ª solo la dirección', async () => {
      await t.reload();
      await inici(t);
      await eleccionesT3(t);
      await tutor.captura('eleccions');
      for (const [i, a] of [a1, a2, a3].entries()) {
        const h = await elegirEn(t, a.nombre, esc.nombre);
        if (i === 0) { await tutor.captura('eleccions-confirmar'); await t.setViewportSize({ width: 1280, height: 800 }); await tutor.captura('eleccions-confirmar-ample'); await t.setViewportSize({ width: 390, height: 844 }); }
        await confirmar(h);
        await filaCon(t, a.nombre, esc.nombre);
        await cerrarHoja(t);
      }
      const hoja = await elegirEn(t, a4.nombre, esc.nombre, true);
      await hoja.getByText(/Plaça excepcionau \(4a\): sonque ua classa/).waitFor();
      await tutor.captura('eleccions-4a-placa');
      await confirmar(hoja);
      await aviso(t, /4a plaça autorizada/);
      await filaCon(t, a4.nombre, '4a');
      await cerrarHoja(t);
      const h5 = await elegirEn(t, a5.nombre, esc.nombre, true);
      await h5.getByText(/Sonque era direccion pòt autorizar-ne mès/).waitFor();
      await cerrarHoja(t);
    });

    await paso('elecciones · la dirección autoriza la 5.ª con motivo («5/3»)', async () => {
      await d.reload();
      await inici(d);
      await eleccionesT3(d, '4au A');
      // 4au A no es su tutoría: confirma la excepción (sin motivo: el turno está «Dubèrt»).
      const hoja = await elegirEn(d, a5.nombre, esc.nombre, true, '');
      await hoja.getByLabel('Motiu dera excepcion').fill('Projècte de grop (prova ficticia)');
      await confirmar(hoja);
      await aviso(d, /Plaça excepcionau enregistrada/);
      await filaCon(d, a5.nombre, 'exc.');
      await cerrarHoja(d);
      await d.getByTestId('excepcion-activa').waitFor();
      await dir.captura('eleccions-5a-placa', true);
      const s = await estado(d);
      const e5 = s.elecciones.find(e => e.alumnoId === a5.id && e.trimestreId === 't3');
      if (!e5 || e5.plaza !== 'administracion' || !e5.motivo) throw new Error('5.ª sin motivo');
      // La web del alumnado vuelve a estar cerrada para el paso siguiente.
      await estatTorn(d, tornT3.id, 'Pròxim');
      await d.reload();
      await inici(d);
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
      await logoCargado(w.locator('header').first(), 'la web del alumnado');
      await web.captura('barrada');
    });
    await paso('dirección · abre la web del alumnado para un turno', async () => {
      await menuMes(d, 'Torns');
      await d.getByRole('heading', { name: 'Torns', exact: true }).waitFor();
      await d.getByRole('group', { name: '3au trimèstre · Torn 1: estat' }).getByRole('button', { name: 'Dubèrt' }).click();
      await aviso(d, /Torn dubèrt/);
      await d.getByTestId('estat-web').getByText('Web der alumnat dubèrta').waitFor();
      await dir.captura('consola-scenaris');
    });
    let triat;
    await paso('alumnado · entra con su usuario escolar y elige (una sola vez)', async () => {
      // Sin recargar: la web cerrada vuelve a mirar sola y se abre (bug G).
      await w.getByLabel('Er usatgèr').waitFor({ timeout: 40_000 });
      await w.getByLabel('Er usatgèr').fill('no.existeix2017');
      await w.getByRole('button', { name: 'Entrar' }).click();
      await w.getByText('Er usatgèr non ei corrècte').waitFor();
      await w.getByLabel('Er usatgèr').fill(alumno.usuario.toUpperCase());
      await w.getByRole('button', { name: 'Entrar' }).click();
      await w.getByRole('heading', { name: new RegExp(`Bon dia, ${alumno.nombre.split(' ')[0]}`) }).waitFor();
      await web.captura('tria');
      const tarjeta = w.getByRole('main').locator('button[aria-pressed]:not([disabled])').first();
      triat = (await tarjeta.locator('span.nom-esc').textContent()).trim();
      await tarjeta.click();
      await w.getByRole('list', { name: 'Pas 2 de 3' }).waitFor();
      const avisoCambio = w.locator('#avis-eleccion');
      await avisoCambio.waitFor();
      if (!(await avisoCambio.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight))) throw new Error('aviso de elección recortado');
      await web.captura('confirma');
      await w.getByRole('region', { name: 'Confirmar era eleccion' }).getByRole('button', { name: 'Confirmar' }).click();
      const fet = w.getByRole('dialog', { name: 'Ja as triat!' });
      await fet.getByText(triat).waitFor();
      await web.captura('fet');
      await fet.getByRole('button', { name: 'D’acòrd!' }).click();
      await w.getByText(/Hèt! ·/).waitFor();
    });
    await paso('tutor de 4au B · ve la elección del alumno («alumne») y la puede revisar', async () => {
      const b = await abrir(browser, 'tutor-b');
      ctxs.push(b);
      await entrar(b.page, 'bort.demo');
      await inici(b.page);
      await eleccionesT3(b.page);
      const fila = b.page.getByRole('main').locator('li > button', { hasText: alumno.nombre });
      await fila.getByText(triat).waitFor();
      await fila.getByText('alumne', { exact: true }).waitFor();
      await b.captura('revisa-alumne');
      sinErrores(b, 'tutor-b');
    });
    await paso('dirección · cierra la web: el alumno ya no ve nada', async () => {
      await d.getByRole('group', { name: '3au trimèstre · Torn 1: estat' }).getByRole('button', { name: 'Pròxim' }).click();
      await aviso(d, /Torn pròxim/);
      await w.reload();
      await w.getByRole('heading', { name: 'Era web ei barrada' }).waitFor();
    });

    // ---------------------------------------------------------------- Primer acceso con código
    const dar = await abrir(browser, 'darius', { permitidos: [/status of 4\d\d/] });
    ctxs.push(dar);
    const m = dar.page;
    let codi;
    await paso('administración · código de activación de un solo uso', async () => {
      await menuMes(d, 'Professorat');
      await d.getByRole('heading', { name: 'Professorat' }).waitFor();
      await d.getByRole('list', { name: 'Professorat' }).getByRole('button', { name: 'Mèstre Dàrius · Mèstre' }).click();
      await d.getByRole('dialog', { name: 'Mèstre Dàrius' }).getByRole('button', { name: /Restablir eth PIN/ }).click();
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
      await inici(m);
      await salir(m);
      await entrar(m, 'darius.demo', PIN);
      await m.getByText('Usuari o PIN incorrècte.').waitFor();
      await m.getByRole('button', { name: /Cambiar d’usatgèr/ }).click();
      await entrar(m, 'darius.demo', PIN_NOU);
      await inici(m);
    });

    // ---------------------------------------------------------------- Rúbrica (1.er trimestre)
    await paso('rúbrica T1 · tocar notas, «Tot eth blòc» y barrar; la acabada no cambia', async () => {
      await m.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Avalorar' }).click();
      await m.getByRole('group', { name: 'Mòde d’avalorar' }).getByRole('button', { name: /Per alumne/ }).click();
      const grupo = m.getByRole('main').locator('li', { hasText: '1èr trim.' }).getByRole('button', { name: /^Avalorar / }).first();
      await grupo.click();
      await m.getByTestId('barra-rubrica').waitFor();
      const orden = await m.getByRole('group', { name: /^Tot eth blòc / }).first().getByRole('button').allInnerTexts();
      if (orden.join('') !== '1234') throw new Error('orden de las notas del bloque');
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

    // ---------------------------------------------------------------- Evaluar por indicador
    /** Número de notas de Dàrius en el 1.er trimestre (estado de la API). */
    const notasT1 = async () => (await estado(m)).participaciones.filter(p => p.trimestreId === 't1' && p.responsables.includes('d-m1'))
      .reduce((a, p) => a + Object.keys(p.notas).length, 0);
    await paso('por indicador · un indicador y todo el grupo con 1–4; la nota se guarda', async () => {
      await m.getByRole('button', { name: 'Per indicador' }).click();
      await m.getByRole('list', { name: 'Alumnes deth grop' }).waitFor();
      await m.getByText(/^Indicador \d+ de \d+$/).first().waitFor().catch(() => undefined);
      await dar.captura('indicador');
      const antes = await notasT1();
      // Primer alumno editable sin nota en este indicador (si todos tienen, el siguiente indicador).
      let hecho = false;
      for (let i = 0; i < 15 && !hecho; i++) {
        const fila = m.getByRole('list', { name: 'Alumnes deth grop' }).locator('li').filter({ has: m.locator('button[aria-pressed="false"]:not([disabled])') })
          .filter({ hasNot: m.locator('button[aria-pressed="true"]') }).first();
        if (await fila.count()) {
          const nom = (await fila.getByRole('group').getAttribute('aria-label')).split(' · ')[0];
          const fija = m.getByRole('group', { name: `${nom} · indicador`, exact: false });
          await fija.getByRole('button', { name: '2', exact: true }).click();
          await fija.getByRole('button', { name: '2', exact: true, pressed: true }).waitFor();
          hecho = true;
        } else await m.getByRole('button', { name: /Següent indicador|Pròxim pendent/ }).click();
      }
      if (!hecho) throw new Error('cap d’alumne sense nòta');
      for (let i = 0; i < 20 && (await notasT1()) !== antes + 1; i++) await m.waitForTimeout(250);
      if ((await notasT1()) !== antes + 1) throw new Error('la nota por indicador no llega al servidor');
      sinErrores(dar, 'darius');
    });
    await paso('por indicador · «Tot eth blòc a 3» solo rellena vacíos, «Desfèr» lo deshace', async () => {
      const boton = m.getByRole('button', { name: /^Tot eth blòc .*: 3$/ });
      for (let i = 0; i < 15 && !(await boton.count()); i++) await m.getByRole('button', { name: /Següent indicador|Pròxim pendent/ }).click();
      if (!await boton.count()) throw new Error('sin «Tot eth blòc a 3»');
      const antes = await notasT1();
      const antesNotas = (await estado(m)).participaciones.filter(p => p.trimestreId === 't1').map(p => [p.id, { ...p.notas }]);
      await boton.click();
      await m.getByRole('button', { name: 'Desfèr' }).waitFor();
      await dar.captura('indicador-bloc-3');
      let despues = antes;
      for (let i = 0; i < 30 && despues === antes; i++) { await m.waitForTimeout(250); despues = await notasT1(); }
      if (despues <= antes) throw new Error('«Tot eth blòc a 3» no ha puesto notas');
      await m.waitForTimeout(800);
      // Nada de lo que ya tenía valor ha cambiado.
      const ahora = new Map((await estado(m)).participaciones.map(p => [p.id, p.notas]));
      for (const [id, notas] of antesNotas) for (const [k, v] of Object.entries(notas)) if (ahora.get(id)[k] !== v) throw new Error(`pisada ${id} ${k}`);
      await m.getByRole('button', { name: 'Desfèr' }).click();
      let final = despues;
      for (let i = 0; i < 30 && final !== antes; i++) { await m.waitForTimeout(250); final = await notasT1(); }
      if (final !== antes) throw new Error(`«Desfèr» no deshace: ${antes} → ${despues} → ${final}`);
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
      await inici(x);
      await x.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Classes' }).click();
      await x.getByRole('main').getByLabel('Cercar un alumne…').fill(nomObj.split(' ')[0]);
      await x.getByRole('main').locator('ul li button', { hasText: nomObj }).first().click();
      await x.getByRole('group', { name: 'Trimèstre' }).getByRole('button', { name: /^2au/ }).click();
      await x.getByRole('list', { name: 'Scenaris deth trimèstre' }).getByRole('button', { name: /Torn 2/ }).click();
      const area = x.getByLabel('Tèxte compartit', { exact: true });
      await area.waitFor();
      await area.fill(`${await area.inputValue()} Eth mèn tèxte (prova).`);
      // La dirección guarda el mismo documento antes (otro navegador).
      const doc = sd.documentos.find(dd => dd.alumnoId === objetivo && dd.trimestreId === 't2');
      const r = await post(d, `/api/avaloracions/${part.id}/text`, { texte: `${doc.texto} Nòta dera direccion (prova).`, revisio: doc.revision, excepcio: true });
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
      await t.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Classes' }).click();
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

    // ---------------------------------------------------------------- Dirección evaluando fuera de sus grupos
    /** Ficha de un alumno desde «Classes» (buscador), en un trimestre. */
    const fichaDe = async (page, nombre, tri) => {
      await page.goto(BASE);
      await inici(page);
      await page.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Classes' }).click();
      await page.getByRole('main').getByLabel('Cercar un alumne…').fill(nombre.split(' ')[0]);
      await page.getByRole('main').locator('ul li button', { hasText: nombre }).first().click();
      await page.getByRole('group', { name: 'Trimèstre' }).getByRole('button', { name: tri }).click();
    };
    await paso('dirección · evaluar un grupo ajeno: «Confirmar era excepcion» una vez por grupo; queda en el registro', async () => {
      await d.setViewportSize({ width: 390, height: 844 });
      await d.goto(BASE);
      await inici(d);
      const s = await estado(d);
      const p = s.participaciones.find(x => x.trimestreId === 't1' && x.estado === 'Pendent' && !x.responsables.includes('d-admin')
        && s.rubricas.some(r => r.id === x.rubricaId));
      if (!p) throw new Error('sin evaluación pendiente en T1');
      const nom = s.alumnos.find(a => a.id === p.alumnoId).nombre;
      await fichaDe(d, nom, /^1èr/);
      await d.getByRole('list', { name: 'Scenaris deth trimèstre' }).getByRole('button', { name: new RegExp(`Torn ${p.turno}`) }).click();
      await d.getByTestId('barra-rubrica').waitFor();
      const filas = d.getByRole('group', { name: /^Indicador / });
      await filas.first().getByRole('button', { name: '3', exact: true }).click();
      const dlg = d.getByRole('dialog', { name: 'Confirmar era excepcion' });
      await dlg.waitFor();
      if (!/Non ès responsable d’aguest grop/.test(await dlg.textContent())) throw new Error('texto del diálogo');
      if (await dlg.getByRole('textbox').count()) throw new Error('evaluar no pide motivo');
      await dir.captura('excepcion-avalorar');
      await d.setViewportSize({ width: 1280, height: 800 });
      await dir.captura('excepcion-avalorar-ample');
      await d.setViewportSize({ width: 390, height: 844 });
      await confirmarPoder(d);
      await filas.first().getByRole('button', { name: '3', exact: true, pressed: true }).waitFor();
      // Mismo grupo: ya no se vuelve a preguntar.
      await filas.nth(1).getByRole('button', { name: '2', exact: true }).click();
      await filas.nth(1).getByRole('button', { name: '2', exact: true, pressed: true }).waitFor();
      await d.waitForTimeout(400);
      if (await dlg.count()) throw new Error('se vuelve a preguntar en el mismo grupo');
      let s2 = await estado(d);
      for (let i = 0; i < 20 && Object.keys(s2.participaciones.find(x => x.id === p.id).notas).length < Object.keys(p.notas).length + 2; i++) { await d.waitForTimeout(250); s2 = await estado(d); }
      if (Object.keys(s2.participaciones.find(x => x.id === p.id).notas).length < Object.keys(p.notas).length + 2) throw new Error('notas de la dirección no guardadas');
      if (!s2.registro.some(r => r.accion === 'Excepcion de direccion' && /fòra des sòns grops/.test(r.detalle))) throw new Error('excepción no registrada');
      // Sin «excepcio» la API lo rechaza.
      const ind = Object.keys(p.notas).length ? null : s2.rubricas.find(r => r.id === p.rubricaId).indicadores.at(-1).id;
      if (ind) {
        const r = await post(d, `/api/avaloracions/${p.id}/notes`, { canvis: { [ind]: 1 } });
        if (r.status() !== 422 && r.status() !== 403) throw new Error(`notas sin excepción: ${r.status()}`);
      }
      sinErrores(dir, 'direccio');
    });
    await paso('dirección · tornar a dubrir un informe validado pide motivo', async () => {
      await fichaDe(d, nomObj, /^2au/);
      await d.getByRole('button', { name: /^Informe deth/ }).click();
      await d.getByRole('button', { name: /Tornar a dubrir \(direccion\)/ }).click();
      const dlg = d.getByRole('dialog', { name: 'Confirmar era excepcion' });
      await dlg.waitFor();
      if (!await dlg.getByRole('button', { name: 'Contunhar' }).isDisabled()) throw new Error('tornar a dubrir sin motivo');
      await dlg.getByRole('textbox').fill('Error en validar (prova)');
      await dir.captura('excepcion-reobrir');
      await dlg.getByRole('button', { name: 'Contunhar' }).click();
      await aviso(d, /Informe tornat a dubrir/);
      const s = await estado(d);
      if (!s.registro.some(r => r.accion === 'Excepcion de direccion' && /Motiu: Error en validar/.test(r.detalle))) throw new Error('motivo no registrado');
      sinErrores(dir, 'direccio');
    });
    // La consola sigue desde «Inici» (la ficha esconde la barra de navegación).
    await d.goto(BASE);
    await inici(d);

    // ---------------------------------------------------------------- Classes
    await paso('classes · vista general por nivel y clase con «Agrupar: Per estat» recordado', async () => {
      await t.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Classes' }).click();
      await t.getByRole('heading', { name: 'Classes', exact: true }).waitFor();
      await tutor.captura('classes');
      await t.getByRole('button', { name: /^4au A · era mia tutoria/ }).click();
      await t.getByTestId('cifres-classa').waitFor();
      const lista = t.getByRole('list', { name: 'Alumnes dera classa' });
      await lista.waitFor();
      const s = await estado(t);
      if ((await lista.getByRole('listitem').count()) !== s.alumnos.filter(a => a.claseId === 'c-4a').length) throw new Error('filas de la clase');
      await t.getByRole('button', { name: 'Per estat', exact: true }).click();
      await t.getByRole('main').locator('section[aria-label]').first().waitFor();
      if (await lista.count()) throw new Error('sigue sin agrupar');
      await tutor.captura('classa-per-estat');
      // Se recuerda en el dispositivo: al volver a entrar sigue «Per estat».
      await t.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Inici' }).click();
      await inici(t);
      await t.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Classes' }).click();
      await t.getByRole('button', { name: /^4au A · era mia tutoria/ }).click();
      if (await t.getByRole('button', { name: 'Per estat', exact: true }).getAttribute('aria-pressed') !== 'true') throw new Error('no se recuerda');
      await t.getByRole('button', { name: 'Cap', exact: true }).click();
      await lista.waitFor();
      sinErrores(tutor, 'tutor');
    });

    // ---------------------------------------------------------------- Consòla de la dirección
    /** Abre una sección desde la lista de la Consòla (Mès › Consòla › Seccions). */
    const seccion = async nombre => {
      await menuMes(d, 'Seccions');
      await d.getByRole('list', { name: 'Seccions dera consòla' }).getByRole('button', { name: new RegExp(`^${nombre}`) }).click();
      await d.getByRole('heading', { name: nombre, exact: true }).waitFor();
    };
    let codiNou;
    await paso('consola · docente nuevo: alta y código de activación en un paso', async () => {
      await seccion('Professorat');
      await d.getByRole('button', { name: 'Nau docent' }).click();
      const h = d.getByRole('dialog', { name: 'Nau docent' });
      await h.getByLabel('Nòm').fill('Mèstra Provisionau (demo)');
      if ((await h.getByLabel('Usatgèr').inputValue()) !== 'provisionau.demo') throw new Error('usuario propuesto');
      await h.getByRole('button', { name: 'Crear e generar còdi d’accès' }).click();
      codiNou = (await d.getByTestId('codi-acces').textContent()).trim();
      if (!/^\d{6}$/.test(codiNou)) throw new Error(`código ${codiNou}`);
      await dir.captura('consola-docent-codi');
      await cerrarHoja(d);
    });
    await paso('consola · el docente nuevo activa su cuenta con el código', async () => {
      const n = await abrir(browser, 'docent-nau');
      ctxs.push(n);
      await n.page.goto(BASE);
      await n.page.getByRole('button', { name: /Prumèr accès/ }).click();
      const f = n.page.locator('form');
      await f.getByLabel('Usatgèr').fill('provisionau.demo');
      await f.getByLabel('Còdi d’activacion').fill(codiNou);
      await f.getByLabel('PIN nau').fill(PIN_NOU);
      await f.getByLabel('Repetís-lo').fill(PIN_NOU);
      await f.getByRole('button', { name: 'Activar e entrar' }).click();
      await inici(n.page);
      // Sin escenarios ni tutoría: «Distribucion Scenaris» explica que aún no tiene ciclo.
      await menuMes(n.page, 'Distribucion Scenaris');
      await n.page.getByTestId('sense-cicles').waitFor();
      if (await n.page.getByRole('tablist', { name: 'Cicles' }).count()) throw new Error('pestañas sin ciclo');
      await n.captura('sense-cicles');
      sinErrores(n, 'docent-nau');
    });
    await paso('consola · alumno nuevo con usuario escolar propuesto', async () => {
      await seccion('Alumnat');
      await d.getByRole('button', { name: 'Nau alumne' }).click();
      const h = d.getByRole('dialog', { name: 'Nau alumne' });
      await h.getByLabel('Nòm', { exact: true }).fill('Nora');
      await h.getByLabel('Cognòms').fill('Pradèr Lana');
      await h.getByLabel('Classa').selectOption({ label: '4au A' });
      const u = await h.getByLabel(/Usatgèr escolar/).inputValue();
      if (u !== 'n.prader2017') throw new Error(`usuario propuesto ${u}`);
      await dir.captura('consola-alumne-nau');
      await h.getByRole('button', { name: 'Crear alumne' }).click();
      await aviso(d, /Nora Pradèr Lana creat/);
      const s = await estado(d);
      if (!s.alumnos.some(a => a.usuario === 'n.prader2017' && a.claseId === 'c-4a')) throw new Error('alumno no guardado');
    });
    await paso('consola · importación con vista previa: una fila con error se salta', async () => {
      await d.getByRole('button', { name: 'Importar' }).click();
      const h = d.getByRole('dialog', { name: 'Importar alumnat' });
      // Cabeceras como las de un fichero de secretaría: dos apellidos y «Nom d’usuari» (usuario del correo escolar).
      await h.getByLabel('Files entà importar').fill('Nom;Primer cognom;Segon cognom;Grup classe;Nom d’usuari\nPau;Tuca;Sola;4B;\nOna;Sèrra;Pont;9au Z;\n'
        + 'Gina;Fontan;;5au A;g.fontan.demo\nIu;Vidal;;5au A;G.Fontan.demo\n');
      await h.getByRole('button', { name: 'Veir era vista prèvia' }).click();
      const r = h.getByTestId('resum-importacio');
      await r.getByText('2 naui').waitFor();
      await r.getByText('2 damb error').waitFor();
      await h.getByText('Classa «9au Z» desconeishuda.').waitFor();
      await h.getByText('Er usatgèr «g.fontan.demo» ja ei ena fila 3.').waitFor();
      await h.getByTestId('resum-usatgers').getByText('Usatgèrs: 1 deth fichèr · 1 prepausats (cèla vueta).').waitFor();
      await h.getByText(/^Colomnes/).click();
      if (await h.getByLabel('Usatgèr escolar').inputValue() !== '4' || await h.getByLabel('Segon cognòm').inputValue() !== '2') throw new Error('columnas detectadas');
      await dir.captura('consola-importar-colomnes');
      await h.getByText(/^Colomnes/).click();
      await dir.captura('consola-importar-previa');
      await h.getByRole('button', { name: 'Importar 2 alumnes' }).click();
      await aviso(d, /2 alumnes importadi/);
      const s = await estado(d);
      if (!s.alumnos.some(a => a.usuario === 'g.fontan.demo' && a.claseId === 'c-5a') || !s.alumnos.some(a => a.nombre === 'Pau Tuca Sola')) throw new Error('importación');
      if (s.alumnos.some(a => a.nombre.startsWith('Ona Sèrra'))) throw new Error('la fila errónea se ha importado');
    });
    await paso('consola · baixa → «Eliminar definitivament» con el nombre escrito: fuera él y todo lo suyo', async () => {
      // Hoja del alumno (activo): sin «Eliminar»; se da de baja.
      await d.getByRole('list', { name: 'Alumnat' }).getByRole('button', { name: /Pau Tuca Sola/ }).click();
      let h = d.getByRole('dialog', { name: 'Pau Tuca Sola' });
      if (await h.getByRole('button', { name: /Eliminar definitivament/ }).count()) throw new Error('«Eliminar» en un alumno activo');
      await h.getByRole('button', { name: /Dar de baixa/ }).click();
      await aviso(d, /Pau Tuca Sola de baixa/);
      await d.getByRole('group', { name: 'Alumnat actiu o de baixa' }).getByRole('button', { name: /Baixes/ }).click();
      await d.getByRole('list', { name: 'Alumnat' }).getByRole('button', { name: /Pau Tuca Sola/ }).click();
      h = d.getByRole('dialog', { name: 'Pau Tuca Sola' });
      await h.getByRole('button', { name: /Eliminar definitivament/ }).click();
      const c = d.getByRole('dialog', { name: 'Eliminar definitivament Pau Tuca Sola?' });
      await c.getByText(/Non se pòt desfèr/).waitFor();
      const boton = c.getByRole('button', { name: 'Eliminar definitivament' });
      if (await boton.isEnabled()) throw new Error('botón activo sin escribir el nombre');
      await c.getByLabel(/escriu eth nòm der alumne/).fill('Pau Tuca');
      if (await boton.isEnabled()) throw new Error('botón activo con el nombre incompleto');
      await c.getByLabel(/escriu eth nòm der alumne/).fill('pau tuca sola');
      await dir.captura('consola-eliminar-alumne');
      await boton.click();
      await aviso(d, /Pau Tuca Sola eliminat definitivament/);
      const s = await estado(d);
      if ([...s.alumnos, ...(s.bajas || [])].some(a => a.nombre === 'Pau Tuca Sola')) throw new Error('el alumno sigue');
      if (!s.registro.some(r => r.accion === 'Alumne eliminat' && r.detalle.startsWith('Pau Tuca Sola'))) throw new Error('registro');
      await d.getByRole('group', { name: 'Alumnat actiu o de baixa' }).getByRole('button', { name: /Actius/ }).click();
      sinErrores(dir, 'dirección');
    });
    await paso('consola · tutor de una clase', async () => {
      await seccion('Tutories');
      await d.getByLabel('Tutor de 5au B').selectOption({ label: 'Mèstre Dàrius' });
      await aviso(d, /5au B: Mèstre Dàrius/);
      await dir.captura('consola-tutories');
      const s = await estado(d);
      if (s.clases.find(c => c.nombre === '5au B').tutorId !== 'd-m1') throw new Error('tutor no guardado');
    });
    await paso('consola · segundo responsable de un escenario en Cicle superior', async () => {
      await seccion('Scenaris');
      await d.getByRole('list', { name: 'Catalòg de scenaris' }).getByRole('button', { name: 'Òrt', exact: true }).click();
      await d.getByRole('heading', { name: 'Òrt' }).waitFor();
      const et = d.getByRole('main').locator('li', { hasText: 'Cicle superior' });
      await et.getByLabel('Responsable 2').selectOption({ label: 'Mèstre Bòrt' });
      await d.getByRole('button', { name: 'Sauvar', exact: true }).click();
      await aviso(d, /Òrt sauvat/);
      const s = await estado(d);
      const r = s.escenarios.find(e => e.nombre === 'Òrt').responsables['Cicle superior'];
      if (r.join() !== 'd-m2,d-t4b') throw new Error(`responsables ${r}`);
    });
    await paso('consola · carátula (PNG generado al vuelo) → se ve en la tarjeta del alumno', async () => {
      const b64 = await d.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 600; c.height = 840;
        const g = c.getContext('2d');
        g.fillStyle = '#527B2A'; g.fillRect(0, 0, 600, 840);
        g.fillStyle = '#FFD34D'; g.beginPath(); g.arc(300, 380, 160, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.font = 'bold 90px sans-serif'; g.textAlign = 'center'; g.fillText('ÒRT', 300, 140);
        return c.toDataURL('image/png').split(',')[1];
      });
      await d.getByTestId('fichèr-caratula').setInputFiles({ name: 'cartel-demo.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') });
      await aviso(d, /Caratula de Òrt pujada/);
      await d.getByTestId('caratula-escenari').locator('img.car-img').waitFor();
      await dir.captura('consola-escenari-caratula', true);
      const s = await estado(d);
      const v = s.escenarios.find(e => e.nombre === 'Òrt').caratula;
      if (!/^[0-9a-f]{32}$/.test(v || '')) throw new Error('sin versión de carátula');
      // Abre un turno y entra el alumno nuevo: la tarjeta de Òrt lleva el cartel.
      await d.getByRole('main').getByRole('button', { name: 'Scenaris', exact: true }).click();
      await menuMes(d, 'Torns');
      await d.getByRole('group', { name: '3au trimèstre · Torn 1: estat' }).getByRole('button', { name: 'Dubèrt' }).click();
      await aviso(d, /Torn dubèrt/);
      const a = await abrir(browser, 'alumne-nau');
      ctxs.push(a);
      await a.page.goto(`${BASE}/alumnat`);
      await a.page.getByLabel('Er usatgèr').fill('n.prader2017');
      await a.page.getByRole('button', { name: 'Entrar' }).click();
      await a.page.getByRole('heading', { name: 'Bon dia, Nora!' }).waitFor();
      const img = a.page.getByRole('button', { name: /^Òrt/ }).locator('img.car-img');
      await img.waitFor();
      await img.scrollIntoViewIfNeeded();
      await a.page.waitForFunction(el => el.complete && el.naturalWidth > 0, await img.elementHandle());
      const src = await img.getAttribute('src');
      if (src !== `/api/caratules/${s.escenarios.find(e => e.nombre === 'Òrt').id}?v=${v}`) throw new Error(`src ${src}`);
      await a.captura('tarja-caratula');
      sinErrores(a, 'alumne-nau');
      await d.getByRole('group', { name: '3au trimèstre · Torn 1: estat' }).getByRole('button', { name: 'Pròxim' }).click();
      await aviso(d, /Torn pròxim/);
    });

    // ---------------------------------------------------------------- Importación del profesorado y código en el PIN
    let codiLia;
    await paso('consola · importar profesorado: 3 cuentas (una tutora de 6au A), una fila errónea; códigos una sola vez', async () => {
      await seccion('Professorat');
      await d.getByRole('button', { name: 'Importar', exact: true }).click();
      const h = d.getByRole('dialog', { name: 'Importar professorat' });
      await h.getByLabel('Files entà importar').fill('Nòm;Cognòms;Usatgèr;Ròtle;Tutoria;Scenaris\nLia;Bosc Prova;;mestra;6au A;Codina (Cicle superior)\n'
        + 'Marc;Pujol Prova;Marc.Pujol@escola.test;Direcció;;\nIvet;Coma Prova;;maestro;;\nPèir;Erro;;conserge;;\n');
      await h.getByRole('button', { name: 'Veir era vista prèvia' }).click();
      const r = h.getByTestId('resum-importacio-docents');
      await r.getByText('3 naui').waitFor();
      await r.getByText('1 damb error').waitFor();
      await h.getByText(/Ròtle «conserge» desconeishut/).waitFor();
      await h.getByText('tutor de 6au A · Codina (Cicle superior)').waitFor();
      await dir.captura('consola-importar-docents-previa');
      await h.getByRole('button', { name: 'Importar 3 docents' }).click();
      const c = d.getByRole('dialog', { name: 'Còdis d’accès' });
      const lista = c.getByTestId('codis-importacio');
      await lista.waitFor();
      if (await lista.getByRole('listitem').count() !== 3) throw new Error('tres códigos');
      await c.getByTestId('avis-codis').getByText(/Cadufen en 72 h/).waitFor();
      codiLia = (await lista.getByRole('listitem').filter({ hasText: 'lia.bosc' }).locator('span.font-mono').textContent()).trim();
      if (!/^\d{6}$/.test(codiLia)) throw new Error(`código ${codiLia}`);
      await dir.captura('consola-importar-docents-codis');
      // Cerrar sin guardarlos pide confirmación; el CSV se genera en el navegador.
      await c.getByText('Barrar', { exact: true }).click();
      await c.getByRole('group', { name: 'Barrar sense guardar' }).waitFor();
      await c.getByRole('button', { name: 'Tornar', exact: true }).click();
      const [descarga] = await Promise.all([d.waitForEvent('download'), c.getByRole('button', { name: 'Descargar CSV' }).click()]);
      const csv = fs.readFileSync(await descarga.path(), 'utf8');
      if (!/^﻿nom;usuari;rotle;codi;caduca/.test(csv) || !csv.includes(`lia.bosc;mestre;${codiLia}`) || !csv.includes('marc.pujol;direccio;')) throw new Error(`csv ${csv.slice(0, 200)}`);
      await c.getByRole('button', { name: 'Acabat' }).click();
      await c.waitFor({ state: 'detached' });
      const s = await estado(d);
      const lia = s.docentes.find(x => x.nombre === 'Lia Bosc Prova');
      if (!lia || s.clases.find(x => x.nombre === '6au A').tutorId !== lia.id) throw new Error('tutoría importada');
      if (!s.escenarios.find(x => x.nombre === 'Codina').responsables['Cicle superior'].includes(lia.id)) throw new Error('responsable importado');
      if (s.docentes.some(x => x.nombre.startsWith('Pèir'))) throw new Error('la fila errónea se ha importado');
    });
    await paso('acceso · el código escrito en el PIN lleva a «Prumèr accès» con todo puesto; la tutora ve su clase sin alumnado', async () => {
      const n = await abrir(browser, 'docent-importat');
      ctxs.push(n);
      const p = n.page;
      await p.goto(BASE);
      await p.getByRole('button', { name: /Prumèr accès/ }).waitFor();
      await n.captura('acces-prumer-acces-visible');
      await p.getByLabel(/usatgèr/i).fill('lia.bosc');
      await p.getByRole('button', { name: 'Continuar' }).click();
      for (const dd of codiLia) await p.getByRole('button', { name: dd, exact: true }).click();
      await p.getByTestId('avis-codi-activacion').waitFor();
      const f = p.locator('form');
      if (await f.getByLabel('Usatgèr').inputValue() !== 'lia.bosc' || await f.getByLabel('Còdi d’activacion').inputValue() !== codiLia) throw new Error('no se ha rellenado');
      await n.captura('acces-codi-en-pin');
      await f.getByLabel('PIN nau').fill(PIN_NOU);
      await f.getByLabel('Repetís-lo').fill(PIN_NOU);
      await f.getByRole('button', { name: 'Activar e entrar' }).click();
      await inici(p);
      await p.locator('header').getByRole('button', { name: 'Assignar scenaris' }).click();
      await p.getByTestId('classa-sense-alumnat').getByText('6au A encara non a alumnat: era direccion l’a d’importar.').waitFor();
      sinErrores(n, 'docent-importat');
    });
    await paso('eleccions · la administración, tutora de una clase sin alumnado, la ve en «Assignar scenaris» al momento', async () => {
      await seccion('Tutories');
      await d.getByLabel('Tutor de 5au C').selectOption({ label: 'Direccion (demo)' });
      await aviso(d, /5au C: Direccion \(demo\)/);
      await d.locator('header').getByRole('button', { name: 'Assignar scenaris' }).click();
      await d.getByRole('heading', { name: 'Eleccions' }).waitFor();
      await d.getByRole('main').getByRole('button', { name: '5au C', exact: true }).click();
      await d.getByTestId('classa-sense-alumnat').getByText('5au C encara non a alumnat: importa-lo en Consòla › Alumnat.').waitFor();
      await dir.captura('eleccions-classa-sense-alumnat');
      await d.setViewportSize({ width: 1280, height: 800 });
      await dir.captura('eleccions-classa-sense-alumnat-ample');
      await d.setViewportSize({ width: 390, height: 844 });
      await d.getByRole('main').getByRole('button', { name: 'Anar a Consòla › Alumnat' }).click();
      await d.getByRole('heading', { name: 'Alumnat', exact: true }).waitFor();
      // Tutora: su «Tutoria» en el menú aunque la clase esté vacía.
      await menuMes(d, 'Tutoria');
      await d.getByRole('main').getByRole('region', { name: /^Classa (4au B|5au C)$/ }).waitFor();
      if (await d.getByText('Non ès tutor de cap de classa', { exact: false }).count()) throw new Error('sin tutoría');
      sinErrores(dir, 'direccio');
    });

    // ---------------------------------------------------------------- Baja temporal con sustituto (ADR 0013)
    const sub = await abrir(browser, 'substitut', { permitidos: [/status of 4\d\d/] });
    ctxs.push(sub);
    const su = sub.page;
    let codiSub;
    let partArt;
    await paso('baja · «Baixa temporau» de Mèstra Aura con un sustituto nuevo (cuenta y código en un paso)', async () => {
      await seccion('Professorat');
      await d.getByRole('list', { name: 'Professorat' }).getByRole('button', { name: 'Mèstra Aura · Mèstre' }).click();
      await d.getByRole('dialog', { name: 'Mèstra Aura' }).getByRole('button', { name: 'Baixa temporau' }).click();
      const h = d.getByRole('dialog', { name: 'Baixa temporau · Mèstra Aura' });
      await h.getByText(/tutoria de 4au A/).waitFor();
      await h.getByRole('group', { name: 'Tipe de substitut' }).getByRole('button', { name: 'Nau docent' }).click();
      await h.getByLabel('Nòm').fill('Mèstra Substituta (demo)');
      if ((await h.getByLabel('Usatgèr').inputValue()) !== 'substituta.demo') throw new Error('usuario propuesto del sustituto');
      await dir.captura('baixa-fuelha');
      await h.getByRole('button', { name: 'Crear substitut e començar era baixa' }).click();
      codiSub = (await d.getByTestId('codi-acces').textContent()).trim();
      if (!/^\d{6}$/.test(codiSub)) throw new Error(`código ${codiSub}`);
      await cerrarHoja(d);
      const lista = d.getByRole('list', { name: 'Professorat' });
      await lista.locator('li', { hasText: 'Mèstra Aura' }).getByText('De baixa', { exact: true }).waitFor();
      await lista.locator('li', { hasText: 'Mèstra Substituta (demo)' }).getByText('Substitucion', { exact: true }).waitFor();
      await dir.captura('professorat-substitucion');
    });
    await paso('baja · «Substitucion» en Tutories y Scenaris', async () => {
      await seccion('Tutories');
      const fila4a = d.getByRole('main').locator('li', { hasText: '4au A' });
      await fila4a.getByText('Substitucion', { exact: true }).waitFor();
      await fila4a.evaluate(el => el.scrollIntoView({ block: 'center' }));
      await dir.captura('tutories-substitucion');
      await seccion('Scenaris');
      await d.getByRole('list', { name: 'Catalòg de scenaris' }).locator('li', { hasText: 'Talhèr d’art' }).getByText('Substitucion', { exact: true }).waitFor();
    });
    await paso('baja · la titular solo consulta: aviso en «Inici» y la API le rechaza las notas', async () => {
      await t.goto(BASE);
      await inici(t);
      await t.getByTestId('avis-baixa').getByText(/Mèstra Substituta \(demo\)/).waitFor();
      await tutor.captura('inici-titular-de-baixa');
      const s = await estado(t);
      partArt = s.participaciones.find(p => p.responsables.includes('d-t4a') && p.trimestreId === 't1' && (p.estado === 'Pendent' || p.estado === 'En cors'));
      if (!partArt) throw new Error('sin evaluación abierta de Talhèr d’art');
      const ind = s.rubricas.find(r => r.id === partArt.rubricaId).indicadores[0].id;
      const r = await post(t, `/api/avaloracions/${partArt.id}/notes`, { canvis: { [ind]: 2 } });
      if (r.status() !== 422) throw new Error(`la titular de baja escribe: ${r.status()}`);
    });
    await paso('baja · el sustituto entra con el código y evalúa como suyo el trabajo de la titular', async () => {
      await su.goto(BASE);
      await su.getByRole('button', { name: /Prumèr accès/ }).click();
      const f = su.locator('form');
      await f.getByLabel('Usatgèr').fill('substituta.demo');
      await f.getByLabel('Còdi d’activacion').fill(codiSub);
      await f.getByLabel('PIN nau').fill(PIN_NOU);
      await f.getByLabel('Repetís-lo').fill(PIN_NOU);
      await f.getByRole('button', { name: 'Activar e entrar' }).click();
      await inici(su);
      await sub.captura('inici-substitut');
      await su.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Avalorar' }).click();
      await su.getByRole('group', { name: 'Mòde d’avalorar' }).getByRole('button', { name: /Per alumne/ }).click();
      await su.getByRole('main').locator('li', { hasText: '1èr trim.' }).getByRole('button', { name: /^Avalorar / }).first().click();
      await su.getByTestId('barra-rubrica').waitFor();
      const libre = su.getByRole('group', { name: /^Indicador / }).locator('button[aria-pressed="false"]', { hasText: /^3$/ }).first();
      await libre.click();
      await su.getByText('Se sauve sol.').waitFor();
      await su.getByRole('button', { name: 'Barrar avaloracion' }).click();
      const conf = su.getByRole('dialog', { name: 'Rubrica incompleta' });
      if (await conf.isVisible().catch(() => false)) await conf.getByRole('button', { name: 'Barrar parièr' }).click();
      await su.getByText('Avaloracion acabada.').waitFor();
      await su.getByTestId('autoria').getByText('Avalorat per Mèstra Substituta (demo) (substitucion de Mèstra Aura)').waitFor();
      await sub.captura('rubrica-substitut');
      const p = (await estado(su)).participaciones.find(x => x.id === partArt.id);
      if (!p || p.estado !== 'Acabada' || p.sustituyeA !== 'd-t4a') throw new Error(`evaluación del sustituto: ${JSON.stringify(p && { estado: p.estado, sustituyeA: p.sustituyeA })}`);
      sinErrores(sub, 'substitut');
    });
    await paso('baja · «Fin dera baixa»: todo vuelve a la titular, que ve el trabajo firmado por el sustituto', async () => {
      await seccion('Professorat');
      await d.getByRole('list', { name: 'Professorat' }).getByRole('button', { name: 'Mèstra Aura · Mèstre' }).click();
      const h = d.getByRole('dialog', { name: 'Mèstra Aura' });
      await h.getByRole('button', { name: 'Fin dera baixa' }).click();
      await h.getByRole('button', { name: 'Confirmar era fin' }).click();
      await aviso(d, /Mèstra Aura torne a auer es sues tasques/);
      await cerrarHoja(d);
      if (await d.getByRole('list', { name: 'Professorat' }).getByText('De baixa', { exact: true }).count()) throw new Error('sigue de baja');
      // El sustituto ya no puede; la titular sí.
      const s = await estado(t);
      const otra = s.participaciones.find(p => p.responsables.includes('d-t4a') && p.trimestreId === 't2' && p.estado !== 'Acabada' && p.estado !== 'ABSENT');
      const doc = s.documentos.find(x => x.alumnoId === otra.alumnoId && x.trimestreId === 't2');
      const rs = await post(su, `/api/avaloracions/${otra.id}/text`, { texte: `${doc?.texto ?? ''} Pròva.`, revisio: doc?.revision ?? 0 });
      if (rs.status() !== 422) throw new Error(`el sustituto escribe después de la baja: ${rs.status()}`);
      const nom = s.alumnos.find(a => a.id === partArt.alumnoId).nombre;
      await t.goto(BASE);
      await inici(t);
      if (await t.getByTestId('avis-baixa').count()) throw new Error('aviso de baja después del fin');
      await t.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Classes' }).click();
      await t.getByRole('main').getByLabel('Cercar un alumne…').fill(nom.split(' ')[0]);
      await t.getByRole('main').locator('ul li button', { hasText: nom }).first().click();
      await t.getByRole('group', { name: 'Trimèstre' }).getByRole('button', { name: /^1èr/ }).click();
      await t.getByRole('list', { name: 'Scenaris deth trimèstre' }).getByRole('button', { name: new RegExp(`Torn ${partArt.turno}`) }).click();
      await t.getByTestId('autoria').getByText('Avalorat per Mèstra Substituta (demo) (substitucion de Mèstra Aura)').waitFor();
      await tutor.captura('titular-veu-autoria');
      sinErrores(tutor, 'tutor (baixa)');
    });

    // ---------------------------------------------------------------- Actualización obligatoria (ADR 0011)
    // Despliegue nuevo simulado sin reconstruir: la «app vieja» es esta misma con su X-Version cambiada
    // (page.route) y el «despliegue nuevo», un version.json distinto servido por page.route.
    const act = await abrir(browser, 'actualizacion', { permitidos: [/status of 409/] });
    ctxs.push(act);
    const u = act.page;
    const VELLA = '2000.01.01-000000';
    const pantallaAct = () => u.getByTestId('actualizacion');
    const alDia = async () => {
      for (let i = 0; i < 80; i++) {
        try {
          const ok = await u.evaluate(() => sessionStorage.getItem('scenaris-actualizacion') === null && !document.querySelector('[data-testid=actualizacion]') && !!document.querySelector('main h1, main h2'));
          if (ok) { await u.waitForTimeout(600); if (!await pantallaAct().count()) return; }
        } catch { /* recargando */ }
        await u.waitForTimeout(250);
      }
      throw new Error('la app no llega a la versión desplegada');
    };
    let versioActual = '';
    // ---------------------------------------------------------------- «Es mèns scenaris» sin responsables y «Classes» con el número de alumnos
    await paso('scenaris · elección sin responsable → aparece «sense avaloracion encara»; al asignarlo se crea la evaluación', async () => {
      if (!(await post(d, '/api/direccio/escenaris/e-cuina/responsables', { etapa: 'Cicle superior', docents: [] })).ok()) throw new Error('sin responsables');
      let s = await estado(d);
      const a = candidatos(s, 'c-4b', 'e-cuina').find(x => !s.elecciones.some(e => e.alumnoId === x.id && e.trimestreId === 't3' && e.turno === 1));
      const r = await post(d, '/api/eleccions', { alumneId: a.id, trimestreId: 't3', torn: 1, escenariId: 'e-cuina', excepcio: true, motiuExcepcio: 'Prova e2e' });
      if (!r.ok()) throw new Error(`elección ${r.status()} ${await r.text()}`);
      await d.goto(BASE);
      await inici(d);
      await menuMes(d, 'Distribucion Scenaris');
      await d.getByRole('tab', { name: 'Cicle superior' }).click();
      await d.getByRole('group', { name: 'Trimèstre' }).getByRole('button', { name: /^3au trim/ }).click();
      const esp = d.getByRole('list', { name: 'Codina: alumnat sense avaloracion' });
      await esp.getByText('Sense responsable: assigna-li-ne en Consòla › Scenaris.').waitFor();
      await esp.getByText(a.nombre).waitFor();
      await esp.scrollIntoViewIfNeeded();
      await dir.captura('mens-scenaris-sense-responsable');
      await d.setViewportSize({ width: 1280, height: 800 });
      await esp.scrollIntoViewIfNeeded();
      await dir.captura('mens-scenaris-sense-responsable-ample');
      await d.setViewportSize({ width: 390, height: 844 });
      await esp.getByRole('button', { name: 'Assignar responsable' }).click();
      await d.getByRole('heading', { name: 'Codina' }).waitFor();
      await d.getByRole('main').locator('li', { hasText: 'Cicle superior' }).getByLabel('Responsable 1').selectOption({ label: 'Mèstra Elna' });
      await d.getByRole('button', { name: 'Sauvar', exact: true }).click();
      await aviso(d, /Codina sauvat/);
      s = await estado(d);
      const p = s.participaciones.find(x => x.alumnoId === a.id && x.trimestreId === 't3' && x.turno === 1);
      if (!p || p.escenarioId !== 'e-cuina' || p.responsables.join() !== 'd-m2') throw new Error(`sin evaluación ${JSON.stringify(p)}`);
      await d.goto(BASE);
      await inici(d);
      await menuMes(d, 'Distribucion Scenaris');
      await d.getByRole('tab', { name: 'Cicle superior' }).click();
      await d.getByRole('group', { name: 'Trimèstre' }).getByRole('button', { name: /^3au trim/ }).click();
      await d.getByRole('heading', { name: /Codina/ }).first().waitFor();
      if (await d.getByRole('list', { name: 'Codina: alumnat sense avaloracion' }).count()) throw new Error('sigue pendiente');
      await dir.captura('mens-scenaris-enlacat');
      sinErrores(dir, 'direccio');
    });
    await paso('M/T · «Es mèns scenaris»: elegidos siempre visibles (también sin ficha) y un bloque por etapa con su chip', async () => {
      // Un alumno de 2au (Cicle iniciau) y uno de 4au (Cicle superior) en Codina, el mismo turno nuevo sin filtros.
      const alta = await post(d, '/api/direccio/alumnes', { nom: 'Ona', cognoms: 'Etapa', classeId: 'c-2au-a', usuari: 'o.etapa2019' });
      if (!alta.ok()) throw new Error(`alta ${alta.status()} ${await alta.text()}`);
      const ci = (await alta.json()).id;
      const rt = await post(d, '/api/direccio/torns', { trimestreId: 't3' });
      if (!rt.ok()) throw new Error(`torn ${rt.status()}`);
      const torn = (await rt.json()).torn;
      let s = await estado(d);
      const cs = candidatos(s, 'c-4a', 'e-cuina').find(x => !s.elecciones.some(e => e.alumnoId === x.id && e.trimestreId === 't3' && e.turno === torn.numero));
      for (const id of [ci, cs.id]) {
        const r = await post(d, '/api/eleccions', { alumneId: id, trimestreId: 't3', torn: torn.numero, escenariId: 'e-cuina', excepcio: true, motiuExcepcio: 'Prova e2e' });
        if (!r.ok()) throw new Error(`elección ${r.status()} ${await r.text()}`);
      }
      s = await estado(d);
      // Enlace automático: el de 4au ya tiene ficha; el de 2au espera (sin rúbrica de Cicle iniciau) y se ve igualmente.
      if (!s.participaciones.some(p => p.alumnoId === cs.id && p.turno === torn.numero && p.trimestreId === 't3')) throw new Error('4au sin ficha');
      if (s.elecciones.find(e => e.alumnoId === ci && e.trimestreId === 't3').estado !== 'Enregistrada') throw new Error('2au debía esperar');
      const el = await abrir(browser, 'elna', { permitidos: [/status of 4\d\d/] });
      ctxs.push(el);
      const u = el.page;
      await entrar(u, 'elna.demo');
      await inici(u);
      await menuMes(u, 'Es mèns scenaris');
      await u.getByRole('group', { name: 'Trimèstre' }).getByRole('button', { name: /^3au trim/ }).click();
      // Ciclo arriba (orden de escuela) y, dentro, el escenario una sola vez con sus turnos (sin repetir nombre ni ciclo).
      const secCi = u.getByRole('main').getByRole('region', { name: 'Cicle iniciau', exact: true });
      const secCs = u.getByRole('main').getByRole('region', { name: 'Cicle superior', exact: true });
      const bCs = secCs.getByRole('group', { name: 'Codina · Cicle superior' });
      const bCi = secCi.getByRole('group', { name: 'Codina · Cicle iniciau' });
      await bCs.getByRole('button', { name: /^Torn \d/ }).first().waitFor();
      const orden = await u.getByRole('main').locator('section[aria-label]').evaluateAll(xs => xs.map(x => x.getAttribute('aria-label')));
      if (orden.indexOf('Cicle iniciau') > orden.indexOf('Cicle superior')) throw new Error(`orden de ciclos ${orden}`);
      if (await bCs.getByTestId('chip-etapa').count()) throw new Error('chip de ciclo repetido en las tarjetas');
      if ((await bCs.getByText('Codina', { exact: false }).count()) > 1) throw new Error('nombre del escenario repetido');
      await bCi.getByText('Ona Etapa').waitFor();
      await bCi.getByText(/Non i a rubrica/).waitFor();
      if (await bCs.getByText('Ona Etapa').count()) throw new Error('2au mezclado con Cicle superior');
      await bCi.scrollIntoViewIfNeeded();
      await el.captura('mens-scenaris-etapes');
      await u.setViewportSize({ width: 1280, height: 900 });
      await bCs.scrollIntoViewIfNeeded();
      await el.captura('mens-scenaris-etapes-ample');
      // Menú lateral: grupos cerrados salvo el de la pantalla actual, con su color; Consòla no está (no es dirección).
      const nav = u.getByRole('navigation', { name: 'Menú principal' });
      if ((await nav.getByRole('button', { name: 'Es mies classes' }).getAttribute('aria-expanded')) !== 'true') throw new Error('grupo actual cerrado');
      if ((await nav.getByRole('button', { name: 'Seguiment' }).getAttribute('aria-expanded')) !== 'false') throw new Error('grupo no actual abierto');
      if (await nav.getByRole('button', { name: 'Consòla' }).count()) throw new Error('Consòla para el profesorado');
      await el.captura('menu-grops-ample');
      await u.setViewportSize({ width: 390, height: 844 });
      sinErrores(el, 'elna');
      // La dirección: una sola entrada «Consòla» (abre «Seccions»), «Distribucion Scenaris» y grupos de color.
      await d.goto(BASE);
      await inici(d);
      await d.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Mès' }).click();
      const navD = d.getByRole('navigation', { name: 'Menú principal' });
      await navD.getByRole('button', { name: 'Distribucion Scenaris', exact: true }).waitFor();
      if (await navD.getByRole('button', { name: 'Torns', exact: true }).count()) throw new Error('secciones de la consòla en el menú');
      await dir.captura('menu-mes-grops');
      await navD.getByRole('button', { name: 'Consòla', exact: true }).click();
      await d.getByRole('list', { name: 'Seccions dera consòla' }).waitFor();
      sinErrores(dir, 'direccio');
    });
    await paso('web del alumnado · turno nuevo sin filtros abierto → el alumno entra y ve los escenarios', async () => {
      let s = await estado(d);
      for (const t of s.turnos.filter(x => x.abierto)) {
        if (!(await post(d, `/api/direccio/torns/${t.id}/alumnat`, { obert: false })).ok()) throw new Error('cerrar');
      }
      const r = await post(d, '/api/direccio/torns', { trimestreId: 't3' });
      if (!r.ok()) throw new Error(`torn ${r.status()}`);
      const torn = (await r.json()).torn;
      if (torn.niveles.length || torn.escenarios.length) throw new Error('turno con filtros');
      const g = await abrir(browser, 'alumnat-g', { permitidos: [/status of 4\d\d/] });
      ctxs.push(g);
      await g.page.goto(`${BASE}/alumnat`);
      await g.page.getByRole('heading', { name: 'Era web ei barrada' }).waitFor();
      await d.goto(BASE);
      await inici(d);
      await menuMes(d, 'Torns');
      await d.getByRole('group', { name: `3au trimèstre · ${torn.nombre}: estat` }).getByRole('button', { name: 'Dubèrt' }).click();
      await aviso(d, /Torn dubèrt/);
      // La página del alumno, abierta antes, se abre sola (sin recargar).
      await g.page.getByLabel('Er usatgèr').waitFor({ timeout: 40_000 });
      s = await estado(d);
      const al = s.alumnos.find(a => ['4au', '5au', '6au'].includes(s.clases.find(c => c.id === a.claseId)?.nivel) && a.usuario && a.claseId !== 'c-4b');
      await g.page.getByLabel('Er usatgèr').fill(al.usuario);
      await g.page.getByRole('button', { name: 'Entrar' }).click();
      await g.page.getByRole('heading', { name: /Bon dia/ }).waitFor();
      const tarjetas = g.page.getByRole('main').locator('button[aria-pressed]');
      await tarjetas.first().waitFor();
      if ((await tarjetas.count()) < 3) throw new Error('sin escenarios');
      await g.captura('torn-nau-sense-filtres');
      if (!(await post(d, `/api/direccio/torns/${torn.id}/alumnat`, { obert: false })).ok()) throw new Error('cerrar');
      sinErrores(g, 'alumnat-g');
    });
    await paso('«Es mèns scenaris» solo los suyos; «Per hèr» y la campana sin turnos cerrados; menú nuevo', async () => {
      // Todos los turnos cerrados (el paso anterior cerró el suyo).
      let s = await estado(d);
      for (const x of s.turnos.filter(y => y.abierto)) await post(d, `/api/direccio/torns/${x.id}/alumnat`, { obert: false });
      await t.goto(BASE);
      await inici(t);
      const st = await estado(t);
      const yoId = 'd-t4a';
      const mios = st.escenarios.filter(e => Object.values(e.responsables).flat().includes(yoId) || st.participaciones.some(p => p.escenarioId === e.id && p.responsables.includes(yoId)));
      const ajenos = st.escenarios.filter(e => !mios.includes(e));
      await menuMes(t, 'Es mèns scenaris');
      await t.getByRole('heading', { name: 'Es mèns scenaris' }).waitFor();
      // Cada escenario mío sale (con alumnos, como grupo del ciclo; sin alumnos, en la línea «Sense alumnes»); los ajenos, no.
      for (const e of mios) await t.getByRole('main').getByText(e.nombre, { exact: false }).first().waitFor();
      for (const e of ajenos) if (await t.getByRole('main').getByRole('group', { name: new RegExp(`^${e.nombre} · `) }).count() || await t.getByTestId('sense-alumnes').filter({ hasText: e.nombre }).count()) throw new Error(`ajeno: ${e.nombre}`);
      // La dirección: tampoco ve los de otros en «Es mèns scenaris».
      await d.goto(BASE);
      await inici(d);
      await menuMes(d, 'Es mèns scenaris');
      await d.getByRole('heading', { name: 'Es mèns scenaris' }).waitFor();
      const sd = await estado(d);
      const ajenosDir = sd.escenarios.filter(e => !Object.values(e.responsables).flat().includes('d-admin') && !sd.participaciones.some(p => p.escenarioId === e.id && p.responsables.includes('d-admin')));
      for (const e of ajenosDir) if (await d.getByRole('main').getByRole('group', { name: new RegExp(`^${e.nombre} · `) }).count() || await d.getByTestId('sense-alumnes').filter({ hasText: e.nombre }).count()) throw new Error(`dirección ve ajeno: ${e.nombre}`);
      // Turnos cerrados: ninguna tarea de elección en «Ara», «Per hèr» ni en la campana.
      await t.goto(BASE);
      await inici(t);
      const veirTotes = t.getByRole('button', { name: /^Veir totes/ });
      if (await veirTotes.count()) await veirTotes.click();
      if (await t.getByRole('main').getByText(/sense scenari$/).count()) throw new Error('tarea de elección con los turnos cerrados');
      await t.getByRole('button', { name: /^Avisos/ }).click();
      const lista = t.getByRole('dialog', { name: 'Avisos' });
      await lista.waitFor();
      if (await lista.getByText(/sense scenari$/).count()) throw new Error('aviso de elección con los turnos cerrados');
      await tutor.captura('avisos');
      await t.keyboard.press('Escape');
      if (await t.getByTestId('avisos-naui').count()) throw new Error('avisos sin marcar como vistos');
      // Se abre un turno → aparece la tarea (y el aviso nuevo) y lleva a «Assignar scenaris».
      s = await estado(d);
      const t3 = s.turnos.find(x => x.trimestreId === 't3' && x.numero === 2) ?? s.turnos.find(x => x.trimestreId === 't3');
      if (!(await post(d, `/api/direccio/torns/${t3.id}/alumnat`, { obert: true })).ok()) throw new Error('abrir');
      await t.reload();
      await inici(t);
      await t.getByTestId('avisos-naui').waitFor();
      await t.getByRole('button', { name: /^Avisos/ }).click();
      await lista.getByText(/sense scenari$/).first().click();
      await t.getByRole('heading', { name: 'Eleccions' }).waitFor();
      if (!(await post(d, `/api/direccio/torns/${t3.id}/alumnat`, { obert: false })).ok()) throw new Error('cerrar');
      // Menú: «Avaloracion» (Avalorar, Informes), «Es mies classes» (Tutoria, Es mèns scenaris); «Assignar scenaris», solo en «+».
      await t.setViewportSize({ width: 1280, height: 800 });
      const menu = t.getByRole('navigation', { name: 'Menú principal' });
      await menu.getByRole('button', { name: 'Avaloracion' }).waitFor();
      if (await menu.getByRole('button', { name: 'Assignar scenaris' }).count()) throw new Error('«Assignar scenaris» sigue en el menú');
      await tutor.captura('menu-ample');
      await t.getByRole('button', { name: /^Avisos/ }).click();
      await tutor.captura('avisos-ample');
      await t.keyboard.press('Escape');
      await t.setViewportSize({ width: 390, height: 844 });
      await t.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Mès' }).click();
      await tutor.captura('menu-mes');
      await t.getByRole('button', { name: 'Barrar eth menú' }).click();
      sinErrores(tutor, 'tutor');
    });
    await paso('O/Q · avisos: sin «Web dubèrta» ni enlaces; la tarea de elección abre clase y turno; borrar uno y «Esborrar totes» (servidor)', async () => {
      let s = await estado(d);
      const t3 = s.turnos.find(x => x.trimestreId === 't3' && x.numero === 1);
      if (!(await post(d, `/api/direccio/torns/${t3.id}/alumnat`, { obert: true })).ok()) throw new Error('abrir');
      // Dirección: con la web abierta, ni «Web der alumnat dubèrta» ni «eleccions sense avaloracion» en la campana.
      await d.goto(BASE);
      await inici(d);
      await d.getByRole('button', { name: /^Avisos/ }).click();
      const ld = d.getByRole('dialog', { name: 'Avisos' });
      await ld.waitFor();
      if (await ld.getByText(/Web der alumnat dubèrta|sense avaloracion/).count()) throw new Error('aviso informativo en la campana');
      await d.keyboard.press('Escape');
      // Tutora: «N alumne(s) sense scenari» → Eleccions con su clase y ESE turno.
      await t.goto(BASE);
      await inici(t);
      await t.getByRole('button', { name: /^Avisos/ }).click();
      const lt = t.getByRole('dialog', { name: 'Avisos' });
      const tarea = lt.locator('li', { hasText: /sense scenari/ }).first();
      const desc = await tarea.textContent();
      await tarea.getByRole('button').first().click();
      await t.getByRole('heading', { name: 'Eleccions' }).waitFor();
      const pulsado = (await t.getByRole('group', { name: 'Torn' }).locator('button[aria-pressed=true]').textContent()) ?? '';
      if (!pulsado.includes(t3.nombre) || !/3au trim/.test(await t.getByRole('group', { name: 'Trimèstre' }).locator('[aria-pressed=true], [aria-checked=true]').first().textContent())) throw new Error(`turno ${pulsado} · ${desc}`);
      if (!(await post(d, `/api/direccio/torns/${t3.id}/alumnat`, { obert: false })).ok()) throw new Error('cerrar');
      // Borrar un aviso: desaparece y no vuelve al recargar (servidor).
      await t.goto(BASE);
      await inici(t);
      await t.getByRole('button', { name: /^Avisos/ }).click();
      const antes = await lt.getByRole('listitem').count();
      if (!antes) throw new Error('sin avisos que borrar');
      const primero = (await lt.getByRole('listitem').first().getByRole('button').first().textContent()).trim();
      await lt.getByRole('button', { name: /^Esborrar er avís: / }).first().click();
      await t.waitForFunction(n => document.querySelectorAll('[aria-label="Lista d’avisos"] > li').length === n, antes - 1);
      await tutor.captura('avisos-borrar-un');
      await t.waitForTimeout(500);
      await t.reload();
      await inici(t);
      await t.getByRole('button', { name: /^Avisos/ }).click();
      if ((await lt.getByRole('listitem').count()) !== antes - 1) throw new Error(`vuelve el aviso «${primero}»`);
      await lt.getByRole('button', { name: 'Esborrar totes' }).click();
      await lt.getByText('Arren entà ara: non i a avisos.').waitFor();
      await tutor.captura('avisos-borrats');
      await t.waitForTimeout(500);
      await t.reload();
      await inici(t);
      if (await t.getByTestId('avisos-naui').count()) throw new Error('insignia con avisos borrados');
      await t.getByRole('button', { name: /^Avisos/ }).click();
      await lt.getByText('Arren entà ara: non i a avisos.').waitFor();
      await t.keyboard.press('Escape');
      s = await estado(t);
      if ((s.avisosDescartados ?? []).length < antes) throw new Error('no guardado en el servidor');
      sinErrores(tutor, 'tutor');
      sinErrores(dir, 'direccio');
    });
    await paso('revisión · cada entrada del menú, el «+» y cada tarea de «Per hèr» llevan a su pantalla (administración y tutora)', async () => {
      for (const [w, pg] of [[dir, d], [tutor, t]]) {
        await pg.goto(BASE);
        await inici(pg);
        await pg.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Mès' }).click();
        const menu = pg.getByRole('navigation', { name: 'Menú principal' });
        await abrirGrupos(menu);
        const botones = menu.getByRole('button');
        const nombres = [];
        for (let i = 0; i < await botones.count(); i++) {
          if ((await botones.nth(i).getAttribute('aria-expanded')) === null) nombres.push((await botones.nth(i).textContent()).trim());
        }
        await pg.getByRole('button', { name: 'Barrar eth menú' }).click();
        for (const n of nombres) {
          await menuMes(pg, n);
          await pg.locator('main h1').first().waitFor();
          if (await pg.getByText(/Non ès tutor de cap de classa/).count() && n === 'Tutoria') throw new Error('Tutoria sin clase');
        }
        await pg.locator('header').getByRole('button', { name: 'Assignar scenaris' }).click();
        await pg.getByRole('heading', { name: 'Eleccions' }).waitFor();
        await pg.goto(BASE);
        await inici(pg);
        const tareas = pg.locator('main section:has(h2:text("Per hèr")) li button');
        for (let i = 0; i < Math.min(await tareas.count(), 4); i++) {
          await pg.goto(BASE);
          await inici(pg);
          await tareas.nth(i).click();
          await pg.locator('main h1').first().waitFor();
        }
        sinErrores(w, w === dir ? 'direccio' : 'tutor');
      }
      // La administración sin nada que evaluar pero con tareas: «Ara» no dice «As tot al dia!».
      await d.goto(BASE);
      await inici(d);
      const ara = d.getByRole('region', { name: 'Ara' });
      if ((await d.locator('main section:has(h2:text("Per hèr")) li').count()) && (await ara.getByText('As tot al dia!').count())) throw new Error('«tot al dia» con tareas');
    });
    await paso('«Per hèr» de la dirección sin tareas de administración; están en «Pendents dera consòla»', async () => {
      let s = await estado(d);
      const t3 = s.turnos.find(x => x.trimestreId === 't3' && x.numero === 2) ?? s.turnos.find(x => x.trimestreId === 't3');
      if (!(await post(d, `/api/direccio/torns/${t3.id}/alumnat`, { obert: true })).ok()) throw new Error('abrir');
      try {
        s = await estado(d);
        // Solo puede tener tareas de elección de su tutoría (si la tiene); las demás clases, en la Consòla.
        const suyas = s.clases.filter(c => c.tutorId === 'd-admin').map(c => c.nombre);
        const ajenas = (textos) => textos.filter(x => /sense scenari/.test(x) && !suyas.some(n => x.includes(` ${n} `)));
        await d.goto(BASE);
        await inici(d);
        const vt = d.getByRole('button', { name: /^Veir totes/ });
        if (await vt.count()) await vt.click();
        const centro = d.getByTestId('inici-centre');
        await centro.getByRole('button', { name: /Informes deth centre/ }).waitFor();
        await centro.getByRole('button', { name: /Assignar scenaris/ }).waitFor();
        if (await t.getByTestId('inici-centre').count()) throw new Error('resumen del centro visible para una tutora');
        const perHer = await d.locator('main section:has(h2:text("Per hèr")) li').allInnerTexts();
        if (ajenas(perHer).length) throw new Error(`tarea de elección de otras clases en «Per hèr» de la dirección: ${ajenas(perHer).join(' | ')}`);
        if (!suyas.length && await d.getByRole('main').getByText(/^Revisar \d+ informes?$/).count()) throw new Error('informes de otras tutorías en «Per hèr» de la dirección');
        await d.getByRole('button', { name: /^Avisos/ }).click();
        const lista = d.getByRole('dialog', { name: 'Avisos' });
        await lista.waitFor();
        const avisos = await lista.locator('li').allInnerTexts();
        if (ajenas(avisos).length) throw new Error(`aviso de elección de otras clases para la dirección: ${ajenas(avisos).join(' | ')}`);
        await d.keyboard.press('Escape');
        await d.evaluate(() => { try { localStorage.removeItem('scenaris.consola.pendents'); } catch { /* */ } });
        await menuMes(d, 'Consòla');
        const pend = d.getByTestId('pendents-consola');
        await pend.getByRole('heading', { name: /Pendents dera consòla/ }).waitFor();
        // Carpeta cerrada por defecto: total y resumen, sin la lista.
        const carpeta = pend.getByRole('button', { name: /Pendents dera consòla/ });
        if ((await carpeta.getAttribute('aria-expanded')) !== 'false') throw new Error('carpeta abierta por defecto');
        if (await pend.locator('li').count()) throw new Error('avisos visibles con la carpeta cerrada');
        const p = await estado(d);
        const abiertos = p.turnos.filter(x => x.abierto && !p.trimestres.find(y => y.id === x.trimestreId)?.cerrado);
        let esperado = 0;
        for (const c of p.clases) for (const x of abiertos) {
          if (p.alumnos.some(a => a.claseId === c.id && !p.elecciones.some(e => e.alumnoId === a.id && e.trimestreId === x.trimestreId && e.turno === x.numero))) esperado++;
        }
        if (p.documentos.some(x => x.estado === 'Entà revisar')) esperado++;
        const total = Number(await pend.getByTestId('pendents-consola-total').textContent());
        if (total !== esperado) throw new Error(`total ${total} ≠ ${esperado}`);
        await pend.getByText(/classes? damb alumnes sense scenari/).waitFor();
        await d.setViewportSize({ width: 1180, height: 820 });
        await dir.captura('consola-pendents-barrat');
        await carpeta.click();
        await pend.getByRole('list', { name: 'Alumnes sense scenari' }).waitFor();
        if ((await pend.locator('li').count()) !== total) throw new Error('la carpeta abierta no enseña todos los avisos');
        await dir.captura('consola-pendents-dubèrt');
        // Abierta se recuerda en el aparato.
        await d.setViewportSize({ width: 390, height: 844 });
        await d.goto(BASE);
        await inici(d);
        await menuMes(d, 'Consòla');
        await pend.getByRole('list', { name: 'Alumnes sense scenari' }).waitFor();
        await pend.locator('li', { hasText: /sense scenari/ }).first().getByRole('button').click();
        await d.getByRole('heading', { name: 'Eleccions' }).waitFor();
        await d.evaluate(() => { try { localStorage.removeItem('scenaris.consola.pendents'); } catch { /* */ } });
      } finally {
        await d.setViewportSize({ width: 390, height: 844 });
        await post(d, `/api/direccio/torns/${t3.id}/alumnat`, { obert: false });
      }
    });
    await paso('tutora: aviso «N alumnes de <su clase> sense scenari» en «Per hèr» (aunque «Ara» diga lo mismo), con la cifra de la lista', async () => {
      let s = await estado(d);
      const t3 = s.turnos.find(x => x.trimestreId === 't3' && x.numero === 2) ?? s.turnos.find(x => x.trimestreId === 't3');
      if (!(await post(d, `/api/direccio/torns/${t3.id}/alumnat`, { obert: true })).ok()) throw new Error('abrir');
      try {
        s = await estado(t);
        const mias = s.clases.filter(c => c.tutorId === 'd-t4a'); // aura.demo
        const sin = c => s.alumnos.filter(a => a.claseId === c.id && !s.elecciones.some(e => e.alumnoId === a.id && e.trimestreId === t3.trimestreId && e.turno === t3.numero)).length;
        const clase = mias.find(c => sin(c) > 0);
        if (!clase) throw new Error('la tutora no tiene alumnos sin escenario');
        const n = sin(clase);
        await t.goto(BASE);
        await inici(t);
        const vt = t.getByRole('button', { name: /^Veir totes/ });
        if (await vt.count()) await vt.click();
        const perHer = t.locator('main section:has(h2:text("Per hèr"))');
        const tarea = perHer.locator('li', { hasText: `${n} ${n === 1 ? 'alumne' : 'alumnes'} de ${clase.nombre} sense scenari` }).filter({ hasText: t3.nombre });
        await tarea.first().waitFor();
        await t.setViewportSize({ width: 1180, height: 820 });
        await tutor.captura('per-her-sense-scenari');
        await t.setViewportSize({ width: 390, height: 844 });
        // Ninguna de otras clases.
        for (const x of await perHer.locator('li', { hasText: /sense scenari/ }).allInnerTexts()) {
          if (!mias.some(c => x.includes(` ${c.nombre} `))) throw new Error(`aviso de otra clase: ${x}`);
        }
        await tarea.first().getByRole('button').click();
        await t.getByRole('heading', { name: 'Eleccions' }).waitFor();
        await t.getByRole('button', { name: new RegExp(`Enregistrar ${n} pendents?$`) }).waitFor();
        sinErrores(tutor, 'tutor');
      } finally {
        await t.setViewportSize({ width: 390, height: 844 });
        await post(d, `/api/direccio/torns/${t3.id}/alumnat`, { obert: false });
      }
    });
    await paso('Informes: cada tutor solo los de su clase (sin selector); la Consòla, los del centro por etapa sin solaparse (390 px)', async () => {
      const s = await estado(d);
      // Tutora de una sola clase: sin selector de clase, solo su alumnado.
      await t.goto(BASE);
      await inici(t);
      await menuMes(t, 'Informes');
      const lista = t.getByRole('list', { name: 'Informes dera classa' });
      await lista.waitFor();
      const mias = s.clases.filter(c => c.tutorId === 'd-t4a').map(c => c.id);
      const n = s.alumnos.filter(a => mias.includes(a.claseId)).length;
      if ((await lista.locator('li').count()) !== n) throw new Error(`tutora: ${await lista.locator('li').count()} informes ≠ ${n}`);
      if (await t.getByRole('main').getByRole('group').filter({ hasText: /(au|èr|I\d) [A-D]/ }).count()) throw new Error('selector de clase con una sola tutoría');
      // Estadísticas por clase ARRIBA (antes del trimestre y la lista) y visibles sin desplazar a 390 × 844.
      const estad = t.getByRole('region', { name: 'Estadistiques per classa' });
      const tutoriaEst = estad.getByRole('button', { name: /^Estadistiques de 4au A:/ });
      await tutoriaEst.waitFor();
      const [yEst, yLista] = [await tutoriaEst.boundingBox(), await lista.boundingBox()];
      if (!(yEst.y + yEst.height <= yLista.y)) throw new Error('las estadísticas no están encima de la lista');
      if (yEst.y + yEst.height > 844) throw new Error(`estadísticas fuera de la pantalla (y=${yEst.y})`);
      await tutor.captura('informes-tutoria');
      await tutoriaEst.click();
      await t.getByRole('heading', { name: 'Estadistiques · 4au A' }).waitFor();
      // Dirección sin tutoría: ningún informe aquí; enlace a la Consòla.
      await d.goto(BASE);
      await inici(d);
      await menuMes(d, 'Informes');
      await d.getByText(/Non ès tutor de cap de classa/).waitFor();
      if (await d.getByRole('list', { name: 'Informes dera classa' }).count()) throw new Error('la dirección ve informes de clases ajenas en Informes');
      await d.getByRole('button', { name: 'Informes deth centre' }).click();
      await d.getByRole('heading', { name: 'Informes deth centre' }).waitFor();
      // Selector por etapa: cada clase en una línea (nada partido ni solapado) y sin desbordar a 390 px.
      const grupo = d.getByRole('group', { name: 'Classa' });
      const botones = grupo.getByRole('button');
      const conAlumnos = s.clases.filter(c => s.alumnos.some(a => a.claseId === c.id));
      if ((await botones.count()) !== conAlumnos.length) throw new Error(`clases ${await botones.count()} ≠ ${conAlumnos.length}`);
      const partidas = await grupo.evaluate(g => [...g.querySelectorAll('button > span:first-child')].filter(x => x.getClientRects().length > 1 || x.getBoundingClientRect().height > 26).map(x => x.textContent));
      if (partidas.length) throw new Error(`etiquetas partidas: ${partidas.join(', ')}`);
      const solapes = await grupo.evaluate(g => {
        const r = [...g.querySelectorAll('button')].map(b => b.getBoundingClientRect());
        return r.some((a, i) => r.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
      });
      if (solapes) throw new Error('botones de clase solapados');
      await dir.captura('consola-informes-centre', true);
      const otra = conAlumnos.at(-1);
      await grupo.getByRole('button', { name: new RegExp(`^${otra.nombre}:`) }).click();
      const lc = d.getByRole('list', { name: 'Informes dera classa' });
      await d.waitForFunction(([nom]) => [...document.querySelectorAll('main h2')].some(h => h.textContent === nom), [otra.nombre]);
      if ((await lc.locator('li').count()) !== s.alumnos.filter(a => a.claseId === otra.id).length) throw new Error('lista de la clase elegida');
      // Los segmentados con muchas opciones no parten etiquetas (causa del solapamiento en «Informes»).
      const seg = await d.evaluate(() => [...document.querySelectorAll('[role=group] > button')].filter(b => b.getBoundingClientRect().height > 60).map(b => b.textContent));
      if (seg.length) throw new Error(`segmentado partido: ${seg.join(', ')}`);
      sinErrores(dir, 'direccio');
      sinErrores(tutor, 'tutor');
    });
    await paso('classes · cada grupo enseña cuántos alumnos tiene', async () => {
      await d.goto(BASE);
      await inici(d);
      await d.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Classes' }).click();
      await d.getByRole('heading', { name: 'Classes', exact: true }).waitFor();
      const s = await estado(d);
      const n4a = s.alumnos.filter(x => x.claseId === 'c-4a').length;
      await d.getByRole('button', { name: new RegExp(`^4au A · ${n4a} alumnes`) }).waitFor();
      await d.getByRole('button', { name: /^6au B · 0 alumnes/ }).waitFor();
      await dir.captura('classes-alumnes-per-grop', true);
      await d.setViewportSize({ width: 1280, height: 800 });
      await dir.captura('classes-alumnes-per-grop-ample', true);
      await d.setViewportSize({ width: 390, height: 844 });
      sinErrores(dir, 'direccio');
    });

    await paso('Distribucion Scenaris · pestañas por ciclo: el docente solo ve los suyos (también en la API); la dirección, todos', async () => {
      // Dàrius (d-m1) deja Infantila y Cicle iniciau: solo le queda Cicle superior (Laboratòri, Robòtica y la tutoría de 5au B).
      for (const esc of ['e-labo', 'e-robot']) for (const etapa of ['Infantila', 'Cicle iniciau']) {
        if (!(await post(d, `/api/direccio/escenaris/${esc}/responsables`, { etapa, docents: ['d-m2'] })).ok()) throw new Error('responsables');
      }
      await m.setViewportSize({ width: 390, height: 844 });
      await d.setViewportSize({ width: 390, height: 844 });
      await m.goto(BASE);
      await inici(m);
      const sm = await estado(m);
      const deOtro = sm.alumnos.filter(a => !['4au', '5au', '6au'].includes(sm.clases.find(c => c.id === a.claseId)?.nivel));
      if (deOtro.length) throw new Error(`alumnado de otros ciclos enviado: ${deOtro.length}`);
      if (sm.escenarios.some(e => Object.keys(e.responsables).some(k => k !== 'Cicle superior'))) throw new Error('responsables de otros ciclos enviados');
      await menuMes(m, 'Distribucion Scenaris');
      const tabs = m.getByRole('tablist', { name: 'Cicles' }).getByRole('tab');
      const nombres = await tabs.allTextContents();
      if (nombres.join() !== 'Cicle superior') throw new Error(`pestañas del docente: ${nombres}`);
      if ((await m.getByRole('tab', { name: 'Cicle superior' }).getAttribute('aria-selected')) !== 'true') throw new Error('pestaña por defecto');
      await m.getByRole('main').getByRole('region', { name: 'Cicle superior', exact: true }).waitFor();
      await dar.captura('distribucion-cicle-docent');
      await m.setViewportSize({ width: 1280, height: 900 });
      await dar.captura('distribucion-cicle-docent-ample');
      // «Es mèns scenaris» y «Avalorar» por ciclo (capturas a 390 y 1280).
      await m.setViewportSize({ width: 390, height: 844 });
      await menuMes(m, 'Es mèns scenaris');
      await m.getByRole('main').locator('section[aria-label]').first().waitFor();
      await dar.captura('mens-scenaris-cicles');
      await m.setViewportSize({ width: 1280, height: 900 });
      await dar.captura('mens-scenaris-cicles-ample');
      await m.setViewportSize({ width: 390, height: 844 });
      await m.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Avalorar' }).click();
      await m.getByRole('main').locator('section.ciclo').first().waitFor();
      await dar.captura('avalorar-cicles');
      await m.setViewportSize({ width: 1280, height: 900 });
      await dar.captura('avalorar-cicles-ample');
      await m.setViewportSize({ width: 390, height: 844 });
      sinErrores(dar, 'darius');
      // La dirección: las tres pestañas en orden de escuela, con su color; la elegida se recuerda en el dispositivo.
      await d.goto(BASE);
      await inici(d);
      await menuMes(d, 'Distribucion Scenaris');
      const td = await d.getByRole('tablist', { name: 'Cicles' }).getByRole('tab').allTextContents();
      if (td.join() !== 'Infantila,Cicle iniciau,Cicle superior') throw new Error(`pestañas de la dirección: ${td}`);
      await d.getByRole('tab', { name: 'Cicle iniciau' }).click();
      await d.reload();
      await inici(d);
      await menuMes(d, 'Distribucion Scenaris');
      if ((await d.getByRole('tab', { name: 'Cicle iniciau' }).getAttribute('aria-selected')) !== 'true') throw new Error('pestaña no recordada');
      await d.getByRole('tab', { name: 'Cicle superior' }).click();
      await d.getByRole('group', { name: 'Trimèstre' }).getByRole('button', { name: /^3au trim/ }).click();
      await dir.captura('distribucion-cicles-direccio');
      await d.setViewportSize({ width: 1280, height: 900 });
      await dir.captura('distribucion-cicles-direccio-ample');
      await d.setViewportSize({ width: 390, height: 844 });
      // Consòla › Torns: los tres estados por turno (solo la administración).
      await menuMes(d, 'Torns');
      await d.getByRole('group', { name: '3au trimèstre · Torn 1: estat' }).waitFor();
      await dir.captura('consola-torns');
      await d.setViewportSize({ width: 1280, height: 900 });
      await dir.captura('consola-torns-ample');
      await d.setViewportSize({ width: 390, height: 844 });
      sinErrores(dir, 'direccio');
    });
    await paso('actualizacion · version.json sin caché y 409 VERSION para una app vieja (también al entrar)', async () => {
      const v = await fetch(`${BASE}/version.json`);
      if (!/no-cache/.test(v.headers.get('cache-control') || '')) throw new Error(`version.json: Cache-Control ${v.headers.get('cache-control')}`);
      versioActual = (await v.json()).versio;
      const r = await fetch(`${BASE}/api/acceso/entrar`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Scenaris': '1', Origin: BASE, 'X-Version': VELLA },
        body: JSON.stringify({ usuari: 'elna.demo', pin: PIN }),
      });
      const d = await r.json();
      if (r.status !== 409 || d.error !== 'VERSION' || d.versio !== versioActual || r.headers.get('set-cookie')) throw new Error(`entrar con versión vieja: ${r.status} ${JSON.stringify(d)}`);
    });
    await paso('actualizacion · rúbrica en una app vieja: la nota → 409 VERSION, pantalla con aviso de cambios perdidos', async () => {
      const primera = u.waitForRequest(r => r.url().includes('/api/'));
      await entrar(u, 'elna.demo');
      if ((await primera).headers()['x-version'] !== versioActual) throw new Error('X-Version de la app');
      await inici(u);
      await u.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Avalorar' }).click();
      await u.getByRole('group', { name: 'Mòde d’avalorar' }).getByRole('button', { name: /Per alumne/ }).click();
      await u.getByRole('main').locator('li', { hasText: '1èr trim.' }).getByRole('button', { name: /^Avalorar / }).first().click();
      await u.getByTestId('barra-rubrica').waitFor();
      await u.route('**/api/**', r => r.continue({ headers: { ...r.request().headers(), 'x-version': VELLA } }));
      const resp = u.waitForResponse(r => /\/notes$/.test(r.url()) && r.request().method() === 'POST');
      const grupo = u.getByRole('group', { name: /^Indicador / }).first();
      const libre = grupo.locator('button[aria-pressed="false"]', { hasText: /^[1-4]$/ }).first();
      await libre.click();
      const r = await resp;
      if (r.status() !== 409 || (await r.json()).error !== 'VERSION') throw new Error(`nota con versión vieja: ${r.status()}`);
      await u.getByRole('alertdialog', { name: 'Ia ua version naua' }).waitFor();
      await pantallaAct().getByTestId('actualizacion-sin-sauvar').waitFor();
      if (await u.locator('[role=status]').filter({ hasText: /cambiat|Error/ }).count()) throw new Error('aviso de error con la pantalla');
      await act.captura('rubrica-app-vielha');
      await u.unroute('**/api/**');
      await pantallaAct().getByRole('button', { name: 'Actualizar ara' }).click();
      await alDia();
    });
    await paso('actualizacion · texto del 2.º trimestre sin sauvar + despliegue nuevo: aviso, «Actualizant…» y al día', async () => {
      const s = await estado(u);
      const p = s.participaciones.find(x => x.trimestreId === 't2' && x.responsables.includes('d-m2') && x.estado !== 'Acabada' && x.estado !== 'ABSENT'
        && s.documentos.find(dd => dd.alumnoId === x.alumnoId && dd.trimestreId === 't2')?.estado !== 'Validat');
      if (!p) throw new Error('sin texto del 2.º trimestre abierto');
      const nom = s.alumnos.find(a => a.id === p.alumnoId).nombre;
      await u.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Classes' }).click();
      await u.getByRole('main').getByLabel('Cercar un alumne…').fill(nom.split(' ')[0]);
      await u.getByRole('main').locator('ul li button', { hasText: nom }).first().click();
      await u.getByRole('group', { name: 'Trimèstre' }).getByRole('button', { name: /^2au/ }).click();
      await u.getByRole('list', { name: 'Scenaris deth trimèstre' }).getByRole('button', { name: new RegExp(`Torn ${p.turno}`) }).click();
      const area = u.getByLabel('Tèxte compartit', { exact: true });
      await area.waitFor();
      await area.fill(`${await area.inputValue()} Tèxte sense sauvar (prova).`);
      await u.route('**/version.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ versio: '2099.01.01-000000' }) }));
      await u.waitForTimeout(5200);
      await u.evaluate(() => window.dispatchEvent(new Event('focus')));
      await u.getByRole('alertdialog', { name: 'Ia ua version naua' }).waitFor();
      await pantallaAct().getByTestId('actualizacion-sin-sauvar').waitFor();
      await act.captura('text-version-naua');
      await pantallaAct().getByRole('button', { name: 'Actualizar ara' }).click();
      await u.getByRole('alertdialog', { name: 'Actualizant…' }).waitFor({ timeout: 15000 });
      await act.captura('actualizant');
      await u.unroute('**/version.json*');
      await alDia();
      sinErrores(act, 'actualizacion');
    });

    // ---------------------------------------------------------------- Trimestre barrat
    await paso('trimestre barrat · la consola lista lo pendiente; barrado: candado, «Barrat» y «sonque consulta» en todas partes', async () => {
      await d.setViewportSize({ width: 390, height: 844 });
      await d.goto(BASE);
      await inici(d);
      await menuMes(d, 'Trimèstres');
      await d.getByTestId('trimestre-t1').getByRole('button', { name: /Barrar/ }).click();
      const dlg = d.getByRole('dialog', { name: /^Barrar eth 1èr trimèstre/ });
      const pend = dlg.getByTestId('pendents-barrar');
      await pend.waitFor();
      if (!await pend.getByRole('region', { name: 'Avaloracions non acabades' }).count()) throw new Error('sin evaluaciones pendientes por grupo');
      if (!/Torn \d/.test(await pend.textContent())) throw new Error('pendientes sin grupo');
      await dir.captura('barrar-pendents');
      await d.setViewportSize({ width: 1280, height: 800 });
      await dir.captura('barrar-pendents-ample');
      await dlg.locator('button', { hasText: /^Barrar$/ }).click();
      const fila = d.getByTestId('trimestre-t1');
      await fila.getByText(/^Barrat eth \d\d\/\d\d\/\d{4} per /).waitFor();
      await dir.captura('trimestres-barrat-ample');
      await d.setViewportSize({ width: 390, height: 844 });
      await dir.captura('trimestres-barrat');
      const s = await estado(d);
      const t1 = s.trimestres.find(x => x.id === 't1');
      if (!t1.cerrado || !t1.cerradoAt || !t1.cerradoPor) throw new Error(`trimestre sin fecha/autor: ${JSON.stringify(t1)}`);
      await d.getByRole('button', { name: 'Seguiment generau' }).click();
      await d.getByRole('group', { name: 'Trimèstre' }).getByRole('button', { name: /^1èr trimèstre \(barrat\)/ }).click();
      await d.getByTestId('trimestre-barrat').waitFor();
      await dir.captura('seguiment-barrat');
      sinErrores(dir, 'direccio');

      // La tutora: selectores con candado y la banda en cada pantalla del trimestre.
      const b = await abrir(browser, 'barrat', { permitidos: [/status of 4\d\d/] });
      ctxs.push(b);
      const bp = b.page;
      await entrar(bp, 'aura.demo');
      await inici(bp);
      const banda = async () => {
        const x = bp.getByTestId('trimestre-barrat');
        await x.waitFor();
        if (!/1èr trimèstre barrat · sonque consulta/.test(await x.textContent())) throw new Error('texto de la banda');
      };
      const elegirT1 = () => bp.getByRole('group', { name: 'Trimèstre' }).getByRole('button', { name: /^1èr trimèstre \(barrat\)/ }).click();
      await bp.getByRole('navigation', { name: 'Navegacion rapida' }).getByRole('button', { name: 'Classes' }).click();
      await bp.getByRole('button', { name: /^4au A · era mia tutoria/ }).click();
      await elegirT1();
      await banda();
      await b.captura('classa');
      await menuMes(bp, 'Es mèns scenaris');
      await elegirT1();
      await banda();
      await b.captura('mens-scenaris');
      await menuMes(bp, 'Distribucion Scenaris');
      await elegirT1();
      await banda();
      await b.captura('distribucion');
      await bp.setViewportSize({ width: 1280, height: 800 });
      await b.captura('distribucion-ample');
      await bp.setViewportSize({ width: 390, height: 844 });
      // Rúbrica y informe: sin notas editables ni botones de guardar.
      const sb = await estado(bp);
      const p = sb.participaciones.find(x => x.trimestreId === 't1' && x.estado !== 'ABSENT' && sb.alumnos.find(a => a.id === x.alumnoId)?.claseId === 'c-4a');
      const nom = sb.alumnos.find(a => a.id === p.alumnoId).nombre;
      await fichaDe(bp, nom, /^1èr/);
      await banda();
      await bp.getByRole('list', { name: 'Scenaris deth trimèstre' }).getByRole('button', { name: new RegExp(`Torn ${p.turno}`) }).click();
      await bp.getByTestId('barra-accion').getByText('Trimèstre barrat · sonque consulta.').waitFor();
      if (await bp.getByRole('button', { name: 'Barrar avaloracion' }).count()) throw new Error('«Barrar avaloracion» en trimestre barrat');
      const nota = bp.getByRole('group', { name: /^Indicador / }).first().getByRole('button', { name: '1', exact: true });
      if (await nota.count() && !await nota.isDisabled()) throw new Error('nota editable en trimestre barrat');
      await b.captura('rubrica');
      await bp.getByRole('button', { name: /^Informe deth/ }).click();
      await banda();
      if (await bp.getByRole('button', { name: /Validar er informe|^Ajustar / }).count()) throw new Error('informe editable en trimestre barrat');
      await b.captura('informe');
      await bp.setViewportSize({ width: 1280, height: 800 });
      await b.captura('informe-ample');
      sinErrores(b, 'barrat');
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
