import type { ReactNode } from 'react';
import { CalendarClock, CalendarDays, ChevronRight, Clock, Users, Wallet } from 'lucide-react';
import {
  DIAS, MESES, diaSemana, euros, fechaTxt, horasTxt, mesDe, nombreActividad, nombreMonitor, plantilla, agendaMonitor, mesMonitor,
  type Sesion, type FaseClase,
} from '@garona/reglas-aee';
import { ConPantalla, useDatos } from '../datos';
import { useNav } from '../App';
import { ChipFosc, Estadistica, Etiqueta, Rotulo, Saludo, Seccion, TarjetaFosca, type Tono } from '../ui';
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
const CHIP: Record<FaseClase, 'ok' | 'avis' | 'neutro'> = { 'en-curso': 'ok', 'lista-pendiente': 'avis', 'mas-tarde': 'neutro', hecha: 'neutro' };

/** «Dimars 24/11» */
const diaYFecha = (f: string) => `${DIAS[diaSemana(f)]} ${Number(f.slice(8, 10))}/${Number(f.slice(5, 7))}`;

/**
 * «Ara»: inicio del monitor. Responde a «¿qué tengo ahora?» sin elegir actividad:
 * la clase en curso (o la siguiente) en la tarjeta oscura (toda ella abre su lista; «Passar lista»
 * grande ya está en el botón central de la barra o en la lateral), las listas
 * que quedan por pasar y las próximas clases. El resumen del mes, al lado, a un toque.
 */
export function Ara() {
  return <ConPantalla p={{ p: 'ara' }}><AraIn /></ConPantalla>;
}

function AraIn() {
  const { yo } = useNav();
  const { ahora } = useDatos();
  return (
    <div className="mx-auto max-w-4xl space-y-3">
      <Saludo titulo={`Bon dia, ${yo.nombre.split(' ')[0]}`} sub={`${fechaTxt(ahora.fecha)} · ${ahora.hora}`} />
      <AvisoIban />
      <BloqueAra lateral={<ResumenMesCorto />} />
      <Proximas />
    </div>
  );
}

/**
 * La clase de ahora (tarjeta oscura) + resto de hoy + listas atrasadas. También se usa en el
 * inicio de quien es administrador y monitor (`compacto`). `lateral` va junto a la tarjeta oscura.
 */
export function BloqueAra({ compacto = false, lateral }: { compacto?: boolean; lateral?: ReactNode }) {
  const { yo, abrirLista } = useNav();
  const { estado, ahora } = useDatos();
  const a = agendaMonitor(estado, yo.id, ahora);
  const resto = a.hoy.filter(x => x.ses.id !== a.foco?.ses.id);
  const max = compacto ? 3 : 6;

  const hero = a.foco
    ? <Foco ses={a.foco.ses} fase={a.foco.fase} />
    : <SinClase />;
  return (
    <>
      {lateral ? <div className="grid gap-3 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">{hero}{lateral}</div> : hero}
      {resto.length > 0 && (
        <Seccion titulo="Aué tanben" n={resto.length}>
          <ul className="divide-y divide-linha">
            {resto.map(({ ses, fase }) => (
              <li key={ses.id}>
                <FilaClase ses={ses} detalle={FASE[fase].t(ses)} tono={FASE[fase].tono}
                  accion={fase === 'mas-tarde' ? undefined : fase === 'hecha' ? 'Revisar' : 'Passar'} onClick={() => abrirLista(ses.id)} />
              </li>
            ))}
          </ul>
        </Seccion>
      )}
      {a.listasPendientes.length > 0 && (
        <Seccion titulo="Listes pendentes" n={a.listasPendientes.length}>
          <ul className="divide-y divide-linha">
            {a.listasPendientes.slice(0, max).map(ses => (
              <li key={ses.id}><FilaClase ses={ses} fecha detalle={`${DIAS[diaSemana(ses.fecha)]} · ${ses.inicio}–${ses.fin}`} accion="Passar" onClick={() => abrirLista(ses.id)} /></li>
            ))}
          </ul>
          {a.listasPendientes.length > max && <p className="border-t border-linha px-4 py-2.5 text-xs text-suau">E {a.listasPendientes.length - max} mès en «Es mies classes».</p>}
        </Seccion>
      )}
    </>
  );
}

/**
 * Inicio de quien es administrador y monitor (dentro de la pantalla «ara»). Con `cuando="clase"`
 * (días con clase): su clase de hoy como tarjeta verde informativa, sin botón («Passar lista» es
 * el botón central). Con `cuando="sin-clase"`: una línea con la próxima clase. En los dos, si le
 * quedan listas de días anteriores, una línea que lleva a «Es mies classes d’aué».
 */
export function MiClaseAdmin({ cuando }: { cuando: 'clase' | 'sin-clase' }) {
  const { yo, ir } = useNav();
  const { estado, ahora } = useDatos();
  const a = agendaMonitor(estado, yo.id, ahora);
  if (!!a.foco !== (cuando === 'clase')) return null;
  const resto = a.hoy.filter(x => x.ses.id !== a.foco?.ses.id);
  const p = a.proximas[0];
  const n = a.listasPendientes.length;
  return (
    <div className="space-y-2">
      {a.foco
        ? <Foco ses={a.foco.ses} fase={a.foco.fase}
            pie={resto.length > 0 && <>Aué tanben: {resto.map(x => `${nombreActividad(estado, x.ses.actividadId)} ${x.ses.inicio}`).join(' · ')}</>} />
        : (
          <p className="flex min-h-12 items-center gap-2.5 rounded-2xl border border-linha bg-superficie px-4 py-2.5 text-sm" data-testid="proxima-classa">
            <CalendarClock size={17} className="shrink-0 text-bosc" aria-hidden />
            <span className="min-w-0"><span className="text-suau">Pròxima classa: </span>
              {p ? <b>{nombreActividad(estado, p.actividadId)} · {diaYFecha(p.fecha)} · {p.inicio}</b> : <b>cap enes pròplèus dies</b>}</span>
          </p>
        )}
      {n > 0 && (
        <button type="button" onClick={() => ir('ara')} className="flex min-h-12 w-full items-center gap-2.5 rounded-2xl border border-linha bg-superficie px-4 py-2.5 text-left text-sm hover:bg-fons">
          <span className="min-w-0 flex-1"><b>{n === 1 ? '1 lista pendenta' : `${n} listes pendentes`}</b><span className="text-suau"> des mies classes</span></span>
          <ChevronRight size={16} className="shrink-0 text-suau" aria-hidden />
        </button>
      )}
    </div>
  );
}

/** Sin clase hoy: la tarjeta oscura dice cuándo es la próxima (y que «Passar lista» saldrá ese día). */
function SinClase() {
  const { yo } = useNav();
  const { estado, ahora } = useDatos();
  const siguiente = agendaMonitor(estado, yo.id, ahora).proximas[0];
  return (
    <TarjetaFosca etiqueta="Pròxima classa" className="flex flex-col">
      <Rotulo claro icono={CalendarClock}>Pròxima classa</Rotulo>
      {siguiente ? <>
        <h3 className="mt-2 text-xl font-bold leading-tight">{nombreActividad(estado, siguiente.actividadId)}</h3>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/85">
          <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} aria-hidden />{diaYFecha(siguiente.fecha)}</span>
          <span className="inline-flex items-center gap-1.5"><Clock size={14} aria-hidden />{siguiente.inicio}–{siguiente.fin}</span>
        </p>
      </> : <p className="mt-2 text-lg font-bold">Cap classa programada enes pròplèus dies.</p>}
      <p className="mt-4 rounded-xl bg-white/10 px-3 py-2.5 text-sm text-white/85">Aué non as classes. «Passar lista» apareisherà aciu eth dia dera classa.</p>
    </TarjetaFosca>
  );
}

function Foco({ ses, fase, pie }: { ses: Sesion; fase: FaseClase; pie?: ReactNode }) {
  const { estado, ahora } = useDatos();
  const act = estado.actividades.find(x => x.id === ses.actividadId);
  const filas = plantilla(estado, ses);
  const aProva = filas.filter(f => f.prueba).length;
  const presentes = filas.filter(f => f.estado === 'PRESENT').length;
  const abierta = fase !== 'mas-tarde';
  const nombre = nombreActividad(estado, ses.actividadId);
  return (
    // Solo informativa: «Passar lista» está en el botón central de abajo (sin duplicar la acción).
    <TarjetaFosca etiqueta="Classa d’ara" className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Rotulo claro icono={CalendarClock}>{ROTULO[fase]}</Rotulo>
        <ChipFosc tono={CHIP[fase]}>
          {fase === 'en-curso' && <span className="relative flex size-2" aria-hidden><span className="absolute inline-flex size-full animate-ping rounded-full bg-bosc opacity-70 motion-reduce:animate-none" /><span className="relative inline-flex size-2 rounded-full bg-bosc" /></span>}
          {FASE[fase].t(ses)}
        </ChipFosc>
      </div>
      <div className="mt-1 flex items-center gap-3">
        <h3 className="min-w-0 flex-1 truncate text-xl font-bold leading-tight tracking-tight">{nombre}</h3>
      </div>
      <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-white/85">
        <span className="inline-flex items-center gap-1"><CalendarDays size={13} aria-hidden />{ses.fecha === ahora.fecha ? 'Aué' : diaYFecha(ses.fecha)}</span>
        <span className="inline-flex items-center gap-1"><Clock size={13} aria-hidden />{ses.inicio}–{ses.fin}</span>
        {act && <span className="inline-flex items-center gap-1"><Users size={13} aria-hidden />{act.grupo}</span>}
      </p>
      <p className="mt-2 flex flex-wrap gap-1.5">
        <ChipFosc>{filas.length - aProva} inscrits</ChipFosc>
        {aProva > 0 && <ChipFosc tono="lila">{aProva} a pròva</ChipFosc>}
        {ses.substitucion && <ChipFosc tono="lila">Substituïsses a {nombreMonitor(estado, ses.titularId)}</ChipFosc>}
        {fase === 'hecha' && <ChipFosc tono="ok">{presentes} de {filas.length} presents</ChipFosc>}
      </p>
      {!abierta && <p className="mt-2 rounded-xl bg-white/10 px-3 py-2 text-[13px] text-white/85">Era lista se dubrís a {ses.inicio}.</p>}
      {pie && <p className="mt-2 text-[13px] text-white/85">{pie}</p>}
    </TarjetaFosca>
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
        <b className="block truncate text-[15px]">{nombreActividad(estado, ses.actividadId)}</b>
        <span className="mt-0.5 block truncate text-xs text-suau">{tono ? <Etiqueta tono={tono}>{detalle}</Etiqueta> : detalle}</span>
      </span>
      {accion
        ? <span className="inline-flex min-h-10 shrink-0 items-center gap-0.5 rounded-xl bg-bosc-suau pl-3 pr-2 text-sm font-bold text-bosc">{accion}<ChevronRight size={16} aria-hidden /></span>
        : null}
    </button>
  );
}

/** Tarjeta del mes (como «Plantilha» en Mister): solo informa; «Es mies classes» ya está en la barra. */
function ResumenMesCorto() {
  const { yo } = useNav();
  const { estado, ahora } = useDatos();
  const mes = mesDe(ahora.fecha);
  const { r, estimadoEspera } = mesMonitor(estado, yo.id, mes);
  return (
    <Estadistica icono={Wallet} titulo={`Aguest mes · ${MESES[Number(mes.slice(5, 7)) - 1]}`} valor={euros(r.total)}
      nota={`${r.sesiones} sessions · ${horasTxt(r.minutos)}`}
      pie={estimadoEspera ? `+${euros(estimadoEspera)} per validar` : undefined} tono="avis" />
  );
}

/** Próximas clases: lista corta (fecha, actividad y hora), sin tarjetas cortadas por el borde. */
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
              <b className="block text-[15px] leading-tight">{nombreActividad(estado, p.actividadId)}</b>
              <span className="mt-0.5 block text-xs text-suau">{DIAS[diaSemana(p.fecha)]} · {p.inicio}–{p.fin}</span>
            </span>
            {p.substitucion && <Etiqueta tono="lila">Substituïsses a {nombreMonitor(estado, p.titularId).split(' ')[0]}</Etiqueta>}
          </li>
        ))}
      </ul>
      {proximas.length > max && <p className="border-t border-linha px-4 py-2.5 text-xs text-suau">E {proximas.length - max} mès en «Es mies classes».</p>}
    </Seccion>
  );
}
