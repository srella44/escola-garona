import { useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { useDemo } from '../demo/store';
import { normalizar } from '@garona/reglas-aee';
import { Boton, Tarjeta } from '../ui';

/** Registro de cambios: solo se añade, no se puede «reiniciar» ni ocultar (auditoría inmutable). */
export function VistaRegistro() {
  const { estado, reiniciar, avisar } = useDemo();
  const [texto, setTexto] = useState('');
  const lista = estado.registro.filter(r => !texto || normalizar(`${r.accion} ${r.detalle} ${r.quien}`).includes(normalizar(texto)));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">Registre de cambis</h1>
          <p className="text-sm text-suau">Sonque s’i apond: non se pòt borrar ne amagar. Tanben apunte es consultes d’IBAN.</p>
        </div>
        <Boton variante="suave" onClick={() => { reiniciar(); avisar('ok', 'Demo reiniciada.'); }}><RotateCcw size={15} /> Reiniciar demo</Boton>
      </div>
      <label className="flex min-h-11 items-center gap-2 rounded-xl bg-superficie px-3 ring-1 ring-linha">
        <Search size={16} className="text-suau" />
        <input className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder="Filtrar (p. ex. IBAN, Pagament…)" value={texto} onChange={e => setTexto(e.target.value)} />
      </label>
      <Tarjeta>
        <ul className="divide-y divide-linha text-sm">
          {lista.map((r, i) => (
            <li key={i} className="flex flex-wrap gap-x-3 py-2">
              <span className="font-mono text-xs text-suau">{r.at.slice(0, 16).replace('T', ' ')}</span>
              <span className="font-semibold">{r.accion}</span>
              <span className="min-w-0 break-words text-suau">{r.quien} · {r.detalle}</span>
            </li>
          ))}
          {!lista.length && <li className="py-2 text-suau">Cap entrada.</li>}
        </ul>
      </Tarjeta>
    </div>
  );
}
