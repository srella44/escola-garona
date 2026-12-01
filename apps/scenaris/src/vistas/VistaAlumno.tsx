import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, KeyRound, Lock, Moon, PartyPopper } from 'lucide-react';
import { CUPO, type EscenarioPublico, type VistaAlumno as DatosVista } from '@garona/reglas-escenarios';
import { fuente } from '../fuente';
import { ErrorFuente, mensajeError } from '../fuente/tipos';
import { Logo } from './Acceso';
import { Boton, Etiqueta, Tarjeta } from '../ui';

/*
 * Web del alumnado de 4au a 6au (ADR 0004): solo existe mientras la dirección tiene un turno abierto.
 * Se entra con el usuario del correo escolar; el servidor limita los intentos (por IP y por usuario).
 * Tres pasos tranquilos: tocar una tarjeta (solo las disponibles), confirmar abajo y «Fèt».
 */
type Fase = { f: 'cargando' } | { f: 'barrada' } | { f: 'entrada' } | { f: 'tablero'; v: DatosVista };

export function WebAlumnat({ tornar }: { tornar?: () => void }) {
  const [fase, setFase] = useState<Fase>({ f: 'cargando' });
  const [aviso, setAviso] = useState('');
  const cargar = useCallback(async () => {
    try {
      const w = await fuente.webAlumnat();
      if (!w.obert) return setFase({ f: 'barrada' });
      if (!w.sessio) return setFase({ f: 'entrada' });
      const v = await fuente.vistaAlumno();
      setFase(v.obert ? { f: 'tablero', v } : { f: 'barrada' });
    } catch (e) {
      if (e instanceof ErrorFuente && e.estado === 401) setFase({ f: 'entrada' });
      else setAviso(mensajeError(e));
    }
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);
  const salir = async () => { await fuente.salirAlumno().catch(() => undefined); setFase({ f: 'entrada' }); void cargar(); };

  return (
    <div className="min-h-dvh bg-fons">
      <header className="bg-petroli text-white">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4">
          <Logo />
          {tornar && <Boton variante="secundario" onClick={tornar}>Professorat</Boton>}
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-5">
        {aviso && <p role="alert" className="mb-3 rounded-xl bg-error-suau p-3 text-sm font-semibold text-error">{aviso}</p>}
        {fase.f === 'cargando' && <p className="text-sm text-suau" role="status">Cargant…</p>}
        {fase.f === 'barrada' && (
          <Tarjeta className="mx-auto max-w-md p-6 text-center">
            <Moon className="mx-auto text-suau" size={40} aria-hidden />
            <h1 className="mt-3 text-xl font-extrabold">Era web ei barrada</h1>
            <p className="mt-1 text-sm text-suau">Ara non i a cap de torn dubèrt. Quan era direccion lo dubrisque, poderàs trigar eth tòn scenari.</p>
            <Boton variante="secundario" className="mt-4" onClick={() => void cargar()}>Tornar a mirar</Boton>
          </Tarjeta>
        )}
        {fase.f === 'entrada' && <Entrada entrar={() => void cargar()} />}
        {fase.f === 'tablero' && <Tablero v={fase.v} salir={() => void salir()} recargar={cargar} setAviso={setAviso} />}
      </main>
    </div>
  );
}

function Entrada({ entrar }: { entrar: () => void }) {
  const [usuario, setUsuario] = useState('');
  const [error, setError] = useState('');
  const [bloqueado, setBloqueado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const enviar = async (u: string) => {
    setEnviando(true); setError('');
    try {
      await fuente.entrarAlumno(u);
      entrar();
    } catch (e) {
      const bloq = e instanceof ErrorFuente && e.estado === 429;
      setBloqueado(bloq);
      setError(mensajeError(e));
      if (bloq) window.setTimeout(() => setBloqueado(false), 60_000);
    } finally { setEnviando(false); }
  };
  return (
    <div className="mx-auto max-w-md pt-2">
      <Tarjeta className="p-6">
        <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-petroli text-white"><KeyRound /></div>
        <h1 className="text-2xl font-extrabold">Benvengudi!</h1>
        <p className="mt-1 text-sm text-suau">Escriu er usatgèr escolar entà descobrir es scenaris.</p>
        <form className="mt-5" onSubmit={e => { e.preventDefault(); void enviar(usuario); }}>
          <label htmlFor="usatger" className="text-sm font-semibold">Er usatgèr</label>
          <div className="mt-1 flex gap-2">
            <input id="usatger" value={usuario} onChange={e => { setUsuario(e.target.value); setError(''); }} placeholder="p. ex. a.serra2017"
              autoComplete="username" autoCapitalize="none" spellCheck={false} disabled={bloqueado}
              className="min-h-12 min-w-0 flex-1 rounded-xl px-4 text-lg ring-1 ring-linha placeholder:text-base placeholder:text-suau/70 disabled:bg-fons" />
            <Boton type="submit" disabled={bloqueado || enviando || !usuario.trim()}>Entrar</Boton>
          </div>
          <p className="mt-2 text-xs text-suau">Utiliza er usatgèr deth tòn corrèu escolar (era part abans de @).</p>
        </form>
        {error && <p role="alert" className={`mt-3 rounded-xl p-3 text-sm font-semibold ${bloqueado ? 'bg-error-suau text-error' : 'text-error'}`}>{error}</p>}
      </Tarjeta>
      {fuente.demo && (
        <>
          <p className="mt-6 mb-2 text-xs font-semibold text-suau">Demo · usatgèrs d’exemple (alumnat ficticí)</p>
          <div className="flex flex-wrap gap-2">
            {fuente.demo.usuariosAlumnos.map(u =>
              <button key={u} type="button" disabled={bloqueado} onClick={() => void enviar(u)} className="min-h-11 rounded-xl bg-superficie px-3 font-mono text-sm ring-1 ring-linha hover:bg-petroli/5 disabled:opacity-45">{u}</button>)}
          </div>
        </>
      )}
    </div>
  );
}

function Tablero({ v, salir, recargar, setAviso }: { v: DatosVista; salir: () => void; recargar: () => Promise<void>; setAviso: (t: string) => void }) {
  const [seleccion, setSeleccion] = useState<{ turnoId: string; esc: EscenarioPublico } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const escenarioDe = (id: string | null) => v.escenaris.find(e => e.escenarioId === id);

  const confirmar = async () => {
    if (!seleccion || enviando) return;
    setEnviando(true);
    try {
      await fuente.trigar(seleccion.turnoId, seleccion.esc.escenarioId);
      setAviso('');
    } catch (e) { setAviso(mensajeError(e)); }
    setSeleccion(null);
    setEnviando(false);
    await recargar();
    window.scrollTo({ top: 0 });
  };

  return (
    <div className={seleccion ? 'pb-40' : ''}>
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-suau">{v.alumne.classe}</p>
          <h1 className="truncate text-2xl font-extrabold">Òla, {v.alumne.nom.split(' ')[0]}!</h1>
        </div>
        <Boton variante="secundario" onClick={salir}><ArrowLeft size={16} /> Gésser</Boton>
      </div>

      {!v.torns.length && (
        <Tarjeta className="text-center">
          <p className="text-4xl" aria-hidden>🌙</p>
          <p className="mt-2 font-bold">Ara non i a cap de torn dubèrt entà tu.</p>
          <p className="text-sm text-suau">Quan era direccion lo dubrisque, poderàs trigar eth tòn scenari.</p>
        </Tarjeta>
      )}

      {v.torns.map(t => {
        if (t.eleccio) {
          const esc = escenarioDe(t.eleccio.escenariId);
          return (
            <section key={t.id} className="mb-6" aria-label={`${t.trimestre} · ${t.nom}`}>
              <Pasos actual={3} />
              <div className="overflow-hidden rounded-3xl bg-superficie shadow-sm ring-2 ring-ok/40">
                <div className="flex h-32 items-center justify-center text-7xl" style={{ background: esc?.color ?? '#a9b6bf' }} aria-hidden>{esc?.emoji ?? '—'}</div>
                <div className="p-5 text-center">
                  <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-ok"><PartyPopper size={18} /> Fèt! · {t.trimestre} · {t.nom}</p>
                  <p className="mt-1 text-2xl font-extrabold">{esc?.nombre ?? 'ABSENT'}</p>
                  {esc && <p className="text-suau">{esc.espacio}</p>}
                  <p className="mt-3 text-sm text-suau">Se te cau cambiar, parla damb eth tòn tutor.</p>
                </div>
              </div>
            </section>
          );
        }
        const libres = t.opcions.filter(x => !x.realizado && !x.lleno);
        const no = t.opcions.filter(x => x.realizado || x.lleno);
        const sel = seleccion?.turnoId === t.id ? seleccion.esc : null;
        return (
          <section key={t.id} className="mb-8" aria-label={`${t.trimestre} · ${t.nom}`}>
            <Pasos actual={sel ? 2 : 1} />
            <h2 className="mb-1 text-lg font-bold">{t.nom} · triga ua aventura</h2>
            <p className="mb-3 text-sm text-suau">Pòdes trigar un scenari qu’encara non ages hèt e que age places en tua classa.</p>
            {!libres.length && <Tarjeta><p className="text-sm text-suau">Non i a places liures. Parla damb eth tòn tutor.</p></Tarjeta>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {libres.map(e => {
                const marcado = sel?.escenarioId === e.escenarioId;
                const n = e.ocupadas;
                return (
                  <button key={e.escenarioId} type="button" aria-pressed={marcado} onClick={() => setSeleccion(marcado ? null : { turnoId: t.id, esc: e })}
                    className={`relative flex flex-col overflow-hidden rounded-3xl bg-superficie text-left shadow-sm transition ${marcado ? 'ring-4 ring-petroli' : 'ring-1 ring-linha hover:-translate-y-0.5 hover:shadow-md'}`}>
                    <span className="flex h-20 items-center justify-center text-5xl" style={{ background: e.color }} aria-hidden>{e.emoji}</span>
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
                  {no.map(e => (
                    <li key={e.escenarioId} className="flex min-h-11 items-center gap-3 text-sm">
                      <span aria-hidden className="text-xl">{e.emoji}</span><span className="flex-1 font-semibold">{e.nombre}</span>
                      {e.realizado ? <Etiqueta>JA REALIZAT</Etiqueta> : <Etiqueta tono="error">COMPLÈT</Etiqueta>}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        );
      })}

      {v.recorregut.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-bold text-suau">Eth mèn recorregut</h2>
          <ul className="flex flex-wrap gap-2">
            {v.recorregut.map((r, i) => {
              const esc = escenarioDe(r.escenariId);
              return (
                <li key={i} className="flex items-center gap-2 rounded-full bg-superficie py-1.5 pr-3 pl-2 text-sm ring-1 ring-linha">
                  <span aria-hidden>{esc?.emoji ?? '—'}</span><b>{esc?.nombre ?? 'ABSENT'}</b><span className="text-xs text-suau">{r.quan}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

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
              <Boton disabled={enviando} onClick={() => void confirmar()}><Check size={16} /> Confirmar</Boton>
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
