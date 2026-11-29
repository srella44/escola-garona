import { useState } from 'react';
import { ConPantalla, hoyInicial, useDatos } from '../datos';
import { euros, horasTxt, informeMes, mesDe, mesTxt, mesesEntre, nombreActividad, nombreMonitor, resumenCobros, saldoConcepto } from '@garona/reglas-aee';
import { Etiqueta, Kpi, Selector, Tabla, Tarjeta } from '../ui';

/** Informes simples en pantalla (la app real genera además PDF y CSV). */
export function VistaInformes() {
  const [mes, setMes] = useState(() => mesDe(hoyInicial()));
  return <ConPantalla p={{ p: 'informes', mes }} mantener><VistaInformesIn mes={mes} setMes={setMes} /></ConPantalla>;
}

function VistaInformesIn({ mes, setMes }: { mes: string; setMes: (m: string) => void }) {
  const { estado, ahora } = useDatos();
  const meses = mesesEntre(estado.temporada.inicio, ahora.fecha).reverse();
  const inf = informeMes(estado, mes);
  const cobros = resumenCobros(estado);
  const porActividadCobros = new Map<string, { previsto: number; cobrado: number; pendiente: number }>();
  for (const c of estado.conceptos) {
    if (c.anulado) continue;
    const s = saldoConcepto(estado, c);
    const f = porActividadCobros.get(c.actividadId) ?? { previsto: 0, cobrado: 0, pendiente: 0 };
    f.previsto += s.esperado; f.cobrado += s.pagado; f.pendiente += s.pendiente;
    porActividadCobros.set(c.actividadId, f);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-xl font-extrabold">Informes</h1>
        <div className="w-48"><Selector etiqueta="Mes" valor={mes} onCambio={setMes} opciones={meses.map(m => ({ v: m, t: mesTxt(m) }))} /></div>
      </div>
      <Tarjeta>
        <h2 className="mb-2 font-bold">Mensuau generau AEE · {mesTxt(mes)}</h2>
        <Tabla cabecera={['Activitat', 'Sessions', 'Ores', 'Cost monitors', 'Anullades', 'Assisténcia']}>
          {inf.porActividad.map(f => {
            const tot = f.presentes + f.ausentes;
            return (
              <tr key={f.actividadId}>
                <td className="px-2 py-2 font-semibold">{nombreActividad(estado, f.actividadId)}</td>
                <td className="px-2 py-2">{f.sesiones}</td>
                <td className="px-2 py-2">{horasTxt(f.minutos)}</td>
                <td className="px-2 py-2">{euros(f.importe)}</td>
                <td className="px-2 py-2">{f.anuladas}</td>
                <td className="px-2 py-2">{tot ? `${Math.round((f.presentes / tot) * 100)} % (${f.presentes}/${tot})` : '—'}</td>
              </tr>
            );
          })}
        </Tabla>
      </Tarjeta>
      <Tarjeta>
        <h2 className="mb-2 font-bold">Mensuau per monitor · {mesTxt(mes)}</h2>
        <Tabla cabecera={['Monitor', 'Sessions', 'Ores', 'Ajustaments', 'Totau', 'Estat']}>
          {inf.porMonitor.map(r => (
            <tr key={r.monitorId}>
              <td className="px-2 py-2 font-semibold">{nombreMonitor(estado, r.monitorId)}</td>
              <td className="px-2 py-2">{r.sesiones}{r.cedidas ? <span className="text-xs text-suau"> (+{r.cedidas} cedides)</span> : null}</td>
              <td className="px-2 py-2">{horasTxt(r.minutos)}</td>
              <td className="px-2 py-2">{euros(r.ajustes)}</td>
              <td className="px-2 py-2 font-bold">{euros(r.total)}</td>
              <td className="px-2 py-2"><Etiqueta tono={r.estado === 'Pagada' ? 'ok' : r.estado === 'Borrador' ? 'neutro' : 'avis'}>{r.estado}</Etiqueta></td>
            </tr>
          ))}
        </Tabla>
      </Tarjeta>
      <div className="grid grid-cols-3 gap-2">
        <Kpi titulo="Famílhes: previst" valor={euros(cobros.previsto)} />
        <Kpi titulo="Crubat" valor={euros(cobros.cobrado)} tono="ok" />
        <Kpi titulo="Pendent" valor={euros(cobros.pendiente)} tono="avis" />
      </div>
      <Tarjeta>
        <h2 className="mb-2 font-bold">Crubaments per activitat · {estado.temporada.nombre}</h2>
        <Tabla cabecera={['Concèpte', 'Previst', 'Crubat', 'Pendent']}>
          {[...porActividadCobros].map(([id, f]) => (
            <tr key={id}>
              <td className="px-2 py-2 font-semibold">{nombreActividad(estado, id)}</td>
              <td className="px-2 py-2">{euros(f.previsto)}</td>
              <td className="px-2 py-2">{euros(f.cobrado)}</td>
              <td className="px-2 py-2">{euros(f.pendiente)}</td>
            </tr>
          ))}
        </Tabla>
      </Tarjeta>
    </div>
  );
}
