import { useState } from 'react';
import { CalendarClock, Pencil, Plus, UserPlus } from 'lucide-react';
import {
  DIAS_CORTOS, TIPO_TARIFA_TXT, aCentimos, candidatosSubstitucion, centimosATexto, euros,
  horarioVigente, horasTxt, minutosEntre, nombreMonitor, type Actividad, type Franja,
  type TipoTarifa, type DatosActividad,
} from '@garona/reglas-aee';
import { ConPantalla, useDatos } from '../datos';
import { Boton, Campo, Etiqueta, Modal, Selector, Tarjeta } from '../ui';

export function VistaActividades() {
  return <ConPantalla p={{ p: 'activitats' }}><VistaActividadesIn /></ConPantalla>;
}

function VistaActividadesIn() {
  const { estado, ahora } = useDatos();
  const [filtro, setFiltro] = useState<'Activa' | 'toti'>('Activa');
  const [editar, setEditar] = useState<Actividad | 'naua' | null>(null);
  const [horario, setHorario] = useState<Actividad | null>(null);
  const [asignar, setAsignar] = useState<Actividad | null>(null);
  const lista = estado.actividades.filter(a => filtro === 'toti' || a.estado === 'Activa');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-xl font-extrabold">Activitats</h1>
        <div className="flex items-end gap-2">
          <Selector etiqueta="Estat" valor={filtro} onCambio={setFiltro} opciones={[{ v: 'Activa', t: 'Actives' }, { v: 'toti', t: 'Totes' }]} />
          <Boton onClick={() => setEditar('naua')}><Plus size={16} /> Activitat naua</Boton>
        </div>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {lista.map(a => {
          const h = horarioVigente(a, ahora.fecha);
          const asig = estado.asignaciones.filter(x => x.actividadId === a.id).sort((x, y) => x.plaza - y.plaza || x.desde.localeCompare(y.desde));
          return (
            <Tarjeta key={a.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-bold">{a.nombre}</h2>
                  <p className="text-sm text-suau">{a.grupo} · {a.franja}</p>
                </div>
                <Etiqueta tono={a.estado === 'Activa' ? 'ok' : 'neutro'}>{a.estado}</Etiqueta>
              </div>
              {h && <p className="mt-2 text-sm"><b>{h.dias.map(d => DIAS_CORTOS[d]).join(', ')}</b> · {h.inicio}–{h.fin} · {horasTxt(minutosEntre(h.inicio, h.fin))}</p>}
              {a.horarios.length > 1 && (
                <p className="text-xs text-suau">Orari istoric: {a.horarios.map(x => `des de ${x.desde}: ${x.inicio}–${x.fin}`).join(' · ')}</p>
              )}
              <p className="mt-1 text-sm">{TIPO_TARIFA_TXT[a.tipoTarifa]}{a.tipoTarifa !== 'monitor' && <> · {a.tarifa === null ? <Etiqueta tono="avis">Pendent</Etiqueta> : `${euros(a.tarifa)}${a.tipoTarifa === 'activitat' ? '/h' : ' per classa'}`}</>}</p>
              <ul className="mt-2 space-y-1 text-sm">
                {asig.map(x => (
                  <li key={x.id} className="flex flex-wrap items-center gap-x-2 rounded-lg bg-fons px-2 py-1">
                    <span className="font-semibold">Plaça {x.plaza}: {nombreMonitor(estado, x.monitorId)}</span>
                    <span className="text-xs text-suau">des de {x.desde}{x.hasta ? ` enquia ${x.hasta}` : ''}</span>
                    {x.hasta && x.hasta < ahora.fecha && <Etiqueta>Finalizada</Etiqueta>}
                  </li>
                ))}
                {!asig.length && <li><Etiqueta tono="avis">Pendent d’assignar</Etiqueta></li>}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <Boton variante="secundario" onClick={() => setEditar(a)}><Pencil size={15} /> Editar</Boton>
                <Boton variante="secundario" onClick={() => setHorario(a)}><CalendarClock size={15} /> Cambiar orari</Boton>
                <Boton variante="secundario" onClick={() => setAsignar(a)}><UserPlus size={15} /> Monitors</Boton>
              </div>
            </Tarjeta>
          );
        })}
      </div>
      {editar && <EditarActividad a={editar === 'naua' ? null : editar} cerrar={() => setEditar(null)} />}
      {horario && <CambiarHorario a={horario} cerrar={() => setHorario(null)} />}
      {asignar && <Asignaciones a={asignar} cerrar={() => setAsignar(null)} />}
    </div>
  );
}

function EditarActividad({ a, cerrar }: { a: Actividad | null; cerrar: () => void }) {
  const { estado, hacer, avisar } = useDatos();
  const [f, setF] = useState({
    nombre: a?.nombre ?? '', grupo: a?.grupo ?? '', franja: a?.franja ?? 'Primària' as Franja, estado: a?.estado ?? 'Activa' as Actividad['estado'],
    tipoTarifa: a?.tipoTarifa ?? 'monitor' as TipoTarifa, tarifa: centimosATexto(a?.tarifa ?? null), inicio: a?.inicio ?? '', fin: a?.fin ?? '',
    dias: [1] as number[], hInicio: '16:30', hFin: '17:30',
  });
  const guardar = () => {
    const tarifa = f.tarifa.trim() ? aCentimos(f.tarifa) : null;
    if (f.tarifa.trim() && tarifa === null) return avisar('error', 'Tarifa non valida.');
    const d: DatosActividad = {
      id: a?.id, nombre: f.nombre, grupo: f.grupo, franja: f.franja, estado: f.estado, tipoTarifa: f.tipoTarifa,
      tarifa: f.tipoTarifa === 'monitor' ? null : tarifa, inicio: f.inicio || null, fin: f.fin || null,
      horario: a ? undefined : { desde: estado.temporada.inicio, dias: f.dias, inicio: f.hInicio, fin: f.hFin },
    };
    void hacer({ t: 'guardarActividad', datos: d }, { ok: a ? 'Activitat sauvada.' : 'Activitat creada.' }).then(r => { if (r) cerrar(); });
  };
  return (
    <Modal titulo={a ? `Editar · ${a.nombre}` : 'Activitat naua'} onCerrar={cerrar}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Nòm" value={f.nombre} onChange={e => setF({ ...f, nombre: e.target.value })} />
        <Campo etiqueta="Grop" value={f.grupo} onChange={e => setF({ ...f, grupo: e.target.value })} />
        <Selector etiqueta="Franja" valor={f.franja} onCambio={v => setF({ ...f, franja: v })} opciones={(['Infantila', 'Primària', 'Tarde'] as const).map(v => ({ v, t: v }))} />
        <Selector etiqueta="Estat" valor={f.estado} onCambio={v => setF({ ...f, estado: v })} opciones={(['Activa', 'Inactiva', 'Arxivada'] as const).map(v => ({ v, t: v }))} />
        <Selector etiqueta="Tipe de tarifa" valor={f.tipoTarifa} onCambio={v => setF({ ...f, tipoTarifa: v })} opciones={(Object.keys(TIPO_TARIFA_TXT) as TipoTarifa[]).map(v => ({ v, t: TIPO_TARIFA_TXT[v] }))} />
        {f.tipoTarifa !== 'monitor' && <Campo etiqueta={f.tipoTarifa === 'activitat' ? 'Tarifa (€/ora)' : 'Impòrt per classa (€)'} inputMode="decimal" value={f.tarifa} onChange={e => setF({ ...f, tarifa: e.target.value })} />}
        <Campo etiqueta="Data d’inici (opcionau)" type="date" value={f.inicio} onChange={e => setF({ ...f, inicio: e.target.value })} />
        <Campo etiqueta="Data de fin (opcionau)" type="date" value={f.fin} onChange={e => setF({ ...f, fin: e.target.value })} />
      </div>
      {!a && <DiasHoras dias={f.dias} inicio={f.hInicio} fin={f.hFin} cambio={(dias, hInicio, hFin) => setF({ ...f, dias, hInicio, hFin })} />}
      {a && <p className="mt-3 text-xs text-suau">Er orari se cambie damb «Cambiar orari» e ua data d’efècte.</p>}
      <Boton className="mt-4 w-full" onClick={guardar}>Sauvar</Boton>
    </Modal>
  );
}

function DiasHoras({ dias, inicio, fin, cambio }: { dias: number[]; inicio: string; fin: string; cambio: (d: number[], i: string, f: string) => void }) {
  return (
    <div className="mt-3 space-y-3">
      <div>
        <p className="mb-1 text-xs font-semibold text-suau">Dies</p>
        <div className="flex flex-wrap gap-1.5">
          {[1, 2, 3, 4, 5].map(d => (
            <button key={d} onClick={() => cambio(dias.includes(d) ? dias.filter(x => x !== d) : [...dias, d].sort(), inicio, fin)}
              className={`min-h-11 min-w-11 rounded-xl text-sm font-bold ${dias.includes(d) ? 'bg-marca text-white' : 'bg-fons text-suau'}`}>{DIAS_CORTOS[d]}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Campo etiqueta="Inici" type="time" value={inicio} onChange={e => cambio(dias, e.target.value, fin)} />
        <Campo etiqueta="Fin" type="time" value={fin} onChange={e => cambio(dias, inicio, e.target.value)} />
      </div>
    </div>
  );
}

function CambiarHorario({ a, cerrar }: { a: Actividad; cerrar: () => void }) {
  const { ahora, hacer } = useDatos();
  const h = horarioVigente(a, ahora.fecha) ?? a.horarios.at(-1) ?? { dias: [1], inicio: '16:30', fin: '17:30', desde: ahora.fecha };
  const [f, setF] = useState({ desde: ahora.fecha, dias: h.dias, inicio: h.inicio, fin: h.fin });
  return (
    <Modal titulo={`Cambiar orari · ${a.nombre}`} onCerrar={cerrar}>
      <p className="text-sm text-suau">Era session se identifique per activitat, data e plaça, non pera ora. Es sessions intactes des mesi dubèrts s’actualizen sense duplicar-se; es des mesi barradi non se tòquen.</p>
      <Campo className="mt-3" etiqueta="A partir deth dia" type="date" value={f.desde} onChange={e => setF({ ...f, desde: e.target.value })} />
      <DiasHoras dias={f.dias} inicio={f.inicio} fin={f.fin} cambio={(dias, inicio, fin) => setF({ ...f, dias, inicio, fin })} />
      <Boton className="mt-4 w-full" onClick={() => hacer({ t: 'horario', id: a.id, ...f }, { ok: 'Orari cambiat.' }).then(r => { if (r) cerrar(); })}>Sauvar orari</Boton>
    </Modal>
  );
}

function Asignaciones({ a, cerrar }: { a: Actividad; cerrar: () => void }) {
  const { estado, ahora, hacer } = useDatos();
  const asig = estado.asignaciones.filter(x => x.actividadId === a.id);
  const [f, setF] = useState({ monitorId: '', plaza: '1', desde: ahora.fecha, hasta: '' });
  const [fin, setFin] = useState<Record<string, string>>({});
  return (
    <Modal titulo={`Monitors · ${a.nombre}`} onCerrar={cerrar}>
      <p className="mb-3 text-sm text-suau">Cada plaça a un monitor titular damb datas de vigéncia. Damb dues places, cada monitor cobre es sues sessions.</p>
      <ul className="space-y-2">
        {asig.map(x => (
          <li key={x.id} className="rounded-xl bg-fons p-2 text-sm">
            <p className="font-semibold">Plaça {x.plaza}: {nombreMonitor(estado, x.monitorId)}</p>
            <p className="text-xs text-suau">des de {x.desde}{x.hasta ? ` enquia ${x.hasta}` : ' · sense fin'}</p>
            {!x.hasta && (
              <div className="mt-1 flex items-end gap-2">
                <Campo etiqueta="Finalizar eth dia" type="date" value={fin[x.id] ?? ''} onChange={e => setFin({ ...fin, [x.id]: e.target.value })} />
                <Boton variante="secundario" disabled={!fin[x.id]} onClick={() => hacer({ t: 'finalizarAsignacion', id: x.id, fins: fin[x.id] }, { ok: 'Assignacion finalizada.' })}>Finalizar</Boton>
              </div>
            )}
          </li>
        ))}
      </ul>
      <h3 className="mb-2 mt-4 text-sm font-bold">Assignar monitor</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        <Selector etiqueta="Monitor" valor={f.monitorId} onCambio={v => setF({ ...f, monitorId: v })} opciones={[{ v: '', t: 'Tria…' }, ...candidatosSubstitucion(estado, '').map(m => ({ v: m.id, t: m.nombre }))]} />
        <Selector etiqueta="Plaça" valor={f.plaza} onCambio={v => setF({ ...f, plaza: v })} opciones={['1', '2', '3'].map(v => ({ v, t: `Plaça ${v}` }))} />
        <Campo etiqueta="Des de" type="date" value={f.desde} onChange={e => setF({ ...f, desde: e.target.value })} />
        <Campo etiqueta="Enquia (opcionau)" type="date" value={f.hasta} onChange={e => setF({ ...f, hasta: e.target.value })} />
      </div>
      <Boton className="mt-3 w-full" disabled={!f.monitorId}
        onClick={() => hacer({ t: 'asignar', datos: { actividadId: a.id, monitorId: f.monitorId, plaza: Number(f.plaza), desde: f.desde, hasta: f.hasta || null } }, { ok: 'Monitor assignat.' })}>
        Assignar
      </Boton>
    </Modal>
  );
}
