import { useMemo, useState } from 'react';
import { ArrowLeft, Check, CheckCheck, Save, Trash2, UserPlus, X } from 'lucide-react';
import type { EstadoAsistencia } from '../demo/datos';
import { useDemo } from '../demo/store';
import { anadirPrueba, buscarParaPrueba, fechaTxt, guardarLista, retirarPrueba, nombreActividad, nombreMonitor, plantilla, puedePasarLista, type Actor } from '../demo/logica';
import { Boton, Campo, Etiqueta, Modal, Tarjeta } from '../ui';

const iniciales = (n: string) => n.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase();

/** Pase de lista móvil: filas compactas, borrador local y guardado explícito de solo lo cambiado. */
export function PasarLista({ sesionId, actor, volver }: { sesionId: string; actor: Actor; volver: () => void }) {
  const { estado, ahora, ejecutar } = useDemo();
  const ses = estado.sesiones.find(x => x.id === sesionId)!;
  const filas = useMemo(() => plantilla(estado, ses), [estado, ses]);
  const [borrador, setBorrador] = useState<Record<string, EstadoAsistencia>>({});
  const [prueba, setPrueba] = useState(false);
  const [busca, setBusca] = useState('');
  const acceso = puedePasarLista(estado, ses, actor, ahora);
  const valor = (id: string, guardado: EstadoAsistencia) => borrador[id] ?? guardado;
  const cambios = Object.fromEntries(filas.filter(f => borrador[f.alumno.id] !== undefined && borrador[f.alumno.id] !== f.estado).map(f => [f.alumno.id, borrador[f.alumno.id]]));
  const n = Object.keys(cambios).length;
  const cuenta = (e: EstadoAsistencia) => filas.filter(f => valor(f.alumno.id, f.estado) === e).length;

  const pulsar = (id: string, actual: EstadoAsistencia, nuevo: EstadoAsistencia) =>
    setBorrador(b => ({ ...b, [id]: actual === nuevo ? 'Pendent' : nuevo }));

  return (
    <div className="space-y-3">
      <button onClick={volver} className="flex min-h-11 items-center gap-2 text-sm font-semibold text-marca"><ArrowLeft size={18} /> Tornar</button>
      <Tarjeta>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold">{nombreActividad(estado, ses.actividadId)}</h2>
            <p className="text-sm text-suau">{fechaTxt(ses.fecha)} · {ses.inicio}–{ses.fin}</p>
          </div>
          {ses.substitucion && ses.monitorId === actor.id && <Etiqueta tono="avis">Ès eth substitut</Etiqueta>}
          {ses.substitucion && ses.monitorId !== actor.id && <Etiqueta tono="avis">Substitut: {nombreMonitor(estado, ses.monitorId)}</Etiqueta>}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs font-semibold">
          <div className="rounded-xl bg-ok-suau py-2 text-ok"><p className="text-lg font-extrabold">{cuenta('PRESENT')}</p>Presents</div>
          <div className="rounded-xl bg-error-suau py-2 text-error"><p className="text-lg font-extrabold">{cuenta('ABSENT')}</p>Absents</div>
          <div className="rounded-xl bg-fons py-2 text-suau"><p className="text-lg font-extrabold">{cuenta('Pendent')}</p>Pendents</div>
        </div>
        {!acceso.ok && <p className="mt-3 rounded-xl bg-avis-suau px-3 py-2 text-sm font-semibold text-avis">{acceso.motivo}</p>}
      </Tarjeta>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="min-w-0 text-sm font-bold text-suau">Alumnes dera session · {filas.length}</h3>
        <div className="flex gap-1">
          <Boton variante="secundario" disabled={!acceso.ok} className="shrink-0 whitespace-nowrap px-3" onClick={() => setPrueba(true)}><UserPlus size={16} /> Alumne a pròva</Boton>
          <Boton variante="suave" disabled={!acceso.ok} className="shrink-0 whitespace-nowrap px-2" aria-label="Marcar es pendents coma presents"
            onClick={() => setBorrador(b => ({ ...b, ...Object.fromEntries(filas.filter(f => valor(f.alumno.id, f.estado) === 'Pendent').map(f => [f.alumno.id, 'PRESENT' as const])) }))}>
            <CheckCheck size={16} /> Resta
          </Boton>
        </div>
      </div>

      <ul className="divide-y divide-linha overflow-hidden rounded-2xl bg-superficie ring-1 ring-linha" data-testid="lista">
        {filas.map(f => {
          const v = valor(f.alumno.id, f.estado);
          const cambiado = cambios[f.alumno.id] !== undefined;
          return (
            <li key={f.alumno.id} className={`flex items-center gap-2 px-3 py-1.5 ${cambiado ? 'bg-avis-suau/40' : ''}`}>
              <span className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold ${v === 'PRESENT' ? 'bg-ok text-white' : v === 'ABSENT' ? 'bg-error text-white' : 'bg-fons text-suau'}`}>
                {iniciales(f.alumno.nombre)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{f.alumno.nombre}</p>
                <p className="truncate text-xs text-suau">{f.alumno.clase}{v === 'Pendent' ? ' · Pendent' : ''}{f.prueba && <span className="ml-1 font-bold text-lila">· A pròva</span>}</p>
              </div>
              {f.prueba && (
                <button disabled={!acceso.ok} aria-label={`Retirar alumne a pròva ${f.alumno.nombre}`} className="grid size-11 shrink-0 place-items-center rounded-xl text-suau disabled:opacity-40"
                  onClick={() => { if (window.confirm('Retirar alumne a pròva?')) ejecutar(retirarPrueba(estado, ses.id, f.alumno.id, actor, ahora), 'Pròva retirada.'); }}><Trash2 size={16} /></button>
              )}
              <button disabled={!acceso.ok} aria-pressed={v === 'PRESENT'} aria-label={`PRESENT · ${f.alumno.nombre}`} onClick={() => pulsar(f.alumno.id, v, 'PRESENT')}
                className={`flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl px-2.5 text-xs font-bold disabled:opacity-40 ${v === 'PRESENT' ? 'bg-ok text-white' : 'bg-ok-suau text-ok'}`}>
                <Check size={16} /><span className="hidden min-[400px]:inline">PRESENT</span>
              </button>
              <button disabled={!acceso.ok} aria-pressed={v === 'ABSENT'} aria-label={`ABSENT · ${f.alumno.nombre}`} onClick={() => pulsar(f.alumno.id, v, 'ABSENT')}
                className={`flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl px-2.5 text-xs font-bold disabled:opacity-40 ${v === 'ABSENT' ? 'bg-error text-white' : 'bg-error-suau text-error'}`}>
                <X size={16} /><span className="hidden min-[400px]:inline">ABSENT</span>
              </button>
            </li>
          );
        })}
        {!filas.length && <li className="px-3 py-4 text-sm text-suau">Cap alumne inscrit en aguesta data.</li>}
      </ul>

      <div className="sticky bottom-3 z-30 flex items-center gap-2 rounded-2xl bg-superficie p-2 shadow-lg ring-1 ring-linha">
        <p className="min-w-0 flex-1 px-2 text-sm font-semibold text-suau">{n ? `${n} cambi(s) sense sauvar` : 'Sense cambis'}</p>
        {n > 0 && <Boton variante="secundario" onClick={() => setBorrador({})}>Desfèr</Boton>}
        <Boton disabled={!acceso.ok || !n} onClick={() => { if (ejecutar(guardarLista(estado, ses.id, cambios, actor, ahora))) setBorrador({}); }}>
          <Save size={16} /> Sauvar lista
        </Boton>
      </div>
      {prueba && (
        <Modal titulo="Alumne a pròva" onCerrar={() => { setPrueba(false); setBusca(''); }}>
          <p className="mb-3 text-sm text-suau">Aguesta pròva non cree ua inscripcion ne ua quòta. Era administracion ne recebrà un avís.</p>
          <Campo etiqueta="Cercar alumne (minim 2 letres)" value={busca} onChange={e => setBusca(e.target.value)} autoFocus />
          <ul className="mt-2 space-y-1">
            {buscarParaPrueba(estado, ses, busca).map(a => (
              <li key={a.id}>
                <button className="min-h-12 w-full rounded-xl bg-fons px-3 text-left" onClick={() => { if (ejecutar(anadirPrueba(estado, ses.id, a.id, actor, ahora))) { setPrueba(false); setBusca(''); } }}>
                  <span className="block text-sm font-semibold">{a.nombre}</span><span className="text-xs text-suau">{a.clase}</span>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  );
}
