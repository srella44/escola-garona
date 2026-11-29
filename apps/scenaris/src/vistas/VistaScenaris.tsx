import { useState } from 'react';
import { BookOpen, LayoutGrid } from 'lucide-react';
import { ESCENARIOS, TRIMESTRES } from '../demo/datos';
import { useDemo } from '../demo/store';
import { contarEstados } from '../demo/logica';
import { useSesion } from '../sesion';
import { ListaGrupos, abierta, agrupar, nombresResponsables } from '../componentes/comun';
import { Cabecera, Chips, LeyendaPuntos, Segmentado, Vacio } from '../ui';

/*
 * «Es mèns scenaris» (los que imparto) o «Scenari» (catálogo completo).
 * En Zite: un acordeón por escenario, dentro pestañas de trimestre y una lista por turno
 * (con «Sense alumnes assignadi» repetido). Aquí: trimestre arriba una sola vez y, por
 * escenario, una fila por turno con un punto por alumno y botón directo a evaluar.
 */
export function VistaScenaris({ mios = false }: { mios?: boolean }) {
  const { estado } = useDemo();
  const { yo } = useSesion();
  const lista = mios && yo.rol !== 'admin' ? ESCENARIOS.filter(e => e.responsables.includes(yo.id)) : ESCENARIOS;
  const [tri, setTri] = useState(() => TRIMESTRES.find(t => estado.participaciones.some(p => p.trimestreId === t.id && abierta(p)
    && lista.some(e => e.id === p.escenarioId)))?.id ?? 't1');
  const [soloPend, setSoloPend] = useState<'toti' | 'pend'>('toti');
  const deTri = estado.participaciones.filter(p => p.trimestreId === tri && lista.some(e => e.id === p.escenarioId));

  return (
    <div className="space-y-3">
      <Cabecera titulo={mios ? 'Es mèns scenaris' : 'Scenari'} icono={mios ? <BookOpen /> : <LayoutGrid />}
        subtitulo={mios ? 'Es scenaris qu’impartisses: un grop per torn.' : 'Toti es scenaris, damb es sòns grops per torn.'} />
      {!lista.length ? <Vacio>Non ès responsable de cap de scenari. Es responsables se configuren per scenari e etapa.</Vacio> : (
        <>
          <Segmentado etiqueta="Trimèstre" valor={tri} onCambio={setTri} opciones={TRIMESTRES.map(t => {
            const c = contarEstados(estado.participaciones.filter(p => p.trimestreId === t.id && lista.some(e => e.id === p.escenarioId)));
            return { v: t.id, t: <span className="leading-tight">{t.nombre.replace(' trimèstre', ' trim.')}{c.Pendent + c['En cors'] ? <span className="ml-1 rounded-full bg-avis-suau px-1.5 text-xs text-avis">{c.Pendent + c['En cors']}</span> : null}</span> };
          })} />
          <Chips valor={soloPend} onCambio={setSoloPend} opciones={[
            { v: 'toti', t: 'Toti es grops' }, { v: 'pend', t: 'Damb pendents', n: agrupar(deTri).filter(g => g.parts.some(abierta)).length },
          ]} />
          {lista.map(e => {
            const grupos = agrupar(deTri.filter(p => p.escenarioId === e.id)).filter(g => soloPend === 'toti' || g.parts.some(abierta));
            if (!grupos.length && soloPend === 'pend') return null;
            return (
              <section key={e.id}>
                <h2 className="mb-1.5 flex flex-wrap items-baseline gap-x-2 px-1">
                  <span className="font-bold"><span aria-hidden>{e.emoji}</span> {e.nombre}</span>
                  <span className="text-xs text-suau">{e.espacio} · {nombresResponsables(e.responsables)}</span>
                </h2>
                {!mios && <p className="mb-1.5 px-1 text-xs text-suau">{e.descripcion}</p>}
                <ListaGrupos grupos={grupos} yo={yo} conTrimestre={false} vacio="Sense alumnes en aguest trimèstre." />
              </section>
            );
          })}
          {soloPend === 'pend' && !agrupar(deTri).some(g => g.parts.some(abierta)) && <Vacio>Cap de grop damb pendents en aguest trimèstre.</Vacio>}
          <LeyendaPuntos />
        </>
      )}
    </div>
  );
}
