import { useState } from 'react';
import { CalendarX, ClipboardList, Plus } from 'lucide-react';
import type { Sesion } from '../demo/datos';
import { useDemo } from '../demo/store';
import { ADMIN } from '../demo/semilla';
import {
  ESTADO_PAGO_TXT, anadirNoLectivo, candidatosSubstitucion, corregirHora, estadoLista, euros, fechaTxt, marcarSesion, mesCerrado, mesDe,
  mesTxt, mesesEntre, nombreActividad, nombreMonitor, pagoSesion, registrarClaseExtra, resolverClaseExtra, validarSubstitucion, type EstadoPago,
} from '../demo/logica';
import { Boton, Campo, Etiqueta, Modal, Selector, Tarjeta } from '../ui';
import { PasarLista } from './PasarLista';

const TONO_PAGO: Record<EstadoPago, 'ok' | 'avis' | 'error' | 'neutro'> = {
  pagable: 'ok', anullada: 'neutro', 'pendent-validacion': 'avis', 'pendent-aprovacion': 'avis', refusada: 'error',
};

export function VistaSesiones() {
  const { estado, ahora, ejecutar } = useDemo();
  const meses = mesesEntre(estado.temporada.inicio, ahora.fecha).filter(m => estado.sesiones.some(x => mesDe(x.fecha) === m)).reverse();
  const [mes, setMes] = useState(meses[0] ?? mesDe(ahora.fecha));
  const [monitorF, setMonitorF] = useState('toti');
  const [actF, setActF] = useState('toti');
  const [soloPend, setSoloPend] = useState(false);
  const [editar, setEditar] = useState<Sesion | null>(null);
  const [lista, setLista] = useState<string | null>(null);
  const [extra, setExtra] = useState(false);
  const [noLectivo, setNoLectivo] = useState(false);
  if (lista) return <PasarLista sesionId={lista} actor={ADMIN} volver={() => setLista(null)} />;

  const pendientes = estado.sesiones.filter(x => ['pendent-validacion', 'pendent-aprovacion'].includes(pagoSesion(estado, x).estado));
  const filas = (soloPend ? pendientes : estado.sesiones.filter(x => mesDe(x.fecha) === mes))
    .filter(x => monitorF === 'toti' || x.monitorId === monitorF || x.titularId === monitorF)
    .filter(x => actF === 'toti' || x.actividadId === actF)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.inicio.localeCompare(b.inicio));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">Sessions (registres)</h1>
          <p className="text-sm text-suau">Generades automaticament enquia auè. Clau estable: activitat | data | plaça.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Boton variante="secundario" onClick={() => setNoLectivo(true)}><CalendarX size={16} /> Dia non lectiu</Boton>
          <Boton onClick={() => setExtra(true)}><Plus size={16} /> Classa extra</Boton>
        </div>
      </div>
      {pendientes.length > 0 && (
        <button onClick={() => setSoloPend(!soloPend)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl bg-avis-suau px-4 py-2 text-left text-sm font-semibold text-avis">
          <span>{pendientes.length} session(s) pendentes de validar o d’aprovar</span><span className="underline">{soloPend ? 'Veir totes' : 'Veir-les'}</span>
        </button>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {!soloPend && <Selector etiqueta="Mes" valor={mes} onCambio={setMes} opciones={meses.map(m => ({ v: m, t: mesTxt(m) }))} />}
        <Selector etiqueta="Monitor" valor={monitorF} onCambio={setMonitorF} opciones={[{ v: 'toti', t: 'Toti' }, ...candidatosSubstitucion(estado, '').map(m => ({ v: m.id, t: m.nombre }))]} />
        <Selector etiqueta="Activitat" valor={actF} onCambio={setActF} opciones={[{ v: 'toti', t: 'Totes' }, ...estado.actividades.map(a => ({ v: a.id, t: a.nombre }))]} />
      </div>
      <ul className="space-y-2">
        {filas.map(ses => {
          const p = pagoSesion(estado, ses);
          const cerrado = [ses.monitorId, ses.titularId].some(m => mesCerrado(estado, m, mesDe(ses.fecha)));
          return (
            <li key={ses.id} className="rounded-2xl bg-superficie p-3 ring-1 ring-linha">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{nombreActividad(estado, ses.actividadId)} <span className="text-sm font-normal text-suau">· {fechaTxt(ses.fecha)} · {ses.inicio}–{ses.fin}</span></p>
                  <p className="text-sm">
                    {ses.substitucion ? <>{nombreMonitor(estado, ses.monitorId)} <span className="text-suau">substituís a {nombreMonitor(estado, ses.titularId)}</span></> : nombreMonitor(estado, ses.monitorId)}
                  </p>
                  <p className="break-all font-mono text-[11px] text-suau">{ses.clave}{ses.manual ? ' · modificada a man' : ''}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold">{p.estado === 'pagable' ? (p.importe === null ? <Etiqueta tono="error">Sense tarifa</Etiqueta> : euros(p.importe)) : '—'}</p>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {ses.tipo !== 'Ordinària' && <Etiqueta tono={ses.tipo === 'Cancelada' ? 'neutro' : 'marca'}>{ses.tipo === 'Cancelada' ? 'Anullada' : ses.tipo}</Etiqueta>}
                {ses.susTemporalId && <Etiqueta tono="avis">Substitucion temporau</Etiqueta>}
                <Etiqueta tono={TONO_PAGO[p.estado]}>{ESTADO_PAGO_TXT[p.estado]}</Etiqueta>
                <Etiqueta>{estadoLista(estado, ses, ahora)}</Etiqueta>
                {cerrado && <Etiqueta>Mes barrat</Etiqueta>}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {p.estado === 'pendent-validacion' && <Boton onClick={() => ejecutar(validarSubstitucion(estado, ses.id, ADMIN), 'Substitucion validada: ara se pague ath substitut.')}>Validar substitucion</Boton>}
                {p.estado === 'pendent-aprovacion' && <>
                  <Boton onClick={() => ejecutar(resolverClaseExtra(estado, ses.id, true, ADMIN), 'Classa extra aprovada.')}>Aprovar</Boton>
                  <Boton variante="secundario" onClick={() => ejecutar(resolverClaseExtra(estado, ses.id, false, ADMIN), 'Classa extra refusada.')}>Refusar</Boton>
                </>}
                {!cerrado && ses.plaza !== null && <Boton variante="secundario" onClick={() => setEditar(ses)}>Cambiar</Boton>}
                {ses.tipo !== 'Cancelada' && <Boton variante="suave" onClick={() => setLista(ses.id)}><ClipboardList size={15} /> Lista</Boton>}
              </div>
            </li>
          );
        })}
        {!filas.length && <Tarjeta><p className="text-sm text-suau">Cap session.</p></Tarjeta>}
      </ul>
      {editar && <EditarSesion ses={editar} cerrar={() => setEditar(null)} />}
      {extra && <ExtraAdmin cerrar={() => setExtra(false)} />}
      {noLectivo && <NoLectivo cerrar={() => setNoLectivo(false)} />}
    </div>
  );
}

export function EditarSesion({ ses, cerrar }: { ses: Sesion; cerrar: () => void }) {
  const { estado, ejecutar } = useDemo();
  const [sub, setSub] = useState('');
  const [h, setH] = useState({ inicio: ses.inicio, fin: ses.fin });
  return (
    <Modal titulo={`${nombreActividad(estado, ses.actividadId)} · ${fechaTxt(ses.fecha)}`} onCerrar={cerrar}>
      <p className="mb-3 text-sm text-suau">Titular: {nombreMonitor(estado, ses.titularId)}. Ua session se pague un sol còp, a qui la hè de vertat; ua classa anullada non la cobre degun.</p>
      <div className="space-y-2">
        <Boton className="w-full" variante="secundario" onClick={() => { if (ejecutar(marcarSesion(estado, ses.id, 'normal', ADMIN), 'Classa normau.')) cerrar(); }}>Classa normau (titular)</Boton>
        <div className="flex items-end gap-2">
          <div className="flex-1"><Selector etiqueta="Substitut" valor={sub} onCambio={setSub} opciones={[{ v: '', t: 'Tria…' }, ...candidatosSubstitucion(estado, ses.titularId).map(m => ({ v: m.id, t: m.nombre }))]} /></div>
          <Boton disabled={!sub} onClick={() => { if (ejecutar(marcarSesion(estado, ses.id, 'substitut', ADMIN, sub), 'Substitucion marcada e validada.')) cerrar(); }}>Marcar</Boton>
        </div>
        <Boton className="w-full" variante="peligro" onClick={() => { if (ejecutar(marcarSesion(estado, ses.id, 'anullada', ADMIN), 'Classa anullada.')) cerrar(); }}>Classa anullada</Boton>
      </div>
      <h3 className="mb-1 mt-4 text-sm font-bold">Corregir era ora reau</h3>
      <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
        <Campo etiqueta="Inici" type="time" value={h.inicio} onChange={e => setH({ ...h, inicio: e.target.value })} />
        <Campo etiqueta="Fin" type="time" value={h.fin} onChange={e => setH({ ...h, fin: e.target.value })} />
        <Boton variante="secundario" onClick={() => { if (ejecutar(corregirHora(estado, ses.id, h.inicio, h.fin, ADMIN))) cerrar(); }}>Sauvar</Boton>
      </div>
    </Modal>
  );
}

function ExtraAdmin({ cerrar }: { cerrar: () => void }) {
  const { estado, ahora, ejecutar } = useDemo();
  const monitores = candidatosSubstitucion(estado, '');
  const [f, setF] = useState({ actividadId: estado.actividades[0].id, monitorId: monitores[0]?.id ?? '', fecha: ahora.fecha, inicio: '16:30', fin: '17:30', tipo: 'Extraordinària' as 'Extraordinària' | 'Recuperacion', detalle: '' });
  return (
    <Modal titulo="Classa extra (administracion)" onCerrar={cerrar}>
      <p className="mb-3 text-sm text-suau">Registrada pera administracion queda aprovada. Es que registren es monitors demoren pendentes d’aprovacion.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Selector etiqueta="Activitat" valor={f.actividadId} onCambio={v => setF({ ...f, actividadId: v })} opciones={estado.actividades.filter(a => a.estado === 'Activa').map(a => ({ v: a.id, t: a.nombre }))} />
        <Selector etiqueta="Monitor" valor={f.monitorId} onCambio={v => setF({ ...f, monitorId: v })} opciones={monitores.map(m => ({ v: m.id, t: m.nombre }))} />
        <Campo etiqueta="Data" type="date" max={ahora.fecha} value={f.fecha} onChange={e => setF({ ...f, fecha: e.target.value })} />
        <Selector etiqueta="Tipe" valor={f.tipo} onCambio={v => setF({ ...f, tipo: v })} opciones={[{ v: 'Extraordinària', t: 'Extraordinària' }, { v: 'Recuperacion', t: 'Recuperacion' }]} />
        <Campo etiqueta="Inici" type="time" value={f.inicio} onChange={e => setF({ ...f, inicio: e.target.value })} />
        <Campo etiqueta="Fin" type="time" value={f.fin} onChange={e => setF({ ...f, fin: e.target.value })} />
      </div>
      <Boton className="mt-4 w-full" onClick={() => { if (ejecutar(registrarClaseExtra(estado, f, ADMIN, ahora))) cerrar(); }}>Registrar</Boton>
    </Modal>
  );
}

function NoLectivo({ cerrar }: { cerrar: () => void }) {
  const { estado, ahora, ejecutar } = useDemo();
  const [f, setF] = useState({ fecha: ahora.fecha, motivo: '' });
  return (
    <Modal titulo="Dia non lectiu" onCerrar={cerrar}>
      <p className="mb-3 text-sm text-suau">Tanben s’aplique entà darrèr: es sessions automatiques intactes d’aguest dia en mesi dubèrts quedaràn anullades (non se paguen).</p>
      <div className="grid gap-3">
        <Campo etiqueta="Data" type="date" value={f.fecha} onChange={e => setF({ ...f, fecha: e.target.value })} />
        <Campo etiqueta="Motiu" value={f.motivo} onChange={e => setF({ ...f, motivo: e.target.value })} />
      </div>
      <ul className="mt-3 text-xs text-suau">{estado.noLectivos.map(n => <li key={n.fecha}>{n.fecha} · {n.motivo}</li>)}</ul>
      <Boton className="mt-4 w-full" onClick={() => { if (ejecutar(anadirNoLectivo(estado, f.fecha, f.motivo, ADMIN), 'Dia non lectiu apondut.')) cerrar(); }}>Apondre</Boton>
    </Modal>
  );
}
