import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Lock, Plus, ShieldAlert, Trash2, UserX, Zap } from 'lucide-react';
import { clasesParaElecciones, CUPO } from '@garona/reglas-escenarios';
import { useSesion } from '../sesion';
import {
  alumnosDeClase, nombresResponsables, trimestreDe,
} from '../componentes/comun';
import { Boton, Chips, Etiqueta, Interruptor, Modal, Progreso, Segmentado, Vacio } from '../ui';
import { PastillaEsc, Plazas, varEsc } from '../componentes/Escenario';
import { Caratula } from '../componentes/Caratula';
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
  const { verAlumnat, raiz } = useSesion();
  const esAdmin = esDireccion(yo);
  // Su tutoría aunque aún no tenga alumnado; la dirección y la administración, además todas las clases con alumnado.
  const misClases = clasesParaElecciones(estado, yo);
  const [claseSel, setClaseId] = useState(misClases.find(c => c.id === claseInicial)?.id ?? misClases[0]?.id ?? '');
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

  const irAlumnat = esAdmin ? <Boton variante="secundario" onClick={() => raiz({ v: 'cAlumnat' })}>Anar a Consòla › Alumnat</Boton> : null;
  if (!misClases.length) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-black">Eleccions</h1>
        <Vacio accion={irAlumnat}>
          {esAdmin ? 'Encara non i a alumnat en cap de classa: importa-lo en Consòla › Alumnat.' : 'Non ès tutor de cap de classa. Es eleccions les enregistre eth tutor o era direccion.'}
        </Vacio>
      </div>
    );
  }

  // La clase elegida (si deja de estar en la lista tras recargar, la primera).
  const claseId = misClases.some(c => c.id === claseSel) ? claseSel : misClases[0].id;
  const clase = misClases.find(c => c.id === claseId)!;
  const alumnos = alumnosDeClase(estado, claseId);
  const chipsClases = misClases.length > 1 && (
    <Chips valor={claseId} onCambio={setClaseId} opciones={misClases.map(c => ({ v: c.id, t: c.nombre }))} />
  );
  if (!alumnos.length) {
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-black">Eleccions</h1>
        {chipsClases}
        <Vacio accion={irAlumnat}>
          <span data-testid="classa-sense-alumnat">
            {esAdmin ? `${clase.nombre} encara non a alumnat: importa-lo en Consòla › Alumnat.` : `${clase.nombre} encara non a alumnat: era direccion l’a d’importar.`}
          </span>
        </Vacio>
      </div>
    );
  }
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
          <h1 className="text-2xl font-black">Eleccions</h1>
          <p className="text-sm font-semibold text-suau">Er alumnat ditz eth scenari e tu l’enregistres: un toc per alumne.</p>
        </div>
        {esAdmin && (
          <Boton variante="secundario" onClick={verAlumnat}>Web der alumnat <ExternalLink size={15} /></Boton>
        )}
      </div>

      {chipsClases}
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
              className={`flex min-h-12 flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-2xl border-2 px-3 text-sm font-extrabold ${act ? 'border-blau bg-blau text-white' : 'border-linha bg-superficie hover:bg-fons'}`}>
              {t.abierto && <span className="size-2 rounded-full bg-irange" title="Dubèrt entar alumnat" />}
              {t.nombre}
              <span className={`rounded-full px-1.5 text-xs ${act ? 'bg-white/20' : hechos === alumnos.length ? 'bg-ok-suau text-ok' : 'bg-avis-suau text-avis'}`}>{hechos}/{alumnos.length}</span>
            </button>
          );
        })}
      </div>

      {/* Resumen del turno y acción principal. */}
      <div className="rounded-3xl border-2 border-linha bg-superficie p-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-black">{clase.nombre} · {turno.nombre} · {tri.nombre}</p>
            <div className="mt-1.5"><Progreso valor={alumnos.length - pendientesTurno.length} max={alumnos.length} /></div>
          </div>
          {pendientesTurno.length > 0 ? (
            <Boton variante="accio" className="w-full sm:w-auto" onClick={() => abrir(pendientesTurno[0].id, turno)}>
              <Zap size={16} /> Enregistrar {pendientesTurno.length} pendents
            </Boton>
          ) : <Etiqueta tono="ok">Tota era classa a scenari</Etiqueta>}
        </div>
        {esAdmin ? (
          <div className="mt-3 flex items-center justify-between gap-3 border-t-2 border-linha pt-2">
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
        <ul className="divide-y-2 divide-linha overflow-hidden rounded-3xl border-2 border-linha bg-superficie">
          {filas.filter(x => pasa(filtro, x)).map(x => (
            <li key={x.a.id}>
              <button type="button" onClick={() => abrir(x.a.id, turno)} className="flex min-h-14 w-full items-center gap-3 px-3 py-1.5 text-left hover:bg-fons/60">
                <span className="min-w-0 flex-1 truncate font-extrabold">{x.a.nombre}</span>
                <CeldaEleccion el={x.el} protegida={x.protegida} />
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* Escritorio: matriz alumnos × turnos del trimestre. */}
      <div className="hidden overflow-hidden rounded-3xl border-2 border-linha bg-superficie lg:block">
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="border-b border-linha text-left text-xs text-suau">
              <th className="w-48 px-3 py-2">Alumne</th>
              {turnosTri.map(t => (
                <th key={t.id} className={`px-2 py-2 ${t.id === turno.id ? 'bg-blau/5 text-blau' : ''}`}>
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
                    <td key={t.id} className={`px-1 py-1 ${t.id === turno.id ? 'bg-blau/5' : ''}`}>
                      <button type="button" onClick={() => abrir(a.id, t)} aria-label={`${a.nombre} · ${t.nombre}`}
                        className="flex min-h-11 w-full items-center rounded-xl px-2 text-left hover:bg-fons hover:ring-1 hover:ring-blau/30">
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

      {/* Móvil: plazas de la clase en el turno, una tarjeta por escenario (verde · ámbar la última · rojo COMPLÈT). */}
      <section className="lg:hidden" aria-label={`Places de ${clase.nombre} · ${turno.nombre}`}>
        <h2 className="mb-2 px-1 text-sm font-black">Places de {clase.nombre} · {turno.nombre} <span className="font-semibold text-suau">· màxim {CUPO}</span></h2>
        <ul className="grid grid-cols-2 gap-2">
          {estado.escenarios.filter(e => e.activo).map(e => (
            <li key={e.id} style={varEsc(e)} className="esc-fons esc-borde flex flex-col gap-1.5 rounded-3xl border-2 p-2.5">
              <Caratula e={e} forma={estado.config.formaCaratula} mida="sm" peu={false} className="mx-auto w-[70%] pt-1.5 pb-1" />
              <span className="truncate text-sm font-black">{e.nombre}</span>
              <Plazas n={ocup(e.id)} cupo={CUPO} compacta />
            </li>
          ))}
        </ul>
      </section>

      {/* Escritorio: plazas de la clase, escenarios × turnos. */}
      <details className="group hidden rounded-3xl border-2 border-linha bg-superficie lg:block" open>
        <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 px-4 text-sm font-black">
          Places de {clase.nombre} · màxim {CUPO} per scenari e torn
          <ChevronRight size={16} className="text-suau transition group-open:rotate-90" />
        </summary>
        <div className="overflow-x-auto border-t-2 border-linha" data-sense-lliscar>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-suau">
              <th className="px-3 py-1.5">Scenari</th>
              {turnosTri.map(t => <th key={t.id} className={`px-2 py-1.5 text-center ${t.id === turno.id ? 'text-blau' : ''}`}>T{t.numero}</th>)}
            </tr></thead>
            <tbody>
              {estado.escenarios.map(e => (
                <tr key={e.id} className="border-t border-linha/60">
                  <td className="px-3 py-1.5"><span className="flex items-center gap-2 font-bold"><PastillaEsc e={e} mida="sm" /> <span className="truncate">{e.nombre}</span></span></td>
                  {turnosTri.map(t => {
                    const n = ocup(e.id, t);
                    return (
                      <td key={t.id} className="px-1 py-1.5 text-center">
                        <span className={`inline-block min-w-10 rounded-full px-1.5 text-xs font-black ${n > CUPO ? 'bg-error text-white' : n === CUPO ? 'bg-error-suau text-error' : n === CUPO - 1 ? 'bg-avis-suau text-avis' : n ? 'bg-ok-suau text-ok' : 'text-suau/60'}`}>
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
                className="grid size-11 shrink-0 place-items-center rounded-xl border-2 border-linha disabled:opacity-30"><ChevronLeft size={20} /></button>
              <div className="min-w-0 flex-1 text-center">
                <p className="truncate text-xl font-black">{a.nombre}</p>
                <p className="text-xs text-suau">{i + 1}/{alumnos.length} · {clase.nombre} · {quedan ? `ne queden ${quedan} sense scenari` : 'toti damb scenari'}</p>
              </div>
              <button type="button" aria-label="Alumne següent" disabled={i === alumnos.length - 1} onClick={() => ir(1)}
                className="grid size-11 shrink-0 place-items-center rounded-xl border-2 border-linha disabled:opacity-30"><ChevronRight size={20} /></button>
            </div>

            {paso.tipo === 'excepcion' ? (
              <div className="space-y-3 rounded-2xl bg-avis-suau/60 p-3 text-sm">
                <p><b>{escenario(estado, paso.escenarioId)?.nombre}</b> ja a {nExc}/{CUPO} alumnes de {clase.nombre} en aguest torn.</p>
                {esAdmin ? (
                  <>
                    <p className="text-suau">Coma direccion pòs autorizar ua plaça excepcionau ({nExc + 1}/{CUPO}). Quedarà enregistrada damb eth motiu.</p>
                    <textarea value={motivo} onChange={e => setMotivo(e.target.value)} rows={3} placeholder="Motiu dera excepcion (obligatòri)" aria-label="Motiu dera excepcion"
                      className="w-full rounded-xl bg-superficie p-3 border-2 border-linha" />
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
              (() => {
                // Sin elección: solo los escenarios que puede elegir (los ya hechos se esconden; los completos siguen
                // visibles porque el tutor puede dar la 4.ª plaza y la dirección una excepcional).
                const opciones = estado.escenarios.filter(e => e.activo || el?.escenarioId === e.id).map(e => ({
                  e, mio: el?.escenarioId === e.id, n: ocup(e.id, t),
                  hecho: el?.escenarioId !== e.id && realizado(estado, a.id, e.id, { trimestreId: t.trimestreId, turno: t.numero }),
                }));
                const visibles = opciones.filter(o => !o.hecho);
                const ocultos = opciones.length - visibles.length;
                return (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      {visibles.map(({ e, mio, n }) => (
                        <button key={e.id} type="button" aria-pressed={mio} onClick={() => (mio ? avanzar(estado, a.id, t) : guardar(a.id, t, e.id))}
                          style={varEsc(e)}
                          className={`esc-fons flex min-h-[5.5rem] flex-col items-start justify-between gap-1.5 rounded-3xl border-2 p-2.5 text-left transition ${mio ? 'border-irange shadow-[0_0_0_2px_var(--color-irange)]' : 'esc-borde hover:brightness-[.98]'}`}>
                          <span className="flex w-full items-center justify-between gap-1"><Caratula e={e} forma={estado.config.formaCaratula} mida="xs" inclinada={false} className="w-11" />{mio && <Etiqueta tono="blau">ARA</Etiqueta>}</span>
                          <span className="text-sm leading-tight font-black">{e.nombre}</span>
                          <span className="w-full"><Plazas n={n} cupo={CUPO} compacta /></span>
                        </button>
                      ))}
                    </div>
                    {ocultos > 0 && <p className="mt-2 text-xs font-semibold text-suau">{ocultos} {ocultos === 1 ? 'scenari ja realizat amagat' : 'scenaris ja realizadi amagadi'} (non se pòden repetir).</p>}
                  </>
                );
              })()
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
    return <span className={`inline-flex items-center gap-1 rounded-full bg-avis-suau px-2.5 py-1 text-xs font-black text-avis ${ancho ? '' : 'shrink-0'}`}><Plus size={13} /> Sense scenari</span>;
  }
  if (el.estado === 'ABSENT') return <span className="shrink-0 rounded-full bg-fons px-2.5 py-1 text-xs font-bold text-suau">ABSENT</span>;
  const e = escenario(estado, el.escenarioId)!;
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 ${ancho ? 'w-full' : 'max-w-[60%] shrink-0'}`}>
      <PastillaEsc e={e} mida="sm" />
      <span className="min-w-0 truncate text-sm font-extrabold">{e.nombre}</span>
      {el.plaza !== 'normal' && <span className="shrink-0 rounded bg-avis-suau px-1 text-[10px] font-bold text-avis" title={el.motivo}>{el.plaza === 'cuarta' ? '4a' : 'exc.'}</span>}
      {el.origen === 'Alumne' && <span className="shrink-0 rounded bg-info-suau px-1 text-[10px] font-bold text-info" title="Triat per er alumne ena web">alumne</span>}
      {el.estado === 'Enregistrada' && <span className="size-2 shrink-0 rounded-full bg-blau" title="Enlaç pendent" />}
      {protegida && <Lock size={12} className="shrink-0 text-suau" aria-label="avaloracion protegida" />}
    </span>
  );
}
