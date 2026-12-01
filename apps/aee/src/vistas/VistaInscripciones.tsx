import { useState } from 'react';
import { AlertTriangle, ChevronDown } from 'lucide-react';
import {
  FRANJA_TXT, PACK_ID, aCentimos, alumno, centimosATexto, conflictosPack, euros, frecuenciasDisponibles, minF,
  nombreActividad, normalizar, planCargos, revisarTarifas, saldoConcepto, sumarDias, tarifaDe, type ConfigTemporada, type EstadoAee,
  type Frecuencia,
} from '@garona/reglas-aee';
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
      {grupos.map(g => (
        <Seccion key={g.v} titulo={g.t} n={g.filas.filter(i => i.estado === 'Actiu').length}>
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
        </Seccion>
      ))}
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
      {f.actividadId === PACK_ID && <p className="text-xs text-suau">Includís: {estado.temporada.config.packIncluye.map(id => nombreActividad(estado, id)).join(', ')}</p>}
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
  const [t, setT] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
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
    if (r) cerrar();
  };
  const alternar = (id: string) => setIncluye(xs => (xs.includes(id) ? xs.filter(x => x !== id) : [...xs, id]));
  return (
    <Modal titulo={`Tarifes · ${estado.temporada.nombre}`} onCerrar={cerrar} completo
      pie={<Boton disabled={!n || enviando} onClick={() => void guardar()}>{enviando ? 'Sauvant…' : n ? `Sauvar (${n} cambi${n === 1 ? '' : 's'})` : 'Sense cambis'}</Boton>}>
      <p className="mb-3 text-sm text-suau">Es prètzi formen part dera configuracion dera temporada. Cambiar-les non recalcule es inscripcions ja hètes.</p>
      <div className="grid grid-cols-2 gap-2">
        <Campo etiqueta="Quòta de sòci (€)" inputMode="decimal" value={f.cuota} onChange={e => setF({ ...f, cuota: e.target.value })} />
        <Campo etiqueta="Per cors esperat (€)" inputMode="decimal" value={f.anual} onChange={e => setF({ ...f, anual: e.target.value })} />
      </div>
      <h3 className="rotul-seccio mb-1 mt-5">Pack</h3>
      <div className="grid grid-cols-[1fr_7rem] gap-2">
        <Campo etiqueta="Nòm deth pack" value={f.etiqueta} onChange={e => setF({ ...f, etiqueta: e.target.value })} />
        <Campo etiqueta="Prètz (€)" inputMode="decimal" value={f.pack} onChange={e => setF({ ...f, pack: e.target.value })} />
      </div>
      <fieldset className="mt-2" data-testid="pack-activitats">
        <legend className="mb-1 text-xs font-semibold text-suau">Activitats incluses</legend>
        <ul className="divide-y divide-linha rounded-xl border border-linha">
          {paraPack.map(a => (
            <li key={a.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 text-sm">
                <input type="checkbox" className="size-5 shrink-0 accent-[var(--color-bosc)]" checked={incluye.includes(a.id)} onChange={() => alternar(a.id)} />
                <span className="min-w-0 flex-1 font-semibold">{a.nombre}</span>
                {a.estado !== 'Activa' && <Etiqueta>{a.estado}</Etiqueta>}
              </label>
            </li>
          ))}
        </ul>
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
