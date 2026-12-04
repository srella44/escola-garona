import { useRef, useState } from 'react';
import { Check, CheckCircle2, ChevronLeft, ChevronRight, ExternalLink, Lock, Plus, ShieldAlert, Trash2, UserX, Zap } from 'lucide-react';
import { clasesParaElecciones, CUPO, estadoTurno, esAdministracion, pl, poderesNecesarios, type Excepcion } from '@garona/reglas-escenarios';
import { EstatTorn, IconoTorn } from '../componentes/EstatTorn';
import { useSesion } from '../sesion';
import {
  alumnosDeClase, nombresResponsables, trimestreDe, AvisoBarrat, MarcaBarrat,
} from '../componentes/comun';
import { Boton, Chips, Etiqueta, Modal, Progreso, Segmentado, Vacio } from '../ui';
import { ConfirmarPoder, textoPoder, type PeticionPoder } from '../componentes/ConfirmarPoder';
import { PastillaEsc, varEsc } from '../componentes/Escenario';
import { Caratula } from '../componentes/Caratula';
import { TarjetaAventura } from '../componentes/TarjetaAventura';
import { escenario, esDireccion, eleccionDe, participacionDe, ocupadas, realizado, tieneDatos, type Eleccion, type TurnoEleccion } from '@garona/reglas-escenarios';
import { useDatos } from '../datos';

/*
 * Registro de elecciones (tutor o dirección). Respecto a Zite:
 * - escritorio: matriz alumnos × turnos del trimestre; cada celda abre la hoja de ese alumno y turno;
 * - móvil: lista compacta del turno y una hoja «un alumno cada vez» que guarda con un toque y pasa
 *   sola al siguiente sin elección (el «Registre rapid» es el flujo normal, no un modo aparte);
 * - plazas por escenario y turno en una matriz pequeña, no en una lista plegada;
 * - excepciones (4.ª plaza, plaza de dirección) y suprimir dentro de la misma hoja, sin ventanas encima de ventanas;
 * - la dirección y la administración ven LO MISMO que un tutor (turnos «Pròxim» con candado, «Acabat» de consulta);
 *   cuando tocan algo que un tutor no podría (otra clase, un turno no abierto), un diálogo pide confirmar la
 *   excepción (con motivo si es un turno no abierto) y la petición la lleva explícita.
 */

type Hoja = { alumnoId: string; turnoId: string };
type Paso = { tipo: 'elegir' } | { tipo: 'confirmar'; escenarioId: string; excepcional: boolean } | { tipo: 'suprimir' };
type Filtro = 'toti' | 'sense' | 'enlacos';
/** Solo los turnos «Dubèrt» (asignar) y «Acabat» (consultar) se eligen; los «Pròxim», no. */
const seleccionable = (t: TurnoEleccion) => estadoTurno(t) !== 'Pròxim';
const MENSAJE_TORN_ACABAT = 'Torn acabat: sonque se pòt consultar.';

export function VistaElecciones({ claseInicial, turnoInicial }: { claseInicial?: string; turnoInicial?: string }) {
  const { estado, ejecutar, avisar, yo } = useDatos();
  const { verAlumnat, raiz } = useSesion();
  const esAdmin = esDireccion(yo);
  // Su tutoría aunque aún no tenga alumnado; la dirección y la administración, además todas las clases con alumnado.
  const misClases = clasesParaElecciones(estado, yo);
  const [claseSel, setClaseId] = useState(misClases.find(c => c.id === claseInicial)?.id ?? misClases[0]?.id ?? '');
  // Turno por defecto: el indicado, o el primer «Dubèrt» con algún alumno sin elección, o el último «Dubèrt»/«Acabat».
  // Los «Pròxim» no se eligen (aún no han empezado).
  const [triSel, setTriSel] = useState('');
  const [turnoId, setTurnoId] = useState(() => {
    if (turnoInicial && estado.turnos.some(t => t.id === turnoInicial && seleccionable(t))) return turnoInicial;
    const deClase = alumnosDeClase(estado, misClases.find(c => c.id === claseInicial)?.id ?? misClases[0]?.id ?? '');
    const abiertos = estado.turnos.filter(t => estadoTurno(t) === 'Dubèrt');
    return (abiertos.find(t => deClase.some(a => !eleccionDe(estado, a.id, t.trimestreId, t.numero))) ?? abiertos[0]
      ?? estado.turnos.filter(seleccionable).at(-1))?.id ?? '';
  });
  /** Dirección: excepción confirmada para una clase y un turno (con su motivo si el turno no está abierto). */
  const [poder, setPoder] = useState<{ claseId: string; turnoId: string; motivo?: string } | null>(null);
  /** Diálogo de confirmación pendiente (qué se pide y qué hacer después). */
  const [pide, setPide] = useState<(PeticionPoder & { luego: (e: Excepcion) => void }) | null>(null);
  const [hoja, setHojaEstado] = useState<Hoja | null>(null);
  // La hoja abierta ahora (si se cierra mientras se guarda, no se vuelve a abrir sola).
  const hojaRef = useRef<Hoja | null>(null);
  const setHoja = (h: Hoja | null) => { hojaRef.current = h; setHojaEstado(h); };
  const [paso, setPaso] = useState<Paso>({ tipo: 'elegir' });
  const [motivo, setMotivo] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('toti');
  /** «Plaça excepcionau (4a)» / «Excepcion»: deja tocar los escenarios sin plaza. */
  const [excepcion, setExcepcion] = useState(false);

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
  const sinEleccion = (t: TurnoEleccion) => alumnos.filter(a => !eleccionDe(estado, a.id, t.trimestreId, t.numero));
  // Turno elegido: uno «Dubèrt» o «Acabat» (o el «Pròxim» que la dirección ha confirmado para esta clase).
  const usable = (t: TurnoEleccion) => seleccionable(t) || (poder?.turnoId === t.id && poder.claseId === claseId);
  const triId = triSel || estado.turnos.find(t => t.id === turnoId)?.trimestreId || estado.turnos.find(seleccionable)?.trimestreId || estado.trimestres[0]?.id || '';
  const turnosTri = estado.turnos.filter(t => t.trimestreId === triId).sort((a, b) => a.numero - b.numero);
  const turnoSel = turnosTri.find(t => t.id === turnoId && usable(t)) ?? turnosTri.find(usable);
  /** Excepción de la dirección vigente para esta clase y turno (la que viaja con cada escritura). */
  const excActual = (t: TurnoEleccion): Excepcion | undefined =>
    poder && poder.claseId === claseId && poder.turnoId === t.id ? { motivo: poder.motivo } : undefined;
  const poderes = (t: TurnoEleccion) => poderesNecesarios(estado, yo, claseId, t);
  /** Lo que un tutor no podría hacer: la dirección confirma antes (una vez por clase y turno). */
  const conPoder = (t: TurnoEleccion, luego: (e?: Excepcion) => void) => {
    const ps = poderes(t);
    const ya = excActual(t);
    if (!ps.length || ya) return luego(ya);
    setPide({
      poderes: ps, estadoTurno: estadoTurno(t), clase: clase.nombre, admin: esAdministracion(yo),
      luego: e => { setPoder({ claseId, turnoId: t.id, motivo: e.motivo }); setTriSel(t.trimestreId); setTurnoId(t.id); luego(e); },
    });
  };
  const cambiarTurno = (t: TurnoEleccion) => {
    if (usable(t)) { setTurnoId(t.id); return; }
    // «Pròxim»: el tutor no puede entrar; la dirección, confirmando la excepción.
    if (esAdmin) conPoder(t, () => undefined);
  };
  const cabecera = (
    <>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black">Eleccions</h1>
          <p className="text-sm font-semibold text-suau">Tria un alumne e dempús eth sòn scenari, coma ena web der alumnat.</p>
        </div>
        <Boton variante="secundario" onClick={verAlumnat}>Web der alumnat <ExternalLink size={15} /></Boton>
      </div>
      {chipsClases}
      <Segmentado etiqueta="Trimèstre" valor={triId} onCambio={id => { setTriSel(id); const t = estado.turnos.filter(x => x.trimestreId === id && usable(x)).sort((a, b) => a.numero - b.numero)[0]; if (t) setTurnoId(t.id); }}
        opciones={estado.trimestres.map(t => ({ v: t.id, barrat: t.cerrado, aria: t.cerrado ? `${t.nombre} (barrat)` : undefined, t: <span className="flex flex-col items-center leading-tight">{t.cerrado && <MarcaBarrat />}<span>{t.nombre.replace(' trimèstre', ' trim.')}</span></span> }))} />
      <AvisoBarrat trimestreId={triId} />
      {/* Turnos del trimestre: pestañas con el recuento de la clase. «Pròxim»: candado (iguales para todos). */}
      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="group" aria-label="Torn">
        {turnosTri.map(t => {
          const hechos = alumnos.length - sinEleccion(t).length;
          const act = t.id === turnoSel?.id;
          const et = estadoTurno(t);
          const cerrado = et === 'Pròxim' && !usable(t);
          // Acabat: verde (como la etiqueta «Acabat»), tan reconocible de un vistazo como el punto naranja de «Dubèrt» o el candado de «Pròxim».
          const acabat = et === 'Acabat';
          return (
            <button key={t.id} type="button" aria-pressed={act} onClick={() => cambiarTurno(t)} disabled={cerrado && !esAdmin} title={et}
              aria-label={`${t.nombre} · ${et} · ${hechos}/${alumnos.length}`} data-proxim={cerrado || undefined} data-estat={et}
              className={`flex min-h-12 flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-2xl border-2 px-3 text-sm font-extrabold ${cerrado ? 'cursor-not-allowed border-dashed border-linha bg-fons text-suau/70' : acabat ? (act ? 'border-ok bg-ok text-white' : 'border-ok/60 bg-ok-suau text-ok hover:border-ok') : act ? 'border-blau bg-blau text-white' : 'border-linha bg-superficie hover:bg-fons'}`}>
              <IconoTorn estado={et} size={acabat ? 16 : 13} />
              {t.nombre}
              {acabat
                ? <span className={`rounded-full px-1.5 text-xs ${act ? 'bg-white/20' : 'bg-white/70'}`}>{hechos}/{alumnos.length}</span>
                : <span className={`rounded-full px-1.5 text-xs ${act ? 'bg-white/20' : cerrado ? '' : hechos === alumnos.length ? 'bg-ok-suau text-ok' : 'bg-avis-suau text-avis'}`}>{hechos}/{alumnos.length}</span>}
            </button>
          );
        })}
      </div>
    </>
  );
  const dialogo = pide && (
    <ConfirmarPoder texto={textoPoder(pide)} conMotivo={pide.poderes.includes('torn')} admin={pide.admin} onCerrar={() => setPide(null)} onOk={e => { const p = pide; setPide(null); p.luego(e); }} />
  );
  if (!turnoSel) {
    return (
      <div className="space-y-3">
        {cabecera}
        <Vacio><span data-testid="sense-torns">Encara non i a cap de torn dubèrt. Quan era administracion lo dubrisque, poderàs assignar scenaris.</span></Vacio>
        {dialogo}
      </div>
    );
  }
  const turno = turnoSel;
  const tri = trimestreDe(estado, turno.trimestreId);
  const estTurno = estadoTurno(turno);

  const celda = (alumnoId: string, t: TurnoEleccion) => {
    const el = eleccionDe(estado, alumnoId, t.trimestreId, t.numero);
    const part = participacionDe(estado, alumnoId, t.trimestreId, t.numero);
    return { el, part, protegida: !!part && tieneDatos(estado, part) };
  };
  const pendientesTurno = sinEleccion(turno);
  const ocup = (escId: string, t: TurnoEleccion = turno) => ocupadas(estado, claseId, escId, t.trimestreId, t.numero);

  const abrir = (alumnoId: string, t: TurnoEleccion) => { setTurnoId(t.id); setHoja({ alumnoId, turnoId: t.id }); setPaso({ tipo: 'elegir' }); setMotivo(''); setExcepcion(false); };
  const cerrar = () => { setHoja(null); setPaso({ tipo: 'elegir' }); setExcepcion(false); };
  /** Tras guardar: siguiente alumno sin elección en ese turno (después del actual, dando la vuelta) o cerrar. */
  const avanzar = (s: typeof estado, alumnoId: string, t: TurnoEleccion) => {
    const i = alumnos.findIndex(a => a.id === alumnoId);
    const orden = [...alumnos.slice(i + 1), ...alumnos.slice(0, i)];
    const sig = orden.find(a => !eleccionDe(s, a.id, t.trimestreId, t.numero));
    if (sig) { setHoja({ alumnoId: sig.id, turnoId: t.id }); setPaso({ tipo: 'elegir' }); setMotivo(''); setExcepcion(false); } else cerrar();
  };

  const guardar = async (alumnoId: string, t: TurnoEleccion, escenarioId: string, excepcional = false, m?: string) => {
    const corrigiendo = !!eleccionDe(estado, alumnoId, t.trimestreId, t.numero);
    const r = await ejecutar({ t: 'elegir', alumnoId, escenarioId, trimestreId: t.trimestreId, turno: t.numero, excepcional, motivo: m, excepcion: excActual(t) }, { silencio: true });
    if (!r.ok) {
      // Cupo lleno: se ofrece la excepción que corresponde al rol, en la misma hoja.
      if (!excepcional && r.mensaje.startsWith('COMPLÈT')) { setMotivo(''); setExcepcion(true); setPaso({ tipo: 'confirmar', escenarioId, excepcional: true }); return; }
      return avisar('error', r.mensaje);
    }
    const tipo = eleccionDe(r.estado, alumnoId, t.trimestreId, t.numero)?.plaza;
    avisar('ok', tipo === 'cuarta' ? '4a plaça autorizada.' : tipo === 'administracion' ? 'Plaça excepcionau enregistrada.'
      : `${escenario(estado, escenarioId)?.nombre} · enregistrat.`);
    if (hojaRef.current?.alumnoId !== alumnoId) return;
    if (corrigiendo) cerrar(); else avanzar(r.estado, alumnoId, t);
  };
  const absent = async (alumnoId: string, t: TurnoEleccion) => {
    const r = await ejecutar({ t: 'absent', alumnoId, trimestreId: t.trimestreId, turno: t.numero, excepcion: excActual(t) });
    if (!r.ok) return;
    avisar('ok', 'Torn mercat coma non realizat (ABSENT).');
    if (hojaRef.current?.alumnoId === alumnoId) avanzar(r.estado, alumnoId, t);
  };
  const suprimir = async (alumnoId: string, t: TurnoEleccion, desmarcar = false) => {
    const r = await ejecutar({ t: 'suprimir', alumnoId, trimestreId: t.trimestreId, turno: t.numero, excepcion: excActual(t) });
    if (!r.ok) return;
    setPaso({ tipo: 'elegir' });
    avisar('ok', desmarcar ? 'ABSENT desmercat.' : 'Eleccion suprimida: plaça liurada.');
  };

  const filas = alumnos.map(a => ({ a, ...celda(a.id, turno) }));
  const pasa = (f: Filtro, x: (typeof filas)[number]) => f === 'sense' ? !x.el : f === 'enlacos' ? x.el?.estado === 'Enregistrada' : true;
  const nEnlaces = filas.filter(x => pasa('enlacos', x)).length;
  // Solo se asigna con el turno «Dubèrt» (aspecto de consulta si no); la dirección, tras confirmar la excepción.
  const bloqueado = (t: TurnoEleccion) => estadoTurno(t) !== 'Dubèrt' && !(esAdmin && excActual(t));
  /** Tocar un alumno: el tutor, si puede; la dirección, confirmando si hace falta. */
  const tocar = (alumnoId: string, t: TurnoEleccion) => conPoder(t, () => abrir(alumnoId, t));

  return (
    <div className="space-y-3">
      {cabecera}

      {/* Resumen del turno y acción principal. */}
      <div className="rounded-3xl border-2 border-linha bg-superficie p-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-black">{clase.nombre} · {turno.nombre} · {tri.nombre}</p>
            <div className="mt-1.5"><Progreso valor={alumnos.length - pendientesTurno.length} max={alumnos.length} /></div>
          </div>
          {bloqueado(turno) ? <Etiqueta tono={pendientesTurno.length ? 'avis' : 'ok'}>{pendientesTurno.length ? `${pl(pendientesTurno.length, 'alumne', 'alumnes')} sense scenari` : 'Tota era classa a scenari'}</Etiqueta> : pendientesTurno.length > 0 ? (
            <Boton variante="accio" className="w-full sm:w-auto" onClick={() => tocar(pendientesTurno[0].id, turno)}>
              <Zap size={16} /> Enregistrar {pendientesTurno.length} {pendientesTurno.length === 1 ? 'pendent' : 'pendents'}
            </Boton>
          ) : <Etiqueta tono="ok">Tota era classa a scenari</Etiqueta>}
        </div>
        {bloqueado(turno) && (
          <p className="mt-3 flex items-center gap-2 rounded-2xl bg-fons p-3 text-sm font-bold text-suau" data-testid="torn-barrat">
            <CheckCircle2 size={16} className="shrink-0" /> {MENSAJE_TORN_ACABAT}
          </p>
        )}
        {/* Solo lectura: el estado del turno se cambia únicamente en Consòla › Torns (administración). */}
        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-suau" data-testid="estat-torn">
          <EstatTorn estado={estTurno} />
          {estTurno === 'Dubèrt' ? 'Es alumnes de 4au a 6au tanben pòden triar ena web der alumnat.' : 'Era web der alumnat non mòstre aguest torn.'}
        </p>
        {excActual(turno) && (
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl border-2 border-avis/40 bg-avis-suau/50 p-2.5 text-xs font-bold text-avis" data-testid="excepcion-activa">
            <ShieldAlert size={16} className="shrink-0" />
            <span className="min-w-0 flex-1">Excepcion confirmada{excActual(turno)?.motivo ? ` · Motiu: ${excActual(turno)?.motivo}` : ''} (quede en registre)</span>
            <button type="button" onClick={() => setPoder(null)} className="min-h-9 rounded-xl px-2 underline hover:bg-fons">Acabar</button>
          </div>
        )}
      </div>

      {/* 1 · Alumne: la lista del turno con el estado de cada uno. */}
      <div className="space-y-2">
        <Chips valor={filtro} onCambio={setFiltro} opciones={[
          { v: 'toti', t: 'Toti', n: filas.length }, { v: 'sense', t: 'Sense scenari', n: pendientesTurno.length },
          ...(nEnlaces ? [{ v: 'enlacos' as const, t: 'Enlaç pendent', n: nEnlaces }] : []),
        ]} />
        <ul className="grid overflow-hidden rounded-3xl border-2 border-linha bg-superficie lg:grid-cols-2" aria-label={`Alumnat de ${clase.nombre} · ${turno.nombre}`}>
          {filas.filter(x => pasa(filtro, x)).map(x => (
            <li key={x.a.id} className="border-b-2 border-linha last:border-0 lg:odd:border-r-2">
              <button type="button" onClick={() => tocar(x.a.id, turno)} disabled={bloqueado(turno) && !esAdmin}
                className="flex min-h-14 w-full items-center gap-3 px-3 py-1.5 text-left hover:bg-fons/60 disabled:cursor-default disabled:hover:bg-transparent">
                <span className="min-w-0 flex-1 truncate font-extrabold">{x.a.nombre}</span>
                <CeldaEleccion el={x.el} protegida={x.protegida} soloLectura={bloqueado(turno)} />
              </button>
            </li>
          ))}
        </ul>
      </div>

      {hoja && (() => {
        const t = estado.turnos.find(x => x.id === hoja.turnoId)!;
        const a = alumnos.find(x => x.id === hoja.alumnoId);
        if (!a) return null;
        const i = alumnos.indexOf(a);
        const { el, part, protegida } = celda(a.id, t);
        const ir = (d: number) => { setHoja({ alumnoId: alumnos[i + d].id, turnoId: t.id }); setPaso({ tipo: 'elegir' }); setExcepcion(false); };
        const quedan = sinEleccion(t).length;
        const soloLectura = bloqueado(t);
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

            {soloLectura ? (
              <p className="flex items-center gap-2 rounded-2xl bg-fons p-3 text-sm font-bold text-suau"><CheckCircle2 size={16} className="shrink-0" /> {MENSAJE_TORN_ACABAT}</p>
            ) : paso.tipo === 'confirmar' ? (() => {
              const e = escenario(estado, paso.escenarioId)!;
              const n = ocup(e.id, t);
              return (
                <section className="space-y-3 rounded-3xl border-2 border-linha p-3" style={varEsc(e)} role="region" aria-label="Confirmar era eleccion">
                  <div className="flex items-center gap-3">
                    <Caratula e={e} forma={estado.config.formaCaratula} mida="xs" inclinada={false} className="w-14 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-black tracking-wide text-suau uppercase">2 · Confirmar</p>
                      <p className="esc-tinta truncate text-xl font-black">{e.nombre}</p>
                      <p className="truncate text-xs font-semibold text-suau">{a.nombre} · {t.nombre} · {n}/{CUPO} places ocupades</p>
                    </div>
                  </div>
                  {paso.excepcional && (esAdmin ? (
                    <div className="space-y-2 rounded-2xl bg-avis-suau/60 p-3 text-sm">
                      <p className="flex gap-2 font-semibold"><ShieldAlert size={18} className="shrink-0 text-avis" /> Aguest scenari ja a {n} de {CUPO} places. Coma {esAdministracion(yo) ? 'administracion' : 'direccion'}, pòs autorizar era plaça {n + 1}. Vòs contunhar?</p>
                      <textarea value={motivo} onChange={ev => setMotivo(ev.target.value)} rows={2} placeholder="Motiu dera excepcion (obligatòri; quede en registre)" aria-label="Motiu dera excepcion"
                        className="w-full rounded-xl border-2 border-linha bg-superficie p-3" />
                    </div>
                  ) : n === CUPO ? (
                    <p className="rounded-2xl bg-avis-suau/60 p-3 text-sm">Plaça excepcionau (4a): sonque ua classa de cada nivèu la pòt utilizar en aguest scenari e torn.</p>
                  ) : (
                    <p className="flex gap-2 rounded-2xl bg-error-suau p-3 text-sm text-error"><ShieldAlert size={18} className="shrink-0" /> Ja i a ua 4a plaça. Sonque era direccion pòt autorizar-ne mès.</p>
                  ))}
                  <div className="grid grid-cols-[auto_1fr] gap-2">
                    <Boton variante="secundario" onClick={() => setPaso({ tipo: 'elegir' })}>Tornar</Boton>
                    <Boton variante="accio" disabled={paso.excepcional && (esAdmin ? !motivo.trim() : n !== CUPO)}
                      onClick={() => guardar(a.id, t, e.id, paso.excepcional, motivo)}>
                      <Check size={18} strokeWidth={3} /> Confirmar
                    </Boton>
                  </div>
                </section>
              );
            })() : paso.tipo === 'suprimir' ? (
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
            ) : (() => {
              // Las mismas tarjetas que la web del alumnado: hechos y sin plaza en gris (sin plaza, se pueden
              // tocar con «Plaça excepcionau (4a)» o «Excepcion»).
              const opciones = estado.escenarios.filter(e => e.activo || el?.escenarioId === e.id).map(e => ({
                e, mio: el?.escenarioId === e.id, n: ocup(e.id, t),
                hecho: el?.escenarioId !== e.id && realizado(estado, a.id, e.id, { trimestreId: t.trimestreId, turno: t.numero }),
              })).sort((x, y) => Number(x.hecho || x.n >= CUPO) - Number(y.hecho || y.n >= CUPO));
              const hayLlenos = opciones.some(o => !o.hecho && !o.mio && o.n >= CUPO);
              return (
                <>
                  <p className="mb-2 text-sm font-black">1 · Quina aventura?</p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {opciones.map(({ e, mio, n, hecho }) => {
                      const lleno = !mio && n >= CUPO;
                      return (
                        <TarjetaAventura key={e.id} e={e} forma={estado.config.formaCaratula ?? 'adhesiu'} ocupadas={n} realizado={hecho} lleno={lleno}
                          marcado={false} ahora={mio} disabled={hecho || (lleno && !excepcion)}
                          onClick={() => (mio ? avanzar(estado, a.id, t) : setPaso({ tipo: 'confirmar', escenarioId: e.id, excepcional: lleno }))} />
                      );
                    })}
                  </div>
                  {hayLlenos && (
                    <button type="button" aria-pressed={excepcion} onClick={() => setExcepcion(!excepcion)}
                      className={`mt-2 min-h-11 rounded-xl px-2 text-xs font-bold underline-offset-2 hover:underline ${excepcion ? 'text-avis' : 'text-suau'}`}>
                      Plaça excepcionau (4a){excepcion ? ' · activada' : ''}
                    </button>
                  )}
                </>
              );
            })()}

            {paso.tipo === 'elegir' && !soloLectura && (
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
      {dialogo}
    </div>
  );
}

/** Contenido de una celda: escenario elegido, ABSENT o vacío, con marcas de excepción y protección. */
function CeldaEleccion({ el, protegida, ancho = false, soloLectura = false }: { el: Eleccion | undefined; protegida: boolean; ancho?: boolean; soloLectura?: boolean }) {
  const { estado } = useDatos();
  // Turno acabado: solo se lista («Sense scenari»), sin invitar a asignar.
  if (!el && soloLectura) return <span className="shrink-0 rounded-full bg-fons px-2.5 py-1 text-xs font-bold text-suau">Sense scenari</span>;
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
