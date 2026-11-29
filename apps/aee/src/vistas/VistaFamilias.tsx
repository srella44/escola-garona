import { useState } from 'react';
import { ChevronRight, Download, Plus, Settings2, SlidersHorizontal } from 'lucide-react';
import {
  PACK_ID, alumno, esSocio, euros, nombreActividad, normalizar, resumenCobros, conceptosPendientes, deudaVencida, type Metodo,
} from '@garona/reglas-aee';
import { ConPantalla, idPeticion, useDatos, useRetardado } from '../datos';
import { fuente } from '../fuente';
import { useNav } from '../App';
import { Avatar, Boton, Buscador, Campo, Modal, Pildora, Segmentado, Selector, Vacio } from '../ui';
import { FichaAlumno, NuevoAlumno } from './VistaAlumnado';
import { ConfigTarifas, VistaInscripciones } from './VistaInscripciones';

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
  const q = useRetardado(texto.trim());
  if (ficha) return <ConPantalla p={{ p: 'familha', id: ficha }}><FichaAlumno alumnoId={ficha} volver={() => setFicha(null)} /></ConPantalla>;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Segmentado etiqueta="" valor={pestana} onCambio={setPestana} opciones={[{ v: 'familhes', t: 'Familhes' }, { v: 'inscripcions', t: 'Inscripcions' }]} />
      {pestana === 'inscripcions'
        ? <ConPantalla p={{ p: 'inscripcions' }}><VistaInscripciones abrirFicha={setFicha} /></ConPantalla>
        : (
          // En la API la lista se filtra y pagina en el servidor (q, filtro, página); en la demo, aquí.
          <ConPantalla p={{ p: 'familhes', q: q || undefined, filtro: filtro === 'toti' ? undefined : filtro, pagina: pagina || undefined }} mantener>
            <ListaFamilias filtro={filtro} setFiltro={f => { setFiltro(f); setPagina(0); }} texto={texto} setTexto={t => { setTexto(t); setPagina(0); }}
              pagina={pagina} setPagina={setPagina} abrir={setFicha} />
          </ConPantalla>
        )}
    </div>
  );
}

interface Paginacion { total: number; mas: boolean; porPagina: number }

function ListaFamilias({ filtro, setFiltro, texto, setTexto, pagina, setPagina, abrir }: {
  filtro: Filtro; setFiltro: (f: Filtro) => void; texto: string; setTexto: (t: string) => void; pagina: number; setPagina: (n: number) => void; abrir: (id: string) => void;
}) {
  const { estado, ahora, extra } = useDatos();
  const [mas, setMas] = useState(false);
  const [f, setF] = useState({ act: 'toti', grop: 'toti' });
  const [crubar, setCrubar] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const [tarifas, setTarifas] = useState(false);
  // API: solo la página que ha mandado el servidor (con sus totales); demo: todo el estado.
  const ids = extra.ids as string[] | undefined;
  const base = ids ? ids.map(id => estado.alumnos.find(a => a.id === id)!).filter(Boolean) : estado.alumnos;
  const filas = base.map(a => ({
    a, deuda: deudaVencida(estado, a.id, ahora), socio: esSocio(estado, a.id),
    acts: estado.inscripciones.filter(i => i.alumnoId === a.id && i.estado === 'Actiu').map(i => i.actividadId),
  }));
  const cuenta = (extra.cuentas as { deute: number; socis: number; archivadi: number } | undefined)
    ?? { deute: filas.filter(x => x.deuda > 0 && !x.a.archivado).length, socis: filas.filter(x => x.socio).length, archivadi: filas.filter(x => x.a.archivado).length };
  const lista = filas
    .filter(x => (filtro === 'archivadi') === x.a.archivado)
    .filter(x => filtro !== 'deute' || x.deuda > 0)
    .filter(x => filtro !== 'socis' || x.socio)
    .filter(x => f.act === 'toti' || x.acts.includes(f.act))
    .filter(x => f.grop === 'toti' || x.a.clase === f.grop)
    .filter(x => !texto || normalizar(`${x.a.nombre} ${x.a.clase}`).includes(normalizar(texto)))
    .sort((x, y) => (filtro === 'deute' ? y.deuda - x.deuda : 0) || x.a.nombre.localeCompare(y.a.nombre));
  const r = (extra.resumen as ReturnType<typeof resumenCobros> | undefined) ?? resumenCobros(estado);
  const vencido = (extra.vencido as number | undefined) ?? filas.reduce((t, x) => t + x.deuda, 0);
  const exportar = () => { fuente.exportarCsv(lista.map(x => x.a.id)).catch(() => {}); };
  const grupos = (extra.grops as string[] | undefined) ?? [...new Set(estado.alumnos.map(a => a.clase))].sort();
  const pag = ids ? { total: Number(extra.total), mas: !!extra.mas, porPagina: Number(extra.porPagina) } as Paginacion : null;
  const setFicha = abrir;

  return (
        <>
          <section aria-label="Crubaments dera temporada" className="rounded-2xl bg-superficie p-4 ring-1 ring-linha">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p><span className="text-2xl font-extrabold text-error">{euros(vencido)}</span> <span className="text-sm font-semibold text-suau">de deute vençut</span></p>
              <p className="text-sm text-suau">Crubat <b className="text-tinta">{euros(r.cobrado)}</b> de {euros(r.previsto)} previstes</p>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-fons" role="progressbar" aria-label="Crubat dera temporada" aria-valuenow={Math.round((r.cobrado / Math.max(1, r.previsto)) * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-ok" style={{ width: `${(r.cobrado / Math.max(1, r.previsto)) * 100}%` }} />
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-48 flex-1"><Buscador etiqueta="Cercar familha" placeholder="Cercar per nòm o grop" valor={texto} onCambio={setTexto} /></div>
            <Boton onClick={() => setNuevo(true)}><Plus size={16} /> Alumne</Boton>
          </div>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            <Pildora activa={filtro === 'toti'} onClick={() => setFiltro('toti')}>Toti</Pildora>
            <Pildora activa={filtro === 'deute'} tono="error" onClick={() => setFiltro('deute')}>Damb deute · {cuenta.deute}</Pildora>
            <Pildora activa={filtro === 'socis'} onClick={() => setFiltro('socis')}>Sòcis · {cuenta.socis}</Pildora>
            <Pildora activa={filtro === 'archivadi'} onClick={() => setFiltro('archivadi')}>Archivadi · {cuenta.archivadi}</Pildora>
            <Pildora activa={mas || f.act !== 'toti' || f.grop !== 'toti'} onClick={() => setMas(!mas)}><SlidersHorizontal size={15} /> Mès</Pildora>
          </div>
          {mas && (
            <div className="grid gap-2 rounded-2xl bg-superficie p-3 ring-1 ring-linha sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
              <Selector etiqueta="Activitat" valor={f.act} onCambio={v => setF({ ...f, act: v })} opciones={[{ v: 'toti', t: 'Totes' }, { v: PACK_ID, t: nombreActividad(estado, PACK_ID) }, ...estado.actividades.map(a => ({ v: a.id, t: a.nombre }))]} />
              <Selector etiqueta="Grop" valor={f.grop} onCambio={v => setF({ ...f, grop: v })} opciones={[{ v: 'toti', t: 'Toti' }, ...grupos.map(g => ({ v: g, t: g }))]} />
              <Boton variante="secundario" onClick={exportar}><Download size={16} /> CSV</Boton>
              <Boton variante="secundario" onClick={() => setTarifas(true)}><Settings2 size={16} /> Tarifes</Boton>
            </div>
          )}

          <ul className="divide-y divide-linha overflow-hidden rounded-2xl bg-superficie ring-1 ring-linha" aria-label={`${lista.length} familhes`}>
            {lista.map(({ a, deuda, socio, acts }) => (
              <li key={a.id} className="flex min-h-16 items-center gap-3 pl-4 pr-2">
                <button onClick={() => setFicha(a.id)} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 text-left">
                  <Avatar nombre={a.nombre} tono={deuda ? 'marca' : 'neutro'} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{a.nombre}</span>
                    <span className="block truncate text-xs text-suau">{a.clase} · {acts.length ? acts.map(id => nombreActividad(estado, id).split(' ·')[0].replace(/^Pack de /, 'Pack ')).join(', ') : 'sense activitats'}{socio ? ' · sòci' : ''}</span>
                  </span>
                  {deuda > 0 ? <span className="shrink-0 text-sm font-bold text-error">{euros(deuda)}</span> : <span className="shrink-0 text-xs font-bold text-ok">Ath dia</span>}
                </button>
                {deuda > 0 && !a.archivado
                  ? <Boton className="shrink-0 px-3" onClick={() => setCrubar(a.id)}>Crubar</Boton>
                  : <ChevronRight size={18} className="mr-2 shrink-0 text-suau" aria-hidden />}
              </li>
            ))}
          </ul>
          {!lista.length && <Vacio>Cap familha damb aguesti filtres.</Vacio>}
          {pag && (pag.mas || pagina > 0) && (
            <div className="flex items-center justify-between gap-2 text-sm text-suau">
              <Boton variante="secundario" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>Anteriors</Boton>
              <span>{pagina * pag.porPagina + 1}–{Math.min(pag.total, (pagina + 1) * pag.porPagina)} de {pag.total}</span>
              <Boton variante="secundario" disabled={!pag.mas} onClick={() => setPagina(pagina + 1)}>Seguents</Boton>
            </div>
          )}
          {crubar && <HojaCrubar alumnoId={crubar} cerrar={() => setCrubar(null)} />}
          {nuevo && <NuevoAlumno cerrar={() => setNuevo(false)} abrir={setFicha} />}
          {tarifas && <ConPantalla p={{ p: 'temporada' }}><ConfigTarifas cerrar={() => setTarifas(false)} /></ConPantalla>}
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
    <Modal titulo={`Crubar · ${a?.nombre ?? ''}`} onCerrar={cerrar}>
      <ul className="divide-y divide-linha rounded-2xl ring-1 ring-linha">
        {visibles.map(({ c, pendiente }) => (
          <li key={c.id}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2">
              <input type="checkbox" className="size-5 shrink-0 accent-[var(--color-marca)]" checked={sel.has(c.id)} onChange={() => alternar(c.id)} />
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
        <button className="mt-1 min-h-11 text-sm font-semibold text-marca" onClick={() => setFuturos(true)}>Mostrar es mesi a vier ({nFuturos})</button>
      )}
      <div className="mt-3 grid gap-3">
        <Segmentado etiqueta="Metòde" valor={metodo} onCambio={setMetodo} opciones={METODOS} />
        <Campo etiqueta="Data" type="date" value={fecha} onChange={e => setFecha(e.target.value)} />
      </div>
      <p className="mt-2 text-xs text-suau">Entà un pagament parciau, obrís era ficha dera familha.</p>
      <Boton className="mt-4 min-h-12 w-full text-base" disabled={!total} aria-busy={enviando} onClick={() => { if (!enviando) void crubar(); }}>{enviando ? 'Sauvant…' : `Crubar ${euros(total)}`}</Boton>
    </Modal>
  );
}

