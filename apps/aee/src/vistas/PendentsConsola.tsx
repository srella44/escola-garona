import { useState, type ReactNode } from 'react';
import {
  CalendarDays, CalendarRange, Check, ChevronDown, ChevronRight, CircleCheckBig, ClipboardList, Folder, FolderOpen, HandCoins, PiggyBank, Settings2,
  UserPlus, UserRoundCog, Users, Wallet, X, CalendarPlus, type LucideIcon,
} from 'lucide-react';
import { ConPantalla, useCerrarSiDesaparece, useDatos } from '../datos';
import {
  MESES, estadoPase, euros, fechaTxt, frecuenciasDisponibles, horasTxt, mesDe, mesTxt, nombreActividad, nombreMonitor, resumenesMes, tareasAdmin,
} from '@garona/reglas-aee';
import { useNav } from '../App';
import { Avatar, Boton, Etiqueta, Tesela, TXT_LIQ } from '../ui';
import { ChipFecha } from './comun';
import { HojaCrubar } from './VistaFamilias';
import { COLOR_CONSOLA, GRUPOS_CONSOLA } from '../menu';
import { varCss } from '../util';

/**
 * Lo de la administración en la página de la Consòla (ADR 0020; antes, en el inicio): la carpeta plegable
 * «Pendents dera consòla» con las tareas de la administración agrupadas como la Consòla (cada tipo UNA vez;
 * tocar una abre su lista con las acciones rápidas o lleva a su pantalla) y las cifras de la AEE en teselas
 * (alumnado inscrito, por cobrar, cobrado y clases del mes). «Inici» queda para lo de monitor.
 */
export function ResumConsola() {
  return <ConPantalla p={{ p: 'inici' }} compacto><ResumConsolaIn /></ConPantalla>;
}

/** Carpeta abierta o cerrada, recordada en este aparato (por defecto, cerrada). Nada personal. */
const CLAU_PENDENTS = 'aee-consola-pendents';
const pendentsGuardado = (): boolean => { try { return localStorage.getItem(CLAU_PENDENTS) === 'obert'; } catch { return false; } };
const guardarPendents = (v: boolean) => { try { localStorage.setItem(CLAU_PENDENTS, v ? 'obert' : 'barrat'); } catch { /* sin almacenamiento: no se recuerda */ } };

interface Tarea {
  id: string; icono: LucideIcon; titulo: string; detalle?: string;
  /** Grupo de la Consòla en el que sale (`GRUPOS_CONSOLA`) y lo que dice en el resumen de la carpeta cerrada. */
  grupo: 'familhes' | 'classes' | 'temporada'; resumen: string;
  /** Lista con acciones rápidas (se despliega bajo la fila) o, si no hay, a dónde lleva la fila. */
  panel?: ReactNode; etiqueta?: string; ir?: () => void;
}

const pl = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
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

function ResumConsolaIn() {
  const { estado, ahora, hacer, extra } = useDatos();
  const { ir, abrirLista } = useNav();
  const t = tareasAdmin(estado, ahora);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [crubar, setCrubar] = useState<string | null>(null);
  const [obert, setObert] = useState(pendentsGuardado);
  const mes = mesDe(ahora.fecha);
  const rs = resumenesMes(estado, mes);
  const deuda = t.familias.reduce((n, f) => n + f.pendiente, 0);
  const archivadas = t.familias.filter(f => f.alumno.archivado).length;
  const familias = pl(t.familias.length, 'familha', 'familhes') + (archivadas ? ` (${pl(archivadas, 'archivada', 'archivades')})` : '');
  // Todas las de hoy (también las propias de quien da clases: en la cara de la Consòla no se ve «Inici»).
  const listasHoy = t.listasHoy;
  const liqPend = (l: (typeof t.liquidaciones)[number]) => l.porEstado.Enviada.length + l.porEstado.Revisada.length + (l.mes < mes ? l.porEstado.Borrador.length : 0);
  const nPagos = t.liquidaciones.reduce((n, l) => n + liqPend(l), 0);
  const alumno = (id: string) => estado.alumnos.find(a => a.id === id);

  const tareas: (Tarea | false)[] = [
    t.substituciones.length > 0 && {
      id: 'subs', grupo: 'classes', resumen: `${pl(t.substituciones.length, 'substitucion', 'substitucions')} per validar`, icono: UserRoundCog, etiqueta: 'Substitucions per validar',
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
      id: 'proves', grupo: 'familhes', resumen: t.pruebas.length ? `${pl(t.pruebas.length, 'alumne', 'alumnes')} a pròva` : pl(t.pruebasRevisadas.length, 'pròva revisada', 'pròves revisades'), icono: UserPlus, etiqueta: 'Alumnes a pròva',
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
      id: 'extres', grupo: 'classes', resumen: pl(t.extras.length, 'classa extra', 'classes extra'), icono: CalendarPlus, etiqueta: 'Classes extra per aprovar',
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
      id: 'pagaments', grupo: 'classes', resumen: pl(nPagos, 'pagament', 'pagaments'), icono: Wallet, etiqueta: 'Pagaments des monitors',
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
      id: 'deute', grupo: 'familhes', resumen: `${euros(deuda)} per crubar`, icono: HandCoins, etiqueta: 'Familhes damb deute',
      titulo: `Crubar ${familias} · ${euros(deuda)}`,
      detalle: enLinea(t.familias.map(f => f.alumno.nombre)),
      panel: (
        <>
          <ul className="divide-y divide-linha">
            {t.familias.slice(0, 5).map(({ alumno: a, pendiente }) => (
              <li key={a.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
                <button className="min-h-12 min-w-0 flex-1 text-left" onClick={() => ir('familhes', { alumnoId: a.id })}>
                  <span className="block font-semibold [overflow-wrap:anywhere]">{a.nombre}</span>
                  <span className="block text-xs text-suau">{a.clase} · <b className="text-tinta">{euros(pendiente)}</b>{a.archivado && ' · archivat'}</span>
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
      id: 'listes', grupo: 'classes', resumen: `${pl(listasHoy.length, 'lista', 'listes')} d’aué`, icono: ClipboardList, etiqueta: 'Listes d’aué per acabar',
      titulo: listasHoy.length === 1 ? '1 lista d’aué per acabar' : `${listasHoy.length} listes d’aué per acabar`,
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
                  {estadoPase(estado, x, ahora) === 'Lista parciau' && <span className="block text-xs font-bold text-avis">Lista parciau</span>}
                </span>
                <ChevronRight size={16} className="shrink-0 text-suau" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ),
    },
    t.configuracion.length > 0 && {
      id: 'config', grupo: 'classes', resumen: pl(t.configuracion.length, 'configuracion', 'configuracions'), icono: Settings2, etiqueta: 'Configuracion per acabar',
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
      id: 'calendari', grupo: 'temporada', resumen: 'calendari escolar', icono: CalendarRange, titulo: 'Pujar eth calendari escolar',
      detalle: 'Es dies non lectius dera temporada', ir: () => ir('calendari'),
    },
  ];
  const lista = tareas.filter((x): x is Tarea => !!x);
  // Tarea resuelta (su fila desaparece al refrescar): no se queda «abierta» para cuando vuelva a salir.
  useCerrarSiDesaparece(!!abierta, lista.some(x => x.id === abierta), () => setAbierta(null));
  const sesiones = rs.reduce((n, r) => n + r.sesiones, 0);

  const crubado = estado.cobros.filter(c => !c.anulado && c.fecha.startsWith(mes)).reduce((n, c) => n + c.importe, 0);
  const cifras = extra.cifras as { alumnes: number; inscripcions: number } | undefined;
  const nombreMes = MESES[Number(mes.slice(5, 7)) - 1];
  const alternar = () => { setObert(!obert); guardarPendents(!obert); };
  const Carpeta = obert ? FolderOpen : Folder;
  // Por grupos de la Consòla (y, dentro, en orden de urgencia).
  const grupos = GRUPOS_CONSOLA.map(g => ({ g, tareas: lista.filter(x => x.grupo === g.id) })).filter(x => x.tareas.length);

  const fila = (x: Tarea) => {
    const abierto = abierta === x.id;
    return (
      <li key={x.id} className="overflow-hidden rounded-3xl border-2 border-linha bg-superficie">
        <button type="button" onClick={() => (x.panel ? setAbierta(abierto ? null : x.id) : x.ir?.())}
          aria-expanded={x.panel ? abierto : undefined} aria-controls={x.panel ? `tarea-${x.id}` : undefined}
          className={`flex min-h-16 w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-fons ${abierto ? 'bg-fons' : ''}`}>
          <span className="fons-g grid size-10 shrink-0 place-items-center rounded-2xl"><x.icono size={19} aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <b className="block text-[15px] font-extrabold leading-snug">{x.titulo}</b>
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
  };

  /*
   * «Pendents dera consòla»: una CARPETA plegable (como Scenaris, ADR 0019), cerrada por defecto: una línea con el
   * total y el resumen; abierta, las tareas por grupos de la Consòla. Abierta o cerrada se recuerda en el aparato.
   */
  const carpeta = lista.length ? (
    <section aria-labelledby="pendents-consola" data-testid="pendents-consola" style={varCss('--g', COLOR_CONSOLA)}
      className="rounded-3xl border-2 border-lila/25 bg-lila-suau/60">
      <h2 id="pendents-consola">
        <button type="button" onClick={alternar} aria-expanded={obert} aria-controls="pendents-consola-lista"
          className="flex min-h-16 w-full items-center gap-3 rounded-3xl px-3 py-2 text-left">
          <span aria-hidden className="fons-g inclinat-e grid size-11 shrink-0 place-items-center rounded-2xl"><Carpeta size={22} /></span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-[17px] font-black">
              Pendents dera consòla
              <span className="rounded-full bg-lila px-2 py-0.5 text-xs font-black text-white" data-testid="pendents-consola-total" aria-label={pl(lista.length, 'pendent', 'pendents')}>{lista.length}</span>
            </span>
            <span className="block truncate text-sm font-semibold leading-snug text-suau" data-testid="pendents-consola-resum">{lista.map(x => x.resumen).join(' · ')}</span>
          </span>
          <ChevronDown size={20} aria-hidden className={`shrink-0 text-suau transition motion-reduce:transition-none ${obert ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      {obert && (
        <div id="pendents-consola-lista" className="space-y-3 px-3 pb-3" data-testid="per-her">
          {grupos.map(({ g, tareas: ts }) => (
            <div key={g.id} style={varCss('--g', g.color)}>
              <h3 className="tinta-g mb-1.5 flex items-center gap-1.5 px-1 text-xs font-extrabold uppercase tracking-wider"><g.icono size={14} aria-hidden />{g.t} <span className="text-suau">· {ts.length}</span></h3>
              <ul className="space-y-2" aria-label={g.t}>{ts.map(fila)}</ul>
            </div>
          ))}
        </div>
      )}
    </section>
  ) : (
    <p data-testid="pendents-consola" className="flex min-h-14 items-center gap-2 rounded-3xl border-2 border-dashed border-linha px-4 py-3 font-bold text-ok">
      <CircleCheckBig size={19} aria-hidden /> Pendents dera consòla: tot en orde ✓
    </p>
  );

  // Cifras de la AEE: cada tesela lleva a su pantalla de la Consòla.
  const teselas = (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="cifres">
      {cifras && <Tesela icono={Users} color="#18654c" titulo="Alumnes inscrits" valor={cifras.alumnes} nota={pl(cifras.inscripcions, 'inscripcion', 'inscripcions')} onClick={() => ir('familhes')} />}
      <Tesela icono={HandCoins} color="#9a5a00" titulo="Per crubar" valor={euros(deuda)} tono={deuda ? 'avis' : 'ok'}
        nota={deuda ? familias : 'Cap familha damb deute'} onClick={() => ir('familhes', { filtro: 'deute' })} />
      <Tesela icono={PiggyBank} color="#0f7c86" titulo={`Crubat en ${nombreMes}`} valor={euros(crubado)} nota="Crubaments deth mes" onClick={() => ir('informes')} />
      <Tesela icono={CalendarDays} color="#2f5fb3" titulo={`Classes de ${nombreMes}`} valor={sesiones}
        nota={`${euros(rs.reduce((n, r) => n + r.total, 0))} monitors · Informes`} onClick={() => ir('informes')} />
    </div>
  );

  return (
    <div className="space-y-4">
      {carpeta}
      {teselas}
      {crubar && <HojaCrubar alumnoId={crubar} cerrar={() => setCrubar(null)} />}
    </div>
  );
}
