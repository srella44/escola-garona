import { pl } from '@garona/reglas-escenarios';
import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronLeft, Info, Lock, UserRound, Zap } from 'lucide-react';
import { useSesion, type Ruta } from '../sesion';
import { alumnoDe, claseDeAlumno, grupoDe, guardarModo, rutaEvaluar, rutaGrupo, trimestreDe, AvisoBarrat } from '../componentes/comun';
import { ChipEtapa, PastillaEsc, varEsc } from '../componentes/Escenario';
import { Descriptores, Desfer, FilaNotas } from '../componentes/Notas';
import { Vacio } from '../ui';
import {
  abierta, deshacerRelleno, escenario, notasEditables, progresoIndicador, rellenarBloqueGrupo, rubrica, siguienteIndicadorGrupo, type Nota,
} from '@garona/reglas-escenarios';
import { useDatos } from '../datos';

type RutaIndicador = Extract<Ruta, { v: 'indicador' }>;

/*
 * Evaluar POR INDICADOR: un indicador arriba y todo el grupo (escenario · trimestre · turno, misma rúbrica)
 * debajo, cada alumno con 1–4 y «–» (Non avalorat). Cada nota con su color: la clase se lee de un vistazo.
 * «Tot eth blòc a 3» rellena solo los vacíos del bloque de todo el grupo y se puede deshacer. Mantener una nota
 * enseña su descriptor (si la rúbrica lo tiene). Barra de acción fija abajo: indicador anterior / siguiente.
 * El servidor vuelve a validar cada nota (las mismas reglas: responsable, no acabada, trimestre abierto…).
 */
export function VistaIndicador({ ruta }: { ruta: RutaIndicador }) {
  const { estado, yo, ejecutar, pendientes } = useDatos();
  const { tornar, reemplazar } = useSesion();
  const [niveles, setNiveles] = useState<{ nivel: number | null } | null>(null);
  const [deshacer, setDeshacer] = useState<{ bloque: string; puestos: Record<string, Record<string, Nota>> } | null>(null);
  const g = grupoDe(estado, ruta.clave);
  const rub = rubrica(estado, ruta.rubricaId);
  if (!g || !rub) {
    return <div className="space-y-3"><button type="button" onClick={tornar} className="min-h-11 font-bold text-blau">← Tornar</button><Vacio>Aguest grop ja non existís.</Vacio></div>;
  }
  const parts = g.parts.filter(p => p.rubricaId === ruta.rubricaId);
  const inds = rub.indicadores;
  const pos = Math.max(0, inds.findIndex(i => i.id === ruta.indicadorId));
  const ind = inds[pos];
  const esc = escenario(estado, g.escenarioId);
  const tri = trimestreDe(estado, g.trimestreId);
  const prog = progresoIndicador(parts, ind.id);
  const editables = parts.filter(p => notasEditables(estado, yo, p));
  const pendienteSiguiente = siguienteIndicadorGrupo(estado, yo, inds, parts, ind.id);
  const ir = (indicadorId: string | undefined) => { setNiveles(null); reemplazar({ ...ruta, indicadorId }); window.scrollTo({ top: 0 }); };
  const estadoIndicador = (id: string) => {
    if (id === ind.id) return 'bg-irange';
    return editables.length && editables.every(p => p.notas[id] !== undefined) || (!editables.length && parts.every(p => p.notas[id] !== undefined))
      ? 'bg-blau' : 'bg-linha';
  };

  const poner = (partId: string, v: Nota) => {
    const p = parts.find(x => x.id === partId)!;
    void ejecutar({ t: 'notas', partId, cambios: { [ind.id]: p.notas[ind.id] === v ? null : v } });
  };
  const bloque3 = () => {
    const puestos = rellenarBloqueGrupo(estado, yo, parts, ind.bloque, 3);
    if (!Object.keys(puestos).length) return;
    for (const [partId, cambios] of Object.entries(puestos)) void ejecutar({ t: 'notas', partId, cambios });
    setDeshacer({ bloque: ind.bloque, puestos });
  };
  const desfer = () => {
    if (!deshacer) return;
    for (const [partId, puestos] of Object.entries(deshacer.puestos)) {
      const p = estado.participaciones.find(x => x.id === partId);
      const cambios = p ? deshacerRelleno(p.notas, puestos) : {};
      if (Object.keys(cambios).length) void ejecutar({ t: 'notas', partId, cambios });
    }
    setDeshacer(null);
  };
  const nPuestos = deshacer ? Object.values(deshacer.puestos).reduce((a, c) => a + Object.keys(c).length, 0) : 0;
  const vaciosBloque = editables.some(p => inds.some(i => i.bloque === ind.bloque && p.notas[i.id] === undefined));
  const lista = parts.map(p => p.alumnoId);
  const ultimo = pos === inds.length - 1;

  return (
    <div className="space-y-3" style={varEsc(esc)}>
      {/* Cabecera fija: grupo, progreso de los indicadores y guardado. */}
      <div className="sticky top-16 z-30 -mx-4 border-b-2 border-linha bg-fons/95 px-3 pt-2 pb-2 backdrop-blur lg:-mx-8 lg:px-6">
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Tornar" onClick={tornar} className="grid size-11 shrink-0 place-items-center rounded-2xl border-2 border-linha bg-superficie hover:bg-fons"><ArrowLeft size={20} /></button>
          <div className="min-w-[5rem] flex-1 leading-tight">
            <h1 className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[17px] font-black"><span className="[overflow-wrap:anywhere]">{esc?.nombre ?? '—'} · Torn {g.turno}</span><ChipEtapa etapa={g.etapa} /></h1>
            <p className="truncate text-xs font-semibold text-suau">{tri.nombre} · {parts.length} {parts.length === 1 ? 'alumne' : 'alumnes'} · {[...new Set(parts.map(p => claseDeAlumno(estado, p.alumnoId).nombre))].join(', ')}</p>
          </div>
          <PastillaEsc e={esc} mida="md" tono="fuerte" inclinada="d" />
        </div>
        <div className="mt-2 flex gap-[3px]" role="img" aria-label={`Indicador ${pos + 1} de ${inds.length}`}>
          {inds.map(i => <span key={i.id} className={`h-[5px] flex-1 rounded-full ${estadoIndicador(i.id)}`} />)}
        </div>
        <div className="mt-1.5 flex items-center justify-between text-xs font-semibold text-suau">
          <span>Indicador <b className="text-tinta">{pos + 1} de {inds.length}</b></span>
          <span aria-live="polite" className={pendientes ? '' : 'inline-flex items-center gap-1 font-extrabold text-ok'}>
            {pendientes ? 'Sauvant…' : <><Check size={13} strokeWidth={3} /> Enregistrat</>}
          </span>
        </div>
      </div>
      <AvisoBarrat trimestreId={g.trimestreId} />

      <section className="rounded-3xl border-2 border-linha bg-superficie px-4 py-3.5">
        <div className="flex items-start gap-2">
          <p className="esc-tinta min-w-0 flex-1 text-[11px] font-black tracking-[0.08em] uppercase">
            {ind.areaTitulo} <span className="text-suau">· {ind.bloque} {ind.bloqueTitulo}</span>
          </p>
          {ind.descriptores && (
            <button type="button" aria-label={`Nivèus der indicador ${ind.codigo}`} aria-expanded={!!niveles} onClick={() => setNiveles(niveles ? null : { nivel: null })}
              className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-suau hover:bg-fons"><Info size={19} /></button>
          )}
        </div>
        <h2 className="mt-1.5 text-[19px] leading-snug font-black"><span className="text-suau">{ind.codigo}.</span> {ind.texto}</h2>
      </section>
      {niveles && <Descriptores ind={ind} nivel={niveles.nivel} onCerrar={() => setNiveles(null)} />}

      <div className="flex flex-wrap items-center gap-1.5 px-0.5">
        {vaciosBloque && (
          <button type="button" onClick={bloque3} aria-label={`Tot eth blòc ${ind.bloque}: 3`}
            className="inline-flex min-h-11 items-center gap-1 rounded-full bg-ok px-2 text-[13px] min-[390px]:px-4 min-[390px]:text-sm font-black text-white hover:brightness-110">
            <Zap size={15} strokeWidth={2.4} /> Tot eth blòc a 3
          </button>
        )}
        <span className="ml-auto text-xs font-semibold whitespace-nowrap text-suau"><b className="text-tinta">{prog.valorados}</b> de {prog.total}</span>
        <button type="button" onClick={() => {
        guardarModo('alumne');
        const p = parts.filter(abierta).find(x => notasEditables(estado, yo, x)) ?? parts[0];
        reemplazar(p ? rutaEvaluar(estado, p, lista) : rutaGrupo(estado, yo, g, 'alumne'));
      }} className="inline-flex min-h-11 items-center gap-1 rounded-2xl border-2 border-linha bg-superficie px-1.5 text-xs min-[390px]:px-3 font-extrabold text-blau hover:bg-fons">
        <UserRound size={15} /> Per alumne
      </button>
      </div>

      <ul className="divide-y-2 divide-linha overflow-hidden rounded-3xl border-2 border-linha bg-superficie" aria-label="Alumnes deth grop">
        {parts.map(p => {
          const a = alumnoDe(estado, p.alumnoId);
          const editable = notasEditables(estado, yo, p);
          const ini = a.nombre.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase();
          return (
            <li key={p.id} className="flex flex-wrap items-center gap-2 px-2.5 py-2 max-[369px]:[&>div]:w-full max-[369px]:[&>div]:justify-between">
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-fons text-[11px] min-[370px]:max-[440px]:hidden font-black text-suau">{ini}</span>
              <span className="min-w-[5rem] flex-1 leading-tight">
                <span className="block text-[14.5px] font-extrabold [overflow-wrap:anywhere]">{a.nombre}</span>
                {!editable && (
                  <span className="flex items-center gap-1 text-[11px] font-bold text-suau">
                    <Lock size={11} /> {p.estado === 'ABSENT' ? 'Absència' : p.estado === 'Acabada' ? 'Acabada' : 'Sonque consulta'}
                  </span>
                )}
              </span>
              {p.estado === 'ABSENT' ? <span className="pr-2 text-xs font-bold text-suau">—</span> : (
                <FilaNotas forma="redona" etiqueta={`${a.nombre} · indicador ${ind.codigo}`} valor={p.notas[ind.id]} disabled={!editable}
                  onPoner={v => poner(p.id, v)} descriptores={ind.descriptores} onDescriptor={nivel => setNiveles({ nivel })} />
              )}
            </li>
          );
        })}
      </ul>
      <p className="px-1 text-xs font-semibold text-suau">– = Non avalorat · non compde ena mèdia.{ind.descriptores ? ' Mantien ua nòta entà veir eth sòn nivèu.' : ''}</p>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-linha bg-superficie/95 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:left-72" data-testid="barra-accion">
        <div className="mx-auto flex max-w-3xl items-center gap-2">
          <button type="button" aria-label="Indicador anterior" disabled={pos === 0} onClick={() => ir(inds[pos - 1]?.id)}
            className="grid size-12 shrink-0 place-items-center rounded-2xl border-2 border-linha bg-superficie disabled:opacity-30"><ChevronLeft size={20} /></button>
          {!ultimo ? (
            <button type="button" onClick={() => ir(inds[pos + 1].id)}
              className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-irange text-base font-black text-irange-tinta">
              Següent indicador <ArrowRight size={19} strokeWidth={2.6} />
            </button>
          ) : pendienteSiguiente ? (
            <button type="button" onClick={() => ir(pendienteSiguiente)}
              className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-irange text-base font-black text-irange-tinta">
              Pròxim pendent <ArrowRight size={19} strokeWidth={2.6} />
            </button>
          ) : (
            <button type="button" onClick={() => {
              guardarModo('alumne');
              const p = parts.find(x => x.estado === 'En cors' && notasEditables(estado, yo, x)) ?? parts[0];
              reemplazar(rutaEvaluar(estado, p, lista));
            }} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-irange text-base font-black text-irange-tinta">
              Revisar e barrar <ArrowRight size={19} strokeWidth={2.6} />
            </button>
          )}
        </div>
      </div>
      {deshacer && <Desfer texto={`Blòc ${deshacer.bloque}: ${pl(nPuestos, 'nòta', 'nòtes')} a 3.`} onDesfer={desfer} onFin={() => setDeshacer(null)} />}
    </div>
  );
}
