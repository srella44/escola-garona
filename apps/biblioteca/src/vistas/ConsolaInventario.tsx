import { useState } from 'react';
import { ScanLine } from 'lucide-react';
import { ACTOR, HOY, type BibliotecaId } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  cerrarInventario, ejemplar, iniciarInventario, registrarLectura, resumenInventario, textoUbicacion, tituloDeEjemplar,
} from '../demo/logica';
import { Boton, Etiqueta, Tarjeta } from '../ui';

export function ConsolaInventario() {
  const { estado, set, avisar } = useDemo();
  const [bib, setBib] = useState<BibliotecaId>('generau');
  const [codigo, setCodigo] = useState('');
  const ses = [...estado.inventarios].reverse().find(i => i.bibliotecaId === bib && i.estado === 'iniciada');

  return (
    <div>
      <div role="group" aria-label="Bibliotèca" className="mb-3 inline-flex rounded-xl bg-superficie p-1 ring-1 ring-linha">
        {(['4au', 'generau'] as const).map(id => (
          <button key={id} onClick={() => setBib(id)} aria-pressed={bib === id}
            className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${bib === id ? 'bg-petroli text-white' : 'text-suau'}`}>
            {id === '4au' ? 'Bibliotèca de 4au' : 'Bibliotèca generau'}
          </button>
        ))}
      </div>
      {!ses ? (
        <Tarjeta>
          <p className="text-sm text-suau">Non i a cap inventari dubèrt en aguesta bibliotèca.</p>
          <Boton className="mt-3" onClick={() => set(iniciarInventario(estado, ACTOR, bib, `${HOY}T${new Date().toTimeString().slice(0, 5)}`))}>Començar inventari</Boton>
        </Tarjeta>
      ) : (() => {
        const r = resumenInventario(estado, ses.id);
        const leer = (c: string) => {
          const x = registrarLectura(estado, ACTOR, ses.id, c);
          if (!x.ok) return avisar('error', x.mensaje);
          set(x.estado); setCodigo(''); avisar('ok', `${c.toUpperCase()} · ${x.hallazgo}`);
        };
        const sugeridos = r.noLocalizados.slice(0, 4).map(e => e.codigo);
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {([
                ['Esperadi', r.esperados, ''], ['Comprovadi', r.comprobados, 'text-ok'], ['En prèstec', r.enPrestamo, ''],
                ['Pendenti', r.pendientes, 'text-avis'], ['Non localizadi', r.noLocalizados.length, 'text-error'],
                ['Ubicacion incorrècta', r.ubicacionIncorrecta, 'text-avis'], ['Incidéncies dubèrtes', r.incidencias, 'text-error'],
              ] as [string, number, string][]).map(([t, n, c]) => (
                <Tarjeta key={t} className="p-3"><p className="text-xs font-semibold text-suau">{t}</p><p className={`text-2xl font-extrabold ${c}`}>{n}</p></Tarjeta>
              ))}
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <Tarjeta>
                <h3 className="mb-1 font-bold">Escanejar exemplars</h3>
                <p className="mb-3 text-xs text-suau">Session començada {ses.inicio.replace('T', ' ')} · totes es ubicacions. Era session non marque arren coma perdut.</p>
                <form className="flex flex-col gap-2 sm:flex-row" onSubmit={e => { e.preventDefault(); if (codigo.trim()) leer(codigo); }}>
                  <label className="relative min-w-0 flex-1">
                    <span className="sr-only">Còdi der exemplar</span>
                    <ScanLine size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-suau" />
                    <input value={codigo} onChange={e => setCodigo(e.target.value)} placeholder="Còdi der exemplar"
                      className="min-h-11 w-full rounded-xl bg-superficie pr-3 pl-9 font-mono text-sm uppercase ring-1 ring-linha" />
                  </label>
                  <Boton type="submit">Enregistrar</Boton>
                </form>
                {sugeridos.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {sugeridos.map(c => <button key={c} onClick={() => leer(c)} className="min-h-11 rounded-xl bg-fons px-3 font-mono text-sm ring-1 ring-linha hover:bg-petroli/5">{c}</button>)}
                  </div>
                )}
                <h4 className="mt-4 mb-1 text-sm font-bold">Comprovadi</h4>
                <ul className="divide-y divide-linha text-sm">
                  {ses.lecturas.map(l => (
                    <li key={l.ejemplarId} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                      <span className="min-w-0"><span className="font-mono">{ejemplar(estado, l.ejemplarId).codigo}</span> · {tituloDeEjemplar(estado, l.ejemplarId).titulo}</span>
                      <Etiqueta tono={l.hallazgo === 'Localizat' ? 'ok' : 'avis'}>{l.hallazgo}</Etiqueta>
                    </li>
                  ))}
                </ul>
              </Tarjeta>
              <Tarjeta>
                <h3 className="mb-2 font-bold">Non localizadi</h3>
                {r.noLocalizados.length === 0 ? <p className="text-sm text-suau">Tot comprovat.</p> : (
                  <ul className="divide-y divide-linha text-sm">
                    {r.noLocalizados.map(e => (
                      <li key={e.id} className="py-1.5">
                        <p><span className="font-mono">{e.codigo}</span> · {tituloDeEjemplar(estado, e.id).titulo}</p>
                        <p className="text-xs text-suau">{textoUbicacion(e.ubicacionId, false)}</p>
                      </li>
                    ))}
                  </ul>
                )}
                <Boton variante="secundario" className="mt-4" onClick={() => { set(cerrarInventario(estado, ACTOR, ses.id)); avisar('ok', 'Inventari barrat.'); }}>Barrar session</Boton>
              </Tarjeta>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
