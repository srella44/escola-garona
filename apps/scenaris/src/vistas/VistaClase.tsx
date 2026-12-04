import { pl } from '@garona/reglas-escenarios';
import { useState, type ReactNode } from 'react';
import { ChartColumn, Check, ChevronRight, CircleAlert, ClipboardCheck, ListChecks, SlidersHorizontal } from 'lucide-react';
import {
  cifrasClase, docente, escenario, etapaDe, filasClase, gruposPorEscenario, gruposPorEstado, puedeAsignar, trimestreActual, turnoActual, turnosTrimestre,
  type FilaClase,
} from '@garona/reglas-escenarios';
import { useSesion } from '../sesion';
import { claseTutor, ESTILO_NIVEL, AvisoBarrat, opcionesTrimestre } from '../componentes/comun';
import { IconoEsc, varEsc } from '../componentes/Escenario';
import { Caratula } from '../componentes/Caratula';
import { Avatar, Chips, Segmentado, Vacio, Volver } from '../ui';
import { useDatos } from '../datos';

/*
 * Dentro de una clase (pantalla definitiva elegida por el usuario): cabecera del color del nivel con el tutor y
 * cuatro cifras (alumnes · avaloradi · pendentes · sense scenari), pestañas Alumnes · Scenaris · Eleccions y una
 * fila por alumno con el icono del escenario del turno y su estado. «Agrupar: Cap · Per estat · Per scenari»
 * (por defecto «Cap»; se recuerda en el dispositivo). «Per estat» ordena por tareas: pendientes de evaluar
 * («Avalorar ›»), sin escenario en el turno («Registrar ›») y evaluados. Trimestre y turno: los de ahora.
 */

type Agrupar = 'cap' | 'estat' | 'scenari';
type Pestana = 'alumnes' | 'scenaris' | 'eleccions';
const CLAU = 'scenaris.classa.agrupar';
const leerAgrupar = (): Agrupar => {
  try { const v = localStorage.getItem(CLAU); return v === 'estat' || v === 'scenari' ? v : 'cap'; } catch { return 'cap'; }
};
const guardarAgrupar = (v: Agrupar) => { try { localStorage.setItem(CLAU, v); } catch { /* sin almacenamiento: no se recuerda */ } };

export function VistaClase({ claseId, tutoria = false }: { claseId?: string; tutoria?: boolean }) {
  const { estado, yo } = useDatos();
  const { ir, raiz, tornar } = useSesion();
  const clase = tutoria ? claseTutor(estado, yo.id) : estado.clases.find(c => c.id === claseId);
  const [tri, setTri] = useState(() => trimestreActual(estado)?.id ?? estado.trimestres[0]?.id ?? '');
  const [turnoSel, setTurnoSel] = useState<number | null>(null);
  const [pestana, setPestana] = useState<Pestana>('alumnes');
  const [agrupar, setAgrupar] = useState<Agrupar>(leerAgrupar);

  if (!clase) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-black">Tutoria</h1>
        <Vacio>Non ès tutor de cap de classa. Es tues avaloracions son en «Avalorar».</Vacio>
      </div>
    );
  }
  const st = ESTILO_NIVEL[clase.nivel];
  const turnos = turnosTrimestre(estado, tri);
  const turno = turnoSel ?? turnoActual(estado, tri, clase.id);
  const turnoObj = turnos.find(t => t.numero === turno);
  const filas = filasClase(estado, clase.id, tri, turno);
  const c = cifrasClase(filas);
  const tutor = docente(estado, clase.tutorId);
  const lista = filas.map(f => f.alumno.id);
  const abrirFicha = (f: FilaClase) => ir({ v: 'ficha', alumnoId: f.alumno.id, lista, trimestreId: tri, ...(f.participacion ? { partId: f.participacion.id } : {}) });
  const registrar = puedeAsignar(estado, yo, clase.id) && turnoObj ? () => ir({ v: 'eleccions', claseId: clase.id, turnoId: turnoObj.id }) : undefined;
  const cambiarAgrupar = (v: Agrupar) => { setAgrupar(v); guardarAgrupar(v); };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Volver onClick={() => (tutoria ? raiz({ v: 'alumnat' }) : tornar())}>Classes</Volver>
        <span className="flex items-center gap-2">
          <span className="text-xs font-black tracking-wider uppercase" style={{ color: st.color }}>{etapaDe(clase.nivel)}</span>
          <button type="button" onClick={() => ir({ v: 'estadisticas', claseId: clase.id })} aria-label="Estadistiques dera classa" title="Estadistiques dera classa"
            className="grid size-11 place-items-center rounded-xl border-2 border-linha bg-superficie text-blau hover:bg-fons"><ChartColumn size={18} /></button>
        </span>
      </div>

      <section className="relative overflow-hidden rounded-[2rem] p-4 text-white" style={{ background: st.color }} aria-label={`Classa ${clase.nombre}`}>
        <span aria-hidden className="pointer-events-none absolute -top-10 -right-10 size-36 rounded-full bg-white/10" />
        <div className="relative flex items-center justify-between gap-3">
          <h1 className="flex items-center gap-2 text-[2.6rem] leading-none font-black">{clase.nivel}
            <span className="grid size-11 place-items-center rounded-2xl bg-white/20 text-2xl">{clase.grupo}</span></h1>
          <span className="flex min-w-0 items-center gap-2 rounded-full bg-white/15 py-1 pr-3 pl-1">
            {tutor ? <Avatar nombre={tutor.nombre} className="size-9 bg-white text-xs text-tinta" /> : null}
            <span className="min-w-0 text-left leading-tight">
              <span className="block text-[11px] font-bold opacity-85">Tutoria</span>
              <span className="block truncate text-sm font-extrabold">{tutor?.nombre ?? 'sense tutor'}</span>
            </span>
          </span>
        </div>
        <div className="relative mt-4 grid grid-cols-4 gap-2" data-testid="cifres-classa">
          <Cifra n={c.alumnes} t="alumnes" />
          <Cifra n={c.avaloradi} t="avaloradi" />
          <Cifra n={c.pendentes} t="pendentes" tono="text-irange-fosc" />
          <Cifra n={c.senseScenari} t="sense scenari" tono="text-error" />
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <Segmentado etiqueta="Trimèstre" className="flex-1" valor={tri} onCambio={v => { setTri(v); setTurnoSel(null); }}
          opciones={opcionesTrimestre(estado)} />
        {turnos.length > 1 && (
          <span className="flex flex-1 items-center gap-2">
            <span className="text-xs font-extrabold text-suau">Torn</span>
            <Segmentado etiqueta="Torn" className="flex-1" valor={String(turno)} onCambio={v => setTurnoSel(Number(v))}
              opciones={turnos.map(t => ({ v: String(t.numero), t: String(t.numero), aria: `Torn ${t.numero}` }))} />
          </span>
        )}
      </div>
      <AvisoBarrat trimestreId={tri} />

      <Segmentado etiqueta="Vista dera classa" valor={pestana} onCambio={setPestana} opciones={[
        { v: 'alumnes', t: 'Alumnes' }, { v: 'scenaris', t: 'Scenaris' },
        { v: 'eleccions', t: <>Eleccions{c.senseScenari > 0 && <span className="rounded-full bg-irange px-1.5 text-xs text-irange-tinta">{c.senseScenari}</span>}</>, aria: `Eleccions (${c.senseScenari} sense scenari)` },
      ]} />

      {!filas.length ? <Vacio>Aguesta classa non a alumnat.</Vacio> : pestana === 'alumnes' ? (
        <>
          <div className="flex items-center gap-2">
            <span className="flex shrink-0 items-center gap-1 text-xs font-extrabold text-suau"><SlidersHorizontal size={14} /> Agrupar</span>
            <div className="min-w-0 flex-1" data-sense-lliscar>
              <Chips valor={agrupar} onCambio={cambiarAgrupar} opciones={[{ v: 'cap', t: 'Cap' }, { v: 'estat', t: 'Per estat' }, { v: 'scenari', t: 'Per scenari' }]} />
            </div>
          </div>
          {agrupar === 'cap' && <Lista filas={filas} abrir={abrirFicha} turno={turno} />}
          {agrupar === 'estat' && <PorEstado filas={filas} abrir={abrirFicha} turno={turno} registrar={registrar} />}
          {agrupar === 'scenari' && <PorEscenario filas={filas} abrir={abrirFicha} turno={turno} />}
        </>
      ) : pestana === 'scenaris' ? <PorEscenario filas={filas} abrir={abrirFicha} turno={turno} conCaratula /> : (
        <Elecciones filas={filas} registrar={registrar} turno={turno} />
      )}
    </div>
  );
}

function Cifra({ n, t, tono = 'text-tinta' }: { n: number; t: string; tono?: string }) {
  return (
    <span className="flex flex-col items-center justify-center rounded-2xl bg-white px-1 py-2 text-center">
      <span className={`text-2xl leading-none font-black ${tono}`}>{n}</span>
      <span className="mt-0.5 text-[11px] leading-tight font-bold text-suau">{t}</span>
    </span>
  );
}

const PILL: Record<FilaClase['estado'], { t: string; c: string }> = {
  Acabada: { t: 'Avalorat', c: 'bg-ok-suau text-ok' },
  'En cors': { t: 'En cors', c: 'bg-avis-suau text-avis' },
  Pendent: { t: 'Pendent', c: 'border-2 border-dashed border-[#d8ccb6] text-suau' },
  ABSENT: { t: 'Absència', c: 'bg-fons text-suau' },
  'no-realizat': { t: 'ABSENT', c: 'bg-fons text-suau' },
  enregistrada: { t: 'Sense fica', c: 'bg-info-suau text-info' },
  sense: { t: 'Sense scenari', c: 'bg-[#fff0e3] text-irange-fosc' },
};
function Pill({ e }: { e: FilaClase['estado'] }) {
  const p = PILL[e];
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold whitespace-nowrap ${p.c}`}>{e === 'Acabada' && <Check size={13} strokeWidth={3} />}{p.t}</span>;
}

function Fila({ f, abrir, turno }: { f: FilaClase; abrir: (f: FilaClase) => void; turno: number | null }) {
  const { estado } = useDatos();
  const e = escenario(estado, f.eleccion?.escenarioId);
  return (
    <li>
      <button type="button" onClick={() => abrir(f)} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-fons/60">
        <Avatar nombre={f.alumno.nombre} className="size-10 bg-blau-suau text-xs text-blau" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-extrabold">{f.alumno.nombre}</span>
          {e ? (
            <span className="flex items-center gap-1.5 text-sm font-bold" style={varEsc(e)}>
              <span className="esc-icono grid size-5 shrink-0 place-items-center rounded-md"><IconoEsc e={e} size={12} /></span>
              <span className="esc-tinta truncate">{e.nombre}</span>
            </span>
          ) : <span className="block truncate text-sm text-suau">{f.estado === 'no-realizat' ? 'Torn non realizat' : `Torn ${turno ?? '–'} · encara non a triat`}</span>}
        </span>
        <Pill e={f.estado} />
      </button>
    </li>
  );
}

const Caja = ({ children, etiqueta }: { children: ReactNode; etiqueta?: string }) => (
  <ul aria-label={etiqueta} className="divide-y-2 divide-linha overflow-hidden rounded-3xl border-2 border-linha bg-superficie">{children}</ul>
);

function Lista({ filas, abrir, turno }: { filas: FilaClase[]; abrir: (f: FilaClase) => void; turno: number | null }) {
  return <Caja etiqueta="Alumnes dera classa">{filas.map(f => <Fila key={f.alumno.id} f={f} abrir={abrir} turno={turno} />)}</Caja>;
}

/** Un grupo de «Per estat»: título con su número y acción, las primeras filas y «Veir N mès». */
function Grupo({ titulo, icono, tono, filas, max, accion, abrir, turno }: {
  titulo: string; icono: ReactNode; tono: string; filas: FilaClase[]; max: number; accion?: { t: string; f: () => void };
  abrir: (f: FilaClase) => void; turno: number | null;
}) {
  const [todo, setTodo] = useState(false);
  if (!filas.length) return null;
  const vis = todo ? filas : filas.slice(0, max);
  return (
    <section aria-label={titulo}>
      <h3 className="mb-1.5 flex items-center gap-2 px-1 text-sm font-black">
        <span className={`flex items-center gap-1.5 ${tono}`}>{icono}{titulo}</span>
        <span className="rounded-full border-2 border-linha px-1.5 text-xs text-suau">{filas.length}</span>
        {accion && <button type="button" onClick={accion.f} className="ml-auto inline-flex min-h-9 items-center gap-0.5 rounded-xl px-2 text-sm font-black text-blau hover:bg-blau/5">{accion.t}<ChevronRight size={15} /></button>}
      </h3>
      <Caja>
        {vis.map(f => <Fila key={f.alumno.id} f={f} abrir={abrir} turno={turno} />)}
        {filas.length > vis.length && (
          <li><button type="button" onClick={() => setTodo(true)} className="flex min-h-11 w-full items-center justify-center gap-1 text-sm font-black text-blau hover:bg-fons/60">
            Veir {filas.length - vis.length} mès <ChevronRight size={15} /></button></li>
        )}
      </Caja>
    </section>
  );
}

function PorEstado({ filas, abrir, turno, registrar }: { filas: FilaClase[]; abrir: (f: FilaClase) => void; turno: number | null; registrar?: () => void }) {
  const { raiz } = useSesion();
  const g = gruposPorEstado(filas);
  return (
    <div className="space-y-4">
      <Grupo titulo="Pendents d’avalorar" icono={<ClipboardCheck size={16} />} tono="text-irange-fosc" filas={g.pendientes} max={3} abrir={abrir} turno={turno}
        accion={{ t: 'Avalorar', f: () => raiz({ v: 'avalorar' }) }} />
      <Grupo titulo={`Sense scenari · Torn ${turno ?? '–'}`} icono={<ListChecks size={16} />} tono="text-blau" filas={g.sinEscenario} max={4} abrir={abrir} turno={turno}
        accion={registrar && { t: 'Registrar', f: registrar }} />
      <Grupo titulo="Sense fica d’avaloracion" icono={<CircleAlert size={16} />} tono="text-info" filas={g.sinFicha} max={3} abrir={abrir} turno={turno} />
      <Grupo titulo="Avaloradi" icono={<Check size={16} />} tono="text-ok" filas={g.avaluados} max={2} abrir={abrir} turno={turno} />
      <Grupo titulo="Absències" icono={<CircleAlert size={16} />} tono="text-suau" filas={g.otros} max={3} abrir={abrir} turno={turno} />
    </div>
  );
}

function PorEscenario({ filas, abrir, turno, conCaratula = false }: { filas: FilaClase[]; abrir: (f: FilaClase) => void; turno: number | null; conCaratula?: boolean }) {
  const { estado } = useDatos();
  const g = gruposPorEscenario(estado, filas);
  return (
    <div className="space-y-4">
      {g.escenarios.map(x => {
        const e = escenario(estado, x.escenarioId)!;
        const pend = x.filas.filter(f => f.estado === 'Pendent' || f.estado === 'En cors').length;
        return (
          <section key={x.escenarioId} aria-label={e.nombre}>
            <h3 className="mb-1.5 flex items-center gap-2.5 px-1 font-black" style={varEsc(e)}>
              {conCaratula ? <Caratula e={e} forma={estado.config.formaCaratula} mida="xs" inclinada={false} className="w-10" />
                : <span className="esc-icono grid size-6 place-items-center rounded-lg"><IconoEsc e={e} size={14} /></span>}
              <span className="esc-tinta">{e.nombre}</span>
              <span className="text-xs font-bold text-suau">{pl(x.filas.length, 'alumne', 'alumnes')}{pend ? ` · ${pl(pend, 'pendenta', 'pendentes')}` : ''}</span>
            </h3>
            <Caja>{x.filas.map(f => <Fila key={f.alumno.id} f={f} abrir={abrir} turno={turno} />)}</Caja>
          </section>
        );
      })}
      {g.sin.length > 0 && (
        <section aria-label="Sense scenari">
          <h3 className="mb-1.5 px-1 font-black text-irange-fosc">Sense scenari <span className="text-xs font-bold text-suau">{pl(g.sin.length, 'alumne', 'alumnes')}</span></h3>
          <Caja>{g.sin.map(f => <Fila key={f.alumno.id} f={f} abrir={abrir} turno={turno} />)}</Caja>
        </section>
      )}
    </div>
  );
}

function Elecciones({ filas, registrar, turno }: { filas: FilaClase[]; registrar?: () => void; turno: number | null }) {
  const { estado } = useDatos();
  const sin = filas.filter(f => f.estado === 'sense');
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 rounded-3xl border-2 border-linha bg-superficie p-3">
        <span className="min-w-0 flex-1 text-sm">
          <b className="block text-base">{sin.length ? `${sin.length} sense scenari en Torn ${turno ?? '–'}` : `Tota era classa a scenari en Torn ${turno ?? '–'}`}</b>
          <span className="text-suau">{filas.length - sin.length} de {pl(filas.length, 'alumne', 'alumnes')} damb eleccion</span>
        </span>
        {registrar && <button type="button" onClick={registrar} className="inline-flex min-h-11 items-center gap-1 rounded-2xl bg-blau px-4 text-sm font-extrabold text-white hover:bg-blau-fosc">Registrar <ChevronRight size={16} /></button>}
      </div>
      <Caja etiqueta="Eleccions deth torn">
        {filas.map(f => {
          const e = escenario(estado, f.eleccion?.escenarioId);
          return (
            <li key={f.alumno.id} className="flex min-h-12 items-center gap-3 px-3 py-1.5 text-sm">
              <span className="min-w-0 flex-1 truncate font-bold">{f.alumno.nombre}</span>
              {e ? <span className="flex items-center gap-1.5 font-bold" style={varEsc(e)}><span className="esc-icono grid size-5 place-items-center rounded-md"><IconoEsc e={e} size={12} /></span><span className="esc-tinta">{e.nombre}</span>
                {f.eleccion?.origen === 'Alumne' && <span className="text-xs font-semibold text-suau">· alumne</span>}</span>
                : <Pill e={f.estado} />}
            </li>
          );
        })}
      </Caja>
    </div>
  );
}
