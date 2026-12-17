import { useEffect, useMemo, useState } from 'react';
import { useSinSauvar } from '@garona/actualizacion/react';
import { actualizador } from '../version';
import { ArrowLeft, Check, CheckCheck, Clock, Trash2, Undo2, UserCheck, UserPlus, Users, X } from 'lucide-react';
import { BUSQUEDA_PRUEBA, estadoPase, fechaTxt, nombreActividad, nombreMonitor, plantilla, puedePasarLista, type EstadoAsistencia, type Actor } from '@garona/reglas-aee';
import { useDatos, useRetardado } from '../datos';
import { fuente } from '../fuente';
import { BarraApilada, Boton, Buscador, ChipFosc, Etiqueta, Modal, Tarjeta, TarjetaFosca } from '../ui';

const CLAVE_PREF = 'aee_lista_toti_presents';
function leerPref(): boolean {
  try { return localStorage.getItem(CLAVE_PREF) === '1'; } catch { return false; }
}
function guardarPref(v: boolean) {
  try { localStorage.setItem(CLAVE_PREF, v ? '1' : '0'); } catch { /* sin almacenamiento: solo dura esta sesión */ }
}

const OPCIONES = [
  { valor: 'PRESENT', t: 'Present', icono: Check, activo: 'border-ok bg-ok text-white', normal: 'border-linha text-ok hover:bg-ok-suau' },
  { valor: 'ABSENT', t: 'Absent', icono: X, activo: 'border-error bg-error text-white', normal: 'border-linha text-error hover:bg-error-suau' },
] as const;

/**
 * Pase de lista a pantalla completa. Con «Començar damb toti presents» (preferencia
 * del dispositivo) los pendientes salen como presentes y solo se tocan las ausencias.
 * Cada estado se marca de un toque y se desmarca tocándolo otra vez.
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
  const [salida, setSalida] = useState(false);
  const [prueba, setPrueba] = useState(false);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<'toti' | EstadoAsistencia>('toti');
  const [enviando, setEnviando] = useState(false);
  const [anuncio, setAnuncio] = useState('');
  // Si la lista cambia en el servidor (otro dispositivo; p. ej. tras un 409), el borrador se descarta:
  // se ve lo guardado y se vuelve a marcar, en lugar de reenviar a ciegas encima del cambio del otro.
  const versio = String(extra.versio ?? '');
  useEffect(() => { setBorrador({}); setHistoria([]); setSalida(false); }, [versio]);
  const valor = (id: string, guardado: EstadoAsistencia): EstadoAsistencia =>
    borrador[id] ?? (totiPresents && guardado === 'Pendent' ? 'PRESENT' : guardado);
  const cambios: Record<string, EstadoAsistencia> = {};
  for (const f of filas) {
    const v = valor(f.alumno.id, f.estado);
    if (v !== f.estado) cambios[f.alumno.id] = v;
  }
  const n = Object.keys(cambios).length;
  const sinGuardar = n > 0;
  useSinSauvar(actualizador, 'lista', sinGuardar);
  useEffect(() => {
    if (!sinGuardar) return;
    const avisar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true; };
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [sinGuardar]);
  if (!ses) {
    return (
      <div className="mx-auto max-w-xl p-4">
        <button onClick={volver} className="flex min-h-11 items-center gap-2 text-sm font-semibold text-bosc"><ArrowLeft size={18} /> Tornar</button>
        <p className="mt-4 text-sm text-suau">Session non trobada.</p>
      </div>
    );
  }
  const acceso = puedePasarLista(estado, ses, actor, ahora);
  const pase = estadoPase(estado, ses, ahora);
  const yaPasada = pase === 'Lista passada';
  const cuenta = (e: EstadoAsistencia) => filas.filter(f => valor(f.alumno.id, f.estado) === e).length;
  const pendientes = cuenta('Pendent');

  const cambiar = (nuevo: Record<string, EstadoAsistencia>) => { setHistoria(h => [...h, borrador]); setBorrador({ ...borrador, ...nuevo }); };
  const marcar = (id: string, nombre: string, opcion: typeof OPCIONES[number], activa: boolean) => {
    cambiar({ [id]: activa ? 'Pendent' : opcion.valor });
    setAnuncio(`${nombre}: ${activa ? 'Pendent' : opcion.t}`);
  };
  const deshacer = () => { setBorrador(historia.at(-1) ?? {}); setHistoria(h => h.slice(0, -1)); setAnuncio('Darrèr cambi desfèt'); };
  // Guardar no es optimista (otro dispositivo puede haberla cambiado: 409 → se recarga y se avisa);
  // el «Desfèr» del aviso vuelve a guardar lo anterior con la versión nueva.
  const sauvar = async () => {
    if (enviando || !n || !acceso.ok) return;
    setSalida(false);
    const previos = Object.fromEntries(Object.keys(cambios).map(id => [id, filas.find(f => f.alumno.id === id)!.estado]));
    const p = cuenta('PRESENT'); const a = cuenta('ABSENT');
    setEnviando(true);
    const r = await hacer({ t: 'lista', id: ses.id, canvis: cambios, versio: String(extra.versio ?? '') }, {
      texto: pendientes ? `Lista sauvada · ${filas.length - pendientes}/${filas.length} marcats · ${pendientes} ${pendientes === 1 ? 'pendent' : 'pendents'}` : `Lista sauvada: ${p} presents, ${a} absents.`,
      deshacer: res => ({ t: 'lista', id: ses.id, canvis: previos, versio: String(res.datos.versio ?? '') }),
    });
    setEnviando(false);
    if (r) volver();
  };

  const act = estado.actividades.find(x => x.id === ses.actividadId);
  const nP = cuenta('PRESENT'); const nA = cuenta('ABSENT');
  const visibles = filtro === 'toti' ? filas : filas.filter(f => valor(f.alumno.id, f.estado) === filtro);
  const marcarPendientes = () => cambiar(Object.fromEntries(filas.filter(f => valor(f.alumno.id, f.estado) === 'Pendent').map(f => [f.alumno.id, 'PRESENT' as const])));

  return (
    <div className="mx-auto max-w-2xl space-y-2 px-3 pb-36 pt-1 min-[390px]:px-4 sm:space-y-3 lg:pt-6">
      <div className="flex items-center justify-between gap-2">
        <button disabled={enviando} onClick={() => sinGuardar && acceso.ok ? setSalida(true) : volver()} className="-ml-2 flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-suau hover:text-tinta"><ArrowLeft size={18} /> Tornar</button>
        <span className="text-right text-xs font-bold text-suau">{fechaTxt(ses.fecha)}</span>
      </div>

      {/* Ficha de la clase (tarjeta oscura, como la ficha de partido de Mister). */}
      <TarjetaFosca as="header">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <h1 className="text-xl font-black leading-tight [overflow-wrap:anywhere]">{nombreActividad(estado, ses.actividadId)}</h1>
          <ChipFosc tono={yaPasada ? 'ok' : 'avis'}>{pase}{pase === 'Lista parciau' && ` · ${filas.filter(f => f.estado !== 'Pendent').length}/${filas.length}`}</ChipFosc>
        </div>
        {ses.substitucion && <p className="mt-1 text-sm font-bold text-white">{ses.monitorId === actor.id ? `Substituïsses a ${nombreMonitor(estado, ses.titularId)}` : `Substitut: ${nombreMonitor(estado, ses.monitorId)}`}</p>}
        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-white/90">
          <span className="inline-flex items-center gap-1.5"><Clock size={14} aria-hidden />{ses.inicio}–{ses.fin}</span>
          {act && <span className="inline-flex items-center gap-1.5"><Users size={14} aria-hidden />{act.grupo}</span>}
          <span className="inline-flex items-center gap-1.5"><UserCheck size={14} aria-hidden />{filas.length} alumnes</span>
        </p>
      </TarjetaFosca>

      {!acceso.ok && <p className="rounded-xl bg-avis-suau px-3 py-2.5 text-sm font-semibold text-avis">{acceso.motivo}</p>}

      {/* Resumen que también filtra: barra con el reparto y chips con las cifras. */}
      <Tarjeta className="space-y-2 p-2.5 sm:p-3">
        <BarraApilada total={filas.length} partes={[{ n: nP, color: 'bg-ok' }, { n: nA, color: 'bg-error' }, { n: pendientes, color: 'bg-linha' }]} />
        {/* Cuatro filtros que caben siempre a lo ancho (cifra grande, nombre debajo): nada cortado en el móvil. */}
        <div className="grid grid-cols-4 gap-1 min-[370px]:gap-1.5">
          {([['toti', 'Toti', filas.length, ''], ['PRESENT', 'Presents', nP, 'bg-ok'], ['ABSENT', 'Absents', nA, 'bg-error'], ['Pendent', 'Pendents', pendientes, 'bg-linha']] as const).map(([v, t, num, punto]) => {
            const on = filtro === v;
            return (
              <button key={v} type="button" aria-pressed={on} onClick={() => setFiltro(on || v === 'toti' ? 'toti' : v)}
                className={`flex min-h-13 min-w-0 flex-col items-center justify-center rounded-xl border px-1 leading-tight transition ${on ? 'border-bosc bg-bosc text-white' : 'border-linha bg-superficie text-tinta hover:bg-fons'}`}>
                <b className="text-lg">{num}</b>
                <span className={`flex items-center gap-1 text-[11px] font-semibold ${on ? 'text-white/85' : 'text-suau'}`}>{punto && <i aria-hidden className={`hidden size-2 rounded-full min-[370px]:inline-block ${punto}`} />}{t}</span>
              </button>
            );
          })}
        </div>
        {acceso.ok && pendientes > 1 && !totiPresents && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-fons p-1.5 pl-2">
            <span className="text-xs font-semibold text-suau">{pendientes} pendents de marcar</span>
            <Boton variante="secundario" className="shrink-0 px-2.5" aria-label={`Marcar es ${pendientes} pendents coma presents`} disabled={enviando} onClick={marcarPendientes}><CheckCheck size={16} /> Toti presents</Boton>
          </div>
        )}
        {acceso.ok && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 px-1">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Començar damb toti presents</span>
              <span className="block text-xs text-suau">{totiPresents ? 'Marca sonque es absents.' : 'Era preferéncia se sauve en aguest dispositiu.'}</span>
            </span>
            <input type="checkbox" role="switch" className="peer sr-only" disabled={enviando} checked={totiPresents} onChange={e => { setTotiPresents(e.target.checked); guardarPref(e.target.checked); }} />
            <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-linha transition peer-checked:bg-bosc peer-focus-visible:ring-2 peer-focus-visible:ring-bosc peer-focus-visible:ring-offset-2 after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
          </label>
        )}
      </Tarjeta>
      <p className="px-1 text-xs font-semibold text-suau">
        {yaPasada && n === 0 ? 'Lista ja passada. Pòs corregir-la e tornar a sauvar.' : 'Tòca un aute còp entà desmarcar.'}
      </p>

      <ul className="divide-y divide-linha overflow-hidden rounded-2xl border border-linha bg-superficie" data-testid="lista">
        {visibles.map(f => {
          const v = valor(f.alumno.id, f.estado);
          const cambiado = borrador[f.alumno.id] !== undefined && cambios[f.alumno.id] !== undefined;
          return (
            <li key={f.alumno.id} data-estado={v} className={`flex flex-wrap items-center gap-2 px-2.5 py-2 sm:px-3 ${v === 'ABSENT' ? 'bg-error-suau/50' : v === 'PRESENT' ? 'bg-ok-suau/40' : ''} ${cambiado ? 'shadow-[inset_4px_0_0_var(--color-acent)]' : ''}`}>
              <div className="min-w-0 flex-[1_1_7rem]">
                <p className="text-[15px] font-bold leading-tight [overflow-wrap:anywhere]">{f.alumno.nombre}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-suau">
                  {f.alumno.clase}
                  {f.prueba && <Etiqueta tono="lila">a pròva</Etiqueta>}
                  {v === 'Pendent' && <span>· Pendent</span>}
                  {cambiado && <span className="font-bold text-avis">· sense sauvar</span>}
                </p>
              </div>
              {f.prueba && (
                <button disabled={!acceso.ok || enviando} aria-label={`Retirar ${f.alumno.nombre} (a pròva)`} title="Retirar dera lista" className="grid size-11 shrink-0 place-items-center rounded-xl text-suau hover:bg-fons disabled:opacity-40"
                  onClick={() => hacer({ t: 'prova', id: ses.id, alumneId: f.alumno.id, retirar: true }, {
                    texto: `${f.alumno.nombre} retirat dera lista.`, deshacer: () => ({ t: 'prova', id: ses.id, alumneId: f.alumno.id, retirar: false }),
                  })}><Trash2 size={16} /></button>
              )}
              <div role="group" aria-label={f.alumno.nombre} className="grid w-full grid-cols-2 gap-1.5 min-[360px]:w-[11.5rem] sm:w-56">
                {OPCIONES.map(op => {
                  const activa = v === op.valor;
                  return (
                    <button type="button" key={op.valor} disabled={!acceso.ok || enviando} aria-pressed={activa}
                      aria-label={`${op.t} · ${f.alumno.nombre}`} data-marca={op.valor}
                      onClick={() => marcar(f.alumno.id, f.alumno.nombre, op, activa)}
                      className={`segment flex min-h-11 items-center justify-center gap-1 rounded-xl border text-sm font-bold disabled:opacity-50 ${activa ? op.activo : 'bg-superficie ' + op.normal}`}>
                      <op.icono size={16} strokeWidth={activa ? 3 : 2} aria-hidden /> {op.t}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
        {!filas.length && <li className="px-4 py-4 text-sm text-suau">Cap alumne inscrit en aguesta data.</li>}
        {filas.length > 0 && !visibles.length && <li className="px-4 py-4 text-sm text-suau">Arrés en aguest filtre. <button className="font-semibold text-tinta underline" onClick={() => setFiltro('toti')}>Veir toti</button></li>}
      </ul>
      {acceso.ok && (
        <button disabled={enviando} onClick={() => setPrueba(true)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-suau/50 text-sm font-semibold text-tinta hover:border-tinta hover:bg-superficie">
          <UserPlus size={17} /> Alumne a pròva
        </button>
      )}

      <p className="sr-only" aria-live="polite">{anuncio}</p>

      {/* Barra fija para guardar, al alcance del pulgar. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-linha bg-superficie/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-2">
          <Boton variante="secundario" className="min-h-12" disabled={enviando || !historia.length} onClick={deshacer} aria-label="Desfèr eth darrèr cambi"><Undo2 size={16} /> <span className="hidden min-[380px]:inline">Desfèr</span></Boton>
          <button className="accion flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl px-4 shadow-sm transition disabled:opacity-40" disabled={!acceso.ok || !n || enviando} onClick={() => void sauvar()}>
            {enviando ? 'Sauvant…' : n ? `Sauvar lista (${n})` : yaPasada ? 'Lista sauvada' : 'Sauvar lista'}
          </button>
        </div>
      </div>

      {salida && (
        <Modal titulo="Cambis sense sauvar" onCerrar={() => setSalida(false)}>
          <p className="mb-4 text-sm text-suau">{nombreActividad(estado, ses.actividadId)} · {n} {n === 1 ? 'cambi' : 'cambis'} sense sauvar</p>
          <div className="grid gap-2">
            <Boton onClick={() => void sauvar()} disabled={enviando || !acceso.ok}>Sauvar e gésser</Boton>
            <Boton variante="secundario" onClick={() => setSalida(false)}>Contunhar</Boton>
            <Boton variante="borrar" onClick={volver}>Gésser sense sauvar</Boton>
          </div>
        </Modal>
      )}

      {prueba && (
        <Modal titulo="Alumne a pròva" onCerrar={() => { setPrueba(false); setBusca(''); }}>
          <p className="mb-3 text-sm text-suau">Aguesta pròva non cree ua inscripcion ne ua quòta. Era administracion ne receberà un avís.</p>
          <Buscador etiqueta="Cercar alumne" placeholder={`Nòm (minim ${BUSQUEDA_PRUEBA.minLetras} letres)`} valor={busca} onCambio={setBusca} />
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
    if (qr.length < BUSQUEDA_PRUEBA.minLetras) { setRes([]); return; }
    fuente.buscarPrueba(sesionId, qr).then(r => { if (vivo) setRes(r); }).catch(() => { if (vivo) setRes([]); });
    return () => { vivo = false; };
  }, [sesionId, qr]);
  return (
          <ul className="mt-2 space-y-1">
            {res.map(a => (
              <li key={a.id}>
                <button className="min-h-12 w-full rounded-xl border border-linha px-3 text-left hover:border-tinta hover:bg-fons" onClick={() => elegir(a.id)}>
                  <span className="block text-sm font-semibold">{a.nombre}</span><span className="text-xs text-suau">{a.clase}</span>
                </button>
              </li>
            ))}
            {qr.length >= BUSQUEDA_PRUEBA.minLetras && !res.length && <li className="px-1 py-2 text-sm text-suau">Cap alumne trobat.</li>}
          </ul>
  );
}
