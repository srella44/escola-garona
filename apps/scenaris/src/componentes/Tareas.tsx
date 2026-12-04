import type { ReactNode } from 'react';
import { FileCheck2, Link2, ListChecks, Radio, UserRoundX } from 'lucide-react';
import {
  bajaVigente, docente, escenario, esDireccion, esResponsable, esTutorDe, evaluable, fechaCorta, indicadoresDe, momentoDocente, tareasEleccion,
  type EstadoEscenaris, type Docente,
} from '@garona/reglas-escenarios';
import type { Ruta } from '../sesion';
import { agrupar, alumnoDe, claseDeAlumno, clasesConAlumnos, leerModo, rutaEvaluar, rutaGrupo, trimCorto } from './comun';
import { PastillaEsc, varEsc } from './Escenario';

/*
 * Tareas del docente: las de «Per hèr» (Inici) y las de la campana de avisos salen de aquí, para que digan
 * lo mismo. Solo lo que se puede hacer: elecciones de turnos ABIERTOS, evaluaciones evaluables (trimestre
 * abierto, con rúbrica o texto), informes por revisar, enlaces pendientes y la web abierta (dirección), y la
 * baja temporal propia.
 */
export type Tarea = {
  /** Identidad estable de la tarea (la campana recuerda las vistas). */
  k: string; icono: ReactNode; t: string; d: string; r: Ruta;
  /** La misma que la tarjeta «Ara» de Inici (allí no se repite). */
  esAra?: boolean;
};

/** Icono de tarea sin escenario: cuadrado suave del color dado. */
export function Ic({ color, children }: { color: string; children: ReactNode }) {
  return <span aria-hidden style={varEsc({ color })} className="esc-suau grid size-10 shrink-0 place-items-center rounded-[14px]">{children}</span>;
}

export function tareasDocente(estado: EstadoEscenaris, yo: Docente): Tarea[] {
  const m = momentoDocente(estado, yo);
  const tareas: Tarea[] = [];
  const baja = bajaVigente(estado, yo.id);
  if (baja) {
    tareas.push({ k: `baixa-${baja.id}`, icono: <Ic color="#c27a00"><UserRoundX size={21} /></Ic>, t: 'Ès de baixa temporau',
      d: `${baja.finPrevista ? `Enquia eth ${fechaCorta(baja.finPrevista)} · ` : ''}es tues tasques les hè ${docente(estado, baja.sustitutoId)?.nombre ?? '—'}`, r: { v: 'inici' } });
  }
  const mias = estado.participaciones.filter(p => esResponsable(estado, yo.id, p));
  const clasesTut = esDireccion(yo) ? clasesConAlumnos(estado) : clasesConAlumnos(estado).filter(c => esTutorDe(estado, yo, c.id));
  const informes = estado.documentos.filter(d => d.estado === 'Entà revisar' && clasesTut.some(c => c.id === claseDeAlumno(estado, d.alumnoId).id));
  if (informes.length) {
    const d = informes[0];
    tareas.push({ k: `inf-${informes.length}`, icono: <Ic color="#2b59c3"><FileCheck2 size={21} /></Ic>, t: `Revisar ${informes.length} ${informes.length === 1 ? 'informe' : 'informes'}`,
      d: `${trimCorto(estado, d.trimestreId)} · prumèr: ${alumnoDe(estado, d.alumnoId).nombre}`, r: { v: 'informe', alumnoId: d.alumnoId, trimestreId: d.trimestreId } });
  }
  for (const x of tareasEleccion(estado, yo)) {
    const c = estado.clases.find(y => y.id === x.claseId)!;
    tareas.push({ k: `el-${c.id}-${x.turno.id}-${x.sinEscenario}`, icono: <Ic color="#ff8a1f"><ListChecks size={21} /></Ic>,
      t: `${x.sinEscenario} ${x.sinEscenario === 1 ? 'alumne' : 'alumnes'} sense scenari`,
      d: `Eleccions · ${c.nombre} · ${x.turno.nombre} · ${trimCorto(estado, x.turno.trimestreId)}`, r: { v: 'eleccions', claseId: c.id, turnoId: x.turno.id },
      esAra: m.tipo === 'eleccions' && m.claseId === c.id && m.turno.id === x.turno.id });
  }
  for (const g of agrupar(estado, mias)) {
    const e = escenario(estado, g.escenarioId);
    const ev = g.parts.filter(p => evaluable(estado, p));
    const completas = ev.filter(p => p.estado === 'En cors' && indicadoresDe(estado, p).length > 0 && indicadoresDe(estado, p).every(i => p.notas[i.id] !== undefined));
    if (completas.length) {
      tareas.push({ k: `bar-${g.clave}-${completas.length}`, icono: <PastillaEsc e={e} inclinada="e" />, t: `Barrar ${completas.length} ${completas.length === 1 ? 'avaloracion' : 'avaloracions'}`,
        d: `${e?.nombre ?? '—'} · Torn ${g.turno} · ${trimCorto(estado, g.trimestreId)}`, r: rutaEvaluar(estado, completas[0], g.parts.map(p => p.alumnoId)) });
    }
    if (!ev.length) continue;
    tareas.push({ k: `g-${g.clave}-${ev.length}`, icono: <PastillaEsc e={e} inclinada="d" />, t: `Avalorar ${e?.nombre ?? '—'}`,
      d: `${ev.length} de ${g.parts.length} pendents · Torn ${g.turno} · ${trimCorto(estado, g.trimestreId)}`, r: rutaGrupo(estado, yo, g, leerModo()),
      esAra: (m.tipo === 'avaluar' && m.grupo.clave === g.clave) || (m.tipo === 'texto' && m.trimestreId === g.trimestreId) });
  }
  if (esDireccion(yo)) {
    const enlaces = estado.elecciones.filter(e => e.estado === 'Enregistrada').length;
    if (enlaces) tareas.push({ k: `enl-${enlaces}`, icono: <Ic color="#5647af"><Link2 size={21} /></Ic>, t: `${enlaces} eleccions sense avaloracion`, d: 'Consòla · enlaç pendent', r: { v: 'cWeb' } });
    const web = estado.turnos.filter(t => t.abierto);
    if (web.length) tareas.push({ k: `web-${web.map(t => t.id).join('.')}`, icono: <Ic color="#21a366"><Radio size={21} /></Ic>, t: 'Web der alumnat dubèrta',
      d: web.map(t => `${trimCorto(estado, t.trimestreId)} · ${t.nombre}`).join(', '), r: { v: 'cWeb' } });
  }
  return tareas;
}
