import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { Star, X } from 'lucide-react';

export function Boton({ variante = 'primario', className = '', ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'primario' | 'secundario' | 'peligro' | 'suave' }) {
  const estilos = {
    primario: 'bg-petroli text-white hover:bg-petroli-fosc',
    secundario: 'bg-superficie text-petroli ring-1 ring-linha hover:bg-fons',
    peligro: 'bg-error text-white hover:opacity-90',
    suave: 'bg-transparent text-petroli hover:bg-petroli/5',
  }[variante];
  return <button {...p} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:opacity-45 ${estilos} ${className}`} />;
}

export function Tarjeta({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-superficie p-4 shadow-sm ring-1 ring-linha ${className}`}>{children}</div>;
}

export function Etiqueta({ children, tono = 'neutro' }: { children: ReactNode; tono?: 'neutro' | 'ok' | 'avis' | 'error' | 'petroli' }) {
  const t = {
    neutro: 'bg-fons text-suau', ok: 'bg-ok-suau text-ok', avis: 'bg-avis-suau text-avis',
    error: 'bg-error-suau text-error', petroli: 'bg-petroli text-white',
  }[tono];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold tracking-wide ${t}`}>{children}</span>;
}

export function Modal({ titulo, children, onCerrar }: { titulo: string; children: ReactNode; onCerrar: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-tinta/40 p-0 sm:items-center sm:p-4" onClick={onCerrar}>
      <div role="dialog" aria-modal="true" aria-label={titulo} className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-superficie p-5 shadow-xl sm:rounded-3xl" onClick={e => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-4">
          <h2 className="text-lg font-bold">{titulo}</h2>
          <button aria-label="Barrar" className="grid size-11 place-items-center rounded-full hover:bg-fons" onClick={onCerrar}><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Selector<T extends string>({ valor, opciones, onCambio, etiqueta }:
  { valor: T; opciones: { v: T; t: string }[]; onCambio: (v: T) => void; etiqueta: string }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-semibold text-suau">
      {etiqueta}
      <select value={valor} onChange={e => onCambio(e.target.value as T)}
        className="min-h-11 rounded-xl bg-superficie px-3 text-sm font-medium text-tinta ring-1 ring-linha">
        {opciones.map(o => <option key={o.v} value={o.v}>{o.t}</option>)}
      </select>
    </label>
  );
}

export function Campo({ etiqueta, className = '', ...p }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 text-xs font-semibold text-suau ${className}`}>
      {etiqueta}
      <input {...p} className="min-h-11 w-full min-w-0 rounded-xl bg-superficie px-3 text-sm font-medium text-tinta ring-1 ring-linha placeholder:text-suau/70" />
    </label>
  );
}

/**
 * Marcador de portada: una cubierta de color con el título impreso, como un libro de verdad
 * (no se cargan imágenes externas). El tamaño de letra sigue al ancho de la portada.
 * `compacta`: solo las iniciales, para miniaturas de 48 px.
 */
export function Portada({ titulo, autor, color, className = '', compacta = false }:
  { titulo: string; autor?: string; color: string; className?: string; compacta?: boolean }) {
  if (compacta) {
    const iniciales = titulo.split(/\s+/).filter(p => p.length > 2).slice(0, 2).map(p => p[0]).join('').toUpperCase();
    return (
      <div aria-hidden className={`relative grid aspect-[3/4] place-items-center overflow-hidden rounded-md font-serif text-lg font-bold text-white ${className}`} style={{ background: color }}>
        <span className="absolute inset-y-0 left-0 w-1.5 bg-black/20" />{iniciales}
      </div>
    );
  }
  return (
    <div aria-hidden className={`@container relative aspect-[3/4] overflow-hidden rounded-lg text-white shadow-sm ${className}`} style={{ background: color }}>
      <span className="absolute inset-y-0 left-0 w-[7%] bg-black/20" />
      <span className="absolute inset-y-0 left-[7%] w-px bg-white/30" />
      <div className="flex h-full flex-col py-[11%] pr-[8%] pl-[15%]">
        <p lang="oc" className="line-clamp-5 font-serif text-[12cqw] leading-[1.1] font-bold break-words hyphens-auto">{titulo}</p>
        <span className="mt-[8%] h-px w-1/3 bg-white/50" />
        {autor && <p className="mt-auto truncate text-[8cqw] font-semibold text-white/85">{autor}</p>}
      </div>
    </div>
  );
}

export function Estrellas({ media, n }: { media: number; n?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-avis" aria-label={`${media.toFixed(1)} de 5`}>
      {[1, 2, 3, 4, 5].map(i => <Star key={i} size={13} fill={i <= Math.round(media) ? 'currentColor' : 'none'} />)}
      {n !== undefined && <span className="ml-1 text-xs font-semibold text-suau">{media.toFixed(1)} · {n}</span>}
    </span>
  );
}

export function Pestanas<T extends string>({ valor, opciones, onCambio, className = '' }:
  { valor: T; opciones: { v: T; t: string; n?: number }[]; onCambio: (v: T) => void; className?: string }) {
  return (
    <div role="tablist" className={`flex gap-1 overflow-x-auto rounded-2xl bg-superficie p-1 ring-1 ring-linha ${className}`}>
      {opciones.map(o => (
        <button key={o.v} role="tab" aria-selected={valor === o.v} onClick={() => onCambio(o.v)}
          className={`flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3 text-sm font-semibold ${valor === o.v ? 'bg-petroli text-white' : 'text-suau hover:bg-fons'}`}>
          {o.t}{o.n !== undefined && <span className={`rounded-full px-1.5 text-xs ${valor === o.v ? 'bg-white/20' : 'bg-fons'}`}>{o.n}</span>}
        </button>
      ))}
    </div>
  );
}
