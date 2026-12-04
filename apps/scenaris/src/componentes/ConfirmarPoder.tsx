import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import type { EstadoTurno, Excepcion } from '@garona/reglas-escenarios';
import { Boton, Modal } from '../ui';

/*
 * La dirección y la administración ven lo mismo que un docente; cuando tocan algo que un docente no podría hacer,
 * este diálogo explica el poder adicional y la consecuencia y pide confirmarlo (con motivo si la regla lo pide).
 * Confirmado, la petición lleva la excepción explícita y queda en el registro.
 */

export interface PeticionPoder {
  poderes: ('tutoria' | 'torn')[];
  estadoTurno: EstadoTurno;
  clase: string;
  admin: boolean;
}

export function textoPoder(p: PeticionPoder): string {
  const rol = p.admin ? 'administracion' : 'direccion';
  const partes: string[] = [];
  if (p.poderes.includes('tutoria')) partes.push(`${p.clase} non ei era tua tutoria.`);
  if (p.poderes.includes('torn')) partes.push(p.estadoTurno === 'Acabat' ? 'Aguest torn ei acabat.' : 'Aguest torn encara non ei dubèrt.');
  const accion = p.poderes.includes('torn') ? (p.estadoTurno === 'Acabat' ? 'pòs corregir-lo' : 'pòs assignar-i scenaris') : 'pòs assignar-li scenaris';
  return `${partes.join(' ')} Coma ${rol}, ${accion}. Vòs contunhar?`;
}

/** Diálogo genérico: el texto (poder y consecuencia) y si pide motivo. */
export function ConfirmarPoder({ texto, conMotivo, admin, onOk, onCerrar }: { texto: string; conMotivo: boolean; admin: boolean; onOk: (e: Excepcion) => void; onCerrar: () => void }) {
  const [motivo, setMotivo] = useState('');
  return (
    <Modal titulo="Confirmar era excepcion" onCerrar={onCerrar}>
      <div className="space-y-3 text-sm" data-testid="confirmar-poder">
        <p className="flex gap-2 rounded-2xl bg-avis-suau/60 p-3 font-semibold"><ShieldAlert size={18} className="shrink-0 text-avis" /> {texto}</p>
        {conMotivo && (
          <label className="block">
            <span className="text-xs font-bold text-suau">Motiu (obligatòri; quede en registre)</span>
            <textarea value={motivo} onChange={e => setMotivo(e.target.value)} rows={2} maxLength={500} placeholder="P. ex.: error en registrar"
              className="mt-1 w-full rounded-xl border-2 border-linha bg-superficie p-3" />
          </label>
        )}
        {!conMotivo && <p className="text-xs text-suau">Quedarà en registre coma excepcion de {admin ? 'administracion' : 'direccion'}.</p>}
        <div className="grid grid-cols-2 gap-2">
          <Boton variante="secundario" onClick={onCerrar}>Anullar</Boton>
          <Boton variante="accio" disabled={conMotivo && !motivo.trim()} onClick={() => onOk(conMotivo ? { motivo: motivo.trim() } : {})}>Contunhar</Boton>
        </div>
      </div>
    </Modal>
  );
}
