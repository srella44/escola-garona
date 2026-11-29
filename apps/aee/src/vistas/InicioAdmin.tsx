import { useState } from 'react';
import { ArrowRight, CalendarRange, Check, ChevronRight, CircleCheck, Settings2, X, ClipboardCheck, CalendarDays } from 'lucide-react';
import { ConPantalla, useDatos } from '../datos';
import {
  euros, fechaTxt, frecuenciasDisponibles, horasTxt, mesDe, mesTxt, nombreActividad, nombreMonitor, pagoSesion, resumenesMes, tareasAdmin,
} from '@garona/reglas-aee';
import { useNav } from '../App';
import { Avatar, Boton, Seccion, TXT_LIQ } from '../ui';
import { BloqueAra } from './Ara';
import { ChipFecha } from './comun';
import { HojaCrubar } from './VistaFamilias';

/**
 * Inicio de la administración: solo lo que pide una acción, con la acción en la
 * misma fila (validar, aprobar, cobrar, abrir el pago del mes). Lo que está en
 * orden no se pinta. Sustituye al tablero de indicadores y a «Avisi».
 */
export function InicioAdmin() {
  return <ConPantalla p={{ p: 'inici' }}><InicioAdminIn /></ConPantalla>;
}

function InicioAdminIn() {
  const { estado, ahora, hacer, extra } = useDatos();
  const { ir, imparte, abrirLista, yo } = useNav();
  const t = tareasAdmin(estado, ahora);
  const [crubar, setCrubar] = useState<string | null>(null);
  const total = t.substituciones.length + t.extras.length + t.pruebas.length + t.liquidaciones.length + t.familias.length + t.configuracion.length;
  const mes = mesDe(ahora.fecha);
  const rs = resumenesMes(estado, mes);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <p className="text-sm font-semibold text-suau">{fechaTxt(ahora.fecha)} · {ahora.hora}</p>
        <h2 className="text-2xl font-extrabold">{total ? `${total} causes pendentes` : 'Tot en orde'}</h2>
      </div>

      {imparte && (
        <div className="grid grid-cols-2 gap-3">
          {/* Accesos directos como en la app anterior: quien administra y también da clases los usa cada día. */}
          <button type="button" onClick={() => ir('ara')} className="flex min-h-16 items-center gap-3 rounded-2xl bg-marca p-4 text-left font-extrabold text-white shadow-sm">
            <ClipboardCheck size={22} aria-hidden /> Passar lista
          </button>
          <button type="button" onClick={() => ir('mes')} className="flex min-h-16 items-center gap-3 rounded-2xl bg-superficie p-4 text-left font-extrabold ring-1 ring-linha">
            <CalendarDays size={22} aria-hidden /> Es mies classes
          </button>
        </div>
      )}

      {imparte && (
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wide text-suau">Es mies classes d’aué · {yo.nombre.split(' ')[0]}</h3>
          <ConPantalla p={{ p: 'ara' }} compacto><BloqueAra compacto /></ConPantalla>
        </div>
      )}

      {t.substituciones.length > 0 && (
        <Seccion titulo="Substitucions per validar" n={t.substituciones.length}
          accion={t.substituciones.length > 1 && <Boton variante="secundario" className="px-3" onClick={() => hacer({ t: 'validar', ids: t.substituciones.map(x => x.id) })}><Check size={16} /> Validar totes</Boton>}>
          <ul className="divide-y divide-linha">
            {t.substituciones.map(x => (
              <li key={x.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
                <ChipFecha fecha={x.fecha} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{nombreActividad(estado, x.actividadId)}</span>
                  <span className="block truncate text-xs text-suau"><b className="text-tinta">{nombreMonitor(estado, x.monitorId)}</b> per {nombreMonitor(estado, x.titularId)} · {x.inicio}–{x.fin}</span>
                </span>
                <Boton className="shrink-0 px-3" onClick={() => hacer({ t: 'validar', ids: [x.id] }, { texto: 'Substitucion validada: ara se pague ath substitut.' })}>Validar</Boton>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {t.extras.length > 0 && (
        <Seccion titulo="Classes extra per aprovar" n={t.extras.length}>
          <ul className="divide-y divide-linha">
            {t.extras.map(x => (
              <li key={x.id} className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 px-4 py-2 sm:grid-cols-[auto_1fr_auto]">
                <ChipFecha fecha={x.fecha} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{nombreActividad(estado, x.actividadId)} · {x.tipo}</span>
                  <span className="block text-xs text-suau"><b className="text-tinta">{nombreMonitor(estado, x.monitorId)}</b> · {x.inicio}–{x.fin} · {horasTxt(x.minutos)}{x.detalle ? ` · «${x.detalle}»` : ''}</span>
                </span>
                <span className="col-start-2 flex gap-1.5 sm:col-start-3">
                  <Boton variante="secundario" className="px-3" aria-label={`Refusar ${nombreActividad(estado, x.actividadId)} ${x.fecha}`} onClick={() => hacer({ t: 'resolverExtras', ids: [x.id], aprovar: false }, { texto: 'Classa extra refusada: non se pague.' })}><X size={16} /> Refusar</Boton>
                  <Boton className="px-3" onClick={() => hacer({ t: 'resolverExtras', ids: [x.id], aprovar: true }, { texto: 'Classa extra aprovada.' })}><Check size={16} /> Aprovar</Boton>
                </span>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {t.liquidaciones.length > 0 && (
        <Seccion titulo="Pagaments des monitors" n={t.liquidaciones.length}>
          <ul className="divide-y divide-linha">
            {t.liquidaciones.map(l => {
              const partes = (['Enviada', 'Revisada', 'Borrador'] as const).filter(e => l.porEstado[e].length)
                .map(e => `${l.porEstado[e].length} ${e === 'Enviada' ? 'per revisar' : e === 'Revisada' ? 'per pagar' : TXT_LIQ[e].toLowerCase()}`);
              return (
                <li key={l.mes}>
                  <button onClick={() => ir('pagaments', { mes: l.mes })} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fons">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold capitalize">{mesTxt(l.mes)}</span>
                      <span className="block text-xs text-suau">{partes.join(' · ')}{l.pendientesSesiones ? ` · ${l.pendientesSesiones} session(s) per resòlver` : ''}</span>
                    </span>
                    <span className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-marca-suau px-3 text-sm font-bold text-marca-fosc">Obrir <ChevronRight size={15} aria-hidden /></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Seccion>
      )}

      {t.familias.length > 0 && (
        <Seccion titulo="Familhes damb deute" n={t.familias.length}
          accion={<button className="flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-bold text-marca hover:bg-fons" onClick={() => ir('familhes', { filtro: 'deute' })}>Veir totes <ArrowRight size={15} aria-hidden /></button>}>
          <ul className="divide-y divide-linha">
            {t.familias.slice(0, 5).map(({ alumno: a, pendiente }) => (
              <li key={a.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
                <Avatar nombre={a.nombre} tono="marca" />
                <button className="min-h-12 min-w-0 flex-1 text-left" onClick={() => ir('familhes', { alumnoId: a.id })}>
                  <span className="block truncate font-semibold">{a.nombre}</span>
                  <span className="block text-xs text-suau">{a.clase}</span>
                </button>
                <span className="shrink-0 text-sm font-bold text-error">{euros(pendiente)}</span>
                <Boton className="shrink-0 px-3" onClick={() => setCrubar(a.id)}>Crubar</Boton>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {t.pruebas.length > 0 && (
        <Seccion titulo="Alumnes a pròva" n={t.pruebas.length}>
          <ul className="divide-y divide-linha">
            {t.pruebas.map(p => {
              const a = estado.alumnos.find(x => x.id === p.alumnoId);
              const frec = frecuenciasDisponibles(estado, p.actividadId)[0];
              const inicio = `${p.fecha.slice(0, 7)}-01` < estado.temporada.inicio ? estado.temporada.inicio : `${p.fecha.slice(0, 7)}-01`;
              return (
                <li key={p.id} className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 px-4 py-2 sm:grid-cols-[auto_1fr_auto]">
                  <Avatar nombre={a?.nombre ?? '?'} tono="marca" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{a?.nombre} <span className="font-normal text-suau">· {a?.clase}</span></span>
                    <span className="block text-xs text-suau">{nombreActividad(estado, p.actividadId)} · {fechaTxt(p.fecha)} · avís de {nombreMonitor(estado, p.monitorId)}</span>
                  </span>
                  <span className="col-start-2 flex gap-1.5 sm:col-start-3">
                    <Boton variante="secundario" className="px-3" onClick={() => hacer({ t: 'revisarPrueba', id: p.id, decisio: 'Descartat' }, { texto: 'Pròva descartada.' })}>Descartar</Boton>
                    <Boton className="px-3" disabled={!frec} onClick={() => hacer({ t: 'revisarPrueba', id: p.id, decisio: 'Inscrit', inscripcio: { alumnoId: p.alumnoId, actividadId: p.actividadId, frecuencia: frec, inicio, exento: false, motivo: '' } }, { texto: 'Inscrit definitivament.' })}>Inscriuer</Boton>
                  </span>
                </li>
              );
            })}
          </ul>
        </Seccion>
      )}

      {t.listasHoy.length > 0 && (
        <Seccion titulo="Listes d’aué sense passar" n={t.listasHoy.length}>
          <ul className="divide-y divide-linha">
            {t.listasHoy.map(x => (
              <li key={x.id}>
                <button onClick={() => abrirLista(x.id)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fons">
                  <span className="w-11 shrink-0 text-sm font-bold">{x.inicio}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{nombreActividad(estado, x.actividadId)}</span>
                    <span className="block truncate text-xs text-suau">{nombreMonitor(estado, x.monitorId)}{x.fin > ahora.hora ? ' · en cors' : ' · acabada'}</span>
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-suau" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {t.configuracion.length > 0 && (
        <Seccion titulo="Configuracion de revisar" n={t.configuracion.length}>
          <ul className="divide-y divide-linha text-sm">
            {t.configuracion.map(c => (
              <li key={c}>
                <button onClick={() => ir(c.includes('tarifa per ora') ? 'monitors' : 'activitats')} className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fons">
                  <Settings2 size={16} className="shrink-0 text-avis" aria-hidden />
                  <span className="min-w-0 flex-1">{c}</span>
                  <ChevronRight size={16} className="shrink-0 text-suau" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {extra.calendariPendent === true && (
        <button onClick={() => ir('calendari')} className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-superficie px-4 py-2 text-left text-sm ring-1 ring-linha hover:bg-fons">
          <CalendarRange size={18} className="shrink-0 text-avis" aria-hidden />
          <span className="min-w-0 flex-1"><b>Calendari escolar de {estado.temporada.nombre}</b>: puja-lo e marca es dies non lectius.</span>
          <ChevronRight size={16} className="shrink-0 text-suau" aria-hidden />
        </button>
      )}

      {!total && (
        <p className="flex items-center gap-2 rounded-2xl bg-ok-suau px-4 py-4 font-semibold text-ok"><CircleCheck size={20} aria-hidden /> Non i a arren pendent de validar, aprovar ne crubar.</p>
      )}

      <button onClick={() => ir('informes')} className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 py-2 text-left text-sm text-suau ring-1 ring-linha hover:bg-superficie">
        <span className="min-w-0 flex-1"><b className="capitalize text-tinta">{mesTxt(mes)}</b> enquia ara: {rs.reduce((n, r) => n + r.sesiones, 0)} sessions pagables · {horasTxt(rs.reduce((n, r) => n + r.minutos, 0))} · {euros(rs.reduce((n, r) => n + r.total, 0))} en monitors · {estado.sesiones.filter(x => mesDe(x.fecha) === mes && pagoSesion(estado, x).estado === 'anullada').length} anullades</span>
        <span className="shrink-0 font-bold text-marca">Informes</span>
      </button>

      {crubar && <HojaCrubar alumnoId={crubar} cerrar={() => setCrubar(null)} />}
    </div>
  );
}
