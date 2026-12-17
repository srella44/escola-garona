import { pl } from '@garona/reglas-escenarios';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Info, Lock, Zap } from 'lucide-react';
import { useSesion } from '../sesion';
import { Boton, Confirmar } from '../ui';
import { estaDeBaja, nombreAutor, nombresHoy,
  deshacerRelleno, escenario, trimestre, indicadoresDe, puedeEvaluar, siguientePendiente, rellenarBloque, siguienteIndicadorVacio, resumenBloque,
  type Docente, type Nota, type Participacion,
} from '@garona/reglas-escenarios';
import { useDatos } from '../datos';
import { alumnoDe } from './comun';
import { PastillaEsc, varEsc } from './Escenario';
import { Descriptores, Desfer, FilaNotas, VALORES } from './Notas';

const CLAVE_AVANZAR = 'scenaris-avancar-sol';

/** «Avançar sol» se recuerda en este dispositivo (comodidad; si no hay almacenamiento, activado). */
function leerAvanzar() {
  try { return localStorage.getItem(CLAVE_AVANZAR) !== 'non'; } catch { return true; }
}
function guardarAvanzar(v: boolean) {
  try { localStorage.setItem(CLAVE_AVANZAR, v ? 'oc' : 'non'); } catch { /* ignorar */ }
}
const movimientoSuave = () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const coma = (n: number) => n.toFixed(1).replace('.', ',');

/**
 * Rúbrica de un alumno (trimestres 1 y 3), pensada para el móvil: barra de progreso fija, avance automático
 * al siguiente indicador vacío, «Tot eth blòc a 3» (solo los vacíos, con «Desfèr»), bloques completos plegados,
 * descriptores de nivel al mantener una nota y barra de acción fija abajo (no tapa ninguna nota: la página deja
 * sitio debajo). Cada toque se guarda.
 */
export function Rubrica({ p, yo, foco = false, anterior, siguienteAlumno }:
  { p: Participacion; yo: Docente; foco?: boolean; anterior?: (() => void) | null; siguienteAlumno?: (() => void) | null }) {
  const { estado, ejecutar, pendientes } = useDatos();
  const INDICADORES = indicadoresDe(estado, p);
  const BLOQUES = [...new Set(INDICADORES.map(i => i.bloque))];
  const bloqueDe = (indId: string) => INDICADORES.find(i => i.id === indId)?.bloque ?? null;
  const { ruta, reemplazar } = useSesion();
  const esc = escenario(estado, p.escenarioId);
  const [confirmar, setConfirmar] = useState(false);
  const [avanzar, setAvanzar] = useState(leerAvanzar);
  /** Bloque en el que se trabaja: se queda abierto aunque esté completo (para ajustar excepciones). */
  const [bloqueFoco, setBloqueFoco] = useState<string | null>(null);
  /** Bloques completos que el docente ha desplegado a mano. */
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(new Set());
  const [salto, setSalto] = useState<{ id: string; n: number } | null>(null);
  const [niveles, setNiveles] = useState<{ indId: string; nivel: number | null } | null>(null);
  const [deshacer, setDeshacer] = useState<{ bloque: string; puestos: Record<string, Nota> } | null>(null);
  const ultimo = useRef<string | undefined>(undefined);
  const raiz = useRef<HTMLDivElement>(null);

  const cerrada = p.estado === 'Acabada';
  const puede = puedeEvaluar(estado, yo, p);
  const barrat = !!trimestre(estado, p.trimestreId)?.cerrado;
  const bloqueada = cerrada || barrat || !puede || p.estado === 'ABSENT';
  const valorados = INDICADORES.filter(i => p.notas[i.id] !== undefined).length;
  const puntuados = INDICADORES.filter(i => typeof p.notas[i.id] === 'number').length;
  const sinValor = INDICADORES.length - valorados;
  const siguiente = cerrada && puede ? siguientePendiente(estado, yo, p) : null;

  useEffect(() => {
    // Después del «volver arriba» de la navegación (efecto del proveedor, que corre después de este).
    if (!foco) return;
    const t = window.setTimeout(() => raiz.current?.scrollIntoView({ block: 'start', behavior: 'auto' }), 0);
    return () => window.clearTimeout(t);
  }, [foco]);
  useEffect(() => {
    if (!salto) return;
    document.getElementById(`ind-${p.id}-${salto.id}`)?.scrollIntoView({ block: 'center', behavior: movimientoSuave() ? 'smooth' : 'auto' });
  }, [salto, p.id]);

  const guardar = (cambios: Record<string, Nota | null>) => {
    if (Object.keys(cambios).length) void ejecutar({ t: 'notas', partId: p.id, cambios });
  };
  const saltarA = (indId: string | null) => {
    setBloqueFoco(indId ? bloqueDe(indId) : null);
    if (indId) setSalto({ id: indId, n: Date.now() });
  };

  const poner = (indId: string, v: Nota) => {
    const nuevo = p.notas[indId] === undefined;
    const notas = { ...p.notas };
    if (notas[indId] === v) delete notas[indId]; else notas[indId] = v;
    guardar({ [indId]: notas[indId] ?? null });
    ultimo.current = indId;
    // Solo avanza al responder un indicador vacío; corregir uno ya valorado no mueve la pantalla.
    if (nuevo && avanzar) saltarA(siguienteIndicadorVacio(INDICADORES, notas, indId));
    else setBloqueFoco(bloqueDe(indId));
  };
  const rellenar = (bloque: string, v: number) => {
    const puestos = rellenarBloque(INDICADORES, p.notas, bloque, v);
    if (!Object.keys(puestos).length) return;
    guardar(puestos);
    setDeshacer({ bloque, puestos });
    ultimo.current = INDICADORES.filter(i => i.bloque === bloque).at(-1)!.id;
    setBloqueFoco(bloque);
  };
  const desfer = () => {
    if (!deshacer) return;
    guardar(deshacerRelleno(p.notas, deshacer.puestos));
    setDeshacer(null);
  };
  const alternarBloque = (bloque: string, abierto: boolean) => {
    if (abierto && bloque === bloqueFoco) setBloqueFoco(null);
    setAbiertos(a => {
      const n = new Set(a);
      if (abierto) n.delete(bloque); else n.add(bloque);
      return n;
    });
  };
  const cerrar = () => {
    setConfirmar(false);
    void ejecutar({ t: 'barrar', partId: p.id });
    setBloqueFoco(null);
    setDeshacer(null);
  };
  const irSiguiente = (q: Participacion) => {
    const lista = ruta.v === 'ficha' && ruta.lista.includes(q.alumnoId) ? ruta.lista : [q.alumnoId];
    reemplazar({ v: 'ficha', alumnoId: q.alumnoId, lista, trimestreId: q.trimestreId, partId: q.id, turno: q.turno, foco: true });
  };
  const flecha = 'grid size-12 shrink-0 place-items-center rounded-2xl border-2 border-linha bg-superficie text-tinta disabled:opacity-30';

  return (
    <div ref={raiz} className="scroll-mt-32 space-y-2" style={varEsc(esc)}>
      {/* Barra fija bajo la cabecera del alumno: escenario, progreso y salto al siguiente vacío. */}
      <div className="sticky top-[calc(4rem+var(--alto-ficha,3.5rem))] z-20 flex items-center gap-2 rounded-2xl border-2 border-linha bg-superficie px-2 py-1 shadow-sm sm:gap-3 sm:px-3" data-testid="barra-rubrica">
        <PastillaEsc e={esc} mida="sm" tono="fuerte" inclinada="e" />
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-1 text-xs">
            <span className="font-bold text-suau"><b className="text-sm font-black text-tinta">{valorados}/{INDICADORES.length}</b> indicadors</span>
            {(bloqueada || !sinValor) && (
              <span className={`font-extrabold ${bloqueada ? 'text-suau' : 'text-ok'}`}>
                {bloqueada ? (barrat ? 'Trimèstre barrat' : cerrada ? 'Acabada' : 'Consulta e avaloracions') : 'Complèt'}
              </span>
            )}
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-linha" role="progressbar" aria-label="Indicadors" aria-valuemin={0} aria-valuemax={INDICADORES.length} aria-valuenow={valorados}>
            <div className="esc-barra h-full rounded-full transition-all" style={{ width: `${INDICADORES.length ? (valorados / INDICADORES.length) * 100 : 0}%` }} />
          </div>
        </div>
        {!bloqueada && sinValor > 0 && (
          <button type="button" className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-blau-suau px-2 text-[13px] font-black text-blau hover:brightness-95 sm:px-3" aria-label="Pròxim indicador pendent" onClick={() => saltarA(siguienteIndicadorVacio(INDICADORES, p.notas, ultimo.current))}>
            <ArrowDown size={16} aria-hidden /> Pròxim<span className="hidden sm:inline">pendent</span>
          </button>
        )}
      </div>
      {!bloqueada && (
        <div className="flex items-center justify-between gap-2 px-1 text-xs text-suau">
          <span>
            <span className="hidden sm:inline">Un toc avalore, un aute desmèrque. </span>
            <span className="inline-flex items-center gap-1 font-bold" aria-live="polite">
              {pendientes ? 'Sauvant…' : <><CheckCircle2 size={14} className="text-ok" aria-hidden /> Se sauve sol.</>}
            </span>
          </span>
          <button type="button" role="switch" aria-checked={avanzar}
            onClick={() => { setAvanzar(!avanzar); guardarAvanzar(!avanzar); }}
            className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-1 font-bold text-tinta">
            Avançar sol
            <span aria-hidden className={`relative h-6 w-10 shrink-0 rounded-full transition ${avanzar ? 'bg-ok-viu' : 'bg-[#ddd3c0]'}`}>
              <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${avanzar ? 'left-[18px]' : 'left-0.5'}`} />
            </span>
          </button>
        </div>
      )}
      {!puede && (
        <p className="flex items-center gap-2 rounded-3xl border-2 border-linha bg-superficie p-3 text-sm text-suau">
          <Lock size={16} className="shrink-0" /> {estaDeBaja(estado, yo.id) && p.responsables.includes(yo.id)
            ? `Ès de baixa temporau: ara avalore ${nombresHoy(estado, p.responsables)}.`
            : 'Consulta e avaloracions: avaloren es responsables d’aguest scenari.'}
        </p>
      )}
      {p.autorId && (p.sustituyeA || p.autorId !== yo.id) && (
        <p className="px-1 text-xs font-semibold text-suau" data-testid="autoria">Avalorat per {nombreAutor(estado, p.autorId, p.sustituyeA)}</p>
      )}

      {BLOQUES.map(bloque => {
        const inds = INDICADORES.filter(i => i.bloque === bloque);
        const r = resumenBloque(INDICADORES, p.notas, bloque);
        const completo = r.hechos === r.total;
        const abierto = !completo || bloque === bloqueFoco || abiertos.has(bloque);
        const resumen = `${r.hechos}/${r.total}${r.media !== null ? ` · mèdia ${coma(r.media)}` : ''}`;
        const titulo = (
          <>
            <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <span className="esc-tinta text-[11px] font-black tracking-wider uppercase">{inds[0].areaTitulo}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-extrabold ${completo ? 'bg-ok-suau text-ok' : 'bg-fons text-suau'}`}>{resumen}</span>
            </span>
            <span className="mt-0.5 block text-[15px] leading-snug font-black">{bloque} · {inds[0].bloqueTitulo}</span>
          </>
        );
        return (
          <section key={bloque} className="overflow-hidden rounded-3xl border-2 border-linha bg-superficie">
            {completo ? (
              <button type="button" aria-expanded={abierto} onClick={() => alternarBloque(bloque, abierto)}
                className={`flex w-full items-center gap-2 px-4 pt-3 pb-2.5 text-left ${abierto ? 'border-b-2 border-linha' : ''}`}>
                <span className="min-w-0 flex-1">{titulo}</span>
                {abierto ? <ChevronDown size={18} className="shrink-0 text-suau" /> : <ChevronRight size={18} className="shrink-0 text-suau" />}
              </button>
            ) : (
              <div className="border-b-2 border-linha bg-fons/60 px-2.5 py-2 sm:px-4">
                {titulo}
                {!bloqueada && (
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 sm:justify-start sm:gap-3" role="group" aria-label={`Tot eth blòc ${bloque}`}>
                    <span className="min-w-0 flex-1 text-xs leading-tight font-extrabold text-suau sm:flex-none">
                      <Zap className="mr-1 hidden min-[390px]:inline-block" size={14} aria-hidden />
                      Tot eth blòc<span className="block text-[11px] font-semibold">{pl(r.total - r.hechos, 'vuet', 'vuets')}</span>
                    </span>
                    <div className="flex gap-1 sm:gap-2">
                      {VALORES.map(n => (
                        <button key={n} type="button" onClick={() => rellenar(bloque, n)} aria-label={`Tot eth blòc ${bloque}: ${n}`}
                          className="grid size-11 place-items-center rounded-full border-2 border-linha bg-superficie text-sm font-black text-blau hover:border-blau/40 hover:bg-blau-suau">{n}</button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {abierto && (
              <ul className="divide-y-2 divide-linha/70">
                {inds.map(ind => {
                  const v = p.notas[ind.id];
                  const verNiveles = niveles?.indId === ind.id;
                  return (
                    <li key={ind.id} id={`ind-${p.id}-${ind.id}`} className="scroll-mb-28 px-2.5 py-2.5 min-[375px]:px-3 sm:px-4 sm:py-3">
                      <div className="mb-1.5 flex items-start gap-1.5">
                        <p className="flex-1 text-[15px] font-semibold"><span className="esc-tinta font-black">{ind.codigo}.</span> {ind.texto}</p>
                        {ind.descriptores && (
                          <button type="button" aria-label={`Nivèus der indicador ${ind.codigo}`} aria-expanded={verNiveles}
                            onClick={() => setNiveles(verNiveles ? null : { indId: ind.id, nivel: null })}
                            className="-mt-1.5 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-suau hover:bg-fons"><Info size={18} /></button>
                        )}
                      </div>
                      <FilaNotas forma="gran" etiqueta={`Indicador ${ind.codigo}`} valor={v} disabled={bloqueada} onPoner={x => poner(ind.id, x)}
                        descriptores={ind.descriptores} onDescriptor={nivel => setNiveles({ indId: ind.id, nivel })} />
                      {verNiveles && <div className="mt-2"><Descriptores ind={ind} nivel={niveles?.nivel} onCerrar={() => setNiveles(null)} /></div>}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}

      {/* Barra de acción fija abajo (la barra de navegación se esconde en la ficha): no tapa notas, la página deja sitio. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-linha bg-superficie/95 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:left-72" data-testid="barra-accion">
        <div className="mx-auto flex max-w-3xl items-center gap-2">
          {anterior !== undefined && <button type="button" aria-label="Alumne anterior" className={flecha} disabled={!anterior} onClick={() => anterior?.()}><ChevronLeft size={20} /></button>}
          {barrat ? (
            <p className="flex min-w-0 flex-1 items-center justify-center gap-1.5 px-1 text-center text-sm font-bold text-barrat"><Lock size={15} className="shrink-0" /> Trimèstre barrat · sonque consulta.</p>
          ) : puede && !cerrada && p.estado !== 'ABSENT' ? (
            <Boton variante="accio" className="min-h-12 flex-1 text-base" disabled={!puntuados} onClick={() => (sinValor ? setConfirmar(true) : cerrar())}>
              <CheckCircle2 size={18} /> Barrar avaloracion
            </Boton>
          ) : cerrada && puede && siguiente ? (
            <Boton variante="accio" className="min-h-12 min-w-0 flex-1" onClick={() => irSiguiente(siguiente)}>
              <span className="leading-tight [overflow-wrap:anywhere]">Següent pendent · {alumnoDe(estado, siguiente.alumnoId).nombre}</span> <ChevronRight size={18} className="shrink-0" />
            </Boton>
          ) : (
            <p className="min-w-0 flex-1 px-1 text-center text-sm font-bold text-suau">
              {cerrada ? (puede ? 'Cap d’alumne pendent ena tua lista.' : 'Avaloracion acabada.') : p.estado === 'ABSENT' ? 'Absència mercada.' : 'Sonque consulta.'}
            </p>
          )}
          {siguienteAlumno !== undefined && <button type="button" aria-label="Alumne següent" className={flecha} disabled={!siguienteAlumno} onClick={() => siguienteAlumno?.()}><ChevronRight size={20} /></button>}
        </div>
      </div>
      {cerrada && !barrat && (
        <div className="space-y-1 rounded-3xl border-2 border-ok/25 bg-ok-suau p-3 text-sm text-ok">
          <p><b>Avaloracion acabada.</b> Sonque era direccion la pòt tornar a dubrir.</p>
          {puede && !siguiente && <p className="font-bold">Non te demore cap alumne pendent en aguest trimèstre.</p>}
        </div>
      )}
      {deshacer && (
        <Desfer texto={`Blòc ${deshacer.bloque}: ${pl(Object.keys(deshacer.puestos).length, 'indicador', 'indicadors')} a ${Object.values(deshacer.puestos)[0]}.`}
          onDesfer={desfer} onFin={() => setDeshacer(null)} />
      )}
      {confirmar && (
        <Confirmar titulo="Rubrica incompleta" textoOk="Barrar parièr" onOk={cerrar} onCerrar={() => setConfirmar(false)}>
          <p>As avalorat <b>{puntuados} de {INDICADORES.length}</b> indicadors.</p>
          <p className="mt-2 text-suau">{sinValor === 1 ? 'Er indicador sense valor se mercarà coma «Non avalorat» e non comptarà ena mèdia.' : `Es ${sinValor} indicadors sense valor se mercaràn coma «Non avalorat» e non comptaràn ena mèdia.`} Un còp barrada, sonque era direccion la pòt tornar a dubrir.</p>
        </Confirmar>
      )}
    </div>
  );
}
