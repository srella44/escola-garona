import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { esperaReintento, hayQueActualizar, idDeBuild, idValido, leerFicheroVersion, leerRegistro, TEXTOS, versionVisible } from '../src/index';
import { comprobarVersion, rechazoPorVersion, versionDesplegada } from '../src/servidor';
import { actualizadorInactivo, crearActualizador, type OpcionesActualizador } from '../src/navegador';
import { PantallaActualizacion } from '../src/react';
import { versionDeBuild } from '../src/vite';

describe('id de build', () => {
  it('fecha y hora UTC hasta el segundo, con el commit corto si se sabe', () => {
    const f = new Date('2026-12-01T15:30:12.345Z');
    expect(idDeBuild(f, 'ABCDEF1234567')).toBe('2026.12.01-153012-abcdef1');
    expect(idDeBuild(f)).toBe('2026.12.01-153012');
    expect(idDeBuild(f, '  ')).toBe('2026.12.01-153012');
    expect(versionVisible('2026.12.01-153012-abcdef1')).toBe('2026.12.01');
    expect(idValido(idDeBuild(f, 'abc'))).toBe(true);
    expect(idValido('con espacios')).toBe(false);
    expect(idValido('<script>')).toBe(false);
    expect(idValido('x'.repeat(65))).toBe(false);
  });

  it('cualquier versión distinta obliga (también volver atrás); nada o basura no', () => {
    expect(hayQueActualizar('2026.12.01-100000', '2026.12.02-100000')).toBe(true);
    expect(hayQueActualizar('2026.12.02-100000', '2026.12.01-100000')).toBe(true);
    expect(hayQueActualizar('a', 'a')).toBe(false);
    expect(hayQueActualizar('a', null)).toBe(false);
    expect(hayQueActualizar('a', 'b c')).toBe(false);
    expect(leerFicheroVersion({ versio: 'v1' })).toBe('v1');
    expect(leerFicheroVersion({ version: 'v1' })).toBeNull();
    expect(leerFicheroVersion(null)).toBeNull();
  });

  it('espera creciente entre reintentos, con tope de un minuto; registro anti-bucle robusto', () => {
    expect([1, 2, 3, 4, 5, 6, 10].map(esperaReintento)).toEqual([2000, 4000, 8000, 16000, 32000, 60000, 60000]);
    expect(leerRegistro(JSON.stringify({ objetivo: 'v2', intentos: 2, desde: 5 }))).toEqual({ objetivo: 'v2', intentos: 2, desde: 5 });
    expect(leerRegistro('{malo')).toBeNull();
    expect(leerRegistro(JSON.stringify({ objetivo: 'v2', intentos: 0, desde: 5 }))).toBeNull();
    expect(leerRegistro(null)).toBeNull();
  });
});

describe('servidor', () => {
  const estaticos = (versio: string | null, fallos = 0) => {
    let n = 0;
    return {
      llamadas: () => n,
      async fetch(r: Request | string) {
        n++;
        expect(new URL(typeof r === 'string' ? r : r.url).pathname).toBe('/version.json');
        if (n <= fallos) return new Response('no', { status: 500 });
        return versio === null ? new Response('no', { status: 404 }) : Response.json({ versio });
      },
    };
  };
  const req = (v?: string) => new Request('https://aee.example/api/x', { method: 'POST', headers: v === undefined ? {} : { 'X-Version': v } });

  it('lee /version.json del despliegue una sola vez por instancia; un fallo se reintenta', async () => {
    const e = estaticos('v2');
    expect(await versionDesplegada(e, 'https://aee.example/api/x')).toBe('v2');
    expect(await versionDesplegada(e, 'https://aee.example/api/y')).toBe('v2');
    expect(e.llamadas()).toBe(1);
    const f = estaticos('v3', 1);
    expect(await versionDesplegada(f, 'https://aee.example/')).toBeNull();
    expect(await versionDesplegada(f, 'https://aee.example/')).toBe('v3');
    expect(await versionDesplegada(undefined, 'https://aee.example/')).toBeNull();
  });

  it('409 VERSION solo si el cliente dice otra versión; sin cabecera o sin versión conocida, sigue', async () => {
    expect(rechazoPorVersion(req('v1'), 'v2')).toEqual({ error: 'VERSION', missatge: TEXTOS.servidor, versio: 'v2' });
    expect(rechazoPorVersion(req('v2'), 'v2')).toBeNull();
    expect(rechazoPorVersion(req(), 'v2')).toBeNull();
    expect(rechazoPorVersion(req('v1'), null)).toBeNull();
    const r = await comprobarVersion(req('v1'), estaticos('v2'));
    expect(r?.status).toBe(409);
    expect(await r?.json()).toMatchObject({ error: 'VERSION', versio: 'v2' });
    expect(await comprobarVersion(req('v2'), estaticos('v2'))).toBeNull();
    expect(await comprobarVersion(req(), estaticos('v2'))).toBeNull();
    expect(await comprobarVersion(req('v1'), estaticos(null))).toBeNull();
  });
});

/** Navegador falso: version.json, sessionStorage, eventos, temporizadores, SW y cachés. */
function montar(op: Omit<Partial<OpcionesActualizador>, 'almacen'> & { desplegada?: string; almacen?: Map<string, string> } = {}) {
  const { desplegada, almacen, ...resto } = op;
  const mundo = {
    desplegada: desplegada ?? 'v1',
    red: true,
    recargas: 0,
    mensajes: [] as unknown[],
    cachesBorradas: [] as string[],
    almacen: almacen ?? new Map<string, string>(),
    oyentes: new Map<string, Set<() => void>>(),
    temporizadores: [] as { f: () => void; ms: number; vivo: boolean }[],
    visibilidad: 'visible',
    reloj: 1_000_000,
  };
  const oy = {
    addEventListener: (t: string, f: () => void) => { if (!mundo.oyentes.has(t)) mundo.oyentes.set(t, new Set()); mundo.oyentes.get(t)!.add(f); },
    removeEventListener: (t: string, f: () => void) => { mundo.oyentes.get(t)?.delete(f); },
  };
  const a = crearActualizador({
    version: 'v1',
    prefijoCache: 'app-carcasa-',
    pedir: async u => {
      expect(u).toMatch(/^\/version\.json\?t=\d+$/);
      if (!mundo.red) throw new Error('sense xarxa');
      return { ok: true, json: async () => ({ versio: mundo.desplegada }) };
    },
    almacen: { getItem: k => mundo.almacen.get(k) ?? null, setItem: (k, v) => { mundo.almacen.set(k, v); }, removeItem: k => { mundo.almacen.delete(k); } },
    ventana: oy,
    documento: { ...oy, get visibilityState() { return mundo.visibilidad; } },
    registroSw: async () => ({ waiting: { postMessage: (m: unknown) => { mundo.mensajes.push(m); } }, update: async () => undefined }),
    caches: { keys: async () => ['app-carcasa-v1', 'otra-cosa'], delete: async k => { mundo.cachesBorradas.push(k); return true; } },
    recargar: () => { mundo.recargas++; },
    ahora: () => mundo.reloj,
    temporizador: {
      poner: (f, ms) => { const x = { f, ms, vivo: true }; mundo.temporizadores.push(x); return x; },
      quitar: x => { (x as { vivo: boolean }).vivo = false; },
      cada: (f, ms) => { const x = { f, ms, vivo: true }; mundo.temporizadores.push(x); return x; },
      parar: x => { (x as { vivo: boolean }).vivo = false; },
    },
    ...resto,
  });
  const lanzar = (t: string) => mundo.oyentes.get(t)?.forEach(f => f());
  const espera = () => new Promise(r => setTimeout(r, 0));
  return { a, mundo, lanzar, espera };
}

describe('navegador', () => {
  it('al arrancar mira version.json; misma versión → nada; cabecera X-Version en cada llamada', async () => {
    const { a, mundo, espera } = montar();
    a.iniciar();
    await espera();
    expect(a.estado()).toEqual({ fase: 'al-dia', sinSauvar: false });
    expect(a.cabeceras()).toEqual({ 'X-Version': 'v1' });
    expect(mundo.temporizadores.some(t => t.ms === 5 * 60_000)).toBe(true);
  });

  it('página recuperada de la caché atrás/adelante (pageshow, iPhone) o vuelta de la conexión → se mira', async () => {
    const { a, mundo, lanzar, espera } = montar();
    a.iniciar();
    await espera();
    mundo.desplegada = 'v2';
    mundo.reloj += 6000;
    lanzar('pageshow');
    await espera();
    expect(a.estado()).toMatchObject({ fase: 'nova', desplegada: 'v2' });
    const otro = montar();
    otro.a.iniciar();
    await otro.espera();
    otro.mundo.desplegada = 'v3';
    otro.mundo.reloj += 6000;
    otro.lanzar('online');
    await otro.espera();
    expect(otro.a.estado()).toMatchObject({ fase: 'nova', desplegada: 'v3' });
  });

  it('nueva versión al volver a la app → pantalla; «Actualizar ara» → SW, cachés y recarga', async () => {
    const { a, mundo, lanzar, espera } = montar();
    const parar = a.iniciar();
    await espera();
    mundo.desplegada = 'v2';
    lanzar('focus');
    await espera();
    // Demasiado seguido: no se vuelve a pedir.
    expect(a.estado().fase).toBe('al-dia');
    mundo.reloj += 6000;
    mundo.visibilidad = 'hidden';
    lanzar('visibilitychange');
    await espera();
    expect(a.estado().fase).toBe('al-dia');
    mundo.visibilidad = 'visible';
    lanzar('visibilitychange');
    await espera();
    expect(a.estado()).toEqual({ fase: 'nova', desplegada: 'v2', sinSauvar: false });
    await a.actualizar();
    expect(mundo.mensajes).toEqual([{ tipo: 'saltar-espera' }]);
    expect(mundo.cachesBorradas).toEqual(['app-carcasa-v1']);
    expect(mundo.recargas).toBe(1);
    expect(a.estado()).toMatchObject({ fase: 'actualizant', intento: 1, espera: null });
    expect(JSON.parse(mundo.almacen.get('garona-actualizacion')!)).toMatchObject({ objetivo: 'v2', intentos: 1 });
    await a.actualizar();
    expect(mundo.recargas).toBe(1);
    parar();
    expect([...mundo.oyentes.values()].every(s => s.size === 0)).toBe(true);
  });

  it('sin bucles: si tras recargar sigue la versión vieja, «Actualizant…» y reintento con espera creciente', async () => {
    const almacen = new Map([['garona-actualizacion', JSON.stringify({ objetivo: 'v2', intentos: 1, desde: 1 })]]);
    const { a, mundo, espera } = montar({ desplegada: 'v2', almacen });
    a.iniciar();
    await espera();
    expect(a.estado()).toEqual({ fase: 'actualizant', desplegada: 'v2', intento: 1, espera: 2000, sinSauvar: false });
    const r = mundo.temporizadores.find(t => t.ms === 2000 && t.vivo)!;
    expect(r).toBeDefined();
    expect(mundo.recargas).toBe(0);
    r.f();
    await espera();
    expect(mundo.recargas).toBe(1);
    expect(JSON.parse(almacen.get('garona-actualizacion')!).intentos).toBe(2);

    // Segunda carga, aún vieja: espera de 4 s.
    const b = montar({ desplegada: 'v2', almacen });
    b.a.iniciar();
    await b.espera();
    expect(b.mundo.temporizadores.some(t => t.ms === 4000 && t.vivo)).toBe(true);

    // Tercera carga: ya es la buena → se olvida el registro.
    const c = crearConVersion('v2', almacen);
    c.a.iniciar();
    await c.espera();
    expect(c.a.estado().fase).toBe('al-dia');
    expect(almacen.has('garona-actualizacion')).toBe(false);
  });

  it('409 VERSION de la API → pantalla aunque version.json aún no lo diga', async () => {
    const { a, espera } = montar();
    a.iniciar();
    await espera();
    a.avisarServidor('v3');
    expect(a.estado()).toEqual({ fase: 'nova', desplegada: 'v3', sinSauvar: false });
    const otro = montar().a;
    otro.avisarServidor(null);
    expect(otro.estado()).toMatchObject({ fase: 'nova', desplegada: '?' });
  });

  it('sin conexión no pasa nada; cambios sin sauvar se avisan', async () => {
    const { a, mundo, espera } = montar();
    mundo.red = false;
    await a.comprobar();
    expect(a.estado().fase).toBe('al-dia');
    a.sinSauvar('lista', true);
    a.avisarServidor('v2');
    expect(a.estado()).toEqual({ fase: 'nova', desplegada: 'v2', sinSauvar: true });
    a.sinSauvar('lista', false);
    expect(a.estado().sinSauvar).toBe(false);
    await espera();
  });

  it('inactivo (demo): nunca avisa ni manda cabecera', () => {
    const a = actualizadorInactivo();
    a.avisarServidor('v9');
    expect(a.estado().fase).toBe('al-dia');
    expect(a.cabeceras()).toEqual({});
  });
});

function crearConVersion(version: string, almacen: Map<string, string>) {
  return montar({ version, desplegada: version, almacen });
}

describe('pantalla', () => {
  const pintar = (a: ReturnType<typeof montar>['a'], ocupado = false) => renderToStaticMarkup(createElement(PantallaActualizacion, { actualizador: a, ocupado }));

  it('nada si está al día; bloqueante con «Actualizar ara» si hay otra versión', () => {
    const { a } = montar();
    expect(pintar(a)).toBe('');
    a.avisarServidor('v2');
    const h = pintar(a);
    expect(h).toContain('role="alertdialog"');
    expect(h).toContain('aria-modal="true"');
    expect(h).toContain(TEXTOS.titulo);
    expect(h).toContain(TEXTOS.guardados);
    expect(h).toContain(`>${TEXTOS.boton}</button>`);
    expect(h).not.toContain('<style');
    expect(pintar(a, true)).toContain(TEXTOS.sauvant);
    a.sinSauvar('x', true);
    expect(pintar(a)).toContain(TEXTOS.sinSauvar);
    expect(pintar(a)).not.toContain(TEXTOS.guardados);
  });

  it('«Actualizant…» al recargar (botón quieto) y, si aún no llega la nueva, aviso y botón activo', async () => {
    const { a, espera } = montar();
    a.avisarServidor('v2');
    await a.actualizar();
    expect(pintar(a)).toMatch(/disabled=""[^>]*>Actualizant…<\/button>/);
    const almacen = new Map([['garona-actualizacion', JSON.stringify({ objetivo: 'v2', intentos: 1, desde: 1 })]]);
    const b = montar({ desplegada: 'v2', almacen });
    b.a.iniciar();
    await espera();
    await b.espera();
    const h = pintar(b.a);
    expect(h).toContain(TEXTOS.publicant);
    expect(h).toContain(`>${TEXTOS.actualizant}</h1>`);
    expect(h).toMatch(/<button[^>]*>Actualizar ara<\/button>/);
    expect(h).not.toMatch(/<button[^>]*disabled/);
  });
});

describe('plugin de Vite', () => {
  it('define __BUILD_ID__ y escribe version.json (salvo sin servidor)', () => {
    const p = versionDeBuild({ id: '2026.12.01-153012' });
    expect(p.config().define.__BUILD_ID__).toBe('"2026.12.01-153012"');
    const emitidos: unknown[] = [];
    p.generateBundle.call({ emitFile: f => emitidos.push(f) });
    expect(emitidos).toEqual([{ type: 'asset', fileName: 'version.json', source: '{"versio":"2026.12.01-153012"}\n' }]);
    const demo = versionDeBuild({ emitir: false });
    demo.generateBundle.call({ emitFile: f => emitidos.push(f) });
    expect(emitidos).toHaveLength(1);
    expect(idValido(demo.id)).toBe(true);
  });
});
