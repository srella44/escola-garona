import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ConPantalla, useApp, useDatos } from '../datos';
import { fuente } from '../fuente';
import { useNav, type Vista } from '../App';
import { Boton, Cabecera, Campo, Fila, Modal, Seccion } from '../ui';
import { ENTIDAD_AEE_DEFECTO, validarEntidad, type EntidadAee } from '@garona/reglas-aee';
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
  const [entidad, setEntidad] = useState(false);
  const gestion: Entrada[] = [
    { v: 'pagaments', t: 'Pagaments', sub: 'Liquidacions des monitors, mes a mes' },
    ...(imparte ? [{ v: 'mes' as const, t: 'Es mies classes', sub: 'Sessions, substitucions e totau deth mes' }] : []),
    { v: 'monitors', t: 'Monitors', sub: `${estado.monitores.filter(m => m.activo).length} actius · tarifes, accès e IBAN` },
    { v: 'activitats', t: 'Activitats', sub: `${estado.actividades.filter(a => a.estado === 'Activa').length} actives · orari e monitors` },
    { v: 'substitucions', t: 'Substitucions temporaus', sub: `${estado.substituciones.length} programades` },
    { v: 'calendari', t: 'Calendari escolar', sub: `${estado.noLectivos.length} dies non lectius` },
    { t: 'Tarifes dera temporada', sub: `${estado.temporada.nombre} · quòta, pack e prètzi`, accion: () => setTarifas(true) },
    { v: 'nauCors', t: 'Nau cors', sub: 'Preparar e activar era temporada vinenta' },
    { t: 'Identitat dera AEE', sub: 'Nòm legau, NIF e adreça des documents', accion: () => setEntidad(true) },
  ];
  const consultas: Entrada[] = [
    { v: 'informes', t: 'Informes', sub: 'Mensuau generau, per monitor e crubaments' },
    { v: 'assistencia', t: 'Assisténcia', sub: 'Per mesi, activitat e alumne · CSV' },
    { v: 'registre', t: 'Registre de cambis', sub: 'Tot çò que s’a hèt, sense possibilitat d’eliminar-lo' },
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
      {entidad && <ConPantalla p={{ p: 'entitat' }} compacto><HojaEntidad cerrar={() => setEntidad(false)} /></ConPantalla>}
    </div>
  );
}

/**
 * Identidad de la AEE que sale en la cabecera de los documentos de pago y los resúmenes anuales:
 * nombre legal, NIF (validado con su control) y dirección. Solo administración; queda en el registro.
 */
function HojaEntidad({ cerrar }: { cerrar: () => void }) {
  const { extra, hacer } = useDatos();
  const e = (extra.entitat as EntidadAee | undefined) ?? ENTIDAD_AEE_DEFECTO;
  const [f, setF] = useState({ nombre: e.nombre, nif: e.nif, direccion: e.direccion ?? '' });
  const [enviando, setEnviando] = useState(false);
  const v = validarEntidad(f);
  const cambiado = f.nombre !== e.nombre || f.nif !== e.nif || f.direccion !== (e.direccion ?? '');
  const guardar = async () => {
    setEnviando(true);
    const r = await hacer({ t: 'entidad', datos: f });
    setEnviando(false);
    if (r) cerrar();
  };
  return (
    <Modal titulo="Identitat dera AEE" onCerrar={cerrar}
      pie={<Boton disabled={!cambiado || !v.ok || enviando} onClick={() => void guardar()}>{enviando ? 'Sauvant…' : 'Sauvar'}</Boton>}>
      <p className="mb-3 text-sm text-suau">Çò que se ve ena capçalera des documents (fuelhes de pagament, resums e resums anuaus). Es documents ja baishadi non cambien.</p>
      <div className="grid gap-3">
        <Campo etiqueta="Nòm legau" value={f.nombre} onChange={x => setF({ ...f, nombre: x.target.value })} />
        <Campo etiqueta="NIF (opcionau)" placeholder="G00000000" autoCapitalize="characters" value={f.nif} onChange={x => setF({ ...f, nif: x.target.value })} />
        <Campo etiqueta="Adreça (opcionau)" value={f.direccion} onChange={x => setF({ ...f, direccion: x.target.value })} />
        {!v.ok && cambiado && <p role="alert" className="text-sm font-semibold text-error">{v.mensaje}</p>}
        <p className="text-xs text-suau">Eth cambi (abans e dempús) quede en registre de cambis.</p>
      </div>
    </Modal>
  );
}
