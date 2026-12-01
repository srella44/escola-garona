import { GraduationCap } from 'lucide-react';
import { useSesion } from '../sesion';
import { BuscadorAlumnos, claseTutor, alumnosDeClase } from '../componentes/comun';
import { ClasesCentro } from '../componentes/ClasesCentro';
import { Cabecera } from '../ui';
import { useDatos } from '../datos';
import { ChevronRight } from 'lucide-react';

/*
 * «Alumnat»: buscar un alumno, la tutoría a un toque y las clases (las mías primero, después todo el centro
 * en filas compactas). Lo que antes estaba debajo de la pantalla de inicio.
 */
export function VistaAlumnat() {
  const { estado, yo } = useDatos();
  const { ir } = useSesion();
  const tutoria = claseTutor(estado, yo.id);
  return (
    <div className="space-y-4">
      <Cabecera titulo="Alumnat" subtitulo="Cerca un alumne o dubrís ua classa." />
      <BuscadorAlumnos />
      {tutoria && (
        <button type="button" onClick={() => ir({ v: 'tutoria' })}
          className="flex min-h-16 w-full items-center gap-3 rounded-3xl border-2 border-linha bg-superficie p-3 text-left hover:border-blau/30">
          <span className="inclinat-e grid size-11 shrink-0 place-items-center rounded-[14px] bg-sorelh text-tinta" aria-hidden><GraduationCap size={22} /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-black">Tutoria · {tutoria.nombre}</span>
            <span className="block text-xs font-semibold text-suau">{alumnosDeClase(estado, tutoria.id).length} alumnes · avaloracions, informes e eleccions</span>
          </span>
          <ChevronRight size={18} className="text-suau" />
        </button>
      )}
      <ClasesCentro />
    </div>
  );
}
