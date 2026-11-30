import { useEffect, useState } from 'react';
import { ChevronDown, Download, KeyRound, LogOut, Share, Smartphone } from 'lucide-react';
import { alCambiarInstalacion, instalada, instalar, plataforma, puedeInstalar } from '../pwa';
import { pinDebil } from '@garona/reglas-aee';
import { useApp } from '../datos';
import { fuente } from '../fuente';
import { ErrorFuente, type Perfil } from '../fuente/tipos';
import { Boton, Campo, Modal, iniciales } from '../ui';

/**
 * «Eth mèn perfil»: quién ha entrado, cambiar el propio PIN (actual + nuevo dos veces, mismas
 * reglas que al activar; en la API un PIN actual erróneo cuenta como intento fallido) y salir.
 * `rol` y `curso` solo se ven aquí (y al pie de la barra lateral): la cabecera del móvil no los repite.
 */
export function HojaPerfil({ perfil, rol, curso, cerrar, salir }: { perfil: Perfil; rol: string; curso: string; cerrar: () => void; salir: () => void }) {
  const { avisar, fallo } = useApp();
  const [f, setF] = useState({ actual: '', pin: '', pin2: '' });
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const aviso = f.pin.length === 4 ? pinDebil(f.pin) : null;
  const cambiar = async () => {
    if (enviando) return;
    setEnviando(true); setError('');
    try {
      await fuente.cambiarPin(f.actual, f.pin, f.pin2);
      avisar('ok', 'PIN cambiat. Es autes sessions obèrtes s’an barrat.');
      cerrar();
    } catch (e) {
      if (e instanceof ErrorFuente && e.estado !== 401) setError(e.message);
      else fallo(e);
      setF(x => ({ ...x, actual: '' }));
    } finally {
      setEnviando(false);
    }
  };
  const digitos = (v: string) => v.replace(/\D/g, '').slice(0, 4);
  return (
    <Modal titulo="Eth mèn perfil" onCerrar={cerrar}>
      <div className="flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-bosc text-sm font-bold text-white" aria-hidden>{iniciales(perfil.nombre)}</span>
        <div className="min-w-0">
          <p className="font-bold">{perfil.nombre}</p>
          <p className="text-sm text-suau">{rol} · {curso}</p>
          <p className="text-xs text-suau">{perfil.usuario}</p>
        </div>
      </div>
      <form className="mt-4 grid gap-3 rounded-2xl bg-fons p-3" onSubmit={e => { e.preventDefault(); void cambiar(); }}>
        <h3 className="flex items-center gap-2 text-sm font-bold"><KeyRound size={16} aria-hidden /> Cambiar eth PIN</h3>
        <Campo etiqueta="PIN actuau" type="password" inputMode="numeric" autoComplete="current-password" maxLength={4} value={f.actual} onChange={e => setF({ ...f, actual: digitos(e.target.value) })} />
        <div className="grid grid-cols-2 gap-2">
          <Campo etiqueta="PIN nau" type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} value={f.pin} onChange={e => setF({ ...f, pin: digitos(e.target.value) })} />
          <Campo etiqueta="Repetís-lo" type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} value={f.pin2} onChange={e => setF({ ...f, pin2: digitos(e.target.value) })} />
        </div>
        {aviso && <p className="text-xs font-semibold text-avis">{aviso}</p>}
        {error && <p role="alert" className="text-sm font-semibold text-error">{error}</p>}
        <Boton type="submit" disabled={enviando || f.actual.length !== 4 || f.pin.length !== 4 || f.pin2.length !== 4}>{enviando ? 'Sauvant…' : 'Cambiar PIN'}</Boton>
      </form>
      <Instalar />
      <Boton variante="secundario" className="mt-4 w-full" onClick={salir}><LogOut size={16} /> Barrar session</Boton>
    </Modal>
  );
}

/**
 * «Instal·lar ena pantalha d'inici»: la app como un icono más del teléfono (PWA). En Android/Chrome,
 * con el aviso del navegador, un botón; si no, los pasos de iPhone y de Android. Ya instalada, no sale.
 */
function Instalar() {
  const [, setN] = useState(0);
  const [abierto, setAbierto] = useState(false);
  useEffect(() => alCambiarInstalacion(() => setN(n => n + 1)), []);
  if (instalada()) return null;
  const pl = plataforma();
  const ios = (
    <li key="ios"><b>iPhone (Safari):</b> toca <Share size={14} aria-label="Compartir" className="inline align-[-2px]" /> <b>Compartir</b> → <b>Afegir a la pantalla d’inici</b> → <b>Afegir</b>.</li>
  );
  const android = (
    <li key="android"><b>Android (Chrome):</b> menú <b>⋮</b> → <b>Instal·lar aplicació</b> (o <b>Afegir a la pantalla d’inici</b>).</li>
  );
  return (
    <section aria-label="Instal·lar ena pantalha d’inici" className="mt-4 rounded-2xl border border-linha p-3" data-testid="instalar-app">
      <button type="button" className="flex min-h-11 w-full items-center gap-2 text-left text-sm font-bold" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        <Smartphone size={16} aria-hidden className="shrink-0 text-bosc" />
        <span className="min-w-0 flex-1">Instal·lar ena pantalha d’inici</span>
        <ChevronDown size={16} aria-hidden className={`shrink-0 text-suau transition-transform motion-reduce:transition-none ${abierto ? 'rotate-180' : ''}`} />
      </button>
      {abierto && (
        <div className="mt-1 space-y-2 text-sm">
          <p className="text-suau">Era app se daurís coma ua app mès, a pantalha complèta e damb er icona dera AEE.</p>
          {puedeInstalar() && <Boton className="w-full" onClick={() => void instalar()}><Download size={16} aria-hidden /> Instal·lar</Boton>}
          <ul className="list-disc space-y-1.5 pl-5">{pl === 'android' ? [android, ios] : [ios, android]}</ul>
        </div>
      )}
    </section>
  );
}
