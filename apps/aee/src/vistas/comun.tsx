import { DIAS_CORTOS, MESES } from '../demo/datos';
import { diaSemana } from '../demo/logica';

/** «Dj 26» */
export const diaCorto = (f: string) => `${DIAS_CORTOS[diaSemana(f)]} ${Number(f.slice(8, 10))}`;
/** «26 nov.» */
export const fechaCorta = (f: string) => `${Number(f.slice(8, 10))} ${MESES[Number(f.slice(5, 7)) - 1].slice(0, 3)}.`;

/** Ancla visual de fecha en las listas (día de la semana + número), como una hoja de calendario. */
export function ChipFecha({ fecha, hoy = false }: { fecha: string; hoy?: boolean }) {
  return (
    <span aria-hidden className={`flex w-11 shrink-0 flex-col items-center rounded-xl py-1 leading-none ${hoy ? 'bg-marca text-white' : 'bg-fons text-tinta'}`}>
      <span className={`text-[10px] font-bold uppercase ${hoy ? 'text-white/80' : 'text-suau'}`}>{DIAS_CORTOS[diaSemana(fecha)]}</span>
      <span className="text-base font-extrabold">{Number(fecha.slice(8, 10))}</span>
    </span>
  );
}
