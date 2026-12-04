import type { ReactNode } from 'react';
import { FileCheck2, ListChecks, UserRoundX } from 'lucide-react';
import {
  bajaVigente, docente, escenario, esResponsable, evaluable, fechaCorta, indicadoresDe, informesPorRevisar, momentoDocente, tareasEleccion,
  type EstadoEscenaris, type Docente,
} from '@garona/reglas-escenarios';
import type { Ruta } from '../sesion';
import { agrupar, alumnoDe, leerModo, rutaEvaluar, rutaGrupo, trimCorto } from './comun';
import { PastillaEsc, varEsc } from './Escenario';

/*
 * Tareas del docente: las de «Per hèr» (Inici) y las de la campana de avisos salen de aquí, para que digan
 * lo mismo. Solo las de tutor y responsable de escenario, también para la dirección y la administración
 * (lo del centro entero, en «Pendents dera consòla»). Solo lo que se puede hacer: elecciones de turnos ABIERTOS, evaluaciones evaluables (trimestre
 * abierto, con rúbrica o texto), informes por revisar y la baja temporal propia. Nada de estados informativos
 * (web abierta, enlaces: el enlace es automático). Cada tarea lleva a su pantalla exacta; las de un grupo
 * llevan la etapa (chip de color), porque un escenario puede tener grupos de etapas distintas.
 */
export type Tarea = {
  /** Identidad estable de la tarea (la campana recuerda las vistas). */
  k: string; icono: ReactNode; t: string; d: string; r: Ruta;
  /** La misma que la tarjeta «Ara» de Inici (allí no se repite). */
  esAra?: boolean;
  /** Etapa del grupo (chip de color junto al título). */
  etapa?: string | null;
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
  // Solo lo de su tutoría y sus escenarios, también para la dirección: lo del centro está en la Consòla.
  const informes = informesPorRevisar(estado, yo);
  if (informes.length) {
    const d = informes[0];
    tareas.push({ k: `inf-${informes.length}`, icono: <Ic color="#2b59c3"><FileCheck2 size={21} /></Ic>, t: `Revisar ${informes.length} ${informes.length === 1 ? 'informe' : 'informes'}`,
      d: `${trimCorto(estado, d.trimestreId)} · prumèr: ${alumnoDe(estado, d.alumnoId).nombre}`, r: { v: 'informe', alumnoId: d.alumnoId, trimestreId: d.trimestreId } });
  }
  for (const x of tareasEleccion(estado, yo)) {
    const c = estado.clases.find(y => y.id === x.claseId)!;
    // Aviso de tutor (cualquier docente, de la dirección o no; el sustituto en lugar del tutor de baja): sale
    // SIEMPRE en «Per hèr» y en la campana, aunque «Ara» lleve a lo mismo (pedido del usuario, 2026-12-04).
    // La cifra es la de la lista de «Assignar scenaris» de esa clase y turno (alumnado activo sin elección).
    tareas.push({ k: `el-${c.id}-${x.turno.id}-${x.sinEscenario}`, icono: <Ic color="#ff8a1f"><ListChecks size={21} /></Ic>,
      t: `${x.sinEscenario} ${x.sinEscenario === 1 ? 'alumne' : 'alumnes'} de ${c.nombre} sense scenari`,
      d: `Assignar scenaris · ${x.turno.nombre} · ${trimCorto(estado, x.turno.trimestreId)}`, r: { v: 'eleccions', claseId: c.id, turnoId: x.turno.id } });
  }
  for (const g of agrupar(estado, mias)) {
    const e = escenario(estado, g.escenarioId);
    const ev = g.parts.filter(p => evaluable(estado, p));
    const completas = ev.filter(p => p.estado === 'En cors' && indicadoresDe(estado, p).length > 0 && indicadoresDe(estado, p).every(i => p.notas[i.id] !== undefined));
    if (completas.length) {
      tareas.push({ k: `bar-${g.clave}-${completas.length}`, icono: <PastillaEsc e={e} inclinada="e" />, t: `Barrar ${completas.length} ${completas.length === 1 ? 'avaloracion' : 'avaloracions'}`,
        d: `${e?.nombre ?? '—'} · Torn ${g.turno} · ${trimCorto(estado, g.trimestreId)}`, etapa: g.etapa, r: rutaEvaluar(estado, completas[0], g.parts.map(p => p.alumnoId)) });
    }
    if (!ev.length) continue;
    tareas.push({ k: `g-${g.clave}-${ev.length}`, icono: <PastillaEsc e={e} inclinada="d" />, t: `Avalorar ${e?.nombre ?? '—'}`,
      d: `${ev.length} de ${g.parts.length} pendents · Torn ${g.turno} · ${trimCorto(estado, g.trimestreId)}`, etapa: g.etapa, r: rutaGrupo(estado, yo, g, leerModo()),
      esAra: (m.tipo === 'avaluar' && m.grupo.clave === g.clave) || (m.tipo === 'texto' && m.trimestreId === g.trimestreId) });
  }
  return tareas;
}
