import { useState, type ReactNode } from 'react';
import {
  CalendarRange, ChartColumn, ChevronRight, FileCheck2, GraduationCap, ListChecks, Radio, Shapes, Shield, SlidersHorizontal, UserCog, Users, type LucideIcon,
} from 'lucide-react';
import { contarEstados, pendientesConsola, type EstadoEscenaris , pl } from '@garona/reglas-escenarios';
import { useDatos } from '../../datos';
import { useSesion, type Ruta } from '../../sesion';
import { alumnoDe, clasesConAlumnos, trimCorto } from '../../componentes/comun';
import { Cabecera, Chips, Volver } from '../../ui';

/*
 * Consòla (Mès › Consòla; solo dirección y administración, ADR 0009 y 0011). Primero la lista de secciones,
 * cada una con lo que dice su estado ahora («3 classes sense tutor», «Web barrada»…), para saber dónde entrar
 * sin abrirlas todas; cada sección tiene «Consòla» para volver y una fila de accesos a las demás.
 */

export interface Seccion { r: Ruta; t: string; icono: LucideIcon; color: string; fondo: string; resumen: (s: EstadoEscenaris) => string; aviso?: (s: EstadoEscenaris) => boolean }

const pct = (s: EstadoEscenaris) => {
  const c = contarEstados(s.participaciones);
  const validas = s.participaciones.length - c.ABSENT;
  return validas ? Math.round((c.Acabada / validas) * 100) : 0;
};

export const SECCIONES: Seccion[] = [
  { r: { v: 'cAlumnat' }, t: 'Alumnat', icono: Users, color: '#238a52', fondo: '#e7f5ec',
    resumen: s => `${pl(s.alumnos.length, 'alumne', 'alumnes')}${s.bajas?.length ? ` · ${s.bajas.length} de baixa` : ''} · nau, importar, cambiar de classa` },
  { r: { v: 'cProfessorat' }, t: 'Professorat', icono: UserCog, color: '#3567a8', fondo: '#e9f0f9',
    resumen: s => `${pl(s.docentes.length, 'docent actiu', 'docents actius')} · accèssi e PIN` },
  { r: { v: 'cTutories' }, t: 'Tutories', icono: GraduationCap, color: '#c48a12', fondo: '#fdf5e2',
    resumen: s => { const n = clasesConAlumnos(s).filter(c => !c.tutorId).length; return n ? `${pl(n, 'classa', 'classes')} damb alumnat sense tutor` : 'Totes es classes damb alumnat an tutor'; },
    aviso: s => clasesConAlumnos(s).some(c => !c.tutorId) },
  { r: { v: 'cScenaris' }, t: 'Scenaris', icono: Shapes, color: '#cb5b86', fondo: '#fdeef4',
    resumen: s => {
      const sin = s.escenarios.filter(e => e.activo && Object.values(e.responsables).some(l => !l?.length)).length;
      return `${s.escenarios.filter(e => e.activo).length} actius · caratules e responsables${sin ? ` · ${sin} sense responsable` : ''}`;
    },
    aviso: s => s.escenarios.some(e => e.activo && Object.values(e.responsables).some(l => !l?.length)) },
  { r: { v: 'cWeb' }, t: 'Torns', icono: Radio, color: '#2b59c3', fondo: '#e6edff',
    resumen: s => { const a = s.turnos.filter(t => t.abierto); return a.length ? `Web der alumnat dubèrta · ${a.map(t => t.nombre).join(', ')}` : 'Pròxim, dubèrt o acabat · web der alumnat barrada'; } },
  { r: { v: 'cTrimestres' }, t: 'Trimèstres', icono: CalendarRange, color: '#7d5bb0', fondo: '#f2edf9',
    resumen: s => `${s.trimestres.filter(t => t.cerrado).length}/${s.trimestres.length} barradi · rubriques` },
  { r: { v: 'resum' }, t: 'Progrès', icono: ChartColumn, color: '#21a366', fondo: '#e2f5ea',
    resumen: s => `${pct(s)}% des avaloracions acabades · per classa e docent` },
  { r: { v: 'config' }, t: 'Configuracion', icono: SlidersHorizontal, color: '#626a86', fondo: '#eef0f5',
    resumen: () => 'Mèdia, forma des caratules e registre de cambis' },
];

/** La lista de secciones (pantalla «Consòla»). */
export function VistaConsola() {
  const { estado } = useDatos();
  const { ir } = useSesion();
  return (
    <div className="space-y-4">
      <Cabecera titulo="Consòla" icono={<Shield />} subtitulo={`${estado.curso.nombre} · gestion deth centre`} />
      <PendentsConsola />
      <ul className="grid gap-2 lg:grid-cols-2" aria-label="Seccions dera consòla">
        {SECCIONES.map(x => (
          <li key={x.r.v}>
            <button type="button" onClick={() => ir(x.r)}
              className="flex min-h-[4.5rem] w-full items-center gap-3 rounded-3xl border-2 border-linha bg-superficie p-3 text-left transition hover:border-blau/30">
              <span className="inclinat-e grid size-12 shrink-0 place-items-center rounded-2xl" style={{ background: x.fondo, color: x.color }} aria-hidden><x.icono size={24} /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-[17px] font-black">{x.t}{x.aviso?.(estado) && <span className="size-2.5 rounded-full bg-avis-viu" aria-label="cau revisar" />}</span>
                <span className="block text-sm leading-snug font-semibold text-suau">{x.resumen(estado)}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-suau" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * «Pendents dera consòla»: lo del centro entero que ya no está en «Per hèr» (allí solo salen las tareas de tutor y
 * de responsable de escenario, también para la dirección). Alumnos sin escenario en turnos abiertos, por clase, e
 * informes por revisar de todo el centro. Si no hay nada, no se pinta.
 */
function PendentsConsola() {
  const { estado } = useDatos();
  const { ir } = useSesion();
  const [totes, setTotes] = useState(false);
  const p = pendientesConsola(estado);
  const items: { k: string; icono: ReactNode; t: string; d: string; r: Ruta }[] = [];
  if (p.informes.length) {
    const d = p.informes[0];
    items.push({ k: 'informes', icono: <FileCheck2 size={20} />, t: `Revisar ${pl(p.informes.length, 'informe', 'informes')}`,
      d: `Tot eth centre · prumèr: ${alumnoDe(estado, d.alumnoId).nombre} (${trimCorto(estado, d.trimestreId)})`, r: { v: 'informe', alumnoId: d.alumnoId, trimestreId: d.trimestreId } });
  }
  for (const x of p.eleccions) {
    const c = estado.clases.find(y => y.id === x.claseId);
    items.push({ k: `el-${x.claseId}-${x.turno.id}`, icono: <ListChecks size={20} />, t: `${pl(x.sinEscenario, 'alumne', 'alumnes')} sense scenari`,
      d: `Eleccions · ${c?.nombre ?? '—'} · ${x.turno.nombre} · ${trimCorto(estado, x.turno.trimestreId)}`, r: { v: 'eleccions', claseId: x.claseId, turnoId: x.turno.id } });
  }
  if (!items.length) return null;
  const visibles = totes ? items : items.slice(0, 4);
  return (
    <section aria-labelledby="pendents-consola" data-testid="pendents-consola">
      <div className="mb-2 flex items-baseline justify-between gap-2 px-1">
        <h2 id="pendents-consola" className="text-lg font-black">Pendents dera consòla</h2>
        {items.length > 4 && (
          <button type="button" onClick={() => setTotes(!totes)} aria-expanded={totes} className="min-h-11 px-1 text-sm font-extrabold text-blau">
            {totes ? 'Veir mens' : `Veir totes (${items.length})`}
          </button>
        )}
      </div>
      <ul className="grid gap-2 lg:grid-cols-2">
        {visibles.map(x => (
          <li key={x.k}>
            <button type="button" onClick={() => ir(x.r)} className="flex min-h-16 w-full items-center gap-3 rounded-3xl border-2 border-linha bg-superficie px-3 py-2 text-left hover:border-blau/30">
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-avis-suau text-tinta">{x.icono}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-extrabold">{x.t}</span>
                <span className="block truncate text-xs font-semibold text-suau">{x.d}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-suau" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Cabecera de una sección: «Consòla» para volver, título y la fila de accesos a las demás secciones. */
export function CabeceraConsola({ titulo, subtitulo, icono, acciones, volver }: { titulo: string; subtitulo?: string; icono?: ReactNode; acciones?: ReactNode; volver?: ReactNode }) {
  const { ruta, raiz, tornar } = useSesion();
  return (
    <div>
      {volver ?? <Volver onClick={() => raiz({ v: 'consola' })}>Consòla</Volver>}
      <Cabecera titulo={titulo} subtitulo={subtitulo} icono={icono} acciones={acciones} />
      {!volver && (
        <div data-sense-lliscar className="-mt-2 mb-1">
          <Chips valor={ruta.v} onCambio={v => { const x = SECCIONES.find(y => y.r.v === v); if (x) raiz(x.r); else tornar(); }}
            opciones={SECCIONES.map(x => ({ v: x.r.v, t: x.t }))} />
        </div>
      )}
    </div>
  );
}
