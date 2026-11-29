import { useEffect, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { useApp, useRetardado } from '../datos';
import { fuente } from '../fuente';
import type { EntradaRegistro } from '../fuente/tipos';
import { Boton, Tarjeta } from '../ui';

/** Registro de cambios: solo se añade, no se puede «reiniciar» ni ocultar (auditoría inmutable). En la API, de 50 en 50 y filtrado en el servidor. */
export function VistaRegistro() {
  const { avisar, fallo, generacion } = useApp();
  const [texto, setTexto] = useState('');
  const q = useRetardado(texto.trim(), fuente.modo === 'demo' ? 0 : 300);
  const [lista, setLista] = useState<EntradaRegistro[] | null>(null);
  const [seguent, setSeguent] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    fuente.registro({ q }).then(r => { if (vivo) { setLista(r.entradas); setSeguent(r.seguent); } }).catch(e => { if (vivo) fallo(e); });
    return () => { vivo = false; };
  }, [q, generacion, fallo]);
  const mas = () => {
    if (!seguent) return;
    fuente.registro({ q, abans: seguent }).then(r => { setLista(l => [...(l ?? []), ...r.entradas]); setSeguent(r.seguent); }).catch(fallo);
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">Registre de cambis</h1>
          <p className="text-sm text-suau">Sonque s’i apond: non se pòt borrar ne amagar. Tanben apunte es consultes d’IBAN.</p>
        </div>
        {fuente.reiniciar && <Boton variante="suave" onClick={() => { fuente.reiniciar!(); avisar('ok', 'Demo reiniciada.'); }}><RotateCcw size={15} /> Reiniciar demo</Boton>}
      </div>
      <label className="flex min-h-11 items-center gap-2 rounded-xl bg-superficie px-3 ring-1 ring-linha">
        <Search size={16} className="text-suau" />
        <input className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder="Filtrar (p. ex. IBAN, Pagament…)" value={texto} onChange={e => setTexto(e.target.value)} />
      </label>
      <Tarjeta>
        {lista === null ? <p className="py-2 text-sm text-suau">Cargant…</p> : (
          <ul className="divide-y divide-linha text-sm" data-testid="registre">
            {lista.map(r => (
              <li key={r.id} className="flex flex-wrap gap-x-3 py-2">
                <span className="font-mono text-xs text-suau">{r.at.slice(0, 16).replace('T', ' ')}</span>
                <span className="font-semibold">{r.accion}</span>
                <span className="min-w-0 break-words text-suau">{r.quien} · {r.detalle}</span>
              </li>
            ))}
            {!lista.length && <li className="py-2 text-suau">Cap entrada.</li>}
          </ul>
        )}
        {seguent && <Boton variante="secundario" className="mt-2 w-full" onClick={mas}>Mès entrades</Boton>}
      </Tarjeta>
    </div>
  );
}
