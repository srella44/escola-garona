import { ChevronRight } from 'lucide-react';
import { ETAPAS, NIVELES, etapaDe, type Nivel } from '@garona/reglas-escenarios';
import { useSesion } from '../sesion';
import {
  ESTILO_NIVEL, alumnosDeClase, alumnoDe,
} from './comun';
import { esDireccion, type Clase } from '@garona/reglas-escenarios';
import { useDatos } from '../datos';
import { fuente } from '../fuente';

/*
 * Sustituye la cuadrícula de 9 tarjetas por nivel de la app de Zite, que ocupaba
 * varias pantallas para mostrar sobre todo grupos vacíos («—»).
 * - Primero «Es mies classes»: las que tutorizo o en las que evalúo, con progreso y pendientes.
 * - Después el centro en filas compactas por etapa: un nivel por fila, un botón por grupo
 *   con su barra de progreso. Todo el centro cabe en una pantalla de móvil.
 */

type Progreso = { alumnos: number; total: number; acabadas: number; pendientes: number };

function useProgreso() {
  const { estado } = useDatos();
  return (claseId: string, soloDe?: string): Progreso => {
    const parts = estado.participaciones.filter(p => alumnoDe(estado, p.alumnoId).claseId === claseId && p.estado !== 'ABSENT'
      && (!soloDe || p.responsables.includes(soloDe)));
    return {
      alumnos: alumnosDeClase(estado, claseId).length,
      total: parts.length,
      acabadas: parts.filter(p => p.estado === 'Acabada').length,
      pendientes: parts.filter(p => p.estado === 'Pendent' || p.estado === 'En cors').length,
    };
  };
}

function Barra({ p, color }: { p: Progreso; color: string }) {
  const pct = p.total ? Math.round((p.acabadas / p.total) * 100) : 0;
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-fons" aria-hidden>
      <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
    </span>
  );
}

export function ClasesCentro() {
  const { estado, yo } = useDatos();
  const { ir } = useSesion();
  const progreso = useProgreso();

  // Mis clases: tutoría + clases donde soy responsable de alguna evaluación (la dirección: todas con alumnado).
  const mias = estado.clases.filter(c => alumnosDeClase(estado, c.id).length && (esDireccion(yo) || c.tutorId === yo.id
    || estado.participaciones.some(p => p.responsables.includes(yo.id) && alumnoDe(estado, p.alumnoId).claseId === c.id)))
    .sort((a, b) => Number(b.tutorId === yo.id) - Number(a.tutorId === yo.id));

  const abrir = (c: Clase) => ir({ v: 'clase', claseId: c.id });

  return (
    <section className="space-y-4">
      <div>
        <h2 className="mb-2 text-sm font-bold text-suau">Es mies classes</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {mias.map(c => {
            const est = ESTILO_NIVEL[c.nivel];
            const propio = !esDireccion(yo) && c.tutorId !== yo.id;
            const p = progreso(c.id, propio ? yo.id : undefined);
            return (
              <button key={c.id} type="button" onClick={() => abrir(c)}
                className="flex min-h-16 items-center gap-3 rounded-2xl bg-superficie p-3 text-left shadow-sm ring-1 ring-linha hover:ring-petroli/40">
                <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl leading-none text-white" style={{ background: est.color }} aria-hidden>
                  <span className="text-[11px] font-semibold opacity-90">{c.nivel}</span>
                  <span className="text-lg font-extrabold">{c.grupo}</span>
                </span>
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-bold">{c.nombre}</span>
                    <span className="shrink-0 text-xs text-suau">{c.tutorId === yo.id ? 'Tutoria' : propio ? 'Es mies avaloracions' : `${p.alumnos} alumnes`}</span>
                  </span>
                  <Barra p={p} color={est.color} />
                  <span className="block text-xs text-suau">
                    {p.acabadas}/{p.total} acabades{p.pendientes ? <> · <b className="text-avis">{p.pendientes} pendentes</b></> : ''}
                  </span>
                </span>
                <ChevronRight size={18} className="shrink-0 text-suau" />
              </button>
            );
          })}
          {!mias.length && <p className="text-sm text-suau">Encara non as classes damb avaloracions.</p>}
        </div>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-bold text-suau">Totes es classes</h2>
        <div className="overflow-hidden rounded-2xl bg-superficie shadow-sm ring-1 ring-linha">
          {ETAPAS.map(etapa => (
            <div key={etapa} className="border-b border-linha last:border-0">
              <p className="bg-fons/60 px-3 py-1.5 text-[11px] font-bold tracking-wider text-suau uppercase">{etapa}</p>
              {NIVELES.filter(n => etapaDe(n) === etapa).map((nivel: Nivel) => {
                const est = ESTILO_NIVEL[nivel];
                return (
                  <div key={nivel} className="flex items-center gap-2 px-3 py-1.5">
                    <span className="flex w-12 shrink-0 items-center gap-1.5 font-extrabold" style={{ color: est.color }}>
                      <span className="size-2 rounded-full" style={{ background: est.color }} aria-hidden />{nivel}
                    </span>
                    <div className="flex flex-1 gap-1.5">
                      {estado.clases.filter(c => c.nivel === nivel).map(c => {
                        const p = progreso(c.id);
                        const vacia = !p.alumnos;
                        return (
                          <button key={c.id} type="button" disabled={vacia} onClick={() => abrir(c)}
                            aria-label={`${c.nombre}: ${vacia ? 'sense alumnat' : `${p.alumnos} alumnes, ${p.pendientes} avaloracions pendentes`}`}
                            className={`flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-1 rounded-xl px-2 transition ${vacia ? 'border border-dashed border-linha text-suau/60' : 'ring-1 ring-linha hover:ring-petroli/40'}`}>
                            <span className="flex items-center justify-between gap-1 text-sm font-bold">
                              {c.grupo}
                              {!vacia && <span className="text-[11px] font-semibold text-suau">{p.alumnos}</span>}
                              {!vacia && p.pendientes > 0 && <span className="rounded-full bg-avis-suau px-1.5 text-[10px] font-bold text-avis">{p.pendientes}</span>}
                            </span>
                            {!vacia && <Barra p={p} color={est.color} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-suau">Cada grop: alumnes, avaloracions pendentes e barra de progrès.{fuente.demo ? ' Demo: sonque 4au A, 4au B e 5au A an alumnat.' : ''}</p>
      </div>
    </section>
  );
}
