import { useState } from 'react';
import { FileCheck2 } from 'lucide-react';
import { ETAPAS, etapaDe, pl, resumenInformesClase } from '@garona/reglas-escenarios';
import { useDatos } from '../../datos';
import { clasesConAlumnos } from '../../componentes/comun';
import { ListaInformesClase, SelectorTrimestreInformes, trimestreInicialInformes } from '../../componentes/ListaInformes';
import { Vacio } from '../../ui';
import { CabeceraConsola } from './Consola';

/*
 * Consòla › Informes deth centre (dirección y administración; pedido del usuario, 2026-12-04): los informes de
 * todas las clases. Trimestre arriba; la clase se elige en una cuadrícula por etapa (Infantila, Cicle iniciau,
 * Cicle superior) con la etiqueta entera («4au B», nunca partida) y su avance (validats/total y cuántos hay por
 * revisar); debajo, la lista de siempre. Abrir el informe de una clase que no es de su tutoría pide «Confirmar era
 * excepcion» al editar (poderInforme), como siempre.
 */
export function VistaConsolaInformes({ claseInicial, trimestreInicial }: { claseInicial?: string; trimestreInicial?: string }) {
  const { estado } = useDatos();
  const clases = clasesConAlumnos(estado);
  const [tri, setTri] = useState(() => trimestreInicial ?? trimestreInicialInformes(estado));
  const primeraPorRevisar = clases.find(c => resumenInformesClase(estado, c.id, tri).entaRevisar > 0)?.id;
  const [claseSel, setClase] = useState(claseInicial ?? primeraPorRevisar ?? clases[0]?.id ?? '');
  const claseId = clases.some(c => c.id === claseSel) ? claseSel : clases[0]?.id ?? '';
  const clase = clases.find(c => c.id === claseId);
  const total = clases.reduce((n, c) => n + resumenInformesClase(estado, c.id, tri).entaRevisar, 0);

  return (
    <div className="space-y-3">
      <CabeceraConsola titulo="Informes deth centre" icono={<FileCheck2 />}
        subtitulo={`${pl(clases.length, 'classa', 'classes')} · ${total ? `${pl(total, 'informe', 'informes')} entà revisar` : 'arren entà revisar'}`} />
      <SelectorTrimestreInformes tri={tri} onCambio={setTri} />
      {!clases.length ? <Vacio>Encara non i a alumnat.</Vacio> : (
        <>
          <div className="space-y-2" role="group" aria-label="Classa">
            {ETAPAS.map(et => {
              const deEtapa = clases.filter(c => etapaDe(c.nivel) === et);
              if (!deEtapa.length) return null;
              return (
                <section key={et}>
                  <h2 className="mb-1 px-1 text-xs font-black tracking-wider text-suau uppercase">{et}</h2>
                  <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-6" aria-label={et}>
                    {deEtapa.map(c => {
                      const r = resumenInformesClase(estado, c.id, tri);
                      const sel = c.id === claseId;
                      return (
                        <li key={c.id}>
                          <button type="button" aria-pressed={sel} onClick={() => setClase(c.id)}
                            aria-label={`${c.nombre}: ${r.validats} de ${r.total} validats${r.entaRevisar ? `, ${r.entaRevisar} entà revisar` : ''}`}
                            className={`relative flex min-h-14 w-full flex-col items-center justify-center rounded-2xl border-2 px-1 py-1.5 transition ${sel ? 'border-blau bg-blau text-white' : 'border-linha bg-superficie text-tinta hover:bg-fons'}`}>
                            <span className="text-sm font-black whitespace-nowrap">{c.nombre}</span>
                            <span className={`text-[11px] font-bold whitespace-nowrap ${sel ? 'text-white/85' : 'text-suau'}`}>{r.validats}/{r.total} validats</span>
                            {r.entaRevisar > 0 && (
                              <span className="absolute -top-1.5 -right-1 min-w-5 rounded-full bg-avis-viu px-1.5 text-center text-[11px] leading-5 font-black text-irange-tinta" aria-hidden>{r.entaRevisar}</span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
          {clase && (
            <section className="space-y-2">
              <h2 className="px-1 text-lg font-black">{clase.nombre}</h2>
              <ListaInformesClase claseId={clase.id} tri={tri} />
            </section>
          )}
        </>
      )}
    </div>
  );
}
