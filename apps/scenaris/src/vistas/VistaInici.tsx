import { ChevronRight, FileCheck2, Link2, ListChecks, PencilLine, Play, Radio } from 'lucide-react';
import type { ReactNode } from 'react';
import { ClasesCentro } from '../componentes/ClasesCentro';
import { useSesion, type Ruta } from '../sesion';
import {
  BuscadorAlumnos, ListaGrupos, abierta, agrupar, alumnosDeClase, claseTutor, ordenTrabajo, rutaEvaluar, trimCorto, alumnoDe, claseDeAlumno, trimestreDe, clasesConAlumnos,
} from '../componentes/comun';
import { Cabecera } from '../ui';
import { escenario, esTutorDe, esDireccion, eleccionDe } from '@garona/reglas-escenarios';
import { useDatos } from '../datos';

/*
 * «Auei»: la pantalla de inicio responde a «¿qué tengo pendiente?».
 * - Un botón «Contunhar» lleva en un toque a la siguiente evaluación (rúbrica o texto).
 * - Mis evaluaciones abiertas, agrupadas por escenario y turno (como se evalúa en el aula).
 * - Tareas de tutoría o de dirección: informes por revisar, elecciones sin registrar, enlaces.
 * - Después, la búsqueda y las clases del centro.
 */
export function VistaInici() {
  const { estado, yo } = useDatos();
  const { ir } = useSesion();
  const mias = estado.participaciones.filter(p => p.responsables.includes(yo.id));
  const abiertas = mias.filter(abierta).sort(ordenTrabajo(estado));
  const siguiente = abiertas[0];
  const gruposAbiertos = agrupar(estado, mias).filter(g => g.parts.some(abierta));
  const gruposHechos = agrupar(estado, mias).length - gruposAbiertos.length;

  // Tutoría (o toda la escuela para la dirección).
  const clases = esDireccion(yo) ? clasesConAlumnos(estado) : clasesConAlumnos(estado).filter(c => esTutorDe(estado, yo, c.id));
  const informes = estado.documentos.filter(d => d.estado === 'Entà revisar' && clases.some(c => c.id === claseDeAlumno(estado, d.alumnoId).id));
  const sinEleccion = clases.flatMap(c => estado.turnos.map(t => ({
    c, t, n: alumnosDeClase(estado, c.id).filter(a => !eleccionDe(estado, a.id, t.trimestreId, t.numero)).length,
  }))).filter(x => x.n > 0);
  const enlaces = estado.elecciones.filter(e => e.estado === 'Enregistrada' && clases.some(c => c.id === claseDeAlumno(estado, e.alumnoId).id)).length;
  const abiertosAlumnado = estado.turnos.filter(t => t.abierto);
  const tutoria = claseTutor(estado, yo.id);

  const tareas: { k: string; icono: ReactNode; t: string; d: string; n?: number; r: Ruta }[] = [];
  if (informes.length) {
    const d = informes[0];
    tareas.push({ k: 'inf', icono: <FileCheck2 size={18} />, t: 'Informes entà revisar', n: informes.length,
      d: `2au trimèstre · prumèr: ${alumnoDe(estado, d.alumnoId).nombre}`, r: { v: 'informe', alumnoId: d.alumnoId, trimestreId: d.trimestreId } });
  }
  for (const x of sinEleccion.slice(0, 3)) {
    tareas.push({ k: `el-${x.c.id}-${x.t.id}`, icono: <ListChecks size={18} />, t: `${x.c.nombre} · ${x.t.nombre} · ${trimCorto(estado, x.t.trimestreId)}`, n: x.n,
      d: 'Alumnes sense scenari registrat', r: { v: 'eleccions', claseId: x.c.id, turnoId: x.t.id } });
  }
  if (esDireccion(yo) && enlaces) {
    tareas.push({ k: 'enl', icono: <Link2 size={18} />, t: 'Eleccions pendentes d’enlaç', n: enlaces, d: 'Sense avaloracion creada', r: { v: 'adminScenaris' } });
  }
  if (esDireccion(yo) && abiertosAlumnado.length) {
    tareas.push({ k: 'web', icono: <Radio size={18} />, t: 'Web der alumnat dubèrta', n: abiertosAlumnado.length,
      d: abiertosAlumnado.map(t => `${trimCorto(estado, t.trimestreId)} · ${t.nombre}`).join(', '), r: { v: 'adminScenaris' } });
  }

  const textoSiguiente = siguiente && trimestreDe(estado, siguiente.trimestreId).modo === 'escrita';
  const total = abiertas.length + informes.length;

  return (
    <div className="space-y-5">
      <Cabecera titulo="Auei" subtitulo={total ? `Bon dia, ${yo.nombre}. As ${total} causes entà hèr.` : `Bon dia, ${yo.nombre}. As tot al dia.`} />

      {siguiente && (
        <button type="button" onClick={() => ir(rutaEvaluar(estado, siguiente, gruposAbiertos.find(g => g.parts.includes(siguiente))?.parts.map(p => p.alumnoId)))}
          className="flex w-full items-center gap-4 rounded-3xl bg-petroli p-4 text-left text-white shadow-md hover:bg-petroli-fosc">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15 text-3xl" aria-hidden>{escenario(estado, siguiente.escenarioId)?.emoji}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold tracking-wider text-white/70 uppercase">{siguiente.estado === 'En cors' ? 'Contunhar' : 'Següent'} · {textoSiguiente ? 'tèxte' : 'rubrica'}</span>
            <span className="block truncate text-xl font-extrabold">{alumnoDe(estado, siguiente.alumnoId).nombre}</span>
            <span className="block truncate text-sm text-white/80">{escenario(estado, siguiente.escenarioId)?.nombre} · {trimCorto(estado, siguiente.trimestreId)} · Torn {siguiente.turno} · {claseDeAlumno(estado, siguiente.alumnoId).nombre}</span>
          </span>
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-petroli">
            {textoSiguiente ? <PencilLine size={20} /> : <Play size={20} />}
          </span>
        </button>
      )}

      {tareas.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-bold text-suau">{esDireccion(yo) ? 'Direccion' : `Tutoria${tutoria ? ` · ${tutoria.nombre}` : ''}`}</h2>
          <ul className="divide-y divide-linha overflow-hidden rounded-2xl bg-superficie shadow-sm ring-1 ring-linha">
            {tareas.map(t => (
              <li key={t.k}>
                <button type="button" onClick={() => ir(t.r)} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-fons/60">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-avis-suau text-avis">{t.icono}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{t.t}</span>
                    <span className="block truncate text-xs text-suau">{t.d}</span>
                  </span>
                  {t.n !== undefined && <span className="rounded-full bg-avis-suau px-2 py-0.5 text-sm font-bold text-avis">{t.n}</span>}
                  <ChevronRight size={16} className="shrink-0 text-suau" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!esDireccion(yo) && (
        <section>
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold text-suau">Es mies avaloracions</h2>
            {gruposHechos > 0 && (
              <button type="button" onClick={() => ir({ v: 'seguiment', general: false })} className="min-h-11 px-1 text-sm font-semibold text-petroli">
                + {gruposHechos} grops acabadi
              </button>
            )}
          </div>
          <ListaGrupos grupos={gruposAbiertos} yo={yo} vacio="Non as cap d’avaloracion pendenta. Bon trabalh!" />
        </section>
      )}

      <BuscadorAlumnos />
      <ClasesCentro />
    </div>
  );
}
