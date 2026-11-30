import { useState, type ReactNode } from 'react';
import {
  CalendarRange, Check, ChevronDown, ChevronRight, ClipboardList, HandCoins, Settings2, UserPlus, UserRoundCog, Wallet, X, CalendarPlus, type LucideIcon,
} from 'lucide-react';
import { ConPantalla, useDatos } from '../datos';
import {
  MESES, euros, fechaTxt, frecuenciasDisponibles, horasTxt, mesDe, mesTxt, nombreActividad, nombreMonitor, resumenesMes, tareasAdmin,
} from '@garona/reglas-aee';
import { useNav } from '../App';
import { Avatar, Boton, Etiqueta, Saludo, TXT_LIQ } from '../ui';
import { MiClaseAdmin } from './Ara';
import { ChipFecha } from './comun';
import { HojaCrubar } from './VistaFamilias';

/**
 * Inicio de la administración: «Per hèr», una fila por tipo de tarea (cada una UNA vez, con su
 * cifra). Tocar la fila abre su lista con las acciones rápidas (validar, aprobar, cobrar…) o lleva
 * a su pantalla. Debajo, una sola línea con las cifras del mes (a «Informes»). Nada se repite.
 * Quien además da clases ve primero su clase de hoy (si la tiene) y, otros días, la próxima.
 */
export function InicioAdmin() {
  return <ConPantalla p={{ p: 'inici' }}><InicioAdminIn /></ConPantalla>;
}

interface Tarea {
  id: string; icono: LucideIcon; titulo: string; detalle?: string;
  /** Lista con acciones rápidas (se despliega bajo la fila) o, si no hay, a dónde lleva la fila. */
  panel?: ReactNode; etiqueta?: string; ir?: () => void;
}

const pl = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
/** Filas de «Per hèr» visibles antes de «Veir totes». */
const VISIBLES = 4;
/** Nombre corto de una actividad («Psicomotricitat · dijaus» → «Psicomotricitat»). */
const corto = (n: string) => n.split(' · ')[0];
const nom = (n: string) => n.split(' ')[0];
/**
 * Nombres en una sola línea corta: los que caben en `max` letras y «e N mès»
 * («Escacs, Psicomotricitat e 2 mès»). Los nombres no se repiten.
 */
function enLinea(xs: string[], max = 30): string {
  const u = [...new Set(xs)];
  const dentro: string[] = [];
  for (const x of u) {
    if (dentro.length && [...dentro, x].join(', ').length > max) break;
    dentro.push(x);
  }
  // Lo que queda fuera se cuenta en elementos (no en nombres distintos): «4 classes: Escacs e 3 mès».
  const resto = xs.filter(x => !dentro.includes(x)).length;
  if (resto) return `${dentro.join(', ')} e ${resto} mès`;
  return dentro.length > 1 ? `${dentro.slice(0, -1).join(', ')} e ${dentro.at(-1)}` : (dentro[0] ?? '');
}

/** «octobre e noveme 2026» (o con los años si cambian). */
function mesesEnLinea(ms: string[]): string {
  if (ms.length === 1) return mesTxt(ms[0]);
  const anys = new Set(ms.map(m => m.slice(0, 4)));
  if (anys.size > 1) return ms.map(mesTxt).join(' e ');
  const nombres = ms.map(m => MESES[Number(m.slice(5, 7)) - 1]);
  return `${nombres.slice(0, -1).join(', ')} e ${nombres.at(-1)} ${ms[0].slice(0, 4)}`;
}

function InicioAdminIn() {
  const { estado, ahora, hacer, extra } = useDatos();
  const { ir, imparte, abrirLista, yo } = useNav();
  const t = tareasAdmin(estado, ahora);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [crubar, setCrubar] = useState<string | null>(null);
  const [totes, setTotes] = useState(false);
  const mes = mesDe(ahora.fecha);
  const rs = resumenesMes(estado, mes);
  const deuda = t.familias.reduce((n, f) => n + f.pendiente, 0);
  // Quien da clases ve su propia lista en su tarjeta: aquí, solo las de los demás.
  const listasHoy = imparte ? t.listasHoy.filter(x => x.monitorId !== yo.id) : t.listasHoy;
  const liqPend = (l: (typeof t.liquidaciones)[number]) => l.porEstado.Enviada.length + l.porEstado.Revisada.length + (l.mes < mes ? l.porEstado.Borrador.length : 0);
  const nPagos = t.liquidaciones.reduce((n, l) => n + liqPend(l), 0);
  const alumno = (id: string) => estado.alumnos.find(a => a.id === id);

  const tareas: (Tarea | false)[] = [
    t.substituciones.length > 0 && {
      id: 'subs', icono: UserRoundCog, etiqueta: 'Substitucions per validar',
      titulo: `Validar ${pl(t.substituciones.length, 'substitucion', 'substitucions')}`,
      detalle: t.substituciones.length === 1
        ? `${nom(nombreMonitor(estado, t.substituciones[0].monitorId))} per ${nom(nombreMonitor(estado, t.substituciones[0].titularId))} · ${corto(nombreActividad(estado, t.substituciones[0].actividadId))}`
        : enLinea(t.substituciones.map(x => corto(nombreActividad(estado, x.actividadId)))),
      panel: (
        <>
          <ul className="divide-y divide-linha">
            {t.substituciones.map(x => (
              <li key={x.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
                <ChipFecha fecha={x.fecha} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{nombreActividad(estado, x.actividadId)}</span>
                  <span className="block text-xs text-suau"><b className="text-tinta">{nombreMonitor(estado, x.monitorId)}</b> per {nombreMonitor(estado, x.titularId)} · {x.inicio}–{x.fin}</span>
                </span>
                <Boton className="shrink-0 px-3" onClick={() => hacer({ t: 'validar', ids: [x.id] }, { texto: 'Substitucion validada: ara se pague ath substitut.' })}>Validar</Boton>
              </li>
            ))}
          </ul>
          {t.substituciones.length > 1 && (
            <div className="border-t border-linha px-4 py-2.5">
              <Boton variante="secundario" className="w-full" onClick={() => hacer({ t: 'validar', ids: t.substituciones.map(x => x.id) })}><Check size={16} /> Validar totes</Boton>
            </div>
          )}
        </>
      ),
    },
    (t.pruebas.length > 0 || t.pruebasRevisadas.length > 0) && {
      id: 'proves', icono: UserPlus, etiqueta: 'Alumnes a pròva',
      // Las pendientes son la tarea; las revisadas (ya vistas, esperan a la familia) van debajo, sin contar.
      titulo: t.pruebas.length
        ? `Respondre ${pl(t.pruebas.length, 'alumne', 'alumnes')} a pròva`
        : `${pl(t.pruebasRevisadas.length, 'pròva revisada', 'pròves revisades')} en espèra`,
      detalle: t.pruebas.length === 1
        ? `${alumno(t.pruebas[0].alumnoId)?.nombre ?? ''} · ${corto(nombreActividad(estado, t.pruebas[0].actividadId))}`
        : t.pruebas.length ? enLinea(t.pruebas.map(p => alumno(p.alumnoId)?.nombre ?? ''))
          : enLinea(t.pruebasRevisadas.map(p => alumno(p.alumnoId)?.nombre ?? '')),
      panel: (
        <>
          <ul className="divide-y divide-linha">
            {[...t.pruebas, ...t.pruebasRevisadas].map(p => {
              const a = alumno(p.alumnoId);
              const frec = frecuenciasDisponibles(estado, p.actividadId)[0];
              const inicio = `${p.fecha.slice(0, 7)}-01` < estado.temporada.inicio ? estado.temporada.inicio : `${p.fecha.slice(0, 7)}-01`;
              const revisada = p.estado === 'Revisat';
              return (
                <li key={p.id} data-prova={p.id} className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:grid-cols-[auto_1fr_auto]">
                  <Avatar nombre={a?.nombre ?? '?'} tono="marca" />
                  <span className="min-w-0">
                    <span className="block font-semibold">{a?.nombre} <span className="font-normal text-suau">· {a?.clase}</span>{revisada && <> <Etiqueta tono="info">Revisada</Etiqueta></>}</span>
                    <span className="block text-xs text-suau">{nombreActividad(estado, p.actividadId)} · {fechaTxt(p.fecha)} · avís de {nombreMonitor(estado, p.monitorId)}</span>
                  </span>
                  <span className="col-start-2 flex flex-wrap gap-1.5 sm:col-start-3">
                    {!revisada && <Boton variante="secundario" className="px-3" aria-label={`Marcar revisada era pròva de ${a?.nombre ?? ''}`} onClick={() => hacer({ t: 'revisarPrueba', id: p.id, decisio: 'Revisat' }, { texto: 'Pròva revisada: demore en espèra dera familha.' })}>Revisat</Boton>}
                    <Boton variante="secundario" className="px-3" onClick={() => hacer({ t: 'revisarPrueba', id: p.id, decisio: 'Descartat' }, { texto: 'Pròva descartada.' })}>Descartar</Boton>
                    <Boton className="px-3" disabled={!frec} onClick={() => hacer({ t: 'revisarPrueba', id: p.id, decisio: 'Inscrit', inscripcio: { alumnoId: p.alumnoId, actividadId: p.actividadId, frecuencia: frec, inicio, exento: false, motivo: '' } }, { texto: 'Inscrit definitivament.' })}>Inscriuer</Boton>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-linha px-4 py-2 text-xs text-suau">«Revisat»: ja l’as vista e demores era respòsta dera familha. Inscriuer o descartar quan se sabe.</p>
        </>
      ),
    },
    t.extras.length > 0 && {
      id: 'extres', icono: CalendarPlus, etiqueta: 'Classes extra per aprovar',
      titulo: `Aprovar ${pl(t.extras.length, 'classa extra', 'classes extra')}`,
      detalle: t.extras.length === 1
        ? `${nom(nombreMonitor(estado, t.extras[0].monitorId))} · ${corto(nombreActividad(estado, t.extras[0].actividadId))} · ${t.extras[0].tipo}`
        : enLinea(t.extras.map(x => corto(nombreActividad(estado, x.actividadId)))),
      panel: (
        <ul className="divide-y divide-linha">
          {t.extras.map(x => (
            <li key={x.id} className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:grid-cols-[auto_1fr_auto]">
              <ChipFecha fecha={x.fecha} />
              <span className="min-w-0">
                <span className="block font-semibold">{nombreActividad(estado, x.actividadId)} · {x.tipo}</span>
                <span className="block text-xs text-suau"><b className="text-tinta">{nombreMonitor(estado, x.monitorId)}</b> · {x.inicio}–{x.fin} · {horasTxt(x.minutos)}{x.detalle ? ` · «${x.detalle}»` : ''}</span>
              </span>
              <span className="col-start-2 flex gap-1.5 sm:col-start-3">
                <Boton variante="secundario" className="px-3" aria-label={`Refusar ${nombreActividad(estado, x.actividadId)} ${x.fecha}`} onClick={() => hacer({ t: 'resolverExtras', ids: [x.id], aprovar: false }, { texto: 'Classa extra refusada: non se pague.' })}><X size={16} /> Refusar</Boton>
                <Boton className="px-3" onClick={() => hacer({ t: 'resolverExtras', ids: [x.id], aprovar: true }, { texto: 'Classa extra aprovada.' })}><Check size={16} /> Aprovar</Boton>
              </span>
            </li>
          ))}
        </ul>
      ),
    },
    nPagos > 0 && {
      id: 'pagaments', icono: Wallet, etiqueta: 'Pagaments des monitors',
      titulo: `Revisar ${pl(nPagos, 'pagament', 'pagaments')}`,
      detalle: `Monitors · ${mesesEnLinea(t.liquidaciones.map(l => l.mes))}`,
      ...(t.liquidaciones.length === 1
        ? { ir: () => ir('pagaments', { mes: t.liquidaciones[0].mes }) }
        : {
          panel: (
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
                      <ChevronRight size={16} className="shrink-0 text-suau" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          ),
        }),
    },
    t.familias.length > 0 && {
      id: 'deute', icono: HandCoins, etiqueta: 'Familhes damb deute',
      titulo: `Crubar ${pl(t.familias.length, 'familha', 'familhes')} · ${euros(deuda)}`,
      detalle: enLinea(t.familias.map(f => f.alumno.nombre)),
      panel: (
        <>
          <ul className="divide-y divide-linha">
            {t.familias.slice(0, 5).map(({ alumno: a, pendiente }) => (
              <li key={a.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
                <button className="min-h-12 min-w-0 flex-1 text-left" onClick={() => ir('familhes', { alumnoId: a.id })}>
                  <span className="block font-semibold">{a.nombre}</span>
                  <span className="block text-xs text-suau">{a.clase} · <b className="text-tinta">{euros(pendiente)}</b></span>
                </button>
                <Boton className="shrink-0 px-3" onClick={() => setCrubar(a.id)}>Crubar</Boton>
              </li>
            ))}
          </ul>
          <button className="flex min-h-12 w-full items-center justify-center gap-1 border-t border-linha text-sm font-semibold text-bosc hover:bg-fons" onClick={() => ir('familhes', { filtro: 'deute' })}>
            Veir totes es familhes damb deute <ChevronRight size={15} aria-hidden />
          </button>
        </>
      ),
    },
    listasHoy.length > 0 && {
      id: 'listes', icono: ClipboardList, etiqueta: 'Listes d’aué sense passar',
      titulo: listasHoy.length === 1 ? '1 lista d’aué sense passar' : `${listasHoy.length} listes d’aué sense passar`,
      detalle: listasHoy.length === 1
        ? `${corto(nombreActividad(estado, listasHoy[0].actividadId))} · ${nombreMonitor(estado, listasHoy[0].monitorId)}`
        : `${pl(listasHoy.length, 'classa', 'classes')}: ${enLinea(listasHoy.map(x => corto(nombreActividad(estado, x.actividadId))), 24)}`,
      panel: (
        <ul className="divide-y divide-linha">
          {listasHoy.map(x => (
            <li key={x.id}>
              <button onClick={() => abrirLista(x.id)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fons">
                <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-fons text-sm font-bold ring-1 ring-linha">{x.inicio}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{nombreActividad(estado, x.actividadId)}</span>
                  <span className="block text-xs text-suau">{nombreMonitor(estado, x.monitorId)}{x.fin > ahora.hora ? ' · en cors' : ' · acabada'}</span>
                </span>
                <ChevronRight size={16} className="shrink-0 text-suau" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ),
    },
    t.configuracion.length > 0 && {
      id: 'config', icono: Settings2, etiqueta: 'Configuracion per acabar',
      titulo: `${pl(t.configuracion.length, 'configuracion', 'configuracions')} per acabar`,
      detalle: t.configuracion.length === 1 ? t.configuracion[0].replace(/\.$/, '') : enLinea(t.configuracion.map(c => c.split(':')[0])),
      panel: (
        <ul className="divide-y divide-linha text-sm">
          {t.configuracion.map(c => (
            <li key={c}>
              <button onClick={() => ir(c.includes('tarifa per ora') ? 'monitors' : 'activitats')} className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fons">
                <span className="min-w-0 flex-1">{c}</span>
                <ChevronRight size={16} className="shrink-0 text-suau" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ),
    },
    extra.calendariPendent === true && {
      id: 'calendari', icono: CalendarRange, titulo: 'Pujar eth calendari escolar',
      detalle: 'Es dies non lectius dera temporada', ir: () => ir('calendari'),
    },
  ];
  const lista = tareas.filter((x): x is Tarea => !!x);
  // Las 4 más importantes (en este orden); el resto, tras «Veir totes (N)».
  const vistas = totes ? lista : lista.slice(0, VISIBLES);
  const sesiones = rs.reduce((n, r) => n + r.sesiones, 0);

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <Saludo titulo={`Bon dia, ${yo.nombre.split(' ')[0]}`} sub={`${fechaTxt(ahora.fecha)} · ${ahora.hora}`} />

      {/* Quien también da clases: los días con clase, su clase va primero. */}
      {imparte && <ConPantalla p={{ p: 'ara' }} compacto><MiClaseAdmin cuando="clase" /></ConPantalla>}

      <section aria-labelledby="per-her" className="space-y-1">
        <h2 id="per-her" className="rotul-seccio flex min-h-10 items-center px-1">Per hèr</h2>
        <ul className="divide-y divide-linha overflow-hidden rounded-2xl border border-linha bg-superficie" data-testid="per-her">
          {vistas.map(x => {
            const abierto = abierta === x.id;
            return (
              <li key={x.id}>
                <button type="button" onClick={() => (x.panel ? setAbierta(abierto ? null : x.id) : x.ir?.())}
                  aria-expanded={x.panel ? abierto : undefined} aria-controls={x.panel ? `tarea-${x.id}` : undefined}
                  className={`flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-fons ${abierto ? 'bg-fons' : ''}`}>
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-bosc-suau text-bosc"><x.icono size={19} aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <b className="block text-[15px] leading-snug">{x.titulo}</b>
                    {x.detalle && <span className="mt-0.5 block truncate text-xs leading-snug text-suau">{x.detalle}</span>}
                  </span>
                  {x.panel
                    ? <ChevronDown size={18} aria-hidden className={`shrink-0 text-suau transition-transform motion-reduce:transition-none ${abierto ? 'rotate-180' : ''}`} />
                    : <ChevronRight size={18} aria-hidden className="shrink-0 text-suau" />}
                </button>
                {abierto && x.panel && (
                  <div id={`tarea-${x.id}`} role="region" aria-label={x.etiqueta} className="border-t border-linha bg-fons/50">{x.panel}</div>
                )}
              </li>
            );
          })}
          {lista.length > VISIBLES && (
            <li>
              <button type="button" onClick={() => setTotes(!totes)} aria-expanded={totes}
                className="flex min-h-12 w-full items-center justify-center gap-1 text-sm font-semibold text-bosc hover:bg-fons">
                {totes ? 'Veir mens' : `Veir totes (${lista.length})`}
                <ChevronDown size={16} aria-hidden className={`transition-transform motion-reduce:transition-none ${totes ? 'rotate-180' : ''}`} />
              </button>
            </li>
          )}
          {!lista.length && (
            <li className="flex min-h-14 items-center px-4 py-3 font-bold text-ok">Tot en orde ✓</li>
          )}
        </ul>
      </section>

      {/* Quien también da clases, los días sin clase: la próxima, en una línea. */}
      {imparte && <ConPantalla p={{ p: 'ara' }} compacto><MiClaseAdmin cuando="sin-clase" /></ConPantalla>}

      {/* Las cifras del mes en una sola línea (el detalle, en «Informes»). */}
      <button type="button" onClick={() => ir('informes')} className="flex min-h-12 w-full items-center gap-2 rounded-2xl border border-linha bg-superficie px-4 py-2.5 text-left text-sm hover:bg-fons">
        <span className="min-w-0 flex-1"><b className="capitalize">{MESES[Number(mes.slice(5, 7)) - 1]}</b><span className="text-suau"> · {pl(sesiones, 'session', 'sessions')} · {euros(rs.reduce((n, r) => n + r.total, 0))}</span></span>
        <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-bosc">Informes <ChevronRight size={15} aria-hidden /></span>
      </button>

      {crubar && <HojaCrubar alumnoId={crubar} cerrar={() => setCrubar(null)} />}
    </div>
  );
}
