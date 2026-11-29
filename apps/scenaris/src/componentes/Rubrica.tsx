import { useState } from 'react';
import { Check, CheckCircle2, ListChecks, Lock } from 'lucide-react';
import { INDICADORES, type Docente, type Participacion } from '../demo/datos';
import { useDemo } from '../demo/store';
import { cerrarParticipacion, puedeEvaluar } from '../demo/logica';
import { Boton, Confirmar, Progreso, Tarjeta } from '../ui';

const VALORES = [1, 2, 3, 4] as const;

/** Rúbrica de los trimestres 1 y 3, agrupada por área y bloque. Cada toque se guarda. */
export function Rubrica({ p, yo }: { p: Participacion; yo: Docente }) {
  const { estado, set, avisar } = useDemo();
  const [confirmar, setConfirmar] = useState(false);
  const cerrada = p.estado === 'Acabada';
  const puede = puedeEvaluar(yo, p);
  const bloqueada = cerrada || !puede || p.estado === 'ABSENT';
  const valorados = INDICADORES.filter(i => p.notas[i.id] !== undefined).length;
  const puntuados = INDICADORES.filter(i => typeof p.notas[i.id] === 'number').length;
  const sinValor = INDICADORES.length - valorados;
  const areas = [...new Set(INDICADORES.map(i => i.area))];

  const poner = (indId: string, v: number | 'NO') => {
    const notas = { ...p.notas };
    if (notas[indId] === v) delete notas[indId]; else notas[indId] = v;
    set({ ...estado, participaciones: estado.participaciones.map(x => x.id === p.id ? { ...x, notas, estado: 'En cors' } : x) });
  };
  const cerrar = () => {
    const r = cerrarParticipacion(estado, p.id);
    setConfirmar(false);
    if (!r.ok) return avisar('error', r.mensaje);
    set(r.estado);
    avisar('ok', 'Avaloracion barrada.');
  };

  return (
    <div className="space-y-3">
      <Tarjeta>
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-petroli/10 text-petroli"><ListChecks size={20} /></span>
          <div className="min-w-0 flex-1">
            <p className="font-bold">Rubrica d’avaloracion</p>
            <p className="text-xs text-suau">Un toc entà avalorar; torna a tocar eth madeish nombre entà desmercar. Se sauve automaticament.</p>
          </div>
          <span className="rounded-lg bg-fons px-2 py-1 text-sm font-bold">{valorados}/{INDICADORES.length}</span>
        </div>
        <div className="mt-3"><Progreso valor={valorados} max={INDICADORES.length} /></div>
        <div className="mt-1.5 flex justify-between text-xs text-suau">
          <span>{sinValor} indicadors pendents</span><span>{bloqueada ? (cerrada ? 'Acabada' : 'Sonque consulta') : 'Desament automatic'}</span>
        </div>
        {!puede && (
          <p className="mt-3 flex items-center gap-2 rounded-xl bg-fons p-3 text-sm text-suau">
            <Lock size={16} className="shrink-0" /> Sonque consulta: avaloren es responsables d’aguest scenari.
          </p>
        )}
      </Tarjeta>

      {areas.map(area => {
        const delArea = INDICADORES.filter(i => i.area === area);
        const bloques = [...new Set(delArea.map(i => i.bloque))];
        return bloques.map(bloque => {
          const inds = delArea.filter(i => i.bloque === bloque);
          const hechos = inds.filter(i => p.notas[i.id] !== undefined).length;
          return (
            <Tarjeta key={bloque} className="p-0">
              <div className="border-b border-linha px-4 pt-3 pb-2.5">
                <p className="text-[11px] font-bold tracking-wider text-suau uppercase">{inds[0].areaTitulo}</p>
                <p className="text-sm font-extrabold uppercase">{bloque} · {inds[0].bloqueTitulo}</p>
                <span className={`mt-1 inline-block rounded-md px-2 py-0.5 text-xs font-bold ${hechos === inds.length ? 'bg-ok-suau text-ok' : 'bg-fons text-suau'}`}>{hechos}/{inds.length}</span>
              </div>
              <ul className="divide-y divide-linha/70">
                {inds.map(ind => {
                  const v = p.notas[ind.id];
                  return (
                    <li key={ind.id} className="px-4 py-3">
                      <p className="mb-2 text-sm font-medium"><span className="font-bold">{ind.codigo}.</span> {ind.texto}</p>
                      <div className="flex flex-wrap gap-2" role="group" aria-label={`Indicador ${ind.codigo}`}>
                        {VALORES.map(n => (
                          <button key={n} type="button" disabled={bloqueada} aria-pressed={v === n} onClick={() => poner(ind.id, n)}
                            className={`relative grid size-11 place-items-center rounded-xl text-base font-bold ring-1 transition disabled:cursor-default ${v === n ? 'bg-petroli text-white ring-petroli' : 'bg-superficie ring-linha enabled:hover:bg-fons'} ${bloqueada && v !== n ? 'opacity-50' : ''}`}>
                            {n}{v === n && <Check size={11} className="absolute top-1 right-1" />}
                          </button>
                        ))}
                        <button type="button" disabled={bloqueada} aria-pressed={v === 'NO'} onClick={() => poner(ind.id, 'NO')}
                          className={`h-11 rounded-xl px-2.5 text-[11px] leading-tight font-bold ring-1 disabled:cursor-default ${v === 'NO' ? 'bg-suau text-white ring-suau' : 'bg-superficie text-suau ring-linha enabled:hover:bg-fons'} ${bloqueada && v !== 'NO' ? 'opacity-50' : ''}`}>
                          Non<br />avalorat
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Tarjeta>
          );
        });
      })}

      {puede && !cerrada && p.estado !== 'ABSENT' && (
        <div className="sticky bottom-3 z-10 flex justify-end">
          <Boton className="shadow-lg" disabled={!puntuados} onClick={() => (sinValor ? setConfirmar(true) : cerrar())}>
            <CheckCircle2 size={16} /> Barrar avaloracion
          </Boton>
        </div>
      )}
      {cerrada && <p className="rounded-xl bg-ok-suau p-3 text-sm text-ok">Avaloracion acabada. Sonque era direccion la pòt tornar a dubrir.</p>}
      {confirmar && (
        <Confirmar titulo="Rubrica incompleta" textoOk="Barrar parièr" onOk={cerrar} onCerrar={() => setConfirmar(false)}>
          <p>As avalorat <b>{puntuados} de {INDICADORES.length}</b> indicadors.</p>
          <p className="mt-2 text-suau">Es {sinValor} indicadors sense valor se mercaràn coma «Non avalorat» e non comptaràn ena mèdia. Un còp barrada, sonque era direccion la pòt tornar a dubrir.</p>
        </Confirmar>
      )}
    </div>
  );
}
