import { useState } from 'react';
import { Award, Blocks, Lock, BookOpen, ChevronDown, ChevronRight, Lightbulb, Puzzle, Rocket, Shapes, Sparkles, Star } from 'lucide-react';
import {
  clasesTutor, fechaCorta, fechaLocal,
  abierta, agrupar, alumno, claseDe, contarEstados, escenario, indicadoresDe, nombresHoy, ordenTrabajo, puedeEvaluar, siguienteIndicadorGrupo, trimestre,
  type Alumno, type Clase, type Docente, type EstadoEscenaris, type Grupo, type Nivel, type Participacion, type Trimestre,
} from '@garona/reglas-escenarios';
import { useDatos } from '../datos';
import { useSesion, type Ruta } from '../sesion';
import { Buscador, EstadoChip, Puntos } from '../ui';
import { ChipEtapa, PastillaEsc } from './Escenario';

/* Consultas de pantalla sobre el estado (nunca `undefined`: con datos filtrados por rol puede faltar algo). */
export const alumnoDe = (s: EstadoEscenaris, id: string): Alumno => alumno(s, id) ?? { id, nombre: '—', claseId: '' };
export const claseDeAlumno = (s: EstadoEscenaris, id: string): Clase => claseDe(s, id) ?? { id: '', nombre: '—', nivel: '4au', grupo: '', tutorId: null };
export const trimestreDe = (s: EstadoEscenaris, id: string): Trimestre => trimestre(s, id) ?? { id, nombre: '—', numero: 1, cerrado: false, modo: 'rubrica' };
/* ---------- Trimestre barrat: visible en todas partes ---------- */

/** Opción de un selector de trimestre: candado, rayado y «Barrat» cuando está cerrado. */
export function opcionTrimestre(t: Trimestre) {
  return {
    v: t.id, aria: t.cerrado ? `${t.nombre} (barrat)` : t.nombre, barrat: t.cerrado,
    t: t.cerrado
      ? <span className="flex flex-col items-center leading-tight"><MarcaBarrat /><span>T{t.numero}</span></span>
      : `T${t.numero}`,
  };
}
/** Marca pequeña «🔒 Barrat» para opciones de trimestre con contenido propio. */
export const MarcaBarrat = () => (
  <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold uppercase"><Lock size={11} aria-hidden="true" />Barrat</span>
);
export const opcionesTrimestre = (s: EstadoEscenaris) => s.trimestres.map(opcionTrimestre);

/** «Barrat eth 12/03/2027 per Direccion» (cuando se sabe). */
export function quanBarrat(t: Trimestre) {
  const dia = t.cerradoAt ? fechaCorta(fechaLocal(t.cerradoAt)) : '';
  return [dia && `eth ${dia}`, t.cerradoPor && `per ${t.cerradoPor}`].filter(Boolean).join(' ');
}

/** Banda de cabecera: «1èr trimèstre barrat · sonque consulta». Nada si el trimestre está abierto. */
export function AvisoBarrat({ trimestreId, className = '' }: { trimestreId: string | null | undefined; className?: string }) {
  const { estado } = useDatos();
  const t = trimestreId ? trimestre(estado, trimestreId) : undefined;
  if (!t?.cerrado) return null;
  const quan = quanBarrat(t);
  return (
    <div role="status" data-testid="trimestre-barrat" className={`aviso-barrat flex items-start gap-3 rounded-2xl px-4 py-3 ${className}`}>
      <Lock size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 text-sm">
        <b className="font-extrabold">{t.nombre} barrat · sonque consulta</b>
        <span className="block text-xs">Es avaloracions, es tèxtes e es informes d’aguest trimèstre non se pòden modificar{quan ? `. Barrat ${quan}` : ''}.</span>
      </p>
    </div>
  );
}

/** Clases con alumnado (las demás no tienen nada que mostrar). */
export const clasesConAlumnos = (s: EstadoEscenaris) => s.clases.filter(c => s.alumnos.some(a => a.claseId === c.id));

/** «Mèstra Aura e Mèstre Dàrius» */
export const nombresResponsables = (s: EstadoEscenaris, ids: readonly string[]) => nombresHoy(s, ids);

export const turnosDe = (s: EstadoEscenaris, trimestreId: string) =>
  s.turnos.filter(t => t.trimestreId === trimestreId).sort((a, b) => a.numero - b.numero);

export const alumnosDeClase = (s: EstadoEscenaris, claseId: string) => s.alumnos.filter(a => a.claseId === claseId);

/** Resumen de las evaluaciones de un alumno (todos los trimestres). */
export function resumenAlumno(s: EstadoEscenaris, alumnoId: string) {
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
  const { estado } = useDatos();
  const { ir } = useSesion();
  const [q, setQ] = useState('');
  const norm = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const res = q.trim() ? estado.alumnos.filter(a => norm(`${a.nombre} ${claseDeAlumno(estado, a.id).nombre}`).includes(norm(q.trim()))).slice(0, 8) : [];
  return (
    <div className="relative">
      <Buscador valor={q} onCambio={setQ} />
      {q.trim() && (
        <ul className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-3xl border-2 border-linha bg-superficie shadow-lg">
          {!res.length && <li className="px-4 py-3 text-sm text-suau">Cap d’alumne trobat.</li>}
          {res.map(a => (
            <li key={a.id}>
              <button type="button" onClick={() => ir({ v: 'ficha', alumnoId: a.id, lista: alumnosDeClase(estado, a.claseId).map(x => x.id) })}
                className="flex min-h-12 w-full items-center justify-between gap-2 px-4 text-left hover:bg-fons">
                <span className="font-semibold">{a.nombre}</span><span className="text-xs text-suau">{claseDeAlumno(estado, a.id).nombre}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Texto corto de un trimestre: «1èr trim.» */
export const trimCorto = (s: EstadoEscenaris, id: string) => { const t = trimestre(s, id); return t ? `${t.numero}${t.numero === 1 ? 'èr' : 'au'} trim.` : ''; };

export const claseTutor = (s: EstadoEscenaris, docenteId: string) => clasesTutor(s, { id: docenteId })[0];

/* ---------- Grupos de evaluación (escenario · trimestre · turno) ---------- */

export { abierta, agrupar, ordenEstado, ordenTrabajo, trimestrePorDefecto, type Grupo } from '@garona/reglas-escenarios';

/* ---------- Modo de evaluar (por alumno o por indicador), recordado en este dispositivo ---------- */

export type ModoAvaluar = 'alumne' | 'indicador';
const CLAVE_MODO = 'scenaris-mode-avalorar';
export function leerModo(): ModoAvaluar {
  try { return localStorage.getItem(CLAVE_MODO) === 'indicador' ? 'indicador' : 'alumne'; } catch { return 'alumne'; }
}
export function guardarModo(m: ModoAvaluar) {
  try { localStorage.setItem(CLAVE_MODO, m); } catch { /* sin almacenamiento */ }
}

/** El grupo (escenario · trimestre · turno · etapa) de una evaluación, con las del mismo docente o de todos (dirección). */
export function grupoDe(s: EstadoEscenaris, clave: string): Grupo | undefined {
  const [trimestreId, escenarioId, turno] = clave.split('|');
  const grupos = agrupar(s, s.participaciones.filter(p => p.trimestreId === trimestreId && p.escenarioId === escenarioId && p.turno === Number(turno)));
  // Claves antiguas sin etapa (enlaces guardados): el primer grupo.
  return grupos.find(g => g.clave === clave) ?? (clave.split('|').length === 3 ? grupos[0] : undefined);
}

/**
 * Ruta para seguir evaluando un grupo en el modo elegido: por alumno, la ficha del siguiente pendiente;
 * por indicador (solo rúbrica), el siguiente indicador con huecos.
 */
export function rutaGrupo(s: EstadoEscenaris, yo: Docente, g: Grupo, modo: ModoAvaluar): Ruta {
  const pendientes = g.parts.filter(abierta).sort(ordenTrabajo(s));
  const siguiente = pendientes.find(p => puedeEvaluar(s, yo, p)) ?? pendientes[0] ?? g.parts[0];
  const lista = g.parts.map(p => p.alumnoId);
  if (modo === 'indicador' && trimestre(s, g.trimestreId)?.modo === 'rubrica' && siguiente.rubricaId) {
    const parts = g.parts.filter(p => p.rubricaId === siguiente.rubricaId);
    const inds = indicadoresDe(s, siguiente);
    return { v: 'indicador', clave: g.clave, rubricaId: siguiente.rubricaId, indicadorId: siguienteIndicadorGrupo(s, yo, inds, parts) ?? inds[0]?.id };
  }
  return rutaEvaluar(s, siguiente, lista);
}

/** Ruta a la ficha de una evaluación, bajando directo a la rúbrica o al texto. */
export function rutaEvaluar(s: EstadoEscenaris, p: Participacion, lista?: string[]): Ruta {
  return { v: 'ficha', alumnoId: p.alumnoId, lista: lista ?? alumnosDeClase(s, claseDeAlumno(s, p.alumnoId).id).map(a => a.id),
    trimestreId: p.trimestreId, partId: p.id, turno: p.turno, foco: true };
}

/**
 * Una fila por grupo: escenario, turno, un punto por alumno y botón para evaluar
 * el siguiente pendiente. Al tocar la fila se despliegan los alumnos.
 */
export function FilaGrupo({ g, yo, conTrimestre = true, conResponsables = false, abiertoInicial = false, compacto = false }:
  { g: Grupo; yo: Docente; conTrimestre?: boolean; conResponsables?: boolean; abiertoInicial?: boolean; compacto?: boolean }) {
  const { estado } = useDatos();
  const { ir } = useSesion();
  const [abiertoG, setAbierto] = useState(abiertoInicial);
  const e = escenario(estado, g.escenarioId) ?? { emoji: '·', nombre: '—', color: '#8a90a6', icono: 'estela' as const };
  const lista = g.parts.map(p => p.alumnoId);
  const pendientes = g.parts.filter(abierta);
  const siguiente = [...pendientes].sort(ordenTrabajo(estado)).find(p => puedeEvaluar(estado, yo, p));
  const clases = [...new Set(g.parts.map(p => claseDeAlumno(estado, p.alumnoId).nombre))].join(', ');
  return (
    <li className="bg-superficie">
      <div className="flex items-center gap-2 pr-2">
        <button type="button" onClick={() => setAbierto(!abiertoG)} aria-expanded={abiertoG}
          className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 pl-3 text-left hover:bg-fons/60">
          {!compacto && <PastillaEsc e={e} />}
          <span className="min-w-0 flex-1">
            {compacto
              // Bajo la cabecera del ciclo y del escenario: solo lo nuevo (turno, clases, puntos).
              ? <span className="block truncate font-extrabold">Torn {g.turno}</span>
              : <span className="flex min-w-0 items-center gap-1.5"><span className="truncate font-extrabold">{e.nombre} <span className="font-semibold text-suau">· Torn {g.turno}</span></span><ChipEtapa etapa={g.etapa} /></span>}
            <span className="block truncate text-xs text-suau">
              {trimestre(estado, g.trimestreId)?.cerrado && <span className="mr-1 text-barrat"><MarcaBarrat /></span>}
              {conTrimestre ? `${trimCorto(estado, g.trimestreId)} · ` : ''}{clases}{conResponsables ? ` · ${nombresResponsables(estado, g.parts[0].responsables)}` : ''}
            </span>
            <Puntos className="mt-1" estados={g.parts.map(p => p.estado)} />
          </span>
          <ChevronDown size={16} className={`shrink-0 text-suau transition ${abiertoG ? 'rotate-180' : ''}`} />
        </button>
        {siguiente ? (
          <button type="button" onClick={() => ir(rutaEvaluar(estado, siguiente, lista))}
            className="flex min-h-11 shrink-0 items-center gap-1 rounded-2xl bg-blau px-3 text-sm font-extrabold text-white hover:bg-blau-fosc"
            aria-label={`Avalorar ${e.nombre}${g.etapa ? ` (${g.etapa})` : ''}, torn ${g.turno}: ${pendientes.length} ${pendientes.length === 1 ? 'pendent' : 'pendents'}`}>
            {pendientes.length} <ChevronRight size={16} />
          </button>
        ) : pendientes.length ? (
          <span className="shrink-0 rounded-full bg-avis-suau px-2 py-0.5 text-xs font-bold text-avis">{pendientes.length} pend.</span>
        ) : (
          <span className="shrink-0 rounded-full bg-ok-suau px-2 py-0.5 text-xs font-bold text-ok">Fèt</span>
        )}
      </div>
      {abiertoG && (
        <ul className="grid gap-1 border-t-2 border-linha bg-fons/50 p-2 sm:grid-cols-2">
          {g.parts.map(p => (
            <li key={p.id}>
              <button type="button" onClick={() => ir(rutaEvaluar(estado, p, lista))}
                className="flex min-h-11 w-full items-center gap-2 rounded-2xl border-2 border-linha bg-superficie px-3 text-left text-sm hover:border-blau/40">
                <span className="min-w-0 flex-1 truncate font-semibold">{alumnoDe(estado, p.alumnoId).nombre} <span className="font-normal text-suau">· {claseDeAlumno(estado, p.alumnoId).nombre}</span></span>
                <EstadoChip estado={p.estado} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** Lista de grupos en una tarjeta, con estado vacío discreto. */
export function ListaGrupos({ grupos, yo, vacio, conTrimestre, conResponsables, compacto }:
  { grupos: Grupo[]; yo: Docente; vacio: string; conTrimestre?: boolean; conResponsables?: boolean; compacto?: boolean }) {
  if (!grupos.length) return <p className="rounded-3xl border-2 border-dashed border-linha px-4 py-3 text-sm text-suau">{vacio}</p>;
  return (
    <ul className="divide-y-2 divide-linha overflow-hidden rounded-3xl border-2 border-linha">
      {grupos.map(g => <FilaGrupo key={g.clave} g={g} yo={yo} conTrimestre={conTrimestre} conResponsables={conResponsables} compacto={compacto} />)}
    </ul>
  );
}
