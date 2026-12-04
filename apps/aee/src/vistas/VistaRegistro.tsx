import { useEffect, useState } from 'react';
import { useApp, useRetardado } from '../datos';
import { fusionarRegistro } from '../util';
import { fuente } from '../fuente';
import type { EntradaRegistro } from '../fuente/tipos';
import { fechaTxt, sumarDias } from '@garona/reglas-aee';
import { Download } from 'lucide-react';
import { useNav } from '../App';
import { Boton, Buscador, Cabecera, ChipHora, MenuMas, Seccion, Vacio } from '../ui';

/** Entradas agrupadas por día, en el orden en que llegan (de la más reciente a la más antigua). */
function dias(xs: EntradaRegistro[]): [string, EntradaRegistro[]][] {
  const m = new Map<string, EntradaRegistro[]>();
  for (const x of xs) m.set(x.at.slice(0, 10), [...(m.get(x.at.slice(0, 10)) ?? []), x]);
  return [...m];
}

/**
 * Registro de cambios: solo se añade, no se puede «reiniciar» ni ocultar (auditoría inmutable).
 * En la API, de 50 en 50 y filtrado en el servidor. Agrupado por día; cada entrada con su hora.
 * («Reiniciar era demo» está una sola vez, en la Consòla.)
 */
export function VistaRegistro() {
  const { fallo, generacion } = useApp();
  const { params } = useNav();
  const [texto, setTexto] = useState(params.q ?? '');
  const q = useRetardado(texto.trim(), fuente.modo === 'demo' ? 0 : 300);
  // Lo leído y de qué búsqueda es: un refresco (tras escribir) con la misma búsqueda no tira las páginas ya
  // cargadas con «Mès entrades» (lo nuevo entra arriba); otra búsqueda empieza de cero.
  const [leido, setLeido] = useState<{ q: string; lista: EntradaRegistro[]; seguent: string | null } | null>(null);
  const lista = leido?.lista ?? null;
  const seguent = leido?.seguent ?? null;
  useEffect(() => {
    let vivo = true;
    fuente.registro({ q }).then(r => { if (vivo) setLeido(x => fusionarRegistro(x, q, r.entradas, r.seguent)); }).catch(e => { if (vivo) fallo(e); });
    return () => { vivo = false; };
  }, [q, generacion, fallo]);
  // Con el filtro de texto de la pantalla; la API lo apunta en el registro.
  const exportar = (dias: number) => {
    const hoy = new Date().toISOString().slice(0, 10);
    return fuente.exportar('registre', { desde: sumarDias(hoy, -dias), fins: hoy, q: q || undefined }).catch(fallo);
  };
  const mas = () => {
    if (!seguent) return;
    fuente.registro({ q, abans: seguent }).then(r => setLeido(x => (x && x.q === q ? { q, lista: [...x.lista, ...r.entradas], seguent: r.seguent } : x))).catch(fallo);
  };
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <Cabecera titulo="Registre de cambis" sub="Sonque s’i apond informacion: non se pòt eliminar ne amagar. Tanben i queden enregistrades es consultes d’IBAN."
        accion={<MenuMas opciones={[
          { t: 'Exportar es darrèrs 30 dies (CSV)', icono: Download, onClick: () => void exportar(30) },
          { t: 'Exportar eth darrèr an (CSV)', icono: Download, onClick: () => void exportar(365) },
        ]} />} />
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
