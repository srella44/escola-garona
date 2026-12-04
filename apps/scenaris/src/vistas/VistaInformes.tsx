import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useSesion } from '../sesion';
import { claseDeAlumno, clasesConAlumnos } from '../componentes/comun';
import { Boton, Cabecera, Chips, Progreso, Vacio } from '../ui';
import { clasesDeInformes, contarEstados, esDireccion, esResponsable, type Clase } from '@garona/reglas-escenarios';
import { useDatos } from '../datos';
import { ListaInformesClase, SelectorTrimestreInformes, trimestreInicialInformes } from '../componentes/ListaInformes';

/*
 * «Informes»: SOLO los de la tutoría (efectiva: el sustituto de un tutor de baja, en su lugar), por trimestre, y
 * las estadísticas de cada clase. Igual para la dirección y la administración (pedido del usuario, 2026-12-04): los
 * de todo el centro están en «Consòla › Informes deth centre». Con una tutoría, sin selector de clase; con varias,
 * chips. Quien no es tutor ve las estadísticas de las clases donde evalúa.
 * Las estadísticas van ARRIBA (pedido del usuario, 2026-12-04: «si no, no se ve»), en una tira compacta: una
 * baldosa por clase (tutoría primero) con el % de avaloracions acabades y su barra; abre «Estadistiques». Con
 * tutoría se enseñan 2 y el resto se despliega, para no empujar la lista de informes en el móvil.
 */
export function VistaInformes() {
  const { estado, yo } = useDatos();
  const { raiz } = useSesion();
  const clasesTut = clasesDeInformes(estado, yo);
  const [claseSel, setClaseId] = useState(clasesTut[0]?.id ?? '');
  const claseId = clasesTut.some(c => c.id === claseSel) ? claseSel : clasesTut[0]?.id ?? '';
  const [tri, setTri] = useState(() => trimestreInicialInformes(estado));
  const misClases = clasesConAlumnos(estado).filter(c => clasesTut.includes(c)
    || estado.participaciones.some(p => esResponsable(estado, yo.id, p) && claseDeAlumno(estado, p.alumnoId).id === c.id));

  return (
    <div className="space-y-4">
      <Cabecera titulo="Informes" subtitulo={clasesTut.length ? `Es informes dera tutoria (${clasesTut.map(c => c.nombre).join(', ')}) e es estadistiques.` : 'Estadistiques des tues classes.'} />
      <EstadistiquesClasses clases={[...clasesTut.filter(c => misClases.includes(c)), ...misClases.filter(c => !clasesTut.includes(c))]} plegar={clasesTut.length > 0} />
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
    </div>
  );
}

const VISIBLES = 2;

function EstadistiquesClasses({ clases, plegar }: { clases: Clase[]; plegar: boolean }) {
  const { estado } = useDatos();
  const { ir } = useSesion();
  const [todas, setTodas] = useState(false);
  const claseDe = new Map(estado.alumnos.map(a => [a.id, claseDeAlumno(estado, a.id).id]));
  const datos = clases.map(c => {
    const ct = contarEstados(estado.participaciones.filter(p => claseDe.get(p.alumnoId) === c.id));
    const validas = ct.Acabada + ct['En cors'] + ct.Pendent;
    return { c, acabadas: ct.Acabada, validas, pct: validas ? Math.round((ct.Acabada / validas) * 100) : 0 };
  });
  const vis = plegar && !todas ? datos.slice(0, VISIBLES) : datos;
  return (
    <section aria-label="Estadistiques per classa" className="space-y-1.5">
      <h2 className="px-1 text-xs font-black tracking-wider text-suau uppercase">Estadistiques per classa</h2>
      {!datos.length ? <Vacio>Encara non as classes damb avaloracions.</Vacio> : (
        <ul className={`grid gap-1.5 ${datos.length > 1 ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4' : ''}`}>
          {vis.map(({ c, acabadas, validas, pct }) => (
            <li key={c.id}>
              <button type="button" onClick={() => ir({ v: 'estadisticas', claseId: c.id })}
                aria-label={`Estadistiques de ${c.nombre}: ${pct}% des avaloracions acabades (${acabadas} de ${validas})`}
                className="flex w-full flex-col gap-1 rounded-2xl border-2 border-linha bg-superficie px-3 py-2 text-left hover:border-blau/30">
                <span className="flex w-full items-center gap-1.5">
                  <span className="font-black whitespace-nowrap">{c.nombre}</span>
                  <span className="ml-auto text-sm font-extrabold text-ok">{pct}%</span>
                  <ChevronRight size={14} className="shrink-0 text-suau" aria-hidden />
                </span>
                <Progreso valor={acabadas} max={validas} color="var(--color-ok)" />
                <span className="text-[11px] font-bold text-suau">{validas ? `${acabadas}/${validas} avaloracions acabades` : 'sense avaloracions'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {plegar && datos.length > VISIBLES && (
        <button type="button" onClick={() => setTodas(!todas)} aria-expanded={todas}
          className="flex min-h-9 items-center gap-1 px-1 text-sm font-extrabold text-blau">
          <ChevronDown size={16} className={todas ? 'rotate-180' : ''} aria-hidden />
          {todas ? 'Veir mens' : `Veir totes (${datos.length})`}
        </button>
      )}
    </section>
  );
}
