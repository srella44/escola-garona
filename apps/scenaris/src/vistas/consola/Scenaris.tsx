import { pl } from '@garona/reglas-escenarios';
import { useEffect, useRef, useState } from 'react';
import { Check, ImageOff, ImageUp, Plus, Shapes } from 'lucide-react';
import {
  COLORES_ESCENARIO, esColor, ETAPAS, FORMAS_CARATULA, guardarEscenario, ICONOS_ESCENARIO, MAX_FRASE_ESCENARIO, NIVELES_ETAPA, nombresHoy, estaDeBaja,
  type DatosEscenario, type Escenario, type Etapa, type FormaCaratula,
} from '@garona/reglas-escenarios';
import { useDatos } from '../../datos';
import { fuente } from '../../fuente';
import { mensajeError } from '../../fuente/tipos';
import { useSesion } from '../../sesion';
import { reducirCaratula } from '../../imagen';
import { Caratula } from '../../componentes/Caratula';
import { ICONO, varEsc } from '../../componentes/Escenario';
import { Boton, Campo, Etiqueta, Interruptor, Segmentado, Selector, Tarjeta, Vacio, Volver } from '../../ui';
import { CabeceraConsola } from './Consola';

/*
 * Consòla › Scenaris: el catálogo con su carátula, disponibilidad y responsables por etapa (los que evalúan al
 * alumnado del escenario). Al tocar uno, su ficha: carátula (el cartel se reduce en el navegador y se ve entero,
 * sin recortes, en la forma elegida), nombre, frase para el alumnado, espacio, color, icono y etapas.
 */

export const NOMBRE_FORMA: Record<FormaCaratula, string> = { adhesiu: 'Adhesiu', polaroid: 'Polaroid', arc: 'Arc' };

export function VistaConsolaScenaris() {
  const { estado } = useDatos();
  const { ir } = useSesion();
  const forma = estado.config.formaCaratula ?? 'adhesiu';
  return (
    <div className="space-y-3">
      <CabeceraConsola titulo="Scenaris" icono={<Shapes />} subtitulo="Caratula, frasa entar alumnat, etapes e responsables." />
      <Boton variante="accio" className="w-full sm:w-auto" onClick={() => ir({ v: 'cEscenari', id: null })}><Plus size={18} /> Nau scenari</Boton>
      {!estado.escenarios.length ? <Vacio>Encara non i a scenaris.</Vacio> : (
        <ul className="divide-y-2 divide-linha overflow-hidden rounded-3xl border-2 border-linha bg-superficie" aria-label="Catalòg de scenaris">
          {estado.escenarios.map(e => {
            const etapas = ETAPAS.filter(et => e.responsables[et]);
            return (
              <li key={e.id}>
                <button type="button" onClick={() => ir({ v: 'cEscenari', id: e.id })} aria-label={e.nombre}
                  className="flex min-h-20 w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-fons/60">
                  <Caratula e={e} forma={forma} mida="xs" inclinada={false} className="w-14 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 font-black">{e.nombre}{!e.activo && <Etiqueta>Inactiu</Etiqueta>}{e.caratula && <Etiqueta tono="info">Cartèl</Etiqueta>}
                      {etapas.some(et => e.responsables[et]!.some(id => estaDeBaja(estado, id))) && <Etiqueta tono="avis">Substitucion</Etiqueta>}</span>
                    {!etapas.length && <span className="block text-xs font-semibold text-avis">Non disponible en cap d’etapa</span>}
                    {etapas.map(et => {
                      const l = e.responsables[et]!;
                      return (
                        <span key={et} className="block truncate text-xs text-suau">
                          {et} · {l.length ? nombresHoy(estado, l) : <b className="text-avis">sense responsable</b>}
                        </span>
                      );
                    })}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const vacio = (): DatosEscenario => ({ nombre: '', descripcion: '', espacio: '', color: COLORES_ESCENARIO[0], icono: 'estela', activo: true, responsables: { 'Cicle superior': [] } });
const datosDe = (e: Escenario): DatosEscenario => ({
  nombre: e.nombre, descripcion: e.descripcion, espacio: e.espacio, color: e.color, icono: e.icono, activo: e.activo, responsables: { ...e.responsables },
});

/** Ficha de un escenario (nuevo con `id` nulo). */
export function VistaConsolaEscenari({ id }: { id: string | null }) {
  const { estado, yo, ejecutar, avisar, recargar } = useDatos();
  const { tornar, reemplazar } = useSesion();
  const previo = id ? estado.escenarios.find(e => e.id === id) : undefined;
  const [d, setD] = useState<DatosEscenario>(() => (previo ? datosDe(previo) : vacio()));
  const [abiertas, setAbiertas] = useState(true);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const forma = estado.config.formaCaratula ?? 'adhesiu';
  if (id && !previo) return <Vacio accion={<Boton variante="suave" onClick={tornar}>Tornar</Boton>}>Scenari non trobat.</Vacio>;
  const cambiado = !previo || JSON.stringify(datosDe(previo)) !== JSON.stringify(d);
  const borrador = { id: previo?.id ?? 'nau', nombre: d.nombre || 'Nau scenari', color: esColor(d.color) ? d.color : '#8a90a6', icono: d.icono, caratula: previo?.caratula ?? null };

  const setResp = (et: Etapa, l: string[] | null) => setD(x => {
    const r = { ...x.responsables };
    if (l === null) delete r[et]; else r[et] = l;
    return { ...x, responsables: r };
  });
  const guardar = async () => {
    const prueba = guardarEscenario(estado, yo, id, d, 'previa', '');
    if (!prueba.ok) return setError(prueba.mensaje);
    setOcupado(true);
    const r = await ejecutar({ t: 'escenario', id, datos: d, abiertas }, { silencio: true });
    setOcupado(false);
    if (!r.ok) return setError(r.mensaje);
    const act = Number(r.extra?.actualizades ?? 0);
    const enl = Number(r.extra?.enlacades ?? prueba.enlazadas);
    avisar('ok', `${prueba.escenario.nombre} sauvat${act ? ` · ${pl(act, 'avaloracion dubèrta', 'avaloracions dubèrtes')} damb es responsables naui` : ''}${enl ? ` · ${pl(enl, 'avaloracion creada', 'avaloracions creades')}` : ''}.`);
    if (!id && typeof r.extra?.id === 'string') reemplazar({ v: 'cEscenari', id: r.extra.id });
  };

  return (
    <div className="space-y-4 pb-24">
      <CabeceraConsola titulo={previo ? previo.nombre : 'Nau scenari'} icono={<Shapes />} volver={<Volver onClick={tornar}>Scenaris</Volver>}
        subtitulo={previo ? 'Fica deth scenari' : 'Prumèr es dades; dempús, era caratula.'} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
        <div className="space-y-4">
          <Tarjeta>
            <h2 className="mb-3 font-black">Caratula</h2>
            {previo ? <PanelCaratula e={previo} forma={forma} borrador={borrador} setOcupado={setOcupado} recargar={recargar} avisar={avisar} />
              : <><div className="mx-auto w-48"><Caratula e={borrador} forma={forma} /></div><p className="mt-3 text-sm text-suau">Sauva eth scenari entà poder pujar eth sòn cartèl.</p></>}
          </Tarjeta>
          <Tarjeta>
            <h2 className="mb-2 font-black">Forma des caratules</h2>
            <Segmentado etiqueta="Forma des caratules" valor={forma} onCambio={f => void ejecutar({ t: 'formaCaratula', forma: f })}
              opciones={FORMAS_CARATULA.map(f => ({ v: f, t: NOMBRE_FORMA[f] }))} />
            <p className="mt-2 text-xs text-suau">Entà toti es scenaris, tanben ena web der alumnat. Eth cartèl se ve sencer: non se retalha.</p>
          </Tarjeta>
        </div>
        <div className="space-y-4">
          <Tarjeta>
            <h2 className="mb-3 font-black">Dades</h2>
            <div className="space-y-3">
              <Campo etiqueta="Nòm" value={d.nombre} maxLength={40} onChange={e => { setD({ ...d, nombre: e.target.value }); setError(''); }} />
              <label className="flex flex-col gap-1 text-xs font-semibold text-suau">
                <span className="flex justify-between">Frasa entar alumnat <span>{d.descripcion.length}/{MAX_FRASE_ESCENARIO}</span></span>
                <textarea value={d.descripcion} maxLength={MAX_FRASE_ESCENARIO} rows={2} onChange={e => { setD({ ...d, descripcion: e.target.value }); setError(''); }}
                  placeholder="P. ex. «Experiments e preguntes ara natura.»"
                  className="rounded-2xl border-2 border-linha bg-superficie p-3 text-base font-semibold text-tinta outline-none focus:border-blau/60" />
              </label>
              <Campo etiqueta="Espai" value={d.espacio} maxLength={60} onChange={e => setD({ ...d, espacio: e.target.value })} placeholder="P. ex. Aula de ciéncies" />
              <div className="flex items-center justify-between rounded-2xl bg-fons px-3 py-1">
                <span className="text-sm font-bold">Actiu (se pòt triar)</span>
                <Interruptor activo={d.activo} etiqueta="Scenari actiu" onCambio={() => setD({ ...d, activo: !d.activo })} />
              </div>
            </div>
          </Tarjeta>
          <Tarjeta>
            <h2 className="mb-2 font-black">Color e icòna</h2>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Color">
              {COLORES_ESCENARIO.map(c => (
                <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={d.color.toUpperCase() === c} onClick={() => setD({ ...d, color: c })}
                  style={varEsc({ color: c })} className="esc-icono grid size-11 place-items-center rounded-2xl ring-offset-2 aria-pressed:ring-3 aria-pressed:ring-tinta">
                  {d.color.toUpperCase() === c && <Check size={18} strokeWidth={3} />}
                </button>
              ))}
              <label className="flex h-11 items-center gap-2 rounded-2xl border-2 border-linha px-2 text-xs font-bold text-suau">
                Aute <input type="color" value={esColor(d.color) ? d.color : '#000000'} onChange={e => setD({ ...d, color: e.target.value.toUpperCase() })} className="h-7 w-9 cursor-pointer rounded" aria-label="Aute color" />
              </label>
            </div>
            <div className="mt-3 grid grid-cols-7 gap-1.5" role="group" aria-label="Icòna">
              {ICONOS_ESCENARIO.map(k => {
                const I = ICONO[k];
                const on = d.icono === k;
                return (
                  <button key={k} type="button" aria-label={`Icòna ${k}`} aria-pressed={on} onClick={() => setD({ ...d, icono: k })} style={varEsc({ color: borrador.color })}
                    className={`grid aspect-square min-h-11 place-items-center rounded-2xl ${on ? 'esc-icono' : 'esc-suau'}`}><I size={20} /></button>
                );
              })}
            </div>
          </Tarjeta>
          <Tarjeta>
            <h2 className="mb-1 font-black">Etapes e responsables</h2>
            <p className="mb-3 text-xs text-suau">Es responsables (1 o 2) son es que l’avaloren. Sense responsable, er enlaç non cree es fiques.</p>
            <ul className="space-y-3">
              {ETAPAS.map(et => {
                const l = d.responsables[et];
                const on = l !== undefined;
                const opciones = [{ v: '', t: '—' }, ...estado.docentes.map(x => ({ v: x.id, t: x.nombre }))];
                return (
                  <li key={et} className={`rounded-2xl border-2 p-2.5 ${on ? 'border-linha' : 'border-dashed border-linha bg-fons/50'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span><b>{et}</b> <span className="text-xs text-suau">{NIVELES_ETAPA[et][0]}–{NIVELES_ETAPA[et].at(-1)}</span></span>
                      <Interruptor activo={on} etiqueta={`Disponible en ${et}`} onCambio={() => setResp(et, on ? null : [])} />
                    </div>
                    {on && (
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        {[0, 1].map(i => (
                          <Selector key={i} etiqueta={`Responsable ${i + 1}`} valor={l[i] ?? ''} opciones={opciones}
                            onCambio={v => { const n = [...l]; if (v) n[i] = v; else n.splice(i, 1); setResp(et, [...new Set(n.filter(Boolean))]); setError(''); }} />
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {previo && (
              <label className="mt-3 flex min-h-11 items-start gap-2 text-sm font-semibold">
                <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--color-blau)]" checked={abiertas} onChange={e => setAbiertas(e.target.checked)} />
                Es responsables naui tanben avaloren es fiques encara dubèrtes (es acabades guarden qui les hec).
              </label>
            )}
          </Tarjeta>
        </div>
      </div>
      {error && <p role="alert" className="rounded-2xl bg-error-suau p-3 text-sm font-bold text-error">{error}</p>}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-linha bg-superficie/95 px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:left-72">
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          <p className="min-w-0 flex-1 truncate text-sm font-bold text-suau">{cambiado ? 'Cambis sense sauvar' : 'Tot sauvat'}</p>
          <Boton variante="accio" className="min-w-36" disabled={ocupado || !cambiado || !d.nombre.trim()} onClick={() => void guardar()}>{previo ? 'Sauvar' : 'Crear scenari'}</Boton>
        </div>
      </div>
    </div>
  );
}

/** Carátula de un escenario guardado: subir (se reduce aquí), quitar y vista de la tarjeta del alumnado. */
function PanelCaratula({ e, forma, borrador, setOcupado, recargar, avisar }: {
  e: Escenario; forma: FormaCaratula; borrador: { id: string; nombre: string; color: string; icono: string; caratula: string | null };
  setOcupado: (b: boolean) => void; recargar: () => Promise<void>; avisar: (t: 'ok' | 'error', m: string) => void;
}) {
  const [estadoSubida, setEstadoSubida] = useState('');
  const [previa, setPrevia] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (previa) URL.revokeObjectURL(previa); }, [previa]);
  const subir = async (f: File | undefined) => {
    if (!f) return;
    setOcupado(true);
    try {
      setEstadoSubida('Redusint eth imatge…');
      const r = await reducirCaratula(f);
      setPrevia(URL.createObjectURL(r.blob));
      setEstadoSubida(`Pujant (${Math.ceil(r.blob.size / 1024)} kB)…`);
      await fuente.subirCaratula(e.id, r.blob, { amplada: r.ancho, nautada: r.alto });
      await recargar();
      setEstadoSubida('');
      avisar('ok', `Caratula de ${e.nombre} pujada.`);
    } catch (err) {
      setEstadoSubida('');
      setPrevia(null);
      avisar('error', err instanceof Error && !('estado' in err) ? err.message : mensajeError(err));
    } finally {
      setOcupado(false);
      if (input.current) input.current.value = '';
    }
  };
  const quitar = async () => {
    setOcupado(true);
    try { await fuente.quitarCaratula(e.id); setPrevia(null); await recargar(); avisar('ok', 'Caratula trèta: se ve era illustracion.'); } catch (err) { avisar('error', mensajeError(err)); }
    setOcupado(false);
  };
  return (
    <div>
      <div className="mx-auto w-52 py-2" data-testid="caratula-escenari"><Caratula e={{ ...borrador, caratula: e.caratula }} forma={forma} mida="lg" url={previa ?? undefined} /></div>
      {estadoSubida && <p className="mt-2 text-center text-sm font-bold text-blau" role="status">{estadoSubida}</p>}
      <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-blau px-4 text-sm font-extrabold text-white hover:bg-blau-fosc focus-within:outline-3 focus-within:outline-blau">
          <ImageUp size={18} /> {e.caratula ? 'Cambiar eth cartèl' : 'Pujar cartèl'}
          <input ref={input} type="file" accept="image/*" className="sr-only" data-testid="fichèr-caratula" onChange={ev => void subir(ev.target.files?.[0])} />
        </label>
        {e.caratula && <Boton variante="secundario" aria-label="Trèir eth cartèl" onClick={() => void quitar()}><ImageOff size={18} /></Boton>}
      </div>
      <p className="mt-2 text-xs text-suau">JPEG, PNG o WebP. Se redusís aciu (1200 px, ~300 kB) abans de pujar-lo. {e.caratula ? '' : 'Sense cartèl se ve ua illustracion damb eth color e era icòna.'}</p>
    </div>
  );
}
