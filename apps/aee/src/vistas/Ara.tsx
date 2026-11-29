import { ChevronRight, ClipboardCheck, Clock, Users } from 'lucide-react';
import {
  euros, fechaTxt, horasTxt, mesDe, mesTxt, nombreActividad, nombreMonitor, plantilla, agendaMonitor, mesMonitor, type Sesion,
  type FaseClase,
} from '@garona/reglas-aee';
import { ConPantalla, useDatos } from '../datos';
import { useNav } from '../App';
import { Etiqueta, Seccion, type Tono } from '../ui';
import { ChipFecha } from './comun';

const FASE: Record<FaseClase, { t: (s: Sesion) => string; tono: Tono }> = {
  'en-curso': { t: s => `En cors · enquia ${s.fin}`, tono: 'ok' },
  'lista-pendiente': { t: () => 'Acabada · lista pendenta', tono: 'avis' },
  'mas-tarde': { t: s => `Comence a ${s.inicio}`, tono: 'info' },
  hecha: { t: () => 'Lista passada', tono: 'neutro' },
};

/**
 * «Ara»: inicio del monitor. Responde a «¿qué tengo ahora?» sin elegir actividad:
 * la clase en curso (o la siguiente) con un botón grande, las listas que quedan por
 * pasar y las próximas clases. El resumen del mes, a un toque.
 */
export function Ara() {
  return <ConPantalla p={{ p: 'ara' }}><AraIn /></ConPantalla>;
}

function AraIn() {
  const { yo } = useNav();
  const { ahora } = useDatos();
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div>
        <p className="text-sm font-semibold text-suau">{fechaTxt(ahora.fecha)} · {ahora.hora}</p>
        <h2 className="text-2xl font-extrabold">Hola, {yo.nombre.split(' ')[0]}</h2>
      </div>
      <BloqueAra />
      <ResumenMesCorto />
      <Proximas />
    </div>
  );
}

/** La clase de ahora + resto de hoy + listas atrasadas. También se usa en el inicio de quien es administrador y monitor. */
export function BloqueAra({ compacto = false }: { compacto?: boolean }) {
  const { yo, abrirLista } = useNav();
  const { estado, ahora } = useDatos();
  const a = agendaMonitor(estado, yo.id, ahora);
  const resto = a.hoy.filter(x => x.ses.id !== a.foco?.ses.id);
  const siguiente = a.proximas[0];

  return (
    <>
      {a.foco ? (
        <Foco ses={a.foco.ses} fase={a.foco.fase} abrir={() => abrirLista(a.foco!.ses.id)} />
      ) : (
        // También en el inicio de administración: si hoy no hay clase, decir cuándo es la próxima
        // (antes el bloque compacto no mostraba nada y «Passar lista» parecía no existir).
        <div className={`rounded-3xl bg-superficie ring-1 ring-linha ${compacto ? 'p-4' : 'p-5'}`}>
          <p className="text-sm font-bold text-suau">Aué non as classes. «Passar lista» apareisherà aciu eth dia dera classa.</p>
          {siguiente && (
            <p className="mt-1 text-lg font-extrabold">Pròxima: {fechaTxt(siguiente.fecha)} · {siguiente.inicio}
              <span className="block text-base font-semibold text-suau">{nombreActividad(estado, siguiente.actividadId)}</span></p>
          )}
        </div>
      )}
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
            {a.listasPendientes.slice(0, compacto ? 3 : 6).map(ses => (
              <li key={ses.id}><FilaClase ses={ses} fecha detalle={`${ses.inicio}–${ses.fin}`} accion="Passar" onClick={() => abrirLista(ses.id)} /></li>
            ))}
          </ul>
          {a.listasPendientes.length > (compacto ? 3 : 6) && <p className="px-4 py-2 text-xs text-suau">E {a.listasPendientes.length - (compacto ? 3 : 6)} mès en «Eth mèn mes».</p>}
        </Seccion>
      )}
    </>
  );
}

function Foco({ ses, fase, abrir }: { ses: Sesion; fase: FaseClase; abrir: () => void }) {
  const { estado } = useDatos();
  const act = estado.actividades.find(x => x.id === ses.actividadId);
  const filas = plantilla(estado, ses);
  const presentes = filas.filter(f => f.estado === 'PRESENT').length;
  const abierta = fase !== 'mas-tarde';
  return (
    <section aria-label="Classa d’ara" className="overflow-hidden rounded-3xl bg-superficie shadow-sm ring-1 ring-linha">
      <div className={`h-1.5 ${fase === 'en-curso' ? 'bg-marca' : fase === 'lista-pendiente' ? 'bg-acent' : 'bg-linha'}`} />
      <div className="p-5">
        <div className="flex items-center gap-2">
          {fase === 'en-curso' && <span className="relative flex size-2.5" aria-hidden><span className="absolute inline-flex size-full animate-ping rounded-full bg-marca opacity-60 motion-reduce:animate-none" /><span className="relative inline-flex size-2.5 rounded-full bg-marca" /></span>}
          <Etiqueta tono={FASE[fase].tono}>{FASE[fase].t(ses)}</Etiqueta>
        </div>
        <h3 className="mt-2 text-2xl font-extrabold leading-tight">{nombreActividad(estado, ses.actividadId)}</h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-suau">
          <span className="inline-flex items-center gap-1"><Clock size={14} aria-hidden /> {ses.inicio}–{ses.fin}</span>
          <span className="inline-flex items-center gap-1"><Users size={14} aria-hidden /> {filas.length} alumnes</span>
          {act && <span>{act.grupo}</span>}
        </p>
        {ses.substitucion && <p className="mt-2 text-sm font-semibold text-lila">Substituïs a {nombreMonitor(estado, ses.titularId)}</p>}
        {fase === 'hecha' && <p className="mt-2 text-sm font-semibold text-ok">{presentes} de {filas.length} presents</p>}
        <button disabled={!abierta} onClick={abrir}
          className={`mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl text-base font-bold transition disabled:opacity-50 ${fase === 'hecha' ? 'bg-marca-suau text-marca-fosc' : 'bg-marca text-white hover:bg-marca-fosc'}`}>
          <ClipboardCheck size={20} aria-hidden /> {fase === 'hecha' ? 'Revisar lista' : abierta ? 'Passar lista' : `Se dubrís a ${ses.inicio}`}
        </button>
      </div>
    </section>
  );
}

export function FilaClase({ ses, detalle, tono, accion, onClick, fecha = false }: { ses: Sesion; detalle: string; tono?: Tono; accion?: string; onClick: () => void; fecha?: boolean }) {
  const { estado, ahora } = useDatos();
  return (
    <button onClick={onClick} disabled={!accion} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fons disabled:hover:bg-transparent">
      {fecha ? <ChipFecha fecha={ses.fecha} hoy={ses.fecha === ahora.fecha} /> : <span className="w-11 shrink-0 text-sm font-bold">{ses.inicio}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{nombreActividad(estado, ses.actividadId)}</span>
        <span className="block truncate text-xs text-suau">{tono ? <Etiqueta tono={tono}>{detalle}</Etiqueta> : detalle}</span>
      </span>
      {accion && <span className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-marca-suau px-3 text-sm font-bold text-marca-fosc">{accion}<ChevronRight size={15} aria-hidden /></span>}
    </button>
  );
}

function ResumenMesCorto() {
  const { yo, ir } = useNav();
  const { estado, ahora } = useDatos();
  const mes = mesDe(ahora.fecha);
  const { r, estimadoEspera } = mesMonitor(estado, yo.id, mes);
  return (
    <button onClick={() => ir('mes')} className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-marca-suau px-4 py-3 text-left text-marca-fosc">
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-bold uppercase tracking-wide">Aguest mes · {mesTxt(mes)}</span>
        <span className="block text-sm font-semibold">{r.sesiones} sessions · {horasTxt(r.minutos)}{estimadoEspera ? ` · +${euros(estimadoEspera)} per validar` : ''}</span>
      </span>
      <span className="shrink-0 text-xl font-extrabold">{euros(r.total)}</span>
      <ChevronRight size={18} aria-hidden />
    </button>
  );
}

function Proximas() {
  const { yo } = useNav();
  const { estado, ahora } = useDatos();
  const { proximas } = agendaMonitor(estado, yo.id, ahora);
  if (!proximas.length) return null;
  return (
    <Seccion titulo="Pròximes classes">
      <ul className="divide-y divide-linha">
        {proximas.map(p => (
          <li key={p.clave} className="flex min-h-14 items-center gap-3 px-4 py-2">
            <ChipFecha fecha={p.fecha} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{nombreActividad(estado, p.actividadId)}</span>
              <span className="block text-xs text-suau">{p.inicio}–{p.fin}{p.substitucion ? ` · substituïs a ${nombreMonitor(estado, p.titularId)}` : ''}</span>
            </span>
          </li>
        ))}
      </ul>
    </Seccion>
  );
}
