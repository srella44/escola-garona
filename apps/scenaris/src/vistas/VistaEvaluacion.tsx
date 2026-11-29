import { useState } from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { INDICADORES, TRIMESTRES, type Docente, type Participacion } from '../demo/datos';
import { useDemo } from '../demo/store';
import { alumno, cerrarParticipacion, claseDe, escenario } from '../demo/logica';
import { Boton, Etiqueta, Modal, Tarjeta } from '../ui';

/** Evaluación con rúbrica (trimestres 1 y 3): solo los responsables del escenario. */
export function VistaEvaluacion({ yo }: { yo: Docente }) {
  const { estado } = useDemo();
  const [abierta, setAbierta] = useState<string | null>(null);
  const mias = estado.participaciones.filter(p => yo.rol === 'admin' || p.responsables.includes(yo.id));
  if (abierta) return <Rubrica id={abierta} volver={() => setAbierta(null)} />;
  if (!mias.length) return <Tarjeta><p className="text-suau">Non ès responsable de cap de scenari damb avaloracions. Es responsables se configuren per scenari e etapa.</p></Tarjeta>;

  const grupos: [Participacion['estado'], string][] = [['En cors', 'En cors'], ['Pendent', 'Pendents'], ['Acabada', 'Acabades']];
  return (
    <div className="space-y-6">
      {grupos.map(([estadoP, titulo]) => {
        const lista = mias.filter(p => p.estado === estadoP);
        if (!lista.length) return null;
        return (
          <section key={estadoP}>
            <h3 className="mb-2 text-sm font-bold text-suau">{titulo} · {lista.length}</h3>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {lista.map(p => {
                const e = escenario(p.escenarioId)!;
                const hechos = INDICADORES.filter(i => typeof p.notas[i.id] === 'number').length;
                return (
                  <button key={p.id} onClick={() => setAbierta(p.id)}
                    className="flex items-center gap-3 rounded-2xl bg-superficie p-3 text-left shadow-sm ring-1 ring-linha hover:ring-petroli/40">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl text-2xl" style={{ background: e.color + '22' }}>{e.emoji}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{alumno(p.alumnoId).nombre}</p>
                      <p className="text-xs text-suau">{e.nombre} · {claseDe(p.alumnoId).nombre} · Torn {p.turno}</p>
                    </div>
                    <span className="text-xs font-bold text-suau">{hechos}/{INDICADORES.length}</span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

const VALORES = [1, 2, 3, 4] as const;

function Rubrica({ id, volver }: { id: string; volver: () => void }) {
  const { estado, set, avisar } = useDemo();
  const [confirmar, setConfirmar] = useState(false);
  const p = estado.participaciones.find(x => x.id === id)!;
  const e = escenario(p.escenarioId)!;
  const cerrada = p.estado === 'Acabada';
  const puntuados = INDICADORES.filter(i => typeof p.notas[i.id] === 'number').length;
  const sinValor = INDICADORES.filter(i => p.notas[i.id] === undefined).length;

  const poner = (indId: string, v: number | 'NO') => {
    const notas = { ...p.notas };
    if (notas[indId] === v) delete notas[indId]; else notas[indId] = v;
    set({ ...estado, participaciones: estado.participaciones.map(x => x.id === id ? { ...x, notas, estado: 'En cors' } : x) });
  };
  const cerrar = () => {
    const r = cerrarParticipacion(estado, id);
    setConfirmar(false);
    if (!r.ok) return avisar('error', r.mensaje);
    set(r.estado);
    avisar('ok', 'Avaloracion barrada.');
  };

  return (
    <div className="space-y-4">
      <Boton variante="suave" onClick={volver}><ArrowLeft size={16} /> Es mies avaloracions</Boton>
      <Tarjeta className="flex flex-wrap items-center gap-3">
        <span className="grid size-12 place-items-center rounded-xl text-3xl" style={{ background: e.color + '22' }}>{e.emoji}</span>
        <div className="flex-1">
          <h2 className="text-xl font-bold">{alumno(p.alumnoId).nombre}</h2>
          <p className="text-sm text-suau">{e.nombre} · {claseDe(p.alumnoId).nombre} · {TRIMESTRES.find(t => t.id === p.trimestreId)?.nombre} · Torn {p.turno}</p>
        </div>
        <Etiqueta tono={cerrada ? 'ok' : puntuados ? 'avis' : 'neutro'}>{cerrada ? 'Acabada' : `${puntuados} de ${INDICADORES.length} indicadors`}</Etiqueta>
      </Tarjeta>

      <Tarjeta className="divide-y divide-linha p-0">
        {INDICADORES.map(ind => (
          <div key={ind.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
            <div className="flex-1">
              <p className="text-xs font-bold text-suau">{ind.codigo} · {ind.bloqueTitulo}</p>
              <p className="text-sm">{ind.texto}</p>
            </div>
            <div className="flex gap-1">
              {VALORES.map(v => (
                <button key={v} disabled={cerrada} onClick={() => poner(ind.id, v)}
                  className={`size-11 rounded-xl text-sm font-bold ring-1 transition ${p.notas[ind.id] === v ? 'bg-petroli text-white ring-petroli' : 'bg-superficie ring-linha hover:bg-fons'}`}>{v}</button>
              ))}
              <button disabled={cerrada} onClick={() => poner(ind.id, 'NO')} title="Non observat"
                className={`h-11 rounded-xl px-3 text-xs font-bold ring-1 ${p.notas[ind.id] === 'NO' ? 'bg-suau text-white ring-suau' : 'bg-superficie text-suau ring-linha hover:bg-fons'}`}>NO</button>
            </div>
          </div>
        ))}
      </Tarjeta>

      {!cerrada && (
        <div className="flex justify-end">
          <Boton disabled={!puntuados} onClick={() => sinValor ? setConfirmar(true) : cerrar()}><CheckCircle2 size={16} /> Barrar avaloracion</Boton>
        </div>
      )}
      {confirmar && (
        <Modal titulo="Rubrica incompleta" onCerrar={() => setConfirmar(false)}>
          <p className="text-sm">As avalorat <b>{puntuados} de {INDICADORES.length}</b> indicadors.</p>
          <p className="mt-2 text-sm text-suau">Es {sinValor} indicadors sense valor se mercaràn coma «Non observat» e non comptaràn ena mèdia. Un còp barrada, sonque era direccion la pòt tornar a dubrir.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Boton variante="secundario" onClick={() => setConfirmar(false)}>Contunhar avalorant</Boton>
            <Boton onClick={cerrar}>Barrar parièr</Boton>
          </div>
        </Modal>
      )}
    </div>
  );
}
