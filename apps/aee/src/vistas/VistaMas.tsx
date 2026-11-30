import { useState } from 'react';
import { BarChart3, CalendarRange, ChevronRight, ClipboardList, History, RotateCcw, Settings2, Shapes, UserCog, UserRoundCog, Wallet, Banknote } from 'lucide-react';
import { ConPantalla, useApp, useDatos } from '../datos';
import { fuente } from '../fuente';
import { useNav, type Vista } from '../App';
import { ConfigTarifas } from './VistaInscripciones';

/** «Mès»: lo que se usa poco, en una lista con lo que hay dentro de cada cosa. */
export function VistaMas() {
  return <ConPantalla p={{ p: 'activitats' }}><VistaMasIn /></ConPantalla>;
}

function VistaMasIn() {
  const { ir, imparte } = useNav();
  const { estado } = useDatos();
  const { avisar } = useApp();
  const [tarifas, setTarifas] = useState(false);
  const entradas: { v?: Vista; t: string; sub: string; icono: typeof Shapes; accion?: () => void }[] = [
    // «Passar lista» no se repite aquí: es el botón central de la barra (o el grande de la lateral).
    { v: 'pagaments', t: 'Pagaments', sub: 'Liquidacions des monitors, mes a mes', icono: Banknote },
    ...(imparte ? [{ v: 'mes' as const, t: 'Es mies classes', sub: 'Sessions, substitucions e totau deth mes', icono: Wallet }] : []),
    { v: 'monitors', t: 'Monitors', sub: `${estado.monitores.filter(m => m.activo).length} actius · tarifes, accès e IBAN`, icono: UserCog },
    { v: 'activitats', t: 'Activitats', sub: `${estado.actividades.filter(a => a.estado === 'Activa').length} actives · orari e monitors`, icono: Shapes },
    { v: 'calendari', t: 'Calendari escolar', sub: `Calendari dera escòla e ${estado.noLectivos.length} dies non lectius`, icono: CalendarRange },
    { v: 'substitucions', t: 'Substitucions temporaus', sub: `${estado.substituciones.length} programades`, icono: UserRoundCog },
    { t: 'Tarifes dera temporada', sub: `${estado.temporada.nombre} · quòta, pack e prètzi`, icono: Settings2, accion: () => setTarifas(true) },
    { v: 'assistencia', t: 'Assisténcia', sub: 'Per activitat e per alumne', icono: ClipboardList },
    { v: 'informes', t: 'Informes', sub: 'Mensuau generau, per monitor e crubaments', icono: BarChart3 },
    { v: 'registre', t: 'Registre de cambis', sub: 'Tot çò que s’a hèt, sense possibilitat d’esborrar', icono: History },
  ];
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <ul className="divide-y divide-linha overflow-hidden rounded-2xl bg-superficie ring-1 ring-linha">
        {entradas.map(e => (
          <li key={e.t}>
            <button onClick={() => (e.accion ? e.accion() : e.v && ir(e.v))} className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fons">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-bosc-suau text-bosc"><e.icono size={19} aria-hidden /></span>
              <span className="min-w-0 flex-1"><span className="block font-semibold">{e.t}</span><span className="block truncate text-xs text-suau">{e.sub}</span></span>
              <ChevronRight size={18} className="shrink-0 text-suau" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {fuente.reiniciar && <button className="flex min-h-11 items-center gap-2 px-2 text-sm font-semibold text-suau" onClick={() => { fuente.reiniciar!(); avisar('ok', 'Demo reiniciada.'); }}><RotateCcw size={15} /> Reiniciar era demo</button>}
      {tarifas && <ConPantalla p={{ p: 'temporada' }}><ConfigTarifas cerrar={() => setTarifas(false)} /></ConPantalla>}
    </div>
  );
}
