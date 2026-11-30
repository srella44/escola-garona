import { useEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { Check, ChevronLeft, ChevronRight, Search, X, type LucideIcon } from 'lucide-react';
import type { EstadoLiq } from '@garona/reglas-aee';
import type { Aviso } from './datos';

/*
 * Primitivas con el lenguaje de «Mister»: fondo gris claro, tarjetas blancas con borde fino,
 * una tarjeta oscura para lo más importante, negro para lo seleccionado y el verde de la AEE
 * solo para la acción principal.
 */

export function Boton({ variante = 'primario', className = '', ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'primario' | 'secundario' | 'peligro' | 'suave' | 'oscuro' }) {
  const estilos = {
    primario: 'bg-marca text-white hover:bg-marca-fosc',
    secundario: 'border border-linha bg-superficie text-tinta hover:bg-fons',
    peligro: 'bg-error text-white hover:opacity-90',
    suave: 'bg-transparent text-marca hover:bg-bosc-suau',
    oscuro: 'bg-bosc text-white hover:bg-black',
  }[variante];
  return <button {...p} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:opacity-40 ${estilos} ${className}`} />;
}

/** Botón principal de la pantalla: ancho completo, verde, al alcance del pulgar. */
export function BotonGrande({ icono: Icono, children, className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { icono?: LucideIcon }) {
  return (
    <button type="button" {...p} className={`accion flex min-h-13 w-full items-center justify-center gap-2 rounded-xl px-4 shadow-sm transition disabled:opacity-40 ${className}`}>
      {Icono && <Icono size={19} aria-hidden />}{children}
    </button>
  );
}

export function Tarjeta({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-linha bg-superficie p-4 ${className}`}>{children}</div>;
}

/** Rótulo pequeño en mayúsculas con icono (cabecera de tarjeta, como «PRÒXIM PARTIT»). */
export function Rotulo({ icono: Icono, children, claro = false }: { icono?: LucideIcon; children: ReactNode; claro?: boolean }) {
  return (
    <span className={`flex min-w-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider ${claro ? 'text-white/70' : 'text-suau'}`}>
      {Icono && <Icono size={15} aria-hidden className="shrink-0" />}<span className="truncate">{children}</span>
    </span>
  );
}

/**
 * Tarjeta oscura: lo más importante de la pantalla (la clase de ahora, lo más urgente).
 * `pie` es una fila de acciones separada por una línea, como en la ficha de partido de Mister.
 */
export function TarjetaFosca({ children, pie, className = '', etiqueta, as: Tag = 'section' }:
  { children: ReactNode; pie?: ReactNode; className?: string; etiqueta?: string; as?: 'section' | 'div' | 'header' }) {
  return (
    <Tag aria-label={etiqueta} className={`overflow-hidden rounded-3xl bg-bosc text-white shadow-sm ${className}`}>
      <div className="px-4 py-3.5">{children}</div>
      {pie && <div className="flex border-t border-white/15 text-sm font-semibold [&>*+*]:border-l [&>*+*]:border-white/15">{pie}</div>}
    </Tag>
  );
}

/** Chip sobre la tarjeta oscura. */
export function ChipFosc({ children, tono = 'neutro' }: { children: ReactNode; tono?: 'neutro' | 'ok' | 'avis' | 'lila' | 'error' }) {
  const t = { neutro: 'bg-white/15 text-white', ok: 'bg-bosc-clar text-bosc-fosc', avis: 'bg-acent text-[#3b2a05]', lila: 'bg-[#c9b9f1] text-[#2a1c5e]', error: 'bg-[#f3a6ad] text-[#4a0c12]' }[tono];
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${t}`}>{children}</span>;
}

/** Saludo de inicio («Bon dia, …») con un icono pequeño, subtítulo y acción opcional a la derecha. */
export function Saludo({ titulo, sub, icono: Icono, accion }: { titulo: string; sub?: ReactNode; icono: LucideIcon; accion?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-superficie text-tinta ring-1 ring-linha"><Icono size={21} aria-hidden /></span>
        <div className="min-w-0">
          <h2 className="truncate text-2xl font-bold tracking-tight">{titulo}</h2>
          {sub && <p className="text-sm text-suau">{sub}</p>}
        </div>
      </div>
      {accion}
    </div>
  );
}

/** Cifra destacada (como la tarjeta «Plantilha» de Mister). Con `onClick`, toda la tarjeta lleva a su pantalla. */
export function Estadistica({ icono: Icono, titulo, valor, nota, pie, tono, onClick }:
  { icono?: LucideIcon; titulo: string; valor: ReactNode; nota?: ReactNode; pie?: ReactNode; tono?: 'ok' | 'avis' | 'error'; onClick?: () => void }) {
  const c = tono === 'avis' ? 'text-avis' : tono === 'error' ? 'text-error' : 'text-ok';
  const dentro = (
    <>
      <span className="max-sm:[&_svg]:hidden"><Rotulo icono={Icono}>{titulo}</Rotulo></span>
      <b className="mt-2.5 block text-[1.75rem] font-bold leading-none tracking-tight sm:mt-3 sm:text-[2rem]">{valor}</b>
      {nota && <span className="mt-1.5 block text-xs text-suau sm:text-sm">{nota}</span>}
      {pie && <span className={`mt-auto block pt-3 text-xs font-semibold ${c}`}>{pie}</span>}
    </>
  );
  const cls = 'flex min-w-0 flex-col rounded-2xl border border-linha bg-superficie p-3.5 text-left sm:p-5';
  return onClick
    ? <button type="button" onClick={onClick} className={`${cls} transition hover:border-tinta/30`}>{dentro}</button>
    : <div className={cls}>{dentro}</div>;
}

/** Barra fina apilada (reparto: presentes / ausentes / pendientes…). */
export function BarraApilada({ partes, total }: { partes: { n: number; color: string }[]; total: number }) {
  return (
    <div className="flex h-2.5 overflow-hidden rounded-full bg-fons" aria-hidden>
      {partes.map((p, i) => p.n > 0 && <span key={i} className={`block h-full ${p.color}`} style={{ width: `${(p.n / Math.max(1, total)) * 100}%` }} />)}
    </div>
  );
}

/** Chip de filtro con punto de color y cifra (negro cuando está elegido). */
export function Xip({ activo, onClick, punto, n, children }: { activo: boolean; onClick: () => void; punto?: string; n?: number; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={activo} onClick={onClick}
      className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold transition ${activo ? 'border-bosc bg-bosc text-white' : 'border-linha bg-superficie text-tinta hover:bg-fons'}`}>
      {punto && <i aria-hidden className={`size-2.5 rounded-full ${punto} ${activo ? 'ring-2 ring-white/70' : ''}`} />}
      {children}{n !== undefined && <b className="font-bold">{n}</b>}
    </button>
  );
}

export type Tono = 'neutro' | 'ok' | 'avis' | 'error' | 'marca' | 'info' | 'lila';

export function Etiqueta({ children, tono = 'neutro' }: { children: ReactNode; tono?: Tono }) {
  const t = {
    neutro: 'bg-fons text-suau', ok: 'bg-ok-suau text-ok', avis: 'bg-avis-suau text-avis',
    error: 'bg-error-suau text-error', marca: 'bg-marca text-white', info: 'bg-info-suau text-info', lila: 'bg-lila-suau text-lila',
  }[tono];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${t}`}>{children}</span>;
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
          <h2 className="min-w-0 truncate text-lg font-bold tracking-tight">{titulo}</h2>
          <button aria-label="Barrar" className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-fons" onClick={onCerrar}><X size={20} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  );
}

/**
 * Control segmentado como las pestañas de Mister: píldora negra para lo elegido y, opcional,
 * un subtítulo pequeño con la cifra («9 conv.»).
 */
export function Segmentado<T extends string>({ valor, opciones, onCambio, etiqueta }: { valor: T; opciones: { v: T; t: string; sub?: string }[]; onCambio: (v: T) => void; etiqueta: string }) {
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-suau">{etiqueta}</p>
      <div className="grid gap-1 rounded-2xl border border-linha bg-superficie p-1" style={{ gridTemplateColumns: `repeat(${opciones.length}, minmax(0, 1fr))` }}>
        {opciones.map(o => (
          <button key={o.v} type="button" aria-pressed={valor === o.v} onClick={() => onCambio(o.v)}
            className={`flex min-h-11 flex-col items-center justify-center rounded-xl px-2 leading-tight transition ${valor === o.v ? 'bg-bosc text-white' : 'text-tinta hover:bg-fons'}`}>
            <span className="text-sm font-bold">{o.t}</span>
            {o.sub && <span className={`text-[10px] font-semibold ${valor === o.v ? 'text-white/75' : 'text-suau'}`}>{o.sub}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Selector de mes con flechas. */
export function SelectorMes({ mes, meses, onCambio, texto }: { mes: string; meses: string[]; onCambio: (m: string) => void; texto: (m: string) => string }) {
  const i = meses.indexOf(mes);
  return (
    <div className="flex items-center gap-1 rounded-xl border border-linha bg-superficie p-0.5">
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
        className="min-h-11 min-w-0 rounded-xl border border-linha bg-superficie px-3 text-sm font-medium text-tinta">
        {opciones.map(o => <option key={o.v} value={o.v}>{o.t}</option>)}
      </select>
    </label>
  );
}

export function Campo({ etiqueta, className = '', ...p }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 text-xs font-semibold text-suau ${className}`}>
      {etiqueta}
      <input {...p} className="min-h-11 min-w-0 rounded-xl border border-linha bg-superficie px-3 text-base font-medium text-tinta outline-none focus:border-tinta sm:text-sm" />
    </label>
  );
}

export function Kpi({ titulo, valor, nota, tono }: { titulo: string; valor: ReactNode; nota?: ReactNode; tono?: 'avis' | 'error' | 'ok' }) {
  const c = tono === 'avis' ? 'text-avis' : tono === 'error' ? 'text-error' : tono === 'ok' ? 'text-ok' : 'text-tinta';
  return (
    <Tarjeta>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-suau">{titulo}</p>
      <p className={`mt-1.5 text-lg font-bold tracking-tight sm:text-2xl ${c}`}>{valor}</p>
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

/**
 * Bloque de tareas: rótulo en mayúsculas fuera de la tarjeta (como «JORNADES» en Mister), cifra
 * y acción opcional; la lista va en una tarjeta blanca. Si no hay nada, no se pinta (principio 3).
 */
export function Seccion({ titulo, n, accion, children, id, sinTarjeta = false }: { titulo: string; n?: number; accion?: ReactNode; children: ReactNode; id?: string; sinTarjeta?: boolean }) {
  return (
    <section aria-labelledby={id} className="space-y-1.5">
      <header className="flex min-h-11 items-center gap-2 px-1">
        <h2 id={id} className="min-w-0 flex-1 scroll-mt-24 text-[13px] font-semibold uppercase tracking-wide text-suau">{titulo}{n !== undefined && <span className="ml-1.5 rounded-full bg-bosc px-2 py-0.5 text-[11px] font-bold tracking-normal text-white">{n}</span>}</h2>
        {accion}
      </header>
      {sinTarjeta ? children : <div className="overflow-hidden rounded-2xl border border-linha bg-superficie">{children}</div>}
    </section>
  );
}

/** Píldora de filtro (toggle): negra cuando está elegida, como los chips de Mister. */
export function Pildora({ activa, onClick, children, tono }: { activa: boolean; onClick: () => void; children: ReactNode; tono?: 'error' }) {
  const on = tono === 'error' ? 'border-error bg-error text-white' : 'border-bosc bg-bosc text-white';
  return (
    <button type="button" aria-pressed={activa} onClick={onClick}
      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm font-semibold ${activa ? on : 'border-linha bg-superficie text-tinta hover:bg-fons'}`}>
      {children}
    </button>
  );
}

export function Buscador({ valor, onCambio, placeholder, etiqueta }: { valor: string; onCambio: (v: string) => void; placeholder: string; etiqueta: string }) {
  return (
    <label className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl border border-linha bg-superficie px-3 focus-within:border-tinta">
      <Search size={16} className="shrink-0 text-suau" aria-hidden />
      <span className="sr-only">{etiqueta}</span>
      <input type="search" className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder={placeholder} value={valor} onChange={e => onCambio(e.target.value)} />
      {valor && <button type="button" aria-label="Escafar" className="-mr-2 grid size-11 place-items-center text-suau" onClick={() => onCambio('')}><X size={16} /></button>}
    </label>
  );
}

export const iniciales = (n: string) => n.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase();

export function Avatar({ nombre, tono = 'neutro' }: { nombre: string; tono?: 'neutro' | 'ok' | 'error' | 'marca' }) {
  const c = { neutro: 'bg-fons text-suau', ok: 'bg-ok text-white', error: 'bg-error text-white', marca: 'bg-fons text-tinta ring-1 ring-linha' }[tono];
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
      <span className={`text-xs font-bold ${estado === 'Pagada' ? 'text-ok' : estado === 'Borrador' ? 'text-suau' : 'text-bosc'}`}>{TXT_LIQ[estado]}</span>
    </span>
  );
}

/** Aviso inferior con «Desfèr» cuando la acción se puede deshacer (principio 7). */
export function Toast({ aviso, deshacer, cerrar, conNav }: { aviso: Aviso | null; deshacer: () => void; cerrar: () => void; conNav: boolean }) {
  if (!aviso) return null;
  return (
    <div role="status" className={`fixed inset-x-4 z-[60] mx-auto flex max-w-md items-center gap-2 rounded-2xl py-1.5 pl-4 pr-1.5 text-sm font-semibold shadow-lg ${conNav ? 'bottom-24 lg:bottom-4' : 'bottom-24'} ${aviso.tipo === 'ok' ? 'bg-bosc text-white' : 'bg-error text-white'}`}>
      {aviso.tipo === 'ok' && <Check size={16} className="shrink-0 text-bosc-clar" aria-hidden />}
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
      <span className="flex items-center gap-2 rounded-full bg-bosc/90 px-3 py-1.5 text-xs font-bold text-white shadow">
        <span className="size-2 animate-pulse rounded-full bg-acent motion-reduce:animate-none" aria-hidden /> Sauvant…
      </span>
    </div>
  );
}
