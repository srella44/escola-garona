import { useState, type ReactNode } from 'react';
import { ArrowLeft, Check, MapPin, Search, SlidersHorizontal, Sparkles, Star, X } from 'lucide-react';
import { CICLOS, HOY, LENGUAS, type BibliotecaId, type Ciclo, type Titulo } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  FILTROS_VACIOS, biblioteca, buscarEjemplar, buscarLector, catalogo, disponibilidad, esNovedad, fechaCorta, properaTornada,
  sinopsisPublica, tematicasUsadas, textoUbicacion, ubicacion, valoracionMedia, type FiltrosCatalogo,
} from '../demo/logica';
import { Estrellas, Portada } from '../ui';

const POR_PAGINA = 20;

/** Edad en lugar del nombre del ciclo: es lo que entiende un niño (el ciclo queda en el título del botón). */
export const EDAD_CICLO: Record<Ciclo, string> = {
  'Educacion Infantila': '3–6 ans', 'Cicle Iniciau': '6–8 ans', 'Cicle Miei': '8–10 ans', 'Cicle Superior': '10–12 ans', 'Lectura juvenila': '12+ ans',
};

/**
 * Catálogo: el mismo componente en la web pública (tema claro) y en el quiosco (tema de la biblioteca).
 * El quiosco usa zonas táctiles de 64 px, muestra por defecto lo que se puede llevar ahora y dice en qué
 * estantería está cada libro.
 */
export function Catalogo({ variante, bibliotecaId, onAtras, onCodigo }: {
  variante: 'public' | 'quiosc'; bibliotecaId?: BibliotecaId; onAtras?: () => void; onCodigo?: (c: string) => void;
}) {
  const { estado } = useDemo();
  const k = variante === 'quiosc';
  const inicial: FiltrosCatalogo = { ...FILTROS_VACIOS, biblioteca: bibliotecaId ?? '', pestana: k ? 'disponibles' : 'totes' };
  const [f, setF] = useState<FiltrosCatalogo>(inicial);
  const [mas, setMas] = useState(false);
  const [limite, setLimite] = useState(POR_PAGINA);
  const [ficha, setFicha] = useState<Titulo | null>(null);
  const cambiar = (p: Partial<FiltrosCatalogo>) => { setF({ ...f, ...p }); setLimite(POR_PAGINA); };
  const lista = catalogo(estado, f, HOY);
  const extra = [f.lengua, f.tematica, f.orden !== 'alfabetic' ? 'o' : '', (f.biblioteca || '') !== (bibliotecaId ?? '') ? 'b' : ''].filter(Boolean).length;
  const hayFiltros = JSON.stringify({ ...f, texto: '' }) !== JSON.stringify({ ...inicial, texto: '' });
  const alto = k ? 'min-h-16 text-lg' : 'min-h-11 text-sm';

  const chip = (activo: boolean, onClick: () => void, contenido: ReactNode, titulo?: string) => (
    <button type="button" aria-pressed={activo} onClick={onClick} title={titulo}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 font-bold whitespace-nowrap ring-1 ${alto} ${activo
        ? 'bg-[var(--k-acc)] text-[var(--k-sobre)] ring-transparent'
        : 'bg-[var(--k-sup)] text-[var(--k-texto)] ring-[var(--k-borde)] hover:ring-[var(--k-acc)]'}`}>
      {activo && <Check size={k ? 20 : 15} />}{contenido}
    </button>
  );

  return (
    <div className="text-[var(--k-texto)]">
      {!k && (
        <div className="mb-4">
          <h1 className="text-2xl font-extrabold">Catalòg des bibliotèques</h1>
          <p className="text-sm text-[var(--k-suave)]">Cerca un libre e mira se ei disponible ara e a on ei.</p>
        </div>
      )}

      <div className="flex items-center gap-2">
        {onAtras && (
          <button aria-label="Tornar ar inici" onClick={onAtras}
            className="inline-flex min-h-16 min-w-16 shrink-0 items-center justify-center gap-2 rounded-2xl bg-[var(--k-sup)] px-4 text-lg font-bold ring-1 ring-[var(--k-borde)]">
            <ArrowLeft size={24} /><span className="hidden sm:inline">Inici</span>
          </button>
        )}
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Cercar un libre</span>
          <Search size={k ? 24 : 18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[var(--k-suave)]" />
          <input value={f.texto} onChange={e => cambiar({ texto: e.target.value })} placeholder="Títol, autor o tèma"
            onKeyDown={e => {
              // Un carnet o una etiqueta tecleados (o leídos) en el buscador del quiosco se tratan como una lectura.
              if (e.key === 'Enter' && onCodigo && (buscarLector(estado, f.texto) || buscarEjemplar(estado, f.texto))) {
                e.preventDefault(); onCodigo(f.texto); cambiar({ texto: '' });
              }
            }}
            className={`w-full rounded-2xl bg-[var(--k-sup)] pr-14 pl-12 ring-1 ring-[var(--k-borde)] outline-none placeholder:text-[var(--k-suave)] focus:ring-2 focus:ring-[var(--k-acc)] ${k ? 'min-h-16 text-xl' : 'min-h-12 text-base'}`} />
          {f.texto && (
            <button aria-label="Esborrar era cerca" onClick={() => cambiar({ texto: '' })}
              className={`absolute top-1/2 right-1 grid -translate-y-1/2 place-items-center rounded-xl text-[var(--k-suave)] ${k ? 'size-14' : 'size-11'}`}><X size={20} /></button>
          )}
        </label>
      </div>

      <div className={`-mx-3 mt-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:-mx-4 sm:px-4 ${k ? '' : 'lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0'}`}>
        {chip(f.pestana === 'disponibles', () => cambiar({ pestana: f.pestana === 'disponibles' ? 'totes' : 'disponibles' }), 'Disponible ara')}
        {chip(f.pestana === 'nauetats', () => cambiar({ pestana: f.pestana === 'nauetats' ? 'totes' : 'nauetats' }), <><Sparkles size={k ? 20 : 15} /> Nauetats</>)}
        <span aria-hidden className="mx-1 w-px shrink-0 self-stretch bg-[var(--k-borde)]" />
        {CICLOS.map(c => chip(f.ciclo === c, () => cambiar({ ciclo: f.ciclo === c ? '' : c }), EDAD_CICLO[c], c))}
        <span aria-hidden className="mx-1 w-px shrink-0 self-stretch bg-[var(--k-borde)]" />
        {chip(mas, () => setMas(v => !v), <><SlidersHorizontal size={k ? 20 : 15} /> Mès{extra ? ` (${extra})` : ''}</>)}
      </div>

      {mas && (
        <div className="mt-3 space-y-3 rounded-2xl bg-[var(--k-sup)] p-3 ring-1 ring-[var(--k-borde)]">
          <Grupo t="Lengua">{LENGUAS.map(l => chip(f.lengua === l, () => cambiar({ lengua: f.lengua === l ? '' : l }), l))}</Grupo>
          <Grupo t="Tèma">{tematicasUsadas(estado).map(t => chip(f.tematica === t, () => cambiar({ tematica: f.tematica === t ? '' : t }), t))}</Grupo>
          <Grupo t="Bibliotèca">
            {k && bibliotecaId
              ? <>{chip(f.biblioteca === bibliotecaId, () => cambiar({ biblioteca: bibliotecaId }), 'Aguesta')}{chip(f.biblioteca === '', () => cambiar({ biblioteca: '' }), 'Es dues')}</>
              : <>{chip(f.biblioteca === '', () => cambiar({ biblioteca: '' }), 'Es dues')}{chip(f.biblioteca === '4au', () => cambiar({ biblioteca: '4au' }), 'De 4au')}{chip(f.biblioteca === 'generau', () => cambiar({ biblioteca: 'generau' }), 'Generau')}</>}
          </Grupo>
          <Grupo t="Ordenar">
            {chip(f.orden === 'alfabetic', () => cambiar({ orden: 'alfabetic' }), 'A–Z')}
            {chip(f.orden === 'valoracions', () => cambiar({ orden: 'valoracions' }), <><Star size={k ? 20 : 15} /> Milhor avaloradi</>)}
            {chip(f.orden === 'nauetats', () => cambiar({ orden: 'nauetats' }), 'Mès naui')}
          </Grupo>
        </div>
      )}

      <div className="mt-3 flex min-h-11 flex-wrap items-center justify-between gap-2">
        <p className={`font-semibold text-[var(--k-suave)] ${k ? 'text-lg' : 'text-sm'}`} aria-live="polite">
          {lista.length} libre{lista.length === 1 ? '' : 's'}{f.pestana === 'disponibles' ? ' disponibles ara' : ''}
        </p>
        {hayFiltros && (
          <button onClick={() => { setF({ ...inicial, texto: f.texto }); setLimite(POR_PAGINA); }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 font-bold text-[var(--k-acc)] underline underline-offset-4 ${alto}`}>
            <X size={16} /> {k ? 'Tornar a començar' : 'Treir filtres'}
          </button>
        )}
      </div>

      {lista.length === 0 ? (
        <div className="mt-2 rounded-2xl bg-[var(--k-sup)] p-6 text-center ring-1 ring-[var(--k-borde)]">
          <p className={`font-bold ${k ? 'text-xl' : ''}`}>Cap libre correspon ara cerca.</p>
          {f.pestana === 'disponibles' && (
            <button onClick={() => cambiar({ pestana: 'totes' })} className={`mt-2 rounded-xl px-3 font-bold text-[var(--k-acc)] underline underline-offset-4 ${alto}`}>
              Veir tanben es libres prestadi
            </button>
          )}
        </div>
      ) : (
        <ul className={`mt-1 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 ${k ? 'lg:grid-cols-5' : 'lg:grid-cols-5 xl:grid-cols-6'}`}>
          {lista.slice(0, limite).map(t => <Tarjeta key={t.id} t={t} k={k} biblioteca={f.biblioteca} onAbrir={() => setFicha(t)} />)}
        </ul>
      )}
      {lista.length > limite && (
        <div className="mt-4 text-center">
          <button onClick={() => setLimite(l => l + POR_PAGINA)} className={`rounded-2xl bg-[var(--k-sup)] px-6 font-bold ring-1 ring-[var(--k-borde)] ${alto}`}>Veir-ne mès</button>
        </div>
      )}
      {ficha && <Ficha t={ficha} k={k} bibliotecaId={bibliotecaId} onCerrar={() => setFicha(null)} />}
    </div>
  );
}

function Grupo({ t, children }: { t: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-bold tracking-wider text-[var(--k-suave)] uppercase">{t}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** Disponibilidad resumida para la tarjeta: «Disponible ara» + dónde, o cuándo vuelve. */
function resumen(estado: ReturnType<typeof useDemo>['estado'], t: Titulo, bib: BibliotecaId | '') {
  const disp = disponibilidad(estado, t.id).filter(d => !bib || d.bibliotecaId === bib);
  const libres = disp.reduce((a, d) => a + d.disponibles, 0);
  const total = disp.reduce((a, d) => a + d.total, 0);
  const lugar = bib ? disp[0]?.lugares.find(l => l.disponibles > 0) : undefined;
  const vuelve = !libres ? properaTornada(estado, t.id, bib || undefined) : null;
  return { disp, libres, total, lugar, vuelve };
}

function Tarjeta({ t, k, biblioteca: bib, onAbrir }: { t: Titulo; k: boolean; biblioteca: BibliotecaId | ''; onAbrir: () => void }) {
  const { estado } = useDemo();
  const r = resumen(estado, t, bib);
  const val = valoracionMedia(estado, t.id);
  const u = r.lugar ? ubicacion(r.lugar.ubicacionId) : null;
  return (
    <li className="min-w-0">
      <button onClick={onAbrir} className="flex h-full w-full flex-col gap-2 rounded-2xl bg-[var(--k-sup)] p-2 text-left ring-1 ring-[var(--k-borde)] transition hover:ring-[var(--k-acc)]">
        <Portada titulo={t.titulo} autor={t.autor} color={t.color} className="w-full" />
        <div className="min-w-0 flex-1 px-1">
          <p className={`line-clamp-2 leading-snug font-bold ${k ? 'text-base' : 'text-sm'}`}>{t.titulo}</p>
          {(val.n > 0 || esNovedad(t, HOY)) && (
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5">
              {esNovedad(t, HOY) && <span className="rounded-full bg-[var(--k-estat)] px-2 py-px text-xs font-extrabold text-[var(--k-sobre)]">Nau</span>}
              {val.n > 0 && <span className="text-[var(--k-estat)]"><Estrellas media={val.media} /></span>}
            </p>
          )}
        </div>
        <div className="px-1 pb-1">
          {r.libres ? (
            <>
              <span className={`inline-flex items-center gap-1.5 rounded-full bg-[var(--k-ok-f)] px-2.5 py-1 font-bold text-[var(--k-ok-t)] ${k ? 'text-sm' : 'text-xs'}`}>
                <span className="size-2 rounded-full bg-current" /> Disponible ara
              </span>
              {u ? <p className="mt-1 flex items-start gap-1 text-xs text-[var(--k-suave)]"><MapPin size={13} className="mt-px shrink-0" />{u.zona}, estantatgèra {u.estanteria}</p>
                : !bib && <p className="mt-1 text-xs text-[var(--k-suave)]">{r.disp.filter(d => d.disponibles).map(d => d.bibliotecaId === '4au' ? '4au' : 'Generau').join(' · ')}</p>}
            </>
          ) : r.vuelve ? (
            <span className={`inline-flex rounded-full bg-[var(--k-sup2)] px-2.5 py-1 font-bold text-[var(--k-suave)] ${k ? 'text-sm' : 'text-xs'}`}>
              Prestat · torne eth {fechaCorta(r.vuelve).slice(0, 5)}
            </span>
          ) : (
            <span className={`inline-flex rounded-full bg-[var(--k-sup2)] px-2.5 py-1 font-bold text-[var(--k-suave)] ${k ? 'text-sm' : 'text-xs'}`}>Non disponible</span>
          )}
        </div>
      </button>
    </li>
  );
}

function Ficha({ t, k, bibliotecaId, onCerrar }: { t: Titulo; k: boolean; bibliotecaId?: BibliotecaId; onCerrar: () => void }) {
  const { estado } = useDemo();
  const val = valoracionMedia(estado, t.id);
  const sin = sinopsisPublica(t);
  const disp = disponibilidad(estado, t.id).sort((a, b) => Number(b.bibliotecaId === bibliotecaId) - Number(a.bibliotecaId === bibliotecaId));
  const libresAqui = disp.find(d => d.bibliotecaId === bibliotecaId)?.disponibles ?? 0;
  const vuelve = properaTornada(estado, t.id, bibliotecaId) ?? properaTornada(estado, t.id);
  return (
    <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center sm:p-4`} onClick={onCerrar}>
      <div role="dialog" aria-modal="true" aria-label={t.titulo} onClick={e => e.stopPropagation()}
        className="max-h-[94dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-[var(--k-sup)] p-4 text-[var(--k-texto)] shadow-2xl ring-1 ring-[var(--k-borde)] sm:rounded-3xl sm:p-5">
        <div className="flex gap-4">
          <Portada titulo={t.titulo} autor={t.autor} color={t.color} className="w-28 shrink-0 self-start sm:w-36" />
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <h2 className="min-w-0 flex-1 font-serif text-2xl leading-tight font-bold sm:text-3xl">{t.titulo}</h2>
              <button aria-label="Barrar" onClick={onCerrar} className={`-mt-1 -mr-1 grid shrink-0 place-items-center rounded-2xl bg-[var(--k-sup2)] ${k ? 'size-16' : 'size-11'}`}><X size={k ? 28 : 20} /></button>
            </div>
            <p className="text-[var(--k-suave)]">{t.autor}</p>
            {val.n > 0
              ? <p className="mt-1 text-sm"><span className="text-[var(--k-estat)]"><Estrellas media={val.media} /></span> <span className="text-[var(--k-suave)]">{val.media.toFixed(1)} · {val.n} valoracion{val.n === 1 ? '' : 's'}</span></p>
              : <p className="mt-1 text-sm text-[var(--k-suave)]">Encara sense valoracions</p>}
            <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-bold">
              {[t.edad, ...t.lenguas, ...t.tematicas].map(x => <span key={x} className="rounded-full bg-[var(--k-sup2)] px-2.5 py-1">{x}</span>)}
            </div>
          </div>
        </div>

        <div className={`mt-4 rounded-2xl p-3 ${libresAqui || (!bibliotecaId && disp.some(d => d.disponibles)) ? 'bg-[var(--k-ok-f)]' : 'bg-[var(--k-sup2)]'}`}>
          <p className="text-lg font-extrabold">
            {k && libresAqui ? 'Disponible ara: cerca-lo ena prestatgèra e escaneja-lo entà manlevar-lo.'
              : disp.some(d => d.disponibles) ? 'Disponible ara' : vuelve ? `Prestat: torne eth ${fechaCorta(vuelve)}` : disp.length ? 'Ara non ei disponible' : 'Cap exemplar en circulacion'}
          </p>
          {disp.length > 0 && (
            <ul className="mt-1 space-y-1">
              {disp.flatMap(d => d.lugares.map(l => (
                <li key={l.ubicacionId} className="flex items-start gap-2 text-sm">
                  <MapPin size={16} className="mt-0.5 shrink-0" />
                  <span className="min-w-0 flex-1">{textoUbicacion(l.ubicacionId)}</span>
                  <span className="shrink-0 font-bold">{l.disponibles}/{l.total}</span>
                </li>
              )))}
            </ul>
          )}
          {k && bibliotecaId && !libresAqui && disp.some(d => d.bibliotecaId !== bibliotecaId && d.disponibles) && (
            <p className="mt-1 text-sm font-semibold">Ei disponible ena {biblioteca(estado, disp.find(d => d.bibliotecaId !== bibliotecaId)!.bibliotecaId).nombre}.</p>
          )}
        </div>

        <h3 className="mt-4 font-serif text-lg font-bold">De qué parla</h3>
        <p className="mt-1 leading-relaxed">{sin ?? <span className="text-[var(--k-suave)] italic">Encara non i a sinòpsi en aranés.</span>}</p>
        {!k && <p className="mt-3 text-xs text-[var(--k-suave)]">{t.editorial}{t.isbn ? ` · ISBN ${t.isbn}` : ' · sense ISBN'}</p>}
      </div>
    </div>
  );
}
