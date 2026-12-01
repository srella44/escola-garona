import { useEffect, useRef } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, FileText, UserX } from 'lucide-react';
import { useSesion, type Ruta } from '../sesion';
import {
  abierta, nombresResponsables, trimestrePorDefecto, turnosDe, alumnoDe, claseDeAlumno, trimestreDe,
} from '../componentes/comun';
import { Rubrica } from '../componentes/Rubrica';
import { TextoCompartido } from '../componentes/TextoCompartido';
import { COLOR_ESTADO, EstadoChip, Puntos, Segmentado, Vacio } from '../ui';
import { escenario, esTutorDe, esDireccion, puedeAsignar, puedeEvaluar, eleccionDe, documentoDe, type Participacion } from '@garona/reglas-escenarios';
import { useDatos } from '../datos';

type RutaFicha = Extract<Ruta, { v: 'ficha' }>;

/*
 * Ficha del alumno. Respecto a Zite:
 * - sin pantalla intermedia de «Triga eth trimèstre» (tres tarjetas grandes): el trimestre es un
 *   control segmentado y se abre en el que tiene trabajo pendiente;
 * - cabecera fija con el alumno y anterior/siguiente: se evalúa un grupo seguido sin volver a la lista;
 * - los turnos son una fila compacta cada uno; la rúbrica o el texto empiezan en la primera pantalla.
 */
export function VistaFicha({ ruta }: { ruta: RutaFicha }) {
  const { estado, ejecutar, avisar, yo } = useDatos();
  const { tornar, reemplazar, ir } = useSesion();
  const { alumnoId, lista } = ruta;
  const trimestreId = ruta.trimestreId ?? trimestrePorDefecto(estado, alumnoId, yo);
  const a = alumnoDe(estado, alumnoId);
  const clase = claseDeAlumno(estado, alumnoId);
  const pos = Math.max(0, lista.indexOf(alumnoId));
  const esTutor = esTutorDe(estado, yo, clase.id) || esDireccion(yo);

  const tri = trimestreDe(estado, trimestreId);
  const filas = turnosDe(estado, trimestreId).map(t => ({
    turno: t.numero,
    eleccion: eleccionDe(estado, alumnoId, trimestreId, t.numero),
    p: estado.participaciones.find(p => p.alumnoId === alumnoId && p.trimestreId === trimestreId && p.turno === t.numero),
  }));
  const conPart = filas.flatMap(f => (f.p ? [f.p] : []));
  const elegida = conPart.find(p => p.id === ruta.partId)
    ?? (ruta.turno !== undefined ? conPart.find(p => p.turno === ruta.turno) : undefined)
    ?? conPart.find(p => puedeEvaluar(yo, p) && abierta(p))
    ?? conPart.find(p => puedeEvaluar(yo, p))
    ?? conPart[0];
  const doc = tri.modo === 'escrita' ? documentoDe(estado, alumnoId, trimestreId) : null;
  // Al llegar desde «Auei» o un grupo, bajar directo a la rúbrica o al texto (después del «volver arriba»).
  const zona = useRef<HTMLDivElement>(null);
  const foco = ruta.foco && elegida?.id === ruta.partId ? elegida?.id : undefined;
  useEffect(() => {
    if (!foco) return;
    const t = window.setTimeout(() => zona.current?.scrollIntoView({ block: 'start' }), 0);
    return () => window.clearTimeout(t);
  }, [foco]);

  const mover = (d: number) => reemplazar({ ...ruta, alumnoId: lista[pos + d], trimestreId, partId: undefined, turno: elegida?.turno, foco: false });
  const absencia = async (p: Participacion) => {
    const marcar = p.estado !== 'ABSENT';
    const r = await ejecutar({ t: 'absencia', partId: p.id });
    if (r.ok) avisar('ok', marcar ? 'Absència mercada: non compde ena mèdia.' : 'Absència desmercada.');
  };
  const estadoTrim = (id: string) => {
    const pt = estado.participaciones.filter(p => p.alumnoId === alumnoId && p.trimestreId === id).sort((x, y) => x.turno - y.turno);
    return pt.map(p => p.estado);
  };

  return (
    <div className="space-y-3">
      {/* Cabecera fija: alumno y cambio rápido al anterior/siguiente de la lista. */}
      <div className="sticky top-16 z-30 -mx-4 flex h-14 items-center gap-1 border-b border-linha bg-fons/95 px-2 backdrop-blur lg:-mx-8 lg:px-6" data-testid="cabecera-ficha">
        <button type="button" aria-label="Tornar" onClick={tornar} className="grid size-11 shrink-0 place-items-center rounded-xl text-petroli hover:bg-petroli/5"><ArrowLeft size={20} /></button>
        <div className="min-w-0 flex-1 leading-tight">
          <h1 className="truncate text-lg font-extrabold">{a.nombre}</h1>
          <p className="truncate text-xs text-suau">{clase.nombre}{lista.length > 1 ? ` · ${pos + 1} de ${lista.length}` : ''}</p>
        </div>
        {lista.length > 1 && (
          <>
            <button type="button" aria-label="Alumne anterior" disabled={pos === 0} onClick={() => mover(-1)}
              className="grid size-11 place-items-center rounded-xl ring-1 ring-linha hover:bg-petroli/5 disabled:opacity-30"><ChevronLeft size={20} /></button>
            <button type="button" aria-label="Alumne següent" disabled={pos === lista.length - 1} onClick={() => mover(1)}
              className="grid size-11 place-items-center rounded-xl bg-petroli text-white hover:bg-petroli-fosc disabled:opacity-30"><ChevronRight size={20} /></button>
          </>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Segmentado etiqueta="Trimèstre" className="flex-1" valor={trimestreId}
          onCambio={id => reemplazar({ ...ruta, trimestreId: id, partId: undefined, turno: undefined })}
          opciones={estado.trimestres.map(t => {
            const es = estadoTrim(t.id);
            return {
              v: t.id, aria: `${t.nombre}${es.length ? '' : ', sense scenaris'}`,
              t: <span className="flex flex-col items-center leading-tight sm:flex-row sm:gap-2">
                <span>{t.numero}{t.numero === 1 ? 'èr' : 'au'} <span className="hidden sm:inline">trimèstre</span><span className="sm:hidden">trim.</span></span>
                <Puntos estados={es} />
              </span>,
            };
          })} />
        {esTutor && conPart.length > 0 && (
          <button type="button" onClick={() => ir({ v: 'informe', alumnoId, trimestreId })} aria-label={`Informe deth ${tri.nombre}`}
            className="flex min-h-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-superficie px-3 text-xs font-semibold text-petroli ring-1 ring-linha hover:bg-fons">
            <FileText size={18} /> Informe
          </button>
        )}
      </div>

      {!filas.length && <Vacio>Encara non i a torns en {tri.nombre}.</Vacio>}
      {filas.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-3" aria-label="Scenaris deth trimèstre">
          {filas.map(f => {
            const esc = escenario(estado, f.p?.escenarioId ?? f.eleccion?.escenarioId ?? null);
            const sel = !!f.p && f.p.id === elegida?.id;
            if (!f.p) {
              return (
                <li key={f.turno} className="flex min-h-14 items-center gap-2 rounded-2xl border border-dashed border-linha px-3 text-sm text-suau">
                  <span className="font-bold text-tinta">T{f.turno}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {f.eleccion?.estado === 'ABSENT' ? 'ABSENT · torn non realizat' : esc ? `${esc.emoji} ${esc.nombre} · enlaç pendent` : 'Sense scenari'}
                  </span>
                  {esTutor && puedeAsignar(estado, yo) && f.eleccion?.estado !== 'ABSENT' && (
                    <button type="button" onClick={() => ir({ v: 'eleccions', claseId: clase.id })} className="min-h-11 px-1 font-semibold text-petroli">Assignar</button>
                  )}
                </li>
              );
            }
            const p = f.p;
            return (
              <li key={f.turno}>
                <button type="button" onClick={() => reemplazar({ ...ruta, trimestreId, partId: p.id, turno: p.turno, foco: false })} aria-pressed={sel}
                  className={`flex min-h-14 w-full items-center gap-2 rounded-2xl bg-superficie px-2 text-left transition ${sel ? 'ring-2 ring-petroli' : 'ring-1 ring-linha hover:ring-petroli/40'}`}>
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl text-xl" style={{ background: esc!.color + '22' }} aria-hidden>{esc!.emoji}</span>
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-sm font-bold">{esc!.nombre}</span>
                    <span className="block truncate text-xs text-suau">Torn {p.turno} · {puedeEvaluar(yo, p) ? nombresResponsables(estado, p.responsables) : 'consulta'}</span>
                  </span>
                  <span className="size-3 shrink-0 rounded-full" style={{ background: COLOR_ESTADO[p.estado] }} aria-hidden />
                  <span className="sr-only">{p.estado}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {elegida && (
        <div ref={zona} className="scroll-mt-[7.75rem] space-y-3">
          <div className="flex items-center gap-2 px-1 text-sm">
            <span className="min-w-0 truncate font-bold">{escenario(estado, elegida.escenarioId)?.nombre} · Torn {elegida.turno}</span>
            <EstadoChip estado={elegida.estado} />
            {(puedeEvaluar(yo, elegida) || esTutorDe(estado, yo, clase.id)) && doc?.estado !== 'Validat' && (
              <button type="button" onClick={() => absencia(elegida)}
                className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-suau hover:bg-fons">
                <UserX size={15} /> {elegida.estado === 'ABSENT' ? 'Desmercar absència' : 'Absència'}
              </button>
            )}
          </div>
          {elegida.estado === 'ABSENT'
            ? <Vacio>Absència mercada: aguesta avaloracion non compde ena mèdia ni en informe.</Vacio>
            : tri.modo === 'escrita'
              ? <TextoCompartido key={elegida.id} p={elegida} yo={yo} />
              : <Rubrica key={elegida.id} p={elegida} yo={yo} />}
        </div>
      )}
    </div>
  );
}
