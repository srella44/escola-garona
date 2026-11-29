import { useMemo, useState } from 'react';
import { CalendarDays, ClipboardCheck, History, List, Plus, Search } from 'lucide-react';
import type { Sesion } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  ESTADO_PAGO_TXT, candidatosSubstitucion, corregirHora, euros, fechaTxt, horasTxt, marcarSesion, mesDe, mesEnviado, mesTxt, mesesEntre,
  minutosEntre, nombreActividad, nombreMonitor, normalizar, registrarClaseExtra, resumenLiquidacion, sesionesDeMonitor, sesionesPrevistas,
  type Actor, type Resultado,
} from '../demo/logica';
import { Boton, Campo, Etiqueta, Kpi, Modal, Segmentado, Selector, SelectorMes, Tarjeta } from '../ui';
import { Calendario, TONO_CAL, type ChipCal } from './Calendario';

type Pestana = 'sessions' | 'calendari' | 'istoric';

/** «Es mies classes»: barra inferior Sessions / Calendari / Istoric (móvil primero). */
export function MiesClasses({ actor, irLista }: { actor: Actor; irLista: () => void }) {
  const [pestana, setPestana] = useState<Pestana>('sessions');
  const [corregir, setCorregir] = useState<Sesion | null>(null);
  const [extra, setExtra] = useState<string | null>(null);
  return (
    <div className="mx-auto max-w-xl pb-20">
      {pestana === 'sessions' && <Sesiones actor={actor} irLista={irLista} corregir={setCorregir} extra={setExtra} />}
      {pestana === 'calendari' && <CalendarioMonitor actor={actor} corregir={setCorregir} extra={setExtra} />}
      {pestana === 'istoric' && <Istoric actor={actor} corregir={setCorregir} />}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-linha bg-superficie pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-xl grid-cols-3">
          {([['sessions', 'Sessions', List], ['calendari', 'Calendari', CalendarDays], ['istoric', 'Istoric', History]] as const).map(([id, t, I]) => (
            <button key={id} onClick={() => setPestana(id)} aria-current={pestana === id ? 'page' : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${pestana === id ? 'text-marca' : 'text-suau'}`}>
              <I size={20} /> {t}
            </button>
          ))}
        </div>
      </nav>
      {corregir && <CorregirRegistre ses={corregir} actor={actor} cerrar={() => setCorregir(null)} />}
      {extra && <ClaseExtra fecha={extra} actor={actor} cerrar={() => setExtra(null)} />}
    </div>
  );
}

function FilaSesion({ ses, actor, corregir }: { ses: Sesion; actor: Actor; corregir: (s: Sesion) => void }) {
  const { estado } = useDemo();
  const cedida = ses.monitorId !== actor.id;
  const pago = sesionesDeMonitor(estado, actor.id, mesDe(ses.fecha)).find(x => x.ses.id === ses.id)?.pago;
  const editable = ses.plaza !== null && ses.titularId === actor.id && !mesEnviado(estado, actor.id, mesDe(ses.fecha));
  return (
    <li className="flex items-center gap-2 rounded-2xl bg-superficie px-3 py-2 ring-1 ring-linha">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{nombreActividad(estado, ses.actividadId)}</p>
        <p className="text-xs text-suau">{fechaTxt(ses.fecha)} · {ses.inicio}–{ses.fin}</p>
        <div className="mt-1 flex flex-wrap gap-1">
          {ses.tipo === 'Cancelada' && <Etiqueta tono="error">Anullada</Etiqueta>}
          {(ses.tipo === 'Extraordinària' || ses.tipo === 'Recuperacion') && <Etiqueta tono="marca">{ses.tipo}</Etiqueta>}
          {cedida && <Etiqueta>Substituït per {nombreMonitor(estado, ses.monitorId)}</Etiqueta>}
          {!cedida && ses.substitucion && <Etiqueta tono="lila">Substitucion de {nombreMonitor(estado, ses.titularId)}</Etiqueta>}
          {pago && pago.estado !== 'pagable' && pago.estado !== 'anullada' && <Etiqueta tono="avis">{ESTADO_PAGO_TXT[pago.estado]}</Etiqueta>}
        </div>
      </div>
      <span className="shrink-0 text-sm font-bold">{cedida ? '—' : pago?.estado === 'pagable' ? euros(pago.importe) : ''}</span>
      {editable && <Boton variante="secundario" className="shrink-0 px-3" onClick={() => corregir(ses)}>Corregir</Boton>}
    </li>
  );
}

function Sesiones({ actor, irLista, corregir, extra }: { actor: Actor; irLista: () => void; corregir: (s: Sesion) => void; extra: (f: string) => void }) {
  const { estado, ahora } = useDemo();
  const mes = mesDe(ahora.fecha);
  const r = resumenLiquidacion(estado, actor.id, mes);
  const filas = sesionesDeMonitor(estado, actor.id, mes);
  return (
    <div className="space-y-4">
      <Boton className="min-h-14 w-full text-base" onClick={irLista}><ClipboardCheck size={20} /> Passar lista</Boton>
      <div className="grid grid-cols-2 gap-2">
        <Kpi titulo="Totau deth mes" valor={euros(r.total)} nota={r.congelado ? 'impòrt barrat' : `provisionau · ${r.estado}`} />
        <Kpi titulo="Sessions hètes" valor={r.sesiones} nota={r.cedidas ? `${r.cedidas} cedides` : mesTxt(mes)} />
        <Kpi titulo="Ores" valor={horasTxt(r.minutos)} />
        <Kpi titulo="Pendentes" valor={r.pendientes} tono={r.pendientes ? 'avis' : undefined} nota="de validar o aprovar" />
      </div>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">Es mies sessions d’aguest mes</h2>
        <Boton variante="secundario" onClick={() => extra(ahora.fecha)}><Plus size={16} /> Classa extra</Boton>
      </div>
      {mesEnviado(estado, actor.id, mes) && <p className="rounded-xl bg-avis-suau px-3 py-2 text-sm font-semibold text-avis">Era liquidacion d’aguest mes ja s’a enviat: es sessions non se pòden modificar.</p>}
      <ul className="space-y-2">{filas.map(({ ses }) => <FilaSesion key={ses.id} ses={ses} actor={actor} corregir={corregir} />)}</ul>
      {!filas.length && <Tarjeta><p className="text-sm text-suau">Cap session aguest mes.</p></Tarjeta>}
    </div>
  );
}

function CalendarioMonitor({ actor, corregir, extra }: { actor: Actor; corregir: (s: Sesion) => void; extra: (f: string) => void }) {
  const { estado, ahora } = useDemo();
  const meses = mesesEntre(estado.temporada.inicio, estado.temporada.fin);
  const [mes, setMes] = useState(mesDe(ahora.fecha));
  const [dia, setDia] = useState<string | null>(null);
  const chips = useMemo(() => {
    const m = new Map<string, ChipCal[]>();
    const poner = (f: string, c: ChipCal) => m.set(f, [...(m.get(f) ?? []), c]);
    for (const x of estado.sesiones) {
      if (mesDe(x.fecha) !== mes || (x.monitorId !== actor.id && x.titularId !== actor.id)) continue;
      const tono = x.tipo === 'Cancelada' ? TONO_CAL.Cancelada : x.substitucion ? TONO_CAL.Substitucion : TONO_CAL.Registrada;
      poner(x.fecha, { clave: x.id, texto: nombreActividad(estado, x.actividadId), tono });
    }
    for (const p of sesionesPrevistas(estado, `${mes}-01`, `${mes}-31`, ahora)) {
      if (p.monitorId === actor.id) poner(p.fecha, { clave: p.clave, texto: nombreActividad(estado, p.actividadId), tono: TONO_CAL.Prevista });
    }
    return m;
  }, [estado, mes, actor.id, ahora]);
  const delDia = dia ? estado.sesiones.filter(x => x.fecha === dia && x.titularId === actor.id && x.plaza !== null) : [];
  return (
    <div className="space-y-3">
      <SelectorMes mes={mes} meses={meses} onCambio={setMes} texto={mesTxt} />
      <Calendario mes={mes} chips={chips} hoy={ahora.fecha} onDia={setDia} />
      {dia && (
        <Modal titulo={fechaTxt(dia)} onCerrar={() => setDia(null)}>
          {delDia.length > 0 && <>
            <h3 className="mb-2 text-sm font-bold">Corregir registre</h3>
            <ul className="space-y-2">
              {delDia.map(x => (
                <li key={x.id}>
                  <button className="min-h-14 w-full rounded-2xl bg-fons px-4 py-2 text-left ring-1 ring-linha" onClick={() => { setDia(null); corregir(x); }}>
                    <span className="block font-bold">{nombreActividad(estado, x.actividadId)}</span>
                    <span className="text-xs text-suau">{estado.actividades.find(a => a.id === x.actividadId)?.grupo} · {x.inicio}–{x.fin}{x.tipo === 'Cancelada' ? ' · anullada' : x.substitucion ? ` · ${nombreMonitor(estado, x.monitorId)}` : ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>}
          {dia > ahora.fecha
            ? <p className="text-sm text-suau">Dia futur: es classes previstes se registren soletes eth dia que toque.</p>
            : <Boton className="mt-4 w-full" variante="secundario" onClick={() => { const f = dia; setDia(null); extra(f); }}><Plus size={16} /> Classa extra aguest dia</Boton>}
        </Modal>
      )}
    </div>
  );
}

function Istoric({ actor, corregir }: { actor: Actor; corregir: (s: Sesion) => void }) {
  const { estado, ahora } = useDemo();
  const meses = mesesEntre(estado.temporada.inicio, ahora.fecha).filter(m => estado.sesiones.some(x => mesDe(x.fecha) === m));
  const [mes, setMes] = useState(meses.at(-1) ?? mesDe(ahora.fecha));
  const [busca, setBusca] = useState('');
  const r = resumenLiquidacion(estado, actor.id, mes);
  const filas = sesionesDeMonitor(estado, actor.id, mes).filter(({ ses }) => !busca || normalizar(nombreActividad(estado, ses.actividadId) + ses.fecha).includes(normalizar(busca)));
  return (
    <div className="space-y-3">
      <SelectorMes mes={mes} meses={meses} onCambio={setMes} texto={mesTxt} />
      <label className="flex min-h-11 items-center gap-2 rounded-xl bg-superficie px-3 ring-1 ring-linha">
        <Search size={16} className="text-suau" />
        <input className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder="Cercar…" value={busca} onChange={e => setBusca(e.target.value)} />
      </label>
      <p className="flex flex-wrap justify-between gap-2 rounded-xl bg-marca-suau px-3 py-2 text-sm font-semibold text-marca-fosc">
        <span>{r.sesiones} sessions · {horasTxt(r.minutos)}</span><span>Totau deth mes: {euros(r.total)}</span>
      </p>
      <ul className="space-y-2">{filas.map(({ ses }) => <FilaSesion key={ses.id} ses={ses} actor={actor} corregir={corregir} />)}</ul>
    </div>
  );
}

type Quien = 'jo' | 'substitucion' | 'anullada';
function CorregirRegistre({ ses, actor, cerrar }: { ses: Sesion; actor: Actor; cerrar: () => void }) {
  const { estado, ejecutar } = useDemo();
  const inicial: Quien = ses.tipo === 'Cancelada' ? 'anullada' : ses.substitucion && ses.monitorId !== ses.titularId ? 'substitucion' : 'jo';
  const [quien, setQuien] = useState<Quien>(inicial);
  const [sub, setSub] = useState(ses.substitucion ? ses.monitorId : '');
  const [h, setH] = useState({ inicio: ses.inicio, fin: ses.fin });
  const guardar = () => {
    let r: Resultado = { ok: true, estado };
    if (quien !== inicial || (quien === 'substitucion' && sub !== ses.monitorId)) {
      r = marcarSesion(estado, ses.id, quien === 'jo' ? 'normal' : quien === 'substitucion' ? 'substitut' : 'anullada', actor, sub);
    }
    if (r.ok && (h.inicio !== ses.inicio || h.fin !== ses.fin)) r = corregirHora(r.estado, ses.id, h.inicio, h.fin, actor);
    if (ejecutar(r, quien === 'substitucion' ? 'Sauvat. Era substitucion queda pendenta de validar.' : 'Registre sauvat.')) cerrar();
  };
  return (
    <Modal titulo="Corregir registre" onCerrar={cerrar} completo>
      <p className="mb-3 rounded-xl bg-fons px-3 py-2 text-sm"><b>{nombreActividad(estado, ses.actividadId)}</b> · {fechaTxt(ses.fecha)}</p>
      <div className="grid gap-4">
        <Segmentado etiqueta="Qui a hèt era classa?" valor={quien} onCambio={setQuien}
          opciones={[{ v: 'jo', t: 'Jo' }, { v: 'substitucion', t: 'Substitucion' }, { v: 'anullada', t: 'Classa anullada' }]} />
        {quien === 'substitucion' && (
          <Selector etiqueta="Companh que l’a hèta" valor={sub} onCambio={setSub} opciones={[{ v: '', t: 'Tria…' }, ...candidatosSubstitucion(estado, ses.titularId).map(m => ({ v: m.id, t: m.nombre }))]} />
        )}
        {quien !== 'anullada' && (
          <div className="grid grid-cols-3 gap-2">
            <Campo etiqueta="Inici" type="time" value={h.inicio} onChange={e => setH({ ...h, inicio: e.target.value })} />
            <Campo etiqueta="Fin" type="time" value={h.fin} onChange={e => setH({ ...h, fin: e.target.value })} />
            <Campo etiqueta="Ores hètes" readOnly value={minutosEntre(h.inicio, h.fin) > 0 ? horasTxt(minutosEntre(h.inicio, h.fin)) : '—'} />
          </div>
        )}
        <p className="text-xs text-suau">Ua substitucion que marques tu non se pague enquia que la valide era administracion. Ua classa anullada non la cobre degun.</p>
      </div>
      <Boton className="mt-5 w-full" disabled={quien === 'substitucion' && !sub} onClick={guardar}>Sauvar</Boton>
    </Modal>
  );
}

function ClaseExtra({ fecha, actor, cerrar }: { fecha: string; actor: Actor; cerrar: () => void }) {
  const { estado, ahora, ejecutar } = useDemo();
  const mias = [...new Set(estado.asignaciones.filter(a => a.monitorId === actor.id).map(a => a.actividadId))].map(id => estado.actividades.find(a => a.id === id)!).filter(Boolean);
  const [f, setF] = useState({ actividadId: mias[0]?.id ?? '', fecha, inicio: '16:30', fin: '17:30', tipo: 'Recuperacion' as 'Recuperacion' | 'Extraordinària', detalle: '' });
  const act = mias.find(a => a.id === f.actividadId);
  const min = minutosEntre(f.inicio, f.fin);
  return (
    <Modal titulo="Classa extra" onCerrar={cerrar} completo>
      {!mias.length ? <p className="text-sm text-suau">Non as activitats assignades.</p> : (
        <div className="grid gap-4">
          <div>
            <p className="mb-1 text-xs font-semibold text-suau">Activitat</p>
            <div className="grid gap-2">
              {mias.map(a => (
                <button key={a.id} type="button" aria-pressed={a.id === f.actividadId} onClick={() => setF({ ...f, actividadId: a.id })}
                  className={`min-h-12 rounded-2xl px-4 py-2 text-left ring-1 ${a.id === f.actividadId ? 'bg-marca-suau ring-2 ring-marca' : 'bg-superficie ring-linha'}`}>
                  <span className="block font-bold">{a.nombre}</span><span className="text-xs text-suau">{a.grupo}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Campo etiqueta="Data" type="date" max={ahora.fecha} value={f.fecha} onChange={e => setF({ ...f, fecha: e.target.value })} />
            <Campo etiqueta="Grop" readOnly value={act?.grupo ?? ''} />
            <Campo etiqueta="Inici" type="time" value={f.inicio} onChange={e => setF({ ...f, inicio: e.target.value })} />
            <Campo etiqueta="Fin" type="time" value={f.fin} onChange={e => setF({ ...f, fin: e.target.value })} />
            <Campo etiqueta="Ores hètes" readOnly value={min > 0 ? horasTxt(min) : '—'} />
            <Selector etiqueta="Tipe de session" valor={f.tipo} onCambio={v => setF({ ...f, tipo: v })} opciones={[{ v: 'Recuperacion', t: 'Recuperacion' }, { v: 'Extraordinària', t: 'Extraordinària' }]} />
          </div>
          <Campo etiqueta="Observacions" value={f.detalle} onChange={e => setF({ ...f, detalle: e.target.value })} />
          <p className="text-xs text-suau">Es classes extra se paguen sonque quan les aprove era administracion.</p>
          <Boton className="w-full" onClick={() => { if (ejecutar(registrarClaseExtra(estado, { ...f, monitorId: actor.id }, actor, ahora))) cerrar(); }}>Registrar classa extra</Boton>
        </div>
      )}
    </Modal>
  );
}
