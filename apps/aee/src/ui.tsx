import { useEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { Check, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import type { EstadoLiq } from '@garona/reglas-aee';
import type { Aviso } from './datos';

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
  const ref = useRef<HTMLDivElement>(null);
  const cerrar = useRef(onCerrar);
  cerrar.current = onCerrar;
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar.current(); };
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('keydown', tecla); previo?.focus?.(); };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-tinta/55 sm:items-center sm:p-4" onClick={onCerrar}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={titulo}
        className={`flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-superficie shadow-xl outline-none sm:rounded-3xl ${completo ? 'h-[94dvh] sm:h-auto sm:max-h-[90dvh]' : 'max-h-[94dvh] sm:max-h-[90dvh]'}`}
        onClick={e => e.stopPropagation()}>
        <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-linha sm:hidden" />
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-linha px-5 py-1">
          <h2 className="min-w-0 truncate text-lg font-bold">{titulo}</h2>
          <button aria-label="Barrar" className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-fons" onClick={onCerrar}><X size={20} /></button>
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

/** Bloque de tareas: título con contador y acción opcional; si no hay nada, no se pinta (principio 3). */
export function Seccion({ titulo, n, accion, children, id }: { titulo: string; n?: number; accion?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section aria-labelledby={id} className="overflow-hidden rounded-2xl bg-superficie ring-1 ring-linha">
      <header className="flex min-h-12 items-center gap-2 border-b border-linha px-4 py-1.5">
        <h2 id={id} className="min-w-0 flex-1 text-sm font-bold">{titulo}{n !== undefined && <span className="ml-1.5 rounded-full bg-fons px-2 py-0.5 text-xs text-suau">{n}</span>}</h2>
        {accion}
      </header>
      {children}
    </section>
  );
}

/** Píldora de filtro (toggle). */
export function Pildora({ activa, onClick, children, tono }: { activa: boolean; onClick: () => void; children: ReactNode; tono?: 'error' }) {
  const on = tono === 'error' ? 'bg-error text-white ring-error' : 'bg-marca text-white ring-marca';
  return (
    <button type="button" aria-pressed={activa} onClick={onClick}
      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-semibold ring-1 ${activa ? on : 'bg-superficie text-suau ring-linha hover:bg-fons'}`}>
      {children}
    </button>
  );
}

export function Buscador({ valor, onCambio, placeholder, etiqueta }: { valor: string; onCambio: (v: string) => void; placeholder: string; etiqueta: string }) {
  return (
    <label className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl bg-superficie px-3 ring-1 ring-linha focus-within:ring-2 focus-within:ring-marca">
      <Search size={16} className="shrink-0 text-suau" aria-hidden />
      <span className="sr-only">{etiqueta}</span>
      <input type="search" className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder={placeholder} value={valor} onChange={e => onCambio(e.target.value)} />
      {valor && <button type="button" aria-label="Escafar" className="-mr-2 grid size-11 place-items-center text-suau" onClick={() => onCambio('')}><X size={16} /></button>}
    </label>
  );
}

export const iniciales = (n: string) => n.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase();

export function Avatar({ nombre, tono = 'neutro' }: { nombre: string; tono?: 'neutro' | 'ok' | 'error' | 'marca' }) {
  const c = { neutro: 'bg-fons text-suau', ok: 'bg-ok text-white', error: 'bg-error text-white', marca: 'bg-marca-suau text-marca-fosc' }[tono];
  return <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold ${c}`}>{iniciales(nombre)}</span>;
}

/** Línea vacía discreta (nada de tarjetas vacías). */
export function Vacio({ children }: { children: ReactNode }) {
  return <p className="px-4 py-3 text-sm text-suau">{children}</p>;
}

export const ESTADOS_LIQ: EstadoLiq[] = ['Borrador', 'Enviada', 'Revisada', 'Pagada'];
export const TXT_LIQ: Record<EstadoLiq, string> = { Borrador: 'Borrador', Enviada: 'Manada', Revisada: 'Barrada', Pagada: 'Pagada' };
export const TONO_LIQ: Record<EstadoLiq, Tono> = { Borrador: 'neutro', Enviada: 'info', Revisada: 'avis', Pagada: 'ok' };

/** Progreso de una liquidación en 4 puntos, con el estado en texto (color + texto). */
export function PasosLiq({ estado, compacto = false }: { estado: EstadoLiq; compacto?: boolean }) {
  const i = ESTADOS_LIQ.indexOf(estado);
  return (
    <span className="inline-flex items-center gap-1.5" aria-label={`Estat: ${TXT_LIQ[estado]} (${i + 1} de 4)`}>
      <span className="flex items-center gap-0.5" aria-hidden>
        {ESTADOS_LIQ.map((e, j) => <span key={e} className={`h-1.5 rounded-full ${compacto ? 'w-2.5' : 'w-4'} ${j <= i ? (estado === 'Pagada' ? 'bg-ok' : 'bg-marca') : 'bg-linha'}`} />)}
      </span>
      <span className={`text-xs font-bold ${estado === 'Pagada' ? 'text-ok' : estado === 'Borrador' ? 'text-suau' : 'text-marca-fosc'}`}>{TXT_LIQ[estado]}</span>
    </span>
  );
}

/** Aviso inferior con «Desfèr» cuando la acción se puede deshacer (principio 7). */
export function Toast({ aviso, deshacer, cerrar, conNav }: { aviso: Aviso | null; deshacer: () => void; cerrar: () => void; conNav: boolean }) {
  if (!aviso) return null;
  return (
    <div role="status" className={`fixed inset-x-4 z-[60] mx-auto flex max-w-md items-center gap-2 rounded-2xl py-1.5 pl-4 pr-1.5 text-sm font-semibold shadow-lg ${conNav ? 'bottom-20 lg:bottom-4' : 'bottom-24'} ${aviso.tipo === 'ok' ? 'bg-marca-fosc text-white' : 'bg-error text-white'}`}>
      {aviso.tipo === 'ok' && <Check size={16} className="shrink-0" aria-hidden />}
      <span className="min-w-0 flex-1 py-1.5">{aviso.texto}</span>
      {aviso.deshacer
        ? <button className="min-h-11 shrink-0 rounded-xl px-3 font-bold text-acent underline-offset-2 hover:underline" onClick={deshacer}>Desfèr</button>
        : <button aria-label="Barrar avís" className="grid size-11 shrink-0 place-items-center rounded-xl" onClick={cerrar}><X size={16} /></button>}
    </div>
  );
}

/** Indicador discreto mientras se guarda (las acciones que no se pueden deshacer no se pintan antes de tiempo). */
export function Guardando({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-2 z-[70] flex justify-center">
      <span className="flex items-center gap-2 rounded-full bg-tinta/85 px-3 py-1.5 text-xs font-bold text-white shadow">
        <span className="size-2 animate-pulse rounded-full bg-acent motion-reduce:animate-none" aria-hidden /> Sauvant…
      </span>
    </div>
  );
}
