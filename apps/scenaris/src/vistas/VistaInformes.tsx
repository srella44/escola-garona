import { useState } from 'react';
import { ChartColumn, ChevronRight } from 'lucide-react';
import { useSesion } from '../sesion';
import { claseDeAlumno, clasesConAlumnos } from '../componentes/comun';
import { Boton, Cabecera, Chips, Vacio } from '../ui';
import { clasesDeInformes, esDireccion, esResponsable } from '@garona/reglas-escenarios';
import { useDatos } from '../datos';
import { ListaInformesClase, SelectorTrimestreInformes, trimestreInicialInformes } from '../componentes/ListaInformes';

/*
 * «Informes»: SOLO los de la tutoría (efectiva: el sustituto de un tutor de baja, en su lugar), por trimestre, y
 * las estadísticas de cada clase. Igual para la dirección y la administración (pedido del usuario, 2026-12-04): los
 * de todo el centro están en «Consòla › Informes deth centre». Con una tutoría, sin selector de clase; con varias,
 * chips. Quien no es tutor ve las estadísticas de las clases donde evalúa.
 */
export function VistaInformes() {
  const { estado, yo } = useDatos();
  const { ir, raiz } = useSesion();
  const clasesTut = clasesDeInformes(estado, yo);
  const [claseSel, setClaseId] = useState(clasesTut[0]?.id ?? '');
  const claseId = clasesTut.some(c => c.id === claseSel) ? claseSel : clasesTut[0]?.id ?? '';
  const [tri, setTri] = useState(() => trimestreInicialInformes(estado));
  const misClases = clasesConAlumnos(estado).filter(c => clasesTut.includes(c)
    || estado.participaciones.some(p => esResponsable(estado, yo.id, p) && claseDeAlumno(estado, p.alumnoId).id === c.id));

  return (
    <div className="space-y-4">
      <Cabecera titulo="Informes" subtitulo={clasesTut.length ? `Es informes dera tutoria (${clasesTut.map(c => c.nombre).join(', ')}) e es estadistiques.` : 'Estadistiques des tues classes.'} />
      {clasesTut.length > 0 ? (
        <section className="space-y-2">
          {clasesTut.length > 1 && <Chips valor={claseId} onCambio={setClaseId} opciones={clasesTut.map(c => ({ v: c.id, t: c.nombre }))} />}
          <SelectorTrimestreInformes tri={tri} onCambio={setTri} />
          <ListaInformesClase claseId={claseId} tri={tri} />
        </section>
      ) : (
        <Vacio accion={esDireccion(yo) ? <Boton variante="secundario" onClick={() => raiz({ v: 'cInformes' })}>Informes deth centre</Boton> : undefined}>
          Non ès tutor de cap de classa: es informes les revisen es tutors.
        </Vacio>
      )}
      {clasesTut.length > 0 && esDireccion(yo) && (
        <button type="button" onClick={() => raiz({ v: 'cInformes' })} className="min-h-11 px-1 text-sm font-extrabold text-blau">Veir es informes de tot eth centre (Consòla) ›</button>
      )}
      <section>
        <h2 className="mb-2 px-1 text-lg font-black">Estadistiques per classa</h2>
        {!misClases.length ? <Vacio>Encara non as classes damb avaloracions.</Vacio> : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {misClases.map(c => (
              <li key={c.id}>
                <button type="button" onClick={() => ir({ v: 'estadisticas', claseId: c.id })}
                  className="flex min-h-14 w-full items-center gap-3 rounded-3xl border-2 border-linha bg-superficie px-3 text-left hover:border-blau/30">
                  <span className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-blau-suau text-blau" aria-hidden><ChartColumn size={20} /></span>
                  <span className="flex-1 font-extrabold">{c.nombre}</span>
                  <ChevronRight size={16} className="text-suau" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
