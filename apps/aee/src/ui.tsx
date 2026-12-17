import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, MoreHorizontal, Search, X, type LucideIcon } from 'lucide-react';
import type { EstadoLiq } from '@garona/reglas-aee';
import type { Aviso } from './datos';

/*
 * Primitivas comunes a todas las pantallas: fondo gris claro, tarjetas blancas con borde fino
 * (16 px de margen, 12 px entre tarjetas), una tarjeta verde para lo más importante, rótulos de
 * sección en versalitas, filas con UNA acción, botón principal verde y secundarios neutros.
 * El naranja queda SOLO para la acción del día (botón central de la barra / el grande de la
 * lateral); el rojo, para borrar/anular y ausencias.
 */

export function Boton({ variante = 'primario', className = '', ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'primario' | 'secundario' | 'peligro' | 'suave' | 'oscuro' | 'fila' | 'borrar' }) {
  const estilos = {
    primario: 'bg-bosc text-white hover:bg-bosc-fosc',
    secundario: 'border border-linha bg-superficie text-tinta hover:bg-fons',
    peligro: 'bg-error text-white hover:opacity-90',
    suave: 'bg-transparent text-bosc hover:bg-bosc-suau',
    oscuro: 'bg-bosc text-white hover:bg-bosc-fosc',
    // Acción de una fila de lista (Crubar, Validar…): verde suave, para que no compita con el botón principal.
    fila: 'bg-bosc-suau font-bold text-bosc hover:bg-bosc-clar/60',
    // Secundaria que borra o anula: neutra con el texto en rojo.
    borrar: 'border border-linha bg-superficie text-error hover:bg-error-suau',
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
  return <div className={`rounded-3xl border border-linha bg-superficie p-4 ${className}`}>{children}</div>;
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

/** Saludo de inicio («Bon dia, …!») con una línea en versalitas debajo (como el inicio de Scenaris). */
export function Saludo({ titulo, sub }: { titulo: string; sub?: ReactNode }) {
  return (
    <div className="min-w-0 px-1">
      <h1 className="text-[1.6rem] font-black leading-tight">{titulo}</h1>
      {sub && <p className="mt-0.5 text-xs font-extrabold uppercase tracking-wider text-suau">{sub}</p>}
    </div>
  );
}

/**
 * Cifra del inicio en una tarjeta redonda con su icono de color (`color`): toda la tarjeta lleva a su
 * pantalla. `tono` colorea la cifra cuando pide atención.
 */
export function Tesela({ icono: Icono, color, titulo, valor, nota, onClick, tono }:
  { icono: LucideIcon; color: string; titulo: string; valor: ReactNode; nota?: ReactNode; onClick: () => void; tono?: 'avis' | 'ok' }) {
  return (
    <button type="button" onClick={onClick} style={{ ['--g' as string]: color }}
      className="vora-g flex min-w-0 flex-col rounded-3xl border-2 border-linha bg-superficie p-3.5 text-left transition sm:p-4">
      <span className="flex w-full items-center justify-between gap-2">
        <span className="fons-g grid size-10 shrink-0 place-items-center rounded-2xl" aria-hidden><Icono size={20} /></span>
        <ChevronRight size={17} aria-hidden className="shrink-0 text-suau" />
      </span>
      <b className={`mt-3 block truncate text-[1.6rem] font-black leading-none tracking-tight ${tono === 'avis' ? 'text-avis' : tono === 'ok' ? 'text-ok' : ''}`}>{valor}</b>
      <span className="mt-1.5 block text-sm font-bold leading-snug">{titulo}</span>
      {nota && <span className="mt-0.5 block text-xs leading-snug text-suau">{nota}</span>}
    </button>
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
  const cls = 'flex min-w-0 flex-col rounded-3xl border border-linha bg-superficie p-3.5 text-left sm:p-5';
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

export type Tono = 'neutro' | 'ok' | 'avis' | 'error' | 'marca' | 'info' | 'lila';

export function Etiqueta({ children, tono = 'neutro' }: { children: ReactNode; tono?: Tono }) {
  const t = {
    neutro: 'bg-fons text-suau', ok: 'bg-ok-suau text-ok', avis: 'bg-avis-suau text-avis',
    error: 'bg-error-suau text-error', marca: 'bg-bosc text-white', info: 'bg-info-suau text-info', lila: 'bg-lila-suau text-lila',
  }[tono];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${t}`}>{children}</span>;
}

/**
 * Diálogo: en el móvil es una hoja inferior opaca que ocupa casi toda la altura
 * (cabecera fija, contenido con scroll); en escritorio, una ventana centrada.
 */
export function Modal({ titulo, children, onCerrar, completo = false, pie }: { titulo: string; children: ReactNode; onCerrar: () => void; completo?: boolean; pie?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const cerrar = useRef(onCerrar);
  cerrar.current = onCerrar;
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar.current(); };
    document.addEventListener('keydown', tecla);
    // El aviso (Toast) se pinta dentro de la hoja, encima de su barra de acciones (`data-aviso-hoja`).
    window.dispatchEvent(new Event(EVENTO_HOJA));
    return () => { document.removeEventListener('keydown', tecla); previo?.focus?.(); window.setTimeout(() => window.dispatchEvent(new Event(EVENTO_HOJA)), 0); };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-tinta/55 sm:items-center sm:p-4" onClick={onCerrar}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={titulo}
        className={`flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-superficie shadow-xl outline-none sm:rounded-3xl ${completo ? 'h-[94dvh] sm:h-auto sm:max-h-[90dvh]' : 'max-h-[94dvh] sm:max-h-[90dvh]'}`}
        onClick={e => e.stopPropagation()}>
        <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-linha sm:hidden" />
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-linha px-5 py-1">
          <h2 className="min-w-0 py-2 text-lg font-bold leading-tight tracking-tight [overflow-wrap:anywhere]">{titulo}</h2>
          <button aria-label="Barrar" className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-fons" onClick={onCerrar}><X size={20} /></button>
        </div>
        <div className={`min-h-0 flex-1 overflow-y-auto px-5 py-4 ${pie ? '' : 'pb-[max(1rem,env(safe-area-inset-bottom))]'}`}>{children}</div>
        {/* Sitio del aviso con la hoja abierta: entre el contenido y la barra, nunca encima del título ni de las acciones. */}
        <div data-aviso-hoja className="shrink-0 px-3 empty:hidden [&:not(:empty)]:pb-2" />
        {/* Barra de acción fija al pie de la hoja (formularios): siempre al alcance del pulgar. */}
        {pie && <div className="flex shrink-0 gap-2 border-t border-linha bg-superficie px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] [&>*]:min-h-12 [&>*]:flex-1">{pie}</div>}
      </div>
    </div>
  );
}

/**
 * Control segmentado como las pestañas de Mister: píldora negra para lo elegido y, opcional,
 * un subtítulo pequeño con la cifra («9 conv.»).
 */
export function Segmentado<T extends string>({ valor, opciones, onCambio, etiqueta, ocultarEtiqueta = false }: { valor: T; opciones: { v: T; t: string; sub?: string }[]; onCambio: (v: T) => void; etiqueta: string; ocultarEtiqueta?: boolean }) {
  return (
    <div role="group" aria-label={etiqueta}>
      {!ocultarEtiqueta && <p className="mb-1 text-xs font-semibold text-suau" aria-hidden>{etiqueta}</p>}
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

export function Selector<T extends string>({ valor, opciones, onCambio, etiqueta, ocultarEtiqueta = false }:
  { valor: T; opciones: { v: T; t: string }[]; onCambio: (v: T) => void; etiqueta: string; ocultarEtiqueta?: boolean }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-suau">
      <span className={ocultarEtiqueta ? 'sr-only' : ''}>{etiqueta}</span>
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

/**
 * Cabecera de cada pantalla: título grande (y subtítulo corto) con, a la derecha, la acción
 * principal de la pantalla (botón verde compacto) y el menú «⋯» con las secundarias. Con
 * `volver`, una línea «← …» encima (fichas). Si no cabe en el móvil, la acción baja de línea.
 */
export function Cabecera({ titulo, sub, accion, volver }: { titulo: ReactNode; sub?: ReactNode; accion?: ReactNode; volver?: { t: string; onClick: () => void } }) {
  return (
    <header className="space-y-1">
      {volver && (
        <button type="button" onClick={volver.onClick} className="-ml-2 flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-suau hover:text-tinta">
          <ArrowLeft size={18} aria-hidden /> {volver.t}
        </button>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h1 className="text-2xl font-black leading-tight">{titulo}</h1>
          {sub && <p className="mt-0.5 text-sm text-suau">{sub}</p>}
        </div>
        {accion && <div className="flex shrink-0 items-center gap-2">{accion}</div>}
      </div>
    </header>
  );
}

export interface OpcionMenu { t: string; icono?: LucideIcon; onClick: () => void; peligro?: boolean }

/** Menú «⋯» de acciones secundarias (se despliega bajo el botón; Escape o tocar fuera lo cierra). */
export function MenuMas({ opciones, etiqueta = 'Mès accions' }: { opciones: (OpcionMenu | false | null | undefined)[]; etiqueta?: string }) {
  const [ab, setAb] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ab) return;
    const fuera = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setAb(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAb(false); };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('pointerdown', fuera); document.removeEventListener('keydown', tecla); };
  }, [ab]);
  const ops = opciones.filter((o): o is OpcionMenu => !!o);
  if (!ops.length) return null;
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label={etiqueta} aria-expanded={ab} aria-haspopup="menu" onClick={() => setAb(!ab)}
        className={`grid size-11 place-items-center rounded-xl border text-tinta transition ${ab ? 'border-tinta/40 bg-fons' : 'border-linha bg-superficie hover:bg-fons'}`}>
        <MoreHorizontal size={20} aria-hidden />
      </button>
      {ab && (
        <div role="menu" aria-label={etiqueta} className="absolute right-0 top-full z-30 mt-1.5 w-max min-w-56 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-linha bg-superficie py-1 shadow-lg">
          {ops.map(o => (
            <button key={o.t} type="button" role="menuitem" onClick={() => { setAb(false); o.onClick(); }}
              className={`flex min-h-12 w-full items-center gap-2.5 px-4 text-left text-sm font-semibold hover:bg-fons ${o.peligro ? 'text-error' : 'text-tinta'}`}>
              {o.icono && <o.icono size={17} aria-hidden className={o.peligro ? '' : 'text-suau'} />}{o.t}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Fila de lista (dentro de una tarjeta blanca con divisiones): ancla a la izquierda (fecha, hora,
 * avatar), título y una línea de detalle, y a la derecha una cifra o UNA acción. Con `onClick`,
 * toda la fila es el botón (y lleva «›» si no hay nada a la derecha).
 */
export function Fila({ ancla, titulo, detalle, derecha, onClick, tachado = false, abierta, flecha }: {
  ancla?: ReactNode; titulo: ReactNode; detalle?: ReactNode; derecha?: ReactNode; onClick?: () => void; tachado?: boolean;
  /** Fila que despliega algo debajo (aria-expanded + flecha hacia abajo). */
  abierta?: boolean; flecha?: boolean;
}) {
  const dentro = (
    <>
      {ancla}
      <span className="min-w-0 flex-1">
        <span className={`block font-semibold leading-snug ${tachado ? 'text-suau line-through' : ''}`}>{titulo}</span>
        {detalle && <span className="mt-0.5 block text-xs leading-snug text-suau">{detalle}</span>}
      </span>
      {derecha !== undefined && <span className="flex shrink-0 items-center gap-2 text-right">{derecha}</span>}
      {onClick && (abierta !== undefined
        ? <ChevronRight size={18} aria-hidden className={`shrink-0 text-suau transition-transform motion-reduce:transition-none ${abierta ? '-rotate-90' : 'rotate-90'}`} />
        : (flecha ?? derecha === undefined) && <ChevronRight size={18} aria-hidden className="shrink-0 text-suau" />)}
    </>
  );
  const cls = 'flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left';
  return onClick
    ? <button type="button" onClick={onClick} aria-expanded={abierta} className={`${cls} hover:bg-fons ${abierta ? 'bg-fons' : ''}`}>{dentro}</button>
    : <div className={cls}>{dentro}</div>;
}

/** Hora como ancla de fila (mismo tamaño que el chip de fecha). */
export function ChipHora({ hora, tenue = false }: { hora: string; tenue?: boolean }) {
  return <span aria-hidden className={`grid size-12 shrink-0 place-items-center rounded-xl bg-fons text-sm font-bold ring-1 ring-linha ${tenue ? 'text-suau' : ''}`}>{hora}</span>;
}

/** Cifras en una tarjeta (2 o 4 por fila), separadas por líneas: sin baldosas sueltas. */
export function Cifras({ items }: { items: { t: string; v: ReactNode; tono?: 'ok' | 'avis' | 'error' }[] }) {
  return (
    <dl className={`grid overflow-hidden rounded-3xl border border-linha bg-linha gap-px ${items.length >= 4 ? 'grid-cols-2 sm:grid-cols-4' : items.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {items.map(x => (
        <div key={x.t} className="bg-superficie px-4 py-3">
          <dt className="text-xs font-semibold text-suau">{x.t}</dt>
          <dd className={`mt-0.5 text-xl font-bold tracking-tight ${x.tono === 'ok' ? 'text-ok' : x.tono === 'avis' ? 'text-avis' : x.tono === 'error' ? 'text-error' : ''}`}>{x.v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Lista blanca con divisiones (el contenedor de las filas). */
export function Lista({ children, etiqueta, testid }: { children: ReactNode; etiqueta?: string; testid?: string }) {
  return <ul aria-label={etiqueta} data-testid={testid} className="divide-y divide-linha overflow-hidden rounded-3xl border border-linha bg-superficie">{children}</ul>;
}

/**
 * Bloque de tareas: rótulo en mayúsculas fuera de la tarjeta (como «JORNADES» en Mister), cifra
 * y acción opcional; la lista va en una tarjeta blanca. Si no hay nada, no se pinta (principio 3).
 */
export function Seccion({ titulo, n, accion, children, id, sinTarjeta = false }: { titulo: string; n?: number; accion?: ReactNode; children: ReactNode; id?: string; sinTarjeta?: boolean }) {
  return (
    <section aria-labelledby={id} className="space-y-1">
      <header className="flex min-h-10 items-center gap-2 px-1">
        <h2 id={id} className="min-w-0 flex-1 scroll-mt-24 text-[17px] font-black">{titulo}{n !== undefined && <span className="ml-1.5 rounded-full bg-bosc px-2 py-0.5 text-[11px] font-bold tracking-normal text-white">{n}</span>}</h2>
        {accion}
      </header>
      {sinTarjeta ? children : <div className="overflow-hidden rounded-3xl border border-linha bg-superficie">{children}</div>}
    </section>
  );
}

export function Buscador({ valor, onCambio, placeholder, etiqueta }: { valor: string; onCambio: (v: string) => void; placeholder: string; etiqueta: string }) {
  return (
    <label className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl border border-linha bg-superficie px-3 focus-within:border-tinta">
      <Search size={16} className="shrink-0 text-suau" aria-hidden />
      <span className="sr-only">{etiqueta}</span>
      <input type="search" className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder={placeholder} value={valor} onChange={e => onCambio(e.target.value)} />
      {valor && <button type="button" aria-label="Eliminar" className="-mr-2 grid size-11 place-items-center text-suau" onClick={() => onCambio('')}><X size={16} /></button>}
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
  return <p className="px-4 py-3.5 text-sm text-suau">{children}</p>;
}

export const ESTADOS_LIQ: EstadoLiq[] = ['Borrador', 'Enviada', 'Revisada', 'Pagada'];
export const TXT_LIQ: Record<EstadoLiq, string> = { Borrador: 'Borrolhon', Enviada: 'Manada', Revisada: 'Barrada', Pagada: 'Pagada' };

/** Progreso de una liquidación en 4 puntos, con el estado en texto (color + texto). */
export function PasosLiq({ estado, compacto = false }: { estado: EstadoLiq; compacto?: boolean }) {
  const i = ESTADOS_LIQ.indexOf(estado);
  return (
    <span className="inline-flex items-center gap-1.5" aria-label={`Estat: ${TXT_LIQ[estado]} (${i + 1} de 4)`}>
      <span className="flex items-center gap-0.5" aria-hidden>
        {ESTADOS_LIQ.map((e, j) => <span key={e} className={`h-1.5 rounded-full ${compacto ? 'w-2.5' : 'w-4'} ${j <= i ? (estado === 'Pagada' ? 'bg-ok' : 'bg-bosc') : 'bg-linha'}`} />)}
      </span>
      <span className={`text-xs font-bold ${estado === 'Pagada' ? 'text-ok' : estado === 'Borrador' ? 'text-suau' : 'text-bosc'}`}>{TXT_LIQ[estado]}</span>
    </span>
  );
}

const EVENTO_HOJA = 'aee:hoja';
/** Hoja abierta (la última) donde va el aviso; null si no hay ninguna. */
function useSitioHoja(): HTMLElement | null {
  const [sitio, setSitio] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const mirar = () => {
      // Solo las hojas visibles: la pantalla que queda debajo del pase de lista sigue montada pero oculta.
      const xs = [...document.querySelectorAll<HTMLElement>('[data-aviso-hoja]')].filter(x => !x.closest('[hidden]'));
      setSitio(xs.length ? xs[xs.length - 1] : null);
    };
    mirar();
    window.addEventListener(EVENTO_HOJA, mirar);
    return () => window.removeEventListener(EVENTO_HOJA, mirar);
  }, []);
  return sitio?.isConnected ? sitio : null;
}

/**
 * Aviso con «Desfèr» cuando la acción se puede deshacer (principio 7). Abajo, encima de la barra de
 * navegación; con una hoja abierta, DENTRO de la hoja, justo encima de su barra de acciones: así nunca
 * tapa el título ni los botones de la hoja.
 */
export function Toast({ aviso, deshacer, cerrar, conNav }: { aviso: Aviso | null; deshacer: () => void; cerrar: () => void; conNav: boolean }) {
  const hoja = useSitioHoja();
  if (!aviso) return null;
  const dentro = (
    <>
      {aviso.tipo === 'ok' && <Check size={16} className="shrink-0 text-bosc-clar" aria-hidden />}
      <span className="min-w-0 flex-1 py-1.5">{aviso.texto}</span>
      {aviso.deshacer
        ? <button className="min-h-11 shrink-0 rounded-xl px-3 font-bold text-acent underline-offset-2 hover:underline" onClick={deshacer}>Desfèr</button>
        : <button aria-label="Barrar avís" className="grid size-11 shrink-0 place-items-center rounded-xl" onClick={cerrar}><X size={16} /></button>}
    </>
  );
  const color = aviso.tipo === 'ok' ? 'bg-bosc text-white' : 'bg-error text-white';
  if (hoja) {
    return createPortal(
      <div role="status" className={`aviso flex items-center gap-2 rounded-2xl py-1.5 pl-4 pr-1.5 text-sm font-semibold shadow ${color}`}>{dentro}</div>,
      hoja,
    );
  }
  return (
    <div role="status" className={`aviso fixed inset-x-4 z-[60] mx-auto flex max-w-md items-center gap-2 rounded-2xl py-1.5 pl-4 pr-1.5 text-sm font-semibold shadow-lg ${conNav ? 'bottom-24 lg:bottom-4' : 'bottom-24'} ${color}`}>
      {dentro}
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
