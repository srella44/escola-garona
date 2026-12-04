// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Instantanea, Pantalla } from '../src/fuente/tipos';

/*
 * Refrescar una pantalla (lo de la caché al instante y lo fresco detrás; releer tras cada escritura; con
 * `mantener`, lo anterior atenuado al cambiar de filtro) actualiza los datos EN SU SITIO: lo que hay dentro
 * de `ConPantalla` no se vuelve a montar, así que no se pierde lo abierto, lo tecleado ni los filtros (ADR 0018).
 */

// Fuente de mentira (modo API): cada lectura queda pendiente hasta que la prueba responde.
const f = vi.hoisted(() => ({
  pendientes: [] as { p: unknown; ok: (d: unknown) => void; ko: (e: unknown) => void }[],
  hechas: 0,
}));
vi.mock('../src/fuente', () => ({
  fuente: {
    modo: 'api',
    jo: async () => null,
    leer: (p: unknown) => new Promise((ok, ko) => { f.pendientes.push({ p, ok, ko }); }),
    hacer: async () => { f.hechas++; return { aviso: null, datos: {} }; },
  },
}));

const { ConPantalla, DatosProvider, useApp, useCerrarSiDesaparece, useDatos } = await import('../src/datos');
const { fusionarRegistro } = await import('../src/util');
const { ErrorFuente } = await import('../src/fuente/tipos');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const inst = (filas: string[]): Instantanea => ({ estado: {} as Instantanea['estado'], ahora: {} as Instantanea['ahora'], versiones: {}, extra: { filas } });
/** Responde a todas las lecturas pendientes con estas filas. */
async function responder(filas: string[]) {
  const xs = f.pendientes.splice(0);
  expect(xs.length).toBeGreaterThan(0);
  await act(async () => { for (const x of xs) x.ok(inst(filas)); });
}

let app: ReturnType<typeof useApp>;
function Espia() { app = useApp(); return null; }

/** Lista con estado de interfaz: fila abierta, texto tecleado y un contador de montajes. */
let montajes = 0;
function Lista() {
  const { extra } = useDatos();
  const filas = extra.filas as string[];
  const [abierta, setAbierta] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const [n] = useState(() => ++montajes);
  useCerrarSiDesaparece(!!abierta, filas.includes(abierta ?? ''), () => setAbierta(null));
  return (
    <div data-montaje={n}>
      {filas.map(x => <button key={x} data-f={x} aria-expanded={abierta === x} onClick={() => setAbierta(x)}>{x}</button>)}
      <input aria-label="cerca" value={texto} onChange={e => setTexto(e.target.value)} />
      <output>{abierta ?? ''}|{texto}</output>
    </div>
  );
}
let fijarQ: (q: string) => void;
function Pantalla() {
  const [q, setQ] = useState('');
  fijarQ = setQ;
  return <ConPantalla p={{ p: 'familhes', ...(q ? { q } : {}) } as Pantalla} mantener><Lista /></ConPantalla>;
}

let root: Root;
let caja: HTMLElement;
const $ = (s: string) => caja.querySelector(s) as HTMLElement;
const estadoUi = () => $('output').textContent;

beforeEach(async () => {
  f.pendientes.length = 0;
  f.hechas = 0;
  montajes = 0;
  caja = document.createElement('div');
  document.body.append(caja);
  root = createRoot(caja);
  await act(async () => { root.render(<DatosProvider><Espia /><Pantalla /></DatosProvider>); });
  expect(caja.textContent).toContain('Cargant');
  await responder(['a', 'b']);
  // El usuario abre una fila y teclea.
  await act(async () => { $('[data-f=a]').click(); });
  const input = $('input') as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Bru');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(estadoUi()).toBe('a|Bru');
});
afterEach(() => { act(() => root.unmount()); caja.remove(); });

describe('refresco de pantallas sin perder el estado de la interfaz', () => {
  it('tras una escritura (hacer → releer) los datos cambian en su sitio: misma lista, fila abierta y texto', async () => {
    const nodo = $('[data-f=a]');
    await act(async () => { await app.hacer({ t: 'validar', ids: [] } as never); });
    expect(f.hechas).toBe(1);
    // Mientras llega lo fresco se sigue viendo lo de la caché (nada de «Cargant…»).
    expect(caja.textContent).not.toContain('Cargant');
    await responder(['a', 'b', 'c']);
    expect($('[data-f=c]')).toBeTruthy();
    expect(nodo.isConnected).toBe(true);
    expect($('[data-montaje]').dataset.montaje).toBe('1');
    expect(estadoUi()).toBe('a|Bru');
    expect(montajes).toBe(1);
  });

  it('con `mantener`, al cambiar de filtro lo anterior se atenúa sin volver a montar nada', async () => {
    const nodo = $('[data-f=a]');
    await act(async () => { fijarQ('x'); });
    expect($('[aria-busy=true]')).toBeTruthy();
    expect(nodo.isConnected).toBe(true);
    await responder(['a', 'd']);
    expect($('[aria-busy=true]')).toBeNull();
    expect(nodo.isConnected).toBe(true);
    expect(estadoUi()).toBe('a|Bru');
    // Volver al filtro anterior (en caché): al instante y tampoco se vuelve a montar.
    await act(async () => { fijarQ(''); });
    expect($('[data-f=b]')).toBeTruthy();
    await responder(['a', 'b']);
    expect(montajes).toBe(1);
    expect(estadoUi()).toBe('a|Bru');
  });

  it('si lo abierto desaparece de los datos frescos, se cierra (y no se reabre si vuelve)', async () => {
    await act(async () => { app.recargar(); });
    await responder(['b']);
    expect(estadoUi()).toBe('|Bru');
    await act(async () => { app.recargar(); });
    await responder(['a', 'b']);
    expect(estadoUi()).toBe('|Bru');
    expect($('[data-f=a]').getAttribute('aria-expanded')).toBe('false');
    expect(montajes).toBe(1);
  });

  it('un refresco que falla deja lo que se veía (y el estado) en su sitio', async () => {
    await act(async () => { app.recargar(); });
    const xs = f.pendientes.splice(0);
    expect(xs.length).toBe(1);
    await act(async () => { xs[0].ko(new ErrorFuente(0, 'Sense connexion.')); });
    expect($('[role=alert]')).toBeNull();
    expect($('[data-f=a]')).toBeTruthy();
    expect(estadoUi()).toBe('a|Bru');
    expect(montajes).toBe(1);
  });
});

describe('fusionarRegistro (Registre: «Mès entrades» sobrevive a un refresco)', () => {
  const e = (id: string, at: string) => ({ id, at, quien: 'Q', accion: 'A', detalle: '' });
  const previo = { q: '', lista: [e('3', '2026-12-03'), e('2', '2026-12-02'), e('1', '2026-12-01')], seguent: 'cur-1' };
  it('lo nuevo arriba y se conservan las páginas ya cargadas', () => {
    const r = fusionarRegistro(previo, '', [e('4', '2026-12-04'), e('3', '2026-12-03')], 'cur-3');
    expect(r.lista.map(x => x.id)).toEqual(['4', '3', '2', '1']);
    expect(r.seguent).toBe('cur-1');
  });
  it('otra búsqueda, sin solape o sin más páginas: solo la página nueva', () => {
    expect(fusionarRegistro(previo, 'iban', [e('4', '2026-12-04')], null).lista.map(x => x.id)).toEqual(['4']);
    expect(fusionarRegistro(previo, '', [e('9', '2026-12-09'), e('8', '2026-12-08')], 'c').lista.map(x => x.id)).toEqual(['9', '8']);
    expect(fusionarRegistro(null, '', [e('1', '2026-12-01')], null).seguent).toBeNull();
  });
});
