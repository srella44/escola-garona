import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ExternalLink, Lock, MountainSnow, ShieldAlert, Trash2, UserX, Zap } from 'lucide-react';
import { CUPO } from '@garona/reglas-escenarios';
import { CLASES, ESCENARIOS, trimestre } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  anotar, eleccionDe, escenario, marcarNoRealizado, ocupadas, participacionDe, realizado, registrarEleccion, suprimirEleccion, tieneDatos,
} from '../demo/logica';
import { useSesion } from '../sesion';
import { alumnosDeClase, nombresResponsables } from '../componentes/comun';
import { Avatar, Boton, Chips, Confirmar, Etiqueta, Modal, Ocupacion, Progreso, Selector, Tarjeta } from '../ui';

type Filtro = 'toti' | 'sense' | 'assignadi' | 'enlacos';

/** Registro de elecciones por clase y turno (tutor o dirección). */
export function VistaElecciones({ claseInicial }: { claseInicial?: string }) {
  const { estado, set, enlace, avisar } = useDemo();
  const { yo, setModo } = useSesion();
  const esAdmin = yo.rol === 'admin';
  const misClases = esAdmin ? CLASES : CLASES.filter(c => c.tutorId === yo.id);
  const [claseId, setClaseId] = useState(misClases.find(c => c.id === claseInicial)?.id ?? misClases[0]?.id ?? '');
  // Turno por defecto: el primero en el que a algún alumno de la clase le falta la elección.
  const [turnoId, setTurnoId] = useState(() => {
    const deClase = alumnosDeClase(misClases.find(c => c.id === claseInicial)?.id ?? misClases[0]?.id ?? '');
    return (estado.turnos.find(t => deClase.some(a => !eleccionDe(estado, a.id, t.trimestreId, t.numero))) ?? estado.turnos.at(-1))?.id ?? '';
  });
  const [rapido, setRapido] = useState<number | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('toti');
  const [verPlazas, setVerPlazas] = useState(false);
  const [borrar, setBorrar] = useState<string | null>(null);
  const [excepcion, setExcepcion] = useState<{ alumnoId: string; escenarioId: string } | null>(null);
  const [motivo, setMotivo] = useState('');

  if (!misClases.length) {
    return <Tarjeta><p className="text-suau">Non ès tutor de cap de classa. Era assignacion de scenaris la hè eth tutor o era direccion.</p></Tarjeta>;
  }
  const clase = CLASES.find(c => c.id === claseId)!;
  const turno = estado.turnos.find(t => t.id === turnoId) ?? estado.turnos[0];
  const tri = trimestre(turno.trimestreId);
  const alumnos = alumnosDeClase(claseId);
  const filas = alumnos.map(a => {
    const el = eleccionDe(estado, a.id, turno.trimestreId, turno.numero);
    const part = participacionDe(estado, a.id, turno.trimestreId, turno.numero);
    return { a, el, part, protegida: !!part && tieneDatos(estado, part) };
  });
  const pasa = (f: Filtro, x: (typeof filas)[number]) =>
    f === 'sense' ? !x.el : f === 'assignadi' ? !!x.el : f === 'enlacos' ? x.el?.estado === 'Enregistrada' : true;
  const cuenta = (f: Filtro) => filas.filter(x => pasa(f, x)).length;
  const conEleccion = (tId: string) => {
    const t = estado.turnos.find(x => x.id === tId)!;
    return alumnos.filter(a => eleccionDe(estado, a.id, t.trimestreId, t.numero)).length;
  };
  const ocup = (escId: string) => ocupadas(estado, claseId, escId, turno.trimestreId, turno.numero);

  const guardar = (alumnoId: string, escenarioId: string, plazaExcepcional = false, m?: string) => {
    const r = registrarEleccion(estado, { rol: esAdmin ? 'admin' : 'tutor', actor: yo.nombre, alumnoId, escenarioId,
      trimestreId: turno.trimestreId, turno: turno.numero, plazaExcepcional, motivo: m }, enlace);
    if (!r.ok) {
      // Cupo lleno: ofrecer la excepción que corresponda al rol.
      if (!plazaExcepcional && r.mensaje.startsWith('COMPLÈT')) { setMotivo(''); setExcepcion({ alumnoId, escenarioId }); return false; }
      avisar('error', r.mensaje);
      return false;
    }
    set(r.estado);
    setExcepcion(null);
    if (plazaExcepcional) avanzarRapido(alumnoId);
    avisar('ok', r.tipo === 'normal' ? `Eleccion enregistrada: ${escenario(escenarioId)?.nombre}.` : r.tipo === 'cuarta' ? '4a plaça autorizada.' : r.tipo === 'administracion' ? 'Plaça excepcionau enregistrada.' : 'Sense cambis.');
    return true;
  };
  /** Registro rápido: tras guardar, pasa al siguiente alumno (o cierra al acabar la lista). */
  const avanzarRapido = (alumnoId: string) => {
    if (rapido === null) return;
    const i = alumnos.findIndex(a => a.id === alumnoId);
    setRapido(i + 1 < alumnos.length ? i + 1 : null);
  };
  const alternarTurno = () => {
    set(anotar({ ...estado, turnos: estado.turnos.map(x => x.id === turno.id ? { ...x, abierto: !x.abierto } : x) },
      yo.nombre, turno.abierto ? 'Torn barrat entar alumnat' : 'Torn dubèrt entar alumnat', `${tri.nombre} · ${turno.nombre}`));
    avisar('ok', turno.abierto ? 'Torn barrat entar alumnat.' : 'Torn dubèrt entar alumnat: era web der alumnat ja lo mòstre.');
  };
  const absent = (alumnoId: string) => {
    const r = marcarNoRealizado(estado, yo.nombre, alumnoId, turno.trimestreId, turno.numero);
    if (!r.ok) return avisar('error', r.mensaje);
    set(r.estado);
    avisar('ok', 'Torn mercat coma non realizat (ABSENT).');
    avanzarRapido(alumnoId);
  };
  const suprimir = (alumnoId: string, desmarcar = false) => {
    setBorrar(null);
    const r = suprimirEleccion(estado, yo.nombre, alumnoId, turno.trimestreId, turno.numero);
    if (!r.ok) return avisar('error', r.mensaje);
    set(r.estado);
    avisar('ok', desmarcar ? 'ABSENT desmercat.' : 'Eleccion suprimida: plaça liurada.');
  };
  const nExc = excepcion ? ocup(excepcion.escenarioId) : 0;
  const aBorrar = filas.find(x => x.a.id === borrar);
  const sense = cuenta('sense');

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-3xl bg-petroli p-5 text-white">
        <MountainSnow aria-hidden className="absolute -top-4 -right-4 size-32 text-white/5" />
        <p className="text-xs font-bold tracking-widest text-white/70">ESCÒLA GARONA</p>
        <h1 className="text-3xl leading-tight font-extrabold">Eleccions de scenaris</h1>
        <p className="mt-1 text-sm text-white/80">Un scenari per aventura. Tot eth grop, d’un còp de uelh.</p>
        <button type="button" onClick={() => setModo('alumnat')}
          className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-petroli">
          Web d’eleccions der alumnat <ExternalLink size={15} />
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta>
          <h2 className="font-bold">Triga era classa</h2>
          <p className="mb-2 text-xs text-suau">Tota era classa e es torns en ua madeisha vista.</p>
          <Selector etiqueta="Classa" valor={claseId} onCambio={setClaseId}
            opciones={misClases.map(c => ({ v: c.id, t: `${c.nombre}${c.tutorId === yo.id ? ' · Era tua classa' : ''}` }))} />
          <p className="mt-2 text-xs text-suau">Er alumnat ditz era sua eleccion en votz e tu l’enregistres: un toc per alumne.</p>
        </Tarjeta>

        <Tarjeta>
          <div className="rounded-2xl p-3 ring-2 ring-petroli">
            <p className="text-[11px] font-bold tracking-widest text-suau">TORN QU’ESTÀS GESTIONANT</p>
            <p className="flex items-center gap-2"><span className="rounded-lg bg-petroli px-2.5 py-1 text-lg font-extrabold text-white">TORN {turno.numero}</span><span className="font-semibold">{tri.nombre}</span></p>
          </div>
          <p className="mt-3 text-sm font-bold">Càmbia de torn <span className="font-normal text-suau">· cada torn a es sues pròpries eleccions</span></p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {estado.turnos.map(t => (
              <button key={t.id} type="button" onClick={() => setTurnoId(t.id)} aria-pressed={t.id === turno.id}
                className={`flex min-h-11 items-center justify-between gap-2 rounded-xl px-3 text-sm font-semibold ring-1 ${t.id === turno.id ? 'bg-petroli text-white ring-petroli' : 'bg-superficie ring-linha hover:bg-fons'}`}>
                <span className="flex items-center gap-1.5">
                  {t.abierto && <span className="size-2 rounded-full bg-corau" aria-label="obèrt" />}Torn {t.numero} · T{trimestre(t.trimestreId).numero}
                </span>
                <span className={`rounded-md px-1.5 text-xs ${t.id === turno.id ? 'bg-white/20' : 'bg-fons text-suau'}`}>{conEleccion(t.id)}/{alumnos.length}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-fons px-3 py-2">
            <span className="text-sm">
              <span className="block font-semibold">Torn dubèrt entar alumnat</span>
              <span className="block text-xs text-suau">{esAdmin ? 'Era web der alumnat mòstre aguest torn.' : 'Sonque era direccion lo dubrís o lo barre.'}</span>
            </span>
            <button type="button" role="switch" aria-checked={turno.abierto} aria-label="Torn dubèrt entar alumnat" disabled={!esAdmin} onClick={alternarTurno}
              className={`relative h-8 w-14 shrink-0 rounded-full transition disabled:opacity-50 ${turno.abierto ? 'bg-ok' : 'bg-linha'}`}>
              <span className={`absolute top-1 size-6 rounded-full bg-white shadow transition-all ${turno.abierto ? 'left-7' : 'left-1'}`} />
            </button>
          </div>
        </Tarjeta>
      </div>

      <Tarjeta>
        <div className="flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-xl bg-petroli/10 font-extrabold text-petroli">{clase.nombre}</span>
          <div className="min-w-0 flex-1">
            <p className="font-bold">Aventures de {clase.nombre}</p>
            <p className="text-sm text-suau">{alumnos.length} alumnes · {sense} sense eleccion</p>
          </div>
          <span className="rounded-xl bg-fons px-3 py-1.5 font-extrabold">{alumnos.length - sense}/{alumnos.length}</span>
        </div>
        <div className="mt-3"><Progreso valor={alumnos.length - sense} max={alumnos.length} /></div>
        <Boton className="mt-3 w-full" onClick={() => setRapido(Math.max(0, filas.findIndex(x => !x.el)))}>
          <Zap size={16} /> Registre rapid{sense ? ` · ${sense} pendents` : ''}
        </Boton>
        <div className="mt-3 flex flex-wrap gap-2">
          <Etiqueta tono="ok">{alumnos.length - sense} damb scenari</Etiqueta>
          <Etiqueta tono="avis">{sense} pendents</Etiqueta>
          <Etiqueta>Màxim {CUPO} per scenari · excepcion permessa</Etiqueta>
        </div>
      </Tarjeta>

      <Chips valor={filtro} onCambio={setFiltro} opciones={[
        { v: 'toti', t: 'Toti', n: cuenta('toti') }, { v: 'sense', t: 'Sense scenari', n: cuenta('sense') },
        { v: 'assignadi', t: 'Assignadi', n: cuenta('assignadi') }, { v: 'enlacos', t: 'Enlaçaments pendents', n: cuenta('enlacos') },
      ]} />

      <div className="rounded-2xl bg-superficie ring-1 ring-linha">
        <button type="button" onClick={() => setVerPlazas(v => !v)} aria-expanded={verPlazas}
          className="flex min-h-12 w-full items-center gap-2 px-4 text-left text-sm font-semibold text-petroli">
          <ChevronDown size={16} className={`transition ${verPlazas ? '' : '-rotate-90'}`} /> Consultar places per scenari dera classa · Màxim {CUPO}
        </button>
        {verPlazas && (
          <div className="grid gap-2 border-t border-linha p-3 sm:grid-cols-2 lg:grid-cols-3">
            {ESCENARIOS.map(e => (
              <div key={e.id} className="flex items-center justify-between gap-2 rounded-xl bg-fons px-3 py-2 text-sm">
                <span className="truncate"><span aria-hidden>{e.emoji}</span> {e.nombre}</span><Ocupacion n={ocup(e.id)} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {filas.filter(x => pasa(filtro, x)).map(({ a, el, part, protegida }) => {
          const esc = escenario(el?.escenarioId ?? null);
          const absentEl = el?.estado === 'ABSENT';
          return (
            <div key={a.id} className={`rounded-2xl bg-superficie p-4 shadow-sm ring-1 ${!el ? 'ring-avis/40' : 'ring-linha'}`}>
              <div className="flex items-start gap-3">
                <Avatar nombre={a.nombre} />
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{a.nombre}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {!el && <Etiqueta tono="avis">ENCARA SENSE SCENARI</Etiqueta>}
                    {absentEl && <Etiqueta>ABSENT · Torn non corsat</Etiqueta>}
                    {el?.estado === 'Enlaçada' && <Etiqueta tono="ok">ENLAÇAT</Etiqueta>}
                    {el?.estado === 'Enregistrada' && <Etiqueta tono="info">ENLAÇ PENDENT</Etiqueta>}
                    {el && !absentEl && <Etiqueta tono={el.origen === 'Mèstre' ? 'error' : 'neutro'}>{el.origen === 'Mèstre' ? 'Assignat peth mèstre' : 'Trigat per er alumne'}</Etiqueta>}
                    {el?.excepcion && <Etiqueta tono="avis">{el.excepcion.tipo === 'cuarta' ? '4a plaça' : 'excepcion direccion'}</Etiqueta>}
                    {protegida && <Etiqueta><Lock size={11} /> Avaloracion protegida</Etiqueta>}
                  </div>
                </div>
                {el && !absentEl && (
                  <button type="button" aria-label={`Suprimir era eleccion de ${a.nombre}`} disabled={protegida} onClick={() => setBorrar(a.id)}
                    className="grid size-11 shrink-0 place-items-center rounded-xl text-error hover:bg-error-suau disabled:text-suau disabled:opacity-40"><Trash2 size={18} /></button>
                )}
              </div>
              {esc && (
                <div className="mt-3 rounded-xl bg-fons p-3 text-sm">
                  <p className="flex items-center justify-between gap-2 font-semibold"><span>{esc.emoji} {esc.nombre}</span><span className="text-xs text-suau">{ocup(esc.id)}/{CUPO}</span></p>
                  <p className="text-xs text-suau">Avaloren: {nombresResponsables(part?.responsables ?? esc.responsables)}</p>
                </div>
              )}
              <div className="mt-3 grid gap-2">
                {absentEl ? (
                  <Boton variante="secundario" onClick={() => suprimir(a.id, true)}>ABSENT · Desmercar</Boton>
                ) : (
                  <Boton variante="secundario" disabled={protegida} onClick={() => absent(a.id)} title="Torn non realizat (alumne incorporat a mieg cors)">
                    <UserX size={16} /> ABSENT (torn non realizat)
                  </Boton>
                )}
                <label className="text-xs font-semibold text-suau">
                  Cambiar eth scenari
                  <select disabled={protegida} value={el?.escenarioId ?? ''} onChange={ev => ev.target.value && guardar(a.id, ev.target.value)}
                    className="mt-1 min-h-11 w-full rounded-xl bg-superficie px-3 text-sm font-medium text-tinta ring-1 ring-linha disabled:bg-fons">
                    <option value="">Triga un scenari…</option>
                    {ESCENARIOS.map(e => {
                      const hecho = e.id !== el?.escenarioId && realizado(estado, a.id, e.id, { trimestreId: turno.trimestreId, turno: turno.numero });
                      const n = ocup(e.id);
                      return <option key={e.id} value={e.id} disabled={hecho}>
                        {e.nombre} · {n}/{CUPO} places{hecho ? ' · JA REALIZAT' : n >= CUPO && e.id !== el?.escenarioId ? ' · COMPLÈT' : ''}
                      </option>;
                    })}
                  </select>
                </label>
              </div>
            </div>
          );
        })}
      </div>

      {rapido !== null && filas[rapido] && (() => {
        const { a, el, protegida } = filas[rapido];
        return (
          <Modal titulo={`Registre rapid · Torn ${turno.numero} · T${tri.numero}`} onCerrar={() => setRapido(null)}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <button type="button" aria-label="Alumne anterior" disabled={rapido === 0} onClick={() => setRapido(rapido - 1)}
                className="grid size-11 place-items-center rounded-xl ring-1 ring-linha disabled:opacity-30"><ChevronLeft size={20} /></button>
              <div className="min-w-0 text-center">
                <p className="truncate text-xl font-extrabold">{a.nombre}</p>
                <p className="text-xs text-suau">{rapido + 1}/{alumnos.length} · {clase.nombre} · {sense} sense eleccion</p>
              </div>
              <button type="button" aria-label="Alumne següent" disabled={rapido === alumnos.length - 1} onClick={() => setRapido(rapido + 1)}
                className="grid size-11 place-items-center rounded-xl ring-1 ring-linha disabled:opacity-30"><ChevronRight size={20} /></button>
            </div>
            {protegida ? (
              <p className="rounded-xl bg-fons p-3 text-sm text-suau"><Lock size={14} className="inline" /> Avaloracion protegida: aguest torn ja a donades.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {ESCENARIOS.map(e => {
                  const mio = el?.escenarioId === e.id;
                  const hecho = !mio && realizado(estado, a.id, e.id, { trimestreId: turno.trimestreId, turno: turno.numero });
                  const n = ocup(e.id);
                  return (
                    <button key={e.id} type="button" disabled={hecho} aria-pressed={mio} onClick={() => (mio ? avanzarRapido(a.id) : guardar(a.id, e.id) && avanzarRapido(a.id))}
                      className={`flex min-h-20 flex-col items-start justify-between gap-1 rounded-2xl p-3 text-left ring-2 transition disabled:opacity-40 ${mio ? 'ring-petroli' : 'ring-transparent hover:ring-petroli/30'}`}
                      style={{ background: e.color + (hecho ? '10' : '1f') }}>
                      <span className="flex w-full items-center justify-between gap-1"><span className="text-2xl" aria-hidden>{e.emoji}</span>{mio && <Etiqueta tono="petroli">ARA</Etiqueta>}</span>
                      <span className="text-sm leading-tight font-bold">{e.nombre}</span>
                      {hecho ? <Etiqueta>JA REALIZAT</Etiqueta> : <Ocupacion n={n} />}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="sticky -bottom-5 -mx-5 mt-3 grid grid-cols-2 gap-2 bg-superficie px-5 pt-2 pb-5">
              <Boton variante="secundario" disabled={protegida || el?.estado === 'ABSENT'} onClick={() => absent(a.id)}><UserX size={16} /> ABSENT</Boton>
              <Boton variante="secundario" onClick={() => (rapido + 1 < alumnos.length ? setRapido(rapido + 1) : setRapido(null))}>Sautar <ChevronRight size={16} /></Boton>
            </div>
          </Modal>
        );
      })()}

      {aBorrar && (
        <Confirmar titulo="Suprimir definitivament?" textoOk="Òc, suprimir" peligro onOk={() => suprimir(aBorrar.a.id)} onCerrar={() => setBorrar(null)}>
          <p className="font-semibold">{escenario(aBorrar.el?.escenarioId ?? null)?.nombre} · {aBorrar.a.nombre} · Torn {turno.numero}</p>
          <p className="mt-2 text-suau">S’eliminarà era assignacion e se liurarà era plaça. Era avaloracion, se n’i a e encara ei vueta, tanben s’eliminarà. Es autes assignacions e er informe trimestrau non se modificaràn.</p>
          <p className="mt-2 text-suau">Se i a notes o tèxte, era eleccion ei protegida e non se pòt suprimir.</p>
        </Confirmar>
      )}

      {excepcion && (
        <Modal titulo="Scenari complèt" onCerrar={() => setExcepcion(null)}>
          <p className="text-sm">
            <b>{escenario(excepcion.escenarioId)?.nombre}</b> ja a {nExc}/{CUPO} alumnes de {clase.nombre} en aguest torn.
          </p>
          {esAdmin ? (
            <>
              <p className="mt-2 text-sm text-suau">Coma direccion pòs autorizar ua plaça excepcionau ({nExc + 1}/{CUPO}). Quedarà enregistrada damb eth motiu.</p>
              <textarea value={motivo} onChange={e => setMotivo(e.target.value)} rows={3} placeholder="Motiu dera excepcion (obligatòri)"
                className="mt-3 w-full rounded-xl p-3 text-sm ring-1 ring-linha" />
            </>
          ) : nExc === CUPO ? (
            <p className="mt-2 text-sm text-suau">Coma tutor pòs autorizar <b>ua 4a plaça</b>. Sonque ua classa de cada nivèu la pòt utilizar en aguest scenari e torn.</p>
          ) : (
            <p className="mt-2 flex gap-2 text-sm text-error"><ShieldAlert size={18} /> Ja i a ua 4a plaça. Sonque era direccion pòt autorizar-ne mès.</p>
          )}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Boton variante="secundario" onClick={() => setExcepcion(null)}>Tornar</Boton>
            {(esAdmin || nExc === CUPO) && (
              <Boton disabled={esAdmin && !motivo.trim()} onClick={() => guardar(excepcion.alumnoId, excepcion.escenarioId, true, motivo)}>
                {esAdmin ? 'Autorizar excepcion' : 'Autorizar 4a plaça'}
              </Boton>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
