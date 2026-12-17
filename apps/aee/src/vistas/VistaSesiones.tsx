import { useState } from 'react';
import { CalendarX, Check, ChevronLeft, ChevronRight, ClipboardList, Download, Plus, X } from 'lucide-react';
import {
  ESTADO_PAGO_TXT, candidatosSubstitucion, diaSemana, estadoPase, euros, fechaTxt, horasTxt,
  mesCerrado, mesDe, mesTxt, mesesEntre, nombreActividad, nombreMonitor, pagoSesion,
  sesionEmpezada, sesionesPrevistas, sumarDias, type EstadoAee, type Sesion, type SesionPrevista,
} from '@garona/reglas-aee';
import { ConPantalla, hoyInicial, useCerrarSiDesaparece, useDatos } from '../datos';
import { useNav } from '../App';
import { fuente } from '../fuente';
import { Boton, Cabecera, ChipHora, Campo, Etiqueta, Fila, MenuMas, Modal, Segmentado, Selector, SelectorMes, Vacio, type Tono } from '../ui';
import { fechaCorta } from './comun';

type Modo = 'pendents' | 'setmana' | 'mes';
const lunes = (f: string) => sumarDias(f, 1 - diaSemana(f));

/**
 * Sesiones de todas las actividades como agenda por días (semana, mes o solo lo
 * pendiente de resolver). Sustituye a «Registres» (tabla) y «Calendari» (cuadrícula
 * ilegible en el móvil). Cada sesión se resuelve en una hoja inferior.
 */
export function VistaSesiones() {
  const { params } = useNav();
  const [modo, setModo] = useState<Modo>(params.filtro === 'pendents' ? 'pendents' : 'setmana');
  const [semana, setSemana] = useState(() => lunes(hoyInicial()));
  const [mes, setMes] = useState(() => mesDe(hoyInicial()));
  // La API lee solo el periodo que se ve (lo pendiente de resolver llega siempre).
  const [desde, fins] = modo === 'mes' ? [`${mes}-01`, finMes(mes)] : [semana, sumarDias(semana, 6)];
  return (
    <ConPantalla p={{ p: 'sessions', desde, fins }} mantener>
      <VistaSesionesIn modo={modo} setModo={setModo} semana={semana} setSemana={setSemana} mes={mes} setMes={setMes} />
    </ConPantalla>
  );
}
const finMes = (m: string) => sumarDias(`${sumarDias(`${m}-28`, 4).slice(0, 7)}-01`, -1);

function VistaSesionesIn({ modo, setModo, semana, setSemana, mes, setMes }: {
  modo: Modo; setModo: (m: Modo) => void; semana: string; setSemana: (s: string) => void; mes: string; setMes: (m: string) => void;
}) {
  const { estado, ahora } = useDatos();
  const pendientes = estado.sesiones.filter(x => ['pendent-validacion', 'pendent-aprovacion'].includes(pagoSesion(estado, x).estado));
  const meses = mesesEntre(estado.temporada.inicio, ahora.fecha);
  const [mon, setMon] = useState('toti');
  const [act, setAct] = useState('toti');
  const [hoja, setHoja] = useState<string | null>(null);
  useCerrarSiDesaparece(!!hoja, estado.sesiones.some(x => x.id === hoja), () => setHoja(null));
  const [extra, setExtra] = useState(false);
  const [noLectivo, setNoLectivo] = useState(false);

  const pasa = (x: { actividadId: string; monitorId: string; titularId: string }) =>
    (act === 'toti' || x.actividadId === act) && (mon === 'toti' || x.monitorId === mon || x.titularId === mon);
  const [desde, hasta] = modo === 'setmana' ? [semana, sumarDias(semana, 6)] : [`${mes}-01`, `${mes}-31`];
  const sesiones = (modo === 'pendents' ? pendientes : estado.sesiones.filter(x => x.fecha >= desde && x.fecha <= hasta)).filter(pasa);
  const previstas = modo === 'setmana' ? sesionesPrevistas(estado, desde, hasta, ahora).filter(pasa) : [];
  const dias = [...new Set([...sesiones.map(x => x.fecha), ...previstas.map(p => p.fecha)])].sort();
  if (modo !== 'setmana') dias.reverse();
  const noLectivosSemana = modo === 'setmana' ? estado.noLectivos.filter(n => n.fecha >= desde && n.fecha <= hasta) : [];

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <Cabecera titulo="Sessions" accion={<>
        <Boton className="px-3" onClick={() => setExtra(true)}><Plus size={16} aria-hidden /> Classa extra</Boton>
        <MenuMas opciones={[
          { t: 'Dia non lectiu', icono: CalendarX, onClick: () => setNoLectivo(true) },
          { t: modo === 'setmana' ? 'Exportar era setmana (CSV)' : 'Exportar eth mes (CSV)', icono: Download, onClick: () => void fuente.exportar('sessions', { desde, fins: modo === 'setmana' ? hasta : finMes(mes) }) },
        ]} />
      </>} />
      <Segmentado etiqueta="Veir" ocultarEtiqueta valor={modo} onCambio={setModo}
        opciones={[{ v: 'pendents', t: 'Per resòlver', sub: String(pendientes.length) }, { v: 'setmana', t: 'Setmana' }, { v: 'mes', t: 'Mes' }]} />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {modo === 'setmana' && (
          <div className="col-span-2 flex items-center gap-1 rounded-xl border border-linha bg-superficie p-0.5 sm:col-span-1">
            <button aria-label="Setmana anteriora" onClick={() => setSemana(sumarDias(semana, -7))} className="grid size-11 place-items-center rounded-lg hover:bg-fons"><ChevronLeft size={18} aria-hidden /></button>
            <button className="min-h-11 flex-1 rounded-lg text-center text-sm font-bold hover:bg-fons" onClick={() => setSemana(lunes(ahora.fecha))} title="Tornar ara setmana d’aué">{fechaCorta(semana)} – {fechaCorta(sumarDias(semana, 4))}</button>
            <button aria-label="Setmana seguenta" onClick={() => setSemana(sumarDias(semana, 7))} className="grid size-11 place-items-center rounded-lg hover:bg-fons"><ChevronRight size={18} aria-hidden /></button>
          </div>
        )}
        {modo === 'mes' && <div className="col-span-2 sm:col-span-1"><SelectorMes mes={mes} meses={meses} onCambio={setMes} texto={mesTxt} /></div>}
        <Selector etiqueta="Monitor" ocultarEtiqueta valor={mon} onCambio={setMon} opciones={[{ v: 'toti', t: 'Toti es monitors' }, ...candidatosSubstitucion(estado, '').map(m => ({ v: m.id, t: m.nombre }))]} />
        <Selector etiqueta="Activitat" ocultarEtiqueta valor={act} onCambio={setAct} opciones={[{ v: 'toti', t: 'Totes es activitats' }, ...estado.actividades.filter(a => a.estado !== 'Arxivada').map(a => ({ v: a.id, t: a.nombre }))]} />
      </div>

      {dias.map(d => {
        const nl = noLectivosSemana.find(n => n.fecha === d);
        return (
          <section key={d} aria-label={fechaTxt(d)} className="space-y-1">
            <h2 className="flex min-h-10 items-center gap-2 px-1">
              <span className={`rotul-seccio ${d === ahora.fecha ? 'text-bosc' : ''}`}>{fechaTxt(d)}</span>
              {d === ahora.fecha && <Etiqueta tono="marca">Aué</Etiqueta>}
            </h2>
            <ul className="divide-y divide-linha overflow-hidden rounded-2xl border border-linha bg-superficie">
              {nl && <li className="ratllat px-4 py-3 text-sm font-semibold text-suau">Non lectiu: {nl.motivo}</li>}
              {sesiones.filter(x => x.fecha === d).sort((a, b) => a.inicio.localeCompare(b.inicio)).map(x => (
                <li key={x.id}><FilaSesionAdmin ses={x} onClick={() => setHoja(x.id)} /></li>
              ))}
              {previstas.filter(p => p.fecha === d).map(p => <li key={p.clave}><FilaPrevista p={p} /></li>)}
            </ul>
          </section>
        );
      })}
      {noLectivosSemana.filter(n => !dias.includes(n.fecha)).map(n => (
        <section key={n.fecha} aria-label={fechaTxt(n.fecha)} className="space-y-1">
          <h2 className="flex min-h-10 items-center px-1"><span className="rotul-seccio">{fechaTxt(n.fecha)}</span></h2>
          <p className="ratllat rounded-2xl border border-linha bg-superficie px-4 py-3 text-sm font-semibold text-suau">Non lectiu: {n.motivo}</p>
        </section>
      ))}
      {!dias.length && !noLectivosSemana.length && <div className="rounded-2xl border border-linha bg-superficie"><Vacio>{modo === 'pendents' ? 'Non i a arren per resòlver.' : 'Cap session damb aguesti filtres.'}</Vacio></div>}

      {hoja && <HojaSesionAdmin sesionId={hoja} cerrar={() => setHoja(null)} />}
      {extra && <ExtraAdmin cerrar={() => setExtra(false)} />}
      {noLectivo && <NoLectivo cerrar={() => setNoLectivo(false)} />}
    </div>
  );
}

function estadoSesion(s: EstadoAee, x: Sesion): { t: string; tono: Tono } | null {
  const p = pagoSesion(s, x);
  if (p.estado === 'anullada') return { t: 'Anullada', tono: 'neutro' };
  if (p.estado === 'pendent-validacion') return { t: 'Substitucion per validar', tono: 'avis' };
  if (p.estado === 'pendent-aprovacion') return { t: `${x.tipo} per aprovar`, tono: 'avis' };
  if (p.estado === 'refusada') return { t: 'Refusada', tono: 'error' };
  if (x.substitucion) return { t: x.susTemporalId ? 'Substitucion temporau' : 'Substitucion', tono: 'lila' };
  if (x.plaza === null) return { t: x.tipo, tono: 'marca' };
  return null;
}

function FilaSesionAdmin({ ses, onClick }: { ses: Sesion; onClick: () => void }) {
  const { estado, ahora } = useDatos();
  const p = pagoSesion(estado, ses);
  const e = estadoSesion(estado, ses);
  const pase = estadoPase(estado, ses, ahora);
  return (
    <button onClick={onClick} className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-fons">
      <ChipHora hora={ses.inicio} />
      <span className="min-w-0 flex-1">
        <span className={`block font-semibold leading-snug ${ses.tipo === 'Cancelada' ? 'text-suau line-through' : ''}`}>{nombreActividad(estado, ses.actividadId)}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-suau">
          <span>{nombreMonitor(estado, ses.monitorId)}{ses.substitucion ? ` per ${nombreMonitor(estado, ses.titularId)}` : ''}</span>
          {e && <Etiqueta tono={e.tono}>{e.t}</Etiqueta>}
          {(pase === 'Lista pendenta' || pase === 'Lista parciau') && <span className="font-bold text-avis">{pase === 'Lista parciau' ? pase : 'sense lista'}</span>}
        </span>
      </span>
      <span className="shrink-0 text-sm font-bold">{p.estado === 'pagable' ? (p.importe === null ? <Etiqueta tono="avis">Sense tarifa</Etiqueta> : euros(p.importe)) : ''}</span>
    </button>
  );
}

function FilaPrevista({ p }: { p: SesionPrevista }) {
  const { estado } = useDatos();
  return (
    <div className="flex min-h-16 items-center gap-3 px-4 py-2.5 text-suau">
      <ChipHora hora={p.inicio} tenue />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-snug">{nombreActividad(estado, p.actividadId)}</span>
        <span className="mt-0.5 block text-xs">{nombreMonitor(estado, p.monitorId)}{p.substitucion ? ` per ${nombreMonitor(estado, p.titularId)}` : ''}</span>
      </span>
      <Etiqueta tono="info">Prevista</Etiqueta>
    </div>
  );
}

type Quien = 'titular' | 'substitut' | 'anullada';
/** Todo lo que se puede hacer con una sesión, en una hoja: resolver, cambiar quién la hizo, la hora o abrir la lista. */
export function HojaSesionAdmin({ sesionId, cerrar }: { sesionId: string; cerrar: () => void }) {
  const { estado, ahora, hacer, versiones } = useDatos();
  const { abrirLista } = useNav();
  const ses = estado.sesiones.find(x => x.id === sesionId);
  if (!ses) return null;
  return <HojaSesionAdminIn ses={ses} cerrar={cerrar} estado={estado} ahora={ahora} hacer={hacer} versio={versiones[`s:${ses.id}`]} abrirLista={abrirLista} />;
}

function HojaSesionAdminIn({ ses, cerrar, estado, ahora, hacer, versio, abrirLista }: {
  ses: Sesion; cerrar: () => void; estado: EstadoAee; ahora: ReturnType<typeof useDatos>['ahora']; hacer: ReturnType<typeof useDatos>['hacer'];
  versio: number | undefined; abrirLista: (id: string) => void;
}) {
  const p = pagoSesion(estado, ses);
  const cerrado = [ses.monitorId, ses.titularId].some(m => mesCerrado(estado, m, mesDe(ses.fecha)));
  const inicial: Quien = ses.tipo === 'Cancelada' ? 'anullada' : ses.substitucion && !ses.susTemporalId ? 'substitut' : 'titular';
  const [quien, setQuien] = useState<Quien>(inicial);
  const [sub, setSub] = useState(ses.substitucion ? ses.monitorId : '');
  const [h, setH] = useState({ inicio: ses.inicio, fin: ses.fin });
  const hecho = (p: ReturnType<typeof hacer>) => { void p.then(r => { if (r) cerrar(); }); };

  // Quién + hora en un solo cambio, con la versión que se ve (otro cambio entre medias → 409 y recarga).
  const guardar = () => {
    const marca = quien !== inicial || (quien === 'substitut' && sub !== ses.monitorId);
    const hora = h.inicio !== ses.inicio || h.fin !== ses.fin;
    if (marca) {
      return hecho(hacer({ t: 'marcar', id: ses.id, accio: quien === 'titular' ? 'normal' : quien === 'substitut' ? 'substitut' : 'anullada', substitutId: sub || undefined, ...(hora ? { inici: h.inicio, fi: h.fin } : {}), versio, admin: true },
        { ok: quien === 'anullada' ? 'Classa anullada: non la cobre degun.' : 'Session sauvada.' }));
    }
    if (hora) return hecho(hacer({ t: 'hora', id: ses.id, inici: h.inicio, fi: h.fin, versio, admin: true }, { ok: 'Ora corregida.' }));
    cerrar();
  };

  const editable = !cerrado && ses.plaza !== null;
  // Con algo por resolver, «Validar»/«Aprovar» es la acción principal y «Sauvar cambis» pasa a secundaria.
  const pendiente = p.estado === 'pendent-validacion' || p.estado === 'pendent-aprovacion';
  const lista = ses.tipo !== 'Cancelada' && sesionEmpezada(ses, ahora);
  const pase = estadoPase(estado, ses, ahora);
  return (
    <Modal titulo={nombreActividad(estado, ses.actividadId)} onCerrar={cerrar}
      pie={(editable || lista) && <>
        {lista && <Boton variante="secundario" onClick={() => { cerrar(); abrirLista(ses.id); }}><ClipboardList size={16} aria-hidden /> {pase === 'Lista parciau' ? 'Contunhar' : pase === 'Lista passada' ? 'Veir lista' : 'Passar lista'}</Boton>}
        {editable && <Boton variante={pendiente ? 'secundario' : 'primario'} disabled={quien === 'substitut' && !sub} onClick={guardar}>Sauvar cambis</Boton>}
      </>}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-suau">Dia</dt><dd className="font-semibold">{fechaTxt(ses.fecha)} · {ses.inicio}–{ses.fin} ({horasTxt(ses.minutos)})</dd>
        <dt className="text-suau">Titular</dt><dd className="font-semibold">{nombreMonitor(estado, ses.titularId)}</dd>
        <dt className="text-suau">Pagament</dt><dd className="font-semibold">{ESTADO_PAGO_TXT[p.estado]}{p.estado === 'pagable' ? ` · ${p.importe === null ? 'sense tarifa' : euros(p.importe)} a ${nombreMonitor(estado, p.monitorId)}` : ''}</dd>
        {ses.detalle && <><dt className="text-suau">Nòta</dt><dd>«{ses.detalle}»</dd></>}
      </dl>

      {p.estado === 'pendent-validacion' && (
        <div className="mt-4 rounded-2xl bg-avis-suau p-3">
          <p className="text-sm font-semibold text-avis">{nombreMonitor(estado, ses.monitorId)} diu qu’a hèt era classa en lòc de {nombreMonitor(estado, ses.titularId)}.</p>
          <Boton className="mt-2 w-full" onClick={() => hecho(hacer({ t: 'validar', ids: [ses.id] }, { texto: 'Substitucion validada: ara se pague ath substitut.' }))}><Check size={16} /> Validar substitucion</Boton>
        </div>
      )}
      {p.estado === 'pendent-aprovacion' && (
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-avis-suau p-3">
          <Boton variante="secundario" onClick={() => hecho(hacer({ t: 'resolverExtras', ids: [ses.id], aprovar: false }, { texto: 'Classa extra refusada.' }))}><X size={16} aria-hidden /> Refusar</Boton>
          <Boton onClick={() => hecho(hacer({ t: 'resolverExtras', ids: [ses.id], aprovar: true }, { texto: 'Classa extra aprovada.' }))}><Check size={16} /> Aprovar</Boton>
        </div>
      )}

      {cerrado ? <p className="mt-4 rounded-xl bg-fons px-3 py-2 text-sm text-suau">Mes barrat (liquidacion revisada o pagada): era session non se pòt cambiar.</p>
        : editable && (
          <div className="mt-4 grid gap-3 border-t border-linha pt-4">
            <Segmentado etiqueta="Qui a hèt era classa?" valor={quien} onCambio={setQuien}
              opciones={[{ v: 'titular', t: ses.susTemporalId ? 'Previst' : 'Titular' }, { v: 'substitut', t: 'Substitut' }, { v: 'anullada', t: 'Anullada' }]} />
            {quien === 'substitut' && <Selector etiqueta="Substitut" valor={sub} onCambio={setSub} opciones={[{ v: '', t: 'Tria…' }, ...candidatosSubstitucion(estado, ses.titularId).map(m => ({ v: m.id, t: m.nombre }))]} />}
            {quien !== 'anullada' && (
              <div className="grid grid-cols-2 gap-2">
                <Campo etiqueta="Inici reau" type="time" value={h.inicio} onChange={e => setH({ ...h, inicio: e.target.value })} />
                <Campo etiqueta="Fin reau" type="time" value={h.fin} onChange={e => setH({ ...h, fin: e.target.value })} />
              </div>
            )}
          </div>
        )}
      <p className="mt-4 break-all text-[11px] text-suau">Clau estable: {ses.clave}{ses.manual ? ' · modificada a man' : ''}</p>
    </Modal>
  );
}

function ExtraAdmin({ cerrar }: { cerrar: () => void }) {
  const { estado, ahora, hacer } = useDatos();
  const monitores = candidatosSubstitucion(estado, '');
  const [f, setF] = useState({ actividadId: estado.actividades[0].id, monitorId: monitores[0]?.id ?? '', fecha: ahora.fecha, inicio: '16:30', fin: '17:30', tipo: 'Extraordinària' as 'Extraordinària' | 'Recuperacion', detalle: '' });
  return (
    <Modal titulo="Classa extra" onCerrar={cerrar}
      pie={<Boton onClick={() => hacer({ t: 'extra', admin: true, datos: f }, { ok: 'Classa extra registrada.' }).then(r => { if (r) cerrar(); })}>Registrar</Boton>}>
      <p className="mb-3 text-sm text-suau">Registrada pera administracion queda aprovada. Es que registren es monitors demoren pendentes d’aprovacion.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Selector etiqueta="Activitat" valor={f.actividadId} onCambio={v => setF({ ...f, actividadId: v })} opciones={estado.actividades.filter(a => a.estado === 'Activa').map(a => ({ v: a.id, t: a.nombre }))} />
        <Selector etiqueta="Monitor" valor={f.monitorId} onCambio={v => setF({ ...f, monitorId: v })} opciones={monitores.map(m => ({ v: m.id, t: m.nombre }))} />
        <Campo etiqueta="Data" type="date" max={ahora.fecha} value={f.fecha} onChange={e => setF({ ...f, fecha: e.target.value })} />
        <Selector etiqueta="Tipe" valor={f.tipo} onCambio={v => setF({ ...f, tipo: v })} opciones={[{ v: 'Extraordinària', t: 'Extraordinària' }, { v: 'Recuperacion', t: 'Recuperacion' }]} />
        <div className="grid grid-cols-2 gap-3 sm:col-span-2">
          <Campo etiqueta="Inici" type="time" value={f.inicio} onChange={e => setF({ ...f, inicio: e.target.value })} />
          <Campo etiqueta="Fin" type="time" value={f.fin} onChange={e => setF({ ...f, fin: e.target.value })} />
        </div>
      </div>
    </Modal>
  );
}

function NoLectivo({ cerrar }: { cerrar: () => void }) {
  const { estado, ahora, hacer } = useDatos();
  const { ir } = useNav();
  const [f, setF] = useState({ fecha: ahora.fecha, motivo: '' });
  return (
    <Modal titulo="Dia non lectiu" onCerrar={cerrar}
      pie={<Boton onClick={() => hacer({ t: 'noLectivo', fecha: f.fecha, motivo: f.motivo }, { ok: 'Dia non lectiu apondut.' }).then(r => { if (r) cerrar(); })}>Apondre</Boton>}>
      <p className="mb-3 text-sm text-suau">Tanben s’aplique retroactivaments: es sessions automatiques intactes d’aguest dia en mesi dubèrts quedaràn anullades (non se paguen).</p>
      <div className="grid gap-3">
        <Campo etiqueta="Data" type="date" value={f.fecha} onChange={e => setF({ ...f, fecha: e.target.value })} />
        <Campo etiqueta="Motiu" value={f.motivo} onChange={e => setF({ ...f, motivo: e.target.value })} />
      </div>
      <div className="mt-4 overflow-hidden rounded-2xl border border-linha">
        <Fila onClick={() => ir('calendari')} titulo="Calendari escolar" detalle={`${estado.noLectivos.length} dies non lectius · intervals, vacances e calendari dera escòla`} />
      </div>
    </Modal>
  );
}
