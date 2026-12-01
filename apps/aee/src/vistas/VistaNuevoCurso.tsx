import { useState, type ReactNode } from 'react';
import { AlertTriangle, Check, Trash2 } from 'lucide-react';
import {
  aCentimos, candidatasAsignacion, centimosATexto, euros, fechasPropuestas, nombreActividad, nombreCursoSiguiente, nombreMonitor,
  type ConservaDescarte, type PlanActividadTemporada, type PlanTemporada, type ResumenPlanTemporada, type Temporada,
} from '@garona/reglas-aee';
import { ConPantalla, useDatos } from '../datos';
import { useNav } from '../App';
import { Boton, Cabecera, Campo, Etiqueta, MenuMas, Modal, Seccion } from '../ui';
import { fechaCorta } from './comun';

/*
 * «Nau cors»: asistente del cambio de temporada. 1) crear la temporada siguiente (fechas y precios
 * copiados de la actual), 2) revisar precios, 3) subir su calendario escolar (la pantalla de siempre,
 * con la temporada nueva elegida), 4) elegir qué actividades y monitores continúan, 5) «Activar».
 * Nada de la temporada activa cambia hasta el paso 5 (todo en un lote en el servidor).
 */
export function VistaNuevoCurso() {
  return <ConPantalla p={{ p: 'nauCors' }}><VistaNuevoCursoIn /></ConPantalla>;
}

interface Preparada {
  temporada: Temporada; plan: PlanTemporada; resumen: ResumenPlanTemporada; error: string | null;
  calendari: { nonLectius: number; document: string | null };
  conserva?: ConservaDescarte;
}
const rango = (t: Pick<Temporada, 'inicio' | 'fin'>) => `${fechaCorta(t.inicio)} ${t.inicio.slice(0, 4)} – ${fechaCorta(t.fin)} ${t.fin.slice(0, 4)}`;
type Hoja = 'temporada' | 'precios' | 'actividades' | 'activar' | 'descartar' | null;

function VistaNuevoCursoIn() {
  const { estado, extra, hacer } = useDatos();
  const { ir } = useNav();
  const p = (extra.preparada as Preparada | null) ?? null;
  const [hoja, setHoja] = useState<Hoja>(null);
  const activa = estado.temporada;

  if (!p) return (
    <div className="mx-auto max-w-2xl space-y-3">
      <Cabecera titulo="Nau cors" sub={`Activa: ${activa.nombre} · ${rango(activa)}`} />
      <Crear />
    </div>
  );

  const r = p.resumen;
  const siguen = p.plan.actividades.filter(a => a.mantener);
  const guardarPlan = (plan: PlanTemporada) => hacer({ t: 'nauCorsGuardar', id: p.temporada.id, plan }, { ok: 'Preparacion sauvada.' });
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <Cabecera titulo="Nau cors" sub={`${p.temporada.nombre} · ${rango(p.temporada)}`}
        accion={<MenuMas opciones={[{ t: `Descartar ${p.temporada.nombre}…`, icono: Trash2, peligro: true, onClick: () => setHoja('descartar') }]} />} />
      <p className="rounded-2xl border border-linha bg-superficie px-4 py-3 text-sm text-suau">
        Era temporada activa (<b className="text-tinta">{activa.nombre}</b>) non cambie enquia «Activar». Pòs preparar es passi en quinsevolh orde.
      </p>
      <Seccion titulo="Passi">
        <ol className="divide-y divide-linha">
          <Paso n={1} hecho titulo={`Temporada: ${p.temporada.nombre}`} detalle={rango(p.temporada)}>
            <Boton variante="secundario" className="mt-2 px-3" onClick={() => setHoja('temporada')}>Cambiar nòm o dates</Boton>
          </Paso>
          <Paso n={2} hecho={r.tarifas > 0} titulo="Prètzi e quòta" detalle={`Quòta de sòci ${euros(p.plan.config.cuotaSocio)} · pack ${euros(p.plan.config.precioPack)} · ${r.tarifas} tarifa(s) familhau(s)`}>
            <Boton variante="secundario" className="mt-2 px-3" onClick={() => setHoja('precios')}>Revisar prètzi</Boton>
          </Paso>
          <Paso n={3} hecho={!!p.calendari.document || p.calendari.nonLectius > 0} titulo="Calendari escolar"
            detalle={`${p.calendari.document ? `Calendari pujat (${p.calendari.document})` : 'Sense calendari pujat'} · ${p.calendari.nonLectius} dia(s) non lectiu(s)`}>
            <Boton variante="secundario" className="mt-2 px-3" onClick={() => ir('calendari', { temporadaId: p.temporada.id })}>Daurir eth calendari dera temporada</Boton>
          </Paso>
          <Paso n={4} hecho={siguen.length > 0} titulo="Activitats e monitors"
            detalle={`${siguen.length} activitat(s) contunhen · ${r.asignacionesSiguen + r.asignacionesNuevas} monitor(s) assignat(s)${r.acaban.length ? ` · ${r.acaban.length} passaràn a inactives` : ''}`}>
            <Boton variante="secundario" className="mt-2 px-3" onClick={() => setHoja('actividades')}>Triar activitats e monitors</Boton>
          </Paso>
          <Paso n={5} hecho={false} titulo={`Activar ${p.temporada.nombre}`} detalle="Quan sigue tot prèst (normauments, dempús dera fin dera temporada activa).">
            {p.error && <p role="alert" className="mt-2 flex gap-2 rounded-xl bg-error-suau px-3 py-2 text-sm font-semibold text-error"><AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />{p.error}</p>}
            {r.avisos.length > 0 && <ul className="mt-2 space-y-1 text-xs text-avis">{r.avisos.map(a => <li key={a} className="flex gap-1.5"><AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden />{a}</li>)}</ul>}
            <Boton className="mt-2" disabled={!!p.error} onClick={() => setHoja('activar')}>Activar…</Boton>
          </Paso>
        </ol>
      </Seccion>
      {hoja === 'temporada' && <HojaTemporada p={p} cerrar={() => setHoja(null)} />}
      {hoja === 'precios' && <HojaPrecios plan={p.plan} guardar={guardarPlan} cerrar={() => setHoja(null)} />}
      {hoja === 'actividades' && <HojaActividades plan={p.plan} guardar={guardarPlan} cerrar={() => setHoja(null)} />}
      {hoja === 'activar' && <HojaActivar p={p} cerrar={() => setHoja(null)} />}
      {hoja === 'descartar' && <HojaDescartar p={p} cerrar={() => setHoja(null)} />}
    </div>
  );
}

function Paso({ n, hecho, titulo, detalle, children }: { n: number; hecho: boolean; titulo: string; detalle: string; children?: ReactNode }) {
  return (
    <li className="flex gap-3 px-4 py-3">
      <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold ${hecho ? 'bg-ok text-white' : 'bg-fons text-suau ring-1 ring-linha'}`}>{hecho ? <Check size={15} /> : n}</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{titulo}</p>
        <p className="text-sm text-suau">{detalle}</p>
        {children}
      </div>
    </li>
  );
}

/** Paso 1 sin temporada preparada: nombre y fechas propuestos (un año después). */
function Crear() {
  const { estado, hacer } = useDatos();
  const t = estado.temporada;
  const [f, setF] = useState(() => ({ nombre: nombreCursoSiguiente(t.nombre, t.inicio), ...fechasPropuestas(t) }));
  const [enviando, setEnviando] = useState(false);
  const crear = async () => {
    setEnviando(true);
    await hacer({ t: 'nauCorsCrear', datos: f });
    setEnviando(false);
  };
  return (
    <section aria-label="Temporada naua" className="space-y-3 rounded-2xl border border-linha bg-superficie p-4">
      <h2 className="font-bold">Preparar era temporada vinenta</h2>
      <p className="text-sm text-suau">Se còpien es prètzi, es activitats actives e es monitors assignadi dera temporada actuau; dempús pòs cambiar-ne çò que volgues. Era temporada activa non cambie enquia «Activar».</p>
      <Campo etiqueta="Nòm" value={f.nombre} onChange={e => setF({ ...f, nombre: e.target.value })} />
      <div className="grid grid-cols-2 gap-2">
        <Campo etiqueta="Inici" type="date" value={f.inicio} onChange={e => setF({ ...f, inicio: e.target.value })} />
        <Campo etiqueta="Fin" type="date" value={f.fin} onChange={e => setF({ ...f, fin: e.target.value })} />
      </div>
      <Boton className="w-full" disabled={enviando} onClick={() => void crear()}>{enviando ? 'Sauvant…' : `Preparar ${f.nombre}`}</Boton>
    </section>
  );
}

function HojaTemporada({ p, cerrar }: { p: Preparada; cerrar: () => void }) {
  const { hacer } = useDatos();
  const [f, setF] = useState({ nombre: p.temporada.nombre, inicio: p.temporada.inicio, fin: p.temporada.fin });
  const guardar = async () => { if (await hacer({ t: 'nauCorsGuardar', id: p.temporada.id, datos: f }, { ok: 'Preparacion sauvada.' })) cerrar(); };
  return (
    <Modal titulo="Temporada naua" onCerrar={cerrar} pie={<Boton onClick={() => void guardar()}>Sauvar</Boton>}>
      <div className="grid gap-3">
        <Campo etiqueta="Nòm" value={f.nombre} onChange={e => setF({ ...f, nombre: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <Campo etiqueta="Inici" type="date" value={f.inicio} onChange={e => setF({ ...f, inicio: e.target.value })} />
          <Campo etiqueta="Fin" type="date" value={f.fin} onChange={e => setF({ ...f, fin: e.target.value })} />
        </div>
        <p className="text-xs text-suau">Era temporada naua a de començar dempús dera fin dera activa. Es dates tanben se pòden préner deth calendari dera escòla (pas 3).</p>
      </div>
    </Modal>
  );
}

type Guardar = (plan: PlanTemporada) => Promise<unknown>;

function HojaPrecios({ plan, guardar, cerrar }: { plan: PlanTemporada; guardar: Guardar; cerrar: () => void }) {
  const { estado, avisar } = useDatos();
  const c = plan.config;
  const [cfg, setCfg] = useState({ cuota: centimosATexto(c.cuotaSocio), pack: centimosATexto(c.precioPack), anual: centimosATexto(c.anualEsperado) });
  const [t, setT] = useState<Record<string, string>>(() => Object.fromEntries(plan.actividades.flatMap(a => (['Mensuau', 'Annau'] as const).map(fr => [`${a.actividadId}|${fr}`, centimosATexto(a.tarifas[fr])]))));
  const siguen = plan.actividades.filter(a => a.mantener);
  const sauvar = async () => {
    const n = (x: string) => aCentimos(x);
    const [cuotaSocio, precioPack, anualEsperado] = [n(cfg.cuota), n(cfg.pack), n(cfg.anual)];
    if (cuotaSocio === null || precioPack === null || anualEsperado === null) return avisar('error', 'Impòrts non valids.');
    const actividades: PlanActividadTemporada[] = [];
    for (const a of plan.actividades) {
      const tar = { Mensuau: null as number | null, Annau: null as number | null };
      for (const fr of ['Mensuau', 'Annau'] as const) {
        const v = (t[`${a.actividadId}|${fr}`] ?? '').trim();
        if (v && aCentimos(v) === null) return avisar('error', `${nombreActividad(estado, a.actividadId)}: impòrt non valid.`);
        tar[fr] = v ? aCentimos(v) : null;
      }
      actividades.push({ ...a, tarifas: tar });
    }
    if (await guardar({ config: { ...c, cuotaSocio, precioPack, anualEsperado }, actividades })) cerrar();
  };
  return (
    <Modal titulo="Prètzi dera temporada naua" onCerrar={cerrar} completo pie={<Boton onClick={() => void sauvar()}>Sauvar prètzi</Boton>}>
      <p className="mb-3 text-sm text-suau">Copiadi dera temporada actuau. Vuet = sense aguesta periodicitat.</p>
      <div className="grid grid-cols-3 gap-2">
        <Campo etiqueta="Quòta de sòci (€)" inputMode="decimal" value={cfg.cuota} onChange={e => setCfg({ ...cfg, cuota: e.target.value })} />
        <Campo etiqueta="Pack (€)" inputMode="decimal" value={cfg.pack} onChange={e => setCfg({ ...cfg, pack: e.target.value })} />
        <Campo etiqueta="Per cors esperat (€)" inputMode="decimal" value={cfg.anual} onChange={e => setCfg({ ...cfg, anual: e.target.value })} />
      </div>
      <h3 className="rotul-seccio mb-1 mt-5">Tarifes per activitat (es que contunhen)</h3>
      <ul className="divide-y divide-linha">
        {siguen.map(a => (
          <li key={a.actividadId} className="py-3">
            <p className="text-sm font-semibold">{nombreActividad(estado, a.actividadId)}</p>
            <div className="mt-1 grid grid-cols-2 gap-2">
              {(['Mensuau', 'Annau'] as const).map(fr => {
                const k = `${a.actividadId}|${fr}`;
                return <Campo key={fr} etiqueta={fr === 'Mensuau' ? 'Per mes (€)' : 'Per cors (€)'} inputMode="decimal" value={t[k] ?? ''} onChange={e => setT({ ...t, [k]: e.target.value })} />;
              })}
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

function HojaActividades({ plan, guardar, cerrar }: { plan: PlanTemporada; guardar: Guardar; cerrar: () => void }) {
  const { estado } = useDatos();
  const [acts, setActs] = useState(plan.actividades);
  const poner = (id: string, cambio: Partial<PlanActividadTemporada>) => setActs(xs => xs.map(a => (a.actividadId === id ? { ...a, ...cambio } : a)));
  const sauvar = async () => {
    const siguen = new Set(acts.filter(a => a.mantener).map(a => a.actividadId));
    // El pack solo puede incluir actividades que siguen.
    const packIncluye = plan.config.packIncluye.filter(id => siguen.has(id));
    if (await guardar({ config: { ...plan.config, packIncluye }, actividades: acts.map(a => (a.mantener ? a : { ...a, asignaciones: [] })) })) cerrar();
  };
  return (
    <Modal titulo="Activitats e monitors" onCerrar={cerrar} completo pie={<Boton onClick={() => void sauvar()}>Sauvar</Boton>}>
      <p className="mb-3 text-sm text-suau">Es que non contunhen passaràn a inactives en activar; es monitors que non contunhen acabaràn eth darrèr dia dera temporada actuau.</p>
      <ul className="space-y-2" data-testid="plan-activitats">
        {acts.map(a => {
          const cands = candidatasAsignacion(estado, a.actividadId);
          return (
            <li key={a.actividadId} className="rounded-2xl border border-linha">
              <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2">
                <input type="checkbox" className="size-5 shrink-0 accent-[var(--color-bosc)]" checked={a.mantener}
                  onChange={e => poner(a.actividadId, { mantener: e.target.checked, asignaciones: e.target.checked ? cands.filter(x => x.hasta === null).map(x => x.id) : [] })} />
                <span className="min-w-0 flex-1 text-sm font-semibold">{nombreActividad(estado, a.actividadId)}</span>
                {estado.actividades.find(x => x.id === a.actividadId)?.estado === 'Inactiva' && <Etiqueta>Inactiva ara</Etiqueta>}
              </label>
              {a.mantener && cands.length > 0 && (
                <ul className="border-t border-linha bg-fons/50 px-3 py-1.5">
                  {cands.map(x => (
                    <li key={x.id}>
                      <label className="flex min-h-11 cursor-pointer items-center gap-3 pl-8 text-sm">
                        <input type="checkbox" className="size-5 shrink-0 accent-[var(--color-bosc)]" checked={a.asignaciones.includes(x.id)}
                          onChange={e => poner(a.actividadId, { asignaciones: e.target.checked ? [...a.asignaciones, x.id] : a.asignaciones.filter(y => y !== x.id) })} />
                        <span className="min-w-0 flex-1">{nombreMonitor(estado, x.monitorId)} <span className="text-xs text-suau">· plaça {x.plaza}{x.hasta ? ` · acabèc eth ${fechaCorta(x.hasta)}` : ''}</span></span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

function HojaActivar({ p, cerrar }: { p: Preparada; cerrar: () => void }) {
  const { estado, hacer } = useDatos();
  const [enviando, setEnviando] = useState(false);
  const r = p.resumen;
  const activar = async () => {
    setEnviando(true);
    const x = await hacer({ t: 'nauCorsActivar', id: p.temporada.id });
    setEnviando(false);
    if (x) cerrar();
  };
  return (
    <Modal titulo={`Activar ${p.temporada.nombre}`} onCerrar={cerrar}
      pie={<Boton disabled={enviando} onClick={() => void activar()}>{enviando ? 'Activant…' : `Activar ${p.temporada.nombre}`}</Boton>}>
      <ul className="space-y-2 text-sm" data-testid="resum-activar">
        <li><b>{p.temporada.nombre}</b> passarà a èster era temporada activa ({rango(p.temporada)}). <b>{estado.temporada.nombre}</b> se barre: es sues inscripcions, crubaments e pagaments se consèrven damb era.</li>
        <li>{r.siguen.length} activitat(s) contunhen damb {r.tarifas} tarifa(s) familhau(s); quòta de sòci {euros(p.plan.config.cuotaSocio)}.</li>
        {r.acaban.length > 0 && <li>Passaràn a inactives: {r.acaban.map(id => nombreActividad(estado, id)).join(', ')}.</li>}
        <li>{r.asignacionesSiguen + r.asignacionesNuevas} assignacion(s) de monitors contunhen{r.asignacionesAcaban ? `; ${r.asignacionesAcaban} acabaràn eth ${fechaCorta(estado.temporada.fin)} ${estado.temporada.fin.slice(0, 4)}` : ''}.</li>
        <li>Es inscripcions e es sòcis dera temporada naua se hèn de nau. Aquerò non se pòt desfèr.</li>
      </ul>
    </Modal>
  );
}

/** Descartar la temporada preparada: se tira la preparación; la activa no cambia. Se dice qué se conserva. */
function HojaDescartar({ p, cerrar }: { p: Preparada; cerrar: () => void }) {
  const { estado, hacer } = useDatos();
  const [enviando, setEnviando] = useState(false);
  const c = p.conserva ?? { nonLectius: p.calendari.nonLectius, documento: p.calendari.document };
  const descartar = async () => {
    setEnviando(true);
    const x = await hacer({ t: 'nauCorsDescartar', id: p.temporada.id });
    setEnviando(false);
    if (x) cerrar();
  };
  return (
    <Modal titulo={`Descartar ${p.temporada.nombre}?`} onCerrar={cerrar}
      pie={<>
        <Boton variante="secundario" onClick={cerrar}>Tornar</Boton>
        <Boton variante="peligro" disabled={enviando} onClick={() => void descartar()}>{enviando ? 'Descartant…' : 'Descartar'}</Boton>
      </>}>
      <ul className="space-y-2 text-sm" data-testid="resum-descartar">
        <li>Se pèrd era preparacion de <b>{p.temporada.nombre}</b> ({rango(p.temporada)}): prètzi, activitats e monitors triats.</li>
        <li><b>{estado.temporada.nombre}</b> (era activa) non cambie en arren.</li>
        {(c.nonLectius > 0 || c.documento) && (
          <li>Se consèrven {[c.nonLectius ? `${c.nonLectius} dia(s) non lectiu(s) marcat(s)` : '', c.documento ? `eth calendari pujat (${c.documento})` : ''].filter(Boolean).join(' e ')}: servissen se tornes a preparar es madeishes dates.</li>
        )}
        <li>Dempús pòs tornar a preparar era temporada de nau.</li>
      </ul>
    </Modal>
  );
}
