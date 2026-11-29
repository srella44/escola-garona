import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AlertTriangle, Check, Keyboard, X } from 'lucide-react';
import type { TemaQuiosco } from '../temas';
import { RESPUESTA } from '../temas';

/* Piezas visuales del quiosco (tema oscuro, colores por variables CSS del tema). Zonas táctiles ≥ 64 px. */

export const TINTE = 'bg-[color-mix(in_srgb,var(--k-acc)_16%,transparent)]';
export const BORDE_ACC = 'ring-[color-mix(in_srgb,var(--k-acc)_55%,transparent)]';

/** Insignia genérica: libro abierto bajo montañas, dentro de un círculo. Sin nombres de personas. */
export function Insignia({ tema, size = 132 }: { tema: TemaQuiosco; size?: number }) {
  if (tema.logo) return <img src={tema.logo} alt="" width={size} height={size} className="rounded-full" />;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden>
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

/** Fondo estático: degradado, estrellas suaves y montañas en SVG. Sin desenfoques ni animaciones. */
export function FondoQuiosco({ tema }: { tema: TemaQuiosco }) {
  const estrellas = [[8, 12], [22, 30], [37, 8], [52, 22], [66, 10], [81, 26], [92, 14], [14, 48], [88, 46], [30, 60], [72, 56], [58, 40]];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[linear-gradient(180deg,var(--k-fondo-a),var(--k-fondo-b))]" />
      {tema.estrellas && estrellas.map(([x, y], i) => (
        <span key={i} className="absolute text-[var(--k-texto)]" style={{ left: `${x}%`, top: `${y}%`, opacity: 0.14 + (i % 3) * 0.08, fontSize: 8 + (i % 3) * 3 }}>✦</span>
      ))}
      <svg viewBox="0 0 400 80" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-20 w-full">
        <path d="M0 80 L0 52 L28 36 L50 50 L80 22 L110 46 L140 30 L170 48 L205 18 L240 44 L270 28 L300 50 L330 26 L365 46 L400 30 L400 80 Z" fill="var(--k-montanas)" opacity=".75" />
        <path d="M0 80 L0 64 L40 50 L75 62 L120 44 L160 62 L200 48 L245 64 L290 46 L335 62 L370 52 L400 60 L400 80 Z" fill="var(--k-montanas)" />
      </svg>
    </div>
  );
}

export function BotonK({ variante = 'solido', className = '', ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'solido' | 'tinte' | 'contorno' }) {
  const v = {
    solido: 'bg-[var(--k-acc)] text-[var(--k-sobre)] hover:brightness-110',
    tinte: `${TINTE} text-[var(--k-texto)] ring-1 ${BORDE_ACC} hover:brightness-125`,
    contorno: 'bg-[var(--k-sup)] text-[var(--k-texto)] ring-1 ring-[var(--k-borde)] hover:brightness-125',
  }[variante];
  return <button {...p} className={`inline-flex min-h-16 min-w-16 items-center justify-center gap-2 rounded-2xl px-5 text-lg font-bold transition disabled:opacity-40 ${v} ${className}`} />;
}

export function PanelK({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl bg-[var(--k-sup)] p-4 ring-1 ring-[var(--k-borde)] sm:p-5 ${className}`}>{children}</div>;
}

export function EtiquetaK({ children, tono = 'acc', className = '' }: { children: ReactNode; tono?: 'acc' | 'ok' | 'error' | 'avis' | 'neutro'; className?: string }) {
  const t = {
    acc: `${TINTE} text-[var(--k-acc)]`,
    ok: 'bg-[var(--k-ok-f)] text-[var(--k-ok-t)]',
    error: 'bg-[var(--k-err-f)] text-[var(--k-err-t)]',
    avis: 'bg-[var(--k-avis-f)] text-[var(--k-avis-t)]',
    neutro: 'bg-[var(--k-sup2)] text-[var(--k-suave)]',
  }[tono];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${t} ${className}`}>{children}</span>;
}

/**
 * Lector de códigos USB: se comporta como un teclado que escribe el código y pulsa Enter.
 * Se escucha en toda la ventana (no hace falta un campo enfocado ni elegir modo antes), salvo
 * cuando la persona escribe en un campo de texto. El Enter del lector se anula para que no
 * active el botón que tuviera el foco.
 */
export function useLectorCodigos(onCodigo: (codigo: string) => void, activo = true) {
  const ref = useRef(onCodigo);
  useEffect(() => { ref.current = onCodigo; });
  useEffect(() => {
    if (!activo) return;
    let buffer = '';
    let t: number | undefined;
    const tecla = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (e.key === 'Enter') {
        if (buffer.trim().length >= 3) { e.preventDefault(); ref.current(buffer.trim()); }
        buffer = '';
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        buffer += e.key;
        window.clearTimeout(t);
        t = window.setTimeout(() => { buffer = ''; }, 800);
      }
    };
    window.addEventListener('keydown', tecla, true);
    return () => { window.removeEventListener('keydown', tecla, true); window.clearTimeout(t); };
  }, [activo]);
}

/** Entrada manual del código (sin lector): aquí sí aparece el teclado en pantalla. */
export function EntradaManual({ onCodigo, onCerrar }: { onCodigo: (c: string) => void; onCerrar: () => void }) {
  const [valor, setValor] = useState('');
  return (
    <div className="absolute inset-0 z-30 flex items-start justify-center bg-black/60 p-3 sm:items-center" onClick={onCerrar}>
      <form role="dialog" aria-modal="true" aria-label="Escriuer eth còdi" onClick={e => e.stopPropagation()}
        onSubmit={e => { e.preventDefault(); if (valor.trim()) { onCodigo(valor.trim()); onCerrar(); } }}
        className="w-full max-w-xl rounded-3xl bg-[var(--k-sup)] p-4 text-[var(--k-texto)] ring-1 ring-[var(--k-borde)]">
        <div className="mb-3 flex items-center gap-3">
          <Keyboard size={24} className="shrink-0 text-[var(--k-acc)]" />
          <p className="flex-1 text-xl font-bold">Escriu eth còdi deth carnet o deth libre</p>
          <button type="button" aria-label="Barrar" onClick={onCerrar} className="grid size-16 shrink-0 place-items-center rounded-2xl ring-1 ring-[var(--k-borde)]"><X size={26} /></button>
        </div>
        <div className="flex gap-2">
          <input autoFocus value={valor} onChange={e => setValor(e.target.value)} placeholder="EG-000000 · 4AU-000000 · ISBN" autoComplete="off" aria-label="Còdi"
            className="min-h-16 w-full min-w-0 rounded-2xl bg-[var(--k-sup2)] px-4 font-mono text-2xl uppercase ring-2 ring-[var(--k-acc)] outline-none placeholder:font-sans placeholder:text-base placeholder:normal-case placeholder:text-[var(--k-suave)]" />
          <BotonK type="submit" disabled={!valor.trim()} className="shrink-0"><Check size={22} /> D’acòrd</BotonK>
        </div>
      </form>
    </div>
  );
}

/**
 * Pantalla de respuesta: bloque de color sólido, icono y texto enormes, legible a 1 m y sin sonido.
 * Se cierra sola (barra de tiempo), al tocar «D’acòrd» o al escanear otra cosa.
 * Tocar dentro reinicia el tiempo (p. ej. mientras se elige la valoración).
 */
export function PantallaRespuesta({ tono, icono, titulo, children, acciones, segundos, onCerrar }: {
  tono: keyof typeof RESPUESTA; icono: ReactNode; titulo: string; children?: ReactNode; acciones?: ReactNode; segundos: number; onCerrar: () => void;
}) {
  const c = RESPUESTA[tono];
  const [vuelta, setVuelta] = useState(0);
  const cerrar = useRef(onCerrar);
  useEffect(() => { cerrar.current = onCerrar; });
  useEffect(() => {
    const t = window.setTimeout(() => cerrar.current(), segundos * 1000);
    return () => window.clearTimeout(t);
  }, [segundos, vuelta]);
  return (
    <div role={tono === 'error' ? 'alert' : 'status'} aria-live="assertive" onPointerDown={() => setVuelta(v => v + 1)}
      className="absolute inset-0 z-20 flex flex-col" style={{ background: c.fondo, color: c.texto }}>
      <div className="respuesta flex min-h-0 flex-1 flex-col items-center justify-center gap-2 overflow-y-auto px-5 py-3 text-center">
        <div className="flex items-center justify-center gap-4 [@media(min-height:561px)]:flex-col [@media(min-height:561px)]:gap-2">
          <div className="grid size-14 shrink-0 place-items-center rounded-full [@media(min-height:561px)]:size-24 [&_svg]:size-[60%]" style={{ background: c.texto, color: c.fondo }}>{icono}</div>
          <p className="text-4xl leading-tight font-extrabold [@media(min-height:561px)]:text-5xl">{titulo}</p>
        </div>
        {children}
        {acciones && <div className="mt-2 flex w-full max-w-2xl flex-wrap items-center justify-center gap-3">{acciones}</div>}
      </div>
      <div aria-hidden className="mx-auto mb-3 h-2 w-full max-w-md shrink-0 overflow-hidden rounded-full" style={{ background: `color-mix(in srgb, ${c.texto} 25%, transparent)` }}>
        <div key={vuelta} className="barra-tiempo h-full origin-left rounded-full" style={{ background: c.texto, animationDuration: `${segundos}s` }} />
      </div>
    </div>
  );
}

/** Botón sobre la pantalla de respuesta (blanco sobre el color, o al revés). */
export function BotonRespuesta({ tono, principal = false, className = '', ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { tono: keyof typeof RESPUESTA; principal?: boolean }) {
  const c = RESPUESTA[tono];
  return (
    <button {...p} style={principal ? { background: c.texto, color: c.fondo } : { boxShadow: `inset 0 0 0 2px ${c.texto}`, color: c.texto }}
      className={`inline-flex min-h-16 min-w-40 items-center justify-center gap-2 rounded-2xl px-6 text-xl font-bold ${className}`} />
  );
}

export function AvisoK({ children, tono = 'error', className = '' }: { children: ReactNode; tono?: 'error' | 'avis'; className?: string }) {
  return (
    <div role="alert" className={`flex items-start gap-3 rounded-2xl px-4 py-3 text-base font-semibold ${tono === 'error' ? 'bg-[var(--k-err-f)] text-[var(--k-err-t)]' : 'bg-[var(--k-avis-f)] text-[var(--k-avis-t)]'} ${className}`}>
      <AlertTriangle size={22} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
