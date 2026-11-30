import { DIAS_CORTOS, MESES, diaSemana } from '@garona/reglas-aee';

/** «Dj 26» */
export const diaCorto = (f: string) => `${DIAS_CORTOS[diaSemana(f)]} ${Number(f.slice(8, 10))}`;
/** «26 nov.» */
export const fechaCorta = (f: string) => `${Number(f.slice(8, 10))} ${MESES[Number(f.slice(5, 7)) - 1].slice(0, 3)}.`;

/**
 * Ancla visual de fecha en las listas, como en Mister: número grande y, debajo, el mes corto
 * (o el día de la semana con `semana`, en listas de un solo mes). Hoy, en verde.
 */
export function ChipFecha({ fecha, hoy = false, semana = false }: { fecha: string; hoy?: boolean; semana?: boolean }) {
  const pie = semana ? DIAS_CORTOS[diaSemana(fecha)] : MESES[Number(fecha.slice(5, 7)) - 1].slice(0, 3);
  return (
    <span aria-hidden className={`grid size-12 shrink-0 place-items-center rounded-xl text-center leading-none ${hoy ? 'bg-bosc text-white' : 'bg-fons text-tinta ring-1 ring-linha'}`}>
      <span>
        <b className="block text-[17px] font-bold">{Number(fecha.slice(8, 10))}</b>
        <span className={`mt-0.5 block text-[10px] font-bold uppercase ${hoy ? 'text-white/80' : 'text-suau'}`}>{pie}</span>
      </span>
    </span>
  );
}
