import { useState } from 'react';
import { ConPantalla, hoyInicial, useDatos } from '../datos';
import { estadoLista, mesDe, mesTxt, mesesEntre, nombreActividad, plantilla } from '@garona/reglas-aee';
import { Kpi, Selector, Tabla, Tarjeta } from '../ui';

/** Informe de asistencia (solo lectura): por actividad y por alumno. */
export function VistaAsistencia() {
  const [mes, setMes] = useState(() => mesDe(hoyInicial()));
  return <ConPantalla p={{ p: 'assistencia', mes }} mantener><VistaAsistenciaIn mes={mes} setMes={setMes} /></ConPantalla>;
}

function VistaAsistenciaIn({ mes, setMes }: { mes: string; setMes: (m: string) => void }) {
  const { estado, ahora } = useDatos();
  const meses = mesesEntre(estado.temporada.inicio, ahora.fecha).reverse();
  const [act, setAct] = useState('toti');
  const sesiones = estado.sesiones.filter(x => mesDe(x.fecha) === mes && x.tipo !== 'Cancelada' && x.aprobacion !== 'Refusada' && (act === 'toti' || x.actividadId === act));
  const estados = sesiones.map(x => estadoLista(estado, x, ahora));
  const asis = estado.asistencias.filter(a => sesiones.some(x => x.id === a.sesionId));
  const presentes = asis.filter(a => a.estado === 'PRESENT').length;
  const ausentes = asis.filter(a => a.estado === 'ABSENT').length;
  const porAlumno = new Map<string, { p: number; a: number }>();
  for (const x of asis) { const v = porAlumno.get(x.alumnoId) ?? { p: 0, a: 0 }; if (x.estado === 'PRESENT') v.p++; if (x.estado === 'ABSENT') v.a++; porAlumno.set(x.alumnoId, v); }
  const actividades = [...new Set(sesiones.map(x => x.actividadId))];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-extrabold">Assisténcia</h1>
      <div className="grid grid-cols-2 gap-2 sm:w-[28rem]">
        <Selector etiqueta="Mes" valor={mes} onCambio={setMes} opciones={meses.map(m => ({ v: m, t: mesTxt(m) }))} />
        <Selector etiqueta="Activitat" valor={act} onCambio={setAct} opciones={[{ v: 'toti', t: 'Totes' }, ...estado.actividades.map(a => ({ v: a.id, t: a.nombre }))]} />
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Kpi titulo="Sessions realizades" valor={estados.filter(e => e !== 'Futura').length} />
        <Kpi titulo="Listes pendentes" valor={estados.filter(e => e === 'Lista pendenta').length} tono={estados.includes('Lista pendenta') ? 'avis' : undefined} />
        <Kpi titulo="Assisténcies" valor={presentes} tono="ok" />
        <Kpi titulo="Abséncies" valor={ausentes} tono={ausentes ? 'error' : undefined} />
      </div>
      <Tarjeta>
        <h2 className="mb-2 font-bold">Per activitat</h2>
        <Tabla cabecera={['Activitat', 'Sessions', 'Listes passades', 'Alumnes', '% assisténcia']}>
          {actividades.map(id => {
            const ss = sesiones.filter(x => x.actividadId === id);
            const as = asis.filter(a => ss.some(x => x.id === a.sesionId));
            const p = as.filter(a => a.estado === 'PRESENT').length; const t = as.filter(a => a.estado !== 'Pendent').length;
            return (
              <tr key={id}>
                <td className="px-2 py-2 font-semibold">{nombreActividad(estado, id)}</td>
                <td className="px-2 py-2">{ss.length}</td>
                <td className="px-2 py-2">{ss.filter(x => estadoLista(estado, x, ahora) === 'Lista passada').length}</td>
                <td className="px-2 py-2">{ss.length ? plantilla(estado, ss[ss.length - 1]).length : 0}</td>
                <td className="px-2 py-2">{t ? `${Math.round((p / t) * 100)} %` : '—'}</td>
              </tr>
            );
          })}
        </Tabla>
      </Tarjeta>
      <Tarjeta>
        <h2 className="mb-2 font-bold">Per alumne</h2>
        <Tabla cabecera={['Alumne', 'Grop', 'Presents', 'Absents', '%']}>
          {[...porAlumno].sort((x, y) => (estado.alumnos.find(a => a.id === x[0])?.nombre ?? '').localeCompare(estado.alumnos.find(a => a.id === y[0])?.nombre ?? '')).map(([id, v]) => {
            const a = estado.alumnos.find(x => x.id === id);
            return (
              <tr key={id}>
                <td className="px-2 py-2 font-semibold">{a?.nombre ?? '—'}</td>
                <td className="px-2 py-2">{a?.clase}</td>
                <td className="px-2 py-2">{v.p}</td>
                <td className="px-2 py-2">{v.a}</td>
                <td className="px-2 py-2">{v.p + v.a ? `${Math.round((v.p / (v.p + v.a)) * 100)} %` : '—'}</td>
              </tr>
            );
          })}
        </Tabla>
      </Tarjeta>
    </div>
  );
}
