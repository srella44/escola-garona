import { useState } from 'react';
import { ChartColumn, ChevronRight, FileText } from 'lucide-react';
import { useSesion } from '../sesion';
import { alumnosDeClase, claseDeAlumno, clasesConAlumnos, AvisoBarrat, opcionesTrimestre } from '../componentes/comun';
import { Cabecera, Etiqueta, Segmentado, Vacio, type Tono } from '../ui';
import { esResponsable, documentoDe, esDireccion, esTutorDe, type EstadoInforme } from '@garona/reglas-escenarios';
import { useDatos } from '../datos';

const TONO: Record<EstadoInforme, Tono> = { Pendent: 'neutro', 'En cors': 'info', 'Entà revisar': 'avis', Validat: 'ok', Barrat: 'neutro' };

/*
 * «Informes»: los de la tutoría por trimestre (lo que toca revisar primero) y las estadísticas de cada clase.
 * Quien no es tutor ve las estadísticas de las clases donde evalúa. Cada informe abre su pantalla de siempre.
 */
export function VistaInformes() {
  const { estado, yo } = useDatos();
  const { ir } = useSesion();
  const clasesTut = clasesConAlumnos(estado).filter(c => esTutorDe(estado, yo, c.id) || esDireccion(yo));
  const [claseId, setClaseId] = useState(clasesTut[0]?.id ?? '');
  const [tri, setTri] = useState(() => estado.trimestres.find(t => estado.documentos.some(d => d.trimestreId === t.id && d.estado === 'Entà revisar'))?.id
    ?? estado.trimestres.find(t => !t.cerrado)?.id ?? estado.trimestres[0]?.id ?? '');
  const misClases = clasesConAlumnos(estado).filter(c => clasesTut.includes(c)
    || estado.participaciones.some(p => esResponsable(estado, yo.id, p) && claseDeAlumno(estado, p.alumnoId).id === c.id));
  const orden: Record<EstadoInforme, number> = { 'Entà revisar': 0, 'En cors': 1, Pendent: 2, Validat: 3, Barrat: 4 };
  const filas = alumnosDeClase(estado, claseId).map(a => ({ a, doc: documentoDe(estado, a.id, tri) }))
    .sort((x, y) => orden[x.doc.estado] - orden[y.doc.estado]);

  return (
    <div className="space-y-4">
      <Cabecera titulo="Informes" subtitulo={clasesTut.length ? 'Es informes dera tutoria e es estadistiques.' : 'Estadistiques des tues classes.'} />
      {clasesTut.length > 0 && (
        <section className="space-y-2">
          {clasesTut.length > 1 && (
            <Segmentado etiqueta="Classa" valor={claseId} onCambio={setClaseId} opciones={clasesTut.map(c => ({ v: c.id, t: c.nombre }))} />
          )}
          <Segmentado etiqueta="Trimèstre" valor={tri} onCambio={setTri} opciones={opcionesTrimestre(estado)} />
          <AvisoBarrat trimestreId={tri} />
          <ul className="divide-y-2 divide-linha overflow-hidden rounded-3xl border-2 border-linha bg-superficie" aria-label="Informes dera classa">
            {filas.map(({ a, doc }) => (
              <li key={a.id}>
                <button type="button" onClick={() => ir({ v: 'informe', alumnoId: a.id, trimestreId: tri })}
                  className="flex min-h-14 w-full items-center gap-3 px-3 text-left hover:bg-fons/60">
                  <FileText size={18} className="shrink-0 text-suau" />
                  <span className="min-w-0 flex-1 truncate font-extrabold">{a.nombre}</span>
                  <Etiqueta tono={TONO[doc.estado]}>{doc.estado}</Etiqueta>
                  <ChevronRight size={16} className="shrink-0 text-suau" />
                </button>
              </li>
            ))}
          </ul>
        </section>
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
