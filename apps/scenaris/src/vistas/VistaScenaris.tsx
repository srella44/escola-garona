import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronRight, LayoutGrid } from 'lucide-react';
import { ESCENARIOS, TRIMESTRES, type Participacion } from '../demo/datos';
import { useDemo } from '../demo/store';
import { alumno, claseDe, contarEstados } from '../demo/logica';
import { useSesion } from '../sesion';
import { alumnosDeClase, nombresResponsables, turnosDe } from '../componentes/comun';
import { Cabecera, Chips, EstadoChip, Etiqueta, Tarjeta } from '../ui';

type Filtro = 'toti' | Participacion['estado'];

/** «Es mèns scenaris» (los que imparto) o «Scenari» (catálogo completo): alumnado por trimestre y turno. */
export function VistaScenaris({ mios = false }: { mios?: boolean }) {
  const { estado } = useDemo();
  const { yo, ir } = useSesion();
  const [filtro, setFiltro] = useState<Filtro>('toti');
  const lista = mios && yo.rol !== 'admin' ? ESCENARIOS.filter(e => e.responsables.includes(yo.id)) : ESCENARIOS;
  const [abierto, setAbierto] = useState<string | null>(lista[0]?.id ?? null);
  const [tri, setTri] = useState('t1');
  const todas = estado.participaciones.filter(p => lista.some(e => e.id === p.escenarioId));
  const c = contarEstados(todas);

  return (
    <div className="space-y-4">
      <Cabecera titulo={mios ? 'Es mèns scenaris' : 'Scenari'} icono={mios ? <BookOpen /> : <LayoutGrid />}
        subtitulo={mios ? 'Es scenaris qu’impartisses, per trimèstre e torn.' : 'Toti es scenaris des tòns cicles, per classa e torn.'} />
      {!lista.length && <Tarjeta><p className="text-sm text-suau">Non ès responsable de cap de scenari. Es responsables se configuren per scenari e etapa.</p></Tarjeta>}
      {lista.length > 0 && (
        <Chips valor={filtro} onCambio={setFiltro} opciones={[
          { v: 'toti', t: 'Toti', n: todas.length }, { v: 'Pendent', t: 'Pendents', n: c.Pendent },
          { v: 'En cors', t: 'En cors', n: c['En cors'] }, { v: 'Acabada', t: 'Avaloradi', n: c.Acabada },
        ]} />
      )}
      {lista.map(e => {
        const parts = estado.participaciones.filter(p => p.escenarioId === e.id);
        const ce = contarEstados(parts);
        const open = abierto === e.id;
        return (
          <div key={e.id} className="overflow-hidden rounded-2xl bg-superficie shadow-sm ring-1 ring-linha" style={{ borderTop: `4px solid ${e.color}` }}>
            <button type="button" onClick={() => setAbierto(open ? null : e.id)} aria-expanded={open}
              className="flex min-h-16 w-full items-center gap-3 p-4 text-left">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl text-2xl" style={{ background: e.color + '22' }}>{e.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 font-bold">{e.nombre} <Etiqueta tono="ok">Cicle superior</Etiqueta></span>
                <span className="block text-xs text-suau">{ce.Pendent} pend. · {ce['En cors']} en cors · {ce.Acabada} avaloradi</span>
              </span>
              <ChevronDown size={18} className={`shrink-0 text-suau transition ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
              <div className="border-t border-linha p-4 pt-3">
                {!mios && <p className="mb-2 text-sm text-suau">{e.descripcion} · <b>{e.espacio}</b> · Responsables: {nombresResponsables(e.responsables)}</p>}
                <Chips valor={tri} onCambio={setTri} opciones={TRIMESTRES.map(t => ({ v: t.id, t: t.nombre, n: parts.filter(p => p.trimestreId === t.id).length }))} />
                <div className="mt-3 space-y-2">
                  {turnosDe(estado, tri).map(t => {
                    const pt = parts.filter(p => p.trimestreId === tri && p.turno === t.numero && (filtro === 'toti' || p.estado === filtro));
                    return (
                      <div key={t.id} className="rounded-xl ring-1 ring-linha">
                        <p className="flex justify-between px-3 py-2 text-sm font-semibold"><span>{t.nombre}</span><span className="text-suau">{pt.length} alumnes</span></p>
                        {!pt.length && <p className="border-t border-linha px-3 py-2 text-sm text-suau italic">Sense alumnes assignadi</p>}
                        <ul className="divide-y divide-linha border-t border-linha">
                          {pt.map(p => (
                            <li key={p.id}>
                              <button type="button" onClick={() => ir({ v: 'ficha', alumnoId: p.alumnoId, lista: alumnosDeClase(claseDe(p.alumnoId).id).map(a => a.id), trimestreId: p.trimestreId, partId: p.id })}
                                className="flex min-h-12 w-full items-center gap-2 px-3 text-left hover:bg-fons">
                                <span className="flex-1 text-sm font-semibold">{alumno(p.alumnoId).nombre} <span className="font-normal text-suau">· {claseDe(p.alumnoId).nombre}</span></span>
                                <EstadoChip estado={p.estado} /><ChevronRight size={15} className="text-suau" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                  {!turnosDe(estado, tri).length && <p className="text-sm text-suau italic">Encara non i a torns en aguest trimèstre.</p>}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
