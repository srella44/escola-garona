import { useState } from 'react';
import { BookOpen, LayoutGrid, Link2Off } from 'lucide-react';
import { ListaGrupos, abierta, agrupar, nombresResponsables } from '../componentes/comun';
import { Boton, Cabecera, Chips, LeyendaPuntos, Segmentado, Vacio } from '../ui';
import {
  ETAPAS, esDireccion, contarEstados, escenariosDe, esEvaluacionMia, nombreAlumno, pendientesDeEnlace, responsablesDe, sustituidosPor,
  type Escenario, type Etapa, type GrupoPendiente, type Participacion,
} from '@garona/reglas-escenarios';
import { useSesion } from '../sesion';
import { useDatos } from '../datos';
import { Caratula } from '../componentes/Caratula';
import { ChipEtapa, COLOR_ETAPA } from '../componentes/Escenario';

/*
 * «Es mèns scenaris» (los que imparto) o «Distribucion Scenaris» (catálogo completo), con un bloque por etapa.
 * En Zite: un acordeón por escenario, dentro pestañas de trimestre y una lista por turno
 * (con «Sense alumnes assignadi» repetido). Aquí: trimestre arriba una sola vez y, por
 * escenario, una fila por turno con un punto por alumno y botón directo a evaluar.
 */
/** Responsables del escenario en todas las etapas. */
const todosResponsables = (e: Escenario) => [...new Set(Object.values(e.responsables).flat())];

export function VistaScenaris({ mios = false }: { mios?: boolean }) {
  const { estado, yo } = useDatos();
  // «Es mèns scenaris»: solo los suyos, para todos los roles (también dirección y administración).
  const lista = mios ? escenariosDe(estado, yo) : estado.escenarios;
  const entra = (p: Participacion) => lista.some(e => e.id === p.escenarioId) && (!mios || esEvaluacionMia(estado, yo, p));
  const [tri, setTri] = useState(() => estado.trimestres.find(t => estado.participaciones.some(p => p.trimestreId === t.id && abierta(p) && entra(p)))?.id
    ?? estado.trimestres[0]?.id ?? '');
  const [soloPend, setSoloPend] = useState<'toti' | 'pend'>('toti');
  const deTri = estado.participaciones.filter(p => p.trimestreId === tri && entra(p));
  const yoYSustituidos = [yo.id, ...sustituidosPor(estado, yo.id)];
  const soyResp = (e: Escenario, et: Etapa) => responsablesDe(e, et).some(id => yoYSustituidos.includes(id));

  return (
    <div className="space-y-3">
      <Cabecera titulo={mios ? 'Es mèns scenaris' : 'Distribucion Scenaris'} icono={mios ? <BookOpen /> : <LayoutGrid />}
        subtitulo={mios ? 'Es scenaris qu’impartisses: un grop per torn e etapa.' : 'Toti es scenaris, damb es sòns grops per torn e etapa.'} />
      {!lista.length ? <Vacio>Non ès responsable de cap de scenari. Es responsables se configuren per scenari e etapa.</Vacio> : (
        <>
          <Segmentado etiqueta="Trimèstre" valor={tri} onCambio={setTri} opciones={estado.trimestres.map(t => {
            const c = contarEstados(estado.participaciones.filter(p => p.trimestreId === t.id && entra(p)));
            return { v: t.id, t: <span className="leading-tight">{t.nombre.replace(' trimèstre', ' trim.')}{c.Pendent + c['En cors'] ? <span className="ml-1 rounded-full bg-avis-suau px-1.5 text-xs text-avis">{c.Pendent + c['En cors']}</span> : null}</span> };
          })} />
          <Chips valor={soloPend} onCambio={setSoloPend} opciones={[
            { v: 'toti', t: 'Toti es grops' }, { v: 'pend', t: 'Damb pendents', n: agrupar(estado, deTri).filter(g => g.parts.some(abierta)).length },
          ]} />
          {lista.map(e => {
            const grupos = agrupar(estado, deTri.filter(p => p.escenarioId === e.id)).filter(g => soloPend === 'toti' || g.parts.some(abierta));
            // Alumnado elegido que aún no tiene evaluación: nunca desaparece. En «Es mèns scenaris», el de MIS etapas
            // (aunque la ficha aún no exista); el que espera responsable en otra etapa se arregla en la Consòla.
            const esperando = pendientesDeEnlace(estado, e.id, tri).filter(g => !mios || (g.etapa !== null && soyResp(e, g.etapa)));
            if (!grupos.length && !esperando.length && soloPend === 'pend') return null;
            const detalle = [e.espacio, nombresResponsables(estado, todosResponsables(e))].filter(x => x && x.trim()).join(' · ');
            // Un bloque por etapa: alumnado de etapas distintas (otra rúbrica) nunca bajo la misma cabecera.
            const etapas = ETAPAS.filter(et => grupos.some(g => g.etapa === et) || esperando.some(g => g.etapa === et));
            return (
              <section key={e.id} aria-label={e.nombre}>
                <h2 className="mb-1.5 flex flex-wrap items-baseline gap-x-2 px-1">
                  <span className="inline-flex items-center gap-2.5 font-black"><Caratula e={e} forma={estado.config.formaCaratula} mida="xs" inclinada={false} className="w-10" /> {e.nombre}</span>
                  {detalle && <span className="text-xs text-suau">{detalle}</span>}
                </h2>
                {!mios && <p className="mb-1.5 px-1 text-xs text-suau">{e.descripcion}</p>}
                {!etapas.length && <ListaGrupos grupos={[]} yo={yo} conTrimestre={false} vacio="Sense alumnes en aguest trimèstre." />}
                {etapas.map(et => {
                  const gs = grupos.filter(g => g.etapa === et);
                  const es = esperando.filter(g => g.etapa === et);
                  const resp = nombresResponsables(estado, responsablesDe(e, et));
                  return (
                    <div key={et} className="mb-2.5 rounded-3xl border-l-4 pl-2" style={{ borderColor: COLOR_ETAPA[et] }} aria-label={`${e.nombre} · ${et}`} role="group">
                      <p className="mb-1 flex flex-wrap items-center gap-2 px-1 text-xs font-semibold text-suau">
                        <ChipEtapa etapa={et} />{resp && <span>{resp}</span>}
                      </p>
                      {es.length > 0 && <Esperando e={e} grupos={es} />}
                      {gs.length > 0 && <ListaGrupos grupos={gs} yo={yo} conTrimestre={false} vacio="" />}
                    </div>
                  );
                })}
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

/** Alumnado elegido sin evaluación aún, por turno, con la causa y (dirección) dónde arreglarlo. */
function Esperando({ e, grupos }: { e: Escenario; grupos: GrupoPendiente[] }) {
  const { estado, yo } = useDatos();
  const { raiz } = useSesion();
  const dir = esDireccion(yo);
  const texto = (g: GrupoPendiente) => g.causa === 'responsables'
    ? (dir ? 'Sense responsable: assigna-li-ne en Consòla › Scenaris.' : 'Sense responsable: era direccion l’a d’assignar.')
    : g.motivo;
  return (
    <ul className="mb-2 space-y-2" aria-label={`${e.nombre}: alumnat sense avaloracion`} data-testid="esperant-enlac">
      {grupos.map(g => (
        <li key={`${g.turno}-${g.etapa}-${g.motivo}`} className="rounded-3xl border-2 border-avis/40 bg-avis-suau/60 px-3 py-2.5 text-sm">
          <p className="flex items-center gap-2 font-extrabold"><Link2Off size={16} className="shrink-0 text-avis" aria-hidden />Torn {g.turno} · {g.alumnoIds.length} {g.alumnoIds.length === 1 ? 'alumne' : 'alumnes'} · sense avaloracion encara</p>
          <p className="mt-0.5 truncate text-xs font-semibold text-suau">{g.alumnoIds.map(id => nombreAlumno(estado, id)).join(', ')}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className="flex-1 text-xs font-bold text-avis">{texto(g)}</span>
            {dir && g.causa === 'responsables' && <Boton variante="secundario" className="min-h-9 text-xs" onClick={() => raiz({ v: 'cEscenari', id: e.id })}>Assignar responsable</Boton>}
          </div>
        </li>
      ))}
    </ul>
  );
}
