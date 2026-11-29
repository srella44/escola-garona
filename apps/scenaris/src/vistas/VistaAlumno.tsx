import { useState } from 'react';
import { ArrowLeft, Check, KeyRound, Lock, PartyPopper } from 'lucide-react';
import { turnoAbiertoParaAlumnado, turnoAdmiteNivel, turnoOfreceEscenario, CUPO } from '@garona/reglas-escenarios';
import { ALUMNOS, ESCENARIOS, HISTORICO, TRIMESTRES, type Escenario } from '../demo/datos';
import { useDemo } from '../demo/store';
import { claseDe, eleccionDe, escenario, ocupadas, realizado, registrarEleccion } from '../demo/logica';
import { Boton, Etiqueta, Modal, Ocupacion, Tarjeta } from '../ui';

/** Web del alumnado de 4au a 6au: entrar con código, elegir escenario por turno. */
export function VistaAlumno() {
  const [alumnoId, setAlumnoId] = useState<string | null>(null);
  return alumnoId ? <Tablero alumnoId={alumnoId} salir={() => setAlumnoId(null)} /> : <Entrada entrar={setAlumnoId} />;
}

function Entrada({ entrar }: { entrar: (id: string) => void }) {
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const enviar = (c: string) => {
    const a = ALUMNOS.find(x => x.codigo === c.trim().toUpperCase());
    if (!a) return setError('Còdi incorrècte o desactivat.');
    entrar(a.id);
  };
  return (
    <div className="mx-auto max-w-md pt-6">
      <Tarjeta className="p-6">
        <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-petroli text-white"><KeyRound /></div>
        <h1 className="text-2xl font-extrabold">Tria eth tòn scenari</h1>
        <p className="mt-1 text-sm text-suau">Escriu eth tòn còdi personau.</p>
        <form className="mt-5 flex gap-2" onSubmit={e => { e.preventDefault(); enviar(codigo); }}>
          <input value={codigo} onChange={e => { setCodigo(e.target.value); setError(''); }} placeholder="Còdi"
            autoComplete="off" className="min-h-12 min-w-0 flex-1 rounded-xl px-4 font-mono text-lg uppercase ring-1 ring-linha" />
          <Boton type="submit">Entrar</Boton>
        </form>
        {error && <p className="mt-2 text-sm font-semibold text-error">{error}</p>}
      </Tarjeta>
      <p className="mt-6 mb-2 text-xs font-semibold text-suau">Demo · còdis d’exemple (alumnat ficticí)</p>
      <div className="flex flex-wrap gap-2">
        {['4AUA-01', '4AUA-03', '4AUB-02', '4AUB-08', '5AUA-02'].map(c =>
          <button key={c} onClick={() => enviar(c)} className="min-h-11 rounded-xl bg-superficie px-3 font-mono text-sm ring-1 ring-linha hover:bg-petroli/5">{c}</button>)}
      </div>
    </div>
  );
}

function Tablero({ alumnoId, salir }: { alumnoId: string; salir: () => void }) {
  const { estado, set, enlace, avisar } = useDemo();
  const [eleccion, setEleccion] = useState<{ turnoId: string; esc: Escenario } | null>(null);
  const a = ALUMNOS.find(x => x.id === alumnoId)!;
  const clase = claseDe(alumnoId);
  const turnos = estado.turnos.filter(t => {
    const tri = TRIMESTRES.find(x => x.id === t.trimestreId)!;
    return !tri.cerrado && turnoAbiertoParaAlumnado({ abierto: t.abierto, forzarApertura: false, apertura: null, cierre: null, niveles: t.niveles, escenarios: t.escenarios })
      && turnoAdmiteNivel({ abierto: true, forzarApertura: false, apertura: null, cierre: null, niveles: t.niveles, escenarios: [] }, clase.nivel);
  });
  const recorrido = [
    ...HISTORICO.filter(h => h.alumnoId === alumnoId).map(h => ({ k: h.curso + h.escenarioId, cuando: h.curso, esc: escenario(h.escenarioId) })),
    ...estado.elecciones.filter(e => e.alumnoId === alumnoId).sort((x, y) => x.turno - y.turno)
      .map(e => ({ k: e.id, cuando: `${TRIMESTRES.find(t => t.id === e.trimestreId)?.nombre} · Torn ${e.turno}`, esc: escenario(e.escenarioId) })),
  ];

  const [verCatalogo, setVerCatalogo] = useState(false);
  const confirmar = () => {
    if (!eleccion) return;
    const t = estado.turnos.find(x => x.id === eleccion.turnoId)!;
    const r = registrarEleccion(estado, { rol: 'alumno', actor: a.nombre, alumnoId, escenarioId: eleccion.esc.id, trimestreId: t.trimestreId, turno: t.numero }, enlace);
    setEleccion(null);
    if (!r.ok) return avisar('error', r.mensaje);
    set(r.estado);
    avisar('ok', `Eleccion confirmada: ${eleccion.esc.nombre}. Bona aventura!`);
  };

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-suau">Bon dia,</p>
          <h1 className="text-2xl font-extrabold">{a.nombre} <span className="text-base font-semibold text-suau">· {clase.nombre}</span></h1>
        </div>
        <Boton variante="secundario" onClick={salir}><ArrowLeft size={16} /> Gésser</Boton>
      </div>
      <p className="mb-5 rounded-2xl bg-superficie px-4 py-3 text-sm text-suau ring-1 ring-linha">
        Cada torn, ua naua aventura. Màxim {CUPO} alumnes per classa e scenari. Non se pòt repetir scenari.
      </p>

      {!turnos.length && <Tarjeta><p className="text-suau">Ara non i a cap de torn obèrt. Torna mès tard!</p></Tarjeta>}

      {turnos.map(t => {
        const elegida = eleccionDe(estado, alumnoId, t.trimestreId, t.numero);
        const catalogo = ESCENARIOS.filter(e => turnoOfreceEscenario({ abierto: true, forzarApertura: false, apertura: null, cierre: null, niveles: [], escenarios: t.escenarios }, e.id));
        return (
          <section key={t.id} className="mb-8">
            <div className="mb-3 flex items-center gap-2">
              <h2 className="text-lg font-bold">{t.nombre}</h2>
              <Etiqueta tono="ok">Obèrt</Etiqueta>
            </div>
            {elegida && (() => {
              const esc = escenario(elegida.escenarioId);
              return (
                <Tarjeta className="mb-4 overflow-hidden p-0 ring-2 ring-ok/40">
                  {esc && <div className="flex h-28 items-center justify-center text-6xl" style={{ background: esc.color }} aria-hidden>{esc.emoji}</div>}
                  <div className="flex items-start gap-3 p-4">
                    <PartyPopper className="mt-0.5 shrink-0 text-ok" />
                    <div>
                      <p className="text-xs font-bold tracking-wide text-ok">ELECCION CONFIRMADA</p>
                      <p className="text-xl font-extrabold">{elegida.estado === 'ABSENT' ? 'ABSENT' : esc?.nombre}</p>
                      {esc && <p className="text-sm text-suau">{esc.espacio}</p>}
                      <p className="mt-2 text-sm text-suau">Se te cau cambiar, parla damb eth tòn tutor.</p>
                    </div>
                  </div>
                </Tarjeta>
              );
            })()}
            {elegida && (
              <button onClick={() => setVerCatalogo(v => !v)} className="mb-3 min-h-11 text-sm font-semibold text-petroli underline-offset-2 hover:underline">
                {verCatalogo ? 'Amagar es auti scenaris' : 'Veir toti es scenaris d’aguest torn'}
              </button>
            )}
            {(!elegida || verCatalogo) && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {catalogo.map(e => {
                const n = ocupadas(estado, clase.id, e.id, t.trimestreId, t.numero);
                const hecho = realizado(estado, alumnoId, e.id);
                const mio = elegida?.escenarioId === e.id;
                const lleno = n >= CUPO && !mio;
                const bloqueado = !!elegida || hecho || lleno;
                return (
                  <button key={e.id} disabled={bloqueado} onClick={() => setEleccion({ turnoId: t.id, esc: e })}
                    className={`group relative flex flex-col overflow-hidden rounded-2xl bg-superficie text-left shadow-sm ring-1 ring-linha transition enabled:hover:-translate-y-0.5 enabled:hover:shadow-md ${bloqueado && !mio ? 'opacity-55' : ''} ${mio ? 'ring-2 ring-ok' : ''}`}>
                    <div className="flex h-20 items-center justify-between px-4 text-4xl" style={{ background: e.color }}>
                      <span aria-hidden>{e.emoji}</span>
                      {(hecho && !mio) && <Lock className="text-white" />}
                      {mio && <Check className="text-white" />}
                    </div>
                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold">{e.nombre}</h3>
                        <Ocupacion n={n} />
                      </div>
                      <p className="text-sm text-suau">{e.descripcion}</p>
                      <p className="text-xs text-suau">{Math.max(0, CUPO - n)} places liures dera tua classa en aguest torn</p>
                      <div className="mt-auto pt-1">
                        {/* Una sola etiqueta por tarjeta y sin ambigüedad: la app de Zite marcaba
                            «TRIGAT» en todas las tarjetas y «JA REALIZAT» en la elegida. */}
                        {mio ? <Etiqueta tono="ok">TRIGAT</Etiqueta>
                          : hecho ? <Etiqueta tono="neutro">JA REALIZAT</Etiqueta>
                          : lleno ? <Etiqueta tono="error">COMPLÈT</Etiqueta>
                          : !elegida ? <Etiqueta tono="petroli">TRIGAR</Etiqueta> : null}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>}
          </section>
        );
      })}

      <section>
        <h2 className="mb-3 text-lg font-bold">Eth mèn recorregut</h2>
        <Tarjeta className="divide-y divide-linha p-0">
          {recorrido.map(r => (
            <div key={r.k} className="flex items-center gap-3 px-4 py-3">
              <span className="text-2xl" aria-hidden>{r.esc?.emoji ?? '—'}</span>
              <div><p className="font-semibold">{r.esc?.nombre ?? 'ABSENT'}</p><p className="text-xs text-suau">{r.cuando}</p></div>
            </div>
          ))}
        </Tarjeta>
      </section>

      {eleccion && (
        <Modal titulo={`Confirmes ${eleccion.esc.nombre}?`} onCerrar={() => setEleccion(null)}>
          <p className="text-sm text-suau">Un còp confirmat, non lo poderàs cambiar tu solet.</p>
          <p className="mt-2 text-sm"><b>Lòc:</b> {eleccion.esc.espacio}</p>
          <div className="mt-5 flex justify-end gap-2">
            <Boton variante="secundario" onClick={() => setEleccion(null)}>Tornar</Boton>
            <Boton onClick={confirmar}><Check size={16} /> Confirmar</Boton>
          </div>
        </Modal>
      )}
    </div>
  );
}
