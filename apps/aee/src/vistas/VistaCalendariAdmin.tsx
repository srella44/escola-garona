import { useMemo, useState } from 'react';
import type { Sesion } from '../demo/datos';
import { useDemo } from '../demo/store';
import { candidatosSubstitucion, fechaTxt, mesDe, mesTxt, mesesEntre, nombreActividad, nombreMonitor, sesionesPrevistas } from '../demo/logica';
import { Etiqueta, Modal, Selector, SelectorMes } from '../ui';
import { Calendario, TONO_CAL, type ChipCal } from './Calendario';
import { EditarSesion } from './VistaSesiones';

/** Calendario de todas las actividades con filtros; un día abre sus sesiones para corregirlas. */
export function VistaCalendariAdmin() {
  const { estado, ahora } = useDemo();
  const meses = mesesEntre(estado.temporada.inicio, estado.temporada.fin);
  const [mes, setMes] = useState(mesDe(ahora.fecha));
  const [mon, setMon] = useState('toti');
  const [act, setAct] = useState('toti');
  const [dia, setDia] = useState<string | null>(null);
  const [editar, setEditar] = useState<Sesion | null>(null);
  const pasa = (a: string, m: string, t: string) => (act === 'toti' || a === act) && (mon === 'toti' || m === mon || t === mon);
  const chips = useMemo(() => {
    const m = new Map<string, ChipCal[]>();
    const poner = (f: string, c: ChipCal) => m.set(f, [...(m.get(f) ?? []), c]);
    for (const x of estado.sesiones) {
      if (mesDe(x.fecha) !== mes || !pasa(x.actividadId, x.monitorId, x.titularId)) continue;
      poner(x.fecha, { clave: x.id, texto: nombreActividad(estado, x.actividadId), tono: x.tipo === 'Cancelada' ? TONO_CAL.Cancelada : x.substitucion ? TONO_CAL.Substitucion : TONO_CAL.Registrada });
    }
    for (const p of sesionesPrevistas(estado, `${mes}-01`, `${mes}-31`, ahora)) {
      if (pasa(p.actividadId, p.monitorId, p.titularId)) poner(p.fecha, { clave: p.clave, texto: nombreActividad(estado, p.actividadId), tono: TONO_CAL.Prevista });
    }
    return m;
  }, [estado, mes, mon, act, ahora]);
  const delDia = dia ? estado.sesiones.filter(x => x.fecha === dia && pasa(x.actividadId, x.monitorId, x.titularId)) : [];
  const previstas = dia ? sesionesPrevistas(estado, dia, dia, ahora).filter(p => pasa(p.actividadId, p.monitorId, p.titularId)) : [];
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-extrabold">Calendari</h1>
      <div className="grid gap-2 sm:grid-cols-3">
        <SelectorMes mes={mes} meses={meses} onCambio={setMes} texto={mesTxt} />
        <Selector etiqueta="" valor={mon} onCambio={setMon} opciones={[{ v: 'toti', t: 'Toti es monitors' }, ...candidatosSubstitucion(estado, '').map(m => ({ v: m.id, t: m.nombre }))]} />
        <Selector etiqueta="" valor={act} onCambio={setAct} opciones={[{ v: 'toti', t: 'Totes es activitats' }, ...estado.actividades.filter(a => a.estado === 'Activa').map(a => ({ v: a.id, t: a.nombre }))]} />
      </div>
      <Calendario mes={mes} chips={chips} hoy={ahora.fecha} onDia={setDia} />
      {dia && !editar && (
        <Modal titulo={fechaTxt(dia)} onCerrar={() => setDia(null)}>
          <ul className="space-y-2">
            {delDia.map(x => (
              <li key={x.id}>
                <button className="min-h-14 w-full rounded-2xl bg-fons px-4 py-2 text-left ring-1 ring-linha disabled:opacity-60" disabled={x.plaza === null} onClick={() => setEditar(x)}>
                  <span className="block font-bold">{nombreActividad(estado, x.actividadId)} <span className="font-normal text-suau">· {x.inicio}–{x.fin}</span></span>
                  <span className="text-xs text-suau">{nombreMonitor(estado, x.monitorId)}{x.substitucion ? ` (substituís a ${nombreMonitor(estado, x.titularId)})` : ''}{x.tipo !== 'Ordinària' ? ` · ${x.tipo === 'Cancelada' ? 'Anullada' : x.tipo}` : ''}</span>
                </button>
              </li>
            ))}
            {previstas.map(p => (
              <li key={p.clave} className="rounded-2xl px-4 py-2 ring-1 ring-linha">
                <span className="block font-bold">{nombreActividad(estado, p.actividadId)} <span className="font-normal text-suau">· {p.inicio}–{p.fin}</span></span>
                <span className="text-xs text-suau">{nombreMonitor(estado, p.monitorId)} </span><Etiqueta tono="info">Prevista</Etiqueta>
              </li>
            ))}
            {!delDia.length && !previstas.length && <li className="text-sm text-suau">Cap session.</li>}
          </ul>
        </Modal>
      )}
      {editar && <EditarSesion ses={editar} cerrar={() => { setEditar(null); setDia(null); }} />}
    </div>
  );
}
