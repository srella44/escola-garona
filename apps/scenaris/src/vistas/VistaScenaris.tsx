import { useState } from 'react';
import { BookOpen, LayoutGrid } from 'lucide-react';
import { ListaGrupos, abierta, agrupar, nombresResponsables } from '../componentes/comun';
import { Cabecera, Chips, LeyendaPuntos, Segmentado, Vacio } from '../ui';
import { esDireccion, contarEstados, type Escenario } from '@garona/reglas-escenarios';
import { useDatos } from '../datos';
import { Caratula } from '../componentes/Caratula';

/*
 * «Es mèns scenaris» (los que imparto) o «Scenari» (catálogo completo).
 * En Zite: un acordeón por escenario, dentro pestañas de trimestre y una lista por turno
 * (con «Sense alumnes assignadi» repetido). Aquí: trimestre arriba una sola vez y, por
 * escenario, una fila por turno con un punto por alumno y botón directo a evaluar.
 */
/** Responsables del escenario en todas las etapas. */
const todosResponsables = (e: Escenario) => [...new Set(Object.values(e.responsables).flat())];

export function VistaScenaris({ mios = false }: { mios?: boolean }) {
  const { estado, yo } = useDatos();
  const lista = mios && !esDireccion(yo) ? estado.escenarios.filter(e => todosResponsables(e).includes(yo.id)) : estado.escenarios;
  const [tri, setTri] = useState(() => estado.trimestres.find(t => estado.participaciones.some(p => p.trimestreId === t.id && abierta(p)
    && lista.some(e => e.id === p.escenarioId)))?.id ?? estado.trimestres[0]?.id ?? '');
  const [soloPend, setSoloPend] = useState<'toti' | 'pend'>('toti');
  const deTri = estado.participaciones.filter(p => p.trimestreId === tri && lista.some(e => e.id === p.escenarioId));

  return (
    <div className="space-y-3">
      <Cabecera titulo={mios ? 'Es mèns scenaris' : 'Scenari'} icono={mios ? <BookOpen /> : <LayoutGrid />}
        subtitulo={mios ? 'Es scenaris qu’impartisses: un grop per torn.' : 'Toti es scenaris, damb es sòns grops per torn.'} />
      {!lista.length ? <Vacio>Non ès responsable de cap de scenari. Es responsables se configuren per scenari e etapa.</Vacio> : (
        <>
          <Segmentado etiqueta="Trimèstre" valor={tri} onCambio={setTri} opciones={estado.trimestres.map(t => {
            const c = contarEstados(estado.participaciones.filter(p => p.trimestreId === t.id && lista.some(e => e.id === p.escenarioId)));
            return { v: t.id, t: <span className="leading-tight">{t.nombre.replace(' trimèstre', ' trim.')}{c.Pendent + c['En cors'] ? <span className="ml-1 rounded-full bg-avis-suau px-1.5 text-xs text-avis">{c.Pendent + c['En cors']}</span> : null}</span> };
          })} />
          <Chips valor={soloPend} onCambio={setSoloPend} opciones={[
            { v: 'toti', t: 'Toti es grops' }, { v: 'pend', t: 'Damb pendents', n: agrupar(estado, deTri).filter(g => g.parts.some(abierta)).length },
          ]} />
          {lista.map(e => {
            const grupos = agrupar(estado, deTri.filter(p => p.escenarioId === e.id)).filter(g => soloPend === 'toti' || g.parts.some(abierta));
            if (!grupos.length && soloPend === 'pend') return null;
            return (
              <section key={e.id}>
                <h2 className="mb-1.5 flex flex-wrap items-baseline gap-x-2 px-1">
                  <span className="inline-flex items-center gap-2.5 font-black"><Caratula e={e} forma={estado.config.formaCaratula} mida="xs" inclinada={false} className="w-10" /> {e.nombre}</span>
                  <span className="text-xs text-suau">{e.espacio} · {nombresResponsables(estado, todosResponsables(e))}</span>
                </h2>
                {!mios && <p className="mb-1.5 px-1 text-xs text-suau">{e.descripcion}</p>}
                <ListaGrupos grupos={grupos} yo={yo} conTrimestre={false} vacio="Sense alumnes en aguest trimèstre." />
              </section>
            );
          })}
          {soloPend === 'pend' && !agrupar(estado, deTri).some(g => g.parts.some(abierta)) && <Vacio>Cap de grop damb pendents en aguest trimèstre.</Vacio>}
          <LeyendaPuntos />
        </>
      )}
    </div>
  );
}
