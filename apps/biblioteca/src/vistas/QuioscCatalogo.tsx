import { useState } from 'react';
import { ArrowLeft, MapPin, RefreshCw, Search, SlidersHorizontal, Star, X } from 'lucide-react';
import { CICLOS, HOY, LENGUAS, type BibliotecaId, type Ciclo, type Lengua, type Titulo } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  FILTROS_VACIOS, biblioteca, catalogo, disponibilidad, esNovedad, sinopsisPublica, tematicasUsadas, textoUbicacion, valoracionMedia,
  type FiltrosCatalogo,
} from '../demo/logica';
import { Estrellas, Portada } from '../ui';
import { BORDE_ACC, EtiquetaK, TINTE } from './QuioscUi';

const POR_PAGINA = 12;

/** Catálogo dentro del quiosco: tema oscuro, mismas reglas que el catálogo público. */
export function QuioscCatalogo({ bibliotecaId, onAtras }: { bibliotecaId: BibliotecaId; onAtras: () => void }) {
  const { estado } = useDemo();
  const [f, setF] = useState<FiltrosCatalogo>({ ...FILTROS_VACIOS, biblioteca: bibliotecaId });
  const [verFiltros, setVerFiltros] = useState(false);
  const [limite, setLimite] = useState(POR_PAGINA);
  const [ficha, setFicha] = useState<Titulo | null>(null);
  const cambiar = (p: Partial<FiltrosCatalogo>) => { setF({ ...f, ...p }); setLimite(POR_PAGINA); };
  const lista = catalogo(estado, f, HOY);
  const activos = [f.tematica, f.lengua, f.ciclo, f.orden === 'valoracions' ? 'v' : '', f.biblioteca !== bibliotecaId ? 'b' : ''].filter(Boolean).length;
  const selectCls = 'min-h-11 w-full rounded-xl bg-[var(--k-sup2)] px-3 text-sm text-[var(--k-texto)] ring-1 ring-[var(--k-borde)]';

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <button aria-label="Tornar enrè" onClick={onAtras} className={`grid size-12 shrink-0 place-items-center rounded-2xl ${TINTE} text-[var(--k-acc)] ring-1 ${BORDE_ACC}`}><ArrowLeft size={22} /></button>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold tracking-widest text-[var(--k-acc)] uppercase">{biblioteca(estado, bibliotecaId).nombre}</p>
          <h2 className="font-serif text-3xl font-bold text-[var(--k-acc)]">Eth catalòg</h2>
        </div>
        <button aria-label="Actualizar eth catalòg" onClick={() => setLimite(POR_PAGINA)} className="grid size-11 place-items-center rounded-xl text-[var(--k-suave)] ring-1 ring-[var(--k-borde)]"><RefreshCw size={18} /></button>
      </div>

      <label className="relative block">
        <span className="sr-only">Cerca</span>
        <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--k-suave)]" />
        <input value={f.texto} onChange={e => cambiar({ texto: e.target.value })} placeholder="Cerca per títol, autor o ISBN"
          className="min-h-12 w-full rounded-2xl bg-[var(--k-sup)] pr-3 pl-10 text-base text-[var(--k-texto)] ring-1 ring-[var(--k-borde)] placeholder:text-[var(--k-suave)]" />
      </label>

      <div role="tablist" className="mt-3 grid grid-cols-3 gap-2">
        {([['totes', 'Toti es libres'], ['nauetats', 'Nauetats'], ['disponibles', 'Disponibles']] as const).map(([v, t]) => (
          <button key={v} role="tab" aria-selected={f.pestana === v} onClick={() => cambiar({ pestana: v })}
            className={`min-h-12 rounded-2xl px-2 text-sm font-bold ring-1 ${f.pestana === v ? 'bg-[var(--k-acc)] text-[var(--k-sobre)] ring-transparent' : `bg-[var(--k-sup)] text-[var(--k-acc)] ring-[var(--k-borde)]`}`}>
            {t}
          </button>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <button onClick={() => setVerFiltros(v => !v)} aria-expanded={verFiltros}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--k-sup)] px-4 text-sm font-semibold ring-1 ring-[var(--k-borde)]">
          <SlidersHorizontal size={16} /> Filtres{activos ? ` (${activos})` : ''}
        </button>
        <p className="text-sm text-[var(--k-suave)]">{lista.length} títol{lista.length === 1 ? '' : 's'}</p>
      </div>

      {verFiltros && (
        <div className="mt-3 grid grid-cols-1 gap-3 rounded-2xl bg-[var(--k-sup)] p-3 ring-1 ring-[var(--k-borde)] sm:grid-cols-2">
          <button aria-pressed={f.orden === 'valoracions'} onClick={() => cambiar({ orden: f.orden === 'valoracions' ? 'alfabetic' : 'valoracions' })}
            className={`flex min-h-14 flex-col items-center justify-center rounded-xl px-3 ring-1 ${f.orden === 'valoracions' ? `${TINTE} ${BORDE_ACC}` : 'bg-[var(--k-sup2)] ring-[var(--k-borde)]'}`}>
            <span className="flex items-center gap-1.5 text-sm font-bold"><Star size={15} /> Milhor avaloradi</span>
            <span className="text-[11px] text-[var(--k-suave)]">Ordenar per valoracion</span>
          </button>
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--k-suave)]">Categoria
            <select className={selectCls} value={f.tematica} onChange={e => cambiar({ tematica: e.target.value })}>
              <option value="">Totes es categories</option>
              {tematicasUsadas(estado).map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--k-suave)]">Lengua
            <select className={selectCls} value={f.lengua} onChange={e => cambiar({ lengua: e.target.value as Lengua | '' })}>
              <option value="">Totes es lengües</option>
              {LENGUAS.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--k-suave)]">Cicle
            <select className={selectCls} value={f.ciclo} onChange={e => cambiar({ ciclo: e.target.value as Ciclo | '' })}>
              <option value="">Toti es cicles</option>
              {CICLOS.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--k-suave)] sm:col-span-2">Bibliotèca
            <select className={selectCls} value={f.biblioteca} onChange={e => cambiar({ biblioteca: e.target.value as BibliotecaId | '' })}>
              <option value={bibliotecaId}>Sonque aguesta bibliotèca</option>
              <option value="">Es dues bibliotèques</option>
            </select>
          </label>
          {activos > 0 && (
            <button onClick={() => cambiar({ ...FILTROS_VACIOS, biblioteca: bibliotecaId, texto: f.texto, pestana: f.pestana })}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold text-[var(--k-acc)] sm:col-span-2"><X size={15} /> Netejar filtres</button>
          )}
        </div>
      )}

      {lista.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-[var(--k-sup)] p-6 text-center text-[var(--k-suave)]">Cap títol correspon ara cerca.</p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {lista.slice(0, limite).map(t => <Tarjeta key={t.id} t={t} bibliotecaId={bibliotecaId} onAbrir={() => setFicha(t)} />)}
        </ul>
      )}
      {lista.length > limite && (
        <div className="mt-4 text-center">
          <button onClick={() => setLimite(l => l + POR_PAGINA)} className="min-h-11 rounded-xl bg-[var(--k-sup)] px-4 text-sm font-semibold ring-1 ring-[var(--k-borde)]">Veir-ne mès</button>
        </div>
      )}
      {ficha && <Ficha t={ficha} onCerrar={() => setFicha(null)} />}
    </div>
  );
}

function estadoTitulo(libres: number, total: number) {
  return libres ? <EtiquetaK tono="ok">Disponible</EtiquetaK> : total ? <EtiquetaK tono="neutro">Prestat</EtiquetaK> : <EtiquetaK tono="neutro">Non disponible</EtiquetaK>;
}

function Tarjeta({ t, bibliotecaId, onAbrir }: { t: Titulo; bibliotecaId: BibliotecaId; onAbrir: () => void }) {
  const { estado } = useDemo();
  const disp = disponibilidad(estado, t.id);
  const aqui = disp.find(d => d.bibliotecaId === bibliotecaId);
  const libres = aqui?.disponibles ?? disp.reduce((a, d) => a + d.disponibles, 0);
  const total = aqui?.total ?? disp.reduce((a, d) => a + d.total, 0);
  const val = valoracionMedia(estado, t.id);
  return (
    <li>
      <button onClick={onAbrir} className="flex h-full w-full flex-col gap-2 rounded-2xl bg-[var(--k-sup)] p-2.5 text-left ring-1 ring-[var(--k-borde)] transition hover:ring-[var(--k-acc)]">
        <Portada titulo={t.titulo} color={t.color} className="w-full" />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-bold leading-snug">{t.titulo}</p>
          <p className="truncate text-xs text-[var(--k-suave)]">{t.autor}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {estadoTitulo(libres, total)}
          {esNovedad(t, HOY) && <EtiquetaK tono="avis">Nau</EtiquetaK>}
          {val.n > 0 && <span className="text-[var(--k-estat)]"><Estrellas media={val.media} /></span>}
        </div>
      </button>
    </li>
  );
}

function Ficha({ t, onCerrar }: { t: Titulo; onCerrar: () => void }) {
  const { estado } = useDemo();
  const val = valoracionMedia(estado, t.id);
  const sin = sinopsisPublica(t);
  const disp = disponibilidad(estado, t.id);
  const libres = disp.reduce((a, d) => a + d.disponibles, 0);
  const total = disp.reduce((a, d) => a + d.total, 0);
  const datos: [string, string][] = [
    ['Edat recomanada', t.edad], ['Cicles recomanadi', t.ciclos.join(', ')], ['Lengua', t.lenguas.join(', ')], ['Categoria', t.tematicas.join(', ')],
  ];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center sm:p-4" onClick={onCerrar}>
      <div role="dialog" aria-modal="true" aria-label={t.titulo} onClick={e => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--k-sup)] p-5 text-[var(--k-texto)] shadow-2xl ring-1 ring-[var(--k-borde)] sm:rounded-3xl">
        <div className="flex gap-4">
          <Portada titulo={t.titulo} color={t.color} className="w-28 shrink-0 self-start" />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11px] font-bold tracking-widest text-[var(--k-acc)] uppercase">Ficha deth libre</p>
              <button aria-label="Barrar" onClick={onCerrar} className={`-mt-1 -mr-1 grid size-11 shrink-0 place-items-center rounded-full ${TINTE} text-[var(--k-acc)]`}><X size={20} /></button>
            </div>
            <h3 className="font-serif text-2xl leading-tight font-bold text-[var(--k-acc)]">{t.titulo}</h3>
            <p className="text-sm text-[var(--k-suave)]">{t.autor}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {estadoTitulo(libres, total)}
              {val.n > 0 && <span className="text-xs text-[var(--k-suave)]"><span className="text-[var(--k-estat)]"><Estrellas media={val.media} /></span> {val.media.toFixed(1)}/5 · {val.n}</span>}
            </div>
          </div>
        </div>
        <h4 className="mt-5 font-serif text-lg font-bold">Sinòpsi</h4>
        <p className="mt-1 border-l-2 border-[var(--k-acc)] pl-3 text-sm leading-relaxed text-[var(--k-texto)]/90">
          {sin ?? <span className="text-[var(--k-suave)] italic">Sinòpsi en aranés pendenta de completar.</span>}
        </p>
        <h4 className="mt-5 font-serif text-lg font-bold text-[var(--k-acc)]">Entà qui e en quina lengua</h4>
        <dl className="mt-2 grid grid-cols-2 gap-2">
          {datos.map(([k, v]) => (
            <div key={k} className="rounded-xl bg-[var(--k-sup2)] p-3 ring-1 ring-[var(--k-borde)]">
              <dt className="text-[10px] font-bold tracking-wider text-[var(--k-suave)] uppercase">{k}</dt>
              <dd className="text-sm">{v}</dd>
            </div>
          ))}
        </dl>
        <h4 className="mt-5 font-serif text-lg font-bold">A on ei</h4>
        {disp.length === 0 ? <p className="text-sm text-[var(--k-suave)]">Cap exemplar en circulacion.</p> : (
          <ul className="mt-1 space-y-2">
            {disp.map(d => (
              <li key={d.bibliotecaId} className="rounded-xl bg-[var(--k-sup2)] p-3">
                <p className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
                  {biblioteca(estado, d.bibliotecaId).nombre}
                  <EtiquetaK tono={d.disponibles ? 'ok' : 'neutro'}>{d.disponibles}/{d.total} disponibles</EtiquetaK>
                </p>
                <ul className="mt-1 space-y-1">
                  {d.lugares.map(l => (
                    <li key={l.ubicacionId} className="flex gap-1.5 text-xs text-[var(--k-suave)]">
                      <MapPin size={13} className="mt-0.5 shrink-0" /> {textoUbicacion(l.ubicacionId, false)} · {l.disponibles}/{l.total}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
