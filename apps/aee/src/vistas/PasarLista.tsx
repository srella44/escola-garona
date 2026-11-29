import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Trash2, Undo2, UserPlus, X } from 'lucide-react';
import { fechaTxt, nombreActividad, nombreMonitor, plantilla, puedePasarLista, type EstadoAsistencia, type Actor } from '@garona/reglas-aee';
import { useDatos, useRetardado } from '../datos';
import { fuente } from '../fuente';
import { Boton, Buscador, Modal } from '../ui';

const CLAVE_PREF = 'aee_lista_toti_presents';
function leerPref(): boolean {
  try { return localStorage.getItem(CLAVE_PREF) === '1'; } catch { return false; }
}
function guardarPref(v: boolean) {
  try { localStorage.setItem(CLAVE_PREF, v ? '1' : '0'); } catch { /* sin almacenamiento: solo dura esta sesión */ }
}

/**
 * Pase de lista a pantalla completa. Con «Començar damb toti presents» (preferencia
 * del dispositivo) los pendientes salen como presentes y solo se tocan las ausencias.
 * Cada toque se puede deshacer; «Sauvar» envía solo lo cambiado y vuelve a «Ara»
 * con un «Desfèr» que restaura la lista anterior.
 */
export function PasarLista({ sesionId, actor, volver }: { sesionId: string; actor: Actor; volver: () => void }) {
  const { estado, ahora, hacer, extra } = useDatos();
  const ses = estado.sesiones.find(x => x.id === sesionId);
  const filas = useMemo(() => (ses ? plantilla(estado, ses) : []), [estado, ses]);
  const [borrador, setBorrador] = useState<Record<string, EstadoAsistencia>>({});
  const [historia, setHistoria] = useState<Record<string, EstadoAsistencia>[]>([]);
  const [totiPresents, setTotiPresents] = useState(leerPref);
  const [prueba, setPrueba] = useState(false);
  const [busca, setBusca] = useState('');
  const [enviando, setEnviando] = useState(false);
  // Si la lista cambia en el servidor (otro dispositivo; p. ej. tras un 409), el borrador se descarta:
  // se ve lo guardado y se vuelve a marcar, en lugar de reenviar a ciegas encima del cambio del otro.
  const versio = String(extra.versio ?? '');
  useEffect(() => { setBorrador({}); setHistoria([]); }, [versio]);
  if (!ses) {
    return (
      <div className="mx-auto max-w-xl p-4">
        <button onClick={volver} className="flex min-h-11 items-center gap-2 text-sm font-semibold text-marca"><ArrowLeft size={18} /> Tornar</button>
        <p className="mt-4 text-sm text-suau">Session non trobada.</p>
      </div>
    );
  }
  const acceso = puedePasarLista(estado, ses, actor, ahora);
  const yaPasada = filas.some(f => f.estado !== 'Pendent' && !f.prueba);

  const valor = (id: string, guardado: EstadoAsistencia): EstadoAsistencia =>
    borrador[id] ?? (totiPresents && guardado === 'Pendent' ? 'PRESENT' : guardado);
  const cambios = Object.fromEntries(filas.map(f => [f.alumno.id, valor(f.alumno.id, f.estado)] as const).filter(([id, v]) => v !== filas.find(f => f.alumno.id === id)!.estado));
  const n = Object.keys(cambios).length;
  const cuenta = (e: EstadoAsistencia) => filas.filter(f => valor(f.alumno.id, f.estado) === e).length;
  const pendientes = cuenta('Pendent');

  const cambiar = (nuevo: Record<string, EstadoAsistencia>) => { setHistoria(h => [...h, borrador]); setBorrador({ ...borrador, ...nuevo }); };
  const pulsar = (id: string, actual: EstadoAsistencia, nuevo: EstadoAsistencia) => cambiar({ [id]: actual === nuevo ? 'Pendent' : nuevo });
  const deshacer = () => { setBorrador(historia.at(-1) ?? {}); setHistoria(h => h.slice(0, -1)); };
  // Guardar no es optimista (otro dispositivo puede haberla cambiado: 409 → se recarga y se avisa);
  // el «Desfèr» del aviso vuelve a guardar lo anterior con la versión nueva.
  const sauvar = async () => {
    if (enviando) return;
    const previos = Object.fromEntries(Object.keys(cambios).map(id => [id, filas.find(f => f.alumno.id === id)!.estado]));
    const p = cuenta('PRESENT'); const a = cuenta('ABSENT');
    setEnviando(true);
    const r = await hacer({ t: 'lista', id: ses.id, canvis: cambios, versio: String(extra.versio ?? '') }, {
      texto: `Lista sauvada: ${p} presents, ${a} absents.`,
      deshacer: res => ({ t: 'lista', id: ses.id, canvis: previos, versio: String(res.datos.versio ?? '') }),
    });
    setEnviando(false);
    if (r) volver();
  };

  return (
    <div className="mx-auto max-w-xl pb-32">
      <header className="sticky top-0 z-30 border-b border-linha bg-superficie/95 px-2 py-1.5 backdrop-blur">
        <div className="flex items-center gap-1">
          <button onClick={volver} aria-label="Tornar" className="grid size-11 shrink-0 place-items-center rounded-full text-marca hover:bg-fons"><ArrowLeft size={20} /></button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-extrabold leading-tight">{nombreActividad(estado, ses.actividadId)}</h1>
            <p className="truncate text-xs text-suau">{fechaTxt(ses.fecha)} · {ses.inicio}–{ses.fin}{ses.substitucion ? ` · ${ses.monitorId === actor.id ? `substituïs a ${nombreMonitor(estado, ses.titularId)}` : `substitut: ${nombreMonitor(estado, ses.monitorId)}`}` : ''}</p>
          </div>
        </div>
        <p className="mt-1 flex gap-3 px-3 text-sm font-bold" aria-live="polite">
          <span className="text-ok">{cuenta('PRESENT')} presents</span>
          <span className="text-error">{cuenta('ABSENT')} absents</span>
          {pendientes > 0 && <span className="text-suau">{pendientes} pendents</span>}
        </p>
      </header>

      <div className="space-y-3 px-4 pt-3">
        {!acceso.ok && <p className="rounded-xl bg-avis-suau px-3 py-2 text-sm font-semibold text-avis">{acceso.motivo}</p>}
        {acceso.ok && (
          <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl bg-superficie px-4 py-2 ring-1 ring-linha">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold">Començar damb toti presents</span>
              <span className="block text-xs text-suau">{totiPresents ? 'Marca sonque es absents.' : 'Era preferéncia se brembe en aguest dispositiu.'}</span>
            </span>
            <input type="checkbox" role="switch" className="peer sr-only" checked={totiPresents} onChange={e => { setTotiPresents(e.target.checked); guardarPref(e.target.checked); }} />
            <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-linha transition peer-checked:bg-marca peer-focus-visible:ring-2 peer-focus-visible:ring-marca peer-focus-visible:ring-offset-2 after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
          </label>
        )}
        {acceso.ok && pendientes > 1 && !totiPresents && (
          <Boton variante="secundario" className="w-full" onClick={() => cambiar(Object.fromEntries(filas.filter(f => valor(f.alumno.id, f.estado) === 'Pendent').map(f => [f.alumno.id, 'PRESENT' as const])))}>
            <Check size={16} /> Marcar es {pendientes} pendents coma presents
          </Boton>
        )}
        {yaPasada && n === 0 && <p className="text-sm text-suau">Lista ja passada. Pòs corregir-la e tornar a sauvar.</p>}

        <ul className="divide-y divide-linha overflow-hidden rounded-2xl bg-superficie ring-1 ring-linha" data-testid="lista">
          {filas.map(f => {
            const v = valor(f.alumno.id, f.estado);
            const cambiado = borrador[f.alumno.id] !== undefined && cambios[f.alumno.id] !== undefined;
            return (
              <li key={f.alumno.id} className={`flex items-center gap-2 py-1.5 pl-3 pr-2 ${v === 'ABSENT' ? 'bg-error-suau/60' : ''} ${cambiado ? 'shadow-[inset_3px_0_0_var(--color-acent)]' : ''}`}>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{f.alumno.nombre}</p>
                  <p className="truncate text-xs text-suau">{f.alumno.clase}{f.prueba && <span className="font-bold text-lila"> · a pròva</span>}{v === 'Pendent' && <span> · pendent</span>}</p>
                </div>
                {f.prueba && (
                  <button disabled={!acceso.ok} aria-label={`Retirar ${f.alumno.nombre} (a pròva)`} className="grid size-11 shrink-0 place-items-center rounded-xl text-suau hover:bg-fons disabled:opacity-40"
                    onClick={() => hacer({ t: 'prova', id: ses.id, alumneId: f.alumno.id, retirar: true }, {
                      texto: `${f.alumno.nombre} retirat dera lista.`, deshacer: () => ({ t: 'prova', id: ses.id, alumneId: f.alumno.id, retirar: false }),
                    })}><Trash2 size={16} /></button>
                )}
                <div className="flex shrink-0 gap-1" role="group" aria-label={f.alumno.nombre}>
                  <button disabled={!acceso.ok} aria-pressed={v === 'PRESENT'} aria-label={`Present · ${f.alumno.nombre}`} onClick={() => pulsar(f.alumno.id, v, 'PRESENT')}
                    className={`flex h-12 min-w-12 items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold disabled:opacity-40 ${v === 'PRESENT' ? 'bg-ok text-white' : 'bg-fons text-suau ring-1 ring-linha'}`}>
                    <Check size={18} /><span className="hidden min-[420px]:inline">Present</span>
                  </button>
                  <button disabled={!acceso.ok} aria-pressed={v === 'ABSENT'} aria-label={`Absent · ${f.alumno.nombre}`} onClick={() => pulsar(f.alumno.id, v, 'ABSENT')}
                    className={`flex h-12 min-w-12 items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold disabled:opacity-40 ${v === 'ABSENT' ? 'bg-error text-white' : 'bg-fons text-suau ring-1 ring-linha'}`}>
                    <X size={18} /><span className="hidden min-[420px]:inline">Absent</span>
                  </button>
                </div>
              </li>
            );
          })}
          {!filas.length && <li className="px-4 py-4 text-sm text-suau">Cap alumne inscrit en aguesta data.</li>}
        </ul>
        {acceso.ok && <Boton variante="suave" className="w-full" onClick={() => setPrueba(true)}><UserPlus size={16} /> Apondre un alumne a pròva</Boton>}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-linha bg-superficie px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto flex max-w-xl items-center gap-2">
          <Boton variante="secundario" disabled={!historia.length} onClick={deshacer} aria-label="Desfèr eth darrèr cambi"><Undo2 size={16} /> <span className="hidden min-[380px]:inline">Desfèr</span></Boton>
          <Boton className="min-h-12 flex-1 text-base" disabled={!acceso.ok || !n || enviando} onClick={() => void sauvar()}>
            {enviando ? 'Sauvant…' : n ? `Sauvar lista (${n})` : yaPasada ? 'Lista sauvada' : 'Sauvar lista'}
          </Boton>
        </div>
      </div>

      {prueba && (
        <Modal titulo="Alumne a pròva" onCerrar={() => { setPrueba(false); setBusca(''); }}>
          <p className="mb-3 text-sm text-suau">Aguesta pròva non cree ua inscripcion ne ua quòta. Era administracion ne recebrà un avís.</p>
          <Buscador etiqueta="Cercar alumne" placeholder="Nòm (minim 2 letres)" valor={busca} onCambio={setBusca} />
          <ResultadosPrueba sesionId={ses.id} q={busca} elegir={a => hacer({ t: 'prova', id: ses.id, alumneId: a, retirar: false }).then(r => { if (r) { setPrueba(false); setBusca(''); } })} />
        </Modal>
      )}
    </div>
  );
}

/** Búsqueda de alumnado para «a pròva» (en la API, en el servidor: el monitor no tiene el censo). */
function ResultadosPrueba({ sesionId, q, elegir }: { sesionId: string; q: string; elegir: (alumnoId: string) => void }) {
  const qr = useRetardado(q.trim(), fuente.modo === 'demo' ? 0 : 250);
  const [res, setRes] = useState<{ id: string; nombre: string; clase: string }[]>([]);
  useEffect(() => {
    let vivo = true;
    if (qr.length < 2) { setRes([]); return; }
    fuente.buscarPrueba(sesionId, qr).then(r => { if (vivo) setRes(r); }).catch(() => { if (vivo) setRes([]); });
    return () => { vivo = false; };
  }, [sesionId, qr]);
  return (
          <ul className="mt-2 space-y-1">
            {res.map(a => (
              <li key={a.id}>
                <button className="min-h-12 w-full rounded-xl bg-fons px-3 text-left" onClick={() => elegir(a.id)}>
                  <span className="block text-sm font-semibold">{a.nombre}</span><span className="text-xs text-suau">{a.clase}</span>
                </button>
              </li>
            ))}
            {qr.length >= 2 && !res.length && <li className="px-1 py-2 text-sm text-suau">Cap alumne trobat.</li>}
          </ul>
  );
}
