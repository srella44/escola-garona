import { DIAS_CORTOS } from '../demo/datos';
import { diaSemana, esNoLectivo, sumarDias } from '../demo/logica';
import { useDemo } from '../demo/store';
import type { Tono } from '../ui';

export interface ChipCal { clave: string; texto: string; tono: Tono }
export type EstadoCal = 'Prevista' | 'Registrada' | 'Cancelada' | 'Substitucion';
export const TONO_CAL: Record<EstadoCal, Tono> = { Prevista: 'info', Registrada: 'ok', Cancelada: 'error', Substitucion: 'lila' };
const CLASE: Record<string, string> = {
  info: 'bg-info-suau text-info', ok: 'bg-ok-suau text-ok', error: 'bg-error-suau text-error line-through', lila: 'bg-lila-suau text-lila',
  neutro: 'bg-fons text-suau', avis: 'bg-avis-suau text-avis', marca: 'bg-marca text-white',
};

/** Cuadrícula mensual de deluns a divendres con chips por estado y días no lectivos rayados. */
export function Calendario({ mes, chips, onDia, hoy }: { mes: string; chips: Map<string, ChipCal[]>; onDia: (fecha: string) => void; hoy: string }) {
  const { estado } = useDemo();
  const primero = `${mes}-01`;
  let inicio = primero;
  while (diaSemana(inicio) !== 1) inicio = sumarDias(inicio, -1);
  const dias: string[] = [];
  for (let f = inicio; f.slice(0, 7) <= mes; f = sumarDias(f, 1)) if (diaSemana(f) <= 5) dias.push(f);
  while (dias.length % 5) dias.push('');
  return (
    <div>
      <div className="grid grid-cols-5 gap-1 text-center text-[11px] font-bold text-suau">
        {[1, 2, 3, 4, 5].map(d => <div key={d}>{DIAS_CORTOS[d]}</div>)}
      </div>
      <div className="mt-1 grid grid-cols-5 gap-1">
        {dias.map((f, i) => {
          if (!f) return <div key={i} />;
          const fuera = f.slice(0, 7) !== mes;
          const nl = esNoLectivo(estado, f);
          const lista = chips.get(f) ?? [];
          return (
            <button key={f} onClick={() => !fuera && onDia(f)} disabled={fuera} aria-label={`Dia ${f}`}
              className={`flex min-h-20 min-w-0 flex-col gap-0.5 rounded-xl p-1 text-left ring-1 ${fuera ? 'opacity-35 ring-transparent' : 'bg-superficie ring-linha'} ${nl ? 'ratllat' : ''} ${f === hoy ? 'ring-2 ring-marca' : ''}`}>
              <span className={`text-xs font-bold ${f === hoy ? 'text-marca' : ''}`}>{Number(f.slice(8))}</span>
              {nl && !fuera && <span className="truncate text-[10px] text-suau">Non lectiu</span>}
              {lista.slice(0, 4).map(c => <span key={c.clave} className={`block w-full truncate rounded px-1 text-[10px] font-semibold leading-4 ${CLASE[c.tono]}`}>{c.texto}</span>)}
              {lista.length > 4 && <span className="text-[10px] text-suau">+{lista.length - 4}</span>}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-suau">
        {(Object.keys(TONO_CAL) as EstadoCal[]).map(k => (
          <span key={k} className="flex items-center gap-1"><span className={`size-2.5 rounded-full bg-current ${CLASE[TONO_CAL[k]].split(' ')[1]}`} />{k}</span>
        ))}
        <span className="flex items-center gap-1"><span className="ratllat size-2.5 rounded-full ring-1 ring-linha" />Non lectiu</span>
      </div>
    </div>
  );
}
