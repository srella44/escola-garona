import type { CSSProperties } from 'react';
import type { BibliotecaId } from './demo/datos';

/**
 * Tema visual de cada quiosco. Un solo objeto por biblioteca: el centro puede cambiar
 * colores, fondo o logo sin tocar los componentes.
 * `logo`: URL o data URI de una imagen propia. Si es null se usa la insignia genérica
 * (libro + montañas). No usar logos con nombres de personas.
 *
 * Ligero para una Raspberry Pi: solo colores planos, un degradado y SVG estático.
 * Nada de desenfoques (`backdrop-filter`) ni animaciones continuas.
 */
export interface TemaQuiosco {
  /** Nombre grande en dos líneas. */
  nombre: [string, string];
  logo: string | null;
  estrellas: boolean;
  colores: {
    fondoArriba: string; fondoAbajo: string;
    superficie: string; superficieAlta: string; borde: string;
    texto: string; suave: string; montanas: string;
    insigniaFondo: string; insigniaTinta: string;
    /** Color de cada acción. El texto sobre estos colores es `sobreAccion`. */
    prestec: string; retorn: string; catalog: string; estat: string; sobreAccion: string;
    /** Etiquetas de estado (fondo suave + texto) legibles sobre `superficie`. */
    okFondo: string; okTexto: string; errorFondo: string; errorTexto: string; avisFondo: string; avisTexto: string;
  };
}

/**
 * Pantallas de respuesta del quiosco (éxito, error, aviso): colores sólidos y fijos, iguales en
 * las dos bibliotecas, para que se lean a 1 m sin sonido. Contraste del texto ≥ 4,5:1.
 */
export const RESPUESTA = {
  ok: { fondo: '#16794d', texto: '#ffffff' },
  error: { fondo: '#b3261e', texto: '#ffffff' },
  avis: { fondo: '#f2b544', texto: '#1d1300' },
} as const;

const ESTADOS_OSCUROS = {
  okFondo: 'rgba(60,191,133,0.18)', okTexto: '#8ae8bb',
  errorFondo: 'rgba(239,107,94,0.20)', errorTexto: '#ffb3aa',
  avisFondo: 'rgba(239,176,74,0.18)', avisTexto: '#f7cf85',
};

export const TEMAS: Record<BibliotecaId, TemaQuiosco> = {
  '4au': {
    nombre: ['Bibliotèca', 'de 4au'],
    logo: null,
    estrellas: true,
    colores: {
      fondoArriba: '#0a1628', fondoAbajo: '#0f2d37',
      superficie: '#13233a', superficieAlta: '#1c3150', borde: 'rgba(255,255,255,0.12)',
      texto: '#eef4f8', suave: '#a9bccb', montanas: '#123341',
      insigniaFondo: '#f4f8fa', insigniaTinta: '#0f2d37',
      prestec: '#3cbf85', retorn: '#7aa5f5', catalog: '#bf9af5', estat: '#efb04a', sobreAccion: '#08131f',
      ...ESTADOS_OSCUROS,
    },
  },
  generau: {
    nombre: ['Bibliotèca', 'generau'],
    logo: null,
    estrellas: false,
    colores: {
      fondoArriba: '#2a0f18', fondoAbajo: '#132a1e',
      superficie: '#331b22', superficieAlta: '#45272e', borde: 'rgba(255,236,224,0.14)',
      texto: '#fbf2ec', suave: '#d6bdb4', montanas: '#1c3a27',
      insigniaFondo: '#fbf3ea', insigniaTinta: '#5a1f2c',
      prestec: '#5cc27e', retorn: '#86b0ee', catalog: '#d9a2df', estat: '#f0b259', sobreAccion: '#1a0d10',
      ...ESTADOS_OSCUROS,
    },
  },
};

/** Tema claro (petròli e corau dera escòla) para el catálogo público: mismo componente que el del quiosco. */
export const TEMA_CLARO: TemaQuiosco = {
  nombre: ['Bibliotèques', 'dera Escòla Garona'],
  logo: null,
  estrellas: false,
  colores: {
    fondoArriba: '#f2f5f7', fondoAbajo: '#f2f5f7',
    superficie: '#ffffff', superficieAlta: '#eef3f5', borde: '#d8e1e6',
    texto: '#24394a', suave: '#536673', montanas: '#d8e1e6',
    insigniaFondo: '#174f5a', insigniaTinta: '#ffffff',
    prestec: '#174f5a', retorn: '#2f5f9a', catalog: '#174f5a', estat: '#8a5a12', sobreAccion: '#ffffff',
    okFondo: '#dcf1e6', okTexto: '#11603c', errorFondo: '#f9e4e3', errorTexto: '#a3261f', avisFondo: '#f8efdd', avisTexto: '#7a5212',
  },
};

export type Accion = 'prestec' | 'retorn' | 'catalog' | 'estat';

/** Variables CSS del tema, que usan las clases `bg-[var(--k-…)]` del quiosco y del catálogo. */
export function variablesTema(t: TemaQuiosco): CSSProperties {
  const c = t.colores;
  return {
    '--k-fondo-a': c.fondoArriba, '--k-fondo-b': c.fondoAbajo,
    '--k-sup': c.superficie, '--k-sup2': c.superficieAlta, '--k-borde': c.borde,
    '--k-texto': c.texto, '--k-suave': c.suave, '--k-montanas': c.montanas,
    '--k-ins-fondo': c.insigniaFondo, '--k-ins-tinta': c.insigniaTinta,
    '--k-prestec': c.prestec, '--k-retorn': c.retorn, '--k-catalog': c.catalog, '--k-estat': c.estat,
    '--k-sobre': c.sobreAccion, '--k-acc': c.prestec,
    '--k-ok-f': c.okFondo, '--k-ok-t': c.okTexto, '--k-err-f': c.errorFondo, '--k-err-t': c.errorTexto,
    '--k-avis-f': c.avisFondo, '--k-avis-t': c.avisTexto,
  } as CSSProperties;
}

/** Fija el color de acción (`--k-acc`) para un bloque. */
export const acento = (a: Accion): CSSProperties => ({ '--k-acc': `var(--k-${a})` } as CSSProperties);
