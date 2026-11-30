import { useState } from 'react';
import { AlarmClock, ArrowRight, CalendarRange, Check, ChevronRight, CircleCheck, HandCoins, Home, Settings2, Users, Wallet, X, ClipboardCheck, CalendarDays } from 'lucide-react';
import { ConPantalla, useDatos } from '../datos';
import {
  MESES, euros, fechaTxt, frecuenciasDisponibles, horasTxt, mesDe, mesTxt, nombreActividad, nombreMonitor, pagoSesion, resumenesMes, tareasAdmin,
} from '@garona/reglas-aee';
import { useNav } from '../App';
import { Avatar, Boton, BotonGrande, Estadistica, Rotulo, Saludo, Seccion, TarjetaFosca, TXT_LIQ } from '../ui';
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

/** Lleva a un bloque de tareas de esta misma pantalla. */
const irABloque = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

function InicioAdminIn() {
  const { estado, ahora, hacer, extra } = useDatos();
  const { ir, imparte, abrirLista, yo } = useNav();
  const t = tareasAdmin(estado, ahora);
  const [crubar, setCrubar] = useState<string | null>(null);
  const total = t.substituciones.length + t.extras.length + t.pruebas.length + t.liquidaciones.length + t.familias.length + t.configuracion.length;
  const mes = mesDe(ahora.fecha);
  const rs = resumenesMes(estado, mes);
  const deuda = t.familias.reduce((n, f) => n + f.pendiente, 0);
  const porPagar = t.liquidaciones.reduce((n, l) => n + l.porEstado.Enviada.length + l.porEstado.Revisada.length, 0);
  const anulladas = estado.sesiones.filter(x => mesDe(x.fecha) === mes && pagoSesion(estado, x).estado === 'anullada').length;

  // Lo más urgente va en la tarjeta oscura; el resto de bloques con tareas, como chips que llevan a su bloque.
  const bloques = [
    { id: 't-subs', n: t.substituciones.length, corto: 'substitucions', titulo: (n: number) => n === 1 ? '1 substitucion per validar' : `${n} substitucions per validar`,
      detalle: t.substituciones[0] && `${nombreMonitor(estado, t.substituciones[0].monitorId)} per ${nombreMonitor(estado, t.substituciones[0].titularId)} · ${nombreActividad(estado, t.substituciones[0].actividadId)}` },
    { id: 't-proves', n: t.pruebas.length, corto: 'a pròva', titulo: (n: number) => n === 1 ? '1 alumne a pròva espère resposta' : `${n} alumnes a pròva esperen resposta`,
      detalle: t.pruebas[0] && `${estado.alumnos.find(a => a.id === t.pruebas[0].alumnoId)?.nombre ?? ''} · ${nombreActividad(estado, t.pruebas[0].actividadId)}` },
    { id: 't-extres', n: t.extras.length, corto: 'extra', titulo: (n: number) => n === 1 ? '1 classa extra per aprovar' : `${n} classes extra per aprovar`,
      detalle: t.extras[0] && `${nombreMonitor(estado, t.extras[0].monitorId)} · ${nombreActividad(estado, t.extras[0].actividadId)} · ${t.extras[0].tipo}` },
    { id: 't-listes', n: t.listasHoy.length, corto: 'listes d’aué', titulo: (n: number) => `Listes d’aué sense passar: ${n}`,
      detalle: t.listasHoy[0] && `${nombreActividad(estado, t.listasHoy[0].actividadId)} · ${nombreMonitor(estado, t.listasHoy[0].monitorId)}` },
    { id: 't-pagaments', n: t.liquidaciones.length, corto: 'pagaments', titulo: () => 'Pagaments des monitors', detalle: t.liquidaciones.map(l => mesTxt(l.mes)).join(' · ') },
    { id: 't-deute', n: t.familias.length, corto: 'familhes damb deute', titulo: (n: number) => `Familhes damb deute: ${n}`, detalle: `${euros(deuda)} pendents` },
    { id: 't-config', n: t.configuracion.length, corto: 'configuracion', titulo: () => 'Configuracion de revisar', detalle: t.configuracion[0] },
  ].filter(b => b.n > 0);
  const [urgente, ...otros] = bloques;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Saludo icono={Home} titulo={`Bon dia, ${yo.nombre.split(' ')[0]}`}
        sub={`${fechaTxt(ahora.fecha)} · ${ahora.hora} · ${total ? `${total} causes pendentes` : 'Tot en orde'}`}
        accion={imparte && <BotonGrande icono={HandCoins} className="sm:w-auto sm:px-5" onClick={() => ir('familhes', { filtro: 'deute' })}>Crubar a ua familha</BotonGrande>} />

      {imparte && (
        <div className="grid grid-cols-2 gap-3">
          {/* Accesos directos: quien administra y también da clases los usa cada día. («Crubar» de quien solo administra: botón central de la barra.) */}
          <button type="button" onClick={() => ir('ara')} className="flex min-h-16 items-center gap-3 rounded-2xl border border-linha bg-superficie p-3 text-left font-bold hover:border-tinta/30">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-marca-clar text-white"><ClipboardCheck size={20} aria-hidden /></span> Passar lista
          </button>
          <button type="button" onClick={() => ir('mes')} className="flex min-h-16 items-center gap-3 rounded-2xl border border-linha bg-superficie p-3 text-left font-bold hover:border-tinta/30">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-bosc text-white"><CalendarDays size={20} aria-hidden /></span> Es mies classes
          </button>
        </div>
      )}

      {/* Lo más urgente, en la tarjeta oscura. */}
      <TarjetaFosca etiqueta="Çò mès urgent">
        <Rotulo claro icono={urgente ? AlarmClock : CircleCheck}>{urgente ? 'Çò mès urgent' : 'Tot en orde'}</Rotulo>
        {urgente ? <>
          <h3 className="mt-2 text-xl font-bold leading-tight tracking-tight sm:text-2xl">{urgente.titulo(urgente.n)}</h3>
          {urgente.detalle && <p className="mt-1.5 truncate text-sm text-white/80">{urgente.detalle}{urgente.n > 1 ? ` · e ${urgente.n - 1} mès` : ''}</p>}
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <p className="flex min-w-0 flex-wrap gap-1.5">
              {otros.map(b => (
                <button key={b.id} type="button" onClick={() => irABloque(b.id)} className="inline-flex min-h-8 items-center gap-1 rounded-full bg-white/15 px-2.5 text-xs font-semibold hover:bg-white/25">
                  <b>{b.n}</b> {b.corto}
                </button>
              ))}
            </p>
            <button type="button" onClick={() => irABloque(urgente.id)} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-marca px-4 text-sm font-bold text-white hover:bg-marca-fosc">
              Revisar ara <ChevronRight size={16} aria-hidden />
            </button>
          </div>
        </> : <p className="mt-2 text-lg font-bold">Non i a arren pendent de validar, aprovar ne crubar.</p>}
      </TarjetaFosca>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Estadistica icono={Users} titulo="Deute" valor={t.familias.length} nota="familhes" pie={t.familias.length ? euros(deuda) : 'Tot crubat'}
          tono={t.familias.length ? 'error' : 'ok'} onClick={() => ir('familhes', { filtro: 'deute' })} />
        <Estadistica icono={CalendarDays} titulo={MESES[Number(mes.slice(5, 7)) - 1]} valor={rs.reduce((n, r) => n + r.sesiones, 0)}
          nota={<>sessions<span className="hidden sm:inline"> · {horasTxt(rs.reduce((n, r) => n + r.minutos, 0))}{anulladas ? ` · ${anulladas} anullades` : ''}</span></>}
          pie={euros(rs.reduce((n, r) => n + r.total, 0))} onClick={() => ir('informes')} />
        <Estadistica icono={Wallet} titulo="Pagaments" valor={porPagar} nota={<>per revisar<span className="hidden sm:inline"> o pagar</span></>}
          pie={porPagar ? 'Obrir' : 'Tot pagat'} tono={porPagar ? 'avis' : 'ok'} onClick={() => ir('pagaments')} />
      </div>

      {imparte && (
        <div className="space-y-3">
          <h3 className="px-1 text-[13px] font-semibold uppercase tracking-wide text-suau">Es mies classes d’aué · {yo.nombre.split(' ')[0]}</h3>
          <ConPantalla p={{ p: 'ara' }} compacto><BloqueAra compacto /></ConPantalla>
        </div>
      )}

      {t.substituciones.length > 0 && (
        <Seccion id="t-subs" titulo="Substitucions per validar" n={t.substituciones.length}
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
        <Seccion id="t-extres" titulo="Classes extra per aprovar" n={t.extras.length}>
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
        <Seccion id="t-pagaments" titulo="Pagaments des monitors" n={t.liquidaciones.length}>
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
                    <span className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-bosc-suau px-3 text-sm font-bold text-bosc">Obrir <ChevronRight size={15} aria-hidden /></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Seccion>
      )}

      {t.familias.length > 0 && (
        <Seccion id="t-deute" titulo="Familhes damb deute" n={t.familias.length}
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
        <Seccion id="t-proves" titulo="Alumnes a pròva" n={t.pruebas.length}>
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
        <Seccion id="t-listes" titulo="Listes d’aué sense passar" n={t.listasHoy.length}>
          <ul className="divide-y divide-linha">
            {t.listasHoy.map(x => (
              <li key={x.id}>
                <button onClick={() => abrirLista(x.id)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fons">
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-fons text-sm font-bold ring-1 ring-linha">{x.inicio}</span>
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
        <Seccion id="t-config" titulo="Configuracion de revisar" n={t.configuracion.length}>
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
        <button onClick={() => ir('calendari')} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-linha bg-superficie px-4 py-2 text-left text-sm hover:bg-fons">
          <CalendarRange size={18} className="shrink-0 text-avis" aria-hidden />
          <span className="min-w-0 flex-1"><b>Calendari escolar de {estado.temporada.nombre}</b>: puja-lo e marca es dies non lectius.</span>
          <ChevronRight size={16} className="shrink-0 text-suau" aria-hidden />
        </button>
      )}

      {crubar && <HojaCrubar alumnoId={crubar} cerrar={() => setCrubar(null)} />}
    </div>
  );
}
