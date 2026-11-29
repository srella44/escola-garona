import { useState } from 'react';
import { Bot, ChevronDown, Eye, EyeOff, Search } from 'lucide-react';
import { ACTOR, HOY, type Titulo } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  ETIQUETA_ESTADO, TONO_ESTADO, biblioteca, marcarColocado, reactivarEjemplar, sinopsisPublica, textoUbicacion, verificarSinopsis,
} from '../demo/logica';
import { Boton, Etiqueta, Pestanas, Portada, Tarjeta } from '../ui';

export type FiltroTitulos = 'toti' | 'revision' | 'senseIsbn';

export function ConsolaTitulos({ inicial = 'toti' }: { inicial?: FiltroTitulos }) {
  const { estado } = useDemo();
  const [texto, setTexto] = useState('');
  const [filtro, setFiltro] = useState<FiltroTitulos>(inicial);
  const [abierto, setAbierto] = useState<string | null>(null);
  const q = texto.trim().toLowerCase();
  const lista = estado.titulos
    .filter(t => filtro !== 'revision' || t.sinopsis?.revision === 'Pendent de revision')
    .filter(t => filtro !== 'senseIsbn' || !t.isbn)
    .filter(t => !q || [t.titulo, t.autor, t.isbn ?? '', ...estado.ejemplares.filter(e => e.tituloId === t.id).map(e => e.codigo)].join(' ').toLowerCase().includes(q))
    .sort((a, b) => a.titulo.localeCompare(b.titulo, 'oc'));

  return (
    <div>
      <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-center">
        <Pestanas valor={filtro} onCambio={setFiltro} opciones={[
          { v: 'toti', t: 'Toti', n: estado.titulos.length },
          { v: 'revision', t: 'Sinòpsi d’IA per revisar', n: estado.titulos.filter(t => t.sinopsis?.revision === 'Pendent de revision').length },
          { v: 'senseIsbn', t: 'Sense ISBN', n: estado.titulos.filter(t => !t.isbn).length },
        ]} />
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Cercar títols</span>
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-suau" />
          <input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Títol, autor, ISBN o còdi d’exemplar"
            className="min-h-11 w-full rounded-xl bg-superficie pr-3 pl-9 text-sm ring-1 ring-linha" />
        </label>
      </div>
      <ul className="space-y-2">
        {lista.map(t => <FilaTitulo key={t.id} t={t} abierto={abierto === t.id} alternar={() => setAbierto(abierto === t.id ? null : t.id)} />)}
      </ul>
    </div>
  );
}

function EstadoSinopsis({ t }: { t: Titulo }) {
  if (!t.sinopsis) return <Etiqueta>Sense sinòpsi</Etiqueta>;
  if (t.sinopsis.revision === 'Verificada') return <Etiqueta tono="ok"><Eye size={12} /> Verificada · publicada</Etiqueta>;
  return <Etiqueta tono="avis"><EyeOff size={12} /> Pendent de revision · non publicada</Etiqueta>;
}

function FilaTitulo({ t, abierto, alternar }: { t: Titulo; abierto: boolean; alternar: () => void }) {
  const { estado, set, avisar } = useDemo();
  const ejs = estado.ejemplares.filter(e => e.tituloId === t.id);
  const [borrador, setBorrador] = useState(t.sinopsis?.texto ?? '');
  return (
    <li>
      <Tarjeta className="p-0">
        <button onClick={alternar} aria-expanded={abierto} className="flex w-full items-center gap-3 p-3 text-left">
          <Portada titulo={t.titulo} color={t.color} compacta className="w-12 shrink-0 p-1" />
          <div className="min-w-0 flex-1">
            <p className="font-bold">{t.titulo}</p>
            <p className="truncate text-xs text-suau">{t.autor} · {t.isbn ? `ISBN ${t.isbn}` : 'sense ISBN'} · {ejs.length} exemplar{ejs.length === 1 ? '' : 's'}</p>
            <div className="mt-1"><EstadoSinopsis t={t} /></div>
          </div>
          <ChevronDown size={20} className={`shrink-0 text-suau transition ${abierto ? 'rotate-180' : ''}`} />
        </button>
        {abierto && (
          <div className="border-t border-linha p-3 sm:p-4">
            <h4 className="text-sm font-bold">Sinòpsi en aranés</h4>
            {t.sinopsis?.origen === 'IA · Originala' && t.sinopsis.revision !== 'Verificada' && (
              <p className="mt-1 flex items-start gap-1.5 rounded-xl bg-avis-suau px-3 py-2 text-xs font-semibold text-avis">
                <Bot size={14} className="mt-0.5 shrink-0" /> Borrador generat per IA. Non se publicarà en catalòg enquia que ua persona lo revise e lo verifique.
              </p>
            )}
            <textarea value={borrador} onChange={e => setBorrador(e.target.value)} rows={4} placeholder="Escriu ua sinòpsi en aranés…"
              className="mt-2 w-full rounded-xl bg-superficie p-3 text-sm ring-1 ring-linha" />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Boton disabled={!borrador.trim() || (t.sinopsis?.revision === 'Verificada' && borrador === t.sinopsis.texto)} onClick={() => {
                const r = verificarSinopsis(estado, ACTOR, t.id, borrador.trim());
                if (!r.ok) return avisar('error', r.mensaje);
                set(r.estado); avisar('ok', 'Sinòpsi verificada e publicada en catalòg.');
              }}>Verificar e publicar</Boton>
              <span className="text-xs text-suau">Origin: {t.sinopsis?.origen ?? '—'} · Catalòg public: {sinopsisPublica(t) ? 'se ve' : 'non se ve'}</span>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <div><dt className="text-xs font-semibold text-suau">Editoriau</dt><dd>{t.editorial}</dd></div>
              <div><dt className="text-xs font-semibold text-suau">Lengua</dt><dd>{t.lenguas.join(', ')}</dd></div>
              <div><dt className="text-xs font-semibold text-suau">Edat</dt><dd>{t.edad}</dd></div>
              <div><dt className="text-xs font-semibold text-suau">Categoria</dt><dd>{t.tematicas.join(', ')}</dd></div>
            </dl>

            <h4 className="mt-4 mb-1 text-sm font-bold">Exemplars</h4>
            <ul className="divide-y divide-linha">
              {ejs.map(e => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm"><span className="font-mono font-semibold">{e.codigo}</span> <Etiqueta tono={TONO_ESTADO[e.estado]}>{ETIQUETA_ESTADO[e.estado]}</Etiqueta></p>
                    <p className="text-xs text-suau">{biblioteca(estado, e.bibliotecaId).nombre} · {textoUbicacion(e.ubicacionId, false)} · {e.fondo}</p>
                  </div>
                  {e.estado === 'inactivo' && (
                    <Boton variante="secundario" onClick={() => {
                      const r = reactivarEjemplar(estado, ACTOR, e.id, HOY);
                      if (!r.ok) return avisar('error', r.mensaje);
                      set(r.estado); avisar('ok', `${e.codigo} torna a circulacion.`);
                    }}>Tornar a circulacion</Boton>
                  )}
                  {e.estado === 'pendienteColocar' && (
                    <Boton variante="secundario" onClick={() => {
                      const r = marcarColocado(estado, ACTOR, e.id);
                      if (r.ok) { set(r.estado); avisar('ok', `${e.codigo} plaçat.`); }
                    }}>Plaçat</Boton>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Tarjeta>
    </li>
  );
}
