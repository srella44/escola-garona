import { useState } from 'react';
import { Download } from 'lucide-react';
import { alumno, informeAsistencia, mesDe, mesTxt, mesesEntre, nombreActividad, MAX_MESES_INFORME, sumarDias } from '@garona/reglas-aee';
import { ConPantalla, hoyInicial, useDatos } from '../datos';
import { fuente } from '../fuente';
import { BarraApilada, Boton, Cabecera, Cifras, Fila, MenuMas, Seccion, Selector, Vacio } from '../ui';

/**
 * Informe de asistencia (solo lectura): de un mes a otro (máx. 12), una actividad o todas, y un
 * alumno o todos; cifras, por mes, por actividad y por alumno (filas, sin tablas), y el mismo
 * filtro en CSV (queda en el registro). Las cifras las calcula la regla `informeAsistencia`.
 */
export function VistaAsistencia() {
  const [f, setF] = useState(() => ({ desde: mesDe(hoyInicial()), fins: mesDe(hoyInicial()), actividadId: '' }));
  return (
    <ConPantalla p={{ p: 'assistencia', desde: f.desde, fins: f.fins, ...(f.actividadId ? { actividadId: f.actividadId } : {}) }} mantener>
      <VistaAsistenciaIn f={f} setF={setF} />
    </ConPantalla>
  );
}

/** Último día de un mes `YYYY-MM`. */
export const finMes = (m: string) => sumarDias(`${sumarDias(`${m}-28`, 4).slice(0, 7)}-01`, -1);
const pct = (a: number, t: number) => (t ? `${Math.round((a / t) * 100)} %` : '—');
type Filtro = { desde: string; fins: string; actividadId: string };

function VistaAsistenciaIn({ f, setF }: { f: Filtro; setF: (f: Filtro) => void }) {
  const { estado, ahora } = useDatos();
  const [alumnoElegido, setAlumnoId] = useState('');
  const meses = mesesEntre(estado.temporada.inicio, ahora.fecha < estado.temporada.fin ? ahora.fecha : estado.temporada.fin);
  const opcionesMes = meses.map(m => ({ v: m, t: mesTxt(m) }));
  // Alumnado que aparece en las listas del filtro (para elegir uno).
  const todos = informeAsistencia(estado, { desde: f.desde, hasta: f.fins, actividadId: f.actividadId || null }, ahora).porAlumno;
  // El alumno elegido se mantiene al cambiar de meses mientras siga en las listas del periodo; si no, «Toti».
  const alumnoId = todos.some(a => a.alumnoId === alumnoElegido) ? alumnoElegido : '';
  const inf = informeAsistencia(estado, { desde: f.desde, hasta: f.fins, actividadId: f.actividadId || null, alumnoId: alumnoId || null }, ahora);
  const nombre = (id: string) => alumno(estado, id)?.nombre ?? '—';
  const cambiar = (x: Partial<Filtro>) => {
    const n = { ...f, ...x };
    // «Desde» después de «fins», o más de 12 meses: se ajusta el otro extremo.
    if (n.fins < n.desde) { if (x.desde) n.fins = n.desde; else n.desde = n.fins; }
    const rango = mesesEntre(`${n.desde}-01`, `${n.fins}-01`);
    if (rango.length > MAX_MESES_INFORME) { if (x.desde) n.fins = rango[MAX_MESES_INFORME - 1]; else n.desde = rango[rango.length - MAX_MESES_INFORME]; }
    setF(n);
  };
  const exportar = () => void fuente.exportar('assistencia', { desde: f.desde, fins: f.fins, activitat: f.actividadId || undefined, alumne: alumnoId || undefined });
  const total = inf.presentes + inf.ausentes;

  return (
    <div className="mx-auto max-w-5xl space-y-3">
      <Cabecera titulo="Assisténcia" sub={f.desde === f.fins ? mesTxt(f.desde) : `${mesTxt(f.desde)} – ${mesTxt(f.fins)}`}
        accion={<>
          <Boton variante="secundario" className="px-3" onClick={exportar}><Download size={16} aria-hidden /> CSV</Boton>
          <MenuMas opciones={[{ t: 'Exportar sessions deth periòde (CSV)', icono: Download, onClick: () => void fuente.exportar('sessions', { desde: `${f.desde}-01`, fins: finMes(f.fins) }) }]} />
        </>} />
      <div className="grid gap-2 rounded-2xl border border-linha bg-superficie p-3 sm:grid-cols-2 lg:grid-cols-4">
        <Selector etiqueta="Des de" valor={f.desde} onCambio={v => cambiar({ desde: v })} opciones={opcionesMes} />
        <Selector etiqueta="Enquia" valor={f.fins} onCambio={v => cambiar({ fins: v })} opciones={opcionesMes} />
        <Selector etiqueta="Activitat" valor={f.actividadId} onCambio={v => { setAlumnoId(''); cambiar({ actividadId: v }); }}
          opciones={[{ v: '', t: 'Totes es activitats' }, ...estado.actividades.filter(a => a.estado !== 'Arxivada').map(a => ({ v: a.id, t: a.nombre }))]} />
        <Selector etiqueta="Alumne" valor={alumnoId} onCambio={setAlumnoId}
          opciones={[{ v: '', t: `Toti (${todos.length})` }, ...[...todos].sort((a, b) => nombre(a.alumnoId).localeCompare(nombre(b.alumnoId))).map(a => ({ v: a.alumnoId, t: nombre(a.alumnoId) }))]} />
      </div>
      <Cifras items={[
        { t: 'Sessions realizades', v: inf.realizadas },
        { t: 'Listes pendentes', v: inf.pendientes, tono: inf.pendientes ? 'avis' : undefined },
        { t: 'Assisténcies', v: `${inf.presentes} · ${pct(inf.presentes, total)}`, tono: 'ok' },
        { t: 'Abséncies', v: inf.ausentes, tono: inf.ausentes ? 'error' : undefined },
      ]} />
      {inf.porMes.length > 1 && (
        <Seccion titulo="Per mes">
          <ul className="divide-y divide-linha">
            {inf.porMes.map(m => (
              <li key={m.mes} className="px-4 py-2.5">
                <div className="flex items-baseline justify-between gap-2 text-sm"><b className="capitalize">{mesTxt(m.mes)}</b><span className="text-suau">{m.sesiones} sessions · {m.presentes} P · {m.ausentes} A · <b className="text-tinta">{pct(m.presentes, m.presentes + m.ausentes)}</b></span></div>
                <div className="mt-1.5"><BarraApilada total={m.presentes + m.ausentes} partes={[{ n: m.presentes, color: 'bg-ok-clar' }, { n: m.ausentes, color: 'bg-error-clar' }]} /></div>
              </li>
            ))}
          </ul>
        </Seccion>
      )}
      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        <Seccion titulo="Per activitat" n={inf.porActividad.length}>
          <ul className="divide-y divide-linha">
            {inf.porActividad.map(a => (
              <li key={a.actividadId}>
                <Fila titulo={nombreActividad(estado, a.actividadId)}
                  detalle={`${a.sesiones} sessions · ${a.pasadas} listes passades · ${a.alumnos} alumnes · ${a.presentes} P · ${a.ausentes} A`}
                  derecha={<b className="text-sm">{pct(a.presentes, a.presentes + a.ausentes)}</b>} />
              </li>
            ))}
          </ul>
          {!inf.porActividad.length && <Vacio>Cap session en aguest periòde.</Vacio>}
        </Seccion>
        <Seccion titulo="Per alumne" n={inf.porAlumno.length}>
          <ul className="divide-y divide-linha">
            {inf.porAlumno.map(a => (
              <li key={a.alumnoId}>
                <Fila titulo={nombre(a.alumnoId)} onClick={alumnoId ? undefined : () => setAlumnoId(a.alumnoId)} flecha={false}
                  detalle={`${alumno(estado, a.alumnoId)?.clase ?? ''} · ${a.presentes} presents · ${a.ausentes} absents`}
                  derecha={<b className="text-sm">{pct(a.presentes, a.presentes + a.ausentes)}</b>} />
              </li>
            ))}
          </ul>
          {!inf.porAlumno.length && <Vacio>Cap lista passada en aguest periòde.</Vacio>}
        </Seccion>
      </div>
    </div>
  );
}
