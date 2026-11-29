import { useState } from 'react';
import { ArrowLeft, Delete, KeyRound, User, X } from 'lucide-react';
import { fechaTxt, normalizarUsuario } from '@garona/reglas-aee';
import { fuente } from '../fuente';
import { ErrorFuente, type Perfil } from '../fuente/tipos';
import { Boton, Campo } from '../ui';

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

export function Marca({ claro = false }: { claro?: boolean }) {
  return (
    <span className={`inline-flex items-baseline gap-1 rounded-xl px-2.5 py-1 font-extrabold tracking-tight ${claro ? 'bg-white text-marca' : 'bg-marca text-white'}`}>
      AEE<span className={`text-[10px] font-bold uppercase tracking-wider ${claro ? 'text-marca-clar' : 'text-white/70'}`}>extraescolars</span>
    </span>
  );
}

/** Franja «DEMO» (solo en el build de demostración). */
export function BannerDemo() {
  if (!DEMO) return null;
  return (
    <div className="bg-acent px-4 py-1 text-center text-xs font-semibold text-marca-fosc">
      DEMO · donades ficticies · ara ei {fechaTxt(DEMO.ahora.fecha)}, {DEMO.ahora.hora}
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
  const teclear = (d: string) => {
    if (pin.length >= 4 || enviando) return;
    const nuevo = pin + d;
    setPin(nuevo); setError('');
    if (nuevo.length === 4) {
      setEnviando(true);
      fuente.entrar(usuario, nuevo)
        .then(p => { recordar(normalizarUsuario(usuario)); entrar(p); })
        .catch(e => { setError(mensaje(e)); setPin(''); })
        .finally(() => setEnviando(false));
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center bg-fons px-4 pb-6 pt-10">
      <Marca />
      <p className="mt-2 text-sm text-suau">Gestion d’activitats e monitors</p>
      <div className="mt-6 w-full max-w-sm rounded-3xl bg-superficie p-5 text-tinta shadow-sm ring-1 ring-linha">
        {paso === 'usuari' && (
          <form onSubmit={e => { e.preventDefault(); if (usuario.trim()) { setPaso('pin'); setPin(''); setError(''); } }}>
            <h1 className="mb-3 flex items-center gap-2 text-lg font-bold"><User size={18} /> Accès</h1>
            {recordados.length > 0 && (
              <div className="mb-4">
                <p className="mb-1 text-xs font-semibold text-suau">Entrar coma (recordadi en aguest dispositiu)</p>
                <ul className="space-y-1.5">
                  {recordados.map(u => (
                    <li key={u} className="flex items-center gap-1 rounded-xl bg-fons">
                      <button type="button" className="flex min-h-11 flex-1 items-center gap-2 px-3 text-left text-sm font-semibold" onClick={() => { setUsuario(u); setPaso('pin'); setPin(''); setError(''); }}>
                        <span className="grid size-8 place-items-center rounded-full bg-marca text-xs font-bold text-white">{u.slice(0, 2).toUpperCase()}</span>{u}
                      </button>
                      <button type="button" aria-label={`Desbrembar ${u}`} className="grid size-11 place-items-center text-suau" onClick={() => olvidar(u)}><X size={16} /></button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <Campo etiqueta={recordados.length ? 'Un aute usuari' : 'Usuari'} autoComplete="username" autoCapitalize="none" placeholder="nòm.cognòm" value={usuario} onChange={e => setUsuario(e.target.value)} />
            <Boton type="submit" className="mt-4 w-full" disabled={!usuario.trim()}>Continuar</Boton>
            <button type="button" className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 text-sm font-semibold text-marca" onClick={() => { setPaso('activar'); setError(''); }}>
              <KeyRound size={16} /> Prumèr accès (còdi d’activacion)
            </button>
          </form>
        )}

        {paso === 'pin' && (
          <div>
            <button className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-marca-suau px-3 text-left" onClick={() => { setPaso('usuari'); setError(''); }}>
              <ArrowLeft size={16} className="text-marca" />
              <span><span className="block text-sm font-bold">{usuario.trim().toLowerCase()}</span><span className="block text-xs text-suau">Cambiar d’usuari</span></span>
            </button>
            <p className="mt-4 text-center text-sm text-suau">{enviando ? 'Comprovant…' : 'Introdusís eth tòn PIN'}</p>
            <div className="my-3 flex justify-center gap-3" aria-label={`${pin.length} de 4 chifres`}>
              {[0, 1, 2, 3].map(i => <span key={i} className={`size-3.5 rounded-full ring-2 ring-marca ${i < pin.length ? 'bg-marca' : ''}`} />)}
            </div>
            {error && <p role="alert" className="mb-2 text-center text-sm font-semibold text-error">{error}</p>}
            <div className="mx-auto grid max-w-64 grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => (
                <button key={d} onClick={() => teclear(d)} className="h-14 rounded-2xl bg-marca-suau text-xl font-bold text-marca-fosc active:bg-marca active:text-white">{d}</button>
              ))}
              <span />
              <button onClick={() => teclear('0')} className="h-14 rounded-2xl bg-marca-suau text-xl font-bold text-marca-fosc active:bg-marca active:text-white">0</button>
              <button aria-label="Esborrar" onClick={() => setPin(pin.slice(0, -1))} className="grid h-14 place-items-center rounded-2xl bg-fons text-suau"><Delete size={20} /></button>
            </div>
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
            <button type="button" className="mb-2 flex min-h-11 items-center gap-2 text-sm font-semibold text-marca" onClick={() => { setPaso('usuari'); setError(''); }}><ArrowLeft size={16} /> Tornar</button>
            <h1 className="mb-1 text-lg font-bold">Prumèr accès</h1>
            <p className="mb-3 text-sm text-suau">Era administracion te balhe un còdi d’un sol usatge. Damb eth tòn usuari e eth còdi, tria eth tòn PIN.</p>
            <div className="grid gap-3">
              <Campo etiqueta="Usuari" autoCapitalize="none" value={act.usuario} onChange={e => setAct({ ...act, usuario: e.target.value })} />
              <Campo etiqueta="Còdi d’activacion" inputMode="numeric" value={act.codigo} onChange={e => setAct({ ...act, codigo: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <Campo etiqueta="PIN nau" type="password" inputMode="numeric" maxLength={4} value={act.pin} onChange={e => setAct({ ...act, pin: e.target.value })} />
                <Campo etiqueta="Repetís-lo" type="password" inputMode="numeric" maxLength={4} value={act.pin2} onChange={e => setAct({ ...act, pin2: e.target.value })} />
              </div>
            </div>
            {error && <p role="alert" className="mt-2 text-sm font-semibold text-error">{error}</p>}
            <Boton type="submit" className="mt-4 w-full" disabled={enviando}>{enviando ? 'Comprovant…' : 'Activar e entrar'}</Boton>
          </form>
        )}
      </div>
      {DEMO && (
        <div className="mt-4 w-full max-w-sm rounded-2xl bg-acent/25 px-4 py-3 text-xs text-marca-fosc">
          <b>Demo:</b> PIN <span className="font-mono">{DEMO.pin}</span> entà toti. Prumèr accès: usuari <span className="font-mono">{DEMO.usuario}</span>, còdi <span className="font-mono">{DEMO.codigo}</span>.
        </div>
      )}
      <p className="mt-auto pt-6 text-xs text-suau">AEE Escòla Garona · Val d’Aran{DEMO ? ' · donades ficticies' : ''}</p>
    </div>
  );
}
