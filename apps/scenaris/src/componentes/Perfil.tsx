import { useState } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { fuente } from '../fuente';
import { mensajeError } from '../fuente/tipos';
import { useDatos } from '../datos';
import { Boton, Campo, Modal } from '../ui';
import { ROL } from './Marco';
import { EnllacTutoria } from './EnllacTutoria';

/** Hoja «Eth mèn perfil»: quién soy, cambiar el PIN, la clave de enlace con Tutoria y cerrar la sesión. */
export function Perfil({ onCerrar, salir }: { onCerrar: () => void; salir: () => void }) {
  const { yo, avisar } = useDatos();
  const [pin, setPin] = useState({ actual: '', nou: '', nou2: '' });
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const cambiar = async () => {
    setEnviando(true); setError('');
    try {
      await fuente.cambiarPin(pin.actual, pin.nou, pin.nou2);
      avisar('ok', 'PIN cambiat.');
      onCerrar();
    } catch (e) { setError(mensajeError(e)); } finally { setEnviando(false); }
  };
  return (
    <Modal titulo="Eth mèn perfil" onCerrar={onCerrar}>
      <p className="text-lg font-bold">{yo.nombre}</p>
      <p className="mb-4 text-sm text-suau">{ROL[yo.rol]}</p>
      {fuente.modo === 'api' && (
        <details className="mb-4 rounded-2xl bg-fons px-3">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold"><KeyRound size={16} /> Cambiar eth PIN</summary>
          <div className="grid gap-2 pb-3">
            <Campo etiqueta="PIN actuau" type="password" inputMode="numeric" maxLength={4} value={pin.actual} onChange={e => setPin({ ...pin, actual: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <Campo etiqueta="PIN nau" type="password" inputMode="numeric" maxLength={4} value={pin.nou} onChange={e => setPin({ ...pin, nou: e.target.value })} />
              <Campo etiqueta="Repetís-lo" type="password" inputMode="numeric" maxLength={4} value={pin.nou2} onChange={e => setPin({ ...pin, nou2: e.target.value })} />
            </div>
            {error && <p role="alert" className="rounded-xl bg-error-suau p-2 text-sm font-semibold text-error">{error}</p>}
            <Boton disabled={enviando || pin.nou.length !== 4} onClick={() => void cambiar()}>Cambiar</Boton>
          </div>
        </details>
      )}
      {fuente.modo === 'api' && <EnllacTutoria />}
      {fuente.modo === 'api' && <Boton variante="secundario" className="w-full" onClick={salir}><LogOut size={16} /> Barrar session</Boton>}
      {fuente.modo === 'demo' && <p className="text-sm text-suau">Demo: cambia de persona ena franja de dalt.</p>}
    </Modal>
  );
}
