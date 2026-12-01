import type { FormaCaratula, IconoEscenario } from '@garona/reglas-escenarios';
import { fuente } from '../fuente';
import { IconoEsc, varEsc } from './Escenario';

/*
 * Carátula de un escenario (ADR 0011): el cartel que sube la dirección o, sin cartel, una ilustración generada
 * con el color y el icono del escenario. Tres formas, siempre sin recortar el cartel: se ve entero
 * (`object-fit: contain`) dentro de la forma, con una copia desenfocada del propio cartel de fondo.
 * - «adhesiu» (por defecto): pegatina troquelada de silueta orgánica, borde blanco grueso, sombra suave, un poco girada.
 * - «polaroid»: foto con marco blanco, inclinada, con un trozo de cinta y el nombre abajo.
 * - «arc»: ventana en arco de medio punto.
 * Solo `span` (se puede poner dentro de un botón). Solo clases e imágenes del propio sitio (CSP `img-src 'self' blob:`); el color, como variable `--esc`.
 */

export interface EscenarioCaratula { id: string; nombre: string; color: string; icono?: IconoEscenario | string | null; caratula?: string | null }
export type MidaCaratula = 'xs' | 'sm' | 'md' | 'lg';

export function Caratula({ e, forma = 'adhesiu', mida = 'md', className = '', inclinada = true, url: urlForzada, peu = true }: {
  e: EscenarioCaratula; forma?: FormaCaratula; mida?: MidaCaratula; className?: string;
  /** Polaroid: el nombre escrito en el pie (sin él, si el nombre ya se lee justo debajo). */
  peu?: boolean;
  /** Con `false`, recta (listas densas). */
  inclinada?: boolean;
  /** Imagen a mostrar en lugar de la guardada (vista previa antes de subir). */
  url?: string | null;
}) {
  const url = urlForzada ?? (e.caratula ? fuente.urlCaratula(e.id, e.caratula) : '');
  return (
    <span style={varEsc(e)} data-forma={forma}
      className={`caratula car-${forma} car-${mida} ${inclinada ? 'car-inclinada' : ''} ${className}`}>
      <span className="car-marco">
        <span className="car-ventana">
          {url ? (
            <>
              <img className="car-fons-img" src={url} alt="" aria-hidden loading="lazy" decoding="async" />
              <img className="car-img" src={url} alt={`Caratula de ${e.nombre}`} loading="lazy" decoding="async" />
            </>
          ) : <Ilustracion e={e} />}
        </span>
      </span>
      {forma === 'polaroid' && peu && mida !== 'xs' && <span className="car-peu" aria-hidden>{e.nombre}</span>}
    </span>
  );
}

/* ---------------------------------------------------------------- Ilustración generada (sin cartel) */

const hexRgb = (h: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(h);
  const n = m ? parseInt(m[1], 16) : 0x8a90a6;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** Mezcla con blanco (t > 0) o con negro (t < 0). */
function tono(h: string, t: number) {
  const c = hexRgb(h).map(v => Math.round(t >= 0 ? v + (255 - v) * t : v * (1 + t)));
  return `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`;
}
const semilla = (t: string) => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/**
 * Fondo de colores del escenario (uno de tres dibujos según el escenario: rayos, confeti u ondas) y su
 * icono grande en una pastilla girada. Todo SVG en línea: nada que descargar.
 */
function Ilustracion({ e }: { e: EscenarioCaratula }) {
  const c = e.color;
  const s = semilla(e.id);
  const dibujo = s % 3;
  const giro = (s % 5) * 18;
  const claro = tono(c, 0.84);
  const medio = tono(c, 0.55);
  const fuerte = tono(c, 0.2);
  // Confeti repartido con un generador pseudoaleatorio fijo por escenario (siempre igual).
  let k = s || 1;
  const azar = () => { k = (Math.imul(k, 1103515245) + 12345) >>> 0; return (k >>> 8) / 16777216; };
  const puntos = Array.from({ length: 16 }, (_, i) => ({
    x: 4 + azar() * 92, y: 4 + azar() * 92, r: 1.3 + azar() * 2.4, col: i % 3 === 0 ? '#FFD34D' : i % 3 === 1 ? '#ffffff' : medio,
  }));
  return (
    <span className="car-ilustracion" aria-hidden>
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
        <rect width="100" height="100" fill={claro} />
        {dibujo === 0 && (
          <g transform={`rotate(${giro} 50 50)`} opacity=".55">
            {Array.from({ length: 12 }, (_, i) => (
              <path key={i} d="M50 50 L46 -30 L54 -30 Z" fill={i % 2 ? medio : '#ffffff'} transform={`rotate(${i * 30} 50 50)`} />
            ))}
          </g>
        )}
        {dibujo === 1 && puntos.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.r} fill={p.col} />)}
        {dibujo === 2 && (
          <g fill="none" strokeLinecap="round" opacity=".7">
            <path d="M-5 30 Q 12 20 30 30 T 65 30 T 105 30" stroke="#ffffff" strokeWidth="6" />
            <path d="M-5 72 Q 12 62 30 72 T 65 72 T 105 72" stroke={medio} strokeWidth="5" />
            <path d="M-5 88 Q 12 80 30 88 T 65 88 T 105 88" stroke="#FFD34D" strokeWidth="3" />
          </g>
        )}
        <circle cx={dibujo === 1 ? 82 : 18} cy={dibujo === 2 ? 14 : 84} r="20" fill={medio} opacity=".5" />
        <circle cx={dibujo === 1 ? 14 : 86} cy="12" r="7" fill="#FFD34D" opacity=".85" />
        <circle cx="50" cy="52" r="27" fill={fuerte} opacity=".12" />
      </svg>
      <span className="car-icona esc-icono"><IconoEsc e={e} className="car-icona-svg" strokeWidth={2.1} /></span>
    </span>
  );
}
