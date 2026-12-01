import { DIAS_CORTOS, MESES, diaSemana } from '@garona/reglas-aee';
import { useDatos } from '../datos';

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

/**
 * Aviso al monitor de que su IBAN ha cambiado (lo cambia la administración, con su PIN; ADR 0008): se
 * enseña en «Ara» y «Eth mèn mes» hasta que lo marca como leído. Si no reconoce el cambio, que lo diga.
 */
export function AvisoIban() {
  const { extra, hacer } = useDatos();
  const aviso = extra.avisoIban as { fecha: string } | null | undefined;
  if (!aviso) return null;
  const f = new Intl.DateTimeFormat('ca-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'numeric', year: 'numeric' }).format(new Date(aviso.fecha));
  return (
    <div role="alert" data-testid="avis-iban" className="flex flex-wrap items-center gap-3 rounded-2xl border border-avis bg-avis-suau px-4 py-3 text-sm">
      <p className="min-w-0 flex-1"><b>Eth tòn IBAN a cambiat eth {f}.</b> Se non ac as demanat tu, avisa ara administracion dera AEE.</p>
      <button type="button" className="min-h-11 rounded-xl border border-linha bg-superficie px-4 font-semibold hover:bg-fons"
        onClick={() => void hacer({ t: 'avisoIbanVisto' }, { silencio: true })}>D’acòrd</button>
    </div>
  );
}
