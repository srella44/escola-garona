import { useDemo } from '../demo/store';
import { ADMIN } from '../demo/semilla';
import { ESTADO_PAGO_TXT, fechaTxt, frecuenciasDisponibles, nombreActividad, nombreMonitor, pagoSesion, revisarPrueba } from '../demo/logica';
import { Boton, Etiqueta, Tarjeta } from '../ui';

/** «Avisi»: pruebas pendientes de revisar y sesiones que esperan validación o aprobación. */
export function VistaAvisi({ irSesiones }: { irSesiones: () => void }) {
  const { estado, ejecutar } = useDemo();
  const pruebas = [...estado.pruebas].sort((a, b) => Number(b.estado === 'Pendent') - Number(a.estado === 'Pendent') || b.fecha.localeCompare(a.fecha));
  const sesiones = estado.sesiones.filter(x => ['pendent-validacion', 'pendent-aprovacion'].includes(pagoSesion(estado, x).estado));
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-extrabold">Avisi</h1>
      <Tarjeta>
        <h2 className="mb-2 font-bold">Alumnes a pròva · {pruebas.filter(p => p.estado === 'Pendent').length} pendent(s)</h2>
        <ul className="divide-y divide-linha">
          {pruebas.map(p => {
            const a = estado.alumnos.find(x => x.id === p.alumnoId);
            const frec = frecuenciasDisponibles(estado, p.actividadId)[0];
            return (
              <li key={p.id} className="py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1"><b>{a?.nombre}</b> <span className="text-sm text-suau">· {a?.clase} · {nombreActividad(estado, p.actividadId)} · {fechaTxt(p.fecha)} · {nombreMonitor(estado, p.monitorId)}</span></span>
                  <Etiqueta tono={p.estado === 'Pendent' ? 'avis' : p.estado === 'Inscrit' ? 'ok' : 'neutro'}>{p.estado}</Etiqueta>
                </div>
                {(p.estado === 'Pendent' || p.estado === 'Revisat') && (
                  <div className="mt-1 flex flex-wrap gap-2">
                    <Boton disabled={!frec} onClick={() => ejecutar(revisarPrueba(estado, p.id, 'Inscrit', ADMIN, { alumnoId: p.alumnoId, actividadId: p.actividadId, frecuencia: frec, inicio: `${p.fecha.slice(0, 7)}-01` < estado.temporada.inicio ? estado.temporada.inicio : `${p.fecha.slice(0, 7)}-01`, exento: false, motivo: '' }), 'Inscrit definitivament.')}>Inscriuer definitivament</Boton>
                    {p.estado === 'Pendent' && <Boton variante="secundario" onClick={() => ejecutar(revisarPrueba(estado, p.id, 'Revisat', ADMIN), 'Pròva revisada.')}>Revisada</Boton>}
                    <Boton variante="suave" onClick={() => ejecutar(revisarPrueba(estado, p.id, 'Descartat', ADMIN), 'Inscripcion descartada.')}>Descartar inscripcion</Boton>
                  </div>
                )}
              </li>
            );
          })}
          {!pruebas.length && <li className="py-2 text-sm text-suau">Cap pròva.</li>}
        </ul>
      </Tarjeta>
      <Tarjeta>
        <h2 className="mb-2 font-bold">Sessions pendentes · {sesiones.length}</h2>
        <ul className="divide-y divide-linha text-sm">
          {sesiones.map(x => (
            <li key={x.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="min-w-0 flex-1"><b>{nombreActividad(estado, x.actividadId)}</b> · {fechaTxt(x.fecha)} · {nombreMonitor(estado, x.monitorId)}</span>
              <Etiqueta tono="avis">{ESTADO_PAGO_TXT[pagoSesion(estado, x).estado]}</Etiqueta>
            </li>
          ))}
        </ul>
        {sesiones.length > 0 && <Boton variante="suave" className="mt-1" onClick={irSesiones}>Resòlver en Sessions</Boton>}
      </Tarjeta>
    </div>
  );
}
