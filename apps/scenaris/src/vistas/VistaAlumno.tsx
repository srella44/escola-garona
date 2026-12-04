import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, KeyRound, Moon, X } from 'lucide-react';
import { CUPO, type EscenarioPublico, type VistaAlumno as DatosVista } from '@garona/reglas-escenarios';
import { fuente } from '../fuente';
import { ErrorFuente, mensajeError } from '../fuente/tipos';
import { Logo } from '../componentes/Marco';
import { Creditos } from '../componentes/Creditos';
import { IconoEsc, Plazas, varEsc } from '../componentes/Escenario';
import { Caratula } from '../componentes/Caratula';
import { Boton } from '../ui';

/*
 * Web del alumnado de 4au a 6au (9–12 años; ADR 0004): solo existe mientras la dirección tiene un turno abierto.
 * Se entra con el usuario del correo escolar; el servidor limita los intentos (por IP y por usuario).
 * Tres pasos: «1 Aventura» (tarjetas grandes, como cromos, con icono, color, una frase y las plazas),
 * «2 Confirmar» (hoja abajo) y «3 Fèt!» (hoja de celebración «Ja as triat!» con confeti solo CSS).
 * Las tarjetas no disponibles se ven apagadas («COMPLÈT», «JA REALIZAT») y no se pueden tocar.
 */
/** Cada cuánto vuelve a mirar la web cerrada si se ha abierto un turno. */
export const MIRAR_CADA_MS = 15_000;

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
  // Web cerrada (o sin turno para el alumno): se vuelve a mirar sola cada 15 s y al volver a la pestaña,
  // para que se abra en cuanto la dirección abra un turno, sin tener que recargar la página.
  const esperando = fase.f === 'barrada' || (fase.f === 'tablero' && !fase.v.torns.length);
  useEffect(() => {
    if (!esperando) return;
    const mirar = () => { if (document.visibilityState === 'visible') void cargar(); };
    document.addEventListener('visibilitychange', mirar);
    const t = window.setInterval(mirar, MIRAR_CADA_MS);
    return () => { document.removeEventListener('visibilitychange', mirar); window.clearInterval(t); };
  }, [esperando, cargar]);
  const salir = async () => { await fuente.salirAlumno().catch(() => undefined); setFase({ f: 'entrada' }); void cargar(); };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-4xl items-center justify-between px-4">
        <Logo subtitulo="Era mia aventura" />
        {tornar && <Boton variante="secundario" onClick={tornar}>Professorat</Boton>}
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-2 pb-8">
        {aviso && <p role="alert" className="mb-3 rounded-3xl bg-error-suau p-3 text-sm font-bold text-error">{aviso}</p>}
        {fase.f === 'cargando' && <p className="text-sm font-semibold text-suau" role="status">Cargant…</p>}
        {fase.f === 'barrada' && (
          <div className="mx-auto mt-6 max-w-md rounded-[2rem] border-2 border-linha bg-superficie p-6 text-center">
            <span className="inclinat-e mx-auto grid size-16 place-items-center rounded-3xl bg-blau-suau text-blau" aria-hidden><Moon size={32} /></span>
            <h1 className="mt-4 text-2xl font-black">Era web ei barrada</h1>
            <p className="mt-1 text-[15px] font-semibold text-suau">Ara non i a cap de torn dubèrt. Quan era direccion lo dubrisque, poderàs triar eth tòn scenari.</p>
            <Boton variante="secundario" className="mt-4" onClick={() => void cargar()}>Tornar a mirar</Boton>
          </div>
        )}
        {fase.f === 'entrada' && <Entrada entrar={() => void cargar()} />}
        {fase.f === 'tablero' && <Tablero v={fase.v} salir={() => void salir()} recargar={cargar} setAviso={setAviso} />}
      </main>
      <Creditos />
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
      <div className="rounded-[2rem] border-2 border-linha bg-superficie p-6">
        <span className="inclinat-e mb-4 grid size-14 place-items-center rounded-3xl bg-sorelh text-tinta" aria-hidden><KeyRound size={26} /></span>
        <h1 className="text-3xl font-black">Benvengudi!</h1>
        <p className="mt-1 text-[15px] font-semibold text-suau">Escriu er usatgèr escolar entà descobrir es aventures.</p>
        <form className="mt-5" onSubmit={e => { e.preventDefault(); void enviar(usuario); }}>
          <label htmlFor="usatger" className="text-sm font-extrabold">Er usatgèr</label>
          <div className="mt-1 flex gap-2">
            <input id="usatger" value={usuario} onChange={e => { setUsuario(e.target.value); setError(''); }} placeholder="p. ex. a.serra2017"
              autoComplete="username" autoCapitalize="none" spellCheck={false} disabled={bloqueado}
              className="min-h-13 min-w-0 flex-1 rounded-2xl border-2 border-linha px-4 text-lg font-bold outline-none placeholder:text-base placeholder:font-semibold placeholder:text-suau/70 focus:border-blau/60 disabled:bg-fons" />
            <Boton type="submit" variante="accio" className="min-h-13 px-5 text-base" disabled={bloqueado || enviando || !usuario.trim()}>Entrar</Boton>
          </div>
          <p className="mt-2 text-xs font-semibold text-suau">Utiliza er usatgèr deth tòn corrèu escolar (era part abans de @).</p>
        </form>
        {error && <p role="alert" className={`mt-3 rounded-2xl p-3 text-sm font-bold ${bloqueado ? 'bg-error-suau text-error' : 'text-error'}`}>{error}</p>}
      </div>
      {fuente.demo && (
        <>
          <p className="mt-6 mb-2 text-xs font-bold text-suau">Demo · usatgèrs d’exemple (alumnat ficticí)</p>
          <div className="flex flex-wrap gap-2">
            {fuente.demo.usuariosAlumnos.map(u =>
              <button key={u} type="button" disabled={bloqueado} onClick={() => void enviar(u)} className="min-h-11 rounded-2xl border-2 border-linha bg-superficie px-3 font-mono text-sm hover:bg-fons disabled:opacity-45">{u}</button>)}
          </div>
        </>
      )}
    </div>
  );
}

function Tablero({ v, salir, recargar, setAviso }: { v: DatosVista; salir: () => void; recargar: () => Promise<void>; setAviso: (t: string) => void }) {
  const [seleccion, setSeleccion] = useState<{ turnoId: string; esc: EscenarioPublico } | null>(null);
  const [fet, setFet] = useState<{ esc: EscenarioPublico; torn: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const escenarioDe = (id: string | null) => v.escenaris.find(e => e.escenarioId === id);
  /** Lo que necesita la carátula de un escenario público. */
  const car = (e: EscenarioPublico) => ({ id: e.escenarioId, nombre: e.nombre, color: e.color, icono: e.icono, caratula: e.caratula });
  const nom = v.alumne.nom.split(' ')[0];

  const confirmar = async () => {
    if (!seleccion || enviando) return;
    setEnviando(true);
    const torn = v.torns.find(t => t.id === seleccion.turnoId);
    try {
      await fuente.triar(seleccion.turnoId, seleccion.esc.escenarioId);
      setAviso('');
      setFet({ esc: seleccion.esc, torn: torn?.nom ?? '' });
    } catch (e) { setAviso(mensajeError(e)); }
    setSeleccion(null);
    setEnviando(false);
    await recargar();
    window.scrollTo({ top: 0 });
  };

  return (
    <div className={seleccion ? 'pb-44' : ''}>
      <div className="mb-4 flex items-center gap-3">
        <span className="inclinat-e grid size-12 shrink-0 place-items-center rounded-2xl bg-sorelh text-xl font-black text-tinta" aria-hidden>{nom[0]}</span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl leading-tight font-black">Bon dia, {nom}!</h1>
          <p className="text-sm font-semibold text-suau">{v.alumne.classe}</p>
        </div>
        <Boton variante="secundario" onClick={salir}><ArrowLeft size={16} /> Gésser</Boton>
      </div>

      {!v.torns.length && (
        <div className="rounded-[2rem] border-2 border-linha bg-superficie p-6 text-center">
          <Moon className="mx-auto text-blau" size={36} aria-hidden />
          <p className="mt-2 text-lg font-black">Ara non i a cap de torn dubèrt entà tu.</p>
          <p className="text-sm font-semibold text-suau">Quan era direccion lo dubrisque, poderàs triar eth tòn scenari.</p>
        </div>
      )}

      {v.torns.map(t => {
        if (t.eleccio) {
          const esc = escenarioDe(t.eleccio.escenariId);
          return (
            <section key={t.id} className="mb-8" aria-label={`${t.trimestre} · ${t.nom}`}>
              <Pasos actual={3} />
              <div className="overflow-hidden rounded-[2rem] border-2 border-linha bg-superficie" style={varEsc(esc)}>
                {esc ? (
                  <div className="esc-fons flex justify-center px-6 pt-6 pb-2"><Caratula e={car(esc)} forma={v.forma} mida="lg" className="max-w-56" /></div>
                ) : (
                  <div className="cromo-art grid h-36 place-items-center">
                    <span className="gran-icona esc-icono relative z-10 grid size-20 place-items-center rounded-[28px]"><IconoEsc e={esc} size={42} strokeWidth={2.1} /></span>
                  </div>
                )}
                <div className="p-5 text-center">
                  <p className="text-sm font-black text-ok">Fèt! · {t.trimestre} · {t.nom}</p>
                  <p className="esc-tinta mt-1 text-3xl font-black">{esc?.nombre ?? 'ABSENT'}</p>
                  {esc && <p className="font-semibold text-suau">{esc.espacio}</p>}
                  <p className="mt-3 text-sm font-semibold text-suau">Se te cau cambiar, parla damb eth tòn tutor.</p>
                </div>
              </div>
            </section>
          );
        }
        const sel = seleccion?.turnoId === t.id ? seleccion.esc : null;
        const disponibles = t.opcions.filter(x => !x.realizado && !x.lleno).length;
        return (
          <section key={t.id} className="mb-8" aria-label={`${t.trimestre} · ${t.nom}`}>
            <Pasos actual={sel ? 2 : 1} />
            <h2 className="mb-1 text-[1.35rem] leading-tight font-black">{t.nom} · Quina aventura vòs?</h2>
            <p className="mb-4 text-sm font-semibold text-suau">Tria un scenari qu’encara non ages hèt e que age places en tua classa.</p>
            {!disponibles && <p className="mb-3 rounded-3xl bg-avis-suau p-3 text-sm font-bold text-avis">Non i a places liures. Parla damb eth tòn tutor.</p>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[...t.opcions].sort((x, y) => Number(x.realizado || x.lleno) - Number(y.realizado || y.lleno)).map(e => {
                const marcado = sel?.escenarioId === e.escenarioId;
                const off = e.realizado || e.lleno;
                return (
                  <button key={e.escenarioId} type="button" aria-pressed={marcado} disabled={off} style={varEsc(e)}
                    aria-label={`${e.nombre}${e.realizado ? ', ja realizat' : e.lleno ? ', complèt' : ''}`}
                    onClick={() => setSeleccion(marcado ? null : { turnoId: t.id, esc: e })}
                    className={`cromo relative flex flex-col overflow-hidden rounded-[1.75rem] border-2 border-linha bg-superficie text-left disabled:cursor-not-allowed ${marcado ? 'cromo-sel' : ''} ${off ? 'opacity-60 grayscale-[.7]' : ''}`}>
                    {marcado && <span className="absolute top-2 right-2 z-10 grid size-8 place-items-center rounded-full bg-irange text-white shadow"><Check size={18} strokeWidth={3} /></span>}
                    <span className="esc-fons block px-3.5 pt-3.5 pb-1"><Caratula e={car(e)} forma={v.forma} peu={false} /></span>
                    <span className="flex flex-1 flex-col gap-1 p-3">
                      <span className="nom-esc text-[17px] leading-tight font-black">{e.nombre}</span>
                      <span className="line-clamp-3 text-[13px] leading-snug font-semibold text-suau">{e.descripcion}</span>
                      <span className="mt-auto pt-1.5"><Plazas n={e.ocupadas} cupo={CUPO} realizado={e.realizado} /></span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}

      {v.recorregut.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-lg font-black">Eth mèn recorregut</h2>
          <ul className="flex flex-wrap gap-2">
            {v.recorregut.map((r, i) => {
              const esc = escenarioDe(r.escenariId);
              return (
                <li key={i} className="flex items-center gap-2 rounded-full border-2 border-linha bg-superficie py-1 pr-3 pl-1 text-sm" style={varEsc(esc)}>
                  <span className="esc-icono grid size-7 place-items-center rounded-full" aria-hidden><IconoEsc e={esc} size={15} /></span>
                  <b className="font-black">{esc?.nombre ?? 'ABSENT'}</b><span className="text-xs font-semibold text-suau">{r.quan}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {seleccion && (
        <div className="puja fixed inset-x-2 bottom-2 z-50 mx-auto max-w-xl rounded-[2rem] border-2 border-linha bg-superficie px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-10px_30px_rgb(0_0_0/0.14)]" role="region" aria-label="Confirmar era eleccion" style={varEsc(seleccion.esc)}>
          <div className="flex items-center gap-3">
            <span className="esc-icono inclinat-e grid size-14 shrink-0 place-items-center rounded-[20px]" aria-hidden><IconoEsc e={seleccion.esc} size={28} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black tracking-wide text-suau uppercase">2 · Confirmar</p>
              <p className="esc-tinta truncate text-xl font-black">{seleccion.esc.nombre}</p>
              <p className="truncate text-xs font-semibold text-suau">{seleccion.esc.espacio} · dempús non lo poderàs cambiar tu solet</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-[auto_1fr] gap-2">
            <Boton variante="secundario" className="min-h-12" onClick={() => setSeleccion(null)}>Tornar</Boton>
            <Boton variante="accio" className="min-h-12 text-base" disabled={enviando} onClick={() => void confirmar()}><Check size={18} strokeWidth={3} /> Confirmar</Boton>
          </div>
        </div>
      )}
      {fet && <Celebracion esc={fet.esc} torn={fet.torn} onCerrar={() => setFet(null)} />}
    </div>
  );
}

/** «3 Fèt!»: hoja de celebración con confeti (CSS; quieto con «reducir movimiento»). */
function Celebracion({ esc, torn, onCerrar }: { esc: EscenarioPublico; torn: string; onCerrar: () => void }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [onCerrar]);
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-tinta/35 p-2 sm:items-center" onClick={onCerrar}>
      <div role="dialog" aria-modal="true" aria-label="Ja as triat!" style={varEsc(esc)} onClick={e => e.stopPropagation()}
        className="puja relative w-full max-w-md overflow-hidden rounded-[2.25rem] bg-superficie px-5 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center shadow-2xl">
        <div className="confeti" aria-hidden>{Array.from({ length: 16 }, (_, i) => <i key={i} />)}</div>
        <button type="button" aria-label="Barrar" onClick={onCerrar} className="absolute top-3 right-3 z-10 grid size-11 place-items-center rounded-full hover:bg-fons"><X size={20} /></button>
        <div className="relative mx-auto mb-5 size-20">
          <span className="salt gran-icona esc-icono grid size-20 place-items-center rounded-[28px]"><IconoEsc e={esc} size={40} /></span>
          <span className="absolute -right-2.5 -bottom-2 grid size-9 place-items-center rounded-full bg-ok-viu text-white shadow-[0_0_0_4px_#fff]"><Check size={20} strokeWidth={3} /></span>
        </div>
        <Pasos actual={3} centrat />
        <h2 className="relative text-[2rem] leading-tight font-black text-blau">Ja as triat!</h2>
        <p className="relative mt-1 text-lg font-extrabold">Vas a <span className="esc-tinta">{esc.nombre}</span>{torn ? ` · ${torn}` : ''}</p>
        <p className="relative mt-1 text-sm font-semibold text-suau">Se te cau cambiar, parla damb eth tòn tutor.</p>
        <Boton variante="accio" className="relative mt-4 min-h-12 w-full text-lg" onClick={onCerrar}>D’acòrd!</Boton>
      </div>
    </div>
  );
}

/** Pasos: «1 Aventura · 2 Confirmar · 3 Fèt!». */
function Pasos({ actual, centrat = false }: { actual: 1 | 2 | 3; centrat?: boolean }) {
  const pasos = ['Aventura', 'Confirmar', 'Fèt!'];
  return (
    <ol className={`mb-3 flex gap-1.5 ${centrat ? 'relative justify-center' : ''}`} aria-label={`Pas ${actual} de 3`}>
      {pasos.map((p, i) => {
        const on = i + 1 === actual;
        const hecho = i + 1 < actual;
        return (
          <li key={p} aria-current={on ? 'step' : undefined}
            className={`flex h-8 flex-1 items-center justify-center gap-1 rounded-full border-2 px-2 text-xs font-black whitespace-nowrap ${centrat ? 'max-w-28' : ''} ${on ? 'border-sorelh bg-sorelh text-tinta' : hecho ? 'border-linha bg-superficie text-ok' : 'border-linha bg-superficie text-suau'}`}>
            {(hecho || (on && actual === 3)) && <Check size={13} strokeWidth={3} />}{i + 1} {p}
          </li>
        );
      })}
    </ol>
  );
}
