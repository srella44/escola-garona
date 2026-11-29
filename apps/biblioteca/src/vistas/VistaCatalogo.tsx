import { useState } from 'react';
import { MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import { CICLOS, HOY, LENGUAS, type BibliotecaId, type Titulo } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  FILTROS_VACIOS, biblioteca, catalogo, disponibilidad, esNovedad, sinopsisPublica, tematicasUsadas, textoUbicacion,
  valoracionMedia, type FiltrosCatalogo,
} from '../demo/logica';
import { Boton, Estrellas, Etiqueta, Modal, Pestanas, Portada, Selector } from '../ui';

const POR_PAGINA = 12;

/** Catálogo público de las dos bibliotecas. En el quiosco llega con la biblioteca fijada como filtro inicial. */
export function VistaCatalogo({ bibliotecaInicial }: { bibliotecaInicial?: BibliotecaId }) {
  const { estado } = useDemo();
  const [f, setF] = useState<FiltrosCatalogo>({ ...FILTROS_VACIOS, biblioteca: bibliotecaInicial ?? '' });
  const [verFiltros, setVerFiltros] = useState(false);
  const [limite, setLimite] = useState(POR_PAGINA);
  const [ficha, setFicha] = useState<Titulo | null>(null);
  const cambiar = (p: Partial<FiltrosCatalogo>) => { setF({ ...f, ...p }); setLimite(POR_PAGINA); };
  const lista = catalogo(estado, f, HOY);
  const activos = [f.tematica, f.lengua, f.ciclo, f.biblioteca, f.orden !== 'alfabetic' ? 'o' : ''].filter(Boolean).length;

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-2xl font-extrabold">Catalòg des bibliotèques</h1>
        <p className="text-sm text-suau">Bibliotèca de 4au e Bibliotèca generau · {estado.titulos.length} títols</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Cerca</span>
          <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-suau" />
          <input value={f.texto} onChange={e => cambiar({ texto: e.target.value })} placeholder="Cerca per títol, autor, tematica o ISBN"
            className="min-h-12 w-full rounded-xl bg-superficie pr-3 pl-10 text-sm ring-1 ring-linha" />
        </label>
        <Boton variante="secundario" onClick={() => setVerFiltros(v => !v)} aria-expanded={verFiltros}>
          <SlidersHorizontal size={16} /> Filtres{activos ? ` (${activos})` : ''}
        </Boton>
      </div>

      {verFiltros && (
        <div className="mt-3 grid grid-cols-1 gap-3 rounded-2xl bg-superficie p-4 ring-1 ring-linha sm:grid-cols-2 lg:grid-cols-5">
          <Selector etiqueta="Bibliotèca" valor={f.biblioteca} onCambio={v => cambiar({ biblioteca: v })}
            opciones={[{ v: '', t: 'Es dues' }, { v: '4au', t: 'Bibliotèca de 4au' }, { v: 'generau', t: 'Bibliotèca generau' }]} />
          <Selector etiqueta="Categoria" valor={f.tematica} onCambio={v => cambiar({ tematica: v })}
            opciones={[{ v: '', t: 'Totes' }, ...tematicasUsadas(estado).map(t => ({ v: t, t }))]} />
          <Selector etiqueta="Lengua" valor={f.lengua} onCambio={v => cambiar({ lengua: v })}
            opciones={[{ v: '' as const, t: 'Totes' }, ...LENGUAS.map(l => ({ v: l, t: l }))]} />
          <Selector etiqueta="Cicle recomanat" valor={f.ciclo} onCambio={v => cambiar({ ciclo: v })}
            opciones={[{ v: '' as const, t: 'Toti' }, ...CICLOS.map(c => ({ v: c, t: c }))]} />
          <Selector etiqueta="Ordenar" valor={f.orden} onCambio={v => cambiar({ orden: v })}
            opciones={[{ v: 'alfabetic', t: 'Alfabetic' }, { v: 'valoracions', t: 'Milhor avaloradi' }, { v: 'nauetats', t: 'Mès naui' }]} />
          {activos > 0 && (
            <Boton variante="suave" className="sm:col-span-2 lg:col-span-5 lg:justify-self-end"
              onClick={() => cambiar({ ...FILTROS_VACIOS, texto: f.texto, pestana: f.pestana })}><X size={15} /> Netejar filtres</Boton>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Pestanas valor={f.pestana} onCambio={v => cambiar({ pestana: v })} opciones={[
          { v: 'totes', t: 'Toti es libres' }, { v: 'nauetats', t: 'Nauetats' }, { v: 'disponibles', t: 'Disponibles' },
        ]} />
        <p className="text-sm font-semibold text-suau">{lista.length} títols</p>
      </div>

      {lista.length === 0 ? (
        <p className="mt-8 rounded-2xl bg-superficie p-6 text-center text-suau ring-1 ring-linha">Cap títol correspon ara cerca.</p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {lista.slice(0, limite).map(t => <TarjetaTitulo key={t.id} t={t} onAbrir={() => setFicha(t)} />)}
        </ul>
      )}
      {lista.length > limite && (
        <div className="mt-4 text-center"><Boton variante="secundario" onClick={() => setLimite(l => l + POR_PAGINA)}>Veir-ne mès</Boton></div>
      )}

      {ficha && <FichaTitulo t={ficha} onCerrar={() => setFicha(null)} />}
    </div>
  );
}

function TarjetaTitulo({ t, onAbrir }: { t: Titulo; onAbrir: () => void }) {
  const { estado } = useDemo();
  const disp = disponibilidad(estado, t.id);
  const libres = disp.reduce((a, d) => a + d.disponibles, 0);
  const total = disp.reduce((a, d) => a + d.total, 0);
  const val = valoracionMedia(estado, t.id);
  return (
    <li>
      <button onClick={onAbrir} className="flex h-full w-full flex-col gap-2 rounded-2xl bg-superficie p-2.5 text-left shadow-sm ring-1 ring-linha transition hover:ring-petroli">
        <Portada titulo={t.titulo} color={t.color} className="w-full" />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-bold leading-snug">{t.titulo}</p>
          <p className="truncate text-xs text-suau">{t.autor}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Etiqueta tono={libres ? 'ok' : total ? 'petroli' : 'neutro'}>{libres ? 'Disponible' : total ? 'Prestat' : 'Non disponible'}</Etiqueta>
          {esNovedad(t, HOY) && <Etiqueta tono="avis">Nau</Etiqueta>}
          {val.n > 0 && <Estrellas media={val.media} />}
        </div>
      </button>
    </li>
  );
}

function FichaTitulo({ t, onCerrar }: { t: Titulo; onCerrar: () => void }) {
  const { estado } = useDemo();
  const val = valoracionMedia(estado, t.id);
  const sin = sinopsisPublica(t);
  const disp = disponibilidad(estado, t.id);
  return (
    <Modal titulo={t.titulo} onCerrar={onCerrar}>
      <div className="flex gap-4">
        <Portada titulo={t.titulo} color={t.color} className="w-24 shrink-0 self-start" />
        <div className="min-w-0 text-sm">
          <p className="font-semibold">{t.autor}</p>
          <p className="text-suau">{t.editorial}{t.isbn ? ` · ISBN ${t.isbn}` : ' · sense ISBN'}</p>
          {val.n > 0 ? <p className="mt-1"><Estrellas media={val.media} /> <span className="text-xs text-suau">{val.media.toFixed(1)}/5 · {val.n} valoracions</span></p>
            : <p className="mt-1 text-xs text-suau">Encara sense valoracions</p>}
          <div className="mt-2 flex flex-wrap gap-1">{t.tematicas.map(x => <Etiqueta key={x}>{x}</Etiqueta>)}</div>
        </div>
      </div>
      <h3 className="mt-4 text-sm font-bold">Sinòpsi</h3>
      <p className="text-sm text-tinta/90">{sin ?? <span className="text-suau italic">Sinòpsi en aranés pendent de completar.</span>}</p>
      <dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
        <div><dt className="text-xs font-semibold text-suau">Edat recomanada</dt><dd>{t.edad}</dd></div>
        <div><dt className="text-xs font-semibold text-suau">Cicles recomanadi</dt><dd>{t.ciclos.join(', ')}</dd></div>
        <div><dt className="text-xs font-semibold text-suau">Lengua</dt><dd>{t.lenguas.join(', ')}</dd></div>
      </dl>
      <h3 className="mt-4 text-sm font-bold">A on ei</h3>
      {disp.length === 0 ? <p className="text-sm text-suau">Cap exemplar en circulacion.</p> : (
        <ul className="mt-1 space-y-2">
          {disp.map(d => (
            <li key={d.bibliotecaId} className="rounded-xl bg-fons p-3">
              <p className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
                {biblioteca(estado, d.bibliotecaId).nombre}
                <Etiqueta tono={d.disponibles ? 'ok' : 'petroli'}>{d.disponibles}/{d.total} disponibles</Etiqueta>
              </p>
              <ul className="mt-1 space-y-1">
                {d.lugares.map(l => (
                  <li key={l.ubicacionId} className="flex gap-1.5 text-xs text-suau">
                    <MapPin size={13} className="mt-0.5 shrink-0" /> {textoUbicacion(l.ubicacionId, false)} · {l.disponibles}/{l.total}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
