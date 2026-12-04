import { useState, type ReactNode } from 'react';
import {
  CalendarRange, ChartColumn, ChevronDown, ChevronRight, FileCheck2, Folder, FolderOpen, GraduationCap, ListChecks, Radio, Shapes, Shield, SlidersHorizontal, UserCog, Users, type LucideIcon,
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
  { r: { v: 'cInformes' }, t: 'Informes deth centre', icono: FileCheck2, color: '#b8541d', fondo: '#fdeee4',
    resumen: s => { const n = s.documentos.filter(d => d.estado === 'Entà revisar').length; return n ? `${pl(n, 'informe', 'informes')} entà revisar · per classa` : 'Totes es classes, per etapa e trimèstre'; },
    aviso: s => s.documentos.some(d => d.estado === 'Entà revisar') },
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

/** «Pendents dera consòla» dubèrt o barrat, recordado en este dispositivo (por defecto, barrat). */
const CLAU_PENDENTS = 'scenaris.consola.pendents';
const pendentsGuardado = (): boolean => { try { return localStorage.getItem(CLAU_PENDENTS) === 'obert'; } catch { return false; } };
const guardarPendents = (v: boolean) => { try { localStorage.setItem(CLAU_PENDENTS, v ? 'obert' : 'barrat'); } catch { /* sin almacenamiento: no se recuerda */ } };

type ItemPendent = { k: string; t: string; d: string; r: Ruta };

/**
 * «Pendents dera consòla»: lo del centro entero que ya no está en «Per hèr» (allí solo salen las tareas de tutor y
 * de responsable de escenario, también para la dirección). Una CARPETA plegable (pedido del usuario, 2026-12-04):
 * cerrada, una línea con el total y el resumen; abierta, los avisos agrupados por tipo (informes por revisar del
 * centro; alumnos sin escenario de turnos abiertos, por clase y turno). Abierta o cerrada se recuerda en el aparato.
 * Si no hay nada, no se pinta.
 */
function PendentsConsola() {
  const { estado } = useDatos();
  const { ir } = useSesion();
  const [obert, setObert] = useState(pendentsGuardado);
  const p = pendientesConsola(estado);
  const informes: ItemPendent[] = [];
  if (p.informes.length) {
    const d = p.informes[0];
    informes.push({ k: 'informes', t: `Revisar ${pl(p.informes.length, 'informe', 'informes')}`,
      d: `Informes deth centre · prumèr: ${alumnoDe(estado, d.alumnoId).nombre} (${trimCorto(estado, d.trimestreId)})`,
      r: { v: 'cInformes', claseId: estado.alumnos.find(a => a.id === d.alumnoId)?.claseId, trimestreId: d.trimestreId } });
  }
  const eleccions: ItemPendent[] = p.eleccions.map(x => ({
    k: `el-${x.claseId}-${x.turno.id}`, t: `${estado.clases.find(y => y.id === x.claseId)?.nombre ?? '—'} · ${pl(x.sinEscenario, 'alumne', 'alumnes')} sense scenari`,
    d: `Assignar scenaris · ${x.turno.nombre} · ${trimCorto(estado, x.turno.trimestreId)}`, r: { v: 'eleccions', claseId: x.claseId, turnoId: x.turno.id },
  }));
  const total = informes.length + eleccions.length;
  if (!total) return null;
  const clases = new Set(p.eleccions.map(x => x.claseId)).size;
  const resumen = [
    clases ? `${pl(clases, 'classa', 'classes')} damb alumnes sense scenari` : '',
    p.informes.length ? `${pl(p.informes.length, 'informe', 'informes')} entà revisar` : '',
  ].filter(Boolean).join(' · ');
  const alternar = () => { setObert(!obert); guardarPendents(!obert); };
  const Carpeta = obert ? FolderOpen : Folder;
  const grupos: { k: string; t: string; icono: ReactNode; items: ItemPendent[] }[] = [
    { k: 'informes', t: 'Informes entà revisar', icono: <FileCheck2 size={20} />, items: informes },
    { k: 'eleccions', t: 'Alumnes sense scenari', icono: <ListChecks size={20} />, items: eleccions },
  ].filter(g => g.items.length);
  return (
    <section aria-labelledby="pendents-consola" data-testid="pendents-consola" className="rounded-3xl border-2 border-avis-viu/40 bg-avis-suau/50">
      <h2 id="pendents-consola">
        <button type="button" onClick={alternar} aria-expanded={obert} aria-controls="pendents-consola-lista"
          className="flex min-h-16 w-full items-center gap-3 rounded-3xl px-3 py-2 text-left">
          <span aria-hidden className="inclinat-e grid size-11 shrink-0 place-items-center rounded-2xl bg-avis-viu text-irange-tinta"><Carpeta size={22} /></span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-[17px] font-black">
              Pendents dera consòla
              <span className="rounded-full bg-avis px-2 py-0.5 text-xs font-black text-white" data-testid="pendents-consola-total" aria-label={pl(total, 'avís', 'avisos')}>{total}</span>
            </span>
            <span className="block text-sm leading-snug font-semibold text-suau">{resumen}</span>
          </span>
          <ChevronDown size={20} className={`shrink-0 text-suau transition ${obert ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      </h2>
      {obert && (
        <div id="pendents-consola-lista" className="space-y-3 px-3 pb-3">
          {grupos.map(g => (
            <div key={g.k}>
              <h3 className="mb-1.5 flex items-center gap-1.5 px-1 text-xs font-extrabold tracking-wider text-avis uppercase">{g.t} <span className="text-suau">· {g.items.length}</span></h3>
              <ul className="grid gap-2 lg:grid-cols-2" aria-label={g.t}>
                {g.items.map(x => (
                  <li key={x.k}>
                    <button type="button" onClick={() => ir(x.r)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 border-linha bg-superficie px-3 py-2 text-left hover:border-blau/30">
                      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-[12px] bg-avis-suau text-tinta">{g.icono}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-extrabold">{x.t}</span>
                        <span className="block truncate text-xs font-semibold text-suau">{x.d}</span>
                      </span>
                      <ChevronRight size={18} className="shrink-0 text-suau" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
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
