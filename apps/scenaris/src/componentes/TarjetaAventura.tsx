import { Check } from 'lucide-react';
import { CUPO, type FormaCaratula } from '@garona/reglas-escenarios';
import { Caratula, type EscenarioCaratula } from './Caratula';
import { Plazas, varEsc } from './Escenario';

/*
 * Tarjeta grande de un escenario, la de la web del alumnado («Quina aventura vòs?»): carátula, nombre,
 * descripción y barra de plazas de la clase (verde · ámbar la última · rojo COMPLÈT). Hecho o sin plaza →
 * en gris. La usan el alumno y el tutor («Assignar scenaris»), para que los dos vean lo mismo.
 */
export interface DatosTarjeta extends EscenarioCaratula { descripcion: string }

export function TarjetaAventura({ e, forma, ocupadas, realizado, lleno, marcado, disabled, onClick, ahora = false }: {
  e: DatosTarjeta; forma: FormaCaratula; ocupadas: number; realizado: boolean; lleno: boolean; marcado: boolean; disabled: boolean;
  onClick: () => void; /** La elección actual del alumno en ese turno. */ ahora?: boolean;
}) {
  const off = realizado || lleno;
  return (
    <button type="button" aria-pressed={marcado} disabled={disabled} style={varEsc(e)}
      aria-label={`${e.nombre}${realizado ? ', ja realizat' : lleno ? ', complèt' : ''}${ahora ? ', eleccion actuau' : ''}`}
      onClick={onClick}
      className={`cromo relative flex flex-col overflow-hidden rounded-[1.75rem] border-2 border-linha bg-superficie text-left disabled:cursor-not-allowed ${marcado ? 'cromo-sel' : ''} ${off && !marcado ? 'opacity-60 grayscale-[.7]' : ''}`}>
      {marcado && <span className="absolute top-2 right-2 z-10 grid size-8 place-items-center rounded-full bg-irange text-white shadow"><Check size={18} strokeWidth={3} /></span>}
      {ahora && !marcado && <span className="absolute top-2 right-2 z-10 rounded-full bg-blau px-2 py-0.5 text-[11px] font-black text-white">ARA</span>}
      <span className="esc-fons block px-3.5 pt-3.5 pb-1"><Caratula e={e} forma={forma} peu={false} /></span>
      <span className="flex flex-1 flex-col gap-1 p-3">
        <span className="nom-esc text-[17px] leading-tight font-black">{e.nombre}</span>
        <span className="line-clamp-3 text-[13px] leading-snug font-semibold text-suau">{e.descripcion}</span>
        <span className="mt-auto pt-1.5"><Plazas n={ocupadas} cupo={CUPO} realizado={realizado} /></span>
      </span>
    </button>
  );
}
