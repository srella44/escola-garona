import { useState } from 'react';
import { AlertTriangle, ChevronDown, Landmark, Lock, Trash2 } from 'lucide-react';
import type { EstadoLiq } from '../demo/datos';
import { useDemo } from '../demo/store';
import { ADMIN } from '../demo/semilla';
import {
  aCentimos, anadirAjuste, cambiarEstadoLiquidacion, corregirLiquidacionPagada, eliminarAjuste, euros, guardarObservaciones,
  formatearIban, horasTxt, mesDe, mesTxt, mesesEntre, monitor, monitoresDelMes, nombreActividad, resumenLiquidacion, revelarIban, type ResumenLiq,
} from '../demo/logica';
import { Boton, Campo, Etiqueta, Kpi, SelectorMes, Tarjeta } from '../ui';

const PASOS: EstadoLiq[] = ['Borrador', 'Enviada', 'Revisada', 'Pagada'];

export function VistaLiquidaciones() {
  const { estado, ahora } = useDemo();
  const meses = mesesEntre(estado.temporada.inicio, ahora.fecha).filter(m => estado.sesiones.some(x => mesDe(x.fecha) === m));
  const [mes, setMes] = useState(meses.at(-1) ?? mesDe(ahora.fecha));
  const [abierto, setAbierto] = useState<string | null>(null);
  const rs = monitoresDelMes(estado, mes).map(id => resumenLiquidacion(estado, id, mes)).filter(r => r.sesiones || r.ajustes || r.pendientes || r.liq);
  const total = rs.reduce((t, r) => t + r.total, 0);
  const pagado = rs.filter(r => r.estado === 'Pagada').reduce((t, r) => t + r.total, 0);
  const sinTarifa = rs.reduce((t, r) => t + r.sinTarifa, 0);
  const minutos = rs.reduce((t, r) => t + r.minutos, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">Pagaments des monitors</h1>
          <p className="text-sm text-suau">1 Borrador · 2 Enviada · 3 Revisada (impòrts barradi) · 4 Pagada</p>
        </div>
        <div className="w-full sm:w-64"><SelectorMes mes={mes} meses={meses} onCambio={setMes} texto={mesTxt} /></div>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Kpi titulo="Totau deth mes" valor={euros(total)} nota={horasTxt(minutos)} />
        <Kpi titulo="Pagat" valor={euros(pagado)} tono="ok" />
        <Kpi titulo="Pendent" valor={euros(total - pagado)} tono={total - pagado ? 'avis' : undefined} />
        <Kpi titulo="Sessions sense tarifa" valor={sinTarifa} tono={sinTarifa ? 'error' : 'ok'} />
      </div>
      <ul className="space-y-2">
        {rs.map(r => {
          const ab = abierto === r.monitorId;
          return (
            <li key={r.monitorId}>
              <button className="flex min-h-14 w-full items-center gap-2 rounded-2xl bg-superficie px-4 text-left ring-1 ring-linha" aria-expanded={ab} onClick={() => setAbierto(ab ? null : r.monitorId)}>
                <span className="min-w-0 flex-1 truncate font-bold uppercase tracking-wide">{monitor(estado, r.monitorId)?.nombre}</span>
                <ChevronDown size={16} className={`shrink-0 text-suau ${ab ? 'rotate-180' : ''}`} />
                <span className="shrink-0 font-bold">{euros(r.total)}</span>
                <Etiqueta tono={r.estado === 'Pagada' ? 'ok' : r.estado === 'Borrador' ? 'neutro' : 'avis'}>{r.estado}</Etiqueta>
              </button>
              {ab && <div className="mt-2"><TarjetaLiq r={r} hoy={ahora.fecha} /></div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TarjetaLiq({ r, hoy }: { r: ResumenLiq; hoy: string }) {
  const { estado, ejecutar } = useDemo();
  const m = monitor(estado, r.monitorId)!;
  const [aj, setAj] = useState({ motivo: '', importe: '' });
  const [fechaPago, setFechaPago] = useState(hoy);
  const [motivo, setMotivo] = useState('');
  const [obs, setObs] = useState(r.liq?.observaciones ?? '');
  const [iban, setIban] = useState(false);
  const paso = PASOS.indexOf(r.estado);
  const ajustes = estado.ajustes.filter(a => a.monitorId === r.monitorId && a.mes === r.mes);
  const ir = (destino: EstadoLiq, op: { fechaPago?: string; motivo?: string } = {}) =>
    ejecutar(cambiarEstadoLiquidacion(estado, r.monitorId, r.mes, destino, ADMIN, { ...op, hoy }), `Liquidacion: ${destino}.`);

  return (
    <Tarjeta>
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-fons px-3 py-1">
        <Landmark size={16} className="text-suau" />
        <span className="min-w-0 flex-1"><span className="block text-[11px] font-bold uppercase text-suau">Compde bancari</span>
          <span className="block truncate font-mono text-sm">{!m.iban ? 'Sense IBAN' : iban ? formatearIban(m.iban) : 'Amagat'}</span></span>
        {m.iban && <Boton variante="secundario" className="px-3" onClick={() => { if (iban) setIban(false); else if (ejecutar(revelarIban(estado, m.id, ADMIN), 'IBAN consultat (queda en registre).')) setIban(true); }}>{iban ? 'Amagar' : 'Mostrar er IBAN'}</Boton>}
        <p className="w-full text-right text-xl font-extrabold">{euros(r.total)}{r.congelado && <Lock size={14} className="ml-1 inline text-suau" />}</p>
      </div>
      {r.sinTarifa > 0 && <p className="mt-2 flex gap-2 rounded-xl bg-avis-suau px-3 py-2 text-sm text-avis"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {r.sinTarifa} session(s) sense tarifa configurada: non s’inclouen en impòrt enquia configurar era tarifa deth monitor o dera activitat.</p>}
      <ol className="mt-3 grid grid-cols-4 gap-1 text-center text-[11px] font-semibold">
        {PASOS.map((p, i) => (
          <li key={p} className={`rounded-lg px-1 py-1.5 ${i <= paso ? 'bg-marca text-white' : 'bg-fons text-suau'}`}>{i + 1}. {p}</li>
        ))}
      </ol>
      <table className="mt-3 w-full text-sm">
        <tbody className="divide-y divide-linha">
          {r.lineas.map(l => (
            <tr key={l.actividadId}><td className="py-1">{nombreActividad(estado, l.actividadId)}</td><td className="py-1 text-right text-suau">{l.sesiones} s · {horasTxt(l.minutos)}</td><td className="py-1 text-right font-semibold">{euros(l.importe)}</td></tr>
          ))}
          {ajustes.map(a => (
            <tr key={a.id}><td className="py-1">Ajustament: {a.motivo}</td><td className="py-1 text-right">
              {!r.congelado && <button aria-label="Eliminar ajustament" className="inline-grid size-11 place-items-center rounded-full text-error" onClick={() => ejecutar(eliminarAjuste(estado, a.id, ADMIN))}><Trash2 size={15} /></button>}
            </td><td className="py-1 text-right font-semibold">{euros(a.importe)}</td></tr>
          ))}
          {r.congelado && r.ajustes !== 0 && !ajustes.length && <tr><td className="py-1">Ajustaments</td><td /><td className="py-1 text-right font-semibold">{euros(r.ajustes)}</td></tr>}
        </tbody>
      </table>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {r.pendientes > 0 && <Etiqueta tono="avis">{r.pendientes} pendenta(s) de validar/aprovar</Etiqueta>}
        {r.sinTarifa > 0 && <Etiqueta tono="error">{r.sinTarifa} sense tarifa</Etiqueta>}
        {r.cedidas > 0 && <Etiqueta>{r.cedidas} cedida(s) a substituts</Etiqueta>}
        {r.congelado && <Etiqueta>Impòrts barradi</Etiqueta>}
        {r.liq?.fechaPago && <Etiqueta tono="ok">Pagat eth {r.liq.fechaPago}</Etiqueta>}
      </div>

      {!r.congelado && (
        <div className="mt-3 grid grid-cols-[1fr_6rem_auto] items-end gap-2">
          <Campo etiqueta="Ajustament: motiu" value={aj.motivo} onChange={e => setAj({ ...aj, motivo: e.target.value })} />
          <Campo etiqueta="± €" inputMode="decimal" value={aj.importe} onChange={e => setAj({ ...aj, importe: e.target.value })} />
          <Boton variante="secundario" onClick={() => {
            const importe = aCentimos(aj.importe);
            if (importe === null) return ejecutar({ ok: false, mensaje: 'Impòrt non valid.' });
            if (ejecutar(anadirAjuste(estado, { monitorId: r.monitorId, mes: r.mes, motivo: aj.motivo, importe }, ADMIN), 'Ajustament apondut.')) setAj({ motivo: '', importe: '' });
          }}>Apondre</Boton>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-linha pt-3">
        {r.estado === 'Borrador' && <Boton onClick={() => ir('Enviada')}>Mercar coma manada</Boton>}
        {r.estado === 'Enviada' && <Boton onClick={() => ir('Revisada')}>Revisar e barrar impòrts</Boton>}
        {r.estado === 'Revisada' && <>
          <Campo etiqueta="Data de pagament" type="date" value={fechaPago} onChange={e => setFechaPago(e.target.value)} />
          <Boton onClick={() => ir('Pagada', { fechaPago })}>Registrar pagament</Boton>
        </>}
        {(r.estado === 'Revisada' || r.estado === 'Pagada') && (
          <div className="flex w-full flex-wrap items-end gap-2">
            <Campo className="min-w-40 flex-1" etiqueta={r.estado === 'Pagada' ? 'Motiu dera correccion' : 'Motiu dera reobertura'} value={motivo} onChange={e => setMotivo(e.target.value)} />
            {r.estado === 'Revisada'
              ? <Boton variante="secundario" onClick={() => { if (ir('Enviada', { motivo })) setMotivo(''); }}>Tornar a dubrir</Boton>
              : <Boton variante="peligro" onClick={() => { if (ejecutar(corregirLiquidacionPagada(estado, r.monitorId, r.mes, motivo, ADMIN, hoy), 'Correccion registrada: torne a Revisada.')) setMotivo(''); }}>Correccion de pagament</Boton>}
          </div>
        )}
      </div>
      {r.liq?.correcciones.length ? (
        <ul className="mt-2 text-xs text-suau">{r.liq.correcciones.map((c, i) => <li key={i}>Correccion {c.fecha} · {c.por} · abans {euros(c.totalAnterior)} pagat {c.fechaPagoAnterior ?? '—'} · {c.motivo}</li>)}</ul>
      ) : null}
      <div className="mt-3 flex items-end gap-2">
        <Campo className="flex-1" etiqueta="Observacions" value={obs} onChange={e => setObs(e.target.value)} />
        <Boton variante="suave" onClick={() => ejecutar(guardarObservaciones(estado, r.monitorId, r.mes, obs, ADMIN), 'Observacions sauvades.')}>Sauvar</Boton>
      </div>
    </Tarjeta>
  );
}
