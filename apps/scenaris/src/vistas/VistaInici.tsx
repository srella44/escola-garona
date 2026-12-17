import { useState, type ReactNode } from 'react';
import { ArrowRight, CheckCircle2, ChevronRight, FileCheck2, ListChecks, PartyPopper, PencilLine, Radio, Shield, Users } from 'lucide-react';
import { useSesion, type Ruta } from '../sesion';
import {
  abierta, agrupar, alumnoDe, claseDeAlumno, leerModo, ordenTrabajo, rutaEvaluar, rutaGrupo, trimCorto, trimestreDe,
} from '../componentes/comun';
import { ChipEtapa, PastillaEsc, varEsc } from '../componentes/Escenario';
import {
  bajaVigente, docente, esDireccion, esResponsable, fechaCorta, pendientesConsola, pl,
  escenario, listaY, momentoDocente, type Escenario,
} from '@garona/reglas-escenarios';
import { useDatos } from '../datos';
import { tareasDocente, type Tarea } from '../componentes/Tareas';

/*
 * Inici: responde a «¿qué toca ahora?». Una tarjeta grande «Ara» que sabe en qué momento del curso estamos
 * (elegir escenario, evaluar con rúbrica, aportar al texto del 2.º trimestre) y lleva en un toque al siguiente
 * alumno o indicador; debajo, «Per hèr»: como mucho 4 tareas y «Veir totes». Igual para todo el profesorado
 * (también la dirección, que imparte escenarios). Dirección recibe además un resumen separado del centro.
 */

export function VistaInici() {
  const { estado, yo } = useDatos();
  const { ir } = useSesion();
  const [totes, setTotes] = useState(false);
  const m = momentoDocente(estado, yo);
  const baja = bajaVigente(estado, yo.id);
  const triActual = estado.trimestres.find(t => !t.cerrado) ?? estado.trimestres.at(-1);

  // ---- Per hèr (las mismas tareas que la campana, sin repetir la de «Ara»)
  const tareas: Tarea[] = tareasDocente(estado, yo).filter(t => !t.esAra && !t.k.startsWith('baixa-'));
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
      <Ara m={m} otras={tareas.length} />
      {esDireccion(yo) && <Centro />}

      {(tareas.length > 0 || !esDireccion(yo)) && <section>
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
                    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1"><span className="font-extrabold leading-tight [overflow-wrap:anywhere]">{t.t}</span><ChipEtapa etapa={t.etapa} /></span>
                    <span className="mt-1 block text-xs font-semibold text-suau">{t.d}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-suau" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>}
    </div>
  );
}

/** Accesos de la dirección, separados de los avisos personales de cada docente. */
function Centro() {
  const { estado } = useDatos();
  const { ir } = useSesion();
  const { informes, eleccions } = pendientesConsola(estado);
  const primero = informes[0];
  const clases = new Set(eleccions.map(x => x.claseId)).size;
  const turno = eleccions[0];
  return (
    <section aria-label="Gestion deth centre" data-testid="inici-centre">
      <button type="button" onClick={() => ir({ v: 'consola' })} className="mb-1 flex min-h-11 w-full items-center gap-1.5 rounded-xl px-1 text-left hover:bg-superficie">
        <Shield size={20} className="text-blau" aria-hidden />
        <span className="flex-1 text-base font-black min-[360px]:text-lg">Gestion deth centre</span>
        <span className="text-sm font-extrabold text-blau">Consòla</span>
        <ChevronRight className="text-blau" size={18} aria-hidden />
      </button>
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" onClick={() => ir({ v: 'cInformes', trimestreId: primero?.trimestreId, claseId: estado.alumnos.find(a => a.id === primero?.alumnoId)?.claseId })}
          className="flex min-h-16 items-center gap-3 rounded-3xl border-2 border-linha bg-superficie p-3 text-left hover:border-blau/40">
          <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${primero ? 'bg-avis-suau text-avis' : 'bg-ok-suau text-ok'}`}><FileCheck2 size={22} aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-black">Informes deth centre</span>
            <span className={`block text-sm font-bold ${primero ? 'text-avis' : 'text-ok'}`}>{primero ? `${pl(informes.length, 'informe', 'informes')} entà revisar` : 'Arren entà revisar'}</span>
          </span>
          <ChevronRight className="shrink-0 text-suau" size={18} aria-hidden />
        </button>
        <button type="button" onClick={() => ir(turno ? { v: 'eleccions', claseId: turno.claseId, turnoId: turno.turno.id } : { v: 'cWeb' })}
          className="flex min-h-16 items-center gap-3 rounded-3xl border-2 border-linha bg-superficie p-3 text-left hover:border-blau/40">
          <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${turno ? 'bg-avis-suau text-avis' : 'bg-blau-suau text-blau'}`}>
            {turno ? <ListChecks size={22} aria-hidden /> : <Radio size={22} aria-hidden />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-black">{turno ? 'Assignar scenaris' : 'Torns'}</span>
            <span className={`block text-sm font-bold ${turno ? 'text-avis' : 'text-suau'}`}>{turno ? `${pl(clases, 'classa', 'classes')} damb alumnes sense scenari` : 'Web der alumnat'}</span>
          </span>
          <ChevronRight className="shrink-0 text-suau" size={18} aria-hidden />
        </button>
      </div>
    </section>
  );
}

/** Tarjeta «Ara»: el momento del curso y el botón «Contunhar». */
function Ara({ m, otras }: { m: ReturnType<typeof momentoDocente>; otras: number }) {
  const { estado, yo } = useDatos();
  const { ir } = useSesion();
  let esc: Escenario | undefined;
  let titulo: string, meta: string, accion: { t: string; r: Ruta } | null = null, icono: ReactNode;
  let barra: { hechos: number; total: number; texto: ReactNode; derecha: string } | null = null;
  if (m.tipo === 'avaluar') {
    esc = escenario(estado, m.grupo.escenarioId);
    const clases = [...new Set(m.grupo.parts.map(p => claseDeAlumno(estado, p.alumnoId).nombre))];
    titulo = `Avalorar ${esc?.nombre ?? '—'}`;
    meta = `${listaY(clases)} · Torn ${m.grupo.turno} · rubrica T${trimestreDe(estado, m.grupo.trimestreId).numero}`;
    barra = { hechos: m.total - m.pendientes, total: m.total, texto: <><b className="font-black">{m.pendientes} de {m.total}</b> pendents</>, derecha: `${m.total - m.pendientes} ${m.total - m.pendientes === 1 ? 'hèt' : 'hèts'}` };
    accion = { t: 'Contunhar', r: rutaGrupo(estado, yo, m.grupo, leerModo()) };
  } else if (m.tipo === 'texto') {
    esc = escenario(estado, m.siguiente.escenarioId);
    titulo = `Era tua part deth tèxte de ${m.pendientes} ${m.pendientes === 1 ? 'alumne' : 'alumnes'}`;
    meta = `${trimestreDe(estado, m.trimestreId).nombre} · comentari compartit · prumèr: ${alumnoDe(estado, m.siguiente.alumnoId).nombre}`;
    barra = { hechos: m.total - m.pendientes, total: m.total, texto: <><b className="font-black">{m.pendientes} de {m.total}</b> pendents</>, derecha: `${m.total - m.pendientes} ${m.total - m.pendientes === 1 ? 'hèt' : 'hèts'}` };
    const g = agrupar(estado, estado.participaciones.filter(p => esResponsable(estado, yo.id, p) && p.trimestreId === m.trimestreId)).find(x => x.parts.includes(m.siguiente));
    accion = { t: 'Contunhar', r: rutaEvaluar(estado, m.siguiente, g?.parts.filter(abierta).sort(ordenTrabajo(estado)).map(p => p.alumnoId)) };
  } else if (m.tipo === 'eleccions') {
    const clase = estado.clases.find(c => c.id === m.claseId);
    titulo = `${m.sinEscenario} ${m.sinEscenario === 1 ? 'alumne' : 'alumnes'} sense scenari`;
    meta = `${clase?.nombre ?? ''} · ${m.turno.nombre} · ${trimCorto(estado, m.turno.trimestreId)}${m.abiertoAlumnado ? ' · web der alumnat dubèrta' : ''}`;
    barra = { hechos: m.total - m.sinEscenario, total: m.total, texto: <><b className="font-black">{m.total - m.sinEscenario} de {m.total}</b> damb scenari</>, derecha: 'Eleccions' };
    accion = { t: 'Assignar scenaris', r: { v: 'eleccions', claseId: m.claseId, turnoId: m.turno.id } };
  } else {
    // Sin nada que evaluar ni elegir, pero con otras tareas (informes…): no decir «tot al dia».
    titulo = otras || esDireccion(yo) ? 'Arren entà avalorar ara' : 'As tot al dia!';
    meta = otras ? `Te demoren ${otras} ${otras === 1 ? 'tasca' : 'tasques'} en «Per hèr».`
      : esDireccion(yo) ? 'Es tues tasques de docent, ath dia.' : 'Non te demore arren pendent. Bon trabalh!';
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
          {m.tipo === 'avaluar' && <ChipEtapa etapa={m.grupo.etapa} className="mt-1" />}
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
