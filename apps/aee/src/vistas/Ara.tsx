import { CalendarClock, CalendarDays, ChevronRight, CircleCheckBig, Clock, Sun, UserRoundCog, Users, Wallet } from 'lucide-react';
import {
  DIAS, MESES, diaSemana, estadoPase, euros, fechaTxt, horasTxt, mesDe, nombreActividad, nombreMonitor, plantilla, agendaMonitor, mesMonitor,
  type Sesion, type FaseClase,
} from '@garona/reglas-aee';
import { ConPantalla, useDatos } from '../datos';
import { useNav } from '../App';
import { Etiqueta, Saludo, Seccion, Tesela, type Tono } from '../ui';
import { colorActividad, varCss } from '../util';
import { AvisoIban, ChipFecha } from './comun';

const FASE: Record<FaseClase, { t: (s: Sesion) => string; tono: Tono }> = {
  'en-curso': { t: s => `En cors · enquia ${s.fin}`, tono: 'ok' },
  'lista-pendiente': { t: () => 'Acabada · lista pendenta', tono: 'avis' },
  'mas-tarde': { t: s => `Comence a ${s.inicio}`, tono: 'info' },
  hecha: { t: () => 'Lista passada', tono: 'neutro' },
};
const ROTULO: Record<FaseClase, string> = {
  'en-curso': 'Classa d’ara', 'lista-pendiente': 'Lista d’aué per passar', 'mas-tarde': 'Pròxima classa', hecha: 'Classa d’aué',
};

/** «Dimars 24/11» */
const diaYFecha = (f: string) => `${DIAS[diaSemana(f)]} ${Number(f.slice(8, 10))}/${Number(f.slice(5, 7))}`;
const nombreCorto = (n: string) => n.split(' ')[0];

/** Saludo del inicio: «Bon dia, Aina!» y, en versalitas, AEE · fecha · hora. */
export function SaludoInicio() {
  const { yo } = useNav();
  const { ahora } = useDatos();
  return <Saludo titulo={`Bon dia, ${nombreCorto(yo.nombre)}!`} sub={<><span className="text-bosc">AEE</span> · {fechaTxt(ahora.fecha)} · {ahora.hora}</>} />;
}

/**
 * «Inici» (pantalla «ara»): el inicio de monitor de TODO el que da clases, también de la administración que da
 * clases (lo de la administración está en la Consòla, ADR 0020). Responde a «¿qué tengo ahora?». En una columna
 * (móvil) o dos (tableta apaisada y escritorio): la clase de ahora en la tarjeta «Ara» del color de la actividad
 * (o un vacío amable con la próxima si hoy no hay clase), el resto de hoy y «Per hèr» (solo tareas de monitor:
 * listas por pasar y sus substituciones); al lado, el mes y las próximas clases. «Passar lista» es el botón
 * grande de la barra. La tarjeta abre directamente su propia clase.
 */
export function Ara() {
  return <ConPantalla p={{ p: 'ara' }}><AraIn /></ConPantalla>;
}

function AraIn() {
  return (
    <div className="space-y-5">
      <SaludoInicio />
      <AvisoIban />
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-4"><BloqueMonitor /><PerHerMonitor /></div>
        <div className="space-y-4"><ResumenMes /><Proximas /></div>
      </div>
    </div>
  );
}

/** Lo del día del monitor: tarjeta «Ara» (o «Aué non as classes») y el resto de hoy. */
function BloqueMonitor() {
  const { yo, abrirLista } = useNav();
  const { estado, ahora } = useDatos();
  const a = agendaMonitor(estado, yo.id, ahora);
  const resto = a.hoy.filter(x => x.ses.id !== a.foco?.ses.id);
  return (
    <>
      {a.foco ? <TarjetaAra ses={a.foco.ses} fase={a.foco.fase} /> : <SinClase />}
      {resto.length > 0 && (
        <Seccion titulo="Aué tanben" n={resto.length}>
          <ul className="divide-y divide-linha">
            {resto.map(({ ses, fase }) => {
              const parcial = estadoPase(estado, ses, ahora) === 'Lista parciau';
              return (
                <li key={ses.id}>
                  <FilaClase ses={ses} detalle={parcial ? 'Lista parciau' : FASE[fase].t(ses)} tono={parcial ? 'avis' : FASE[fase].tono}
                    accion={fase === 'mas-tarde' ? undefined : parcial ? 'Contunhar' : fase === 'hecha' ? 'Revisar' : 'Passar'} onClick={() => abrirLista(ses.id)} />
                </li>
              );
            })}
          </ul>
        </Seccion>
      )}
    </>
  );
}

/**
 * «Per hèr» del monitor: SOLO lo suyo (lo de la administración está en «Pendents dera consòla»). Las listas de
 * días anteriores sin pasar (cada una con «Passar», a un toque) y las clases que sustituye estos días. Las de hoy
 * ya están en la tarjeta «Ara» y en «Aué tanben», y no se repiten.
 */
function PerHerMonitor() {
  const { yo, abrirLista } = useNav();
  const { estado, ahora } = useDatos();
  const a = agendaMonitor(estado, yo.id, ahora);
  const subs = a.proximas.filter(p => p.substitucion);
  const max = 6;
  const n = a.listasPendientes.length + subs.length;
  return (
    <Seccion titulo="Per hèr" n={n || undefined} id="per-her-monitor">
      <ul className="divide-y divide-linha" data-testid="per-her-monitor">
        {a.listasPendientes.slice(0, max).map(ses => {
          const pase = estadoPase(estado, ses, ahora);
          return <li key={ses.id}><FilaClase ses={ses} fecha detalle={`${pase} · ${DIAS[diaSemana(ses.fecha)]} · ${ses.inicio}–${ses.fin}`} accion={pase === 'Lista parciau' ? 'Contunhar' : 'Passar'} onClick={() => abrirLista(ses.id)} /></li>;
        })}
        {a.listasPendientes.length > max && <li className="px-4 py-2.5 text-xs text-suau">E {a.listasPendientes.length - max} listes mès en «Es mies classes».</li>}
        {subs.map(p => (
          <li key={p.clave} className="flex min-h-16 items-center gap-3 px-3 py-2.5">
            <ChipFecha fecha={p.fecha} />
            <span className="min-w-0 flex-1">
              <b className="flex items-center gap-1.5 text-[15px]">
                <span className="punt-act size-2 shrink-0 rounded-full" style={varCss('--act', colorActividad(p.actividadId))} aria-hidden />
                <span className="truncate">{nombreActividad(estado, p.actividadId)}</span>
              </b>
              <span className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-suau"><UserRoundCog size={13} aria-hidden className="shrink-0" /><span className="min-w-0 truncate">Substituïsses a {nombreCorto(nombreMonitor(estado, p.titularId))} · {DIAS[diaSemana(p.fecha)]} · {p.inicio}–{p.fin}</span></span>
            </span>
          </li>
        ))}
        {!n && (
          <li className="flex min-h-14 items-center gap-2 px-4 py-3 font-bold text-ok"><CircleCheckBig size={19} aria-hidden /> Tot en orde ✓</li>
        )}
      </ul>
    </Seccion>
  );
}

/**
 * Tarjeta «Ara» (como la de Scenaris): fondo suave del color de la actividad, su inicial en una pastilla girada,
 * la hora, el grupo y, desde el inicio de la clase, un botón que cubre la tarjeta y abre esa lista.
 */
function TarjetaAra({ ses, fase }: { ses: Sesion; fase: FaseClase }) {
  const { estado, ahora } = useDatos();
  const { abrirLista } = useNav();
  const parcial = estadoPase(estado, ses, ahora) === 'Lista parciau';
  const accion = parcial ? 'Contunhar' : fase === 'hecha' ? 'Revisar' : 'Passar lista';
  const act = estado.actividades.find(x => x.id === ses.actividadId);
  const filas = plantilla(estado, ses);
  const aProva = filas.filter(f => f.prueba).length;
  const marcados = filas.filter(f => f.estado !== 'Pendent').length;
  const presentes = filas.filter(f => f.estado === 'PRESENT').length;
  const nombre = nombreActividad(estado, ses.actividadId);
  return (
    <section className="ara relative rounded-[1.75rem] p-4 sm:p-5" style={varCss('--act', colorActividad(ses.actividadId))} aria-label="Classa d’ara">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="ara-eyebrow flex items-center gap-2 text-[11.5px] font-black uppercase tracking-[0.1em]">
          <span className="relative flex size-2" aria-hidden>
            {fase === 'en-curso' && <span className="punt-act absolute inline-flex size-full animate-ping rounded-full opacity-70 motion-reduce:animate-none" />}
            <span className="punt-act relative inline-flex size-2 rounded-full" />
          </span>
          {ROTULO[fase]}
        </p>
        <Etiqueta tono={parcial ? 'avis' : FASE[fase].tono}>{parcial ? 'Lista parciau' : FASE[fase].t(ses)}</Etiqueta>
      </div>
      <div className="mt-3 flex items-center gap-3.5">
        <span className="ara-icono inclinat-d grid size-14 shrink-0 place-items-center rounded-[22px] text-2xl font-black" aria-hidden>{nombre.charAt(0)}</span>
        <div className="min-w-0">
          <h3 className="text-[1.35rem] font-black leading-tight">{nombre}</h3>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-sm font-semibold text-suau">
            <span className="inline-flex items-center gap-1"><CalendarDays size={14} aria-hidden />{ses.fecha === ahora.fecha ? 'Aué' : diaYFecha(ses.fecha)}</span>
            <span className="inline-flex items-center gap-1"><Clock size={14} aria-hidden />{ses.inicio}–{ses.fin}</span>
            {act && <span className="inline-flex items-center gap-1"><Users size={14} aria-hidden />{act.grupo}</span>}
          </p>
        </div>
      </div>
      <p className="mt-3 flex flex-wrap gap-1.5">
        <Etiqueta>{filas.length - aProva} inscrits</Etiqueta>
        {aProva > 0 && <Etiqueta tono="lila">{aProva} a pròva</Etiqueta>}
        {ses.substitucion && <Etiqueta tono="lila">Substituïsses a {nombreMonitor(estado, ses.titularId)}</Etiqueta>}
      </p>
      {fase === 'mas-tarde'
        ? <p className="mt-3 rounded-2xl bg-white/70 px-3 py-2.5 text-sm font-semibold text-suau">Era lista se dubrís a {ses.inicio}.</p>
        : filas.length > 0 && (
          <div className="mt-3.5">
            <div className="mb-1.5 flex justify-between gap-2 text-sm">
              <span><b className="font-black">{marcados} de {filas.length}</b> marcats</span>
              {fase === 'hecha' && <span className="font-semibold text-suau">{presentes} presents</span>}
            </div>
            <div className="ara-barra h-3 overflow-hidden rounded-full" role="progressbar" aria-label="Lista marcada" aria-valuemin={0} aria-valuemax={filas.length} aria-valuenow={marcados}>
              <span className="block h-full rounded-full" style={{ width: `${Math.max(marcados ? 4 : 0, (marcados / filas.length) * 100)}%` }} />
            </div>
          </div>
        )}
      {fase !== 'mas-tarde' && (
        <button type="button" onClick={() => abrirLista(ses.id)} aria-label={`${accion} · ${nombre} · ${ses.inicio}`}
          className="mt-3 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-bosc px-3 text-sm font-bold text-white after:absolute after:inset-0 after:rounded-[1.75rem] hover:bg-bosc-fosc">
          {accion}
          <span className="flex items-center gap-1">{parcial && `${filas.length - marcados} ${filas.length - marcados === 1 ? 'pendent' : 'pendents'}`}<ChevronRight size={18} aria-hidden /></span>
        </button>
      )}
    </section>
  );
}

/** Hoy sin clase: un vacío amable con la próxima clase (con su color) o que no hay ninguna estos días. */
function SinClase() {
  const { yo } = useNav();
  const { estado, ahora } = useDatos();
  const p = agendaMonitor(estado, yo.id, ahora).proximas[0];
  return (
    <section className="ara rounded-[1.75rem] p-4 sm:p-5" data-testid="proxima-classa" aria-label="Pròxima classa">
      <div className="flex items-center gap-3.5">
        <span className="ara-icono inclinat-d grid size-14 shrink-0 place-items-center rounded-[22px]" aria-hidden><Sun size={28} /></span>
        <div className="min-w-0">
          <h3 className="text-[1.35rem] font-black leading-tight">Aué non as classes</h3>
          <p className="mt-0.5 text-sm font-semibold text-suau">«Passar lista» apareisherà eth dia dera classa.</p>
        </div>
      </div>
      <div className="mt-3.5 flex min-h-14 items-center gap-3 rounded-2xl bg-white/80 px-3 py-2">
        <CalendarClock size={20} className="shrink-0 text-bosc" aria-hidden />
        {p ? (
          <span className="min-w-0 flex-1 text-sm">
            <span className="block text-xs font-bold uppercase tracking-wide text-suau">Pròxima classa</span>
            <span className="flex items-center gap-1.5 font-bold">
              <span className="punt-act size-2.5 shrink-0 rounded-full" style={varCss('--act', colorActividad(p.actividadId))} aria-hidden />
              <span className="truncate">{nombreActividad(estado, p.actividadId)} · {diaYFecha(p.fecha)} · {p.inicio}</span>
            </span>
          </span>
        ) : <span className="text-sm font-bold">Cap classa programada enes pròplèus dies.</span>}
      </div>
    </section>
  );
}

export function FilaClase({ ses, detalle, tono, accion, onClick, fecha = false }: { ses: Sesion; detalle: string; tono?: Tono; accion?: string; onClick: () => void; fecha?: boolean }) {
  const { estado, ahora } = useDatos();
  return (
    <button onClick={onClick} disabled={!accion} className="flex min-h-16 w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-fons disabled:hover:bg-transparent">
      {fecha
        ? <ChipFecha fecha={ses.fecha} hoy={ses.fecha === ahora.fecha} />
        : <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-fons text-sm font-bold ring-1 ring-linha">{ses.inicio}</span>}
      <span className="min-w-0 flex-1">
        <b className="flex items-center gap-1.5 text-[15px]">
          <span className="punt-act size-2 shrink-0 rounded-full" style={varCss('--act', colorActividad(ses.actividadId))} aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">{nombreActividad(estado, ses.actividadId)}</span>
        </b>
        <span className="mt-0.5 block text-xs text-suau [&>span]:whitespace-normal">{tono ? <Etiqueta tono={tono}>{detalle}</Etiqueta> : detalle}</span>
      </span>
      {accion
        ? <span className="inline-flex min-h-10 shrink-0 items-center gap-0.5 rounded-xl bg-bosc-suau pl-3 pr-2 text-sm font-bold text-bosc">{accion}<ChevronRight size={16} aria-hidden /></span>
        : null}
    </button>
  );
}

/** El mes del monitor en una tarjeta: lo que lleva ganado (y lo que espera validación); lleva a su mes. */
function ResumenMes() {
  const { yo, ir } = useNav();
  const { estado, ahora } = useDatos();
  const mes = mesDe(ahora.fecha);
  const { r, estimadoEspera } = mesMonitor(estado, yo.id, mes);
  return (
    <div className="grid grid-cols-2 gap-3">
      <Tesela icono={Wallet} color="#9a5a00" titulo={`Aguest mes · ${MESES[Number(mes.slice(5, 7)) - 1]}`} valor={euros(r.total)}
        nota={estimadoEspera ? `+${euros(estimadoEspera)} per validar` : 'Totes validades'} onClick={() => ir('mes')} />
      <Tesela icono={Clock} color="#2f5fb3" titulo="Classes deth mes" valor={r.sesiones} nota={horasTxt(r.minutos)} onClick={() => ir('mes')} />
    </div>
  );
}

/** Próximas clases: lista corta con la fecha y el color de la actividad. */
function Proximas() {
  const { yo } = useNav();
  const { estado, ahora } = useDatos();
  const { proximas } = agendaMonitor(estado, yo.id, ahora);
  if (!proximas.length) return null;
  const max = 5;
  return (
    <Seccion titulo="Pròximes classes" n={proximas.length}>
      <ul className="divide-y divide-linha">
        {proximas.slice(0, max).map(p => (
          <li key={p.clave} className="flex min-h-14 items-center gap-3 px-3 py-2">
            <ChipFecha fecha={p.fecha} />
            <span className="min-w-0 flex-1">
              <b className="flex items-center gap-1.5 text-[15px] leading-tight">
                <span className="punt-act size-2 shrink-0 rounded-full" style={varCss('--act', colorActividad(p.actividadId))} aria-hidden />
                <span className="truncate">{nombreActividad(estado, p.actividadId)}</span>
              </b>
              <span className="mt-0.5 block text-xs text-suau">{DIAS[diaSemana(p.fecha)]} · {p.inicio}–{p.fin}</span>
            </span>
            {p.substitucion && <Etiqueta tono="lila">Substituïsses a {nombreCorto(nombreMonitor(estado, p.titularId))}</Etiqueta>}
          </li>
        ))}
      </ul>
      {proximas.length > max && <p className="border-t border-linha px-4 py-2.5 text-xs text-suau">E {proximas.length - max} mès en «Es mies classes».</p>}
    </Seccion>
  );
}
