import { useState } from 'react';
import { Search } from 'lucide-react';
import { HOY, type BibliotecaId } from '../demo/datos';
import { useDemo } from '../demo/store';
import { biblioteca, diasEntre, ejemplar, fechaCorta, lector, listaPrestamos, tituloDeEjemplar, type FiltroEstadoPrestamo } from '../demo/logica';
import { Etiqueta, Pestanas, Selector, Tarjeta } from '../ui';

export function ConsolaPrestamos({ inicial = 'actius' }: { inicial?: FiltroEstadoPrestamo }) {
  const { estado } = useDemo();
  const [f, setF] = useState<{ estado: FiltroEstadoPrestamo; biblioteca: BibliotecaId | ''; texto: string }>({ estado: inicial, biblioteca: '', texto: '' });
  const lista = listaPrestamos(estado, f, HOY);
  const cuenta = (e: FiltroEstadoPrestamo) => listaPrestamos(estado, { ...f, estado: e, texto: '' }, HOY).length;

  return (
    <div>
      <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-end">
        <Pestanas valor={f.estado} onCambio={v => setF({ ...f, estado: v })} opciones={[
          { v: 'actius', t: 'Actius', n: cuenta('actius') }, { v: 'vencudi', t: 'Vençudi', n: cuenta('vencudi') },
          { v: 'tornadi', t: 'Tornadi', n: cuenta('tornadi') }, { v: 'anullats', t: 'Desfèti', n: cuenta('anullats') }, { v: 'toti', t: 'Toti', n: cuenta('toti') },
        ]} />
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-[12rem_1fr]">
          <Selector etiqueta="Bibliotèca" valor={f.biblioteca} onCambio={v => setF({ ...f, biblioteca: v })}
            opciones={[{ v: '', t: 'Es dues' }, { v: '4au', t: 'Bibliotèca de 4au' }, { v: 'generau', t: 'Bibliotèca generau' }]} />
          <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-suau">Cercar
            <span className="relative">
              <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
              <input value={f.texto} onChange={e => setF({ ...f, texto: e.target.value })} placeholder="Persona, grop, libre, còdi…"
                className="min-h-11 w-full rounded-xl bg-superficie pr-3 pl-9 text-sm font-medium text-tinta ring-1 ring-linha" />
            </span>
          </label>
        </div>
      </div>

      <Tarjeta className="p-0">
        {lista.length === 0 ? <p className="p-4 text-sm text-suau">Cap prèstec damb aguesti filtres.</p> : (
          <ul className="divide-y divide-linha">
            {lista.map(p => {
              const t = tituloDeEjemplar(estado, p.ejemplarId);
              const l = lector(estado, p.lectorId);
              const retraso = p.estado === 'activo' ? diasEntre(p.vence, HOY) : 0;
              return (
                <li key={p.id} className="grid gap-1 px-4 py-3 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-4">
                  <div className="min-w-0">
                    <p className="font-semibold">{t.titulo}</p>
                    <p className="text-xs text-suau">
                      <span className="font-mono">{ejemplar(estado, p.ejemplarId).codigo}</span> · {biblioteca(estado, p.bibliotecaId).nombre} · <span className="font-mono">{p.id}</span>{p.quioscoId === 'consola' ? ' · taulell' : ''}
                    </p>
                    <p className="text-sm">{l.nombre} <span className="text-suau">· {l.grupo} · {l.carnet}</span></p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <span className="text-xs text-suau">{fechaCorta(p.fecha)} → {fechaCorta(p.vence)}{p.prorrogas ? ' · prorrogat' : ''}</span>
                    {p.estado === 'anulado' ? <Etiqueta>Desfèt</Etiqueta>
                      : p.estado === 'devuelto' ? <Etiqueta>Tornat {fechaCorta(p.devuelto!)}</Etiqueta>
                      : retraso > 0 ? <Etiqueta tono="error">Vençut · {retraso} dies</Etiqueta>
                        : <Etiqueta tono="ok">Actiu</Etiqueta>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Tarjeta>
    </div>
  );
}
