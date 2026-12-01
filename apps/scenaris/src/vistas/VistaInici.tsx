import { useState, type ReactNode } from 'react';
import { ArrowRight, CheckCircle2, ChevronRight, FileCheck2, Link2, ListChecks, PartyPopper, PencilLine, Radio, Users } from 'lucide-react';
import { useSesion, type Ruta } from '../sesion';
import {
  abierta, agrupar, alumnoDe, claseDeAlumno, clasesConAlumnos, leerModo, ordenTrabajo, rutaEvaluar, rutaGrupo, trimCorto, trimestreDe,
} from '../componentes/comun';
import { PastillaEsc, varEsc } from '../componentes/Escenario';
import {
  bajaVigente, docente, esResponsable, fechaCorta,
  clasesDeEleccion, escenario, esDireccion, esTutorDe, indicadoresDe, momentoDocente, sinEscenario, trimestre, type Escenario,
} from '@garona/reglas-escenarios';
import { useDatos } from '../datos';

/*
 * Inici: responde a «¿qué toca ahora?». Una tarjeta grande «Ara» que sabe en qué momento del curso estamos
 * (elegir escenario, evaluar con rúbrica, aportar al texto del 2.º trimestre) y lleva en un toque al siguiente
 * alumno o indicador; debajo, «Per hèr»: como mucho 4 tareas y «Veir totes». Igual para todo el profesorado
 * (también la dirección, que imparte escenarios); la gestión está en «Mès › Consòla».
 */
type Tarea = { k: string; icono: ReactNode; t: string; d: string; r: Ruta };

export function VistaInici() {
  const { estado, yo } = useDatos();
  const { ir } = useSesion();
  const [totes, setTotes] = useState(false);
  const m = momentoDocente(estado, yo);
  const baja = bajaVigente(estado, yo.id);
  const triActual = estado.trimestres.find(t => !t.cerrado) ?? estado.trimestres.at(-1);

  // ---- Per hèr
  const tareas: Tarea[] = [];
  const mias = estado.participaciones.filter(p => esResponsable(estado, yo.id, p));
  const clasesTut = esDireccion(yo) ? clasesConAlumnos(estado) : clasesConAlumnos(estado).filter(c => esTutorDe(estado, yo, c.id));
  const informes = estado.documentos.filter(d => d.estado === 'Entà revisar' && clasesTut.some(c => c.id === claseDeAlumno(estado, d.alumnoId).id));
  if (informes.length) {
    const d = informes[0];
    tareas.push({ k: 'inf', icono: <Ic color="#2b59c3"><FileCheck2 size={21} /></Ic>, t: `Revisar ${informes.length} ${informes.length === 1 ? 'informe' : 'informes'}`,
      d: `${trimCorto(estado, d.trimestreId)} · prumèr: ${alumnoDe(estado, d.alumnoId).nombre}`, r: { v: 'informe', alumnoId: d.alumnoId, trimestreId: d.trimestreId } });
  }
  const vivos = estado.turnos.filter(t => !trimestre(estado, t.trimestreId)?.cerrado);
  for (const c of clasesDeEleccion(estado, yo)) {
    for (const t of vivos) {
      const n = sinEscenario(estado, c.id, t).length;
      if (!n || (m.tipo === 'eleccions' && m.claseId === c.id && m.turno.id === t.id)) continue;
      tareas.push({ k: `el-${c.id}-${t.id}`, icono: <Ic color="#ff8a1f"><ListChecks size={21} /></Ic>, t: `${n} ${n === 1 ? 'alumne' : 'alumnes'} sense scenari`,
        d: `Eleccions · ${c.nombre} · ${t.nombre} · ${trimCorto(estado, t.trimestreId)}`, r: { v: 'eleccions', claseId: c.id, turnoId: t.id } });
    }
  }
  const grupos = agrupar(estado, mias);
  for (const g of grupos) {
    const e = escenario(estado, g.escenarioId);
    const completas = g.parts.filter(p => p.estado === 'En cors' && indicadoresDe(estado, p).length > 0 && indicadoresDe(estado, p).every(i => p.notas[i.id] !== undefined));
    if (completas.length) {
      tareas.push({ k: `bar-${g.clave}`, icono: <PastillaEsc e={e} inclinada="e" />, t: `Barrar ${completas.length} ${completas.length === 1 ? 'avaloracion' : 'avaloracions'}`,
        d: `${e?.nombre ?? '—'} · Torn ${g.turno} · ${trimCorto(estado, g.trimestreId)}`, r: rutaEvaluar(estado, completas[0], g.parts.map(p => p.alumnoId)) });
    }
    const pend = g.parts.filter(abierta);
    if (!pend.length || (m.tipo === 'avaluar' && m.grupo.clave === g.clave) || (m.tipo === 'texto' && m.trimestreId === g.trimestreId)) continue;
    tareas.push({ k: `g-${g.clave}`, icono: <PastillaEsc e={e} inclinada="d" />, t: `Avalorar ${e?.nombre ?? '—'}`,
      d: `${pend.length} de ${g.parts.length} pendents · Torn ${g.turno} · ${trimCorto(estado, g.trimestreId)}`, r: rutaGrupo(estado, yo, g, leerModo()) });
  }
  if (esDireccion(yo)) {
    const enlaces = estado.elecciones.filter(e => e.estado === 'Enregistrada').length;
    if (enlaces) tareas.push({ k: 'enl', icono: <Ic color="#5647af"><Link2 size={21} /></Ic>, t: `${enlaces} eleccions sense avaloracion`, d: 'Consòla · enlaç pendent', r: { v: 'cWeb' } });
    const web = estado.turnos.filter(t => t.abierto);
    if (web.length) tareas.push({ k: 'web', icono: <Ic color="#21a366"><Radio size={21} /></Ic>, t: 'Web der alumnat dubèrta',
      d: web.map(t => `${trimCorto(estado, t.trimestreId)} · ${t.nombre}`).join(', '), r: { v: 'cWeb' } });
  }
  const visibles = totes ? tareas : tareas.slice(0, 4);

  return (
    <div className="space-y-5">
      <div className="px-1">
        <h1 className="text-[1.6rem] leading-tight font-black">Bon dia, {yo.nombre.replace(/\(.*?\)/g, '').trim().split(' ').at(-1)}!</h1>
        <p className="mt-0.5 text-xs font-extrabold tracking-wider text-suau uppercase">
          <span className="text-blau">Scenaris</span> · {estado.curso.nombre}{triActual ? ` · ${triActual.nombre}` : ''}
        </p>
      </div>

      {baja && (
        <p className="rounded-3xl border-2 border-avis/30 bg-avis-suau p-3 text-sm font-semibold text-tinta" role="note" data-testid="avis-baixa">
          <b>Ès de baixa temporau</b>{baja.finPrevista ? ` enquia eth ${fechaCorta(baja.finPrevista)}` : ''}. Es tues tasques les hè {docente(estado, baja.sustitutoId)?.nombre ?? '—'}:
          tu pòs consultar-les, mès non cambiar-les.
        </p>
      )}
      <Ara m={m} />

      <section>
        <div className="mb-2 flex items-baseline justify-between gap-2 px-1">
          <h2 className="text-lg font-black">Per hèr</h2>
          {tareas.length > 4 && (
            <button type="button" onClick={() => setTotes(!totes)} aria-expanded={totes} className="min-h-11 px-1 text-sm font-extrabold text-blau">
              {totes ? 'Veir mens' : `Veir totes (${tareas.length})`}
            </button>
          )}
        </div>
        {!tareas.length ? (
          <p className="flex items-center gap-2 rounded-3xl border-2 border-dashed border-linha px-4 py-3 text-sm font-semibold text-suau"><CheckCircle2 size={18} className="text-ok" /> Arren mès entà ara.</p>
        ) : (
          <ul className="space-y-2">
            {visibles.map(t => (
              <li key={t.k}>
                <button type="button" onClick={() => ir(t.r)} className="flex min-h-16 w-full items-center gap-3 rounded-3xl border-2 border-linha bg-superficie px-3 py-2 text-left hover:border-blau/30">
                  {t.icono}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-extrabold">{t.t}</span>
                    <span className="block truncate text-xs font-semibold text-suau">{t.d}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-suau" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Icono de tarea sin escenario: cuadrado suave del color dado. */
function Ic({ color, children }: { color: string; children: ReactNode }) {
  return <span aria-hidden style={varEsc({ color })} className="esc-suau grid size-10 shrink-0 place-items-center rounded-[14px]">{children}</span>;
}

/** Tarjeta «Ara»: el momento del curso y el botón «Contunhar». */
function Ara({ m }: { m: ReturnType<typeof momentoDocente> }) {
  const { estado, yo } = useDatos();
  const { ir } = useSesion();
  let esc: Escenario | undefined;
  let titulo: string, meta: string, accion: { t: string; r: Ruta } | null = null, icono: ReactNode;
  let barra: { hechos: number; total: number; texto: ReactNode; derecha: string } | null = null;
  if (m.tipo === 'avaluar') {
    esc = escenario(estado, m.grupo.escenarioId);
    const clases = [...new Set(m.grupo.parts.map(p => claseDeAlumno(estado, p.alumnoId).nombre))];
    titulo = `Avalorar ${esc?.nombre ?? '—'}`;
    meta = `${clases.join(' e ')} · Torn ${m.grupo.turno} · rubrica T${trimestreDe(estado, m.grupo.trimestreId).numero}`;
    barra = { hechos: m.total - m.pendientes, total: m.total, texto: <><b className="font-black">{m.pendientes} de {m.total}</b> pendents</>, derecha: `${m.total - m.pendientes} hèts` };
    accion = { t: 'Contunhar', r: rutaGrupo(estado, yo, m.grupo, leerModo()) };
  } else if (m.tipo === 'texto') {
    esc = escenario(estado, m.siguiente.escenarioId);
    titulo = `Era tua part deth tèxte de ${m.pendientes} ${m.pendientes === 1 ? 'alumne' : 'alumnes'}`;
    meta = `${trimestreDe(estado, m.trimestreId).nombre} · comentari compartit · prumèr: ${alumnoDe(estado, m.siguiente.alumnoId).nombre}`;
    barra = { hechos: m.total - m.pendientes, total: m.total, texto: <><b className="font-black">{m.pendientes} de {m.total}</b> pendents</>, derecha: `${m.total - m.pendientes} hèts` };
    const g = agrupar(estado, estado.participaciones.filter(p => esResponsable(estado, yo.id, p) && p.trimestreId === m.trimestreId)).find(x => x.parts.includes(m.siguiente));
    accion = { t: 'Contunhar', r: rutaEvaluar(estado, m.siguiente, g?.parts.filter(abierta).sort(ordenTrabajo(estado)).map(p => p.alumnoId)) };
  } else if (m.tipo === 'eleccions') {
    const clase = estado.clases.find(c => c.id === m.claseId);
    titulo = `${m.sinEscenario} ${m.sinEscenario === 1 ? 'alumne' : 'alumnes'} sense scenari`;
    meta = `${clase?.nombre ?? ''} · ${m.turno.nombre} · ${trimCorto(estado, m.turno.trimestreId)}${m.abiertoAlumnado ? ' · web der alumnat dubèrta' : ''}`;
    barra = { hechos: m.total - m.sinEscenario, total: m.total, texto: <><b className="font-black">{m.total - m.sinEscenario} de {m.total}</b> damb scenari</>, derecha: 'Eleccions' };
    accion = { t: 'Assignar scenaris', r: { v: 'eleccions', claseId: m.claseId, turnoId: m.turno.id } };
  } else {
    titulo = 'As tot al dia!';
    meta = 'Non te demore arren pendent. Bon trabalh!';
  }
  if (m.tipo === 'eleccions') icono = <span style={varEsc({ color: '#ff8a1f' })} className="esc-icono inclinat-d grid size-14 shrink-0 place-items-center rounded-[22px]" aria-hidden><Users size={28} /></span>;
  else if (m.tipo === 'aldia') icono = <span style={varEsc({ color: '#21a366' })} className="esc-icono inclinat-d grid size-14 shrink-0 place-items-center rounded-[22px]" aria-hidden><PartyPopper size={28} /></span>;
  else icono = <PastillaEsc e={esc} mida="xl" tono="fuerte" inclinada="d" className="shadow-[0_8px_16px_-6px_var(--esc)]" />;
  const color = m.tipo === 'eleccions' ? '#ff8a1f' : m.tipo === 'aldia' ? '#21a366' : esc?.color;

  return (
    <section className="ara rounded-[1.75rem] p-4" style={color ? varEsc({ color }) : undefined} aria-label="Ara">
      <p className="ara-eyebrow flex items-center gap-2 text-[11.5px] font-black tracking-[0.1em] uppercase">
        <span className="size-2 rounded-full bg-irange shadow-[0_0_0_4px_#fff]" aria-hidden /> Ara
      </p>
      <div className="mt-2.5 flex items-center gap-3">
        {icono}
        <div className="min-w-0">
          <h2 className="text-[1.35rem] leading-tight font-black">{titulo}</h2>
          <p className="mt-0.5 text-sm font-semibold text-suau">{meta}</p>
        </div>
      </div>
      {barra && (
        <div className="mt-3.5 mb-3">
          <div className="mb-1.5 flex justify-between text-sm"><span>{barra.texto}</span><span className="font-semibold text-suau">{barra.derecha}</span></div>
          <div className="ara-barra h-3 overflow-hidden rounded-full" role="progressbar" aria-valuemin={0} aria-valuemax={barra.total} aria-valuenow={barra.hechos}>
            <span className="block h-full rounded-full" style={{ width: `${barra.total ? Math.max(4, (barra.hechos / barra.total) * 100) : 0}%` }} />
          </div>
        </div>
      )}
      {accion && (
        <button type="button" onClick={() => ir(accion.r)}
          className="mt-1 flex min-h-[3.25rem] w-full items-center justify-center gap-2 rounded-[20px] bg-irange text-[17px] font-black text-irange-tinta shadow-[0_10px_20px_-12px_rgb(199_90_0/0.8)] hover:brightness-95">
          {accion.t} {m.tipo === 'texto' ? <PencilLine size={20} /> : <ArrowRight size={20} strokeWidth={2.6} />}
        </button>
      )}
    </section>
  );
}
