import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CalendarRange, ChevronDown, ExternalLink, FileText, Lightbulb, Upload, X } from 'lucide-react';
import {
  DIAS_CORTOS, MAX_DOCUMENTO, MOTIVO_NO_LECTIVO, TIPOS_DOCUMENTO, detectarFechas, diaSemana, fechaTxt, laborablesEntre, mesDe, mesTxt, mesesEntre,
  sumarDias, type CambioNoLectivo, type NoLectivo, type PropuestaCalendario, type SugerenciaFecha,
} from '@garona/reglas-aee';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ConPantalla, useApp, useDatos } from '../datos';
import { fuente } from '../fuente';
import type { EfecteNoLectius, MetaDocumento, TemporadaResumen } from '../fuente/tipos';
import { abrirPdf, interpretarPdf, pdfDisponible, pintarPagina, textoPdf } from '../pdf';
import { Boton, Cabecera, Campo, Modal, Segmentado, Selector } from '../ui';
import { ChipFecha, fechaCorta } from './comun';
import { useNav } from '../App';

/*
 * «Calendari escolar» (administración, a cada cambio de curso): el calendario de la escuela
 * (PDF o imagen) al lado (escritorio) o encima, plegable (móvil), de un calendario interactivo de
 * la temporada para marcar los días no lectivos. Tocar un día lo cambia; «Interval» (o arrastrar
 * con el ratón, o mayúsculas + clic) marca un intervalo con un motivo. Todo se guarda de una vez,
 * tras ver qué sesiones se anulan. Las fechas leídas del PDF son solo sugerencias.
 */

export function VistaCalendario() {
  const { params } = useNav();
  const [temporadaId, setTemporadaId] = useState<string | undefined>(params.temporadaId);
  return (
    <ConPantalla p={{ p: 'calendari', ...(temporadaId ? { temporadaId } : {}) }} mantener>
      <PorTemporada setTemporadaId={setTemporadaId} />
    </ConPantalla>
  );
}

/**
 * Lo marcado sin guardar es de UNA temporada: se empieza de cero cuando llegan los datos de otra (no al
 * pedirla, mientras aún se ve la anterior atenuada). Refrescar la misma temporada no toca nada.
 */
function PorTemporada({ setTemporadaId }: { setTemporadaId: (id: string) => void }) {
  const { extra } = useDatos();
  return <VistaCalendarioIn key={(extra.temporadaSel as TemporadaResumen | undefined)?.id ?? ''} setTemporadaId={setTemporadaId} />;
}

type Pendientes = Map<string, string | null>;
/** Lo leído del PDF: la propuesta de la plantilla (null si no la reconoce) y las fechas sueltas del texto. */
interface Lectura { documentoId: string; propuesta: PropuestaCalendario | null; sugerencias: SugerenciaFecha[] }
const kb = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);

function VistaCalendarioIn({ setTemporadaId }: { setTemporadaId: (id: string) => void }) {
  const { extra, ahora, hacer } = useDatos();
  const { fallo } = useApp();
  const sel = extra.temporadaSel as TemporadaResumen;
  const temporadas = (extra.temporadas as TemporadaResumen[]) ?? [];
  const noLectivos = (extra.noLectivosSel as NoLectivo[]) ?? [];
  const documento = (extra.documento as MetaDocumento | null) ?? null;
  const anteriores = (extra.anteriores as MetaDocumento[]) ?? [];

  const [pend, setPend] = useState<Pendientes>(new Map());
  const [motivo, setMotivo] = useState('');
  const [modo, setModo] = useState<'dia' | 'interval'>('dia');
  const [ancla, setAncla] = useState<string | null>(null);
  const [arrastre, setArrastre] = useState<{ a: string; b: string } | null>(null);
  const [prevision, setPrevision] = useState<EfecteNoLectius | null>(null);
  const [lectura, setLectura] = useState<Lectura | null>(null);
  // Recién subido en esta visita: su propuesta se marca sola (sin guardar) para revisarla.
  const recien = useRef<string | null>(null);
  // Sin calendario subido, el bloque sale abierto: subirlo es lo primero que hay que hacer.
  const [verDoc, setVerDoc] = useState(!documento);

  const base = useMemo(() => new Map(noLectivos.map(n => [n.fecha, n.motivo])), [noLectivos]);
  const efectivo = (f: string): string | null => (pend.has(f) ? pend.get(f)! : base.get(f) ?? null);
  const motivoActual = motivo.trim() || MOTIVO_NO_LECTIVO;
  const enTemporada = (f: string) => f >= sel.inicio && f <= sel.fin;

  /** Marca días con un motivo (o los desmarca con null); si coincide con lo guardado, ya no es un cambio. */
  const poner = (fechas: string[], m: string | null) => setPend(p => {
    const n = new Map(p);
    for (const f of fechas) {
      if (!enTemporada(f) || diaSemana(f) > 5) continue;
      if ((base.get(f) ?? null) === m) n.delete(f); else n.set(f, m);
    }
    return n;
  });
  const ponerVarios = (xs: { fecha: string; motivo: string }[]) => setPend(p => {
    const n = new Map(p);
    for (const x of xs) {
      if (!enTemporada(x.fecha) || diaSemana(x.fecha) > 5) continue;
      if ((base.get(x.fecha) ?? null) === x.motivo || (base.has(x.fecha) && !n.has(x.fecha))) n.delete(x.fecha); else n.set(x.fecha, x.motivo);
    }
    return n;
  });
  /** Marca lo propuesto por la plantilla; los días pasados, solo si se pide. Los ya no lectivos se quedan como están. */
  const aplicarPropuesta = (p: PropuestaCalendario, pasados: boolean) =>
    ponerVarios(p.noLectivos.filter(x => pasados || x.fecha >= ahora.fecha));
  useEffect(() => {
    if (lectura?.propuesta && recien.current === lectura.documentoId) {
      recien.current = null;
      aplicarPropuesta(lectura.propuesta, false);
    }
  }, [lectura]);
  const alternar = (f: string) => poner([f], efectivo(f) === null ? motivoActual : null);
  const intervalo = (a: string, b: string) => poner(laborablesEntre(a, b), motivoActual);

  const clic = (f: string, shift: boolean) => {
    if (modo === 'interval' || shift) {
      if (!ancla) { setAncla(f); return; }
      intervalo(ancla, f);
      setAncla(null);
      return;
    }
    alternar(f);
    setAncla(f);
  };

  // Arrastrar con el ratón por varios días = intervalo (en el táctil, el modo «Interval»: el dedo desplaza la página).
  useEffect(() => {
    if (!arrastre) return;
    const mover = (e: PointerEvent) => {
      const f = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-fecha]')?.dataset.fecha;
      if (f && f !== arrastre.b) setArrastre(x => (x ? { ...x, b: f } : x));
    };
    const soltar = () => {
      if (arrastre.a !== arrastre.b) { intervalo(arrastre.a, arrastre.b); setAncla(null); }
      setArrastre(null);
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar, { once: true });
    return () => { window.removeEventListener('pointermove', mover); window.removeEventListener('pointerup', soltar); };
  });
  const enArrastre = (f: string) => !!arrastre && arrastre.a !== arrastre.b && f >= (arrastre.a < arrastre.b ? arrastre.a : arrastre.b) && f <= (arrastre.a < arrastre.b ? arrastre.b : arrastre.a);

  const cambios: CambioNoLectivo[] = [...pend].sort(([a], [b]) => a.localeCompare(b)).map(([fecha, m]) => ({ fecha, motivo: m }));
  const revisar = async () => {
    try { setPrevision(await fuente.preverNoLectivos(cambios)); } catch (e) { fallo(e); }
  };
  const confirmar = async () => {
    const r = await hacer({ t: 'noLectivos', cambios }, { ok: 'Dies non lectius sauvadi.' });
    if (r) { setPend(new Map()); setPrevision(null); }
  };
  const quitar = (n: NoLectivo) => hacer({ t: 'quitarNoLectivo', fecha: n.fecha }, {
    ok: 'Dia non lectiu tirat.', deshacer: () => ({ t: 'noLectivos', cambios: [{ fecha: n.fecha, motivo: n.motivo }] }),
  });

  const meses = mesesEntre(sel.inicio, sel.fin);
  const listaEfectiva = [...new Set([...base.keys(), ...pend.keys()])].sort().map(f => ({ fecha: f, motivo: efectivo(f) })).filter(x => x.motivo !== null) as NoLectivo[];

  return (
    <div className={`space-y-3 ${pend.size ? 'pb-24 lg:pb-0' : ''}`}>
      <Cabecera titulo="Calendari escolar" sub={`${sel.nombre} · ${fechaCorta(sel.inicio)} ${sel.inicio.slice(0, 4)} – ${fechaCorta(sel.fin)} ${sel.fin.slice(0, 4)}`}
        accion={temporadas.length > 1 && (
          <div className="w-56">
            <Selector etiqueta="Temporada" ocultarEtiqueta valor={sel.id} onCambio={id => { if (!pend.size || id === sel.id) setTemporadaId(id); }}
              opciones={temporadas.map(t => ({ v: t.id, t: `${t.nombre}${t.estado === 'Activa' ? ' (activa)' : ''}` }))} />
          </div>
        )} />

      {/*
        Documento: encima y plegable en el móvil; al lado y fijo de 1024 a 1279 px; desde 1280 px, una cabecera
        compacta plegable encima y los meses en DOS columnas con celdas de 44 px (la página es la mitad de larga).
      */}
      <div className="grid gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start xl:grid-cols-1">
        <section aria-label="Calendari dera escòla" className="overflow-hidden rounded-2xl border border-linha bg-superficie lg:sticky lg:top-6 xl:static">
          <button type="button" className="flex min-h-12 w-full items-center gap-2 px-4 py-2 text-left lg:pointer-events-none xl:pointer-events-auto" aria-expanded={verDoc} onClick={() => setVerDoc(v => !v)}>
            <FileText size={18} className="shrink-0 text-bosc" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold">Calendari dera escòla</span>
              <span className="block break-all text-xs text-suau">{documento ? `${documento.nom} · ${kb(documento.mida)} · ${documento.pujatPer}` : 'Encara non pujat'}</span>
            </span>
            <ChevronDown size={18} className={`shrink-0 text-suau transition lg:hidden xl:block ${verDoc ? 'rotate-180' : ''}`} aria-hidden />
          </button>
          <div className={`${verDoc ? 'block' : 'hidden lg:block xl:hidden'} border-t border-linha p-4 xl:[&>*]:mx-auto xl:[&>*]:max-w-2xl`}>
            <Documento temporadaId={sel.id} documento={documento} anteriores={anteriores} temporada={sel} onLectura={setLectura} onSubido={id => { recien.current = id; }} />
          </div>
        </section>

        <div className="min-w-0 space-y-3">
          {lectura?.propuesta && (
            <Interpretacion p={lectura.propuesta} efectivo={efectivo} hoy={ahora.fecha} sel={sel} enTemporada={enTemporada}
              aplicar={pasados => aplicarPropuesta(lectura.propuesta!, pasados)} marcar={xs => ponerVarios(xs)}
              fechasAee={(inicio, fin) => void hacer({ t: 'fechasTemporada', id: sel.id, inicio, fin }, { ok: 'Dates dera temporada cambiades.' })} />
          )}
          {lectura && !lectura.propuesta && (
            <Sugerencias lista={lectura.sugerencias} efectivo={efectivo} marcar={s => poner(s.dias, s.etiqueta)} />
          )}

          <section aria-label="Dies non lectius" className="space-y-3 rounded-2xl border border-linha bg-superficie p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Segmentado etiqueta="En tocar un dia" valor={modo} onCambio={v => { setModo(v); setAncla(null); }}
                opciones={[{ v: 'dia', t: 'Dia' }, { v: 'interval', t: 'Interval' }]} />
              <Campo etiqueta="Motiu" placeholder={MOTIVO_NO_LECTIVO} value={motivo} maxLength={200} onChange={e => setMotivo(e.target.value)} />
            </div>
            <p className="text-xs text-suau" aria-live="polite">
              {modo === 'interval' && ancla
                ? `Inici: ${fechaTxt(ancla)}. Tòca eth darrèr dia der interval.`
                : modo === 'interval' ? 'Tòca eth prumèr e eth darrèr dia: toti es dies laborables d’en miei seràn non lectius damb eth motiu.'
                  : 'Tòca un dia entà marcar-lo o desmarcar-lo. Damb eth ratolin, arrossega (o majuscules + clic) entà seleccionar un interval.'}
            </p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 xl:gap-x-8" data-testid="meses-calendari">
              {meses.map(m => (
                <Mes key={m} mes={m} hoy={ahora.fecha} enTemporada={enTemporada} efectivo={efectivo} pend={pend} ancla={modo === 'interval' ? ancla : null} enArrastre={enArrastre}
                  onClic={clic} onArrastre={f => setArrastre({ a: f, b: f })} />
              ))}
            </div>
          </section>

          <InicioUso actual={(extra.inicioUso as string | null) ?? null} />

          <section aria-label="Lista de dies non lectius" className="space-y-1">
            <h2 className="rotul-seccio flex min-h-10 items-center px-1">Dies non lectius<span className="ml-1.5 rounded-full bg-bosc px-2 py-0.5 text-[11px] font-bold tracking-normal text-white">{listaEfectiva.length}</span></h2>
            <ul className="divide-y divide-linha overflow-hidden rounded-2xl border border-linha bg-superficie text-sm">
              {agrupar(listaEfectiva).map(g => (
                <li key={g.desde} className="flex min-h-14 items-center gap-3 py-2 pl-4 pr-2">
                  <ChipFecha fecha={g.desde} />
                  <span className="min-w-0 flex-1">
                    <b className="block leading-snug">{g.desde === g.hasta ? fechaTxt(g.desde) : `${fechaCorta(g.desde)} – ${fechaCorta(g.hasta)}`}</b>
                    <span className="block text-xs leading-snug text-suau">{g.motivo}{g.fechas.some(f => pend.has(f)) && <b className="text-bosc"> · sense sauvar</b>}</span>
                  </span>
                  {g.desde === g.hasta && !pend.has(g.desde) && base.has(g.desde) && (
                    <button aria-label={`Tirar ${fechaTxt(g.desde)}`} className="grid size-11 shrink-0 place-items-center rounded-full text-suau hover:bg-fons" onClick={() => void quitar({ fecha: g.desde, motivo: g.motivo })}><X size={16} /></button>
                  )}
                </li>
              ))}
              {!listaEfectiva.length && <li className="px-4 py-3 text-suau">Cap dia non lectiu en aguesta temporada.</li>}
            </ul>
          </section>
        </div>
      </div>

      {pend.size > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 px-4 lg:sticky lg:bottom-4 lg:px-0">
          <div className="mx-auto flex max-w-xl items-center gap-2 rounded-2xl border border-linha bg-superficie p-2 pl-4 shadow-lg lg:max-w-none">
            <span className="min-w-0 flex-1 text-sm font-semibold">{pend.size} cambi(s) sense sauvar</span>
            <Boton variante="secundario" className="px-3" onClick={() => { setPend(new Map()); setAncla(null); }}>Desfèr</Boton>
            <Boton className="px-3" onClick={() => void revisar()}>Revisar e sauvar</Boton>
          </div>
        </div>
      )}

      {prevision && (
        <Modal titulo="Sauvar dies non lectius" onCerrar={() => setPrevision(null)}
          pie={<><Boton variante="secundario" onClick={() => setPrevision(null)}>Tornar</Boton><Boton onClick={() => void confirmar()}>Confirmar</Boton></>}>
          <ul className="space-y-1.5 text-sm">
            {prevision.anadits > 0 && <li><b>{prevision.anadits}</b> dia(s) non lectiu(s) naui</li>}
            {prevision.tirats > 0 && <li><b>{prevision.tirats}</b> dia(s) que tornen a èster lectius</li>}
            {prevision.renomenats > 0 && <li><b>{prevision.renomenats}</b> motiu(s) cambiat(s)</li>}
          </ul>
          <p className="mt-3 rounded-xl bg-avis-suau px-3 py-2 text-sm font-semibold text-avis" data-testid="previsio">
            {prevision.anullades} session(s) s’anullaràn{prevision.restablides ? ` · ${prevision.restablides} tornaràn a èster programades` : ''}
          </p>
          {prevision.senseTocar > 0 && <p className="mt-2 text-xs text-suau">{prevision.senseTocar} session(s) non se tòquen: mes ja barrat o modificades a man.</p>}
          <p className="mt-2 text-xs text-suau">Es sessions futures se generaràn ja damb eth calendari nau.</p>
        </Modal>
      )}
    </div>
  );
}

/** «Data d'inici d'usatge dera app»: antes de esa fecha no se crean sesiones (puesta en marcha). */
function InicioUso({ actual }: { actual: string | null }) {
  const { hacer } = useDatos();
  const [v, setV] = useState(actual ?? '');
  return (
    <section aria-label="Data d’inici d’usatge dera app" className="space-y-2 rounded-2xl border border-linha bg-superficie p-4">
      <h2 className="font-bold">Data d’inici d’usatge dera app</h2>
      <p className="text-xs text-suau">Abans d’aguesta data era app non crea sessions (es qu’existissen non se tòquen). {actual ? `Ara: ${fechaTxt(actual)}.` : 'Ara: sense data (des der inici dera temporada).'}</p>
      <div className="flex flex-wrap items-end gap-2">
        <Campo etiqueta="Data" type="date" value={v} onChange={e => setV(e.target.value)} className="min-w-44 flex-1 sm:flex-none" />
        <Boton variante="secundario" disabled={!v || v === actual} onClick={() => void hacer({ t: 'inicioUso', fecha: v }, { ok: 'Data d’inici d’usatge sauvada.' })}>Sauvar</Boton>
        {actual && <Boton variante="suave" onClick={() => { setV(''); void hacer({ t: 'inicioUso', fecha: null }, { ok: 'Data d’inici d’usatge tirada.' }); }}>Tirar</Boton>}
      </div>
    </section>
  );
}

/** Días seguidos (de lunes a viernes, saltando el fin de semana) con el mismo motivo, juntos. */
function agrupar(xs: NoLectivo[]) {
  const out: { desde: string; hasta: string; motivo: string; fechas: string[] }[] = [];
  for (const x of xs) {
    const g = out.at(-1);
    const siguiente = g && laborablesEntre(sumarDias(g.hasta, 1), sumarDias(g.hasta, 3))[0];
    if (g && g.motivo === x.motivo && siguiente === x.fecha) { g.hasta = x.fecha; g.fechas.push(x.fecha); } else out.push({ desde: x.fecha, hasta: x.fecha, motivo: x.motivo, fechas: [x.fecha] });
  }
  return out;
}

function Mes({ mes, hoy, enTemporada, efectivo, pend, ancla, enArrastre, onClic, onArrastre }: {
  mes: string; hoy: string; enTemporada: (f: string) => boolean; efectivo: (f: string) => string | null; pend: Pendientes; ancla: string | null;
  enArrastre: (f: string) => boolean; onClic: (f: string, shift: boolean) => void; onArrastre: (f: string) => void;
}) {
  const primero = `${mes}-01`;
  const dias: string[] = [];
  for (let f = primero; mesDe(f) === mes; f = sumarDias(f, 1)) dias.push(f);
  const hueco = diaSemana(primero) - 1;
  const conMotivo = dias.filter(f => efectivo(f) !== null);
  return (
    <div>
      <h3 className="mb-1 text-sm font-bold capitalize">{mesTxt(mes)}</h3>
      <div className="grid grid-cols-7 gap-1 text-center" role="group" aria-label={mesTxt(mes)}>
        {[1, 2, 3, 4, 5, 6, 7].map(d => <span key={d} aria-hidden className={`text-[10px] font-bold uppercase ${d > 5 ? 'text-suau/60' : 'text-suau'}`}>{DIAS_CORTOS[d]}</span>)}
        {Array.from({ length: hueco }, (_, i) => <span key={`h${i}`} />)}
        {dias.map(f => {
          const n = Number(f.slice(8, 10));
          if (diaSemana(f) > 5 || !enTemporada(f)) {
            return <span key={f} aria-hidden className={`grid h-11 place-items-center rounded-lg text-xs ${diaSemana(f) > 5 ? 'bg-fons text-suau/50' : 'text-suau/40'}`}>{n}</span>;
          }
          const m = efectivo(f);
          const cambio = pend.has(f);
          const marcado = enArrastre(f) || ancla === f;
          const tono = m !== null ? 'ratllat bg-avis-suau font-extrabold text-avis' : 'bg-superficie text-tinta hover:bg-bosc-suau';
          return (
            <button key={f} type="button" data-fecha={f} aria-pressed={m !== null}
              aria-label={`${fechaTxt(f)}${m !== null ? ` · non lectiu: ${m}` : ''}${cambio ? ' · cambi sense sauvar' : ''}`} title={m ?? undefined}
              onPointerDown={e => { if (e.pointerType === 'mouse' && e.button === 0 && !e.shiftKey) onArrastre(f); }}
              onClick={e => onClic(f, e.shiftKey)}
              className={`relative grid h-11 touch-manipulation select-none place-items-center rounded-lg text-sm ring-1 ${tono} ${cambio ? 'ring-2 ring-bosc' : 'ring-linha'} ${marcado ? 'outline-2 outline-offset-1 outline-info' : ''} ${f === hoy ? 'underline decoration-2 underline-offset-4' : ''}`}>
              <span className={cambio && m === null ? 'line-through' : ''}>{n}</span>
              {cambio && <span aria-hidden className={`absolute right-1 top-1 size-1.5 rounded-full ${m === null ? 'bg-suau' : 'bg-bosc'}`} />}
            </button>
          );
        })}
      </div>
      {conMotivo.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 text-xs text-suau">
          {agrupar(conMotivo.map(f => ({ fecha: f, motivo: efectivo(f)! }))).map(g => (
            <li key={g.desde}><b className="text-avis">{Number(g.desde.slice(8, 10))}{g.hasta !== g.desde ? `–${Number(g.hasta.slice(8, 10))}` : ''}</b> {g.motivo}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Interpretacion({ p, efectivo, hoy, sel, enTemporada, aplicar, marcar, fechasAee }: {
  p: PropuestaCalendario; efectivo: (f: string) => string | null; hoy: string; sel: TemporadaResumen; enTemporada: (f: string) => boolean;
  aplicar: (pasados: boolean) => void; marcar: (xs: { fecha: string; motivo: string }[]) => void; fechasAee: (inicio: string, fin: string) => void;
}) {
  const [ver, setVer] = useState(true);
  const dentro = p.noLectivos.filter(x => enTemporada(x.fecha));
  const fuera = p.noLectivos.length - dentro.length;
  const marcados = dentro.filter(x => efectivo(x.fecha) !== null);
  const futurosSin = dentro.filter(x => x.fecha >= hoy && efectivo(x.fecha) === null);
  const pasadosSin = dentro.filter(x => x.fecha < hoy && efectivo(x.fecha) === null);
  const dubtosos = agrupar(p.dubtosos.filter(x => enTemporada(x.fecha)));
  const otrasFechas = p.aee && (p.aee.inicio !== sel.inicio || p.aee.fin !== sel.fin);
  return (
    <section aria-label="Calendari interpretat" className="overflow-hidden rounded-2xl border border-bosc/30 bg-bosc-suau">
      <button type="button" className="flex min-h-12 w-full items-center gap-2 px-4 py-2 text-left" aria-expanded={ver} onClick={() => setVer(v => !v)}>
        <Lightbulb size={18} className="shrink-0 text-bosc" aria-hidden />
        <span className="min-w-0 flex-1 text-sm font-bold text-bosc">
          Calendari reconeishut: {dentro.length} dies non lectius
          <span className="block text-xs font-semibold" data-testid="interpretacio">{marcados.length} de {dentro.length} marcats{pasadosSin.length ? ` · ${pasadosSin.length} ja passadi sense marcar` : ''}{fuera ? ` · ${fuera} fòra dera temporada` : ''}</span>
        </span>
        <ChevronDown size={18} className={`shrink-0 text-bosc transition ${ver ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {ver && (
        <div className="space-y-3 border-t border-bosc/20 bg-superficie px-4 py-3 text-sm">
          <p className="text-xs text-suau">Eth calendari dera escòla s’a interpretat peth color des dies (ròi: hèsta o liura disposicion; blu: vacances). Revisa-lo sus eth calendari e sauva. Es dies passadi non se marquen solets.</p>
          <div className="flex flex-wrap gap-2">
            {futurosSin.length > 0 && <Boton className="px-3" onClick={() => aplicar(false)}>Marcar es {futurosSin.length} proposats</Boton>}
            {pasadosSin.length > 0 && <Boton variante="secundario" className="px-3" onClick={() => aplicar(true)}>Marcar tanben es {pasadosSin.length} passadi</Boton>}
          </div>
          <ul className="divide-y divide-linha rounded-xl ring-1 ring-linha">
            {agrupar(dentro.map(x => ({ fecha: x.fecha, motivo: x.motivo }))).map(g => {
              const ok = g.fechas.every(f => efectivo(f) !== null);
              return (
                <li key={g.desde} className="flex min-h-10 items-center gap-2 px-3 py-1">
                  <span className="min-w-0 flex-1"><b>{g.desde === g.hasta ? fechaTxt(g.desde) : `${fechaCorta(g.desde)} – ${fechaCorta(g.hasta)}`}</b> · {g.motivo}</span>
                  <span className={`shrink-0 text-xs font-bold ${ok ? 'text-ok' : g.hasta < hoy ? 'text-suau' : 'text-avis'}`}>{ok ? 'Marcat' : g.hasta < hoy ? 'Passat' : 'Sense marcar'}</span>
                </li>
              );
            })}
          </ul>
          {dubtosos.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-bold text-avis">Dubtosi (ataronjat: activitats dera escòla, non se marquen soletes)</p>
              <ul className="divide-y divide-linha rounded-xl ring-1 ring-linha">
                {dubtosos.map(g => (
                  <li key={g.desde} className="flex min-h-11 items-center gap-2 px-3 py-1">
                    <span className="min-w-0 flex-1"><b>{g.desde === g.hasta ? fechaTxt(g.desde) : `${fechaCorta(g.desde)} – ${fechaCorta(g.hasta)}`}</b> · {g.motivo}</span>
                    {g.fechas.every(f => efectivo(f) !== null) ? <span className="shrink-0 text-xs font-bold text-ok">Marcat</span>
                      : <Boton variante="secundario" className="shrink-0 px-3" aria-label={`Marcar dubtós ${g.desde}`} onClick={() => marcar(g.fechas.map(f => ({ fecha: f, motivo: g.motivo })))}>Marcar</Boton>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {p.aee && (
            <div className="rounded-xl bg-fons px-3 py-2">
              <p><b>Activitats dera AEE</b> (nòta deth calendari): {fechaCorta(p.aee.inicio)} {p.aee.inicio.slice(0, 4)} – {fechaCorta(p.aee.fin)} {p.aee.fin.slice(0, 4)}</p>
              {otrasFechas ? (
                <>
                  <p className="text-xs text-suau">Era temporada dera app ara va deth {fechaCorta(sel.inicio)} {sel.inicio.slice(0, 4)} ath {fechaCorta(sel.fin)} {sel.fin.slice(0, 4)}. Es sessions ja generades non se tòquen.</p>
                  <Boton variante="secundario" className="mt-2 px-3" onClick={() => fechasAee(p.aee!.inicio, p.aee!.fin)}>Utilizar-les coma inici e fin dera temporada</Boton>
                </>
              ) : <p className="text-xs text-ok">Coïncidissen damb es dates dera temporada.</p>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function Sugerencias({ lista, efectivo, marcar }: { lista: SugerenciaFecha[]; efectivo: (f: string) => string | null; marcar: (s: SugerenciaFecha) => void }) {
  const [ver, setVer] = useState(true);
  return (
    <section aria-label="Dates trobades en calendari" className="overflow-hidden rounded-2xl border border-bosc/30 bg-bosc-suau">
      <button type="button" className="flex min-h-12 w-full items-center gap-2 px-4 py-2 text-left" aria-expanded={ver} onClick={() => setVer(v => !v)}>
        <Lightbulb size={18} className="shrink-0 text-bosc" aria-hidden />
        <span className="min-w-0 flex-1 text-sm font-bold text-bosc">
          {lista.length ? `${lista.length} data(s) trobada(s) en PDF: suggeriments` : 'Cap data legibla en PDF'}
          <span className="block text-xs font-semibold">Era plantilla deth calendari dera escòla non s’a reconeishut: sonque es dates deth tèxte.</span>
        </span>
        <ChevronDown size={18} className={`shrink-0 text-bosc transition ${ver ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {ver && (
        <div className="border-t border-bosc/20 bg-superficie">
          <ul className="divide-y divide-linha text-sm">
            {lista.map(s => {
              const fet = s.dias.every(f => efectivo(f) !== null);
              return (
                <li key={`${s.desde}|${s.hasta}`} className="flex min-h-12 items-center gap-2 px-4 py-1.5">
                  <span className="min-w-0 flex-1">
                    <b>{s.desde === s.hasta ? fechaTxt(s.desde) : `${fechaCorta(s.desde)} – ${fechaCorta(s.hasta)}`}</b>
                    <span className="block text-xs text-suau">{s.etiqueta}{s.dias.length > 1 ? ` · ${s.dias.length} dies laborables` : ''}</span>
                  </span>
                  {fet ? <span className="shrink-0 text-xs font-bold text-ok">Marcat</span>
                    : <Boton variante="secundario" className="shrink-0 px-3" aria-label={`Marcar ${s.desde}${s.hasta !== s.desde ? ` – ${s.hasta}` : ''}`} onClick={() => marcar(s)}>Marcar</Boton>}
                </li>
              );
            })}
          </ul>
          <p className="px-4 py-2 text-xs text-suau">Sonque son suggeriments: revisa-les. Es vacances marcades sonque damb colors non se pòden liéger de manèra fiabla: marca-les tu damb «Interval».</p>
        </div>
      )}
    </section>
  );
}

function Documento({ temporadaId, documento, anteriores, temporada, onLectura, onSubido }: {
  temporadaId: string; documento: MetaDocumento | null; anteriores: MetaDocumento[]; temporada: TemporadaResumen;
  onLectura: (l: Lectura | null) => void; onSubido: (id: string) => void;
}) {
  const { fallo, avisar, recargar } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');

  const subir = async (f: File | undefined) => {
    if (!f) return;
    setError('');
    if (!(TIPOS_DOCUMENTO as readonly string[]).includes(f.type)) { setError('Sonque PDF o imatge (PNG, JPEG, WebP).'); return; }
    if (f.size > MAX_DOCUMENTO) { setError('Eth fichèr ei massa gran (màxim 1,9 MB).'); return; }
    setSubiendo(true);
    try {
      onSubido((await fuente.subirCalendario(temporadaId, f)).id);
      avisar('ok', 'Calendari escolar pujat.');
      recargar();
    } catch (e) { fallo(e); } finally {
      setSubiendo(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="space-y-3"
      onDragOver={e => { e.preventDefault(); }}
      onDrop={e => { e.preventDefault(); void subir(e.dataTransfer.files[0]); }}>
      <input ref={input} type="file" accept={TIPOS_DOCUMENTO.join(',')} className="sr-only" aria-label="Fichèr deth calendari escolar" data-testid="fichèr-calendari"
        onChange={e => void subir(e.target.files?.[0])} />
      {documento ? (
        <>
          <Vista documento={documento} temporada={temporada} onLectura={onLectura} />
          <div className="flex flex-wrap gap-2">
            <a href={fuente.urlDocumento(documento.id)} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-linha bg-superficie px-4 text-sm font-semibold text-tinta hover:bg-fons">
              <ExternalLink size={16} aria-hidden /> Daurir
            </a>
            <Boton variante="secundario" disabled={subiendo} onClick={() => input.current?.click()}><Upload size={16} /> {subiendo ? 'Pujant…' : 'Cambiar'}</Boton>
          </div>
          <p className="text-xs text-suau">Pujat eth {fechaCorta(documento.pujatAt.slice(0, 10))} per {documento.pujatPer}.{anteriores.length ? ` ${anteriores.length} version(s) anteriora(s) conservada(s).` : ''}</p>
        </>
      ) : (
        <button type="button" disabled={subiendo} onClick={() => input.current?.click()}
          className="flex min-h-32 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-linha px-4 py-6 text-center hover:bg-fons">
          <Upload size={22} className="text-bosc" aria-hidden />
          <span className="text-sm font-bold text-bosc">{subiendo ? 'Pujant…' : 'Pujar eth calendari escolar'}</span>
          <span className="text-xs text-suau">PDF o imatge · màxim 1,9 MB · {temporada.nombre}</span>
        </button>
      )}
      {error && <p role="alert" className="rounded-xl bg-error-suau px-3 py-2 text-sm font-semibold text-error">{error}</p>}
      {anteriores.length > 0 && (
        <details className="text-xs text-suau">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">Versions anteriores</summary>
          <ul className="space-y-1">
            {anteriores.map(d => <li key={d.id}><a className="underline" href={fuente.urlDocumento(d.id)} target="_blank" rel="noopener">{d.nom}</a> · {kb(d.mida)} · {fechaCorta(d.pujatAt.slice(0, 10))}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Vista previa: imagen tal cual; PDF pintado con pdfjs (y su texto → sugerencias). La demo abre el PDF con el visor del navegador. */
function Vista({ documento, temporada, onLectura }: { documento: MetaDocumento; temporada: TemporadaResumen; onLectura: (l: Lectura | null) => void }) {
  const { fallo } = useApp();
  const caja = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [estado, setEstado] = useState<'cargando' | 'ok' | 'error'>('cargando');
  const esPdf = documento.mime === 'application/pdf';
  const url = fuente.urlDocumento(documento.id);

  useEffect(() => {
    onLectura(null);
    if (!esPdf || !pdfDisponible) return;
    let vivo = true;
    setEstado('cargando');
    void (async () => {
      try {
        const doc = await abrirPdf(await fuente.bytesDocumento(documento.id));
        if (!vivo || !doc) return;
        setPdf(doc);
        setEstado('ok');
        let propuesta: PropuestaCalendario | null = null;
        try { propuesta = await interpretarPdf(doc); } catch (e) { console.warn('Plantilla', e); }
        const sugerencias = detectarFechas(await textoPdf(doc), { desde: temporada.inicio, hasta: temporada.fin });
        if (vivo) onLectura({ documentoId: documento.id, propuesta, sugerencias });
      } catch (e) {
        if (vivo) setEstado('error');
        console.warn('PDF', e);
      }
    })();
    return () => { vivo = false; };
  }, [documento.id]);

  useEffect(() => {
    if (!pdf || !caja.current) return;
    const el = caja.current;
    let vivo = true;
    void (async () => {
      el.replaceChildren();
      for (let n = 1; n <= Math.min(pdf.numPages, 4) && vivo; n++) {
        const c = document.createElement('canvas');
        c.className = 'rounded-lg ring-1 ring-linha bg-white';
        c.setAttribute('aria-label', `Pagina ${n} deth calendari escolar`);
        c.setAttribute('role', 'img');
        el.append(c);
        try { await pintarPagina(pdf, n, c, el.clientWidth || 360); } catch (e) { if (vivo) fallo(e); }
      }
    })();
    return () => { vivo = false; };
  }, [pdf]);

  if (!esPdf) return <img src={url} alt={`Calendari escolar: ${documento.nom}`} className="w-full rounded-lg ring-1 ring-linha" />;
  if (!pdfDisponible) {
    return <object data={url} type="application/pdf" className="h-96 w-full rounded-lg ring-1 ring-linha" aria-label={`Calendari escolar: ${documento.nom}`}><Nota>Eth navegador non mòstre eth PDF aciu: utiliza «Daurir».</Nota></object>;
  }
  return (
    <div>
      <div ref={caja} className="space-y-2" data-testid="visor-pdf" />
      {estado === 'cargando' && <Nota>Cargant eth PDF…</Nota>}
      {estado === 'error' && <Nota>Non s’a podut mostrar eth PDF: utiliza «Daurir».</Nota>}
    </div>
  );
}

const Nota = ({ children }: { children: ReactNode }) => <p className="py-6 text-center text-sm text-suau"><CalendarRange size={16} className="mr-1 inline" aria-hidden />{children}</p>;

