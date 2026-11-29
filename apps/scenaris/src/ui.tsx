import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { X } from 'lucide-react';
import { CUPO, estadoOcupacion } from '@garona/reglas-escenarios';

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

export function Ocupacion({ n }: { n: number }) {
  const e = estadoOcupacion(n);
  return (
    <Etiqueta tono={e === 'libre' ? 'ok' : e === 'completo' ? 'error' : 'avis'}>
      {n}/{CUPO}{e === 'completo' ? ' · COMPLÈT' : e === 'excepcion' ? ' · excepcion' : ''}
    </Etiqueta>
  );
}

export function Modal({ titulo, children, onCerrar }: { titulo: string; children: ReactNode; onCerrar: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-tinta/40 p-0 sm:items-center sm:p-4" onClick={onCerrar}>
      <div className="w-full max-w-lg rounded-t-3xl bg-superficie p-5 shadow-xl sm:rounded-3xl" onClick={e => e.stopPropagation()}>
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
