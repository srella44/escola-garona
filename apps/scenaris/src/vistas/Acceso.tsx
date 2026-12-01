import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Delete, KeyRound, MountainSnow, ShieldCheck, X } from 'lucide-react';
import { normalizarUsuario } from '@garona/acceso';
import { fuente } from '../fuente';
import { mensajeError, type Perfil } from '../fuente/tipos';
import { Boton, Campo } from '../ui';

/*
 * Acceso del profesorado: usuario + PIN de 4 cifras con teclado grande (como la AEE). Los usuarios
 * recordados se guardan SOLO en este dispositivo (nunca hay una lista pública de usuarios);
 * «Desbrembar» los quita. Primer acceso: código de un solo uso que da la administración.
 */
const CLAVE_RECORDADOS = 'scenaris_usuaris';
function leerRecordados(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE_RECORDADOS) ?? 'null');
    if (Array.isArray(v)) return v.filter(x => typeof x === 'string').slice(0, 5);
  } catch { /* almacenamiento no disponible */ }
  return [];
}
function guardarRecordados(v: string[]) {
  try { localStorage.setItem(CLAVE_RECORDADOS, JSON.stringify(v.slice(0, 5))); } catch { /* sin almacenamiento */ }
}

export function Logo({ claro = false }: { claro?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <span className={`grid size-9 place-items-center rounded-xl ${claro ? 'bg-petroli text-white' : 'bg-white text-petroli'}`}><MountainSnow size={20} /></span>
      <span className="leading-tight">
        <span className="block text-sm font-extrabold">Scenaris</span>
        <span className={`block text-xs ${claro ? 'text-suau' : 'text-white/75'}`}>Escòla Garona</span>
      </span>
    </span>
  );
}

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
      .catch(e => { setError(mensajeError(e)); setPin(''); })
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
  const tecla = 'h-14 rounded-xl bg-fons text-xl font-bold text-tinta ring-1 ring-linha transition hover:bg-linha/60 active:scale-95 active:bg-petroli active:text-white motion-reduce:active:scale-100';

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-petroli px-4 py-8">
      <div className="w-full max-w-sm space-y-5 rounded-3xl bg-superficie p-6 text-tinta shadow-2xl">
        <div className="flex flex-col items-center gap-2 text-center">
          <Logo claro />
          <p className="text-sm text-suau">Avaloracion des scenaris · accès entath professorat</p>
        </div>
        {paso === 'usuari' && (
          <form onSubmit={e => { e.preventDefault(); if (usuario.trim()) { setPaso('pin'); setPin(''); setError(''); } }}>
            <h1 className="sr-only">Accès</h1>
            {recordados.length > 0 && (
              <div className="mb-4">
                <p className="mb-2 text-xs font-semibold text-suau">Tria eth tòn usatgèr <span className="font-normal">· recordadi en aguest dispositiu</span></p>
                <ul className="space-y-1.5">
                  {recordados.map(u => (
                    <li key={u} className="flex items-center rounded-xl ring-1 ring-linha transition hover:bg-fons">
                      <button type="button" className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-3 text-left text-sm font-semibold" onClick={() => { setUsuario(u); setPaso('pin'); setPin(''); setError(''); }}>
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-petroli text-[11px] font-bold text-white">{u.slice(0, 2).toUpperCase()}</span><span className="truncate">{u}</span>
                      </button>
                      <button type="button" aria-label={`Desbrembar ${u}`} title="Desbrembar" className="grid size-11 shrink-0 place-items-center rounded-xl text-suau hover:text-tinta" onClick={() => olvidar(u)}><X size={16} /></button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <Campo etiqueta={recordados.length ? 'Un aute usatgèr' : 'Usatgèr'} autoComplete="username" autoCapitalize="none" placeholder="nòm.cognòm" value={usuario} onChange={e => setUsuario(e.target.value)} />
            <Boton type="submit" className="mt-3 w-full" disabled={!usuario.trim()}>Continuar</Boton>
            <button type="button" className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 text-sm font-semibold text-petroli" onClick={() => { setPaso('activar'); setError(''); }}>
              <KeyRound size={16} /> Prumèr accès (còdi d’activacion)
            </button>
          </form>
        )}
        {paso === 'pin' && (
          <div className="space-y-3">
            <button type="button" className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl bg-fons px-3 text-left text-sm font-semibold ring-1 ring-tinta/40" onClick={() => { setPaso('usuari'); setError(''); }}>
              <span className="truncate">{usuario.trim().toLowerCase()}</span>
              <span className="flex shrink-0 items-center gap-1 text-xs"><Check size={14} /> Cambiar d’usatgèr</span>
            </button>
            <div>
              <p className="mb-1 text-xs font-semibold text-suau">PIN</p>
              <div className="flex h-14 items-center justify-center gap-4 rounded-xl bg-fons ring-1 ring-linha" aria-label={`${pin.length} de 4 chifres`} aria-live="polite">
                {[0, 1, 2, 3].map(i => <span key={i} className={`size-3 rounded-full transition ${i < pin.length ? 'bg-tinta' : 'bg-linha'}`} />)}
              </div>
            </div>
            {error && <p role="alert" className="rounded-xl bg-error-suau p-3 text-sm font-semibold text-error">{error}</p>}
            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => <button key={d} type="button" onClick={() => teclear(d)} className={tecla}>{d}</button>)}
              <span />
              <button type="button" onClick={() => teclear('0')} className={tecla}>0</button>
              <button type="button" aria-label="Esborrar" onClick={() => setPin(pin.slice(0, -1))} className="grid h-14 place-items-center rounded-xl text-suau hover:bg-fons"><Delete size={22} /></button>
            </div>
            <Boton className="w-full" disabled={pin.length < 4 || enviando} onClick={() => enviarPin(pin)}><ShieldCheck size={18} /> {enviando ? 'Entrant…' : 'Entrar'}</Boton>
          </div>
        )}
        {paso === 'activar' && (
          <form onSubmit={e => {
            e.preventDefault();
            if (enviando) return;
            setEnviando(true); setError('');
            fuente.activar(act.usuario, act.codigo, act.pin, act.pin2)
              .then(p => { recordar(normalizarUsuario(act.usuario)); entrar(p); })
              .catch(er => setError(mensajeError(er)))
              .finally(() => setEnviando(false));
          }}>
            <button type="button" className="-ml-1 mb-2 flex min-h-11 items-center gap-2 text-sm font-semibold text-suau hover:text-tinta" onClick={() => { setPaso('usuari'); setError(''); }}><ArrowLeft size={16} /> Tornar</button>
            <h1 className="mb-1 text-lg font-bold">Prumèr accès</h1>
            <p className="mb-3 text-sm text-suau">Era administracion te balhe un còdi d’un solet usatge. Damb eth tòn usatgèr e eth còdi, tria eth tòn PIN.</p>
            <div className="grid gap-3">
              <Campo etiqueta="Usatgèr" autoCapitalize="none" value={act.usuario} onChange={e => setAct({ ...act, usuario: e.target.value })} />
              <Campo etiqueta="Còdi d’activacion" inputMode="numeric" value={act.codigo} onChange={e => setAct({ ...act, codigo: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <Campo etiqueta="PIN nau" type="password" inputMode="numeric" maxLength={4} value={act.pin} onChange={e => setAct({ ...act, pin: e.target.value })} />
                <Campo etiqueta="Repetís-lo" type="password" inputMode="numeric" maxLength={4} value={act.pin2} onChange={e => setAct({ ...act, pin2: e.target.value })} />
              </div>
            </div>
            {error && <p role="alert" className="mt-3 rounded-xl bg-error-suau p-3 text-sm font-semibold text-error">{error}</p>}
            <Boton type="submit" className="mt-4 w-full" disabled={enviando}><ShieldCheck size={18} /> {enviando ? 'Comprovant…' : 'Activar e entrar'}</Boton>
          </form>
        )}
      </div>
      <a href="/alumnat" className="mt-6 min-h-11 px-3 py-3 text-sm font-semibold text-white/85 underline underline-offset-4">Ès alumne? Entra ena web der alumnat</a>
    </div>
  );
}
