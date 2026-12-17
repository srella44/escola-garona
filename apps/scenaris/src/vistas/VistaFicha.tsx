import { useEffect, useLayoutEffect, useRef, type TouchEvent } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, FileText, ListChecks, UserX } from 'lucide-react';
import { useSesion, type Ruta } from '../sesion';
import {
  abierta, guardarModo, grupoDe, nombresResponsables, rutaGrupo, trimestrePorDefecto, turnosDe, alumnoDe, claseDeAlumno, trimestreDe, AvisoBarrat, MarcaBarrat,
} from '../componentes/comun';
import { ChipEtapa, PastillaEsc } from '../componentes/Escenario';
import { Rubrica } from '../componentes/Rubrica';
import { TextoCompartido } from '../componentes/TextoCompartido';
import { COLOR_ESTADO, EstadoChip, Puntos, Segmentado, Vacio } from '../ui';
import { escenario, etapaDeParticipacion, esTutorDe, esDireccion, puedeAsignar, puedeEvaluar, eleccionDe, documentoDe, type Participacion } from '@garona/reglas-escenarios';
import { useDatos } from '../datos';

type RutaFicha = Extract<Ruta, { v: 'ficha' }>;

/*
 * Ficha del alumno. Respecto a Zite:
 * - sin pantalla intermedia de «Tria eth trimèstre» (en Zite, «Triga») (tres tarjetas grandes): el trimestre es un
 *   control segmentado y se abre en el que tiene trabajo pendiente;
 * - cabecera fija con el alumno y anterior/siguiente: se evalúa un grupo seguido sin volver a la lista;
 * - los turnos son una fila compacta cada uno; la rúbrica o el texto empiezan en la primera pantalla.
 */
export function VistaFicha({ ruta }: { ruta: RutaFicha }) {
  const { estado, ejecutar, avisar, yo } = useDatos();
  const { tornar, reemplazar, ir } = useSesion();
  const toque = useRef<{ x: number; y: number; t: number } | null>(null);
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
    ?? conPart.find(p => puedeEvaluar(estado, yo, p) && abierta(p))
    ?? conPart.find(p => puedeEvaluar(estado, yo, p))
    ?? conPart[0];
  const doc = tri.modo === 'escrita' ? documentoDe(estado, alumnoId, trimestreId) : null;
  // Al llegar desde «Inici» o un grupo, bajar directo a la rúbrica o al texto (después del «volver arriba»).
  const zona = useRef<HTMLDivElement>(null);
  const cabecera = useRef<HTMLDivElement>(null);
  // Los nombres largos pueden ocupar más de una línea. La barra de progreso sigue bajo el nombre.
  useLayoutEffect(() => {
    const el = cabecera.current;
    if (!el) return;
    const medir = () => el.parentElement?.style.setProperty('--alto-ficha', `${el.offsetHeight}px`);
    medir();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(medir);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const foco = ruta.foco && elegida?.id === ruta.partId ? elegida?.id : undefined;
  useEffect(() => {
    if (!foco) return;
    const t = window.setTimeout(() => zona.current?.scrollIntoView({ block: 'start' }), 0);
    return () => window.clearTimeout(t);
  }, [foco]);

  const mover = (d: number) => reemplazar({ ...ruta, alumnoId: lista[pos + d], trimestreId, partId: undefined, turno: elegida?.turno, foco: false });
  const anterior = pos > 0 ? () => mover(-1) : null;
  const siguienteAlumno = pos < lista.length - 1 ? () => mover(1) : null;
  // Deslizar a izquierda/derecha cambia de alumno (no dentro de campos de texto ni de filas que se desplazan).
  const empezarToque = (e: TouchEvent) => {
    const t = e.target as HTMLElement;
    toque.current = t.closest('textarea, input, select, [data-sense-lliscar]') ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
  };
  const acabarToque = (e: TouchEvent) => {
    const t0 = toque.current;
    toque.current = null;
    if (!t0 || lista.length < 2) return;
    const dx = e.changedTouches[0].clientX - t0.x;
    const dy = e.changedTouches[0].clientY - t0.y;
    if (Math.abs(dx) < 70 || Math.abs(dy) > 45 || Date.now() - t0.t > 700) return;
    if (dx < 0) siguienteAlumno?.(); else anterior?.();
  };
  const grupo = elegida ? grupoDe(estado, `${elegida.trimestreId}|${elegida.escenarioId}|${elegida.turno}`) : undefined;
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
    <div className="space-y-3" onTouchStart={empezarToque} onTouchEnd={acabarToque}>
      {/* Cabecera fija: alumno y cambio rápido al anterior/siguiente de la lista (también deslizando). */}
      <div ref={cabecera} className="sticky top-16 z-30 -mx-4 flex min-h-14 items-center gap-1 border-b-2 border-linha bg-fons/95 px-2 backdrop-blur lg:-mx-8 lg:px-6" data-testid="cabecera-ficha">
        <button type="button" aria-label="Tornar" onClick={tornar} className="grid size-11 shrink-0 place-items-center rounded-2xl border-2 border-linha bg-superficie text-tinta hover:bg-fons"><ArrowLeft size={20} /></button>
        <div className="min-w-0 flex-1 pl-1 leading-tight">
          <h1 className="text-base leading-tight font-black [overflow-wrap:anywhere] min-[380px]:text-lg">{a.nombre}</h1>
          <p className="text-xs font-semibold text-suau">{clase.nombre}{lista.length > 1 ? ` · ${pos + 1} de ${lista.length}` : ''}</p>
        </div>
        {lista.length > 1 && (
          <>
            <button type="button" aria-label="Alumne anterior" disabled={!anterior} onClick={() => anterior?.()}
              className="hidden size-11 place-items-center rounded-2xl border-2 border-linha bg-superficie hover:bg-fons disabled:opacity-30 sm:grid"><ChevronLeft size={20} /></button>
            <button type="button" aria-label="Alumne següent" disabled={!siguienteAlumno} onClick={() => siguienteAlumno?.()}
              className="hidden size-11 place-items-center rounded-2xl bg-blau text-white hover:bg-blau-fosc disabled:opacity-30 sm:grid"><ChevronRight size={20} /></button>
          </>
        )}
        {grupo && tri.modo === 'rubrica' && elegida && puedeEvaluar(estado, yo, elegida) && (
          <button type="button" onClick={() => { guardarModo('indicador'); ir(rutaGrupo(estado, yo, grupo, 'indicador')); }}
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-2xl border-2 border-linha bg-superficie px-2.5 text-xs font-extrabold text-blau hover:bg-fons">
            <ListChecks size={16} /> Per indicador
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Segmentado etiqueta="Trimèstre" className="flex-1" valor={trimestreId}
          onCambio={id => reemplazar({ ...ruta, trimestreId: id, partId: undefined, turno: undefined })}
          opciones={estado.trimestres.map(t => {
            const es = estadoTrim(t.id);
            return {
              v: t.id, aria: `${t.nombre}${t.cerrado ? ' (barrat)' : ''}${es.length ? '' : ', sense scenaris'}`, barrat: t.cerrado,
              t: <span className="flex flex-col items-center leading-tight sm:flex-row sm:gap-2">
                {t.cerrado && <MarcaBarrat />}
                <span>{t.numero}{t.numero === 1 ? 'èr' : 'au'} <span className="hidden sm:inline">trimèstre</span><span className="sm:hidden">trim.</span></span>
                <Puntos estados={es} />
              </span>,
            };
          })} />
        {esTutor && conPart.length > 0 && (
          <button type="button" onClick={() => ir({ v: 'informe', alumnoId, trimestreId })} aria-label={`Informe deth ${tri.nombre}`}
            className="flex min-h-14 shrink-0 flex-col items-center justify-center rounded-2xl border-2 border-linha bg-superficie px-3 text-xs font-extrabold text-blau hover:bg-fons">
            <FileText size={18} /> Informe
          </button>
        )}
      </div>
      <AvisoBarrat trimestreId={trimestreId} />

      {!filas.length && <Vacio>Encara non i a torns en {tri.nombre}.</Vacio>}
      {filas.length > 0 && (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3" aria-label="Scenaris deth trimèstre">
          {filas.map(f => {
            const esc = escenario(estado, f.p?.escenarioId ?? f.eleccion?.escenarioId ?? null);
            const sel = !!f.p && f.p.id === elegida?.id;
            if (!f.p) {
              return (
                <li key={f.turno} className="flex min-h-14 items-center gap-2 rounded-2xl border-2 border-dashed border-linha px-3 text-sm text-suau">
                  <span className="font-bold text-tinta">T{f.turno}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {f.eleccion?.estado === 'ABSENT' ? 'ABSENT · torn non realizat' : esc ? `${esc.nombre} · sense avaloracion encara` : 'Sense scenari'}
                  </span>
                  {esTutor && puedeAsignar(estado, yo) && f.eleccion?.estado !== 'ABSENT' && (
                    <button type="button" onClick={() => ir({ v: 'eleccions', claseId: clase.id })} className="min-h-11 px-1 font-extrabold text-blau">Assignar</button>
                  )}
                </li>
              );
            }
            const p = f.p;
            return (
              <li key={f.turno}>
                <button type="button" onClick={() => reemplazar({ ...ruta, trimestreId, partId: p.id, turno: p.turno, foco: false })} aria-pressed={sel}
                  className={`flex min-h-14 w-full items-center gap-2 rounded-2xl border-2 bg-superficie px-2 text-left transition ${sel ? 'border-blau' : 'border-linha hover:border-blau/40'}`}>
                  <PastillaEsc e={esc} />
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-sm font-extrabold">{esc!.nombre}</span>
                    <span className="block truncate text-xs text-suau">Torn {p.turno} · {puedeEvaluar(estado, yo, p) ? nombresResponsables(estado, p.responsables) : 'consulta'}</span>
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
        <div ref={zona} className="scroll-mt-[calc(4.25rem+var(--alto-ficha,3.5rem))] space-y-1.5">
          <div className="flex items-center gap-1.5 px-0.5 text-sm">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className="font-black leading-tight [overflow-wrap:anywhere] max-sm:w-full">{escenario(estado, elegida.escenarioId)?.nombre} · Torn {elegida.turno}</span>
              <ChipEtapa etapa={etapaDeParticipacion(estado, elegida)} />
              <EstadoChip estado={elegida.estado} />
            </div>
            {(puedeEvaluar(estado, yo, elegida) || esTutorDe(estado, yo, clase.id)) && doc?.estado !== 'Validat' && !tri.cerrado && (
              <button type="button" onClick={() => absencia(elegida)}
                className="inline-flex min-h-11 max-w-[40%] items-center gap-1.5 rounded-xl px-1.5 text-xs font-bold text-suau hover:bg-fons">
                <UserX size={15} /> {elegida.estado === 'ABSENT' ? 'Desmercar absència' : 'Absència'}
              </button>
            )}
          </div>
          {elegida.estado === 'ABSENT'
            ? <Vacio>Absència mercada: aguesta avaloracion non compde ena mèdia ni en informe.</Vacio>
            : tri.modo === 'escrita'
              ? <TextoCompartido key={elegida.id} p={elegida} yo={yo} />
              : <Rubrica key={elegida.id} p={elegida} yo={yo} anterior={lista.length > 1 ? anterior : undefined} siguienteAlumno={lista.length > 1 ? siguienteAlumno : undefined} />}
        </div>
      )}
    </div>
  );
}
