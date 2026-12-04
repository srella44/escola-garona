import { useState, type ReactNode } from 'react';
import { AlertTriangle, CalendarRange, Check, ChevronDown, Copy, Download, FileText, Landmark, Lock, Trash2, X } from 'lucide-react';
import {
  aCentimos, documentoAnualGeneral, documentoAnualMonitor, documentoLiquidacion, documentoResumenMes, ENTIDAD_AEE_DEFECTO, euros, fechaTxt, formatearIban, horasTxt, mesDe, mesTxt, mesesEntre, monitor,
  nombreActividad, nombreMonitor, pagoSesion, resumenesMes, type DocumentoPago, type EntidadAee, type EstadoLiq, type ResumenLiq,
} from '@garona/reglas-aee';
import { ConPantalla, hoyInicial, useApp, useCerrarSiDesaparece, useDatos } from '../datos';
import { fuente } from '../fuente';
import { useNav } from '../App';
import { Boton, Cabecera, Campo, MenuMas, PasosLiq, Seccion, SelectorMes, Vacio } from '../ui';
import { copiarTexto } from '../util';
import { ChipFecha } from './comun';
import { pieDocumento, VistaDocumento } from './Documento';

/** Abre un documento de pago (con IBAN completos solo si se piden: el servidor lo apunta en el registro). */
function useDocumentos(mes: string) {
  const { estado, ahora, extra, fallo, avisar } = useDatos();
  const { perfil } = useApp();
  const [doc, setDoc] = useState<DocumentoPago | null>(null);
  const op = () => ({ entidad: (extra.entitat as EntidadAee | undefined) ?? ENTIDAD_AEE_DEFECTO, pie: pieDocumento(ahora, perfil?.nombre ?? '') });
  const resumen = async (conIban: boolean) => {
    try {
      const ibanes = conIban ? await fuente.ibanesMes(mes) : null;
      if (conIban) avisar('ok', 'IBAN consultats: queden en registre de cambis.');
      setDoc(documentoResumenMes(estado, mes, { ...op(), ibanes }));
    } catch (e) { fallo(e); }
  };
  const hoja = async (monitorId: string, conIban: boolean) => {
    try {
      const iban = conIban ? (await fuente.ibanesMes(mes, [monitorId]))[monitorId] ?? null : null;
      if (conIban) avisar('ok', 'IBAN consultat: queda en registre de cambis.');
      setDoc(documentoLiquidacion(estado, monitorId, mes, { ...op(), iban }));
    } catch (e) { fallo(e); }
  };
  /**
   * Resumen anual de la temporada (general o de un monitor): el servidor da las sesiones y
   * liquidaciones de la temporada hasta hoy y el documento se calcula aquí con las reglas.
   */
  const anual = async (monitorId?: string) => {
    try {
      const d = await fuente.leer({ p: 'anual', ...(monitorId ? { monitorId } : {}) });
      const o = { entidad: (d.extra.entitat as EntidadAee | undefined) ?? op().entidad, pie: op().pie, hasta: String(d.extra.hasta ?? d.ahora.fecha) };
      setDoc(monitorId ? documentoAnualMonitor(d.estado, monitorId, o) : documentoAnualGeneral(d.estado, o));
    } catch (e) { fallo(e); }
  };
  const vista = doc && <VistaDocumento doc={doc} cerrar={() => setDoc(null)} />;
  return { resumen, hoja, anual, vista };
}

const bloqueos = (r: ResumenLiq) => [r.pendientes ? `${r.pendientes} per resòlver` : '', r.sinTarifa ? `${r.sinTarifa} sense tarifa` : ''].filter(Boolean);

/**
 * Pagos de los monitores como lista de comprobación del mes: 1) resolver lo
 * pendiente, 2) enviar, 3) revisar y cerrar importes, 4) pagar. Cada paso se hace
 * para todos de una vez (pasando por la máquina de estados de cada liquidación);
 * el detalle por monitor, al tocar su fila.
 */
export function VistaLiquidaciones() {
  const { params } = useNav();
  const [mes, setMes] = useState(() => params.mes ?? mesDe(hoyInicial()));
  return <ConPantalla p={{ p: 'liquidacions', mes }} mantener><VistaLiquidacionesIn mes={mes} setMes={setMes} /></ConPantalla>;
}

function VistaLiquidacionesIn({ mes, setMes }: { mes: string; setMes: (m: string) => void }) {
  const { estado, ahora, hacer } = useDatos();
  const meses = mesesEntre(estado.temporada.inicio, ahora.fecha);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [fechaPago, setFechaPago] = useState(ahora.fecha);
  const rs = resumenesMes(estado, mes);
  useCerrarSiDesaparece(!!abierto, rs.some(r => r.monitorId === abierto), () => setAbierto(null));
  const por = (e: EstadoLiq) => rs.filter(r => r.estado === e);
  const listas = por('Enviada').filter(r => !bloqueos(r).length);
  const total = rs.reduce((t, r) => t + r.total, 0);
  const pagado = por('Pagada').reduce((t, r) => t + r.total, 0);
  const pendientes = estado.sesiones.filter(x => mesDe(x.fecha) === mes && ['pendent-validacion', 'pendent-aprovacion'].includes(pagoSesion(estado, x).estado));
  // Solo el primer paso por hacer lleva el botón verde; los demás, neutros.
  const hechos = [!pendientes.length, !por('Borrador').length, !por('Enviada').length && !por('Borrador').length];
  const actual = hechos.indexOf(false) === -1 ? 4 : hechos.indexOf(false) + 1;
  const v = (n: number) => (n === actual ? 'primario' : 'secundario');
  const avanzar = (ids: string[], destino: EstadoLiq, op: { fechaPago?: string } = {}) =>
    void hacer({ t: 'avanzarLiq', mes, ids, destino, ...op }, { ok: 'Fèt.' });
  const docs = useDocumentos(mes);

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <Cabecera titulo="Pagaments" accion={<>
        <Boton className="px-3" disabled={!rs.length} onClick={() => void docs.resumen(false)}><FileText size={16} aria-hidden /> Resum</Boton>
        <MenuMas opciones={[
          rs.length > 0 && { t: 'Resum damb IBAN (transferéncies)', icono: Landmark, onClick: () => void docs.resumen(true) },
          { t: 'Resum anuau (toti es monitors)', icono: CalendarRange, onClick: () => void docs.anual() },
          { t: 'Exportar CSV', icono: Download, onClick: () => void fuente.exportar('liquidacions', { desde: mes, fins: mes }) },
        ]} />
      </>} />
      <SelectorMes mes={mes} meses={meses} onCambio={m => { setMes(m); setAbierto(null); }} texto={mesTxt} />

      <section aria-label="Resum deth mes" className="rounded-2xl border border-linha bg-superficie p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p><span className="text-2xl font-bold tracking-tight">{euros(total)}</span> <span className="text-sm font-semibold text-suau">· {horasTxt(rs.reduce((t, r) => t + r.minutos, 0))}</span></p>
          <p className="text-sm text-suau"><b className="text-ok">{por('Pagada').length} de {rs.length}</b> pagades · {euros(total - pagado)} per pagar</p>
        </div>
        <div className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
          {rs.map(r => <span key={r.monitorId} className={`flex-1 ${r.estado === 'Pagada' ? 'bg-ok' : r.estado === 'Revisada' ? 'bg-bosc' : r.estado === 'Enviada' ? 'bg-bosc-clar' : 'bg-linha'}`} />)}
        </div>
      </section>

      <Seccion titulo="Procès deth mes">
        <ol className="divide-y divide-linha">
          <Paso n={1} hecho={!pendientes.length} titulo="Resòlver sessions pendentes" detalle={pendientes.length ? `${pendientes.length} substitucion(s) o classa(es) extra sense resòlver: blòquen eth barrament.` : 'Totes resòltes.'}>
            {pendientes.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {pendientes.map(x => (
                  <li key={x.id} className="grid grid-cols-[auto_1fr] items-center gap-x-2.5 gap-y-2 rounded-xl bg-fons p-2 sm:grid-cols-[auto_1fr_auto]">
                    <ChipFecha fecha={x.fecha} semana />
                    <span className="min-w-0 text-sm"><b className="leading-snug">{nombreActividad(estado, x.actividadId)}</b><span className="block text-xs leading-snug text-suau">{x.aprobacion ? `${x.tipo} de ${nombreMonitor(estado, x.monitorId)}` : `${nombreMonitor(estado, x.monitorId)} per ${nombreMonitor(estado, x.titularId)}`}</span></span>
                    {x.aprobacion
                      ? <span className="col-start-2 flex gap-1.5 sm:col-start-3">
                        <Boton variante="secundario" className="px-3" aria-label={`Refusar ${nombreActividad(estado, x.actividadId)} ${x.fecha}`} onClick={() => hacer({ t: 'resolverExtras', ids: [x.id], aprovar: false }, { texto: 'Classa extra refusada.' })}><X size={16} aria-hidden /> Refusar</Boton>
                        <Boton variante="fila" className="px-3" onClick={() => hacer({ t: 'resolverExtras', ids: [x.id], aprovar: true }, { texto: 'Classa extra aprovada.' })}>Aprovar</Boton>
                      </span>
                      : <span className="col-start-2 flex sm:col-start-3"><Boton variante="fila" className="px-4" onClick={() => hacer({ t: 'validar', ids: [x.id] }, { texto: 'Substitucion validada.' })}>Validar</Boton></span>}
                  </li>
                ))}
              </ul>
            )}
          </Paso>
          <Paso n={2} hecho={!por('Borrador').length} titulo="Enviar a cada monitor"
            detalle={por('Borrador').length ? `${por('Borrador').length} en borrolhon. En enviar, eth monitor ja non pòt cambiar es sues sessions.` : 'Totes enviades.'}>
            {por('Borrador').length > 0 && <Boton variante={v(2)} className="mt-2" onClick={() => avanzar(por('Borrador').map(r => r.monitorId), 'Enviada')}>Enviar {por('Borrador').length}</Boton>}
          </Paso>
          <Paso n={3} hecho={!por('Enviada').length && !por('Borrador').length} titulo="Revisar e barrar impòrts"
            detalle={por('Enviada').length ? `${listas.length} ${listas.length === 1 ? 'prèsta' : 'prèstes'}${por('Enviada').length - listas.length ? `, ${por('Enviada').length - listas.length} blocades (ve es motius dejós)` : ''}. Barrar congèle er impòrt.` : por('Borrador').length ? 'Prumèr, enviar.' : 'Totes barrades.'}>
            {listas.length > 0 && <Boton variante={v(3)} className="mt-2" onClick={() => avanzar(listas.map(r => r.monitorId), 'Revisada')}><Lock size={15} /> Barrar {listas.length}</Boton>}
          </Paso>
          <Paso n={4} hecho={rs.length > 0 && por('Pagada').length === rs.length} titulo="Pagar"
            detalle={por('Revisada').length ? `${por('Revisada').length} barrades per pagar · ${euros(por('Revisada').reduce((t, r) => t + r.total, 0))}` : por('Pagada').length === rs.length && rs.length ? 'Totes pagades.' : 'Quan siguen barrades.'}>
            {por('Revisada').length > 0 && (
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <Campo etiqueta="Data de pagament" type="date" value={fechaPago} onChange={e => setFechaPago(e.target.value)} />
                <Boton variante={v(4)} onClick={() => avanzar(por('Revisada').map(r => r.monitorId), 'Pagada', { fechaPago })}>Marcar {por('Revisada').length} coma pagades</Boton>
              </div>
            )}
          </Paso>
        </ol>
      </Seccion>

      <Seccion titulo="Per monitor" n={rs.length}>
        <ul className="divide-y divide-linha">
          {rs.map(r => {
            const ab = abierto === r.monitorId;
            const b = bloqueos(r);
            return (
              <li key={r.monitorId}>
                <button className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fons" aria-expanded={ab} onClick={() => setAbierto(ab ? null : r.monitorId)}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{nombreMonitor(estado, r.monitorId)}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-suau">
                      <PasosLiq estado={r.estado} compacto />
                      <span>{r.sesiones} ses. · {horasTxt(r.minutos)}</span>
                      {b.map(x => <span key={x} className="inline-flex items-center gap-1 font-bold text-avis"><AlertTriangle size={12} aria-hidden />{x}</span>)}
                    </span>
                  </span>
                  <span className="shrink-0 font-bold">{euros(r.total)}{r.congelado && <Lock size={12} className="ml-1 inline text-suau" aria-label="barrat" />}</span>
                  <ChevronDown size={18} className={`shrink-0 text-suau transition motion-reduce:transition-none ${ab ? 'rotate-180' : ''}`} aria-hidden />
                </button>
                {ab && <DetalleLiq r={r} hoy={ahora.fecha} hoja={conIban => void docs.hoja(r.monitorId, conIban)} anual={() => void docs.anual(r.monitorId)} />}
              </li>
            );
          })}
        </ul>
        {!rs.length && <Vacio>Cap liquidacion aguest mes.</Vacio>}
      </Seccion>
      {docs.vista}
    </div>
  );
}

function Paso({ n, hecho, titulo, detalle, children }: { n: number; hecho: boolean; titulo: string; detalle: string; children?: ReactNode }) {
  return (
    <li className="flex gap-3 px-4 py-3">
      <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold ${hecho ? 'bg-ok text-white' : 'bg-fons text-suau ring-1 ring-linha'}`}>{hecho ? <Check size={15} /> : n}</span>
      <div className="min-w-0 flex-1">
        <p className={`font-semibold ${hecho ? 'text-suau' : ''}`}>{titulo}<span className="sr-only">{hecho ? ' (hèt)' : ' (pendent)'}</span></p>
        <p className="text-sm text-suau">{detalle}</p>
        {children}
      </div>
    </li>
  );
}

function DetalleLiq({ r, hoy, hoja, anual }: { r: ResumenLiq; hoy: string; hoja: (conIban: boolean) => void; anual: () => void }) {
  const { estado, hacer, versiones, avisar, fallo } = useDatos();
  const m = monitor(estado, r.monitorId)!;
  const [aj, setAj] = useState({ motivo: '', importe: '' });
  const [fechaPago, setFechaPago] = useState(hoy);
  const [motivo, setMotivo] = useState('');
  const [obs, setObs] = useState(r.liq?.observaciones ?? '');
  const [iban, setIban] = useState<string | null>(null);
  const [mas, setMas] = useState(false);
  const ajustes = estado.ajustes.filter(a => a.monitorId === r.monitorId && a.mes === r.mes);
  const ir = (destino: EstadoLiq, op: { fechaPago?: string; motivo?: string } = {}) =>
    hacer({ t: 'estadoLiq', mes: r.mes, monitorId: r.monitorId, destino, ...op, versio: versiones[`l:${r.monitorId}|${r.mes}`] }, { ok: `${m.nombre}: ${destino}.` });
  const mostrarIban = () => {
    if (iban) return setIban(null);
    fuente.revelarIban(m.id).then(v => { setIban(v); avisar('ok', 'IBAN consultat (queda en registre).'); }).catch(fallo);
  };
  const copiar = async () => {
    if (!iban) return;
    if (!await copiarTexto(iban)) return avisar('error', 'Non s’a podut copiar: selecciona-lo a man.');
    avisar('ok', 'IBAN copiat.');
    fuente.ibanCopiado(m.id).catch(fallo);
  };

  return (
    <div className="space-y-3 border-t border-linha bg-fons/60 px-4 py-3">
      <ul className="divide-y divide-linha overflow-hidden rounded-xl border border-linha bg-superficie text-sm">
        {r.lineas.map(l => (
          <li key={l.actividadId} className="flex min-h-11 items-center gap-2 px-3 py-1.5">
            <span className="min-w-0 flex-1 leading-snug">{nombreActividad(estado, l.actividadId)}<span className="block text-xs text-suau">{l.sesiones} sessions · {horasTxt(l.minutos)}</span></span>
            <b className="shrink-0">{euros(l.importe)}</b>
          </li>
        ))}
        {ajustes.map(a => (
          <li key={a.id} className="flex min-h-11 items-center gap-2 py-1 pl-3 pr-1">
            <span className="min-w-0 flex-1 leading-snug">Ajustament: {a.motivo}</span>
            <b className="shrink-0">{euros(a.importe)}</b>
            {!r.congelado && <button aria-label={`Eliminar ajustament ${a.motivo}`} className="grid size-11 shrink-0 place-items-center rounded-full text-error hover:bg-error-suau" onClick={() => hacer({ t: 'eliminarAjuste', id: a.id }, { ok: 'Ajustament eliminat.' })}><Trash2 size={15} aria-hidden /></button>}
          </li>
        ))}
        {r.congelado && r.ajustes !== 0 && !ajustes.length && <li className="flex min-h-11 items-center px-3"><span className="flex-1">Ajustaments</span><b>{euros(r.ajustes)}</b></li>}
        <li className="flex min-h-11 items-center bg-fons px-3 font-bold"><span className="flex-1">Totau</span>{euros(r.total)}</li>
      </ul>
      {r.sinTarifa > 0 && <p className="flex gap-2 rounded-xl bg-avis-suau px-3 py-2 text-sm text-avis"><AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> {r.sinTarifa} session(s) sense tarifa: non comptades enquia configurar era tarifa deth monitor o dera activitat.</p>}
      {r.cedidas > 0 && <p className="text-xs text-suau">{r.cedidas} session(s) cedides a substituts.</p>}
      {r.liq?.fechaPago && <p className="text-sm font-semibold text-ok">Pagat eth {fechaTxt(r.liq.fechaPago)}.</p>}

      {/* Con el IBAN a la vista, en el móvil los botones bajan de línea: el número entero en una. */}
      <div className="flex min-h-11 flex-wrap items-center gap-x-2 rounded-xl border border-linha bg-superficie py-0.5 pl-3 pr-1 text-sm">
        <span className="flex min-h-10 min-w-0 flex-1 items-center gap-2">
          <span className="shrink-0 text-suau">IBAN</span>
          <span className={`min-w-0 ${iban ? 'whitespace-nowrap font-mono text-[13px]' : 'text-suau'}`} data-testid={`iban-liq-${m.id}`}>{!m.iban ? 'Sense IBAN' : iban ? formatearIban(iban) : 'amagat'}</span>
        </span>
        <span className="ml-auto flex shrink-0">
          {iban && <Boton variante="suave" className="px-3" onClick={() => void copiar()} aria-label={`Copiar er IBAN de ${m.nombre}`}><Copy size={15} aria-hidden /> Copiar</Boton>}
          {m.iban && <Boton variante="suave" className="px-3" onClick={mostrarIban}>{iban ? 'Amagar' : 'Mostrar'}</Boton>}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {r.estado === 'Borrador' && <Boton onClick={() => ir('Enviada')}>Enviar</Boton>}
        {r.estado === 'Enviada' && <Boton disabled={bloqueos(r).length > 0} onClick={() => ir('Revisada')}><Lock size={15} /> Barrar impòrt</Boton>}
        {r.estado === 'Revisada' && <>
          <Campo etiqueta="Data de pagament" type="date" value={fechaPago} onChange={e => setFechaPago(e.target.value)} />
          <Boton className="self-end" onClick={() => ir('Pagada', { fechaPago })}>Marcar coma pagada</Boton>
        </>}
        <Boton variante="secundario" onClick={() => hoja(false)}><FileText size={15} aria-hidden /> Fuelha</Boton>
        <Boton variante="secundario" onClick={() => setMas(!mas)} aria-expanded={mas}>{mas ? 'Mens accions' : 'Mès accions'} <ChevronDown size={16} aria-hidden className={`transition motion-reduce:transition-none ${mas ? 'rotate-180' : ''}`} /></Boton>
      </div>

      {mas && (
        <div className="space-y-3 rounded-xl border border-linha bg-superficie p-3">
          {!r.congelado && (
            <div className="grid grid-cols-[1fr_auto] items-end gap-2 sm:grid-cols-[1fr_7rem_auto]">
              <Campo className="col-span-2 sm:col-span-1" etiqueta="Ajustament: motiu" value={aj.motivo} onChange={e => setAj({ ...aj, motivo: e.target.value })} />
              <Campo etiqueta="± €" inputMode="decimal" value={aj.importe} onChange={e => setAj({ ...aj, importe: e.target.value })} />
              <Boton variante="secundario" onClick={() => {
                const importe = aCentimos(aj.importe);
                if (importe === null) return avisar('error', 'Impòrt non valid.');
                void hacer({ t: 'ajuste', mes: r.mes, monitorId: r.monitorId, motivo: aj.motivo, importe }, { ok: 'Ajustament apondut.' }).then(x => { if (x) setAj({ motivo: '', importe: '' }); });
              }}>Apondre</Boton>
            </div>
          )}
          <div className="flex items-end gap-2">
            <Campo className="flex-1" etiqueta="Observacions" value={obs} onChange={e => setObs(e.target.value)} />
            <Boton variante="secundario" onClick={() => hacer({ t: 'observaciones', mes: r.mes, monitorId: r.monitorId, texto: obs }, { ok: 'Observacions sauvades.' })}>Sauvar</Boton>
          </div>
          {(r.estado === 'Revisada' || r.estado === 'Pagada') && (
            <div className="flex flex-wrap items-end gap-2">
              <Campo className="min-w-40 flex-1" etiqueta={r.estado === 'Pagada' ? 'Motiu dera correccion' : 'Motiu entà tornar a dubrir'} value={motivo} onChange={e => setMotivo(e.target.value)} />
              {r.estado === 'Revisada'
                ? <Boton variante="secundario" onClick={() => { void ir('Enviada', { motivo }).then(x => { if (x) setMotivo(''); }); }}>Tornar a dubrir</Boton>
                : <Boton variante="peligro" onClick={() => { void hacer({ t: 'corregirLiq', mes: r.mes, monitorId: r.monitorId, motivo }, { ok: 'Correccion registrada: torne a «barrada».' }).then(x => { if (x) setMotivo(''); }); }}>Corregir pagament</Boton>}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {m.iban && <Boton variante="secundario" onClick={() => hoja(true)}><Landmark size={15} aria-hidden /> Fuelha damb IBAN</Boton>}
            <Boton variante="secundario" onClick={anual}><CalendarRange size={15} aria-hidden /> Resum anuau</Boton>
          </div>
          {r.estado === 'Pagada' && <p className="text-xs text-suau">Corregir un pagament dèishe era liquidacion barrada e apunte er impòrt e era data anteriors.</p>}
          {r.liq?.correcciones.length ? (
            <ul className="text-xs text-suau">{r.liq.correcciones.map((c, i) => <li key={i}>Correccion {c.fecha} · {c.por} · abans {euros(c.totalAnterior)} pagat {c.fechaPagoAnterior ?? '—'} · {c.motivo}</li>)}</ul>
          ) : null}
        </div>
      )}
      {r.estado !== 'Borrador' && <p className="text-xs text-suau">Manada eth {r.liq?.fechaEnvio ? fechaTxt(r.liq.fechaEnvio) : '—'}.</p>}
    </div>
  );
}
