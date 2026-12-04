import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { aparatoDe, crearInstalador, debeMostrarInstalar, esSafariIos, plataformaDe, TEXTOS_INSTALAR, type OpcionesInstalador } from '../src/instalar';
import { AvisoInstalar, PasosInstalar } from '../src/instalar-react';
import { actualizadorInactivo, type Actualizador } from '../src/navegador';

const UA = {
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.54 Mobile/15E148 Safari/604.1',
  iphoneFirefox: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/127.0 Mobile/15E148 Safari/605.1.15',
  iphoneInstagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.0',
  ipadAntiguo: 'Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1 Mobile/15E148 Safari/604.1',
  // iPadOS 13+ se presenta como un Mac: solo se distingue por la pantalla táctil.
  macOIpad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  pixel: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  tabletaAndroid: 'Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  linux: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/126.0.0.0 Safari/537.36',
};

describe('instalar · plataforma', () => {
  it('iPhone, iPad (también iPadOS como Mac táctil) y Android; ordenador → null', () => {
    expect(plataformaDe(UA.iphoneSafari)).toBe('ios');
    expect(plataformaDe(UA.ipadAntiguo)).toBe('ios');
    expect(plataformaDe(UA.macOIpad, 5)).toBe('ios');
    expect(plataformaDe(UA.macOIpad, 0)).toBeNull();
    expect(plataformaDe(UA.pixel)).toBe('android');
    expect(plataformaDe(UA.tabletaAndroid)).toBe('android');
    expect(plataformaDe(UA.windows, 10)).toBeNull();
    expect(plataformaDe(UA.linux)).toBeNull();
    expect(aparatoDe(UA.iphoneSafari)).toBe('iPhone');
    expect(aparatoDe(UA.ipadAntiguo)).toBe('iPad');
    expect(aparatoDe(UA.macOIpad, 5)).toBe('iPad');
    expect(aparatoDe(UA.tabletaAndroid)).toBe('Android');
    expect(aparatoDe(UA.windows)).toBeNull();
  });

  it('en iOS, solo Safari es Safari (Chrome, Firefox y los navegadores dentro de otras apps no)', () => {
    expect(esSafariIos(UA.iphoneSafari)).toBe(true);
    expect(esSafariIos(UA.macOIpad)).toBe(true);
    expect(esSafariIos(UA.iphoneChrome)).toBe(false);
    expect(esSafariIos(UA.iphoneFirefox)).toBe(false);
    expect(esSafariIos(UA.iphoneInstagram)).toBe(false);
  });

  it('se enseña solo activa, en un teléfono o tableta, sin instalar y sin descartar', () => {
    const base = { activo: true, plataforma: 'ios' as const, instalada: false, nunca: false, araNon: false };
    expect(debeMostrarInstalar(base)).toBe(true);
    expect(debeMostrarInstalar({ ...base, plataforma: 'android' })).toBe(true);
    expect(debeMostrarInstalar({ ...base, activo: false })).toBe(false);
    expect(debeMostrarInstalar({ ...base, plataforma: null })).toBe(false);
    expect(debeMostrarInstalar({ ...base, instalada: true })).toBe(false);
    expect(debeMostrarInstalar({ ...base, nunca: true })).toBe(false);
    expect(debeMostrarInstalar({ ...base, araNon: true })).toBe(false);
  });
});

function montar(resto: Partial<OpcionesInstalador> = {}) {
  const local = new Map<string, string>();
  const sesion = new Map<string, string>();
  const oyentes = new Map<string, (e: Event) => void>();
  const mapa = (m: Map<string, string>) => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } });
  const op: OpcionesInstalador = {
    activo: true, ua: UA.iphoneSafari, maxTouchPoints: 5, instalada: () => false,
    ventana: { addEventListener: (t, f) => { oyentes.set(t, f); } },
    local: mapa(local), sesion: mapa(sesion), clave: 'app-instalar', ...resto,
  };
  return { i: crearInstalador(op), local, sesion, oyentes, op };
}

describe('instalar · instalador', () => {
  it('iPhone sin instalar: visible; «Ara non» la esconde en esta sesión (sessionStorage), no para siempre', () => {
    const { i, sesion, local, op } = montar();
    expect(i.estado()).toMatchObject({ visible: true, plataforma: 'ios', aparato: 'iPhone', safari: true, puedeInstalar: false, instalada: false });
    let avisos = 0;
    i.suscribir(() => avisos++);
    i.araNon();
    expect(i.estado().visible).toBe(false);
    expect(avisos).toBe(1);
    expect(sesion.get('app-instalar-ara-non')).toBe('1');
    expect(local.size).toBe(0);
    // Misma sesión (recargar): sigue escondida. Otra vez que se abre (sesión nueva): vuelve a salir.
    expect(crearInstalador({ ...op }).estado().visible).toBe(false);
    expect(crearInstalador({ ...op, sesion: { getItem: () => null, setItem: () => undefined } }).estado().visible).toBe(true);
  });

  it('«Non tornar a mostrar»: localStorage; no vuelve a salir nunca en ese dispositivo', () => {
    const { i, local, op } = montar();
    i.nunca();
    expect(i.estado().visible).toBe(false);
    expect(local.get('app-instalar-nunca')).toBe('1');
    expect(crearInstalador({ ...op, sesion: null }).estado().visible).toBe(false);
  });

  it('sin almacenamiento (modo privado, bloqueado): no falla y se esconde igual esta vez', () => {
    const roto = { getItem: () => { throw new Error('SecurityError'); }, setItem: () => { throw new Error('QuotaExceeded'); } };
    const { i } = montar({ local: roto, sesion: roto });
    expect(i.estado().visible).toBe(true);
    expect(() => i.nunca()).not.toThrow();
    expect(i.estado().visible).toBe(false);
  });

  it('nunca en el ordenador, dentro de la app instalada ni con la hoja desactivada (demo, web del alumnado)', () => {
    expect(montar({ ua: UA.windows, maxTouchPoints: 10 }).i.estado().visible).toBe(false);
    expect(montar({ ua: UA.macOIpad, maxTouchPoints: 0 }).i.estado().visible).toBe(false);
    expect(montar({ instalada: () => true }).i.estado()).toMatchObject({ visible: false, instalada: true });
    expect(montar({ activo: false }).i.estado().visible).toBe(false);
    expect(montar({ ua: UA.macOIpad, maxTouchPoints: 5 }).i.estado()).toMatchObject({ visible: true, aparato: 'iPad' });
  });

  it('Android: guarda el aviso del navegador → «Installar»; aceptado → instalada y ya no sale', async () => {
    const { i, oyentes } = montar({ ua: UA.pixel, maxTouchPoints: 5 });
    i.iniciar();
    i.iniciar();
    expect(i.estado()).toMatchObject({ visible: true, plataforma: 'android', puedeInstalar: false });
    let prevenido = false;
    let pedido = 0;
    const ev = { preventDefault: () => { prevenido = true; }, prompt: async () => { pedido++; }, userChoice: Promise.resolve({ outcome: 'accepted' }) } as unknown as Event;
    oyentes.get('beforeinstallprompt')!(ev);
    expect(prevenido).toBe(true);
    expect(i.estado().puedeInstalar).toBe(true);
    expect(await i.instalar()).toBe(true);
    expect(pedido).toBe(1);
    expect(i.estado()).toMatchObject({ visible: false, instalada: true, puedeInstalar: false });
    expect(await i.instalar()).toBe(false);
  });

  it('Android: aviso rechazado → se queda con los pasos del menú; «appinstalled» → instalada', async () => {
    const { i, oyentes } = montar({ ua: UA.pixel });
    i.iniciar();
    oyentes.get('beforeinstallprompt')!({ preventDefault: () => undefined, prompt: async () => undefined, userChoice: Promise.resolve({ outcome: 'dismissed' }) } as unknown as Event);
    expect(await i.instalar()).toBe(false);
    expect(i.estado()).toMatchObject({ visible: true, puedeInstalar: false, instalada: false });
    oyentes.get('appinstalled')!({} as Event);
    expect(i.estado()).toMatchObject({ visible: false, instalada: true });
  });
});

describe('instalar · hoja', () => {
  const pintar = (op: Partial<OpcionesInstalador>, actualizador?: Actualizador) =>
    renderToStaticMarkup(createElement(AvisoInstalar, { instalador: montar(op).i, actualizador }));

  it('iPhone: pasos de Safari con el icono de compartir y la opción en la lengua del teléfono', () => {
    const h = pintar({});
    expect(h).toContain('data-testid="instalar-aviso"');
    expect(h).toContain('role="dialog"');
    expect(h).toContain(TEXTOS_INSTALAR.titulo);
    expect(h).toContain('aria-label="Compartir"');
    expect(h).toContain('Ahíger ara pantalha d’inici');
    expect(h).toContain('Añadir a pantalla de inicio');
    expect(h).toContain('Er iPhone');
    expect(h).toContain('Ara non');
    expect(h).toContain('Non tornar a mostrar');
    expect(h).not.toContain('instalar-safari');
  });

  it('iPhone con Chrome: dice que se abra en Safari; iPad: «Er iPad»', () => {
    expect(pintar({ ua: UA.iphoneChrome })).toContain('data-testid="instalar-safari"');
    expect(pintar({ ua: UA.macOIpad, maxTouchPoints: 5 })).toContain('Er iPad');
  });

  it('Android sin aviso del navegador: pasos del menú ⋮', () => {
    const h = pintar({ ua: UA.pixel });
    expect(h).toContain('instalar-pasos-android');
    expect(h).toContain('Instalar aplicación');
    expect(h).not.toContain('instalar-boton');
  });

  it('nada en el ordenador, ya instalada, ni con otra versión desplegada (manda «Ia ua version naua»)', () => {
    expect(pintar({ ua: UA.windows })).toBe('');
    expect(pintar({ instalada: () => true })).toBe('');
    const nova = { ...actualizadorInactivo(), estado: () => ({ fase: 'nova' as const, desplegada: 'v2', sinSauvar: false }) };
    expect(pintar({}, nova)).toBe('');
    expect(pintar({}, actualizadorInactivo())).toContain('instalar-aviso');
  });

  it('pasos sueltos (perfil de la AEE): Android con aviso → solo «Toca «Installar»»', () => {
    expect(renderToStaticMarkup(createElement(PasosInstalar, { plataforma: 'android', puedeInstalar: true }))).toContain(TEXTOS_INSTALAR.androidBoton);
    expect(renderToStaticMarkup(createElement(PasosInstalar, { plataforma: 'ios' }))).toContain('Er iPhone');
  });
});
