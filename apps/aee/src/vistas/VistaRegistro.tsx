import { useEffect, useState } from 'react';
import { useApp, useRetardado } from '../datos';
import { fuente } from '../fuente';
import type { EntradaRegistro } from '../fuente/tipos';
import { fechaTxt } from '@garona/reglas-aee';
import { Boton, Buscador, Cabecera, ChipHora, Seccion, Vacio } from '../ui';

/** Entradas agrupadas por día, en el orden en que llegan (de la más reciente a la más antigua). */
function dias(xs: EntradaRegistro[]): [string, EntradaRegistro[]][] {
  const m = new Map<string, EntradaRegistro[]>();
  for (const x of xs) m.set(x.at.slice(0, 10), [...(m.get(x.at.slice(0, 10)) ?? []), x]);
  return [...m];
}

/**
 * Registro de cambios: solo se añade, no se puede «reiniciar» ni ocultar (auditoría inmutable).
 * En la API, de 50 en 50 y filtrado en el servidor. Agrupado por día; cada entrada con su hora.
 * («Reiniciar era demo» está una sola vez, en «Mès».)
 */
export function VistaRegistro() {
  const { fallo, generacion } = useApp();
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
    <div className="mx-auto max-w-3xl space-y-3">
      <Cabecera titulo="Registre de cambis" sub="Sonque s’i apond: non se pòt borrar ne amagar. Tanben apunte es consultes d’IBAN." />
      <Buscador etiqueta="Filtrar eth registre" placeholder="Filtrar (p. ex. IBAN, Pagament…)" valor={texto} onCambio={setTexto} />
      {lista === null ? <p className="px-1 py-2 text-sm text-suau">Cargant…</p> : (
        // Agrupado por día (la fecha una vez, como rótulo); cada entrada con su hora.
        <div data-testid="registre" className="space-y-3">
          {dias(lista).map(([dia, xs]) => (
            <Seccion key={dia} titulo={fechaTxt(dia)} n={xs.length}>
              <ul className="divide-y divide-linha">
                {xs.map(r => (
                  <li key={r.id} className="flex min-h-14 items-start gap-3 px-4 py-2.5">
                    <ChipHora hora={r.at.slice(11, 16)} />
                    <span className="min-w-0 flex-1 text-sm">
                      <b className="block leading-snug">{r.accion}</b>
                      <span className="mt-0.5 block break-words text-xs leading-snug text-suau">{r.quien} · {r.detalle}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Seccion>
          ))}
          {!lista.length && <div className="rounded-2xl border border-linha bg-superficie"><Vacio>Cap entrada.</Vacio></div>}
        </div>
      )}
      {seguent && <Boton variante="secundario" className="w-full" onClick={mas}>Mès entrades</Boton>}
    </div>
  );
}
