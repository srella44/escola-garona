import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { ArrowLeft, Search, X } from 'lucide-react';
import { CUPO, estadoOcupacion , pl } from '@garona/reglas-escenarios';
import type { EstadoParticipacion } from '@garona/reglas-escenarios';

export function Boton({ variante = 'primario', className = '', ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'primario' | 'accio' | 'secundario' | 'peligro' | 'suave' }) {
  // `accio`: el naranja, solo para la acción principal de la pantalla.
  const estilos = {
    primario: 'bg-blau text-white hover:bg-blau-fosc',
    accio: 'bg-irange text-irange-tinta hover:brightness-95 shadow-[0_8px_18px_-10px_rgb(199_90_0/0.7)]',
    secundario: 'bg-superficie text-blau border-2 border-linha hover:bg-fons',
    peligro: 'bg-error text-white hover:opacity-90',
    suave: 'bg-transparent text-blau hover:bg-blau/5',
  }[variante];
  return <button type="button" {...p} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-extrabold transition disabled:opacity-45 ${estilos} ${className}`} />;
}

export function Tarjeta({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl border-2 border-linha bg-superficie p-4 ${className}`}>{children}</div>;
}

export type Tono = 'neutro' | 'ok' | 'avis' | 'error' | 'blau' | 'info';
export function Etiqueta({ children, tono = 'neutro' }: { children: ReactNode; tono?: Tono }) {
  const t = {
    neutro: 'bg-fons text-suau', ok: 'bg-ok-suau text-ok', avis: 'bg-avis-suau text-avis',
    error: 'bg-error-suau text-error', blau: 'bg-blau text-white', info: 'bg-info-suau text-info',
  }[tono];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-extrabold ${t}`}>{children}</span>;
}

/** Estado de una participación, con el mismo color en toda la app. */
export const TONO_ESTADO: Record<EstadoParticipacion, Tono> = { Pendent: 'avis', 'En cors': 'info', Acabada: 'ok', ABSENT: 'neutro' };
export function EstadoChip({ estado }: { estado: EstadoParticipacion }) {
  return <Etiqueta tono={TONO_ESTADO[estado]}>{estado === 'ABSENT' ? 'Absència' : estado}</Etiqueta>;
}

export function Ocupacion({ n }: { n: number }) {
  const e = estadoOcupacion(n);
  return (
    <Etiqueta tono={e === 'libre' ? 'ok' : e === 'completo' ? 'error' : 'avis'}>
      {n}/{CUPO}{e === 'completo' ? ' · COMPLÈT' : e === 'excepcion' ? ' · excepcion' : ''}
    </Etiqueta>
  );
}

export function Modal({ titulo, children, onCerrar }: { titulo: string; children: ReactNode; onCerrar: () => void }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [onCerrar]);
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-tinta/40 p-0 sm:items-center sm:p-4" onClick={onCerrar}>
      <div role="dialog" aria-modal="true" aria-label={titulo}
        className="puja max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] bg-superficie p-5 shadow-xl sm:rounded-[2rem]" onClick={e => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-4">
          <h2 className="text-lg font-black">{titulo}</h2>
          <button aria-label="Barrar" className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-fons" onClick={onCerrar}><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Diálogo de confirmación propio (nunca `window.confirm`). */
export function Confirmar({ titulo, children, textoOk, peligro, onOk, onCerrar }:
  { titulo: string; children: ReactNode; textoOk: string; peligro?: boolean; onOk: () => void; onCerrar: () => void }) {
  return (
    <Modal titulo={titulo} onCerrar={onCerrar}>
      <div className="text-sm">{children}</div>
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Boton variante="secundario" onClick={onCerrar}>Anullar</Boton>
        <Boton variante={peligro ? 'peligro' : 'primario'} onClick={onOk}>{textoOk}</Boton>
      </div>
    </Modal>
  );
}

export function Selector<T extends string>({ valor, opciones, onCambio, etiqueta, className = '', oculta = false }:
  { valor: T; opciones: { v: T; t: string; disabled?: boolean }[]; onCambio: (v: T) => void; etiqueta: string; className?: string;
    /** Etiqueta solo para lectores de pantalla (filas donde ya se ve de qué es). */ oculta?: boolean }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 text-xs font-semibold text-suau ${className}`}>
      {oculta ? <span className="sr-only">{etiqueta}</span> : etiqueta}
      <select value={valor} onChange={e => onCambio(e.target.value as T)}
        className="min-h-11 w-full min-w-0 rounded-2xl border-2 border-linha bg-superficie px-3 text-sm font-semibold text-tinta">
        {opciones.map(o => <option key={o.v} value={o.v} disabled={o.disabled}>{o.t}</option>)}
      </select>
    </label>
  );
}

export function Buscador({ valor, onCambio, placeholder = 'Cercar un alumne…' }: { valor: string; onCambio: (v: string) => void; placeholder?: string }) {
  return (
    <label className="flex min-h-12 items-center gap-2 rounded-full border-2 border-linha bg-superficie px-4 focus-within:border-blau/50">
      <Search size={18} className="shrink-0 text-suau" aria-hidden />
      <input type="search" value={valor} onChange={e => onCambio(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className="min-w-0 flex-1 bg-transparent py-3 text-base outline-none placeholder:text-suau/80" />
    </label>
  );
}

/** Chip de filtro con contador opcional. Fila con scroll horizontal propio. */
export function Chips<T extends string>({ valor, opciones, onCambio }:
  { valor: T; opciones: { v: T; t: string; n?: number }[]; onCambio: (v: T) => void }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
      <div className="flex w-max gap-2" role="group">
        {opciones.map(o => (
          <button key={o.v} type="button" aria-pressed={valor === o.v} onClick={() => onCambio(o.v)}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 px-4 text-sm font-bold transition ${valor === o.v ? 'border-blau bg-blau text-white' : 'border-linha bg-superficie text-tinta hover:bg-fons'}`}>
            {o.t}{o.n !== undefined && <span className={`rounded-full px-1.5 text-xs ${valor === o.v ? 'bg-white/20' : 'bg-fons text-suau'}`}>{o.n}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Volver({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-bold text-blau hover:bg-blau/5">
      <ArrowLeft size={16} /> {children}
    </button>
  );
}

export function Cabecera({ titulo, subtitulo, icono, acciones }: { titulo: string; subtitulo?: string; icono?: ReactNode; acciones?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="flex items-center gap-2 text-2xl font-black text-tinta">{icono}{titulo}</h1>
        {subtitulo && <p className="mt-0.5 text-sm text-suau">{subtitulo}</p>}
      </div>
      {acciones}
    </div>
  );
}

export function Cifra({ n, t, tono }: { n: ReactNode; t: string; tono?: 'avis' | 'ok' | 'info' }) {
  const color = tono === 'avis' ? 'text-avis' : tono === 'ok' ? 'text-ok' : tono === 'info' ? 'text-info' : 'text-tinta';
  return (
    <div className="rounded-3xl border-2 border-linha bg-superficie p-4">
      <p className={`text-2xl font-black ${color}`}>{n}</p>
      <p className="text-xs font-medium text-suau">{t}</p>
    </div>
  );
}

export function Avatar({ nombre, className = '' }: { nombre: string; className?: string }) {
  const ini = nombre.split(/\s+/).filter(p => /^\p{L}/u.test(p)).map(p => p[0]).join('').slice(0, 2).toUpperCase();
  return <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-full bg-fons text-sm font-extrabold text-suau ${className}`}>{ini}</span>;
}

/** Barra apilada con leyenda. */
export function BarraApilada({ partes }: { partes: { n: number; color: string; t: string }[] }) {
  const total = partes.reduce((a, p) => a + p.n, 0);
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-fons" role="img"
        aria-label={partes.map(p => `${p.n} ${p.t}`).join(', ')}>
        {total > 0 && partes.map(p => p.n > 0 && <div key={p.t} style={{ width: `${(p.n / total) * 100}%`, background: p.color }} />)}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-suau">
        {partes.map(p => (
          <span key={p.t} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: p.color }} />{p.n} {p.t}</span>
        ))}
      </div>
    </div>
  );
}

export function Progreso({ valor, max, color = 'var(--color-blau)' }: { valor: number; max: number; color?: string }) {
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-linha" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={valor}>
      <div className="h-full rounded-full transition-all" style={{ width: `${max ? (valor / max) * 100 : 0}%`, background: color }} />
    </div>
  );
}

/** Colores de estado para gráficos. */
export const COLOR_ESTADO = { Acabada: '#21a366', 'En cors': '#2b59c3', Pendent: '#f5a524', ABSENT: '#b3b8c9' } as const;

/** Control segmentado (trimestre, turno…): una fila de botones de ≥ 44 px, uno activo. */
export function Segmentado<T extends string>({ valor, opciones, onCambio, etiqueta, className = '' }:
  { valor: T; opciones: { v: T; t: ReactNode; disabled?: boolean; aria?: string; barrat?: boolean }[]; onCambio: (v: T) => void; etiqueta: string; className?: string }) {
  return (
    // Las etiquetas NO se parten («1èr A» en dos líneas se solapaba con muchas opciones en el móvil): cada botón
    // mide al menos su etiqueta y, si no caben todos, pasan a la línea siguiente (flex-wrap). Con pocas, igual que antes.
    <div role="group" aria-label={etiqueta} className={`flex flex-wrap gap-1 rounded-[1.25rem] border-2 border-linha bg-superficie p-1 ${className}`}>
      {opciones.map(o => (
        <button key={o.v} type="button" disabled={o.disabled} aria-pressed={valor === o.v} aria-label={o.aria} onClick={() => onCambio(o.v)}
          className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl px-2 text-sm font-bold whitespace-nowrap transition disabled:opacity-40 ${o.barrat ? (valor === o.v ? 'trim-barrat-sel shadow-sm' : 'trim-barrat') : valor === o.v ? 'bg-blau text-white shadow-sm' : 'text-tinta enabled:hover:bg-fons'}`}>
          {o.t}
        </button>
      ))}
    </div>
  );
}

/** Puntos de estado: uno por evaluación, con el color de su estado. */
export function Puntos({ estados, className = '' }: { estados: readonly EstadoParticipacion[]; className?: string }) {
  if (!estados.length) return <span className={`text-xs text-suau/70 ${className}`} aria-label="sense avaloracions">–</span>;
  const n = (e: EstadoParticipacion) => estados.filter(x => x === e).length;
  const etiqueta = [
    n('Acabada') && pl(n('Acabada'), 'acabada', 'acabades'), n('En cors') && `${n('En cors')} en cors`,
    n('Pendent') && `${n('Pendent')} pendentes`, n('ABSENT') && `${n('ABSENT')} absències`,
  ].filter(Boolean).join(', ');
  return (
    <span role="img" aria-label={etiqueta} className={`inline-flex flex-wrap items-center gap-1 ${className}`}>
      {estados.map((e, i) => (
        <span key={i} className={`size-2.5 rounded-full ${e === 'Pendent' ? 'ring-2 ring-inset' : ''}`}
          style={e === 'Pendent' ? { ['--tw-ring-color' as string]: COLOR_ESTADO.Pendent, background: '#fff' } : { background: COLOR_ESTADO[e] }} />
      ))}
    </span>
  );
}

/** Leyenda de los puntos de estado. */
export function LeyendaPuntos() {
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-suau">
      {(['Pendent', 'En cors', 'Acabada', 'ABSENT'] as const).map(e => (
        <span key={e} className="inline-flex items-center gap-1.5"><Puntos estados={[e]} />{e === 'ABSENT' ? 'Absència' : e}</span>
      ))}
    </p>
  );
}

/** Estado vacío discreto: una línea, nunca una tarjeta grande. */
export function Vacio({ children, accion }: { children: ReactNode; accion?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-3xl border-2 border-dashed border-linha px-4 py-3 text-sm text-suau">
      <span className="flex-1">{children}</span>{accion}
    </div>
  );
}

/** Interruptor con zona táctil de 44 px (la pista visible es más pequeña). */
export function Interruptor({ activo, onCambio, etiqueta, disabled }: { activo: boolean; onCambio: () => void; etiqueta: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={activo} aria-label={etiqueta} disabled={disabled} onClick={onCambio}
      className="grid h-11 w-16 shrink-0 place-items-center rounded-full disabled:opacity-50">
      <span aria-hidden className={`relative h-8 w-14 rounded-full transition ${activo ? 'bg-ok-viu' : 'bg-[#ddd3c0]'}`}>
        <span className={`absolute top-1 size-6 rounded-full bg-white shadow transition-all ${activo ? 'left-7' : 'left-1'}`} />
      </span>
    </button>
  );
}

export function Campo({ etiqueta, className = '', ...p }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 text-xs font-semibold text-suau ${className}`}>
      {etiqueta}
      <input {...p} className="min-h-12 min-w-0 rounded-2xl border-2 border-linha bg-superficie px-3 text-base font-semibold text-tinta outline-none focus:border-blau/60 disabled:bg-fons disabled:text-suau" />
    </label>
  );
}

/** Pantalla de carga discreta (primera lectura del estado). */
export function Cargando({ texto = 'Cargant…' }: { texto?: string }) {
  return <div className="grid min-h-dvh place-items-center bg-fons text-sm font-semibold text-suau" role="status">{texto}</div>;
}
