import type { CSSProperties } from 'react';
import {
  Bot, BookOpen, Camera, ChefHat, Drama, FlaskConical, Globe, Hammer, Mic, Music, Palette, Sprout, Star, Trophy, type LucideIcon,
} from 'lucide-react';
import type { IconoEscenario } from '@garona/reglas-escenarios';

/*
 * Identidad de un escenario: su color y su icono, los mismos en toda la app (elecciones, rúbrica,
 * informes, seguimiento y web del alumnado). El color va como variable CSS `--esc` (CSSOM: la CSP lo permite).
 */
export const ICONO: Record<IconoEscenario, LucideIcon> = {
  robot: Bot, laboratori: FlaskConical, ort: Sprout, teatre: Drama, codina: ChefHat, art: Palette, radio: Mic, libre: BookOpen,
  musica: Music, esport: Trophy, mon: Globe, camera: Camera, construccion: Hammer, estela: Star,
};

type Esc = { color: string; icono?: IconoEscenario | string | null };

/** `style` con el color del escenario (para las clases `esc-*` de index.css). */
export const varEsc = (e: Pick<Esc, 'color'> | undefined | null): CSSProperties => ({ ['--esc' as string]: e?.color ?? '#8a90a6' });

export function IconoEsc({ e, size = 20, strokeWidth = 2.2, className = '' }: { e: Esc | undefined | null; size?: number; strokeWidth?: number; className?: string }) {
  const I = (e?.icono && ICONO[e.icono as IconoEscenario]) || Star;
  return <I size={size} strokeWidth={strokeWidth} className={className} aria-hidden />;
}

/**
 * Pastilla cuadrada redondeada con el icono del escenario. `tono`: «fuerte» (fondo del color, icono blanco)
 * o «suau» (fondo claro, icono del color). `inclinada`: el pequeño giro de la propuesta D.
 */
export function PastillaEsc({ e, mida = 'md', tono = 'suau', inclinada, className = '' }:
  { e: Esc | undefined | null; mida?: 'sm' | 'md' | 'lg' | 'xl'; tono?: 'fuerte' | 'suau'; inclinada?: 'e' | 'd'; className?: string }) {
  const caja = { sm: 'size-7 rounded-lg', md: 'size-10 rounded-[14px]', lg: 'size-12 rounded-2xl', xl: 'size-14 rounded-[22px]' }[mida];
  const icono = { sm: 15, md: 21, lg: 24, xl: 30 }[mida];
  return (
    <span style={varEsc(e)} aria-hidden
      className={`grid shrink-0 place-items-center ${caja} ${tono === 'fuerte' ? 'esc-icono' : 'esc-suau'} ${inclinada ? `inclinat-${inclinada}` : ''} ${className}`}>
      <IconoEsc e={e} size={icono} />
    </span>
  );
}

/**
 * Barra de plazas de un escenario en un turno (para la clase del alumno): un segmento de color por plaza libre
 * (verde; ámbar si es la última), todo rojo «COMPLÈT», sin barra «JA REALIZAT». `n` puede pasar del cupo (4.ª plaza o de dirección).
 */
export function Plazas({ n, cupo, realizado = false, compacta = false }: { n: number; cupo: number; realizado?: boolean; compacta?: boolean }) {
  const libres = cupo - n;
  const clase = realizado ? '' : libres <= 0 ? 'places-complet' : libres === 1 ? 'places-darrera' : 'places-ok';
  const texto = realizado ? 'JA REALIZAT' : libres <= 0 ? (n > cupo ? `COMPLÈT · ${n}/${cupo}` : 'COMPLÈT') : libres === 1 ? 'Demore 1 plaça!' : `Demoren ${libres} places`;
  const color = realizado ? 'text-suau' : libres <= 0 ? 'text-error' : libres === 1 ? 'text-avis' : 'text-ok';
  return (
    <span className={`block ${clase}`}>
      {!realizado && (
        <span className="flex gap-[3px]" aria-hidden>
          {Array.from({ length: cupo }, (_, i) => <span key={i} className={`plaza ${libres <= 0 || i < libres ? 'ple' : ''} ${compacta ? 'h-1.5' : 'h-2.5'} flex-1 rounded-full`} />)}
        </span>
      )}
      <span className={`mt-1 block text-xs font-black ${color}`}>{texto}</span>
    </span>
  );
}

/** Color de cada etapa: el mismo en todas las cabeceras de grupo (Es mèns scenaris, Avalorar, Ara, Per hèr, rúbrica). */
export const COLOR_ETAPA: Record<string, string> = { Infantila: '#c2417f', 'Cicle iniciau': '#17804e', 'Cicle superior': '#5647af' };

/** Chip de la etapa del grupo: el alumnado de etapas distintas de un escenario nunca va bajo la misma cabecera. */
export function ChipEtapa({ etapa, className = '' }: { etapa: string | null | undefined; className?: string }) {
  if (!etapa) return null;
  const c = COLOR_ETAPA[etapa] ?? '#626a86';
  return (
    <span data-testid="chip-etapa" style={{ color: c, background: `color-mix(in srgb, ${c} 12%, #fff)`, borderColor: `color-mix(in srgb, ${c} 35%, #fff)` }}
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-px align-middle text-[11px] font-extrabold ${className}`}>
      {etapa}
    </span>
  );
}
