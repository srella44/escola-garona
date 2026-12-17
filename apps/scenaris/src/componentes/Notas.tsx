import { useEffect, useRef } from 'react';
import { Check, Info, Undo2, X } from 'lucide-react';
import type { Indicador, Nota } from '@garona/reglas-escenarios';

/*
 * Botones de nota 1–4 + «Non avalorat», cada nota con su color (1 rojo · 2 ámbar · 3 verde · 4 azul):
 * la clase se lee de un vistazo. Mantener pulsada una nota enseña el descriptor de ese nivel si la rúbrica
 * lo tiene (y no la marca); el botón «i» del indicador enseña los cuatro.
 */
export const VALORES = [1, 2, 3, 4] as const;
const PULSACION_LARGA = 450;

export function FilaNotas({ valor, disabled, onPoner, forma, etiqueta, descriptores, onDescriptor }: {
  valor: Nota | undefined; disabled?: boolean; onPoner: (v: Nota) => void; forma: 'gran' | 'redona'; etiqueta: string;
  descriptores?: Indicador['descriptores']; onDescriptor?: (nivel: number) => void;
}) {
  const temporizador = useRef<number | undefined>(undefined);
  const larga = useRef(false);
  useEffect(() => () => window.clearTimeout(temporizador.current), []);
  const empezar = (n: number) => {
    larga.current = false;
    if (!descriptores || !onDescriptor) return;
    window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => { larga.current = true; onDescriptor(n); }, PULSACION_LARGA);
  };
  const parar = () => window.clearTimeout(temporizador.current);
  const pulsar = (v: Nota) => {
    if (larga.current) { larga.current = false; return; }
    onPoner(v);
  };
  const base = forma === 'gran'
    ? 'relative grid h-12 place-items-center sm:h-14 rounded-2xl text-lg font-black transition'
    : 'relative grid size-11 shrink-0 place-items-center rounded-full text-[15px] font-black transition';
  return (
    <div role="group" aria-label={etiqueta}
      className={forma === 'gran' ? 'grid grid-cols-[repeat(4,minmax(0,1fr))_auto] gap-1 min-[370px]:gap-2 sm:max-w-md' : 'flex shrink-0 items-center gap-1'}>
      {VALORES.map(n => (
        <button key={n} type="button" disabled={disabled} aria-pressed={valor === n}
          title={descriptores ? descriptores[n - 1] : undefined}
          onPointerDown={() => empezar(n)} onPointerUp={parar} onPointerLeave={parar} onPointerCancel={parar}
          onContextMenu={e => { if (descriptores) e.preventDefault(); }}
          onClick={() => pulsar(n)}
          className={`nota nota-${n} ${base} select-none disabled:cursor-default ${disabled && valor !== n ? 'opacity-45' : ''}`}>
          {n}{forma === 'gran' && valor === n && <Check size={13} strokeWidth={3} className="absolute top-1 right-1.5" />}
        </button>
      ))}
      <button type="button" disabled={disabled} aria-pressed={valor === 'NO'} aria-label="Non avalorat" title="Non avalorat"
        onClick={() => onPoner('NO')}
        className={forma === 'gran'
          ? `nota nota-no h-12 rounded-2xl px-1 min-[375px]:px-2 sm:h-14 text-[11px] leading-tight font-extrabold disabled:cursor-default ${disabled && valor !== 'NO' ? 'opacity-45' : ''}`
          : `nota nota-no grid size-11 shrink-0 place-items-center rounded-full text-sm font-black disabled:cursor-default ${disabled && valor !== 'NO' ? 'opacity-45' : ''}`}>
        {forma === 'gran' ? <span aria-hidden>Non<br />avalorat</span> : <span aria-hidden>–</span>}
      </button>
    </div>
  );
}

/** Los cuatro niveles del indicador (si la rúbrica los describe), con el color de cada nota. `nivel`: el que se resalta. */
export function Descriptores({ ind, nivel, onCerrar }: { ind: Indicador; nivel?: number | null; onCerrar: () => void }) {
  if (!ind.descriptores) return null;
  return (
    <div className="puja rounded-3xl border-2 border-linha bg-superficie p-3 text-sm" role="note" aria-label={`Nivèus der indicador ${ind.codigo}`}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-black tracking-wide text-suau uppercase"><Info size={14} /> Nivèus der indicador {ind.codigo}</p>
        <button type="button" onClick={onCerrar} aria-label="Barrar es nivèus" className="-m-1 grid size-9 place-items-center rounded-full hover:bg-fons"><X size={16} /></button>
      </div>
      <ol className="space-y-1">
        {ind.descriptores.map((d, i) => (
          <li key={i} className={`flex gap-2 rounded-2xl px-2 py-1 ${nivel === i + 1 ? 'bg-fons font-bold' : ''}`}>
            <span className={`punt-${i + 1} mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-black ${i === 1 ? 'text-irange-tinta' : 'text-white'}`}>{i + 1}</span>
            <span>{d}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Aviso con «Desfèr» para lo que se ha hecho de golpe («Tot eth blòc a 3»). Se va solo a los 8 s. */
export function Desfer({ texto, onDesfer, onFin, abajo = 'bottom-24' }: { texto: string; onDesfer: () => void; onFin: () => void; abajo?: string }) {
  const fin = useRef(onFin);
  fin.current = onFin;
  // Cada aviso nuevo (otro texto) vuelve a contar los 8 s.
  useEffect(() => {
    const id = window.setTimeout(() => fin.current(), 8000);
    return () => window.clearTimeout(id);
  }, [texto]);
  return (
    <div role="status" className={`puja fixed inset-x-3 ${abajo} z-[65] mx-auto flex max-w-md items-center gap-3 rounded-3xl bg-tinta py-2 pr-2 pl-4 text-sm font-bold text-white shadow-xl lg:bottom-6`}>
      <span className="min-w-0 flex-1">{texto}</span>
      <button type="button" onClick={onDesfer} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-2xl bg-sorelh px-3 font-black text-tinta">
        <Undo2 size={16} /> Desfèr
      </button>
    </div>
  );
}
