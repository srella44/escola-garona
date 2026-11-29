import { useState } from 'react';
import { Award, Blocks, BookOpen, Lightbulb, Puzzle, Rocket, Shapes, Sparkles, Star } from 'lucide-react';
import type { Nivel } from '@garona/reglas-escenarios';
import { ALUMNOS, CLASES, docente, type EstadoDemo, type Participacion } from '../demo/datos';
import { alumno, claseDe, contarEstados } from '../demo/logica';
import { useSesion } from '../sesion';
import { Buscador } from '../ui';

/** «Mèstra Aura e Mèstre Dàrius» */
export function nombresResponsables(ids: readonly string[]) {
  const n = ids.map(id => docente(id)?.nombre ?? '—');
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} e ${n.at(-1)}` : n[0] ?? '';
}

export const turnosDe = (s: EstadoDemo, trimestreId: string) =>
  s.turnos.filter(t => t.trimestreId === trimestreId).sort((a, b) => a.numero - b.numero);

export const alumnosDeClase = (claseId: string) => ALUMNOS.filter(a => a.claseId === claseId);

/** Resumen de las evaluaciones de un alumno (todos los trimestres). */
export function resumenAlumno(s: EstadoDemo, alumnoId: string) {
  return contarEstados(s.participaciones.filter(p => p.alumnoId === alumnoId));
}

export type FiltroAlumnos = 'toti' | 'pendents' | 'contunhar' | 'acabades';
export function pasaFiltro(c: ReturnType<typeof resumenAlumno>, f: FiltroAlumnos) {
  if (f === 'pendents') return c.Pendent > 0;
  if (f === 'contunhar') return c['En cors'] > 0;
  if (f === 'acabades') return c.Acabada > 0 && c.Pendent + c['En cors'] === 0;
  return true;
}

/** Color e icono de cada nivel (cuadrícula «Alumnes per classa»). */
export const ESTILO_NIVEL: Record<Nivel, { color: string; fondo: string; icono: typeof Star }> = {
  I3: { color: '#d6457f', fondo: '#fdeef4', icono: Star },
  I4: { color: '#1a97b5', fondo: '#e6f6fa', icono: Puzzle },
  I5: { color: '#7d5bb0', fondo: '#f2edf9', icono: Sparkles },
  '1èr': { color: '#cf3f35', fondo: '#fdecea', icono: Shapes },
  '2au': { color: '#c48a12', fondo: '#fdf5e2', icono: BookOpen },
  '3au': { color: '#5d962f', fondo: '#f0f7e8', icono: Blocks },
  '4au': { color: '#238a52', fondo: '#e7f5ec', icono: Lightbulb },
  '5au': { color: '#3567a8', fondo: '#e9f0f9', icono: Rocket },
  '6au': { color: '#d4692a', fondo: '#fdf0e6', icono: Award },
};

/** Buscador de alumnos con resultados en lista (abre la ficha). */
export function BuscadorAlumnos() {
  const { ir } = useSesion();
  const [q, setQ] = useState('');
  const norm = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const res = q.trim() ? ALUMNOS.filter(a => norm(`${a.nombre} ${claseDe(a.id).nombre}`).includes(norm(q.trim()))).slice(0, 8) : [];
  return (
    <div className="relative">
      <Buscador valor={q} onCambio={setQ} />
      {q.trim() && (
        <ul className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-2xl bg-superficie shadow-lg ring-1 ring-linha">
          {!res.length && <li className="px-4 py-3 text-sm text-suau">Cap d’alumne trobat.</li>}
          {res.map(a => (
            <li key={a.id}>
              <button type="button" onClick={() => ir({ v: 'ficha', alumnoId: a.id, lista: alumnosDeClase(a.claseId).map(x => x.id) })}
                className="flex min-h-12 w-full items-center justify-between gap-2 px-4 text-left hover:bg-fons">
                <span className="font-semibold">{a.nombre}</span><span className="text-xs text-suau">{claseDe(a.id).nombre}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Texto corto de una participación: «1èr trim. · Torn 2 · Laboratòri». */
export const trimCorto = (id: string) => ({ t1: '1èr trim.', t2: '2au trim.', t3: '3au trim.' } as Record<string, string>)[id] ?? id;

export const nombreAlumno = (id: string) => alumno(id).nombre;
export const claseTutor = (docenteId: string) => CLASES.find(c => c.tutorId === docenteId);
export const ordenEstado: Record<Participacion['estado'], number> = { 'En cors': 0, Pendent: 1, Acabada: 2, ABSENT: 3 };
