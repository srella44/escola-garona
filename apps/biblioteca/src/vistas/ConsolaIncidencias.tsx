import { useState } from 'react';
import { Plus } from 'lucide-react';
import { ACTOR, HOY, type Incidencia } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  ETIQUETA_ESTADO, TONO_ESTADO, biblioteca, buscarEjemplar, crearIncidencia, ejemplar, fechaCorta, prestamoActivoDe, resolverIncidencia,
  tituloDeEjemplar,
} from '../demo/logica';
import { Boton, Campo, Etiqueta, Pestanas, Selector, Tarjeta } from '../ui';

type Filtro = 'dubertes' | 'resolvudes' | 'totes';

export function ConsolaIncidencias() {
  const { estado } = useDemo();
  const [filtro, setFiltro] = useState<Filtro>('dubertes');
  const lista = estado.incidencias.filter(i => filtro === 'totes' || (filtro === 'dubertes' ? !i.resuelta : i.resuelta))
    .slice().sort((a, b) => b.fecha.localeCompare(a.fecha));
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <div>
        <Pestanas className="mb-3" valor={filtro} onCambio={setFiltro} opciones={[
          { v: 'dubertes', t: 'Dubèrtes', n: estado.incidencias.filter(i => !i.resuelta).length },
          { v: 'resolvudes', t: 'Resolvudes', n: estado.incidencias.filter(i => i.resuelta).length },
          { v: 'totes', t: 'Totes' },
        ]} />
        {lista.length === 0 && <Tarjeta><p className="text-sm text-suau">Cap incidéncia.</p></Tarjeta>}
        <ul className="space-y-3">{lista.map(i => <FichaIncidencia key={i.id} i={i} />)}</ul>
      </div>
      <NuevaIncidencia />
    </div>
  );
}

function FichaIncidencia({ i }: { i: Incidencia }) {
  const { estado, set, avisar } = useDemo();
  const e = ejemplar(estado, i.ejemplarId);
  const [accion, setAccion] = useState<'Recuperat' | 'Reparat' | 'Encara dehòra de circulacion'>(i.tipo === 'perdido' ? 'Recuperat' : 'Reparat');
  const [circula, setCircula] = useState(true);
  const [notas, setNotas] = useState('');
  return (
    <li>
      <Tarjeta>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-bold">{i.tipo === 'perdido' ? 'Libre perdut' : 'Libre deteriorat'} · <span className="font-mono">{e.codigo}</span></p>
            <p className="text-sm text-suau">{tituloDeEjemplar(estado, e.id).titulo} · {biblioteca(estado, e.bibliotecaId).nombre}</p>
          </div>
          <div className="flex flex-wrap gap-1">
            <Etiqueta tono={i.resuelta ? 'ok' : 'error'}>{i.resuelta ? 'Resolvuda' : 'Dubèrta'}</Etiqueta>
            <Etiqueta tono={TONO_ESTADO[e.estado]}>{ETIQUETA_ESTADO[e.estado]}</Etiqueta>
          </div>
        </div>
        {i.prestamoId && <p className="mt-1 text-xs text-suau">Prèstec relacionat: <span className="font-mono">{i.prestamoId}</span> (non se barre automaticament)</p>}
        <ol className="mt-2 space-y-1 border-l-2 border-linha pl-3 text-sm">
          {i.eventos.map((ev, k) => (
            <li key={k}><span className="text-xs text-suau">{fechaCorta(ev.fecha)}</span> · <b>{ev.accion}</b>{ev.notas ? ` · ${ev.notas}` : ''}</li>
          ))}
        </ol>
        {!i.resuelta && (
          <div className="mt-3 grid gap-2 rounded-xl bg-fons p-3 sm:grid-cols-2">
            <Selector etiqueta="Resolucion" valor={accion} onCambio={setAccion} opciones={[
              { v: 'Recuperat', t: 'Recuperat' }, { v: 'Reparat', t: 'Reparat' }, { v: 'Encara dehòra de circulacion', t: 'Encara dehòra (seguís dubèrta)' },
            ]} />
            <Campo etiqueta="Nòtes" value={notas} onChange={ev => setNotas(ev.target.value)} placeholder="Opcionau" />
            {accion !== 'Encara dehòra de circulacion' && (
              <label className="flex min-h-11 items-center gap-2 text-sm font-semibold sm:col-span-2">
                <input type="checkbox" className="size-5 accent-petroli" checked={circula} onChange={ev => setCircula(ev.target.checked)} />
                Tornar a circulacion (s’es non, quede «Inactiu» e se pòt reactivar mès tard)
              </label>
            )}
            <Boton className="sm:col-span-2" onClick={() => {
              const r = resolverIncidencia(estado, ACTOR, { incidenciaId: i.id, accion, vuelveCirculacion: circula, notas, hoy: HOY });
              if (!r.ok) return avisar('error', r.mensaje);
              set(r.estado); avisar('ok', accion === 'Encara dehòra de circulacion' ? 'Seguiment enregistrat.' : 'Incidéncia resolvuda.');
            }}>Enregistrar</Boton>
          </div>
        )}
      </Tarjeta>
    </li>
  );
}

function NuevaIncidencia() {
  const { estado, set, avisar } = useDemo();
  const [codigo, setCodigo] = useState('');
  const [tipo, setTipo] = useState<'perdido' | 'deteriorado'>('deteriorado');
  const [notas, setNotas] = useState('');
  const e = codigo ? buscarEjemplar(estado, codigo) : undefined;
  return (
    <Tarjeta className="self-start">
      <h3 className="mb-2 flex items-center gap-2 font-bold"><Plus size={18} /> Naua incidéncia</h3>
      <div className="space-y-3">
        <Campo etiqueta="Còdi der exemplar" value={codigo} onChange={ev => setCodigo(ev.target.value)} placeholder="GEN-000002" className="[&_input]:font-mono [&_input]:uppercase" />
        {codigo && (e
          ? <p className="text-xs text-suau">{tituloDeEjemplar(estado, e.id).titulo} · {ETIQUETA_ESTADO[e.estado]}{prestamoActivoDe(estado, e.id) ? ' · damb prèstec actiu (seguirà prestat)' : ''}</p>
          : <p className="text-xs font-semibold text-error">Còdi desconegut.</p>)}
        <Selector etiqueta="Tipe" valor={tipo} onCambio={setTipo} opciones={[{ v: 'deteriorado', t: 'Deteriorat' }, { v: 'perdido', t: 'Perdut' }]} />
        <Campo etiqueta="Nòtes" value={notas} onChange={ev => setNotas(ev.target.value)} placeholder="Qué a passat?" />
        <Boton className="w-full" disabled={!e} onClick={() => {
          if (!e) return;
          const r = crearIncidencia(estado, ACTOR, { ejemplarId: e.id, tipo, notas, hoy: HOY });
          if (!r.ok) return avisar('error', r.mensaje);
          set(r.estado); setCodigo(''); setNotas(''); avisar('ok', 'Incidéncia creada.');
        }}>Crear incidéncia</Boton>
      </div>
    </Tarjeta>
  );
}
