import { useState } from 'react';
import { ConPantalla, hoyInicial, useDatos } from '../datos';
import { estadoLista, mesDe, mesTxt, mesesEntre, nombreActividad, plantilla } from '@garona/reglas-aee';
import { Cabecera, Cifras, Fila, Seccion, Selector, SelectorMes, Vacio } from '../ui';

/** Informe de asistencia (solo lectura): cifras del mes, por actividad y por alumno (filas, sin tablas). */
export function VistaAsistencia() {
  const [mes, setMes] = useState(() => mesDe(hoyInicial()));
  return <ConPantalla p={{ p: 'assistencia', mes }} mantener><VistaAsistenciaIn mes={mes} setMes={setMes} /></ConPantalla>;
}

const pct = (a: number, t: number) => (t ? `${Math.round((a / t) * 100)} %` : '—');

function VistaAsistenciaIn({ mes, setMes }: { mes: string; setMes: (m: string) => void }) {
  const { estado, ahora } = useDatos();
  const meses = mesesEntre(estado.temporada.inicio, ahora.fecha);
  const [act, setAct] = useState('toti');
  const sesiones = estado.sesiones.filter(x => mesDe(x.fecha) === mes && x.tipo !== 'Cancelada' && x.aprobacion !== 'Refusada' && (act === 'toti' || x.actividadId === act));
  const estados = sesiones.map(x => estadoLista(estado, x, ahora));
  const asis = estado.asistencias.filter(a => sesiones.some(x => x.id === a.sesionId));
  const presentes = asis.filter(a => a.estado === 'PRESENT').length;
  const ausentes = asis.filter(a => a.estado === 'ABSENT').length;
  const porAlumno = new Map<string, { p: number; a: number }>();
  for (const x of asis) { const v = porAlumno.get(x.alumnoId) ?? { p: 0, a: 0 }; if (x.estado === 'PRESENT') v.p++; if (x.estado === 'ABSENT') v.a++; porAlumno.set(x.alumnoId, v); }
  const actividades = [...new Set(sesiones.map(x => x.actividadId))];
  const nombre = (id: string) => estado.alumnos.find(a => a.id === id)?.nombre ?? '';
  const pendientes = estados.filter(e => e === 'Lista pendenta').length;

  return (
    <div className="mx-auto max-w-5xl space-y-3">
      <Cabecera titulo="Assisténcia" />
      <div className="grid gap-2 sm:grid-cols-2 lg:max-w-2xl">
        <SelectorMes mes={mes} meses={meses} onCambio={setMes} texto={mesTxt} />
        <Selector etiqueta="Activitat" ocultarEtiqueta valor={act} onCambio={setAct} opciones={[{ v: 'toti', t: 'Totes es activitats' }, ...estado.actividades.map(a => ({ v: a.id, t: a.nombre }))]} />
      </div>
      <Cifras items={[
        { t: 'Sessions realizades', v: estados.filter(e => e !== 'Futura').length },
        { t: 'Listes pendentes', v: pendientes, tono: pendientes ? 'avis' : undefined },
        { t: 'Assisténcies', v: presentes, tono: 'ok' },
        { t: 'Abséncies', v: ausentes, tono: ausentes ? 'error' : undefined },
      ]} />
      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        <Seccion titulo="Per activitat" n={actividades.length}>
          <ul className="divide-y divide-linha">
            {actividades.map(id => {
              const ss = sesiones.filter(x => x.actividadId === id);
              const as = asis.filter(a => ss.some(x => x.id === a.sesionId));
              const p = as.filter(a => a.estado === 'PRESENT').length; const t = as.filter(a => a.estado !== 'Pendent').length;
              return (
                <li key={id}>
                  <Fila titulo={nombreActividad(estado, id)}
                    detalle={`${ss.length} sessions · ${ss.filter(x => estadoLista(estado, x, ahora) === 'Lista passada').length} listes passades · ${ss.length ? plantilla(estado, ss[ss.length - 1]).length : 0} alumnes`}
                    derecha={<b className="text-sm">{pct(p, t)}</b>} />
                </li>
              );
            })}
          </ul>
          {!actividades.length && <Vacio>Cap session aguest mes.</Vacio>}
        </Seccion>
        <Seccion titulo="Per alumne" n={porAlumno.size}>
          <ul className="divide-y divide-linha">
            {[...porAlumno].sort((x, y) => nombre(x[0]).localeCompare(nombre(y[0]))).map(([id, v]) => (
              <li key={id}>
                <Fila titulo={nombre(id) || '—'}
                  detalle={`${estado.alumnos.find(a => a.id === id)?.clase ?? ''} · ${v.p} presents · ${v.a} absents`}
                  derecha={<b className="text-sm">{pct(v.p, v.p + v.a)}</b>} />
              </li>
            ))}
          </ul>
          {!porAlumno.size && <Vacio>Cap lista passada aguest mes.</Vacio>}
        </Seccion>
      </div>
    </div>
  );
}
