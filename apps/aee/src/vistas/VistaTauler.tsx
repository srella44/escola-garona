import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useDemo } from '../demo/store';
import {
  asignacionesVigentes, euros, horasTxt, mesDe, mesTxt, mesesEntre, monitoresDelMes, nombreActividad, nombreMonitor, pagoSesion,
  resumenLiquidacion,
} from '../demo/logica';
import { Boton, Etiqueta, Kpi, Selector, Tarjeta } from '../ui';

export function VistaTauler({ ir }: { ir: (pestana: string) => void }) {
  const { estado, ahora } = useDemo();
  const meses = mesesEntre(estado.temporada.inicio, ahora.fecha).filter(m => estado.sesiones.some(x => mesDe(x.fecha) === m)).reverse();
  const [mes, setMes] = useState(meses[0] ?? mesDe(ahora.fecha));
  const monitoresActivos = estado.monitores.filter(m => m.activo && m.rol !== 'Administrador AEE');
  const sinTarifa = monitoresActivos.filter(m => m.tarifaHora === null).length;
  const activas = estado.actividades.filter(a => a.estado === 'Activa');
  const sinMonitor = activas.filter(a => !asignacionesVigentes(estado, a.id, ahora.fecha).length).length;
  const resumenes = monitoresDelMes(estado, mes).map(id => resumenLiquidacion(estado, id, mes)).filter(r => r.sesiones || r.ajustes || r.pendientes);
  const despesa = resumenes.reduce((t, r) => t + r.total, 0);
  const pendientesLiq = resumenes.filter(r => r.estado !== 'Pagada' && (r.sesiones || r.ajustes)).length;
  const delMes = estado.sesiones.filter(x => mesDe(x.fecha) === mes);
  const pagables = delMes.filter(x => pagoSesion(estado, x).estado === 'pagable');
  const sinTarifaSes = delMes.filter(x => { const p = pagoSesion(estado, x); return p.estado === 'pagable' && p.importe === null; }).length;
  const pendVal = estado.sesiones.filter(x => ['pendent-validacion', 'pendent-aprovacion'].includes(pagoSesion(estado, x).estado)).length;
  const maxMin = Math.max(1, ...resumenes.map(r => r.minutos));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-xl font-extrabold">Inici</h1>
        <div className="w-48"><Selector etiqueta="Mes" valor={mes} onCambio={setMes} opciones={meses.map(m => ({ v: m, t: mesTxt(m) }))} /></div>
      </div>
      {pendVal > 0 && (
        <button onClick={() => ir('sessions')} className="flex min-h-11 w-full items-center gap-2 rounded-2xl bg-avis-suau px-4 py-2 text-left text-sm font-semibold text-avis">
          <AlertTriangle size={18} /> {pendVal} session(s) pendentes de validar o d’aprovar. Non se paguen enquia que les resolgues.
        </button>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Kpi titulo="Sessions hètes" valor={pagables.length} nota={mesTxt(mes)} />
        <Kpi titulo="Ores registrades" valor={horasTxt(pagables.reduce((t, x) => t + x.minutos, 0))} />
        <Kpi titulo="Despensa mensuau" valor={euros(despesa)} nota={sinTarifaSes ? `${sinTarifaSes} sessions sense tarifa` : 'totes damb tarifa'} />
        <Kpi titulo="Liquidacions pendentes" valor={pendientesLiq} nota="sense pagar" tono={pendientesLiq ? 'avis' : 'ok'} />
        <Kpi titulo="Sessions sense tarifa" valor={sinTarifaSes} tono={sinTarifaSes ? 'error' : 'ok'} />
        <Kpi titulo="Monitors sense tarifa" valor={sinTarifa} nota={`${monitoresActivos.length} actius · ${sinMonitor} activitat(s) sense monitor`} tono={sinTarifa ? 'avis' : 'ok'} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta className="min-w-0">
          <h2 className="mb-3 font-bold">Ores per monitor · {mesTxt(mes)}</h2>
          <ul className="space-y-2">
            {resumenes.map(r => (
              <li key={r.monitorId} className="text-sm">
                <div className="flex justify-between gap-2"><span className="truncate font-semibold">{nombreMonitor(estado, r.monitorId)}</span><span className="shrink-0">{horasTxt(r.minutos)} · {euros(r.total)}</span></div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-fons"><div className="h-full rounded-full bg-marca-clar" style={{ width: `${(r.minutos / maxMin) * 100}%` }} /></div>
                  <Etiqueta tono={r.estado === 'Pagada' ? 'ok' : r.estado === 'Borrador' ? 'neutro' : 'avis'}>{r.estado}</Etiqueta>
                </div>
              </li>
            ))}
          </ul>
          <Boton variante="suave" className="mt-2" onClick={() => ir('liquidacions')}>Anar as pagaments</Boton>
        </Tarjeta>
        <Tarjeta className="min-w-0">
          <h2 className="mb-3 font-bold">Darrèri registres</h2>
          <ul className="divide-y divide-linha text-sm">
            {[...estado.sesiones].filter(x => x.fecha <= ahora.fecha).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.inicio.localeCompare(a.inicio)).slice(0, 8).map(x => (
              <li key={x.id} className="flex items-center gap-2 py-1.5">
                <span className="w-12 shrink-0 font-mono text-xs text-suau">{x.fecha.slice(8)}/{x.fecha.slice(5, 7)}</span>
                <span className="min-w-0 flex-1 truncate"><b>{nombreActividad(estado, x.actividadId)}</b> · {nombreMonitor(estado, x.monitorId)}</span>
                <Etiqueta tono={x.tipo === 'Cancelada' ? 'error' : x.substitucion ? 'lila' : x.plaza === null ? 'marca' : 'neutro'}>{x.tipo === 'Cancelada' ? 'Anullada' : x.substitucion ? 'Substitucion' : x.plaza === null ? 'Extra' : 'Normau'}</Etiqueta>
              </li>
            ))}
          </ul>
          <Boton variante="suave" className="mt-2" onClick={() => ir('sessions')}>Veir toti</Boton>
        </Tarjeta>
      </div>
    </div>
  );
}
