import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

export function Boton({ variante = 'primario', className = '', ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'primario' | 'secundario' | 'peligro' | 'suave' }) {
  const estilos = {
    primario: 'bg-marca text-white hover:bg-marca-fosc',
    secundario: 'bg-superficie text-marca ring-1 ring-linha hover:bg-fons',
    peligro: 'bg-error text-white hover:opacity-90',
    suave: 'bg-transparent text-marca hover:bg-marca/5',
  }[variante];
  return <button {...p} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:opacity-45 ${estilos} ${className}`} />;
}

export function Tarjeta({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-superficie p-4 shadow-sm ring-1 ring-linha ${className}`}>{children}</div>;
}

export type Tono = 'neutro' | 'ok' | 'avis' | 'error' | 'marca' | 'info' | 'lila';

export function Etiqueta({ children, tono = 'neutro' }: { children: ReactNode; tono?: Tono }) {
  const t = {
    neutro: 'bg-fons text-suau', ok: 'bg-ok-suau text-ok', avis: 'bg-avis-suau text-avis',
    error: 'bg-error-suau text-error', marca: 'bg-marca text-white', info: 'bg-info-suau text-info', lila: 'bg-lila-suau text-lila',
  }[tono];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold tracking-wide ${t}`}>{children}</span>;
}

/**
 * Diálogo: en el móvil es una hoja inferior opaca que ocupa casi toda la altura
 * (cabecera fija, contenido con scroll); en escritorio, una ventana centrada.
 */
export function Modal({ titulo, children, onCerrar, completo = false }: { titulo: string; children: ReactNode; onCerrar: () => void; completo?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-tinta/55 sm:items-center sm:p-4" onClick={onCerrar}>
      <div role="dialog" aria-modal="true" aria-label={titulo}
        className={`flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-superficie shadow-xl sm:rounded-3xl ${completo ? 'h-[94dvh] sm:h-auto sm:max-h-[90dvh]' : 'max-h-[94dvh] sm:max-h-[90dvh]'}`}
        onClick={e => e.stopPropagation()}>
        <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-linha sm:hidden" />
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-linha px-5 py-2">
          <h2 className="text-lg font-bold">{titulo}</h2>
          <button aria-label="Barrar" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-fons" onClick={onCerrar}><X size={20} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  );
}

/** Control segmentado (p. ex. «Jo / Substitucion / Classa anullada»). */
export function Segmentado<T extends string>({ valor, opciones, onCambio, etiqueta }: { valor: T; opciones: { v: T; t: string }[]; onCambio: (v: T) => void; etiqueta: string }) {
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-suau">{etiqueta}</p>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${opciones.length}, minmax(0, 1fr))` }}>
        {opciones.map(o => (
          <button key={o.v} type="button" aria-pressed={valor === o.v} onClick={() => onCambio(o.v)}
            className={`min-h-11 rounded-xl px-2 text-sm font-semibold ring-1 ${valor === o.v ? 'bg-marca-suau text-marca-fosc ring-marca' : 'bg-superficie text-suau ring-linha'}`}>{o.t}</button>
        ))}
      </div>
    </div>
  );
}

/** Selector de mes con flechas. */
export function SelectorMes({ mes, meses, onCambio, texto }: { mes: string; meses: string[]; onCambio: (m: string) => void; texto: (m: string) => string }) {
  const i = meses.indexOf(mes);
  return (
    <div className="flex items-center gap-1 rounded-xl bg-superficie p-0.5 ring-1 ring-linha">
      <button aria-label="Mes anterior" disabled={i <= 0} onClick={() => onCambio(meses[i - 1])} className="grid size-11 place-items-center rounded-lg disabled:opacity-30"><ChevronLeft size={18} /></button>
      <span className="min-w-28 flex-1 text-center text-sm font-bold capitalize">{texto(mes)}</span>
      <button aria-label="Mes seguent" disabled={i >= meses.length - 1} onClick={() => onCambio(meses[i + 1])} className="grid size-11 place-items-center rounded-lg disabled:opacity-30"><ChevronRight size={18} /></button>
    </div>
  );
}

export function Selector<T extends string>({ valor, opciones, onCambio, etiqueta }:
  { valor: T; opciones: { v: T; t: string }[]; onCambio: (v: T) => void; etiqueta: string }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-suau">
      {etiqueta}
      <select value={valor} onChange={e => onCambio(e.target.value as T)}
        className="min-h-11 min-w-0 rounded-xl bg-superficie px-3 text-sm font-medium text-tinta ring-1 ring-linha">
        {opciones.map(o => <option key={o.v} value={o.v}>{o.t}</option>)}
      </select>
    </label>
  );
}

export function Campo({ etiqueta, className = '', ...p }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 text-xs font-semibold text-suau ${className}`}>
      {etiqueta}
      <input {...p} className="min-h-11 min-w-0 rounded-xl bg-superficie px-3 text-sm font-medium text-tinta ring-1 ring-linha" />
    </label>
  );
}

export function Kpi({ titulo, valor, nota, tono }: { titulo: string; valor: ReactNode; nota?: ReactNode; tono?: 'avis' | 'error' | 'ok' }) {
  const c = tono === 'avis' ? 'text-avis' : tono === 'error' ? 'text-error' : tono === 'ok' ? 'text-ok' : 'text-tinta';
  return (
    <Tarjeta>
      <p className="text-xs font-semibold text-suau">{titulo}</p>
      <p className={`mt-1 text-lg font-extrabold sm:text-2xl ${c}`}>{valor}</p>
      {nota && <p className="mt-0.5 text-xs text-suau">{nota}</p>}
    </Tarjeta>
  );
}

/** Tabla con desplazamiento horizontal propio: la página nunca desborda en el móvil. */
export function Tabla({ cabecera, children }: { cabecera: string[]; children: ReactNode }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full min-w-[36rem] text-left text-sm">
        <thead className="text-xs text-suau">
          <tr>{cabecera.map(c => <th key={c} className="whitespace-nowrap px-2 py-2 font-semibold">{c}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-linha">{children}</tbody>
      </table>
    </div>
  );
}
