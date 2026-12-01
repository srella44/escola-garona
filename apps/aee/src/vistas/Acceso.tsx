import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Delete, KeyRound, ShieldCheck, X } from 'lucide-react';
import { fechaTxt, normalizarUsuario } from '@garona/reglas-aee';
import { fuente } from '../fuente';
import logoAee from '../../public/logo-aee.png?inline';
import { ErrorFuente, type Perfil } from '../fuente/tipos';
import { Boton, BotonGrande, Campo } from '../ui';

/*
 * Usuarios recordados SOLO en este dispositivo (nunca una lista pública de usuarios). Es lo único
 * personal que se guarda en el navegador; «Desbrembar» lo quita. La demo propone sus usuarios ficticios.
 */
const DEMO = fuente.demo;
const CLAVE_RECORDADOS = DEMO ? 'aee_demo_usuaris' : 'aee_usuaris';
function leerRecordados(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE_RECORDADOS) ?? 'null');
    if (Array.isArray(v)) return v.filter(x => typeof x === 'string').slice(0, 5);
  } catch { /* almacenamiento no disponible */ }
  return DEMO ? DEMO.usuarios : [];
}
function guardarRecordados(v: string[]) {
  try { localStorage.setItem(CLAVE_RECORDADOS, JSON.stringify(v.slice(0, 5))); } catch { /* sin almacenamiento */ }
}

/** Logotipo de la AEE (sin nombres de personas). Va incrustado: también funciona en la demo de un solo fichero. */
export function Marca({ alto = 32 }: { alto?: number }) {
  return <img src={logoAee} alt="AEE Escòla Garona" width={Math.round(alto * 369 / 212)} height={alto} className="block" style={{ height: alto, width: 'auto' }} />;
}

/** Franja «DEMO» (solo en el build de demostración). */
export function BannerDemo() {
  if (!DEMO) return null;
  return (
    <div className="bg-acent px-4 py-1 text-center text-xs font-semibold text-bosc">
      DEMO · donades fictives · ara ei {fechaTxt(DEMO.ahora.fecha)}, {DEMO.ahora.hora}
    </div>
  );
}

const mensaje = (e: unknown) => (e instanceof ErrorFuente ? e.message : 'Error inesperat. Torna-i a ensajar.');

export function Acceso({ entrar }: { entrar: (p: Perfil) => void }) {
  const [enviando, setEnviando] = useState(false);
  const [paso, setPaso] = useState<'usuari' | 'pin' | 'activar'>('usuari');
  const [recordados, setRecordados] = useState(leerRecordados);
  const [usuario, setUsuario] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [act, setAct] = useState({ usuario: '', codigo: '', pin: '', pin2: '' });

  const recordar = (u: string) => {
    const v = [u, ...recordados.filter(x => x !== u)];
    setRecordados(v); guardarRecordados(v);
  };
  const olvidar = (u: string) => { const v = recordados.filter(x => x !== u); setRecordados(v); guardarRecordados(v); };
  const enviarPin = (p4: string) => {
    if (enviando) return;
    setEnviando(true);
    fuente.entrar(usuario, p4)
      .then(p => { recordar(normalizarUsuario(usuario)); entrar(p); })
      .catch(e => { setError(mensaje(e)); setPin(''); })
      .finally(() => setEnviando(false));
  };
  const teclear = (d: string) => {
    if (pin.length >= 4 || enviando) return;
    const nuevo = pin + d;
    setPin(nuevo); setError('');
    if (nuevo.length === 4) enviarPin(nuevo);
  };

  // Teclado físico (escritorio): cifras y borrar.
  const teclearRef = useRef(teclear);
  teclearRef.current = teclear;
  useEffect(() => {
    if (paso !== 'pin') return;
    const tecla = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (/^\d$/.test(e.key)) teclearRef.current(e.key);
      else if (e.key === 'Backspace') setPin(x => x.slice(0, -1));
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [paso]);
  const tecla = 'h-14 rounded-xl bg-fons text-xl font-semibold text-tinta ring-1 ring-linha transition hover:bg-linha/60 active:scale-95 active:bg-bosc active:text-white motion-reduce:active:scale-100';

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-bosc px-4 py-8">
      <div className="w-full max-w-sm space-y-5 rounded-3xl bg-superficie p-6 text-tinta shadow-2xl">
        <div className="flex flex-col items-center gap-2.5 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-suau">Activitats extraescolares · Val d’Aran</p>
          <p className="py-1"><Marca alto={96} /></p>
          <p className="text-sm text-suau">Accès entàs monitors e era administracion</p>
        </div>
        {paso === 'usuari' && (
          <form onSubmit={e => { e.preventDefault(); if (usuario.trim()) { setPaso('pin'); setPin(''); setError(''); } }}>
            <h1 className="sr-only">Accès</h1>
            {recordados.length > 0 && (
              <div className="mb-4">
                <p className="mb-2 text-xs font-semibold text-suau">Tria eth tòn usuari <span className="font-normal">· recordadi en aguest dispositiu</span></p>
                <ul className="space-y-1.5">
                  {recordados.map(u => (
                    <li key={u} className="flex items-center rounded-xl border border-linha transition hover:border-tinta hover:bg-fons">
                      <button type="button" className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-3 text-left text-sm font-semibold" onClick={() => { setUsuario(u); setPaso('pin'); setPin(''); setError(''); }}>
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-bosc text-[11px] font-bold text-white">{u.slice(0, 2).toUpperCase()}</span><span className="truncate">{u}</span>
                      </button>
                      <button type="button" aria-label={`Desbrembar ${u}`} title="Desbrembar" className="grid size-11 shrink-0 place-items-center rounded-xl text-suau hover:text-tinta" onClick={() => olvidar(u)}><X size={16} /></button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <Campo etiqueta={recordados.length ? 'Un aute usuari' : 'Usuari'} autoComplete="username" autoCapitalize="none" placeholder="nòm.cognòm" value={usuario} onChange={e => setUsuario(e.target.value)} />
            <Boton type="submit" variante="oscuro" className="mt-3 w-full" disabled={!usuario.trim()}>Continuar</Boton>
            <button type="button" className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 text-sm font-semibold text-bosc" onClick={() => { setPaso('activar'); setError(''); }}>
              <KeyRound size={16} /> Prumèr accès (còdi d’activacion)
            </button>
          </form>
        )}

        {paso === 'pin' && (
          <div className="space-y-3">
            <button className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-tinta bg-fons px-3 text-left text-sm font-semibold" onClick={() => { setPaso('usuari'); setError(''); }}>
              <span className="truncate">{usuario.trim().toLowerCase()}</span>
              <span className="flex shrink-0 items-center gap-1 text-xs"><Check size={14} /> Cambiar d’usuari</span>
            </button>
            <div>
              <p className="mb-1 text-xs font-semibold text-suau">PIN</p>
              <div className="flex h-14 items-center justify-center gap-4 rounded-xl border border-linha bg-fons" aria-label={`${pin.length} de 4 chifres`} aria-live="polite">
                {[0, 1, 2, 3].map(i => <span key={i} className={`size-3 rounded-full transition ${i < pin.length ? 'bg-tinta' : 'bg-linha'}`} />)}
              </div>
            </div>
            {error && <p role="alert" className="rounded-xl bg-error-suau p-3 text-sm font-semibold text-error">{error}</p>}
            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => (
                <button key={d} onClick={() => teclear(d)} className={tecla}>{d}</button>
              ))}
              <span />
              <button onClick={() => teclear('0')} className={tecla}>0</button>
              <button aria-label="Esborrar" onClick={() => setPin(pin.slice(0, -1))} className="grid h-14 place-items-center rounded-xl text-suau hover:bg-fons"><Delete size={22} /></button>
            </div>
            <BotonGrande icono={ShieldCheck} disabled={pin.length < 4 || enviando} onClick={() => enviarPin(pin)}>{enviando ? 'Entrant…' : 'Entrar'}</BotonGrande>
          </div>
        )}

        {paso === 'activar' && (
          <form onSubmit={e => {
            e.preventDefault();
            if (enviando) return;
            setEnviando(true); setError('');
            fuente.activar(act.usuario, act.codigo, act.pin, act.pin2)
              .then(p => { recordar(normalizarUsuario(act.usuario)); entrar(p); })
              .catch(er => setError(mensaje(er)))
              .finally(() => setEnviando(false));
          }}>
            <button type="button" className="-ml-1 mb-2 flex min-h-11 items-center gap-2 text-sm font-semibold text-suau hover:text-tinta" onClick={() => { setPaso('usuari'); setError(''); }}><ArrowLeft size={16} /> Tornar</button>
            <h1 className="mb-1 text-lg font-bold tracking-tight">Prumèr accès</h1>
            <p className="mb-3 text-sm text-suau">Era administracion te balhe un còdi d’un solet usatge. Damb eth tòn usuari e eth còdi, tria eth tòn PIN.</p>
            <div className="grid gap-3">
              <Campo etiqueta="Usuari" autoCapitalize="none" value={act.usuario} onChange={e => setAct({ ...act, usuario: e.target.value })} />
              <Campo etiqueta="Còdi d’activacion" inputMode="numeric" value={act.codigo} onChange={e => setAct({ ...act, codigo: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <Campo etiqueta="PIN nau" type="password" inputMode="numeric" maxLength={4} value={act.pin} onChange={e => setAct({ ...act, pin: e.target.value })} />
                <Campo etiqueta="Repetís-lo" type="password" inputMode="numeric" maxLength={4} value={act.pin2} onChange={e => setAct({ ...act, pin2: e.target.value })} />
              </div>
            </div>
            {error && <p role="alert" className="mt-3 rounded-xl bg-error-suau p-3 text-sm font-semibold text-error">{error}</p>}
            <BotonGrande type="submit" icono={ShieldCheck} className="mt-4" disabled={enviando}>{enviando ? 'Comprovant…' : 'Activar e entrar'}</BotonGrande>
          </form>
        )}
        {DEMO && (
          <p className="rounded-xl bg-avis-suau p-3 text-xs text-avis">
            Demostracion damb donades inventades. PIN <b className="font-mono">{DEMO.pin}</b> entà toti. Prumèr accès: usuari <span className="font-mono">{DEMO.usuario}</span>, còdi <span className="font-mono">{DEMO.codigo}</span>.
          </p>
        )}
      </div>
      <p className="mt-6 text-xs text-white/70">Desvolopat per Prètzhèt Digitau</p>
      <p className="mt-1 text-[11px] text-white/45">AEE Escòla Garona · Val d’Aran</p>
    </div>
  );
}
