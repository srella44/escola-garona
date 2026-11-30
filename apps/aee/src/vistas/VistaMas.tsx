import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ConPantalla, useApp, useDatos } from '../datos';
import { fuente } from '../fuente';
import { useNav, type Vista } from '../App';
import { Cabecera, Fila, Seccion } from '../ui';
import { ConfigTarifas } from './VistaInscripciones';

/**
 * «Mès»: lo que se usa poco, en dos bloques (gestión y consultas), cada entrada con lo que
 * hay dentro. Sin iconos decorativos. «Passar lista» no se repite: es el botón central.
 */
export function VistaMas() {
  return <ConPantalla p={{ p: 'activitats' }}><VistaMasIn /></ConPantalla>;
}

interface Entrada { v?: Vista; t: string; sub: string; accion?: () => void }

function VistaMasIn() {
  const { ir, imparte } = useNav();
  const { estado } = useDatos();
  const { avisar } = useApp();
  const [tarifas, setTarifas] = useState(false);
  const gestion: Entrada[] = [
    { v: 'pagaments', t: 'Pagaments', sub: 'Liquidacions des monitors, mes a mes' },
    ...(imparte ? [{ v: 'mes' as const, t: 'Es mies classes', sub: 'Sessions, substitucions e totau deth mes' }] : []),
    { v: 'monitors', t: 'Monitors', sub: `${estado.monitores.filter(m => m.activo).length} actius · tarifes, accès e IBAN` },
    { v: 'activitats', t: 'Activitats', sub: `${estado.actividades.filter(a => a.estado === 'Activa').length} actives · orari e monitors` },
    { v: 'substitucions', t: 'Substitucions temporaus', sub: `${estado.substituciones.length} programades` },
    { v: 'calendari', t: 'Calendari escolar', sub: `${estado.noLectivos.length} dies non lectius` },
    { t: 'Tarifes dera temporada', sub: `${estado.temporada.nombre} · quòta, pack e prètzi`, accion: () => setTarifas(true) },
    { v: 'nauCors', t: 'Nau cors', sub: 'Preparar e activar era temporada vinenta' },
  ];
  const consultas: Entrada[] = [
    { v: 'informes', t: 'Informes', sub: 'Mensuau generau, per monitor e crubaments' },
    { v: 'assistencia', t: 'Assisténcia', sub: 'Per mesi, activitat e alumne · CSV' },
    { v: 'registre', t: 'Registre de cambis', sub: 'Tot çò que s’a hèt, sense possibilitat d’esborrar' },
  ];
  const lista = (xs: Entrada[]) => (
    <ul className="divide-y divide-linha">
      {xs.map(e => <li key={e.t}><Fila titulo={e.t} detalle={e.sub} onClick={() => (e.accion ? e.accion() : e.v && ir(e.v))} /></li>)}
    </ul>
  );
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <Cabecera titulo="Mès" />
      <Seccion titulo="Gestion">{lista(gestion)}</Seccion>
      <Seccion titulo="Consultes">{lista(consultas)}</Seccion>
      {fuente.reiniciar && (
        <button className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-suau hover:text-tinta" onClick={() => { fuente.reiniciar!(); avisar('ok', 'Demo reiniciada.'); }}>
          <RotateCcw size={15} aria-hidden /> Reiniciar era demo
        </button>
      )}
      {tarifas && <ConPantalla p={{ p: 'temporada' }}><ConfigTarifas cerrar={() => setTarifas(false)} /></ConPantalla>}
    </div>
  );
}
