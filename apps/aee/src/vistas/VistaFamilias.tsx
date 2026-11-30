import { useState } from 'react';
import { ChevronRight, Download, FileUp, Plus, SlidersHorizontal } from 'lucide-react';
import {
  PACK_ID, alumno, esSocio, euros, nombreActividad, normalizar, resumenCobros, conceptosPendientes, deudaVencida, type Metodo,
} from '@garona/reglas-aee';
import { ConPantalla, hoyInicial, idPeticion, useDatos, useRetardado } from '../datos';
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
  const q = useRetardado(texto.trim());
  if (ficha) return <ConPantalla p={{ p: 'familha', id: ficha }}><FichaAlumno alumnoId={ficha} volver={() => setFicha(null)} /></ConPantalla>;
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      {/* La acción principal cambia con la pestaña: alumno nuevo o inscripción nueva. */}
      <Cabecera titulo="Familhes" accion={<>
        {pestana === 'familhes'
          ? <Boton className="px-3" onClick={() => setNuevo(true)}><Plus size={16} aria-hidden /> Alumne</Boton>
          : <Boton className="px-3" onClick={() => setNueva(true)}><Plus size={16} aria-hidden /> Inscripcion</Boton>}
        <MenuMas opciones={[{ t: 'Importar alumnes (Excel o CSV)', icono: FileUp, onClick: () => setImportar(true) }]} />
      </>} />
      <Segmentado etiqueta="Veir" ocultarEtiqueta valor={pestana} onCambio={setPestana} opciones={[{ v: 'familhes', t: 'Alumnes' }, { v: 'inscripcions', t: 'Inscripcions' }]} />
      {pestana === 'inscripcions'
        ? <ConPantalla p={{ p: 'inscripcions' }}><VistaInscripciones abrirFicha={setFicha} nueva={nueva} setNueva={setNueva} /></ConPantalla>
        : (
          // En la API la lista se filtra y pagina en el servidor (q, filtro, página); en la demo, aquí.
          <ConPantalla p={{ p: 'familhes', q: q || undefined, filtro: filtro === 'toti' ? undefined : filtro, pagina: pagina || undefined }} mantener>
            <ListaFamilias filtro={filtro} setFiltro={f => { setFiltro(f); setPagina(0); }} texto={texto} setTexto={t => { setTexto(t); setPagina(0); }}
              pagina={pagina} setPagina={setPagina} abrir={setFicha} />
          </ConPantalla>
        )}
      {nuevo && <NuevoAlumno cerrar={() => setNuevo(false)} abrir={setFicha} />}
      {importar && <HojaImportar primerDia={primerDiaMesSiguiente(hoyInicial())} cerrar={() => setImportar(false)} />}
    </div>
  );
}

interface Paginacion { total: number; mas: boolean; porPagina: number }

/** «Pack de psicomotricitat (dus dies)» → «Pack psicomotricitat»; «Psicomotricitat · deluns» → «Psicomotricitat». */
const actCorta = (n: string) => n.split(' ·')[0].replace(/^Pack de /, 'Pack ').replace(/ \(.*\)$/, '');

function ListaFamilias({ filtro, setFiltro, texto, setTexto, pagina, setPagina, abrir }: {
  filtro: Filtro; setFiltro: (f: Filtro) => void; texto: string; setTexto: (t: string) => void; pagina: number; setPagina: (n: number) => void; abrir: (id: string) => void;
}) {
  const { estado, ahora, extra } = useDatos();
  const [mas, setMas] = useState(false);
  const [f, setF] = useState({ act: 'toti', grop: 'toti' });
  const [crubar, setCrubar] = useState<string | null>(null);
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
  const nFiltros = (f.act !== 'toti' ? 1 : 0) + (f.grop !== 'toti' ? 1 : 0) + (filtro === 'archivadi' ? 1 : 0);

  return (
    <>
      <section aria-label="Crubaments dera temporada" className="rounded-2xl border border-linha bg-superficie p-4">
        <p><span className="text-2xl font-bold tracking-tight">{euros(vencido)}</span> <span className="text-sm text-suau">de deute vençut</span></p>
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
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
            <input type="checkbox" className="size-5 accent-[var(--color-bosc)]" checked={filtro === 'archivadi'} onChange={e => setFiltro(e.target.checked ? 'archivadi' : 'toti')} />
            Sonque archivadi ({cuenta.archivadi})
          </label>
          <Boton variante="secundario" onClick={exportar}><Download size={16} aria-hidden /> Exportar CSV</Boton>
        </div>
      )}
      {filtro !== 'archivadi' && (
        <Segmentado etiqueta="Filtre" ocultarEtiqueta valor={filtro} onCambio={setFiltro}
          opciones={[{ v: 'toti', t: 'Toti' }, { v: 'deute', t: 'Damb deute', sub: String(cuenta.deute) }, { v: 'socis', t: 'Sòcis', sub: String(cuenta.socis) }]} />
      )}

      <Lista etiqueta={`${lista.length} familhes`}>
        {lista.map(({ a, deuda, socio, acts }) => (
          <li key={a.id} className="flex items-center gap-1 pr-3">
            <button onClick={() => abrir(a.id)} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left">
              <Avatar nombre={a.nombre} tono="marca" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold leading-snug">{a.nombre}</span>
                <span className="mt-0.5 block text-xs leading-snug text-suau">
                  {deuda > 0 && <b className="text-tinta">{euros(deuda)} · </b>}
                  {a.clase} · {acts.length ? [...new Set(acts.map(id => actCorta(nombreActividad(estado, id))))].join(', ') : 'sense activitats'}{socio ? ' · sòci' : ''}
                </span>
              </span>
              {deuda === 0 && <span className="shrink-0 text-xs font-bold text-ok">Ath dia</span>}
            </button>
            {deuda > 0 && !a.archivado
              ? <Boton variante="fila" className="shrink-0 px-3" aria-label={`Crubar ${euros(deuda)} a ${a.nombre}`} onClick={() => setCrubar(a.id)}>Crubar</Boton>
              : <ChevronRight size={18} className="shrink-0 text-suau" aria-hidden />}
          </li>
        ))}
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
      <p className="mt-2 text-xs text-suau">Entà un pagament parciau, obrís era ficha dera familha.</p>
    </Modal>
  );
}

