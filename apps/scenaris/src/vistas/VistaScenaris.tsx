import { useState } from 'react';
import { BookOpen, LayoutGrid, Link2Off } from 'lucide-react';
import { ListaGrupos, abierta, agrupar, nombresResponsables, AvisoBarrat, MarcaBarrat } from '../componentes/comun';
import { Boton, Cabecera, Chips, LeyendaPuntos, Segmentado, Vacio } from '../ui';
import {
  ETAPAS, ciclosDe, disponibleEnEtapa, esDireccion, contarEstados, escenariosDe, esEvaluacionMia, etapaDeParticipacion, nombreAlumno, pendientesDeEnlace, pl,
  responsablesDe, sustituidosPor, type Escenario, type Etapa, type GrupoPendiente, type Participacion,
} from '@garona/reglas-escenarios';
import { useSesion } from '../sesion';
import { useDatos } from '../datos';
import { Caratula } from '../componentes/Caratula';
import { COLOR_ETAPA } from '../componentes/Escenario';

/*
 * «Es mèns scenaris» (los que imparto) o «Distribucion Scenaris» (catálogo completo). Arriba el CICLO (Infantila,
 * Cicle iniciau, Cicle superior, en orden de escuela), dentro cada escenario una sola vez (responsables solo si no soy
 * solo yo) y sus turnos (Torn N · clases · puntos · botón), sin repetir nombre ni ciclo. Los escenarios sin alumnado
 * ese trimestre van en una línea discreta al final del ciclo.
 * En Zite: un acordeón por escenario, dentro pestañas de trimestre y una lista por turno
 * (con «Sense alumnes assignadi» repetido). Aquí: trimestre arriba una sola vez y, por
 * escenario, una fila por turno con un punto por alumno y botón directo a evaluar.
 */

/** Pestaña de ciclo de «Distribucion Scenaris» recordada en este dispositivo. */
const CLAU_CICLE = 'scenaris.distribucion.cicle';
const cicloGuardado = (): string | null => { try { return localStorage.getItem(CLAU_CICLE); } catch { return null; } };
const guardarCiclo = (v: Etapa) => { try { localStorage.setItem(CLAU_CICLE, v); } catch { /* sin almacenamiento: no se recuerda */ } };

export function VistaScenaris({ mios = false }: { mios?: boolean }) {
  const { estado, yo } = useDatos();
  // «Distribucion Scenaris»: una pestaña por ciclo, solo los ciclos del docente (la dirección, todos).
  const ciclos = ciclosDe(estado, yo);
  const [cicloSel, setCicloSel] = useState<Etapa | null>(() => {
    const g = cicloGuardado();
    return ciclos.find(c => c === g) ?? ciclos[0] ?? null;
  });
  const ciclo = ciclos.find(c => c === cicloSel) ?? ciclos[0] ?? null;
  const etapasVista: readonly Etapa[] = mios ? ETAPAS : ciclo ? [ciclo] : [];
  // «Es mèns scenaris»: solo los suyos, para todos los roles (también dirección y administración).
  const lista = mios ? escenariosDe(estado, yo) : estado.escenarios;
  const entra = (p: Participacion) => lista.some(e => e.id === p.escenarioId) && (!mios || esEvaluacionMia(estado, yo, p))
    && (mios || etapasVista.includes(etapaDeParticipacion(estado, p) as Etapa));
  const [tri, setTri] = useState(() => estado.trimestres.find(t => estado.participaciones.some(p => p.trimestreId === t.id && abierta(p) && entra(p)))?.id
    ?? estado.trimestres[0]?.id ?? '');
  const [soloPend, setSoloPend] = useState<'toti' | 'pend'>('toti');
  const deTri = estado.participaciones.filter(p => p.trimestreId === tri && entra(p));
  const yoYSustituidos = [yo.id, ...sustituidosPor(estado, yo.id)];
  const soyResp = (e: Escenario, et: Etapa) => responsablesDe(e, et).some(id => yoYSustituidos.includes(id));

  return (
    <div className="space-y-3">
      <Cabecera titulo={mios ? 'Es mèns scenaris' : 'Distribucion Scenaris'} icono={mios ? <BookOpen /> : <LayoutGrid />}
        subtitulo={mios ? 'Es scenaris qu’impartisses, per cicle e torn.' : 'Toti es scenaris, per cicle e torn.'} />
      {!mios && !ciclos.length ? (
        <Vacio><span data-testid="sense-cicles">Encara non ès assignat a cap de cicle. Quan sigues responsable d’un scenari o tutor d’ua classa, veiràs aciu era sua distribucion.</span></Vacio>
      ) : !lista.length ? <Vacio>Non ès responsable de cap de scenari. Es responsables se configuren per scenari e etapa.</Vacio> : (
        <>
          {!mios && ciclo && (
            <div role="tablist" aria-label="Cicles" className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
              {ciclos.map(c => {
                const act = c === ciclo;
                return (
                  <button key={c} type="button" role="tab" aria-selected={act} onClick={() => { setCicloSel(c); guardarCiclo(c); }}
                    style={{ ['--g' as string]: COLOR_ETAPA[c] }}
                    className={`flex min-h-11 flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-2xl border-2 px-3 text-sm font-extrabold transition ${act ? 'border-[var(--g)] bg-[var(--g)] text-white' : 'border-linha bg-superficie hover:bg-fons'}`}>
                    <span className={`size-2.5 shrink-0 rounded-full ${act ? 'bg-white' : 'bg-[var(--g)]'}`} aria-hidden />{c}
                  </button>
                );
              })}
            </div>
          )}
          <Segmentado etiqueta="Trimèstre" valor={tri} onCambio={setTri} opciones={estado.trimestres.map(t => {
            const c = contarEstados(estado.participaciones.filter(p => p.trimestreId === t.id && entra(p)));
            return { v: t.id, barrat: t.cerrado, aria: t.cerrado ? `${t.nombre} (barrat)` : undefined, t: <span className="flex flex-col items-center leading-tight">{t.cerrado && <MarcaBarrat />}<span>{t.nombre.replace(' trimèstre', ' trim.')}{c.Pendent + c['En cors'] ? <span className="ml-1 rounded-full bg-avis-suau px-1.5 text-xs text-avis">{c.Pendent + c['En cors']}</span> : null}</span></span> };
          })} />
          <AvisoBarrat trimestreId={tri} />
          <Chips valor={soloPend} onCambio={setSoloPend} opciones={[
            { v: 'toti', t: 'Toti es grops' }, { v: 'pend', t: 'Damb pendents', n: agrupar(estado, deTri).filter(g => g.parts.some(abierta)).length },
          ]} />
          {etapasVista.map(et => {
            // Ciclo arriba: dentro, los escenarios (de los que soy responsable en ese ciclo, o todos los disponibles en
            // «Distribucion») con sus turnos. Nunca se mezclan ciclos bajo un escenario.
            const enEtapa = lista.filter(e => (mios ? soyResp(e, et) : disponibleEnEtapa(e, et)) || deTri.some(p => p.escenarioId === e.id && etapaDeParticipacion(estado, p) === et));
            if (!enEtapa.length) return null;
            const filas = enEtapa.map(e => {
              const grupos = agrupar(estado, deTri.filter(p => p.escenarioId === e.id)).filter(g => g.etapa === et && (soloPend === 'toti' || g.parts.some(abierta)));
              const esperando = pendientesDeEnlace(estado, e.id, tri).filter(g => g.etapa === et && (!mios || soyResp(e, et)));
              return { e, grupos, esperando };
            });
            const conAlumnos = filas.filter(f => f.grupos.length || f.esperando.length);
            const sin = soloPend === 'toti' ? filas.filter(f => !f.grupos.length && !f.esperando.length && !deTri.some(p => p.escenarioId === f.e.id && etapaDeParticipacion(estado, p) === et)) : [];
            if (!conAlumnos.length && !sin.length) return null;
            const nAlumnos = conAlumnos.reduce((n, f) => n + f.grupos.reduce((m, g) => m + g.parts.length, 0) + f.esperando.reduce((m, g) => m + g.alumnoIds.length, 0), 0);
            const color = COLOR_ETAPA[et];
            return (
              <section key={et} aria-label={et} className="ciclo rounded-[1.75rem] p-2.5 sm:p-3" style={{ ['--g' as string]: color }}>
                <h2 className="mb-2 flex items-center gap-2 px-1">
                  <span className="size-3 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
                  <span className="text-lg font-black" style={{ color: `color-mix(in srgb, ${color} 70%, var(--color-tinta))` }}>{et}</span>
                  <span className="ml-auto rounded-full bg-superficie px-2 py-0.5 text-xs font-bold text-suau">{pl(nAlumnos, 'alumne', 'alumnes')}</span>
                </h2>
                <div className="space-y-3">
                  {conAlumnos.map(({ e, grupos, esperando }) => {
                    const resp = responsablesDe(e, et);
                    const soloYo = resp.length > 0 && resp.every(id => yoYSustituidos.includes(id));
                    const detalle = soloYo ? '' : resp.length ? nombresResponsables(estado, resp) : 'Sense responsable';
                    return (
                      <div key={e.id} role="group" aria-label={`${e.nombre} · ${et}`}>
                        <h3 className="mb-1.5 flex min-w-0 items-center gap-2.5 px-1">
                          <Caratula e={e} forma={estado.config.formaCaratula} mida="xs" inclinada={false} className="w-9 shrink-0" />
                          <span className="min-w-0">
                            <span className="block truncate font-black">{e.nombre}</span>
                            {detalle && <span className="block truncate text-xs font-semibold text-suau">{detalle}</span>}
                          </span>
                        </h3>
                        {esperando.length > 0 && <Esperando e={e} grupos={esperando} />}
                        {grupos.length > 0 && <ListaGrupos grupos={grupos} yo={yo} conTrimestre={false} compacto vacio="" />}
                      </div>
                    );
                  })}
                </div>
                {sin.length > 0 && (
                  <p className="mt-2 px-1 text-xs font-semibold text-suau" data-testid="sense-alumnes">
                    Sense alumnes{conAlumnos.length ? '' : ' en aguest trimèstre'}: {sin.map(f => f.e.nombre).join(', ')}
                  </p>
                )}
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
