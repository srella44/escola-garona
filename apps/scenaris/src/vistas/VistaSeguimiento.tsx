import { useState } from 'react';
import { ClipboardCheck, ListChecks } from 'lucide-react';
import {
  ListaGrupos, agrupar, claseDeAlumno, clasesConAlumnos, AvisoBarrat, opcionesTrimestre,
} from '../componentes/comun';
import { BarraApilada, COLOR_ESTADO, Cabecera, Chips, LeyendaPuntos, Segmentado, Selector, Vacio } from '../ui';
import { esResponsable, esDireccion, contarEstados, type Participacion } from '@garona/reglas-escenarios';
import { useDatos } from '../datos';

type FiltroEstado = 'toti' | 'abiertas' | 'Acabada';

/*
 * «Eth mèn seguiment» y «Seguiment generau». En Zite: 4–7 cifras, 4–6 desplegables y
 * una lista larga de tarjetas. Aquí: una barra con el estado, trimestre como segmentado,
 * dos filtros (clase y responsable, solo en el general) y la lista agrupada por escenario y turno.
 */
export function VistaSeguimiento({ general }: { general: boolean }) {
  const { estado, yo } = useDatos();
  const [tri, setTri] = useState<string>('toti');
  const [clase, setClase] = useState('');
  const [resp, setResp] = useState('');
  const [filtro, setFiltro] = useState<FiltroEstado>('abiertas');

  const base = general ? estado.participaciones : estado.participaciones.filter(p => esResponsable(estado, yo.id, p));
  const filtradas = base.filter(p => (tri === 'toti' || p.trimestreId === tri) && (!clase || claseDeAlumno(estado, p.alumnoId).id === clase)
    && (!resp || esResponsable(estado, resp, p)));
  const c = contarEstados(filtradas);
  const pasa = (p: Participacion) => filtro === 'toti' || (filtro === 'Acabada' ? p.estado === 'Acabada' || p.estado === 'ABSENT' : p.estado === 'Pendent' || p.estado === 'En cors');
  const grupos = agrupar(estado, filtradas).filter(g => g.parts.some(pasa));

  return (
    <div className="space-y-3">
      <Cabecera titulo={general ? 'Seguiment generau' : 'Eth mèn seguiment'} icono={general ? <ListChecks /> : <ClipboardCheck />}
        subtitulo={general ? 'Toti es docents. Consulta e avaloracions.' : 'Es avaloracions que t’an assignat, per grop.'} />
      {!general && !base.length ? (
        <Vacio>{esDireccion(yo) ? 'Era direccion non a avaloracions assignades: consulta eth seguiment generau.' : 'Encara non t’an assignat cap d’avaloracion.'}</Vacio>
      ) : (
        <>
          <Segmentado etiqueta="Trimèstre" valor={tri} onCambio={setTri}
            opciones={[{ v: 'toti', t: 'Toti' }, ...opcionesTrimestre(estado)]} />
          <AvisoBarrat trimestreId={tri} />
          {general && (
            <div className="grid grid-cols-2 gap-2">
              <Selector etiqueta="Classa" valor={clase} onCambio={setClase} opciones={[{ v: '', t: 'Totes' }, ...clasesConAlumnos(estado).map(x => ({ v: x.id, t: x.nombre }))]} />
              <Selector etiqueta="Responsable" valor={resp} onCambio={setResp} opciones={[{ v: '', t: 'Toti' }, ...estado.docentes.filter(d => !esDireccion(d)).map(d => ({ v: d.id, t: d.nombre }))]} />
            </div>
          )}
          <div className="rounded-3xl bg-superficie p-3 border-2 border-linha">
            <p className="mb-2 text-sm"><b className="text-lg">{filtradas.length ? Math.round((c.Acabada / Math.max(1, filtradas.length - c.ABSENT)) * 100) : 0}%</b> acabades · {c.Pendent + c['En cors']} pendentes de {filtradas.length}</p>
            <BarraApilada partes={[
              { n: c.Acabada, color: COLOR_ESTADO.Acabada, t: 'acabades' }, { n: c['En cors'], color: COLOR_ESTADO['En cors'], t: 'en cors' },
              { n: c.Pendent, color: COLOR_ESTADO.Pendent, t: 'pendentes' }, { n: c.ABSENT, color: COLOR_ESTADO.ABSENT, t: 'absències' },
            ]} />
          </div>
          <Chips valor={filtro} onCambio={setFiltro} opciones={[
            { v: 'abiertas', t: 'Pendentes', n: c.Pendent + c['En cors'] }, { v: 'Acabada', t: 'Acabades', n: c.Acabada + c.ABSENT }, { v: 'toti', t: 'Toti', n: filtradas.length },
          ]} />
          <ListaGrupos grupos={grupos} yo={yo} conResponsables={general} vacio="Cap d’avaloracion damb aguesti filtres." />
          <LeyendaPuntos />
        </>
      )}
    </div>
  );
}
