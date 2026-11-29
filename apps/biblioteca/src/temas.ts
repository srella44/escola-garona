import type { CSSProperties } from 'react';
import type { BibliotecaId } from './demo/datos';

/**
 * Tema visual de cada quiosco. Un solo objeto por biblioteca: el centro puede cambiar
 * colores, fondo o logo sin tocar los componentes.
 * `logo`: URL o data URI de una imagen propia. Si es null se usa la insignia genérica
 * (libro + montañas). No usar logos con nombres de personas.
 */
export interface TemaQuiosco {
  /** Nombre grande en dos líneas, como en el quiosco actual. */
  nombre: [string, string];
  logo: string | null;
  estrellas: boolean;
  colores: {
    fondoArriba: string; fondoAbajo: string; brillo: string;
    superficie: string; superficieAlta: string; borde: string;
    texto: string; suave: string; montanas: string;
    insigniaFondo: string; insigniaTinta: string;
    /** Color de cada acción. El texto sobre estos colores es `sobreAccion`. */
    prestec: string; retorn: string; catalog: string; estat: string; sobreAccion: string;
  };
}

export const TEMAS: Record<BibliotecaId, TemaQuiosco> = {
  '4au': {
    nombre: ['Bibliotèca', 'de 4au'],
    logo: null,
    estrellas: true,
    colores: {
      fondoArriba: '#0a1628', fondoAbajo: '#0f2d37', brillo: 'rgba(70,160,170,0.22)',
      superficie: '#13233a', superficieAlta: '#1a2f49', borde: 'rgba(255,255,255,0.10)',
      texto: '#eaf2f6', suave: '#9db2c3', montanas: '#123341',
      insigniaFondo: '#f4f8fa', insigniaTinta: '#0f2d37',
      prestec: '#3cbf85', retorn: '#6b98f0', catalog: '#b48af0', estat: '#efb04a', sobreAccion: '#08131f',
    },
  },
  generau: {
    nombre: ['Bibliotèca', 'generau'],
    logo: null,
    estrellas: false,
    colores: {
      fondoArriba: '#2a0f18', fondoAbajo: '#132a1e', brillo: 'rgba(214,150,90,0.20)',
      superficie: '#311a21', superficieAlta: '#3d242a', borde: 'rgba(255,236,224,0.12)',
      texto: '#f8eee8', suave: '#cfb5ac', montanas: '#1c3a27',
      insigniaFondo: '#fbf3ea', insigniaTinta: '#5a1f2c',
      prestec: '#5cc27e', retorn: '#79a6e8', catalog: '#d398d9', estat: '#f0b259', sobreAccion: '#1a0d10',
    },
  },
};

export type Accion = 'prestec' | 'retorn' | 'catalog' | 'estat';

/** Variables CSS del tema, que usan las clases `bg-[var(--k-…)]` del quiosco. */
export function variablesTema(t: TemaQuiosco): CSSProperties {
  const c = t.colores;
  return {
    '--k-fondo-a': c.fondoArriba, '--k-fondo-b': c.fondoAbajo, '--k-brillo': c.brillo,
    '--k-sup': c.superficie, '--k-sup2': c.superficieAlta, '--k-borde': c.borde,
    '--k-texto': c.texto, '--k-suave': c.suave, '--k-montanas': c.montanas,
    '--k-ins-fondo': c.insigniaFondo, '--k-ins-tinta': c.insigniaTinta,
    '--k-prestec': c.prestec, '--k-retorn': c.retorn, '--k-catalog': c.catalog, '--k-estat': c.estat,
    '--k-sobre': c.sobreAccion, '--k-acc': c.prestec,
  } as CSSProperties;
}

/** Fija el color de acción (`--k-acc`) para un bloque. */
export const acento = (a: Accion): CSSProperties => ({ '--k-acc': `var(--k-${a})` } as CSSProperties);
