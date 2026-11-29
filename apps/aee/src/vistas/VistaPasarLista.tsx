import { useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Search } from 'lucide-react';
import { DIAS_CORTOS, MESES } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  actividadesParaLista, diaSemana, estadoLista, fechaTxt, mesDe, nombreMonitor, normalizar, sesionEmpezada,
  sesionesParaLista, sesionesPrevistas, sumarDias, type Actor,
} from '../demo/logica';
import { Boton, Etiqueta, Modal, Tarjeta } from '../ui';
import { PasarLista } from './PasarLista';

const corto = (f: string) => `${Number(f.slice(8))} ${MESES[Number(f.slice(5, 7)) - 1].slice(0, 3)}.`;

/** Pantalla «Passar lista»: triar activitat, pròxima session, tres anteriores e calendari. */
export function VistaPasarLista({ actor }: { actor: Actor }) {
  const { estado, ahora } = useDemo();
  const actividades = useMemo(() => {
    const propias = new Set(actividadesParaLista(estado, { ...actor, admin: false }, ahora).map(a => a.id));
    return actividadesParaLista(estado, actor, ahora).sort((a, b) => Number(propias.has(b.id)) - Number(propias.has(a.id)) || a.nombre.localeCompare(b.nombre));
  }, [estado, actor, ahora]);
  const sugerida = estado.sesiones.find(x => x.fecha === ahora.fecha && x.monitorId === actor.id && x.tipo !== 'Cancelada')?.actividadId ?? null;
  const [actId, setActId] = useState<string | null>(sugerida);
  const [abierto, setAbierto] = useState(!sugerida);
  const [busca, setBusca] = useState('');
  const [sesionId, setSesionId] = useState<string | null>(null);
  const [cal, setCal] = useState(false);

  if (sesionId) return <PasarLista sesionId={sesionId} actor={actor} volver={() => setSesionId(null)} />;
  const act = actividades.find(a => a.id === actId);
  const sesiones = act ? sesionesParaLista(estado, act.id, actor) : [];
  const empezadas = sesiones.filter(x => sesionEmpezada(x, ahora));
  const deHoy = empezadas.filter(x => x.fecha === ahora.fecha);
  const anteriores = empezadas.filter(x => x.fecha < ahora.fecha).slice(-3).reverse();
  const futuraHoy = sesiones.find(x => !sesionEmpezada(x, ahora));
  const prevista = act && !futuraHoy
    ? sesionesPrevistas(estado, sumarDias(ahora.fecha, 1), sumarDias(ahora.fecha, 45), ahora).find(p => p.actividadId === act.id && (actor.admin || p.monitorId === actor.id))
    : undefined;
  const proxima = futuraHoy ?? prevista;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-extrabold">Passar lista</h1>
      <div className="rounded-2xl bg-superficie ring-1 ring-linha">
        <button className="flex min-h-14 w-full items-center gap-2 px-4 text-left" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-bold text-marca">{act ? act.nombre : 'Triga ua activitat'}</span>
            <span className="block text-xs text-suau">{act ? act.grupo : actor.admin ? 'Totes es activitats actives' : 'Activitats assignades'}</span>
          </span>
          <ChevronDown size={18} className={abierto ? 'rotate-180' : ''} />
        </button>
        {abierto && (
          <div className="border-t border-linha p-2">
            <label className="mb-2 flex min-h-11 items-center gap-2 rounded-xl bg-fons px-3">
              <Search size={16} className="text-suau" />
              <input className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder="Cercar activitat" value={busca} onChange={e => setBusca(e.target.value)} />
            </label>
            <ul className="max-h-72 space-y-1 overflow-y-auto">
              {actividades.filter(a => !busca || normalizar(a.nombre + a.grupo).includes(normalizar(busca))).map(a => (
                <li key={a.id}>
                  <button onClick={() => { setActId(a.id); setAbierto(false); }}
                    className={`min-h-12 w-full rounded-xl px-3 py-1.5 text-left ${a.id === actId ? 'bg-marca text-white' : 'bg-fons'}`}>
                    <span className="block text-sm font-bold">{a.nombre}</span>
                    <span className={`block text-xs ${a.id === actId ? 'text-white/80' : 'text-suau'}`}>{a.grupo}</span>
                  </button>
                </li>
              ))}
              {!actividades.length && <li className="p-2 text-sm text-suau">Non as activitats assignades.</li>}
            </ul>
          </div>
        )}
      </div>

      {act && (
        <>
          {deHoy.map(x => {
            const el = estadoLista(estado, x, ahora);
            return (
              <Tarjeta key={x.id} className="ring-2 ring-marca">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-marca">Session d’aué</p>
                    <p className="text-lg font-extrabold">{x.inicio}–{x.fin}</p>
                    <p className="text-sm text-suau">{nombreMonitor(estado, x.monitorId)}{x.substitucion ? ` · substituís a ${nombreMonitor(estado, x.titularId)}` : ''}</p>
                  </div>
                  <Etiqueta tono={el === 'Lista passada' ? 'ok' : 'avis'}>{el}</Etiqueta>
                </div>
                <Boton className="mt-3 w-full" onClick={() => setSesionId(x.id)}>{el === 'Lista passada' ? 'Revisar lista' : 'Passar lista'}</Boton>
              </Tarjeta>
            );
          })}
          {proxima && (
            <div className="rounded-2xl bg-acent/20 p-4 ring-1 ring-acent">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-avis">Pròxima session programada</p>
                  <p className="text-lg font-extrabold text-marca-fosc">{fechaTxt(proxima.fecha)} · {proxima.inicio}</p>
                  <p className="text-sm text-suau">{act.nombre} · {nombreMonitor(estado, proxima.monitorId)}</p>
                  <p className="flex items-center gap-1 text-xs text-suau"><Clock size={12} /> {proxima.inicio}–{proxima.fin}</p>
                </div>
                <Etiqueta tono="avis"><Clock size={12} /> Futura</Etiqueta>
              </div>
            </div>
          )}
          <div>
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-suau">Tres sessions anteriores</h2>
            <div className="flex flex-wrap gap-2">
              {anteriores.map(x => {
                const pasada = estadoLista(estado, x, ahora) === 'Lista passada';
                return (
                  <button key={x.id} onClick={() => setSesionId(x.id)} className={`min-h-12 rounded-xl px-3 py-1 text-left ring-1 ${pasada ? 'bg-ok-suau ring-ok' : 'bg-superficie ring-linha'}`}>
                    <span className="block text-xs font-bold">{corto(x.fecha)}</span>
                    <span className={`flex items-center gap-1 text-[11px] font-semibold ${pasada ? 'text-ok' : 'text-error'}`}>{pasada ? <><Check size={11} /> Passada</> : <><Clock size={11} /> Pendent</>}</span>
                  </button>
                );
              })}
              <Boton onClick={() => setCal(true)}><CalendarDays size={16} /> Calendari <ChevronRight size={15} /></Boton>
            </div>
            {!anteriores.length && <p className="mt-1 text-sm text-suau">Encara non i a sessions passades.</p>}
          </div>
        </>
      )}
      {cal && act && <CalendarioSesiones sesiones={empezadas} abrir={id => { setCal(false); setSesionId(id); }} cerrar={() => setCal(false)} />}
    </div>
  );
}

function CalendarioSesiones({ sesiones, abrir, cerrar }: { sesiones: ReturnType<typeof sesionesParaLista>; abrir: (id: string) => void; cerrar: () => void }) {
  const { estado, ahora } = useDemo();
  const [mes, setMes] = useState(mesDe(ahora.fecha));
  const mover = (n: number) => {
    let [y, m] = [Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) + n];
    if (m < 1) { m = 12; y -= 1; } if (m > 12) { m = 1; y += 1; }
    setMes(`${y}-${String(m).padStart(2, '0')}`);
  };
  let f = `${mes}-01`;
  while (diaSemana(f) !== 1) f = sumarDias(f, -1);
  const celdas: string[] = [];
  for (; f.slice(0, 7) <= mes || diaSemana(f) !== 1; f = sumarDias(f, 1)) celdas.push(f);
  return (
    <Modal titulo="Calendari de sessions" onCerrar={cerrar}>
      <div className="mb-2 flex items-center justify-between">
        <button aria-label="Mes anterior" className="grid size-11 place-items-center rounded-full bg-fons" onClick={() => mover(-1)}><ChevronLeft size={18} /></button>
        <span className="font-bold capitalize text-marca">{MESES[Number(mes.slice(5, 7)) - 1]} {mes.slice(0, 4)}</span>
        <button aria-label="Mes seguent" className="grid size-11 place-items-center rounded-full bg-fons" onClick={() => mover(1)}><ChevronRight size={18} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-suau">{[1, 2, 3, 4, 5, 6, 7].map(d => <span key={d}>{DIAS_CORTOS[d]}</span>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {celdas.map(c => {
          const ses = sesiones.find(x => x.fecha === c);
          const pasada = ses && estadoLista(estado, ses, ahora) === 'Lista passada';
          const fuera = c.slice(0, 7) !== mes;
          return (
            <button key={c} disabled={!ses || fuera} onClick={() => ses && abrir(ses.id)}
              className={`flex h-11 flex-col items-center justify-center rounded-xl text-sm ${fuera ? 'invisible' : ''} ${ses ? (pasada ? 'bg-marca font-bold text-white' : 'bg-marca-suau font-bold text-marca-fosc') : 'text-suau'}`}>
              {Number(c.slice(8))}
              {ses && <span className={`size-1.5 rounded-full ${pasada ? 'bg-white' : 'bg-marca'}`} />}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex justify-center gap-4 text-xs text-suau">
        <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-marca-suau ring-1 ring-marca" /> Session anteriora</span>
        <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-marca" /> Lista passada</span>
      </div>
    </Modal>
  );
}
