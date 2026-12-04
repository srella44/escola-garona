import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Delete, KeyRound, ShieldCheck, X } from 'lucide-react';
import { Logo, LogoEscola } from '../componentes/Marco';
import { Creditos } from '../componentes/Creditos';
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
/** Espera tras la 4.ª cifra antes de enviar el PIN, por si es un código de 6 que sigue. */
const ESPERA_PIN = 450;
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

export function Acceso({ entrar }: { entrar: (p: Perfil) => void }) {
  const [enviando, setEnviando] = useState(false);
  const [paso, setPaso] = useState<'usuari' | 'pin' | 'activar'>('usuari');
  const [recordados, setRecordados] = useState(leerRecordados);
  const [usuario, setUsuario] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [act, setAct] = useState({ usuario: '', codigo: '', pin: '', pin2: '' });
  const [avisoCodigo, setAvisoCodigo] = useState(false);

  const recordar = (u: string) => {
    const v = [u, ...recordados.filter(x => x !== u)];
    setRecordados(v); guardarRecordados(v);
  };
  const olvidar = (u: string) => { const v = recordados.filter(x => x !== u); setRecordados(v); guardarRecordados(v); };
  /*
   * Un código de activación (6 cifras) escrito en el PIN no se envía como PIN: al llegar a 4 cifras se espera un
   * momento (ESPERA_PIN) por si siguen; con 5 se avisa y con 6 se pasa a «Prumèr accès» con el usuario y el
   * código ya puestos. Las cifras tecleadas mientras un PIN de 4 viaja al servidor se guardan: si falla y con
   * ellas suman 6, también. Nada de esto cambia los límites de intentos (los aplica el servidor).
   */
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enVuelo = useRef('');
  const pararEspera = () => { if (espera.current) { clearTimeout(espera.current); espera.current = null; } };
  useEffect(() => pararEspera, []);
  const aActivacion = (codigo: string) => {
    pararEspera();
    setAct({ usuario: usuario.trim().toLowerCase(), codigo, pin: '', pin2: '' });
    setPin(''); setError(''); setAvisoCodigo(true); setPaso('activar');
  };
  const enviarPin = (p4: string) => {
    if (enviando) return;
    pararEspera();
    enVuelo.current = '';
    setEnviando(true);
    fuente.entrar(usuario, p4)
      .then(p => { recordar(normalizarUsuario(usuario)); entrar(p); })
      .catch(e => {
        const todo = p4 + enVuelo.current;
        enVuelo.current = '';
        if (todo.length >= 6) return aActivacion(todo.slice(0, 6));
        setError(mensajeError(e)); setPin('');
      })
      .finally(() => setEnviando(false));
  };
  const teclear = (d: string) => {
    if (enviando) { if (enVuelo.current.length < 2) enVuelo.current += d; return; }
    if (pin.length >= 6) return;
    const nuevo = pin + d;
    setPin(nuevo); setError('');
    pararEspera();
    if (nuevo.length === 4) espera.current = setTimeout(() => enviarPin(nuevo), ESPERA_PIN);
    else if (nuevo.length === 6) aActivacion(nuevo);
  };
  const borrar = () => { pararEspera(); setPin(x => x.slice(0, -1)); };
  // Teclado físico (escritorio): cifras y borrar; pegar un PIN o un código.
  const teclearRef = useRef(teclear);
  teclearRef.current = teclear;
  const pegarRef = useRef((_t: string) => undefined as void);
  pegarRef.current = (t: string) => {
    const c = t.replace(/\D/g, '');
    if (c.length >= 5) aActivacion(c.slice(0, 6));
    else if (c.length === 4 && !enviando) { setPin(c); enviarPin(c); }
  };
  useEffect(() => {
    if (paso !== 'pin') return;
    const tecla = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (/^\d$/.test(e.key)) teclearRef.current(e.key);
      else if (e.key === 'Backspace') { if (espera.current) { clearTimeout(espera.current); espera.current = null; } setPin(x => x.slice(0, -1)); }
    };
    const pegar = (e: ClipboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      pegarRef.current(e.clipboardData?.getData('text') ?? '');
    };
    document.addEventListener('keydown', tecla);
    document.addEventListener('paste', pegar);
    return () => { document.removeEventListener('keydown', tecla); document.removeEventListener('paste', pegar); };
  }, [paso]);
  const tecla = 'h-14 rounded-2xl border-2 border-linha bg-superficie text-xl font-black text-tinta transition hover:bg-fons active:scale-95 active:border-sorelh active:bg-sorelh motion-reduce:active:scale-100';

  return (
    <div className="flex min-h-dvh flex-col">
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm space-y-5 rounded-[2rem] border-2 border-linha bg-superficie p-6 text-tinta shadow-[0_24px_50px_-30px_rgb(38_48_74/0.5)]">
        <div className="flex flex-col items-center gap-2 text-center">
          <LogoEscola className="mb-1 h-20" />
          <Logo escola={false} />
          <p className="text-sm font-semibold text-suau">Avaloracion des scenaris · accès entath professorat</p>
        </div>
        {paso === 'usuari' && (
          <form onSubmit={e => { e.preventDefault(); if (usuario.trim()) { setPaso('pin'); setPin(''); setError(''); } }}>
            <h1 className="sr-only">Accès</h1>
            {recordados.length > 0 && (
              <div className="mb-4">
                <p className="mb-2 text-xs font-semibold text-suau">Tria eth tòn usatgèr <span className="font-normal">· recordadi en aguest dispositiu</span></p>
                <ul className="space-y-1.5">
                  {recordados.map(u => (
                    <li key={u} className="flex items-center rounded-2xl border-2 border-linha transition hover:bg-fons">
                      <button type="button" className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-3 text-left text-sm font-semibold" onClick={() => { setUsuario(u); setPaso('pin'); setPin(''); setError(''); }}>
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sorelh text-[11px] font-black text-tinta">{u.slice(0, 2).toUpperCase()}</span><span className="truncate">{u}</span>
                      </button>
                      <button type="button" aria-label={`Desbrembar ${u}`} title="Desbrembar" className="grid size-11 shrink-0 place-items-center rounded-xl text-suau hover:text-tinta" onClick={() => olvidar(u)}><X size={16} /></button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <Campo etiqueta={recordados.length ? 'Un aute usatgèr' : 'Usatgèr'} autoComplete="username" autoCapitalize="none" placeholder="nòm.cognòm" value={usuario} onChange={e => setUsuario(e.target.value)} />
            <Boton type="submit" className="mt-3 w-full" disabled={!usuario.trim()}>Continuar</Boton>
            <div className="mt-4 flex items-center gap-3 text-xs font-bold text-suau" aria-hidden><span className="h-0.5 flex-1 bg-linha" />o<span className="h-0.5 flex-1 bg-linha" /></div>
            <Boton variante="secundario" className="mt-3 w-full" onClick={() => { setAct(a => ({ ...a, usuario: a.usuario || usuario.trim().toLowerCase() })); setAvisoCodigo(false); setPaso('activar'); setError(''); }}>
              <KeyRound size={18} /> Prumèr accès (còdi d’activacion)
            </Boton>
            <p className="mt-1.5 text-center text-xs text-suau">As un còdi de 6 chifres dera administracion? Entra aciu entà triar eth tòn PIN.</p>
          </form>
        )}
        {paso === 'pin' && (
          <div className="space-y-3">
            <button type="button" className="flex min-h-12 w-full items-center justify-between gap-2 rounded-2xl border-2 border-linha bg-fons px-3 text-left text-sm font-bold" onClick={() => { pararEspera(); setPaso('usuari'); setError(''); }}>
              <span className="truncate">{usuario.trim().toLowerCase()}</span>
              <span className="flex shrink-0 items-center gap-1 text-xs"><Check size={14} /> Cambiar d’usatgèr</span>
            </button>
            <div>
              <p className="mb-1 text-xs font-semibold text-suau">PIN</p>
              <div className="flex h-14 items-center justify-center gap-4 rounded-2xl border-2 border-linha bg-fons" aria-label={`${pin.length} de 4 chifres`} aria-live="polite">
                {Array.from({ length: Math.max(4, pin.length) }, (_, i) => <span key={i} className={`size-3 rounded-full transition ${i < pin.length ? (i < 4 ? 'bg-tinta' : 'bg-blau') : 'bg-linha'}`} />)}
              </div>
            </div>
            {pin.length > 4 && <p role="status" className="rounded-xl bg-info-suau p-3 text-sm font-semibold text-info">Eth PIN a 4 chifres. Un còdi d’activacion n’a 6: contunha e te pòrti a «Prumèr accès».</p>}
            {error && <p role="alert" className="rounded-xl bg-error-suau p-3 text-sm font-semibold text-error">{error}</p>}
            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => <button key={d} type="button" onClick={() => teclear(d)} className={tecla}>{d}</button>)}
              <span />
              <button type="button" onClick={() => teclear('0')} className={tecla}>0</button>
              <button type="button" aria-label="Esborrar" onClick={borrar} className="grid h-14 place-items-center rounded-xl text-suau hover:bg-fons"><Delete size={22} /></button>
            </div>
            <Boton className="w-full" disabled={pin.length !== 4 || enviando} onClick={() => enviarPin(pin)}><ShieldCheck size={18} /> {enviando ? 'Entrant…' : 'Entrar'}</Boton>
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
            <button type="button" className="-ml-1 mb-2 flex min-h-11 items-center gap-2 text-sm font-semibold text-suau hover:text-tinta" onClick={() => { setPaso('usuari'); setError(''); setAvisoCodigo(false); }}><ArrowLeft size={16} /> Tornar</button>
            <h1 className="mb-1 text-lg font-bold">Prumèr accès</h1>
            {avisoCodigo && <p role="status" data-testid="avis-codi-activacion" className="mb-2 rounded-xl bg-info-suau p-3 text-sm font-bold text-info">Aquerò semble un còdi d’activacion: tria eth tòn PIN.</p>}
            <p className="mb-3 text-sm text-suau">Era administracion te balhe un còdi d’un solet usatge. Damb eth tòn usatgèr e eth còdi, tria eth tòn PIN.</p>
            <div className="grid gap-3">
              <Campo etiqueta="Usatgèr" autoCapitalize="none" value={act.usuario} onChange={e => setAct({ ...act, usuario: e.target.value })} />
              <Campo etiqueta="Còdi d’activacion" inputMode="numeric" value={act.codigo} onChange={e => setAct({ ...act, codigo: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <Campo etiqueta="PIN nau" autoFocus={avisoCodigo} type="password" inputMode="numeric" maxLength={4} value={act.pin} onChange={e => setAct({ ...act, pin: e.target.value })} />
                <Campo etiqueta="Repetís-lo" type="password" inputMode="numeric" maxLength={4} value={act.pin2} onChange={e => setAct({ ...act, pin2: e.target.value })} />
              </div>
            </div>
            {error && <p role="alert" className="mt-3 rounded-xl bg-error-suau p-3 text-sm font-semibold text-error">{error}</p>}
            <Boton type="submit" className="mt-4 w-full" disabled={enviando}><ShieldCheck size={18} /> {enviando ? 'Comprovant…' : 'Activar e entrar'}</Boton>
          </form>
        )}
      </div>
      <a href="/alumnat" className="mt-6 min-h-11 px-3 py-3 text-sm font-extrabold text-blau underline underline-offset-4">Ès alumne? Entra ena web der alumnat</a>
    </div>
      <Creditos />
    </div>
  );
}
