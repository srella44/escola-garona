import { useEffect, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
import {
  FRANJA_TXT, PACK_ID, aCentimos, alumno, centimosATexto, conflictosPack, euros, frecuenciasDisponibles, minF,
  nombreActividad, normalizar, objetivosTemporada, planCargos, revisarTarifas, saldoConcepto, sumarDias, tarifaDe, MOTIVO_EXCLUSION_TXT,
  type ConfigTemporada, type EstadoAee, type Frecuencia, type MotivoExclusion, type ObjetivoPrecio, type PlanNuevoPrecio,
} from '@garona/reglas-aee';
import { fuente } from '../fuente';
import { ConPantalla, idPeticion, useDatos } from '../datos';
import { Boton, Buscador, Campo, Etiqueta, Fila, Modal, Seccion, Segmentado, Selector, Vacio } from '../ui';

/**
 * Inscripciones agrupadas por actividad (filas, no tabla con scroll lateral). El alta va en una
 * hoja (la abre el botón de la cabecera de «Familhes»). Si hay tarifas por revisar, una línea las
 * despliega y abre la configuración.
 */
export function VistaInscripciones({ abrirFicha, nueva, setNueva }: { abrirFicha: (alumnoId: string) => void; nueva: boolean; setNueva: (v: boolean) => void }) {
  const { estado } = useDatos();
  const [filtro, setFiltro] = useState('toti');
  const [texto, setTexto] = useState('');
  const [config, setConfig] = useState(false);
  const [verProblemas, setVerProblemas] = useState(false);
  const [verPack, setVerPack] = useState<boolean | null>(null);
  const problemas = revisarTarifas(estado);
  const opcionesAct = opcionesActividad(estado);
  const ins = estado.inscripciones
    .filter(i => filtro === 'toti' || i.actividadId === filtro)
    .filter(i => !texto || normalizar(alumno(estado, i.alumnoId)?.nombre ?? '').includes(normalizar(texto)))
    .sort((a, b) => (alumno(estado, a.alumnoId)?.nombre ?? '').localeCompare(alumno(estado, b.alumnoId)?.nombre ?? ''));
  const grupos = opcionesAct.map(o => ({ ...o, filas: ins.filter(i => i.actividadId === o.v) })).filter(g => g.filas.length);

  return (
    <>
      {problemas.length > 0 && (
        <section aria-label="Revisar tarifes" className="overflow-hidden rounded-2xl border border-linha bg-superficie">
          <button type="button" onClick={() => setVerProblemas(!verProblemas)} aria-expanded={verProblemas}
            className="flex min-h-12 w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-fons">
            <AlertTriangle size={16} className="shrink-0 text-avis" aria-hidden />
            <b className="min-w-0 flex-1">Revisar tarifes · {problemas.length}</b>
            <ChevronDown size={18} aria-hidden className={`shrink-0 text-suau transition motion-reduce:transition-none ${verProblemas ? 'rotate-180' : ''}`} />
          </button>
          {verProblemas && (
            <div className="border-t border-linha bg-fons/50 px-4 py-3 text-sm">
              <ul className="list-disc space-y-0.5 pl-5 text-suau">{problemas.map(p => <li key={p}>{p}</li>)}</ul>
              <Boton variante="secundario" className="mt-3" onClick={() => setConfig(true)}>Tarifes dera temporada</Boton>
            </div>
          )}
        </section>
      )}
      <div className="grid gap-2 sm:grid-cols-[1fr_16rem]">
        <Buscador etiqueta="Cercar alumne" placeholder="Cercar alumne" valor={texto} onCambio={setTexto} />
        <Selector etiqueta="Activitat" ocultarEtiqueta valor={filtro} onCambio={setFiltro} opciones={[{ v: 'toti', t: 'Totes es activitats' }, ...opcionesAct]} />
      </div>
      {grupos.map(g => {
        const nAct = g.filas.filter(i => i.estado === 'Actiu').length;
        // El pack (muchas inscripciones) se pliega: cerrado por defecto si no se busca ni se filtra por él.
        const plegable = g.v === PACK_ID;
        const ab = !plegable || (verPack ?? (!!texto || filtro === PACK_ID));
        const filas = (
          <ul className="divide-y divide-linha">
            {g.filas.map(i => {
              const cs = estado.conceptos.filter(c => c.inscripcionId === i.id && !c.anulado).map(c => saldoConcepto(estado, c));
              const pend = cs.reduce((t, c) => t + c.pendiente, 0);
              return (
                <li key={i.id}>
                  <Fila onClick={() => abrirFicha(i.alumnoId)} tachado={i.estado === 'Baixa'} titulo={alumno(estado, i.alumnoId)?.nombre}
                    detalle={`${i.frecuencia === 'Mensuau' ? 'Per mes' : i.frecuencia === 'Annau' ? 'Per cors' : 'Pack'} · ${i.exento ? 'exempta' : euros(i.importe)}${i.estado === 'Baixa' ? ` · baisha eth ${i.fin}` : ''}`}
                    derecha={pend > 0 ? <span className="text-sm"><b>{euros(pend)}</b><span className="block text-xs text-suau">pendent</span></span>
                      : <Etiqueta tono={i.estado === 'Actiu' ? 'ok' : 'neutro'}>{i.estado === 'Actiu' ? 'Pagat' : 'Baisha'}</Etiqueta>} />
                </li>
              );
            })}
          </ul>
        );
        if (!plegable) return <Seccion key={g.v} titulo={g.t} n={nAct}>{filas}</Seccion>;
        return (
          <section key={g.v} aria-label={g.t} data-testid="inscripcions-pack" className="space-y-1">
            <h2 className="text-[17px] font-black">
              <button type="button" onClick={() => setVerPack(!ab)} aria-expanded={ab}
                className="flex min-h-10 w-full items-center gap-2 rounded-xl px-1 text-left hover:bg-fons">
                <ChevronRight size={18} aria-hidden className={`shrink-0 text-suau transition-transform motion-reduce:transition-none ${ab ? 'rotate-90' : ''}`} />
                <span className="min-w-0 flex-1">{g.t}<span className="ml-1.5 rounded-full bg-bosc px-2 py-0.5 text-[11px] font-bold tracking-normal text-white">{nAct}</span></span>
              </button>
            </h2>
            {ab && <div className="overflow-hidden rounded-3xl border border-linha bg-superficie">{filas}</div>}
          </section>
        );
      })}
      {!grupos.length && <div className="rounded-2xl border border-linha bg-superficie"><Vacio>Cap inscripcion.</Vacio></div>}
      {nueva && <NuevaInscripcion cerrar={() => setNueva(false)} />}
      {config && <ConPantalla p={{ p: 'temporada' }}><ConfigTarifas cerrar={() => setConfig(false)} /></ConPantalla>}
    </>
  );
}

const opcionesActividad = (estado: EstadoAee) =>
  [{ v: PACK_ID, t: estado.temporada.config.etiquetaPack }, ...estado.actividades.filter(a => a.estado === 'Activa').map(a => ({ v: a.id, t: a.nombre }))];

/** Alta en una hoja, con «Inscriuer» fijo al pie. Con `alumnoId` viene de la ficha y no pregunta el alumno. */
export function NuevaInscripcion({ alumnoId, titulo = 'Inscripcion naua', cerrar }: { alumnoId?: string; titulo?: string; cerrar: () => void }) {
  const { estado, ahora, hacer, avisar } = useDatos();
  const [peticio] = useState(idPeticion);
  const [enviando, setEnviando] = useState(false);
  const opcionesAct = opcionesActividad(estado);
  const alumnos = estado.alumnos.filter(a => !a.archivado).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const primeroMes = `${sumarDias(`${ahora.fecha.slice(0, 7)}-28`, 4).slice(0, 7)}-01`;
  const [f, setF] = useState({ alumnoId: alumnoId ?? alumnos[0]?.id ?? '', actividadId: opcionesAct[1]?.v ?? PACK_ID, frecuencia: '' as Frecuencia | '', inicio: primeroMes, fin: '', importe: '', exento: false, motivo: '' });
  const [adaptar, setAdaptar] = useState(false);
  const frecs = frecuenciasDisponibles(estado, f.actividadId);
  const frecuencia = (f.frecuencia && frecs.includes(f.frecuencia) ? f.frecuencia : frecs[0]) as Frecuencia | undefined;
  const estandar = frecuencia ? tarifaDe(estado, f.actividadId, frecuencia) : null;
  const act = estado.actividades.find(a => a.id === f.actividadId);
  const fin = f.fin || minF(estado.temporada.fin, act?.fin ?? estado.temporada.fin);
  const n = frecuencia && f.inicio && fin >= f.inicio ? planCargos(f.inicio, fin, frecuencia).length : 0;
  const importe = f.exento ? 0 : f.importe.trim() ? aCentimos(f.importe) : estandar;

  const inscribir = async () => {
    if (importe === null) return avisar('error', 'Impòrt non valid.');
    setEnviando(true);
    const r = await hacer({ t: 'inscribir', peticio, datos: { alumnoId: f.alumnoId, actividadId: f.actividadId, frecuencia, inicio: f.inicio, fin: f.fin || undefined, importe, exento: f.exento, motivo: f.motivo } }, { ok: 'Inscrit.' });
    setEnviando(false);
    if (r) cerrar();
  };

  return (
    <Modal titulo={titulo} onCerrar={cerrar} pie={<Boton disabled={!frecuencia || enviando} onClick={() => void inscribir()}>Inscriuer</Boton>}>
    <div className="grid gap-3">
      {!alumnoId && <Selector etiqueta="Alumne (sonque es non archivadi)" valor={f.alumnoId} onCambio={v => setF({ ...f, alumnoId: v })} opciones={alumnos.map(a => ({ v: a.id, t: `${a.nombre} · ${a.clase}` }))} />}
      <Selector etiqueta="Activitat" valor={f.actividadId} onCambio={v => setF({ ...f, actividadId: v, frecuencia: '' })} opciones={opcionesAct} />
      {f.actividadId === PACK_ID && <IncluyePack nombres={estado.temporada.config.packIncluye.map(id => nombreActividad(estado, id))} />}
      {frecs.length > 1
        ? <Segmentado etiqueta="Periodicitat" valor={frecuencia ?? frecs[0]} onCambio={v => setF({ ...f, frecuencia: v })}
            opciones={frecs.map(x => ({ v: x, t: `${x === 'Mensuau' ? 'Per mes' : x === 'Annau' ? 'Per cors' : 'Pack'} · ${euros(tarifaDe(estado, f.actividadId, x))}` }))} />
        : <p className="rounded-xl bg-fons px-3 py-2 text-sm">{frecuencia ? `${frecuencia === 'Mensuau' ? 'Per mes' : frecuencia === 'Annau' ? 'Per cors' : 'Pack'} · ${euros(estandar)}` : 'Tarifa non configurada'}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Campo etiqueta="Alta" type="date" value={f.inicio} onChange={e => setF({ ...f, inicio: e.target.value })} />
        <Campo etiqueta="Baisha (opcionau)" type="date" value={f.fin} onChange={e => setF({ ...f, fin: e.target.value })} />
      </div>
      {!adaptar
        ? <button type="button" className="min-h-11 justify-self-start rounded-xl px-1 text-sm font-semibold text-bosc hover:underline" onClick={() => setAdaptar(true)}>Tarifa adaptada o exempcion…</button>
        : <>
          <Campo etiqueta="Tarifa adaptada (€, opcionau)" inputMode="decimal" placeholder={centimosATexto(estandar)} value={f.importe} disabled={f.exento} onChange={e => setF({ ...f, importe: e.target.value })} />
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold"><input type="checkbox" className="size-5 accent-[var(--color-bosc)]" checked={f.exento} onChange={e => setF({ ...f, exento: e.target.checked })} /> Exempta</label>
          <Campo etiqueta="Motiu (obligatòri se exempta o adaptada)" value={f.motivo} onChange={e => setF({ ...f, motivo: e.target.value })} />
        </>}
      {frecuencia && importe !== null && (
        <p className="rounded-xl bg-bosc-suau px-3 py-2 text-sm text-bosc">Se crearàn <b>{n} crubament{n === 1 ? '' : 's'} de {euros(importe)}</b> = {euros(importe * n)}</p>
      )}
    </div>
    </Modal>
  );
}

/**
 * «Tarifes dera temporada» con UN solo guardado (barra fija al pie): cuota de socio, precio por curso
 * esperado, el pack (nombre, precio y actividades incluidas) y las tarifas familiares de cada
 * actividad. Todo o nada en el servidor; si una actividad nueva del pack choca con alguien que ya
 * tiene el pack e inscripción aparte, se rechaza diciendo quién.
 */
export function ConfigTarifas({ cerrar }: { cerrar: () => void }) {
  const { estado, hacer, avisar } = useDatos();
  const c = estado.temporada.config;
  const [f, setF] = useState({ cuota: centimosATexto(c.cuotaSocio), anual: centimosATexto(c.anualEsperado), pack: centimosATexto(c.precioPack), etiqueta: c.etiquetaPack });
  const [incluye, setIncluye] = useState<string[]>(c.packIncluye);
  const [verIncluye, setVerIncluye] = useState(false);
  const [t, setT] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  /** Precios que llevar a lo ya inscrito (después de sauvar, los que han cambiado; o todos, a petición). */
  const [aplicar, setAplicar] = useState<ObjetivoPrecio[] | null>(null);
  const activas = estado.actividades.filter(a => a.estado === 'Activa');
  const paraPack = estado.actividades.filter(a => a.estado !== 'Arxivada');
  const valor = (id: string, fr: 'Mensuau' | 'Annau') => t[`${id}|${fr}`] ?? centimosATexto(tarifaDe(estado, id, fr));
  const cambios: { actividadId: string; frecuencia: 'Mensuau' | 'Annau'; importe: number | null }[] = [];
  let invalido = '';
  for (const a of activas) {
    for (const fr of ['Mensuau', 'Annau'] as const) {
      const txt = t[`${a.id}|${fr}`];
      if (txt === undefined) continue;
      const v = txt.trim() ? aCentimos(txt) : null;
      if (txt.trim() && (v === null || v <= 0)) { invalido = `${a.nombre}: impòrt non valid.`; continue; }
      if (v !== tarifaDe(estado, a.id, fr)) cambios.push({ actividadId: a.id, frecuencia: fr, importe: v });
    }
  }
  const cuotaSocio = aCentimos(f.cuota); const anualEsperado = aCentimos(f.anual); const precioPack = aCentimos(f.pack);
  if (cuotaSocio === null || anualEsperado === null || precioPack === null) invalido = 'Impòrts non valids.';
  if (!incluye.length) invalido = 'Eth pack a d’includir aumens ua activitat.';
  const config: ConfigTemporada = { ...c, cuotaSocio: cuotaSocio ?? 0, anualEsperado: anualEsperado ?? 0, precioPack: precioPack ?? 0, etiquetaPack: f.etiqueta.trim(), packIncluye: incluye };
  const cambiaConfig = JSON.stringify(config) !== JSON.stringify(c);
  const n = cambios.length + (cambiaConfig ? 1 : 0);
  // En la demo (estado completo) se ve antes; en la API lo dice el servidor al guardar.
  const conflictos = conflictosPack(estado, incluye);
  const guardar = async () => {
    if (invalido) return avisar('error', invalido);
    setEnviando(true);
    const r = await hacer({ t: 'tarifasTemporada', config, cambios });
    setEnviando(false);
    if (!r) return;
    // Precios que han cambiado: se ofrece llevarlos a las inscripciones existentes (con previsión).
    const objetivos: ObjetivoPrecio[] = [
      ...cambios.filter(x => x.importe !== null).map(x => ({ tipo: 'tarifa' as const, actividadId: x.actividadId, frecuencia: x.frecuencia })),
      ...(config.precioPack !== c.precioPack ? [{ tipo: 'pack' as const }] : []),
      ...(config.cuotaSocio !== c.cuotaSocio ? [{ tipo: 'quota' as const }] : []),
    ];
    if (objetivos.length) setAplicar(objetivos);
    else cerrar();
  };
  if (aplicar) return <AplicarPrecio objetivos={aplicar} cerrar={cerrar} />;
  const alternar = (id: string) => setIncluye(xs => (xs.includes(id) ? xs.filter(x => x !== id) : [...xs, id]));
  return (
    <Modal titulo={`Tarifes · ${estado.temporada.nombre}`} onCerrar={cerrar} completo
      pie={<Boton disabled={!n || enviando} onClick={() => void guardar()}>{enviando ? 'Sauvant…' : n ? `Sauvar (${n} cambi${n === 1 ? '' : 's'})` : 'Sense cambis'}</Boton>}>
      <p className="mb-1 text-sm text-suau">Es prètzi formen part dera configuracion dera temporada. Es inscripcions ja hètes guarden eth sòn prètz enquia que les i apliques eth nau.</p>
      <button type="button" className="mb-3 min-h-11 rounded-xl px-1 text-left text-sm font-semibold text-bosc hover:underline" onClick={() => setAplicar(objetivosTemporada(estado))}>
        Aplicar es prètzi actuaus as inscripcions existentes…
      </button>
      <div className="grid grid-cols-2 gap-2">
        <Campo etiqueta="Quòta de sòci (€)" inputMode="decimal" value={f.cuota} onChange={e => setF({ ...f, cuota: e.target.value })} />
        <Campo etiqueta="Per cors esperat (€)" inputMode="decimal" value={f.anual} onChange={e => setF({ ...f, anual: e.target.value })} />
      </div>
      <h3 className="rotul-seccio mb-1 mt-5">Pack</h3>
      <div className="grid grid-cols-[1fr_7rem] gap-2">
        <Campo etiqueta="Nòm deth pack" value={f.etiqueta} onChange={e => setF({ ...f, etiqueta: e.target.value })} />
        <Campo etiqueta="Prètz (€)" inputMode="decimal" value={f.pack} onChange={e => setF({ ...f, pack: e.target.value })} />
      </div>
      {/* Plegada por defecto (en producción el pack incluye muchas actividades y la lista es larga). */}
      <fieldset className="mt-2 overflow-hidden rounded-xl border border-linha" data-testid="pack-activitats">
        <legend className="sr-only">Activitats incluses</legend>
        <button type="button" onClick={() => setVerIncluye(!verIncluye)} aria-expanded={verIncluye} aria-controls="pack-incluses"
          className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-fons">
          <ChevronRight size={18} aria-hidden className={`shrink-0 text-suau transition-transform motion-reduce:transition-none ${verIncluye ? 'rotate-90' : ''}`} />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Activitats incluses <span className="text-suau">({incluye.length})</span></span>
            {!verIncluye && <span className="block truncate text-xs text-suau">{paraPack.filter(a => incluye.includes(a.id)).map(a => a.nombre).join(', ') || '—'}</span>}
          </span>
        </button>
        {verIncluye && <ul id="pack-incluses" className="divide-y divide-linha border-t border-linha">
          {paraPack.map(a => (
            <li key={a.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 text-sm">
                <input type="checkbox" className="size-5 shrink-0 accent-[var(--color-bosc)]" checked={incluye.includes(a.id)} onChange={() => alternar(a.id)} />
                <span className="min-w-0 flex-1 font-semibold">{a.nombre}</span>
                {a.estado !== 'Activa' && <Etiqueta>{a.estado}</Etiqueta>}
              </label>
            </li>
          ))}
        </ul>}
      </fieldset>
      {conflictos.length > 0 && (
        <p role="alert" className="mt-2 rounded-xl bg-error-suau px-3 py-2 text-sm font-semibold text-error">
          Damb eth pack e inscrit a part: {conflictos.map(x => `${x.alumno} (${x.actividad})`).join(', ')}. Da de baisha aquera inscripcion abans d’apondre era activitat ath pack.
        </p>
      )}
      <h3 className="rotul-seccio mb-1 mt-5">Tarifes per activitat</h3>
      <ul className="divide-y divide-linha">
        {activas.map(a => (
          <li key={a.id} className="py-2.5">
            <p className="text-sm font-semibold">{a.nombre} <span className="text-xs font-normal text-suau">· {FRANJA_TXT[a.franja]}</span></p>
            <div className="mt-1 grid grid-cols-2 gap-2">
              {(['Mensuau', 'Annau'] as const).map(fr => (
                <Campo key={fr} etiqueta={fr === 'Mensuau' ? 'Per mes (€)' : 'Per cors (€)'} inputMode="decimal" placeholder="—"
                  value={valor(a.id, fr)} onChange={e => setT({ ...t, [`${a.id}|${fr}`]: e.target.value })} />
              ))}
            </div>
          </li>
        ))}
      </ul>
      {invalido && n > 0 && <p role="alert" className="mt-2 text-sm font-semibold text-error">{invalido}</p>}
    </Modal>
  );
}

const TONO_EXCLUSION: Record<MotivoExclusion, 'avis' | 'neutro' | 'info' | 'ok'> = { parciau: 'avis', adaptat: 'info', pagat: 'ok', saldat: 'neutro', exempt: 'neutro' };
const conSigno = (c: number) => (c > 0 ? `+${euros(c)}` : euros(c));
const plural = (n: number, un: string, mes: string) => `${n} ${n === 1 ? un : mes}`;

/**
 * «Aplicar eth prètz nau as inscripcions existentes»: previsión (la calcula la regla, en el servidor o
 * en la demo) de cuántas inscripciones y cargos cambian, la diferencia total y qué queda fuera y por
 * qué (pagos, saldado, exento, tarifa adaptada a mano), para arreglarlo uno a uno. «Aplicar» guarda
 * todo en un solo lote; repetirlo no cambia nada.
 */
export function AplicarPrecio({ objetivos, cerrar }: { objetivos: ObjetivoPrecio[]; cerrar: () => void }) {
  const { hacer, fallo } = useDatos();
  const [planes, setPlanes] = useState<PlanNuevoPrecio[] | null>(null);
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    let vivo = true;
    fuente.preverNuevoPrecio(objetivos).then(p => { if (vivo) setPlanes(p); }).catch(e => { if (vivo) { fallo(e); cerrar(); } });
    return () => { vivo = false; };
  }, []); // La previsión se pide una vez, al abrir la hoja.
  const visibles = (planes ?? []).filter(p => p.cargos.length || p.excluidos.length);
  const cargos = visibles.reduce((t, p) => t + p.cargos.length, 0);
  const inscripciones = visibles.reduce((t, p) => t + p.inscripciones, 0);
  const diferencia = visibles.reduce((t, p) => t + p.diferencia, 0);
  const excluidos = visibles.reduce((t, p) => t + p.excluidos.length, 0);
  const aplicarYa = async () => {
    setEnviando(true);
    const r = await hacer({ t: 'nuevoPrecio', objetivos });
    setEnviando(false);
    if (r) cerrar();
  };
  return (
    <Modal titulo="Aplicar eth prètz nau as inscripcions existentes" onCerrar={cerrar} completo
      pie={<>
        <Boton variante="secundario" onClick={cerrar}>Ara non</Boton>
        <Boton disabled={!cargos || enviando} onClick={() => void aplicarYa()}>{enviando ? 'Sauvant…' : cargos ? `Aplicar (${plural(cargos, 'crubament', 'crubaments')})` : 'Arren entà aplicar'}</Boton>
      </>}>
      {!planes ? <p className="py-10 text-center text-sm text-suau" aria-live="polite">Calculant…</p> : (
        <div className="space-y-4" data-testid="previsio-pretz">
          <p className="text-sm text-suau">Sonque cambien es crubaments ath prètz estandard que non an pagaments e non son saldats, exempts ne adaptats a man. Es auti se listen jos coma exclusi entà que les revises un per un.</p>
          <div className="grid grid-cols-3 gap-2 text-center" aria-label="Resum">
            <div className="rounded-xl bg-fons px-2 py-2.5"><b className="block text-xl">{inscripciones}</b><span className="text-xs text-suau">inscripcions</span></div>
            <div className="rounded-xl bg-fons px-2 py-2.5"><b className="block text-xl">{cargos}</b><span className="text-xs text-suau">crubaments</span></div>
            <div className="rounded-xl bg-bosc-suau px-2 py-2.5 text-bosc"><b className="block text-xl">{conSigno(diferencia)}</b><span className="text-xs">diferéncia</span></div>
          </div>
          {!visibles.length && <p className="rounded-xl bg-fons px-3 py-3 text-sm">Totes es inscripcions existentes ja an eth prètz actuau.</p>}
          {visibles.map(p => (
            <section key={JSON.stringify(p.objetivo)} className="rounded-2xl border border-linha">
              <header className="flex items-baseline gap-2 border-b border-linha px-3 py-2.5">
                <h3 className="min-w-0 flex-1 text-sm font-bold">{p.nombre}</h3>
                <span className="text-sm font-bold">{euros(p.precio)}</span>
              </header>
              <p className="px-3 py-2 text-sm">
                {p.cargos.length
                  ? <>{plural(p.inscripciones, 'inscripcion', 'inscripcions')} · {plural(p.cargos.length, 'crubament', 'crubaments')} · <b>{conSigno(p.diferencia)}</b></>
                  : <span className="text-suau">Cap crubament entà cambiar.</span>}
              </p>
              {p.excluidos.length > 0 && (
                <details className="border-t border-linha" open={p.excluidos.length <= 6}>
                  <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-semibold text-avis">{plural(p.excluidos.length, 'exclús', 'exclusi')} (revisa-les un per un)</summary>
                  <ul className="divide-y divide-linha border-t border-linha">
                    {p.excluidos.map(x => (
                      <li key={x.conceptoId} className="flex items-center gap-2 px-3 py-2 text-sm">
                        <span className="min-w-0 flex-1"><b className="block truncate">{x.alumno}</b><span className="block truncate text-xs text-suau">{x.etiqueta} · {euros(x.importe)}{x.pagado ? ` · pagat ${euros(x.pagado)}` : ''}</span></span>
                        <Etiqueta tono={TONO_EXCLUSION[x.motivo]}>{MOTIVO_EXCLUSION_TXT[x.motivo]}</Etiqueta>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          ))}
          {excluidos > 0 && <p className="text-xs text-suau">Es exclusi se pòden cambiar dera ficha der alumne (Familhes).</p>}
        </div>
      )}
    </Modal>
  );
}

/** «Includís N activitats» del pack, plegado: un toque despliega la lista (puede ser larga). */
function IncluyePack({ nombres }: { nombres: string[] }) {
  const [ver, setVer] = useState(false);
  return (
    <div className="text-xs text-suau" data-testid="pack-includis">
      <button type="button" onClick={() => setVer(!ver)} aria-expanded={ver}
        className="inline-flex min-h-11 items-center gap-1 rounded-xl px-1 font-semibold text-bosc hover:underline">
        <ChevronRight size={16} aria-hidden className={`shrink-0 transition-transform motion-reduce:transition-none ${ver ? 'rotate-90' : ''}`} />
        Includís {nombres.length} {nombres.length === 1 ? 'activitat' : 'activitats'}
      </button>
      {ver && <ul className="ml-6 list-disc space-y-0.5 pl-4">{nombres.map(n => <li key={n}>{n}</li>)}</ul>}
    </div>
  );
}
