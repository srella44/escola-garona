import { useEffect, useState } from 'react';
import { ArrowLeft, Check, KeyRound, Lock, PartyPopper } from 'lucide-react';
import { turnoAbiertoParaAlumnado, turnoAdmiteNivel, turnoOfreceEscenario, CUPO } from '@garona/reglas-escenarios';
import { ALUMNOS, ESCENARIOS, HISTORICO, TRIMESTRES, type Escenario } from '../demo/datos';
import { useDemo } from '../demo/store';
import { claseDe, eleccionDe, escenario, ocupadas, realizado, registrarEleccion } from '../demo/logica';
import { Boton, Etiqueta, Tarjeta } from '../ui';
import { trimCorto } from '../componentes/comun';

/** Web del alumnado de 4au a 6au: entrar con código, elegir escenario por turno. */
export function VistaAlumno() {
  const [alumnoId, setAlumnoId] = useState<string | null>(null);
  return alumnoId ? <Tablero alumnoId={alumnoId} salir={() => setAlumnoId(null)} /> : <Entrada entrar={setAlumnoId} />;
}

const MAX_INTENTOS = 5;
const BLOQUEO_MS = 60_000;
const CLAVE_INTENTOS = 'scenaris-demo-intents';

/** Intentos fallidos en este dispositivo. En la app real el límite lo aplica el servidor (por IP y por usuario). */
function leerIntentos(): { fallos: number; hasta: number } {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE_INTENTOS) ?? '');
    if (typeof v?.fallos === 'number' && typeof v?.hasta === 'number') return v;
  } catch { /* sin almacenamiento: solo en memoria */ }
  return { fallos: 0, hasta: 0 };
}
function guardarIntentos(v: { fallos: number; hasta: number }) {
  try { localStorage.setItem(CLAVE_INTENTOS, JSON.stringify(v)); } catch { /* ignorar */ }
}

/** «n.sèrra2016», «N.Serra2016@escola…» → «n.serra2016» (sin mayúsculas, acentos ni dominio). */
const normalizarUsuario = (t: string) =>
  t.trim().split('@')[0].normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

function Entrada({ entrar }: { entrar: (id: string) => void }) {
  const [usuario, setUsuario] = useState('');
  const [error, setError] = useState('');
  const [intentos, setIntentos] = useState(leerIntentos);
  const [ahora, setAhora] = useState(() => Date.now());
  const bloqueado = intentos.hasta > ahora;
  useEffect(() => {
    if (!bloqueado) return;
    const t = window.setTimeout(() => setAhora(Date.now()), intentos.hasta - ahora + 50);
    return () => window.clearTimeout(t);
  }, [bloqueado, intentos.hasta, ahora]);

  const enviar = (u: string) => {
    const t = Date.now();
    setAhora(t);
    if (intentos.hasta > t) return;
    const a = ALUMNOS.find(x => normalizarUsuario(x.usuario) === normalizarUsuario(u));
    if (!a) {
      const fallos = intentos.fallos + 1;
      const nuevo = fallos >= MAX_INTENTOS ? { fallos: 0, hasta: t + BLOQUEO_MS } : { fallos, hasta: 0 };
      setIntentos(nuevo);
      guardarIntentos(nuevo);
      return setError(fallos >= MAX_INTENTOS ? '' : 'Er usatgèr non ei corrècte. Revisa-lo e torna-i.');
    }
    const limpio = { fallos: 0, hasta: 0 };
    setIntentos(limpio);
    guardarIntentos(limpio);
    entrar(a.id);
  };
  return (
    <div className="mx-auto max-w-md pt-6">
      <Tarjeta className="p-6">
        <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-petroli text-white"><KeyRound /></div>
        <h1 className="text-2xl font-extrabold">Benvengudi!</h1>
        <p className="mt-1 text-sm text-suau">Escriu er usatgèr escolar entà descobrir es scenaris.</p>
        <form className="mt-5" onSubmit={e => { e.preventDefault(); enviar(usuario); }}>
          <label htmlFor="usatger" className="text-sm font-semibold">Er usatgèr</label>
          <div className="mt-1 flex gap-2">
            <input id="usatger" value={usuario} onChange={e => { setUsuario(e.target.value); setError(''); }} placeholder="p. ex. a.sèrra2017"
              autoComplete="username" autoCapitalize="none" spellCheck={false} disabled={bloqueado}
              className="min-h-12 min-w-0 flex-1 rounded-xl px-4 text-lg ring-1 ring-linha placeholder:text-base placeholder:text-suau/70 disabled:bg-fons" />
            <Boton type="submit" disabled={bloqueado || !usuario.trim()}>Entrar</Boton>
          </div>
          <p className="mt-2 text-xs text-suau">Utiliza er usatgèr deth tòn corrèu escolar (era part abans de @).</p>
        </form>
        {bloqueado && <p role="alert" className="mt-3 rounded-xl bg-error-suau p-3 text-sm font-semibold text-error">Massa intents. Demana ajuda ath tòn tutor.</p>}
        {!bloqueado && error && <p role="alert" className="mt-2 text-sm font-semibold text-error">{error}</p>}
      </Tarjeta>
      <p className="mt-6 mb-2 text-xs font-semibold text-suau">Demo · usatgèrs d’exemple (alumnat ficticí)</p>
      <div className="flex flex-wrap gap-2">
        {['a-c-4a-1', 'a-c-4a-3', 'a-c-4b-2', 'a-c-4b-8', 'a-c-5a-2'].map(id => ALUMNOS.find(a => a.id === id)!.usuario).map(u =>
          <button key={u} type="button" disabled={bloqueado} onClick={() => enviar(u)} className="min-h-11 rounded-xl bg-superficie px-3 font-mono text-sm ring-1 ring-linha hover:bg-petroli/5 disabled:opacity-45">{u}</button>)}
      </div>
    </div>
  );
}

/*
 * Tablero del alumno. En Zite: todas las tarjetas iguales con «TRIGAT» en cada una, las no
 * disponibles mezcladas con las libres y un aviso del navegador para confirmar.
 * Aquí, tres pasos tranquilos: 1) tocar una tarjeta (solo las disponibles, grandes);
 * 2) confirmar en la barra de abajo, que dice exactamente qué y dónde; 3) pantalla de «fèt».
 * Lo no disponible va plegado al final, con el motivo.
 */
function Tablero({ alumnoId, salir }: { alumnoId: string; salir: () => void }) {
  const { estado, set, enlace, avisar } = useDemo();
  const [seleccion, setSeleccion] = useState<{ turnoId: string; esc: Escenario } | null>(null);
  const a = ALUMNOS.find(x => x.id === alumnoId)!;
  const clase = claseDe(alumnoId);
  const turnos = estado.turnos.filter(t => {
    const tri = TRIMESTRES.find(x => x.id === t.trimestreId)!;
    return !tri.cerrado && turnoAbiertoParaAlumnado({ abierto: t.abierto, forzarApertura: false, apertura: null, cierre: null, niveles: t.niveles, escenarios: t.escenarios })
      && turnoAdmiteNivel({ abierto: true, forzarApertura: false, apertura: null, cierre: null, niveles: t.niveles, escenarios: [] }, clase.nivel);
  });
  const recorrido = [
    ...HISTORICO.filter(h => h.alumnoId === alumnoId).map(h => ({ k: h.curso + h.escenarioId, cuando: h.curso, esc: escenario(h.escenarioId) })),
    ...estado.elecciones.filter(e => e.alumnoId === alumnoId).sort((x, y) => x.trimestreId.localeCompare(y.trimestreId) || x.turno - y.turno)
      .map(e => ({ k: e.id, cuando: `${trimCorto(e.trimestreId)} · Torn ${e.turno}`, esc: escenario(e.escenarioId) })),
  ];

  const confirmar = () => {
    if (!seleccion) return;
    const t = estado.turnos.find(x => x.id === seleccion.turnoId)!;
    const r = registrarEleccion(estado, { rol: 'alumno', actor: a.nombre, alumnoId, escenarioId: seleccion.esc.id, trimestreId: t.trimestreId, turno: t.numero }, enlace);
    setSeleccion(null);
    if (!r.ok) return avisar('error', r.mensaje);
    set(r.estado);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className={`mx-auto max-w-4xl ${seleccion ? 'pb-40' : ''}`}>
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-suau">{clase.nombre}</p>
          <h1 className="truncate text-2xl font-extrabold">Òla, {a.nombre.split(' ')[0]}!</h1>
        </div>
        <Boton variante="secundario" onClick={salir}><ArrowLeft size={16} /> Gésser</Boton>
      </div>

      {!turnos.length && (
        <Tarjeta className="text-center">
          <p className="text-4xl" aria-hidden>🌙</p>
          <p className="mt-2 font-bold">Ara non i a cap de torn dubèrt.</p>
          <p className="text-sm text-suau">Quan era direccion lo dubrisque, poderàs trigar eth tòn scenari.</p>
        </Tarjeta>
      )}

      {turnos.map(t => {
        const elegida = eleccionDe(estado, alumnoId, t.trimestreId, t.numero);
        const tri = TRIMESTRES.find(x => x.id === t.trimestreId)!;
        if (elegida) {
          const esc = escenario(elegida.escenarioId);
          return (
            <section key={t.id} className="mb-6" aria-label={`${tri.nombre} · ${t.nombre}`}>
              <Pasos actual={3} />
              <div className="overflow-hidden rounded-3xl bg-superficie shadow-sm ring-2 ring-ok/40">
                <div className="flex h-36 items-center justify-center text-7xl" style={{ background: esc?.color ?? '#a9b6bf' }} aria-hidden>{esc?.emoji ?? '—'}</div>
                <div className="p-5 text-center">
                  <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-ok"><PartyPopper size={18} /> Fèt! · {tri.nombre} · {t.nombre}</p>
                  <p className="mt-1 text-2xl font-extrabold">{esc?.nombre ?? 'ABSENT'}</p>
                  {esc && <p className="text-suau">{esc.espacio}</p>}
                  <p className="mt-3 text-sm text-suau">Se te cau cambiar, parla damb eth tòn tutor.</p>
                </div>
              </div>
            </section>
          );
        }
        const catalogo = ESCENARIOS.filter(e => turnoOfreceEscenario({ abierto: true, forzarApertura: false, apertura: null, cierre: null, niveles: [], escenarios: t.escenarios }, e.id))
          .map(e => {
            const n = ocupadas(estado, clase.id, e.id, t.trimestreId, t.numero);
            const hecho = realizado(estado, alumnoId, e.id);
            return { e, n, hecho, lleno: n >= CUPO };
          });
        const libres = catalogo.filter(x => !x.hecho && !x.lleno);
        const no = catalogo.filter(x => x.hecho || x.lleno);
        const sel = seleccion?.turnoId === t.id ? seleccion.esc : null;
        return (
          <section key={t.id} className="mb-8" aria-label={`${tri.nombre} · ${t.nombre}`}>
            <Pasos actual={sel ? 2 : 1} />
            <h2 className="mb-1 text-lg font-bold">{t.nombre} · triga ua aventura</h2>
            <p className="mb-3 text-sm text-suau">Pòdes trigar un scenari qu’encara non ages hèt e que age places en tua classa.</p>
            {!libres.length && <Tarjeta><p className="text-sm text-suau">Non i a places liures. Parla damb eth tòn tutor.</p></Tarjeta>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {libres.map(({ e, n }) => {
                const marcado = sel?.id === e.id;
                return (
                  <button key={e.id} type="button" aria-pressed={marcado} onClick={() => setSeleccion(marcado ? null : { turnoId: t.id, esc: e })}
                    className={`relative flex flex-col overflow-hidden rounded-3xl bg-superficie text-left shadow-sm transition ${marcado ? 'ring-4 ring-petroli' : 'ring-1 ring-linha hover:-translate-y-0.5 hover:shadow-md'}`}>
                    <span className="flex h-24 items-center justify-center text-5xl" style={{ background: e.color }} aria-hidden>{e.emoji}</span>
                    {marcado && <span className="absolute top-2 right-2 grid size-9 place-items-center rounded-full bg-white text-petroli shadow"><Check size={20} strokeWidth={3} /></span>}
                    <span className="flex flex-1 flex-col gap-1.5 p-4">
                      <span className="text-lg font-extrabold">{e.nombre}</span>
                      <span className="text-sm text-suau">{e.descripcion}</span>
                      <span className="mt-auto flex items-center gap-2 pt-1 text-xs font-semibold text-suau">
                        <span className="flex gap-1" aria-hidden>
                          {Array.from({ length: CUPO }, (_, i) => <span key={i} className={`size-3 rounded-full ${i < n ? 'bg-suau/40' : 'bg-ok'}`} />)}
                        </span>
                        {CUPO - n === 1 ? 'Demore 1 plaça' : `Demoren ${CUPO - n} places`}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            {no.length > 0 && (
              <details className="mt-3 rounded-2xl bg-superficie px-4 ring-1 ring-linha">
                <summary className="flex min-h-12 cursor-pointer items-center gap-2 text-sm font-semibold text-suau"><Lock size={15} /> Non disponibles ({no.length})</summary>
                <ul className="divide-y divide-linha pb-2">
                  {no.map(({ e, hecho }) => (
                    <li key={e.id} className="flex min-h-11 items-center gap-3 text-sm">
                      <span aria-hidden className="text-xl">{e.emoji}</span><span className="flex-1 font-semibold">{e.nombre}</span>
                      {hecho ? <Etiqueta>JA REALIZAT</Etiqueta> : <Etiqueta tono="error">COMPLÈT</Etiqueta>}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        );
      })}

      {recorrido.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-bold text-suau">Eth mèn recorregut</h2>
          <ul className="flex flex-wrap gap-2">
            {recorrido.map(r => (
              <li key={r.k} className="flex items-center gap-2 rounded-full bg-superficie py-1.5 pr-3 pl-2 text-sm ring-1 ring-linha">
                <span aria-hidden>{r.esc?.emoji ?? '—'}</span><b>{r.esc?.nombre ?? 'ABSENT'}</b><span className="text-xs text-suau">{r.cuando}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Paso 2: confirmar abajo, al alcance del pulgar; sin ventana encima. */}
      {seleccion && (
        <div className="fixed inset-x-0 bottom-0 z-50 border-t border-linha bg-superficie/95 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur" role="region" aria-label="Confirmar era eleccion">
          <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl text-2xl" style={{ background: seleccion.esc.color }} aria-hidden>{seleccion.esc.emoji}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-extrabold">{seleccion.esc.nombre}</p>
              <p className="truncate text-xs text-suau">{seleccion.esc.espacio} · un còp confirmat, non lo poderàs cambiar tu solet</p>
            </div>
            <div className="grid w-full grid-cols-[auto_1fr] gap-2 sm:w-auto">
              <Boton variante="secundario" onClick={() => setSeleccion(null)}>Tornar</Boton>
              <Boton onClick={confirmar}><Check size={16} /> Confirmar</Boton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Indicador de pasos: triga → confirma → fèt. */
function Pasos({ actual }: { actual: 1 | 2 | 3 }) {
  const pasos = ['Triga', 'Confirma', 'Fèt'];
  return (
    <ol className="mb-3 flex items-center gap-2 text-xs font-semibold" aria-label={`Pas ${actual} de 3`}>
      {pasos.map((p, i) => {
        const hecho = i + 1 < actual || actual === 3;
        return (
        <li key={p} className={`flex items-center gap-1.5 ${i + 1 <= actual ? 'text-petroli' : 'text-suau/70'}`}>
          <span className={`grid size-6 place-items-center rounded-full text-[11px] ${hecho ? 'bg-petroli text-white' : i + 1 === actual ? 'bg-petroli/15 ring-2 ring-petroli' : 'bg-fons'}`}>
            {hecho ? <Check size={13} strokeWidth={3} /> : i + 1}
          </span>
          {p}{i < 2 && <span className="mx-1 h-px w-5 bg-linha" aria-hidden />}
        </li>
        );
      })}
    </ol>
  );
}
