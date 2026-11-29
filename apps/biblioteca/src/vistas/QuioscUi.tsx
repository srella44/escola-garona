import { useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Barcode, Keyboard } from 'lucide-react';
import type { TemaQuiosco } from '../temas';

/* Piezas visuales del quiosco (tema oscuro, colores por variables CSS del tema). */

export const TINTE = 'bg-[color-mix(in_srgb,var(--k-acc)_16%,transparent)]';
export const BORDE_ACC = 'ring-[color-mix(in_srgb,var(--k-acc)_55%,transparent)]';

/** Insignia genérica: libro abierto bajo montañas, dentro de un círculo. Sin nombres de personas. */
export function Insignia({ tema, size = 132 }: { tema: TemaQuiosco; size?: number }) {
  if (tema.logo) return <img src={tema.logo} alt="" width={size} height={size} className="rounded-full" />;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden className="drop-shadow-[0_0_24px_var(--k-brillo)]">
      <circle cx="60" cy="60" r="58" fill="var(--k-ins-fondo)" />
      <circle cx="60" cy="60" r="51" fill="none" stroke="var(--k-ins-tinta)" strokeWidth="1.5" strokeDasharray="2 4" opacity=".55" />
      <path d="M26 66 L46 38 L56 50 L68 32 L94 66 Z" fill="var(--k-ins-tinta)" opacity=".9" />
      <path d="M62 38 L68 32 L74 41 L69 39 L65 43 Z" fill="var(--k-ins-fondo)" />
      <circle cx="84" cy="36" r="3" fill="var(--k-ins-tinta)" />
      <path d="M60 92 C50 84 38 82 26 84 L26 68 C38 66 50 68 60 76 C70 68 82 66 94 68 L94 84 C82 82 70 84 60 92 Z" fill="var(--k-ins-fondo)" stroke="var(--k-ins-tinta)" strokeWidth="3" strokeLinejoin="round" />
      <path d="M60 76 L60 92" stroke="var(--k-ins-tinta)" strokeWidth="3" />
    </svg>
  );
}

export function InsigniaMini({ tema }: { tema: TemaQuiosco }) {
  return <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--k-ins-fondo)]"><Insignia tema={tema} size={36} /></span>;
}

/** Fondo: degradado, estrellas suaves y silueta de montañas abajo. */
export function FondoQuiosco({ tema }: { tema: TemaQuiosco }) {
  const estrellas = [[8, 12], [22, 30], [37, 8], [52, 22], [66, 10], [81, 26], [92, 14], [14, 48], [88, 46], [30, 60], [72, 56], [58, 40]];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[linear-gradient(180deg,var(--k-fondo-a),var(--k-fondo-b))]" />
      <div className="absolute top-[-10%] left-1/2 h-[60%] w-[120%] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,var(--k-brillo),transparent)]" />
      {tema.estrellas && estrellas.map(([x, y], i) => (
        <span key={i} className="absolute text-[var(--k-texto)]" style={{ left: `${x}%`, top: `${y}%`, opacity: 0.18 + (i % 3) * 0.1, fontSize: 8 + (i % 3) * 3 }}>✦</span>
      ))}
      <svg viewBox="0 0 400 80" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-28 w-full">
        <path d="M0 80 L0 52 L28 36 L50 50 L80 22 L110 46 L140 30 L170 48 L205 18 L240 44 L270 28 L300 50 L330 26 L365 46 L400 30 L400 80 Z" fill="var(--k-montanas)" opacity=".75" />
        <path d="M0 80 L0 64 L40 50 L75 62 L120 44 L160 62 L200 48 L245 64 L290 46 L335 62 L370 52 L400 60 L400 80 Z" fill="var(--k-montanas)" />
      </svg>
    </div>
  );
}

export function BotonK({ variante = 'solido', className = '', ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'solido' | 'tinte' | 'enlace' }) {
  const v = {
    solido: 'bg-[var(--k-acc)] text-[var(--k-sobre)] hover:brightness-110 min-h-12 rounded-2xl px-5 font-bold',
    tinte: `${TINTE} text-[var(--k-texto)] ring-1 ${BORDE_ACC} hover:brightness-125 min-h-11 rounded-xl px-4 font-semibold`,
    enlace: 'min-h-11 px-2 font-semibold text-[var(--k-acc)] underline underline-offset-4',
  }[variante];
  return <button {...p} className={`inline-flex items-center justify-center gap-2 text-sm transition disabled:opacity-40 ${v} ${className}`} />;
}

export function PanelK({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl bg-[var(--k-sup)] p-4 ring-1 ring-[var(--k-borde)] sm:p-5 ${className}`}>{children}</div>;
}

/** Cabecera de un paso: flecha atrás, «Pas X de Y», título en el color de la acción y barra de progreso. */
export function CabeceraPaso({ paso, total, titulo, subtitulo, onAtras }:
  { paso: number; total: number; titulo: string; subtitulo: string; onAtras: () => void }) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <button aria-label="Tornar enrè" onClick={onAtras}
        className={`grid size-12 shrink-0 place-items-center rounded-2xl ${TINTE} text-[var(--k-acc)] ring-1 ${BORDE_ACC}`}>
        <ArrowLeft size={22} />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-semibold text-[var(--k-acc)]">Pas {paso} de {total}</p>
          <div className="h-1 w-20 overflow-hidden rounded-full bg-[var(--k-borde)]" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={paso}>
            <div className="h-full rounded-full bg-[var(--k-acc)] transition-all" style={{ width: `${(paso / total) * 100}%` }} />
          </div>
        </div>
        <h2 className="font-serif text-3xl font-bold text-[var(--k-acc)]">{titulo}</h2>
        <p className="text-sm text-[var(--k-suave)]">{subtitulo}</p>
      </div>
    </div>
  );
}

/**
 * Campo para lector USB (teclado + Enter). Por defecto `inputMode="none"` para que en una
 * tableta no salga el teclado; «Escriuer eth còdi» lo activa.
 */
export function EscanerK({ etiqueta, boton, onLeer, ejemplos = [], valorInicial = '' }:
  { etiqueta: string; boton: string; onLeer: (c: string) => void; ejemplos?: { c: string; nota: string }[]; valorInicial?: string }) {
  const [valor, setValor] = useState(valorInicial);
  const [teclado, setTeclado] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div>
      <form onSubmit={e => { e.preventDefault(); if (valor.trim()) onLeer(valor); }}>
        <label className="block text-center text-sm font-semibold text-[var(--k-texto)]">
          {etiqueta}
          <input ref={ref} autoFocus value={valor} onChange={e => setValor(e.target.value)} placeholder={etiqueta} autoComplete="off"
            inputMode={teclado ? 'text' : 'none'}
            className="mt-2 min-h-13 w-full rounded-2xl bg-[var(--k-sup2)] px-4 font-mono text-lg text-[var(--k-texto)] uppercase ring-2 ring-[color-mix(in_srgb,var(--k-acc)_70%,transparent)] outline-none placeholder:font-sans placeholder:normal-case placeholder:text-[var(--k-suave)] focus:ring-[var(--k-acc)]" />
        </label>
        <BotonK type="submit" disabled={!valor.trim()} className="mt-3 w-full">{boton} <ArrowRight size={18} /></BotonK>
      </form>
      <div className="mt-2 text-center">
        <BotonK variante="enlace" onClick={() => { setTeclado(true); ref.current?.focus(); }}><Keyboard size={15} /> Escriuer eth còdi</BotonK>
      </div>
      <p className="mt-1 flex items-start justify-center gap-2 text-center text-xs text-[var(--k-suave)]">
        <Barcode size={16} className="shrink-0" /> Lector USB: escaneja dirèctament. Per escriuer, tòca eth camp o «Escriuer eth còdi».
      </p>
      {ejemplos.length > 0 && (
        <div className="mt-4 border-t border-dashed border-[var(--k-borde)] pt-3">
          <p className="mb-2 text-[11px] font-semibold tracking-wide text-[var(--k-suave)] uppercase">Demo · escaneja un exemple</p>
          <div className="flex flex-wrap gap-2">
            {ejemplos.map(x => (
              <button key={x.c} onClick={() => { setValor(x.c); onLeer(x.c); }}
                className="flex min-h-11 flex-col items-start justify-center rounded-xl bg-[var(--k-sup2)] px-3 py-1 text-left ring-1 ring-[var(--k-borde)] hover:ring-[var(--k-acc)]">
                <span className="font-mono text-sm font-semibold text-[var(--k-texto)]">{x.c}</span>
                <span className="text-[11px] text-[var(--k-suave)]">{x.nota}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function EtiquetaK({ children, tono = 'acc' }: { children: ReactNode; tono?: 'acc' | 'ok' | 'error' | 'avis' | 'neutro' }) {
  const t = {
    acc: `${TINTE} text-[var(--k-acc)]`,
    ok: 'bg-[#3cbf85]/18 text-[#7fe0b0]',
    error: 'bg-[#ef6b5e]/20 text-[#ffaaa0]',
    avis: 'bg-[#efb04a]/18 text-[#f7cf85]',
    neutro: 'bg-[var(--k-sup2)] text-[var(--k-suave)]',
  }[tono];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${t}`}>{children}</span>;
}

export function AvisoK({ children, tono = 'error' }: { children: ReactNode; tono?: 'error' | 'avis' }) {
  return (
    <div role="alert" className={`rounded-2xl px-4 py-3 text-sm font-semibold ${tono === 'error' ? 'bg-[#ef6b5e]/15 text-[#ffb3aa] ring-1 ring-[#ef6b5e]/40' : 'bg-[#efb04a]/15 text-[#f7d08a] ring-1 ring-[#efb04a]/40'}`}>
      {children}
    </div>
  );
}
