import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Lock, Plus, ShieldAlert, Trash2, UserX, Zap } from 'lucide-react';
import { CUPO } from '@garona/reglas-escenarios';
import { useSesion } from '../sesion';
import {
  alumnosDeClase, nombresResponsables, trimestreDe, clasesConAlumnos,
} from '../componentes/comun';
import { Boton, Chips, Etiqueta, Interruptor, Modal, Ocupacion, Progreso, Segmentado, Vacio } from '../ui';
import { escenario, esDireccion, eleccionDe, participacionDe, ocupadas, realizado, tieneDatos, type Eleccion, type TurnoEleccion } from '@garona/reglas-escenarios';
import { useDatos } from '../datos';

/*
 * Registro de elecciones (tutor o dirección). Respecto a Zite:
 * - escritorio: matriz alumnos × turnos del trimestre; cada celda abre la hoja de ese alumno y turno;
 * - móvil: lista compacta del turno y una hoja «un alumno cada vez» que guarda con un toque y pasa
 *   sola al siguiente sin elección (el «Registre rapid» es el flujo normal, no un modo aparte);
 * - plazas por escenario y turno en una matriz pequeña, no en una lista plegada;
 * - excepciones (4.ª plaza, plaza de dirección) y suprimir dentro de la misma hoja, sin ventanas encima de ventanas.
 */

type Hoja = { alumnoId: string; turnoId: string };
type Paso = { tipo: 'elegir' } | { tipo: 'excepcion'; escenarioId: string } | { tipo: 'suprimir' };
type Filtro = 'toti' | 'sense' | 'enlacos';

export function VistaElecciones({ claseInicial, turnoInicial }: { claseInicial?: string; turnoInicial?: string }) {
  const { estado, ejecutar, avisar, yo } = useDatos();
  const { verAlumnat } = useSesion();
  const esAdmin = esDireccion(yo);
  const misClases = esAdmin ? clasesConAlumnos(estado) : clasesConAlumnos(estado).filter(c => c.tutorId === yo.id);
  const [claseId, setClaseId] = useState(misClases.find(c => c.id === claseInicial)?.id ?? misClases[0]?.id ?? '');
  // Turno por defecto: el indicado, o el primero en el que a algún alumno de la clase le falta la elección.
  const [turnoId, setTurnoId] = useState(() => {
    if (turnoInicial && estado.turnos.some(t => t.id === turnoInicial)) return turnoInicial;
    const deClase = alumnosDeClase(estado, misClases.find(c => c.id === claseInicial)?.id ?? misClases[0]?.id ?? '');
    return (estado.turnos.find(t => deClase.some(a => !eleccionDe(estado, a.id, t.trimestreId, t.numero))) ?? estado.turnos.at(-1))?.id ?? '';
  });
  const [hoja, setHojaEstado] = useState<Hoja | null>(null);
  // La hoja abierta ahora (si se cierra mientras se guarda, no se vuelve a abrir sola).
  const hojaRef = useRef<Hoja | null>(null);
  const setHoja = (h: Hoja | null) => { hojaRef.current = h; setHojaEstado(h); };
  const [paso, setPaso] = useState<Paso>({ tipo: 'elegir' });
  const [motivo, setMotivo] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('toti');

  if (!misClases.length) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-extrabold">Eleccions</h1>
        <Vacio>Non ès tutor de cap de classa. Es eleccions les enregistre eth tutor o era direccion.</Vacio>
      </div>
    );
  }

  const clase = clasesConAlumnos(estado).find(c => c.id === claseId)!;
  const alumnos = alumnosDeClase(estado, claseId);
  const turno = estado.turnos.find(t => t.id === turnoId) ?? estado.turnos[0];
  const tri = trimestreDe(estado, turno.trimestreId);
  const turnosTri = estado.turnos.filter(t => t.trimestreId === turno.trimestreId).sort((a, b) => a.numero - b.numero);
  const trimestresConTurnos = estado.trimestres.filter(t => estado.turnos.some(x => x.trimestreId === t.id));

  const celda = (alumnoId: string, t: TurnoEleccion) => {
    const el = eleccionDe(estado, alumnoId, t.trimestreId, t.numero);
    const part = participacionDe(estado, alumnoId, t.trimestreId, t.numero);
    return { el, part, protegida: !!part && tieneDatos(estado, part) };
  };
  const sinEleccion = (t: TurnoEleccion) => alumnos.filter(a => !eleccionDe(estado, a.id, t.trimestreId, t.numero));
  const pendientesTurno = sinEleccion(turno);
  const ocup = (escId: string, t: TurnoEleccion = turno) => ocupadas(estado, claseId, escId, t.trimestreId, t.numero);

  const abrir = (alumnoId: string, t: TurnoEleccion) => { setTurnoId(t.id); setHoja({ alumnoId, turnoId: t.id }); setPaso({ tipo: 'elegir' }); setMotivo(''); };
  const cerrar = () => { setHoja(null); setPaso({ tipo: 'elegir' }); };
  /** Tras guardar: siguiente alumno sin elección en ese turno (después del actual, dando la vuelta) o cerrar. */
  const avanzar = (s: typeof estado, alumnoId: string, t: TurnoEleccion) => {
    const i = alumnos.findIndex(a => a.id === alumnoId);
    const orden = [...alumnos.slice(i + 1), ...alumnos.slice(0, i)];
    const sig = orden.find(a => !eleccionDe(s, a.id, t.trimestreId, t.numero));
    if (sig) { setHoja({ alumnoId: sig.id, turnoId: t.id }); setPaso({ tipo: 'elegir' }); setMotivo(''); } else cerrar();
  };

  const guardar = async (alumnoId: string, t: TurnoEleccion, escenarioId: string, excepcional = false, m?: string) => {
    const corrigiendo = !!eleccionDe(estado, alumnoId, t.trimestreId, t.numero);
    const r = await ejecutar({ t: 'elegir', alumnoId, escenarioId, trimestreId: t.trimestreId, turno: t.numero, excepcional, motivo: m }, { silencio: true });
    if (!r.ok) {
      // Cupo lleno: se ofrece la excepción que corresponde al rol, en la misma hoja.
      if (!excepcional && r.mensaje.startsWith('COMPLÈT')) { setMotivo(''); setPaso({ tipo: 'excepcion', escenarioId }); return; }
      return avisar('error', r.mensaje);
    }
    const tipo = eleccionDe(r.estado, alumnoId, t.trimestreId, t.numero)?.plaza;
    avisar('ok', tipo === 'cuarta' ? '4a plaça autorizada.' : tipo === 'administracion' ? 'Plaça excepcionau enregistrada.'
      : `${escenario(estado, escenarioId)?.nombre} · enregistrat.`);
    if (hojaRef.current?.alumnoId !== alumnoId) return;
    if (corrigiendo) cerrar(); else avanzar(r.estado, alumnoId, t);
  };
  const absent = async (alumnoId: string, t: TurnoEleccion) => {
    const r = await ejecutar({ t: 'absent', alumnoId, trimestreId: t.trimestreId, turno: t.numero });
    if (!r.ok) return;
    avisar('ok', 'Torn mercat coma non realizat (ABSENT).');
    if (hojaRef.current?.alumnoId === alumnoId) avanzar(r.estado, alumnoId, t);
  };
  const suprimir = async (alumnoId: string, t: TurnoEleccion, desmarcar = false) => {
    const r = await ejecutar({ t: 'suprimir', alumnoId, trimestreId: t.trimestreId, turno: t.numero });
    if (!r.ok) return;
    setPaso({ tipo: 'elegir' });
    avisar('ok', desmarcar ? 'ABSENT desmercat.' : 'Eleccion suprimida: plaça liurada.');
  };
  const alternarTurno = async () => {
    const abrir = !turno.abierto;
    const r = await ejecutar({ t: 'webTurno', turnoId: turno.id, abierto: abrir });
    if (r.ok) avisar('ok', abrir ? 'Torn dubèrt entar alumnat: era web der alumnat ja lo mòstre.' : 'Torn barrat entar alumnat.');
  };

  const filas = alumnos.map(a => ({ a, ...celda(a.id, turno) }));
  const pasa = (f: Filtro, x: (typeof filas)[number]) => f === 'sense' ? !x.el : f === 'enlacos' ? x.el?.estado === 'Enregistrada' : true;
  const nEnlaces = filas.filter(x => pasa('enlacos', x)).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold">Eleccions</h1>
          <p className="text-sm text-suau">Er alumnat ditz eth scenari e tu l’enregistres: un toc per alumne.</p>
        </div>
        {esAdmin && (
          <Boton variante="secundario" onClick={verAlumnat}>Web der alumnat <ExternalLink size={15} /></Boton>
        )}
      </div>

      {misClases.length > 1 && (
        <Chips valor={claseId} onCambio={setClaseId} opciones={misClases.map(c => ({ v: c.id, t: c.nombre }))} />
      )}
      <Segmentado etiqueta="Trimèstre" valor={turno.trimestreId}
        onCambio={id => setTurnoId(estado.turnos.filter(t => t.trimestreId === id).sort((a, b) => a.numero - b.numero)[0].id)}
        opciones={estado.trimestres.map(t => ({ v: t.id, t: t.nombre.replace(' trimèstre', ' trim.'), disabled: !trimestresConTurnos.includes(t) }))} />

      {/* Turnos del trimestre: pestañas con el recuento de la clase. */}
      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="group" aria-label="Torn">
        {turnosTri.map(t => {
          const hechos = alumnos.length - sinEleccion(t).length;
          const act = t.id === turno.id;
          return (
            <button key={t.id} type="button" aria-pressed={act} onClick={() => setTurnoId(t.id)}
              className={`flex min-h-12 flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-3 text-sm font-semibold ring-1 ${act ? 'bg-petroli text-white ring-petroli' : 'bg-superficie ring-linha hover:bg-fons'}`}>
              {t.abierto && <span className="size-2 rounded-full bg-corau" title="Dubèrt entar alumnat" />}
              {t.nombre}
              <span className={`rounded-md px-1.5 text-xs ${act ? 'bg-white/20' : hechos === alumnos.length ? 'bg-ok-suau text-ok' : 'bg-avis-suau text-avis'}`}>{hechos}/{alumnos.length}</span>
            </button>
          );
        })}
      </div>

      {/* Resumen del turno y acción principal. */}
      <div className="rounded-2xl bg-superficie p-3 shadow-sm ring-1 ring-linha">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-bold">{clase.nombre} · {turno.nombre} · {tri.nombre}</p>
            <div className="mt-1.5"><Progreso valor={alumnos.length - pendientesTurno.length} max={alumnos.length} /></div>
          </div>
          {pendientesTurno.length > 0 ? (
            <Boton className="w-full sm:w-auto" onClick={() => abrir(pendientesTurno[0].id, turno)}>
              <Zap size={16} /> Enregistrar {pendientesTurno.length} pendents
            </Boton>
          ) : <Etiqueta tono="ok">Tota era classa a scenari</Etiqueta>}
        </div>
        {esAdmin ? (
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-linha pt-2">
            <span className="text-sm"><b>Web der alumnat</b> <span className="text-suau">· {turno.abierto ? 'aguest torn ei dubèrt' : 'barrada'}</span></span>
            <Interruptor activo={turno.abierto} etiqueta="Torn dubèrt entar alumnat" onCambio={alternarTurno} />
          </div>
        ) : turno.abierto && <p className="mt-2 text-xs text-suau">Era direccion a dubèrt aguest torn ena web der alumnat: es eleccions des alumnes apareishen soletes.</p>}
      </div>

      {/* Móvil: lista del turno. */}
      <div className="space-y-2 lg:hidden">
        <Chips valor={filtro} onCambio={setFiltro} opciones={[
          { v: 'toti', t: 'Toti', n: filas.length }, { v: 'sense', t: 'Sense scenari', n: pendientesTurno.length },
          ...(nEnlaces ? [{ v: 'enlacos' as const, t: 'Enlaç pendent', n: nEnlaces }] : []),
        ]} />
        <ul className="divide-y divide-linha overflow-hidden rounded-2xl bg-superficie shadow-sm ring-1 ring-linha">
          {filas.filter(x => pasa(filtro, x)).map(x => (
            <li key={x.a.id}>
              <button type="button" onClick={() => abrir(x.a.id, turno)} className="flex min-h-14 w-full items-center gap-3 px-3 py-1.5 text-left hover:bg-fons/60">
                <span className="min-w-0 flex-1 truncate font-semibold">{x.a.nombre}</span>
                <CeldaEleccion el={x.el} protegida={x.protegida} />
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* Escritorio: matriz alumnos × turnos del trimestre. */}
      <div className="hidden overflow-hidden rounded-2xl bg-superficie shadow-sm ring-1 ring-linha lg:block">
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="border-b border-linha text-left text-xs text-suau">
              <th className="w-48 px-3 py-2">Alumne</th>
              {turnosTri.map(t => (
                <th key={t.id} className={`px-2 py-2 ${t.id === turno.id ? 'bg-petroli/5 text-petroli' : ''}`}>
                  <button type="button" onClick={() => setTurnoId(t.id)} className="min-h-11 font-bold">{t.nombre} · {alumnos.length - sinEleccion(t).length}/{alumnos.length}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {alumnos.map(a => (
              <tr key={a.id} className="border-b border-linha/60 last:border-0">
                <td className="truncate px-3 py-1 font-semibold">{a.nombre}</td>
                {turnosTri.map(t => {
                  const c = celda(a.id, t);
                  return (
                    <td key={t.id} className={`px-1 py-1 ${t.id === turno.id ? 'bg-petroli/5' : ''}`}>
                      <button type="button" onClick={() => abrir(a.id, t)} aria-label={`${a.nombre} · ${t.nombre}`}
                        className="flex min-h-11 w-full items-center rounded-xl px-2 text-left hover:bg-fons hover:ring-1 hover:ring-petroli/30">
                        <CeldaEleccion el={c.el} protegida={c.protegida} ancho />
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Plazas de la clase: escenarios × turnos. */}
      <details className="group rounded-2xl bg-superficie shadow-sm ring-1 ring-linha" open>
        <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 px-4 text-sm font-bold">
          Places de {clase.nombre} · màxim {CUPO} per scenari e torn
          <ChevronRight size={16} className="text-suau transition group-open:rotate-90" />
        </summary>
        <div className="overflow-x-auto border-t border-linha">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-suau">
              <th className="px-3 py-1.5">Scenari</th>
              {turnosTri.map(t => <th key={t.id} className={`px-2 py-1.5 text-center ${t.id === turno.id ? 'text-petroli' : ''}`}>T{t.numero}</th>)}
            </tr></thead>
            <tbody>
              {estado.escenarios.map(e => (
                <tr key={e.id} className="border-t border-linha/60">
                  <td className="truncate px-3 py-1.5"><span aria-hidden>{e.emoji}</span> {e.nombre}</td>
                  {turnosTri.map(t => {
                    const n = ocup(e.id, t);
                    return (
                      <td key={t.id} className="px-1 py-1.5 text-center">
                        <span className={`inline-block min-w-10 rounded-md px-1.5 text-xs font-bold ${n > CUPO ? 'bg-avis-suau text-avis' : n === CUPO ? 'bg-error-suau text-error' : n ? 'bg-fons text-tinta' : 'text-suau/60'}`}>
                          {n}/{CUPO}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      {hoja && (() => {
        const t = estado.turnos.find(x => x.id === hoja.turnoId)!;
        const a = alumnos.find(x => x.id === hoja.alumnoId)!;
        const i = alumnos.indexOf(a);
        const { el, part, protegida } = celda(a.id, t);
        const ir = (d: number) => { setHoja({ alumnoId: alumnos[i + d].id, turnoId: t.id }); setPaso({ tipo: 'elegir' }); };
        const nExc = paso.tipo === 'excepcion' ? ocup(paso.escenarioId, t) : 0;
        const quedan = sinEleccion(t).length;
        return (
          <Modal titulo={`${t.nombre} · ${trimestreDe(estado, t.trimestreId).nombre}`} onCerrar={cerrar}>
            <div className="mb-3 flex items-center gap-2">
              <button type="button" aria-label="Alumne anterior" disabled={i === 0} onClick={() => ir(-1)}
                className="grid size-11 shrink-0 place-items-center rounded-xl ring-1 ring-linha disabled:opacity-30"><ChevronLeft size={20} /></button>
              <div className="min-w-0 flex-1 text-center">
                <p className="truncate text-xl font-extrabold">{a.nombre}</p>
                <p className="text-xs text-suau">{i + 1}/{alumnos.length} · {clase.nombre} · {quedan ? `ne queden ${quedan} sense scenari` : 'toti damb scenari'}</p>
              </div>
              <button type="button" aria-label="Alumne següent" disabled={i === alumnos.length - 1} onClick={() => ir(1)}
                className="grid size-11 shrink-0 place-items-center rounded-xl ring-1 ring-linha disabled:opacity-30"><ChevronRight size={20} /></button>
            </div>

            {paso.tipo === 'excepcion' ? (
              <div className="space-y-3 rounded-2xl bg-avis-suau/60 p-3 text-sm">
                <p><b>{escenario(estado, paso.escenarioId)?.nombre}</b> ja a {nExc}/{CUPO} alumnes de {clase.nombre} en aguest torn.</p>
                {esAdmin ? (
                  <>
                    <p className="text-suau">Coma direccion pòs autorizar ua plaça excepcionau ({nExc + 1}/{CUPO}). Quedarà enregistrada damb eth motiu.</p>
                    <textarea value={motivo} onChange={e => setMotivo(e.target.value)} rows={3} placeholder="Motiu dera excepcion (obligatòri)" aria-label="Motiu dera excepcion"
                      className="w-full rounded-xl bg-superficie p-3 ring-1 ring-linha" />
                  </>
                ) : nExc === CUPO ? (
                  <p className="text-suau">Coma tutor pòs autorizar <b>ua 4a plaça</b>. Sonque ua classa de cada nivèu la pòt utilizar en aguest scenari e torn.</p>
                ) : (
                  <p className="flex gap-2 text-error"><ShieldAlert size={18} className="shrink-0" /> Ja i a ua 4a plaça. Sonque era direccion pòt autorizar-ne mès.</p>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Boton variante="secundario" onClick={() => setPaso({ tipo: 'elegir' })}>Tornar</Boton>
                  {(esAdmin || nExc === CUPO) && (
                    <Boton disabled={esAdmin && !motivo.trim()} onClick={() => guardar(a.id, t, paso.escenarioId, true, motivo)}>
                      {esAdmin ? 'Autorizar' : 'Autorizar 4a plaça'}
                    </Boton>
                  )}
                </div>
              </div>
            ) : paso.tipo === 'suprimir' ? (
              <div className="space-y-3 rounded-2xl bg-error-suau/60 p-3 text-sm">
                <p><b>Suprimir {escenario(estado, el?.escenarioId ?? null)?.nombre ?? 'era eleccion'}?</b> Se liure era plaça{part ? ' e s’elimine era avaloracion vueta' : ''}. Es auti torns e er informe non cambien.</p>
                <div className="grid grid-cols-2 gap-2">
                  <Boton variante="secundario" onClick={() => setPaso({ tipo: 'elegir' })}>Anullar</Boton>
                  <Boton variante="peligro" onClick={() => suprimir(a.id, t)}><Trash2 size={16} /> Suprimir</Boton>
                </div>
              </div>
            ) : protegida ? (
              <p className="rounded-xl bg-fons p-3 text-sm text-suau">
                <Lock size={14} className="inline" /> <b>{escenario(estado, el?.escenarioId ?? null)?.nombre}</b>: era avaloracion ja a donades
                ({nombresResponsables(estado, part!.responsables)}). Non se pòt cambiar eth scenari.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {estado.escenarios.map(e => {
                  const mio = el?.escenarioId === e.id;
                  const hecho = !mio && realizado(estado, a.id, e.id, { trimestreId: t.trimestreId, turno: t.numero });
                  const n = ocup(e.id, t);
                  return (
                    <button key={e.id} type="button" disabled={hecho} aria-pressed={mio} onClick={() => (mio ? avanzar(estado, a.id, t) : guardar(a.id, t, e.id))}
                      className={`flex min-h-20 flex-col items-start justify-between gap-1 rounded-2xl p-2.5 text-left ring-2 transition disabled:opacity-40 ${mio ? 'ring-petroli' : 'ring-transparent hover:ring-petroli/30'}`}
                      style={{ background: e.color + (hecho ? '10' : '1f') }}>
                      <span className="flex w-full items-center justify-between gap-1"><span className="text-2xl" aria-hidden>{e.emoji}</span>{mio && <Etiqueta tono="petroli">ARA</Etiqueta>}</span>
                      <span className="text-sm leading-tight font-bold">{e.nombre}</span>
                      {hecho ? <Etiqueta>JA REALIZAT</Etiqueta> : <Ocupacion n={n} />}
                    </button>
                  );
                })}
              </div>
            )}

            {paso.tipo === 'elegir' && (
              <div className="sticky -bottom-5 -mx-5 mt-3 grid grid-cols-3 gap-2 bg-superficie px-5 pt-2 pb-5">
                {el?.estado === 'ABSENT' ? (
                  <Boton variante="secundario" className="px-2" onClick={() => suprimir(a.id, t, true)}>Desmercar</Boton>
                ) : (
                  <Boton variante="secundario" className="px-2" disabled={protegida} onClick={() => absent(a.id, t)} title="Torn non realizat (alumne incorporat a mieg cors)">
                    <UserX size={16} /> ABSENT
                  </Boton>
                )}
                <Boton variante="secundario" className="px-2 text-error" disabled={!el || el.estado === 'ABSENT' || protegida} onClick={() => setPaso({ tipo: 'suprimir' })}>
                  <Trash2 size={16} /> Suprimir
                </Boton>
                <Boton variante="secundario" className="px-2" onClick={() => (i + 1 < alumnos.length ? ir(1) : cerrar())}>Sautar <ChevronRight size={16} /></Boton>
              </div>
            )}
          </Modal>
        );
      })()}
    </div>
  );
}

/** Contenido de una celda: escenario elegido, ABSENT o vacío, con marcas de excepción y protección. */
function CeldaEleccion({ el, protegida, ancho = false }: { el: Eleccion | undefined; protegida: boolean; ancho?: boolean }) {
  const { estado } = useDatos();
  if (!el) {
    return <span className={`inline-flex items-center gap-1 rounded-full bg-avis-suau px-2.5 py-1 text-xs font-bold text-avis ${ancho ? '' : 'shrink-0'}`}><Plus size={13} /> Sense scenari</span>;
  }
  if (el.estado === 'ABSENT') return <span className="shrink-0 rounded-full bg-fons px-2.5 py-1 text-xs font-bold text-suau">ABSENT</span>;
  const e = escenario(estado, el.escenarioId)!;
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 ${ancho ? 'w-full' : 'max-w-[60%] shrink-0'}`}>
      <span className="grid size-7 shrink-0 place-items-center rounded-lg text-base" style={{ background: e.color + '26' }} aria-hidden>{e.emoji}</span>
      <span className="min-w-0 truncate text-sm font-semibold">{e.nombre}</span>
      {el.plaza !== 'normal' && <span className="shrink-0 rounded bg-avis-suau px-1 text-[10px] font-bold text-avis" title={el.motivo}>{el.plaza === 'cuarta' ? '4a' : 'exc.'}</span>}
      {el.origen === 'Alumne' && <span className="shrink-0 rounded bg-info-suau px-1 text-[10px] font-bold text-info" title="Trigat peth alumne ena web">alumne</span>}
      {el.estado === 'Enregistrada' && <span className="size-2 shrink-0 rounded-full bg-[#3b7dc4]" title="Enlaç pendent" />}
      {protegida && <Lock size={12} className="shrink-0 text-suau" aria-label="avaloracion protegida" />}
    </span>
  );
}
