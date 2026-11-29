import { BookOpen, Link2 } from 'lucide-react';
import { ESCENARIOS, TRIMESTRES } from '../demo/datos';
import { useDemo } from '../demo/store';
import { anotar, enlazar } from '../demo/logica';
import { useSesion } from '../sesion';
import { nombresResponsables } from '../componentes/comun';
import { Boton, Cabecera, Etiqueta, Interruptor, Tarjeta, Vacio } from '../ui';
import { SeccionesConsola } from './VistaAdmin';

/** Consola · Scenaris: catálogo con responsables, turnos de elección y enlace con la evaluación. */
export function VistaDireccion() {
  const { estado, set, enlace, setEnlace, avisar } = useDemo();
  const { yo } = useSesion();
  const pendientes = estado.elecciones.filter(e => e.estado === 'Enregistrada').length;

  return (
    <div className="space-y-4">
      <Cabecera titulo="Scenaris" icono={<BookOpen />} subtitulo="Consòla · catalòg, torns d’eleccion e enlaç damb era avaloracion." />
      <SeccionesConsola />
      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta>
          <h2 className="mb-3 font-bold">Torns d’eleccion</h2>
          {TRIMESTRES.map(tri => {
            const turnos = estado.turnos.filter(t => t.trimestreId === tri.id);
            return (
              <div key={tri.id} className="mb-4 last:mb-0">
                <div className="mb-1.5 flex items-center justify-between">
                  <p className="text-xs font-bold tracking-wider text-suau uppercase">{tri.nombre}</p>
                  <Boton variante="suave" aria-label={`Naut torn en ${tri.nombre}`} onClick={() => {
                    const n = Math.max(0, ...turnos.map(t => t.numero)) + 1;
                    set(anotar({ ...estado, turnos: [...estado.turnos, { id: `r-${tri.id}-${n}`, trimestreId: tri.id, numero: n, nombre: `Torn ${n}`, abierto: false, niveles: ['4au', '5au'], escenarios: [] }] },
                      yo.nombre, 'Torn creat', `${tri.nombre} · Torn ${n}`));
                  }}>+ Naut torn</Boton>
                </div>
                {!turnos.length && <Vacio>Sense torns en aguest trimèstre.</Vacio>}
                <ul className="space-y-2">
                  {turnos.map(t => (
                    <li key={t.id} className="flex items-center justify-between gap-3 rounded-xl bg-fons px-3 py-2">
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 font-semibold">{t.nombre} {t.abierto && <Etiqueta tono="ok">Dubèrt entar alumnat</Etiqueta>}</p>
                        <p className="text-xs text-suau">Nivèus: {t.niveles.join(', ') || 'toti'} · Scenaris: {t.escenarios.length || 'catalòg complèt'}</p>
                      </div>
                      <Interruptor activo={t.abierto} etiqueta={`${tri.nombre} · ${t.nombre}: web der alumnat`} onCambio={() => {
                        set(anotar({ ...estado, turnos: estado.turnos.map(x => x.id === t.id ? { ...x, abierto: !x.abierto } : x) },
                          yo.nombre, t.abierto ? 'Torn barrat' : 'Torn obèrt', `${tri.nombre} · ${t.nombre}`));
                      }} />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </Tarjeta>

        <div className="space-y-4">
          <Tarjeta>
            <h2 className="mb-1 flex items-center gap-2 font-bold"><Link2 size={18} /> Enlaç eleccion → avaloracion</h2>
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

          <Tarjeta className="p-0">
            <h2 className="px-4 pt-4 pb-2 font-bold">Catalòg de scenaris</h2>
            <ul className="divide-y divide-linha">
              {ESCENARIOS.map(e => (
                <li key={e.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl text-xl" style={{ background: e.color }}>{e.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-semibold">{e.nombre} <Etiqueta tono="ok">Actiu</Etiqueta></p>
                    <p className="truncate text-xs text-suau">Cicle superior · {nombresResponsables(e.responsables)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Tarjeta>
        </div>
      </div>
    </div>
  );
}
