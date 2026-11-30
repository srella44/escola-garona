import { useState } from 'react';
import { ConPantalla, hoyInicial, useDatos } from '../datos';
import { euros, horasTxt, informeMes, mesDe, mesTxt, mesesEntre, nombreActividad, nombreMonitor, resumenCobros, saldoConcepto } from '@garona/reglas-aee';
import { Download } from 'lucide-react';
import { fuente } from '../fuente';
import { Cabecera, Fila, Lista, MenuMas, PasosLiq, Seccion, SelectorMes, Vacio } from '../ui';
import { finMes } from './VistaAsistencia';

/**
 * Informes en pantalla: el mes por actividad y por monitor, y los cobros de la temporada; «⋯»
 * exporta en CSV (queda en el registro). Los PDF de pago están en «Pagaments». Filas (nombre + detalle + cifra), nunca tablas que se
 * desplazan de lado en el móvil.
 */
export function VistaInformes() {
  const [mes, setMes] = useState(() => mesDe(hoyInicial()));
  return <ConPantalla p={{ p: 'informes', mes }} mantener><VistaInformesIn mes={mes} setMes={setMes} /></ConPantalla>;
}

const pct = (a: number, t: number) => (t ? `${Math.round((a / t) * 100)} %` : '—');

function VistaInformesIn({ mes, setMes }: { mes: string; setMes: (m: string) => void }) {
  const { estado, ahora } = useDatos();
  const meses = mesesEntre(estado.temporada.inicio, ahora.fecha);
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
  const costeMes = inf.porActividad.reduce((t, f) => t + f.importe, 0);

  return (
    <div className="mx-auto max-w-5xl space-y-3">
      <Cabecera titulo="Informes" accion={<MenuMas etiqueta="Exportar" opciones={[
        { t: 'Sessions deth mes (CSV)', icono: Download, onClick: () => void fuente.exportar('sessions', { desde: `${mes}-01`, fins: finMes(mes) }) },
        { t: 'Liquidacions deth mes (CSV)', icono: Download, onClick: () => void fuente.exportar('liquidacions', { desde: mes, fins: mes }) },
        { t: 'Assisténcia deth mes (CSV)', icono: Download, onClick: () => void fuente.exportar('assistencia', { desde: mes, fins: mes }) },
        { t: 'Activitats (CSV)', icono: Download, onClick: () => void fuente.exportar('activitats') },
        { t: 'Monitors, sense IBAN (CSV)', icono: Download, onClick: () => void fuente.exportar('monitors') },
      ]} />} />
      <div className="max-w-sm"><SelectorMes mes={mes} meses={meses} onCambio={setMes} texto={mesTxt} /></div>

      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        <Seccion titulo={`Per activitat · ${euros(costeMes)}`}>
          <ul className="divide-y divide-linha">
            {inf.porActividad.map(f => {
              const tot = f.presentes + f.ausentes;
              return (
                <li key={f.actividadId}>
                  <Fila titulo={nombreActividad(estado, f.actividadId)}
                    detalle={`${f.sesiones} sessions · ${horasTxt(f.minutos)}${f.anuladas ? ` · ${f.anuladas} anullades` : ''} · assisténcia ${pct(f.presentes, tot)}`}
                    derecha={<b className="text-sm">{euros(f.importe)}</b>} />
                </li>
              );
            })}
          </ul>
          {!inf.porActividad.length && <Vacio>Cap session aguest mes.</Vacio>}
        </Seccion>

        <Seccion titulo="Per monitor">
          <ul className="divide-y divide-linha">
            {inf.porMonitor.map(r => (
              <li key={r.monitorId}>
                <Fila titulo={nombreMonitor(estado, r.monitorId)}
                  detalle={<>
                    <span className="block">{r.sesiones} sessions{r.cedidas ? ` (+${r.cedidas} cedides)` : ''} · {horasTxt(r.minutos)}{r.ajustes ? ` · ajustaments ${euros(r.ajustes)}` : ''}</span>
                    <span className="mt-1 block"><PasosLiq estado={r.estado} compacto /></span>
                  </>}
                  derecha={<b className="text-sm">{euros(r.total)}</b>} />
              </li>
            ))}
          </ul>
          {!inf.porMonitor.length && <Vacio>Cap liquidacion aguest mes.</Vacio>}
        </Seccion>
      </div>

      <Seccion titulo={`Crubaments · ${estado.temporada.nombre}`} sinTarjeta>
        <div className="space-y-3">
          <section aria-label="Crubaments dera temporada" className="rounded-2xl border border-linha bg-superficie p-4">
            <p><span className="text-2xl font-bold tracking-tight">{euros(cobros.cobrado)}</span> <span className="text-sm text-suau">crubats de {euros(cobros.previsto)}</span></p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-fons" aria-hidden>
              <div className="h-full rounded-full bg-ok" style={{ width: `${(cobros.cobrado / Math.max(1, cobros.previsto)) * 100}%` }} />
            </div>
            <p className="mt-1.5 text-sm text-suau">Pendent: <b className="text-tinta">{euros(cobros.pendiente)}</b></p>
          </section>
          <Lista etiqueta="Crubaments per activitat">
            {[...porActividadCobros].map(([id, f]) => (
              <li key={id}>
                <Fila titulo={nombreActividad(estado, id)} detalle={`Crubat ${euros(f.cobrado)} de ${euros(f.previsto)}`}
                  derecha={f.pendiente ? <span className="text-sm"><b>{euros(f.pendiente)}</b><span className="block text-xs text-suau">pendent</span></span> : <span className="text-xs font-bold text-ok">Crubat</span>} />
              </li>
            ))}
          </Lista>
        </div>
      </Seccion>
    </div>
  );
}
