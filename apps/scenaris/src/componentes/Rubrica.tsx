import { useEffect, useRef, useState } from 'react';
import { ArrowDown, Check, CheckCircle2, ChevronDown, ChevronRight, Lock } from 'lucide-react';
import { useSesion } from '../sesion';
import { Boton, Confirmar, Progreso, Tarjeta } from '../ui';
import {
  escenario, indicadoresDe, puedeEvaluar, siguientePendiente, rellenarBloque, siguienteIndicadorVacio, resumenBloque, type Docente, type Nota, type Participacion,
} from '@garona/reglas-escenarios';
import { useDatos } from '../datos';
import { alumnoDe } from './comun';

const VALORES = [1, 2, 3, 4] as const;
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
 * Rúbrica de los trimestres 1 y 3, pensada para el móvil: barra de progreso fija,
 * avance automático al siguiente indicador vacío, relleno rápido por bloque
 * (solo los vacíos), bloques completos plegados y salto al siguiente alumno pendiente.
 * Cada toque se guarda.
 */
export function Rubrica({ p, yo, foco = false }: { p: Participacion; yo: Docente; foco?: boolean }) {
  const { estado, ejecutar, pendientes } = useDatos();
  const INDICADORES = indicadoresDe(estado, p);
  const BLOQUES = [...new Set(INDICADORES.map(i => i.bloque))];
  const bloqueDe = (indId: string) => INDICADORES.find(i => i.id === indId)?.bloque ?? null;
  const { ruta, reemplazar } = useSesion();
  const [confirmar, setConfirmar] = useState(false);
  /** Recién cerrada aquí: el salto al siguiente alumno queda fijo abajo, donde estaba «Barrar». */
  const [recienCerrada, setRecienCerrada] = useState(false);
  const [avanzar, setAvanzar] = useState(leerAvanzar);
  /** Bloque en el que se trabaja: se queda abierto aunque esté completo (para ajustar excepciones). */
  const [bloqueFoco, setBloqueFoco] = useState<string | null>(null);
  /** Bloques completos que el docente ha desplegado a mano. */
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(new Set());
  const [salto, setSalto] = useState<{ id: string; n: number } | null>(null);
  const ultimo = useRef<string | undefined>(undefined);
  const raiz = useRef<HTMLDivElement>(null);

  const cerrada = p.estado === 'Acabada';
  const puede = puedeEvaluar(yo, p);
  const bloqueada = cerrada || !puede || p.estado === 'ABSENT';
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

  const poner = (indId: string, v: number | 'NO') => {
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
    guardar(rellenarBloque(INDICADORES, p.notas, bloque, v));
    ultimo.current = INDICADORES.filter(i => i.bloque === bloque).at(-1)!.id;
    setBloqueFoco(bloque);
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
    void ejecutar({ t: 'barrar', partId: p.id }).then(r => { if (r.ok) setRecienCerrada(true); });
    setBloqueFoco(null);
    // Sin aviso flotante: la tarjeta verde fija lo confirma y no tapa «Següent alumne pendent».
  };
  const irSiguiente = (q: Participacion) => {
    const lista = ruta.v === 'ficha' && ruta.lista.includes(q.alumnoId) ? ruta.lista : [q.alumnoId];
    reemplazar({ v: 'ficha', alumnoId: q.alumnoId, lista, trimestreId: q.trimestreId, partId: q.id, turno: q.turno, foco: true });
  };

  return (
    <div ref={raiz} className="scroll-mt-32 space-y-3">
      {/* Barra fija bajo la cabecera del alumno: progreso, salto al siguiente vacío y avance automático. */}
      <div className="sticky top-[7.5rem] z-20 rounded-2xl bg-superficie/95 px-3 py-2 shadow-md ring-1 ring-linha backdrop-blur" data-testid="barra-rubrica">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
              <span><b className="text-base">{valorados}/{INDICADORES.length}</b> <span className="text-suau">indicadors</span></span>
              <span className={`font-semibold ${bloqueada ? 'text-suau' : sinValor ? 'text-avis' : 'text-ok'}`}>
                {bloqueada ? (cerrada ? 'Acabada' : 'Consulta e avaloracions') : sinValor ? `${sinValor} pendents` : 'Complèt'}
              </span>
            </div>
            <Progreso valor={valorados} max={INDICADORES.length} />
          </div>
          {!bloqueada && sinValor > 0 && (
            <Boton className="shrink-0 px-3" aria-label="Pròxim indicador pendent" onClick={() => saltarA(siguienteIndicadorVacio(INDICADORES, p.notas, ultimo.current))}>
              <ArrowDown size={16} /> <span className="hidden sm:inline">Pròxim pendent</span><span className="sm:hidden">Pròxim</span>
            </Boton>
          )}
        </div>
      </div>
      {!bloqueada && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 px-1 text-xs text-suau">
          <span>Un toc avalore, un aute desmèrque. <span aria-live="polite">{pendientes ? <b>Sauvant…</b> : 'Se sauve sol.'}</span></span>
          <button type="button" role="switch" aria-checked={avanzar}
            onClick={() => { setAvanzar(!avanzar); guardarAvanzar(!avanzar); }}
            className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-1 font-semibold text-tinta">
            Avançar sol
            <span aria-hidden className={`relative h-6 w-10 shrink-0 rounded-full transition ${avanzar ? 'bg-ok' : 'bg-linha'}`}>
              <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${avanzar ? 'left-[18px]' : 'left-0.5'}`} />
            </span>
          </button>
        </div>
      )}
      {!puede && (
        <p className="flex items-center gap-2 rounded-xl bg-superficie p-3 text-sm text-suau ring-1 ring-linha">
          <Lock size={16} className="shrink-0" /> Consulta e avaloracions: avaloren es responsables d’aguest scenari.
        </p>
      )}

      {BLOQUES.map(bloque => {
        const inds = INDICADORES.filter(i => i.bloque === bloque);
        const r = resumenBloque(INDICADORES, p.notas, bloque);
        const completo = r.hechos === r.total;
        const abierto = !completo || bloque === bloqueFoco || abiertos.has(bloque);
        const resumen = `${r.hechos}/${r.total}${r.media !== null ? ` · mèdia ${coma(r.media)}` : ''}`;
        const titulo = (
          <>
            <span className="block text-[11px] font-bold tracking-wider text-suau uppercase">{inds[0].areaTitulo}</span>
            <span className="block text-sm font-extrabold uppercase">{bloque} · {inds[0].bloqueTitulo}</span>
            <span className={`mt-1 inline-block rounded-md px-2 py-0.5 text-xs font-bold ${completo ? 'bg-ok-suau text-ok' : 'bg-fons text-suau'}`}>{resumen}</span>
          </>
        );
        return (
          <Tarjeta key={bloque} className="p-0">
            {completo ? (
              <button type="button" aria-expanded={abierto} onClick={() => alternarBloque(bloque, abierto)}
                className={`flex w-full items-center gap-2 px-4 pt-3 pb-2.5 text-left ${abierto ? 'border-b border-linha' : ''}`}>
                <span className="min-w-0 flex-1">{titulo}</span>
                {abierto ? <ChevronDown size={18} className="shrink-0 text-suau" /> : <ChevronRight size={18} className="shrink-0 text-suau" />}
              </button>
            ) : (
              <div className="border-b border-linha px-4 pt-3 pb-2.5">
                {titulo}
                {!bloqueada && (
                  <div className="mt-2 flex items-center gap-1.5" role="group" aria-label={`Tot eth blòc ${bloque}`}>
                    <span className="mr-1 text-xs font-semibold text-suau">Tot eth blòc<span className="sr-only sm:not-sr-only"> (sonque es vuets)</span>:</span>
                    {VALORES.map(n => (
                      <button key={n} type="button" onClick={() => rellenar(bloque, n)} aria-label={`Tot eth blòc ${bloque}: ${n}`}
                        className="grid h-11 w-11 place-items-center rounded-lg bg-petroli/10 text-sm font-bold text-petroli hover:bg-petroli/20">{n}</button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {abierto && (
              <ul className="divide-y divide-linha/70">
                {inds.map(ind => {
                  const v = p.notas[ind.id];
                  return (
                    <li key={ind.id} id={`ind-${p.id}-${ind.id}`} className="px-4 py-3">
                      <p className="mb-2 text-sm font-medium"><span className="font-bold">{ind.codigo}.</span> {ind.texto}</p>
                      <div className="grid grid-cols-[repeat(4,minmax(0,1fr))_auto] gap-2 sm:max-w-md" role="group" aria-label={`Indicador ${ind.codigo}`}>
                        {VALORES.map(n => (
                          <button key={n} type="button" disabled={bloqueada} aria-pressed={v === n} onClick={() => poner(ind.id, n)}
                            className={`relative grid h-14 place-items-center rounded-xl text-lg font-extrabold transition disabled:cursor-default ${v === n ? 'bg-petroli text-white shadow-md ring-2 ring-petroli' : 'bg-superficie ring-1 ring-linha enabled:hover:bg-fons'} ${v !== undefined && v !== n ? 'text-suau' : ''} ${bloqueada && v !== n ? 'opacity-50' : ''}`}>
                            {n}{v === n && <Check size={13} strokeWidth={3} className="absolute top-1 right-1" />}
                          </button>
                        ))}
                        <button type="button" disabled={bloqueada} aria-pressed={v === 'NO'} onClick={() => poner(ind.id, 'NO')}
                          className={`h-14 rounded-xl px-2 text-[11px] leading-tight font-bold disabled:cursor-default ${v === 'NO' ? 'bg-suau text-white ring-2 ring-suau' : 'bg-superficie text-suau ring-1 ring-linha enabled:hover:bg-fons'} ${bloqueada && v !== 'NO' ? 'opacity-50' : ''}`}>
                          Non<br />avalorat
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Tarjeta>
        );
      })}

      {puede && !cerrada && p.estado !== 'ABSENT' && (
        <div className="sticky bottom-[5.25rem] z-10 flex justify-end lg:bottom-3">
          <Boton className="shadow-lg" disabled={!puntuados} onClick={() => (sinValor ? setConfirmar(true) : cerrar())}>
            <CheckCircle2 size={16} /> Barrar avaloracion
          </Boton>
        </div>
      )}
      {cerrada && (
        <div className={`${recienCerrada ? 'sticky bottom-[5.25rem] z-10 shadow-lg lg:bottom-3' : ''} space-y-2 rounded-2xl bg-ok-suau p-3 text-sm text-ok ring-1 ring-ok/20`}>
          <p><b>Avaloracion acabada.</b> Sonque era direccion la pòt tornar a dubrir.</p>
          {puede && (siguiente ? (
            <Boton className="w-full" onClick={() => irSiguiente(siguiente)}>
              Següent alumne pendent · {alumnoDe(estado, siguiente.alumnoId).nombre} · {escenario(estado, siguiente.escenarioId)?.nombre} <ChevronRight size={16} />
            </Boton>
          ) : <p className="font-semibold">Non te demore cap alumne pendent en aguest trimèstre.</p>)}
        </div>
      )}
      {confirmar && (
        <Confirmar titulo="Rubrica incompleta" textoOk="Barrar parièr" onOk={cerrar} onCerrar={() => setConfirmar(false)}>
          <p>As avalorat <b>{puntuados} de {INDICADORES.length}</b> indicadors.</p>
          <p className="mt-2 text-suau">Es {sinValor} indicadors sense valor se mercaràn coma «Non avalorat» e non comptaràn ena mèdia. Un còp barrada, sonque era direccion la pòt tornar a dubrir.</p>
        </Confirmar>
      )}
    </div>
  );
}
