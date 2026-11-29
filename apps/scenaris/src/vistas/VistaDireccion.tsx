import { Link2, RotateCcw } from 'lucide-react';
import { TRIMESTRES } from '../demo/datos';
import { useDemo } from '../demo/store';
import { anotar, enlazar } from '../demo/logica';
import { Boton, Etiqueta, Tarjeta } from '../ui';

/** Consola de dirección: turnos, enlace con la evaluación y registro de cambios. */
export function VistaDireccion() {
  const { estado, set, enlace, setEnlace, reiniciar, avisar } = useDemo();
  const pendientes = estado.elecciones.filter(e => e.estado === 'Enregistrada').length;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Tarjeta>
        <h3 className="mb-3 font-bold">Torns d’eleccion</h3>
        <ul className="space-y-2">
          {estado.turnos.map(t => (
            <li key={t.id} className="flex items-center justify-between gap-3 rounded-xl bg-fons px-3 py-2">
              <div>
                <p className="font-semibold">{t.nombre} · {TRIMESTRES.find(x => x.id === t.trimestreId)?.nombre}</p>
                <p className="text-xs text-suau">Nivèus: {t.niveles.join(', ') || 'toti'} · Scenaris: {t.escenarios.length || 'catalòg complèt'}</p>
              </div>
              <Boton variante={t.abierto ? 'secundario' : 'primario'} onClick={() => {
                set(anotar({ ...estado, turnos: estado.turnos.map(x => x.id === t.id ? { ...x, abierto: !x.abierto } : x) },
                  'Direccion (demo)', t.abierto ? 'Torn barrat' : 'Torn obèrt', t.nombre));
              }}>{t.abierto ? 'Barrar' : 'Dubrir'}</Boton>
            </li>
          ))}
        </ul>
        <Boton variante="suave" className="mt-3" onClick={() => {
          const n = Math.max(...estado.turnos.map(t => t.numero)) + 1;
          set(anotar({ ...estado, turnos: [...estado.turnos, { id: `r-${n}`, trimestreId: 't1', numero: n, nombre: `Torn ${n}`, abierto: false, niveles: ['4au', '5au'], escenarios: [] }] },
            'Direccion (demo)', 'Torn creat', `Torn ${n}`));
        }}>+ Naut torn</Boton>
      </Tarjeta>

      <Tarjeta>
        <h3 className="mb-1 flex items-center gap-2 font-bold"><Link2 size={18} /> Enlaç eleccion → avaloracion</h3>
        <p className="text-sm text-suau">Quan ei actiu, cada eleccion cree era ficha d’avaloracion damb es responsables deth scenari. Ena app reau ei desactivat per defècte.</p>
        <div className="mt-3 flex items-center justify-between rounded-xl bg-fons px-3 py-2">
          <span className="font-semibold">{enlace ? 'Actiu' : 'Desactivat'}</span>
          <Boton variante={enlace ? 'secundario' : 'primario'} onClick={() => {
            const nuevo = !enlace;
            setEnlace(nuevo);
            if (nuevo) { set(enlazar(estado)); avisar('ok', 'Enlaç activat: eleccions pendentes enlaçades.'); }
          }}>{enlace ? 'Desactivar' : 'Activar'}</Boton>
        </div>
        <p className="mt-2 text-sm">Eleccions pendentes d’enlaç: <Etiqueta tono={pendientes ? 'avis' : 'ok'}>{pendientes}</Etiqueta></p>
      </Tarjeta>

      <Tarjeta className="lg:col-span-2">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-bold">Registre de cambis</h3>
          <Boton variante="suave" onClick={() => { reiniciar(); avisar('ok', 'Demo reiniciada.'); }}><RotateCcw size={15} /> Reiniciar demo</Boton>
        </div>
        <ul className="divide-y divide-linha text-sm">
          {estado.registro.map((r, i) => (
            <li key={i} className="flex flex-wrap gap-x-3 py-2">
              <span className="font-mono text-xs text-suau">{r.at.slice(0, 16).replace('T', ' ')}</span>
              <span className="font-semibold">{r.accion}</span>
              <span className="text-suau">{r.quien} · {r.detalle}</span>
            </li>
          ))}
        </ul>
      </Tarjeta>
    </div>
  );
}
