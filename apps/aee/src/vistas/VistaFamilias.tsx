import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Download, FileUp, Plus, SlidersHorizontal } from 'lucide-react';
import {
  PACK_ID, agruparPorClase, alumno, compararClases, SIN_CLASE_TXT, euros, nombreActividad, normalizar, resumenCobros, conceptosPendientes, deudasVencidas, type Metodo,
} from '@garona/reglas-aee';
import { ConPantalla, hoyInicial, idPeticion, useCerrarSiDesaparece, useDatos, useRetardado } from '../datos';
import { fuente } from '../fuente';
import { useNav } from '../App';
import { Avatar, Boton, Buscador, Cabecera, Campo, Lista, MenuMas, Modal, Segmentado, Selector, Vacio } from '../ui';
import { HojaImportar, primerDiaMesSiguiente } from './Importar';
import { FichaAlumno, NuevoAlumno } from './VistaAlumnado';
import { VistaInscripciones } from './VistaInscripciones';

type Filtro = 'toti' | 'deute' | 'socis' | 'archivadi';

/**
 * Familias: una sola lista buscable (antes «Alumnat» y «Crubaments» por separado)
 * con el saldo vencido de cada una y «Crubar» en la misma fila. La ficha, al tocar.
 */
export function VistaFamilias() {
  const { params } = useNav();
  const [pestana, setPestana] = useState<'familhes' | 'inscripcions'>('familhes');
  const [ficha, setFicha] = useState<string | null>(params.alumnoId ?? null);
  const [filtro, setFiltro] = useState<Filtro>(params.filtro === 'deute' ? 'deute' : 'toti');
  const [texto, setTexto] = useState('');
  const [pagina, setPagina] = useState(0);
  const [nuevo, setNuevo] = useState(false);
  const [nueva, setNueva] = useState(false);
  const [importar, setImportar] = useState(false);
  // Temporada anterior elegida (solo lectura); null = la activa.
  const [temporadaId, setTemporadaId] = useState<string | null>(null);
  const q = useRetardado(texto.trim());
  // La ficha se abre ENCIMA de la lista, que sigue montada (oculta): al volver, la lista está como se dejó
  // (búsqueda, filtros, grupos y fila abiertos, pestaña y desplazamiento), con los datos ya refrescados.
  const scrollLista = useRef<number | null>(null);
  const abrirFicha = (id: string) => {
    if (!ficha) scrollLista.current = window.scrollY;
    setFicha(id);
    window.scrollTo({ top: 0 });
  };
  useLayoutEffect(() => {
    if (ficha || scrollLista.current === null) return;
    window.scrollTo({ top: scrollLista.current });
    scrollLista.current = null;
  }, [ficha]);
  const pasada = !!temporadaId;
  return (
    <>
    {ficha && <ConPantalla p={{ p: 'familha', id: ficha, ...(temporadaId ? { temporadaId } : {}) }}><FichaAlumno alumnoId={ficha} volver={() => setFicha(null)} /></ConPantalla>}
    <div className="mx-auto max-w-3xl space-y-3" hidden={!!ficha}>
      {/* La acción principal cambia con la pestaña: alumno nuevo o inscripción nueva (nada en una temporada anterior). */}
      <Cabecera titulo="Familhes" accion={pasada ? undefined : <>
        {pestana === 'familhes'
          ? <Boton className="px-3" onClick={() => setNuevo(true)}><Plus size={16} aria-hidden /> Alumne</Boton>
          : <Boton className="px-3" onClick={() => setNueva(true)}><Plus size={16} aria-hidden /> Inscripcion</Boton>}
        <MenuMas opciones={[{ t: 'Importar alumnes (Excel o CSV)', icono: FileUp, onClick: () => setImportar(true) }]} />
      </>} />
      {!pasada && <Segmentado etiqueta="Veir" ocultarEtiqueta valor={pestana} onCambio={setPestana} opciones={[{ v: 'familhes', t: 'Alumnes' }, { v: 'inscripcions', t: 'Inscripcions' }]} />}
      {pestana === 'inscripcions' && !pasada
        ? <ConPantalla p={{ p: 'inscripcions' }}><VistaInscripciones abrirFicha={abrirFicha} nueva={nueva} setNueva={setNueva} /></ConPantalla>
        : (
          // En la API la lista se filtra y pagina en el servidor (q, filtro, página); en la demo, aquí.
          <ConPantalla p={{ p: 'familhes', q: q || undefined, filtro: filtro === 'toti' ? undefined : filtro, pagina: pagina || undefined, ...(temporadaId ? { temporadaId } : {}) }} mantener>
            <ListaFamilias filtro={filtro} setFiltro={f => { setFiltro(f); setPagina(0); }} texto={texto} setTexto={t => { setTexto(t); setPagina(0); }}
              pagina={pagina} setPagina={setPagina} abrir={abrirFicha} temporadaId={temporadaId}
              setTemporadaId={t => { setTemporadaId(t); setPagina(0); if (t && filtro === 'archivadi') setFiltro('toti'); }} />
          </ConPantalla>
        )}
      {nuevo && <NuevoAlumno cerrar={() => setNuevo(false)} abrir={abrirFicha} />}
      {importar && <HojaImportar primerDia={primerDiaMesSiguiente(hoyInicial())} cerrar={() => setImportar(false)} />}
    </div>
    </>
  );
}

interface Paginacion { total: number; mas: boolean; porPagina: number }

/** «Pack de psicomotricitat (dus dies)» → «Pack psicomotricitat»; «Psicomotricitat · deluns» → «Psicomotricitat». */
const actCorta = (n: string) => n.split(' ·')[0].replace(/^Pack de /, 'Pack ').replace(/ \(.*\)$/, '');

/** Grupos abiertos o cerrados a mano, con la búsqueda y los filtros a los que se refieren. */
interface Plegado { clave: string; m: Record<string, boolean> }

function ListaFamilias({ filtro, setFiltro, texto, setTexto, pagina, setPagina, abrir, temporadaId, setTemporadaId }: {
  filtro: Filtro; setFiltro: (f: Filtro) => void; texto: string; setTexto: (t: string) => void; pagina: number; setPagina: (n: number) => void; abrir: (id: string) => void;
  temporadaId: string | null; setTemporadaId: (id: string | null) => void;
}) {
  const { estado, ahora, extra } = useDatos();
  const [mas, setMas] = useState(false);
  const [abierta, setAbierta] = useState<string | null>(null);
  const pasada = !!temporadaId;
  // Temporadas anteriores (cerradas): se pueden consultar en solo lectura.
  const temporadas = (extra.temporades as { id: string; nombre: string }[] | undefined) ?? [];
  const [f, setF] = useState({ act: 'toti', grop: 'toti' });
  const [crubar, setCrubar] = useState<string | null>(null);
  const [plegado, setPlegado] = useState<Plegado>({ clave: '', m: {} });
  // Una familia abierta que ya no está (eliminada, o fuera de lo que manda el servidor): fila cerrada.
  useCerrarSiDesaparece(!!abierta, estado.alumnos.some(a => a.id === abierta), () => setAbierta(null));
  // API: solo la página que ha mandado el servidor (con sus totales); demo: todo el estado.
  const ids = extra.ids as string[] | undefined;
  // ~460 familias: deudas, socios y actividades con índices por alumno (una pasada), no una búsqueda por fila.
  const { filas, deudaArchivada } = useMemo(() => {
    const porId = new Map(estado.alumnos.map(a => [a.id, a]));
    const base = ids ? ids.map(id => porId.get(id)).filter((a): a is NonNullable<typeof a> => !!a) : estado.alumnos;
    const deudas = deudasVencidas(estado, ahora);
    const socios = new Set(estado.socios.filter(x => x.temporadaId === estado.temporada.id && x.socio).map(x => x.alumnoId));
    const acts = new Map<string, string[]>();
    for (const i of estado.inscripciones) if (i.estado === 'Actiu') acts.set(i.alumnoId, [...(acts.get(i.alumnoId) ?? []), i.actividadId]);
    // El total de Consòla incluye las archivadas. Aquí se desglosan aunque la página esté filtrada.
    return {
      filas: base.map(a => ({ a, deuda: deudas.get(a.id) ?? 0, socio: socios.has(a.id), acts: acts.get(a.id) ?? [] })),
      deudaArchivada: estado.alumnos.reduce((total, a) => a.archivado ? total + (deudas.get(a.id) ?? 0) : total, 0),
    };
  }, [estado, ahora, ids]);
  const cuenta = (extra.cuentas as { deute: number; socis: number; archivadi: number } | undefined)
    ?? { deute: filas.filter(x => x.deuda > 0 && !x.a.archivado).length, socis: filas.filter(x => x.socio).length, archivadi: filas.filter(x => x.a.archivado).length };
  const lista = filas
    .filter(x => pasada || (filtro === 'archivadi') === x.a.archivado)
    .filter(x => filtro !== 'deute' || x.deuda > 0)
    .filter(x => filtro !== 'socis' || x.socio)
    .filter(x => f.act === 'toti' || x.acts.includes(f.act))
    .filter(x => f.grop === 'toti' || x.a.clase === f.grop)
    .filter(x => !texto || normalizar(`${x.a.nombre} ${x.a.clase}`).includes(normalizar(texto)))
    .sort((x, y) => (filtro === 'deute' ? y.deuda - x.deuda : 0) || x.a.nombre.localeCompare(y.a.nombre));
  const r = (extra.resumen as ReturnType<typeof resumenCobros> | undefined) ?? resumenCobros(estado);
  const vencido = (extra.vencido as number | undefined) ?? filas.reduce((t, x) => t + (x.a.archivado && !pasada ? 0 : x.deuda), 0);
  const exportar = () => { fuente.exportarCsv(lista.map(x => x.a.id)).catch(() => {}); };
  const grupos = (extra.grops as string[] | undefined) ?? [...new Set(estado.alumnos.map(a => a.clase))].sort(compararClases);
  // Agrupada por clase en el orden de la escuela. Sin buscar ni filtrar, los grupos empiezan cerrados (22
  // cabeceras en vez de ~460 filas); al buscar o filtrar, abiertos (solo salen los grupos con resultados).
  // Lo que se abre o cierra a mano vale hasta que cambia la búsqueda o un filtro.
  const porClase = agruparPorClase(lista, x => x.a.clase);
  const claveFiltro = `${texto}|${filtro}|${f.act}|${f.grop}|${temporadaId ?? ''}`;
  const filtrando = !!texto || filtro !== 'toti' || f.act !== 'toti' || f.grop !== 'toti';
  const toques = plegado.clave === claveFiltro ? plegado.m : {};
  const grupoAbierto = (c: string) => toques[c] ?? (filtrando || porClase.length === 1);
  const alternarGrupo = (c: string) => setPlegado({ clave: claveFiltro, m: { ...toques, [c]: !grupoAbierto(c) } });
  const pag = ids ? { total: Number(extra.total), mas: !!extra.mas, porPagina: Number(extra.porPagina) } as Paginacion : null;
  const nFiltros = (f.act !== 'toti' ? 1 : 0) + (f.grop !== 'toti' ? 1 : 0) + (filtro === 'archivadi' ? 1 : 0);

  return (
    <>
      {temporadas.length > 0 && (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Selector etiqueta="Temporada" ocultarEtiqueta valor={temporadaId ?? ''} onCambio={v => setTemporadaId(v || null)}
              opciones={[{ v: '', t: 'Temporada actuau' }, ...temporadas.map(t => ({ v: t.id, t: `${t.nombre} · sonque lectura` }))]} />
          </div>
        </div>
      )}
      {pasada && (
        <p role="note" data-testid="sonque-lectura" className="rounded-2xl border border-linha bg-superficie px-4 py-3 text-sm text-suau">
          <b className="text-tinta">{estado.temporada.nombre}</b> · temporada barrada: es inscripcions, crubaments e pagaments d’alavetz, sense poder cambiar-les.
        </p>
      )}
      <section aria-label="Crubaments dera temporada" className="rounded-2xl border border-linha bg-superficie p-4">
        <p><span className="text-2xl font-bold tracking-tight">{euros(vencido)}</span> <span className="text-sm text-suau">de deute vençut</span></p>
        {!pasada && deudaArchivada > 0 && (
          <p className="mt-0.5 text-xs font-semibold text-suau">Archivadi · {euros(deudaArchivada)} · Totau · {euros(vencido + deudaArchivada)}</p>
        )}
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-fons" role="progressbar" aria-label="Crubat dera temporada" aria-valuenow={Math.round((r.cobrado / Math.max(1, r.previsto)) * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-ok" style={{ width: `${(r.cobrado / Math.max(1, r.previsto)) * 100}%` }} />
        </div>
        <p className="mt-1.5 text-sm text-suau">Crubat <b className="text-tinta">{euros(r.cobrado)}</b> de {euros(r.previsto)} previstes</p>
      </section>

      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1"><Buscador etiqueta="Cercar familha" placeholder="Cercar per nòm o grop" valor={texto} onCambio={setTexto} /></div>
        <button type="button" onClick={() => setMas(!mas)} aria-expanded={mas} aria-controls="filtres-familhes"
          className={`relative inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold ${mas ? 'border-tinta/40 bg-fons' : 'border-linha bg-superficie hover:bg-fons'}`}>
          <SlidersHorizontal size={16} aria-hidden /> Filtres{nFiltros > 0 && <span className="rounded-full bg-bosc px-1.5 text-[11px] font-bold text-white">{nFiltros}</span>}
        </button>
      </div>
      {mas && (
        <div id="filtres-familhes" className="grid gap-3 rounded-2xl border border-linha bg-superficie p-3 sm:grid-cols-2">
          <Selector etiqueta="Activitat" valor={f.act} onCambio={v => setF({ ...f, act: v })} opciones={[{ v: 'toti', t: 'Totes' }, { v: PACK_ID, t: nombreActividad(estado, PACK_ID) }, ...estado.actividades.map(a => ({ v: a.id, t: a.nombre }))]} />
          <Selector etiqueta="Grop" valor={f.grop} onCambio={v => setF({ ...f, grop: v })} opciones={[{ v: 'toti', t: 'Toti' }, ...grupos.map(g => ({ v: g, t: g }))]} />
          {!pasada && (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
              <input type="checkbox" className="size-5 accent-[var(--color-bosc)]" checked={filtro === 'archivadi'} onChange={e => setFiltro(e.target.checked ? 'archivadi' : 'toti')} />
              Sonque archivadi ({cuenta.archivadi})
            </label>
          )}
          <Boton variante="secundario" onClick={exportar}><Download size={16} aria-hidden /> Exportar CSV</Boton>
        </div>
      )}
      {filtro !== 'archivadi' && (
        <Segmentado etiqueta="Filtre" ocultarEtiqueta valor={filtro} onCambio={setFiltro}
          opciones={[{ v: 'toti', t: 'Toti' }, { v: 'deute', t: 'Damb deute', sub: String(cuenta.deute) }, { v: 'socis', t: 'Sòcis', sub: String(cuenta.socis) }]} />
      )}

      {/* Por clase (I3 A… 6au C, «Sense classa» al final): cabecera con la clase y cuántos alumnos; dentro, una
          fila por familia, con el importe debajo del nombre en móvil. Grupo, actividades y socio, al desplegar. */}
      <Lista etiqueta={`${lista.length} familhes`} testid="lista-familhes">
        {porClase.map(g => {
          const gAb = grupoAbierto(g.clase);
          const n = `${g.filas.length} ${g.filas.length === 1 ? 'alumne' : 'alumnes'}`;
          return (
            <li key={g.clase || '·'} data-testid="grop-familhes">
              <button type="button" onClick={() => alternarGrupo(g.clase)} aria-expanded={gAb} aria-label={`${g.titulo} · ${n}`}
                className="flex min-h-12 w-full items-center gap-2 bg-fons/60 px-4 py-2 text-left hover:bg-fons">
                <ChevronRight size={18} aria-hidden className={`shrink-0 text-suau transition-transform motion-reduce:transition-none ${gAb ? 'rotate-90' : ''}`} />
                <span className="min-w-0 flex-1 truncate font-black">{g.titulo}</span>
                <span className="shrink-0 rounded-full bg-superficie px-2 py-0.5 text-xs font-bold text-suau ring-1 ring-linha">{n}</span>
              </button>
              {gAb && (
                <ul aria-label={`${g.titulo} · ${n}`} className="divide-y divide-linha border-t border-linha">
                  {g.filas.map(({ a, deuda, socio, acts }) => {
                    const ab = abierta === a.id;
                    return (
                      <li key={a.id}>
                        <div className="flex items-center gap-1 pr-3">
                          <button onClick={() => setAbierta(ab ? null : a.id)} aria-expanded={ab} aria-label={`${a.nombre}${deuda > 0 ? ` · ${euros(deuda)}` : ' · ath dia'}`}
                            className={`flex min-h-16 min-w-0 flex-1 items-center gap-2 py-2 pl-2.5 text-left sm:gap-3 sm:pl-4 ${ab ? 'bg-fons' : ''}`}>
                            <span className="hidden shrink-0 min-[360px]:block"><Avatar nombre={a.nombre} tono="marca" /></span>
                            <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
                              <span className="min-w-0 flex-1 font-bold leading-snug [overflow-wrap:anywhere]">{a.nombre}</span>
                              {deuda > 0 ? <b className="shrink-0 text-sm text-bosc tabular-nums">{euros(deuda)}</b> : <span className="shrink-0 text-xs font-bold text-ok">Ath dia</span>}
                            </span>
                            <ChevronDown size={18} aria-hidden className={`shrink-0 text-suau transition-transform motion-reduce:transition-none ${ab ? 'rotate-180' : ''}`} />
                          </button>
                          {deuda > 0 && !a.archivado && !pasada && (
                            <Boton variante="fila" className="shrink-0 px-3" aria-label={`Crubar ${euros(deuda)} a ${a.nombre}`} onClick={() => setCrubar(a.id)}>Crubar</Boton>
                          )}
                        </div>
                        {ab && (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-linha bg-fons/50 px-4 py-2.5 text-sm">
                            <span className="min-w-0 flex-1 text-suau">
                              <b className="text-tinta">{a.clase || SIN_CLASE_TXT}</b> · {acts.length ? [...new Set(acts.map(id => actCorta(nombreActividad(estado, id))))].join(', ') : 'sense activitats'}{socio ? ' · sòci' : ''}{a.archivado ? ' · archivat' : ''}
                            </span>
                            <Boton variante="secundario" className="shrink-0 px-3" onClick={() => abrir(a.id)}>Daurir ficha <ChevronRight size={16} aria-hidden /></Boton>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
        {!lista.length && <li><Vacio>Cap familha damb aguesti filtres.</Vacio></li>}
      </Lista>
      {pag && (pag.mas || pagina > 0) && (
        <div className="flex items-center justify-between gap-2 text-sm text-suau">
          <Boton variante="secundario" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>Anteriors</Boton>
          <span>{pagina * pag.porPagina + 1}–{Math.min(pag.total, (pagina + 1) * pag.porPagina)} de {pag.total}</span>
          <Boton variante="secundario" disabled={!pag.mas} onClick={() => setPagina(pagina + 1)}>Seguents</Boton>
        </div>
      )}
      {crubar && <HojaCrubar alumnoId={crubar} cerrar={() => setCrubar(null)} />}
    </>
  );
}

const METODOS: { v: Metodo; t: string }[] = [{ v: 'Transferéncia', t: 'Transferéncia' }, { v: 'Efectiu', t: 'Efectiu' }, { v: 'D’auti', t: 'D’auti' }];

/**
 * Hoja «Crubar»: todo lo vencido ya marcado; un toque cobra el total. Los meses
 * futuros se pueden añadir. Se deshace desde el aviso (anula los pagos con motivo).
 */
export function HojaCrubar(p: { alumnoId: string; cerrar: () => void }) {
  return <ConPantalla p={{ p: 'familha', id: p.alumnoId }} compacto><HojaCrubarIn {...p} /></ConPantalla>;
}

function HojaCrubarIn({ alumnoId, cerrar }: { alumnoId: string; cerrar: () => void }) {
  const { estado, ahora, hacer } = useDatos();
  const [futuros, setFuturos] = useState(false);
  const [sel, setSel] = useState<Set<string>>(() => new Set(conceptosPendientes(estado, alumnoId, ahora).map(x => x.c.id)));
  const [metodo, setMetodo] = useState<Metodo>('Transferéncia');
  const [fecha, setFecha] = useState(ahora.fecha);
  // Un id por cobro: si el botón se pulsa dos veces o la red reintenta, el servidor cobra una sola vez.
  const [requestId] = useState(idPeticion);
  const [enviando, setEnviando] = useState(false);
  const a = alumno(estado, alumnoId);
  const todos = conceptosPendientes(estado, alumnoId, ahora, true);
  const vencidos = new Set(conceptosPendientes(estado, alumnoId, ahora).map(x => x.c.id));
  const visibles = todos.filter(x => futuros || vencidos.has(x.c.id) || sel.has(x.c.id));
  const nFuturos = todos.length - vencidos.size;
  const total = todos.filter(x => sel.has(x.c.id)).reduce((t, x) => t + x.pendiente, 0);
  const alternar = (id: string) => setSel(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const crubar = async () => {
    setEnviando(true);
    const r = await hacer({ t: 'crubar', conceptos: todos.filter(x => sel.has(x.c.id)).map(x => x.c.id), fecha, metodo, peticio: requestId }, {
      ok: `Crubat ${euros(total)}.`,
      deshacer: res => (Array.isArray(res.datos.cobraments) ? { t: 'anularCobros', ids: res.datos.cobraments as string[], motivo: 'Desfèt dès der avís' } : null),
    });
    setEnviando(false);
    if (r) cerrar();
  };

  return (
    <Modal titulo={`Crubar · ${a?.nombre ?? ''}`} onCerrar={cerrar}
      pie={<Boton className="text-base" disabled={!total} aria-busy={enviando} onClick={() => { if (!enviando) void crubar(); }}>{enviando ? 'Sauvant…' : `Crubar ${euros(total)}`}</Boton>}>
      <ul className="divide-y divide-linha rounded-2xl border border-linha">
        {visibles.map(({ c, pendiente }) => (
          <li key={c.id}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2">
              <input type="checkbox" className="size-5 shrink-0 accent-[var(--color-bosc)]" checked={sel.has(c.id)} onChange={() => alternar(c.id)} />
              <span className="min-w-0 flex-1 text-sm">
                <span className="block font-semibold">{c.etiqueta}</span>
                {!vencidos.has(c.id) && <span className="text-xs text-suau">Encara non vençut</span>}
                {pendiente !== c.importe && <span className="text-xs text-suau">Pendent d’un pagament parciau</span>}
              </span>
              <span className="shrink-0 text-sm font-bold">{euros(pendiente)}</span>
            </label>
          </li>
        ))}
        {!visibles.length && <li className="px-3 py-3 text-sm text-suau">Non i a arren vençut per crubar.</li>}
      </ul>
      {nFuturos > 0 && !futuros && (
        <button className="mt-1 min-h-11 rounded-xl px-1 text-sm font-semibold text-bosc hover:underline" onClick={() => setFuturos(true)}>Mostrar es mesi a vier ({nFuturos})</button>
      )}
      <div className="mt-3 grid gap-3">
        <Segmentado etiqueta="Metòde" valor={metodo} onCambio={setMetodo} opciones={METODOS} />
        <Campo etiqueta="Data" type="date" value={fecha} onChange={e => setFecha(e.target.value)} />
      </div>
      <p className="mt-2 text-xs text-suau">Entà un pagament parciau, daurís era ficha dera familha.</p>
    </Modal>
  );
}

