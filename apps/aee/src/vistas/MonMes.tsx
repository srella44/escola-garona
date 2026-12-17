import { useState } from 'react';
import { AlertTriangle, ClipboardCheck, Hourglass, Pencil, Plus } from 'lucide-react';
import {
  ESTADO_PAGO_TXT, candidatosSubstitucion, estadoPase, faltaCompletar, euros, fechaTxt, horasTxt, mesDe, mesEnviado, mesTxt,
  mesesEntre, minutosEntre, nombreActividad, nombreMonitor, sesionEmpezada, sesionesDeMonitor, mesMonitor,
  type EstadoLiq, type Sesion, type Actor,
} from '@garona/reglas-aee';
import { ConPantalla, hoyInicial, useCerrarSiDesaparece, useDatos } from '../datos';
import { useNav } from '../App';
import { Boton, Cabecera, Campo, Etiqueta, Modal, PasosLiq, Seccion, Segmentado, Selector, SelectorMes, Vacio } from '../ui';
import { AvisoIban, ChipFecha } from './comun';

const EXPLICA: Record<EstadoLiq, string> = {
  Borrador: 'Encara pòs corregir es tues sessions d’aguest mes.',
  Enviada: 'Era administracion ac revise: ja non pòs cambiar sessions (se cau, parla damb era).',
  Revisada: 'Impòrt barrat. Pendent de pagament.',
  Pagada: 'Mes pagat.',
};

/**
 * «Eth mèn mes»: el mes del monitor de un vistazo (cuánto, cuántas horas, en qué paso
 * está el pago y qué espera validación) y debajo sus sesiones. Una sola pantalla en
 * lugar de las tres pestañas Sessions / Calendari / Istoric.
 */
export function MonMes() {
  const [mes, setMes] = useState(() => mesDe(hoyInicial()));
  return <ConPantalla p={{ p: 'mes', mes }} mantener><MonMesIn mes={mes} setMes={setMes} /></ConPantalla>;
}

function MonMesIn({ mes, setMes }: { mes: string; setMes: (m: string) => void }) {
  const { yo, abrirLista } = useNav();
  const { estado, ahora } = useDatos();
  const meses = mesesEntre(estado.temporada.inicio, ahora.fecha);
  // Por id (no una copia de la sesión): tras refrescar, la hoja enseña lo último; si la sesión ya no está, se cierra.
  const [hojaId, setHoja] = useState<string | null>(null);
  const [corregirId, setCorregir] = useState<string | null>(null);
  const hoja = hojaId ? estado.sesiones.find(x => x.id === hojaId) : undefined;
  const corregir = corregirId ? estado.sesiones.find(x => x.id === corregirId) : undefined;
  useCerrarSiDesaparece(!!hojaId, !!hoja, () => setHoja(null));
  useCerrarSiDesaparece(!!corregirId, !!corregir, () => setCorregir(null));
  const [extra, setExtra] = useState(false);
  const { r, enEspera, estimadoEspera } = mesMonitor(estado, yo.id, mes);
  const filas = sesionesDeMonitor(estado, yo.id, mes);
  const bloqueado = mesEnviado(estado, yo.id, mes);

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <Cabecera titulo="Es mies classes"
        accion={!bloqueado && <Boton className="px-3" onClick={() => setExtra(true)}><Plus size={16} aria-hidden /> Classa extra</Boton>} />
      <AvisoIban />
      <SelectorMes mes={mes} meses={meses} onCambio={setMes} texto={mesTxt} />

      <section aria-label="Resum deth mes" className="rounded-2xl border border-linha bg-superficie p-4">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div>
            <p className="rotul-seccio">{r.congelado ? 'Impòrt barrat' : 'Impòrt provisionau'}</p>
            <p className="text-[2rem] font-bold leading-tight tracking-tight">{euros(r.total)}</p>
          </div>
          <p className="pb-1 text-sm font-semibold text-suau">{r.sesiones} sessions · {horasTxt(r.minutos)}{r.ajustes ? ` · ajustaments ${euros(r.ajustes)}` : ''}</p>
        </div>
        {estimadoEspera > 0 && (
          <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-avis"><Hourglass size={15} aria-hidden /> +{euros(estimadoEspera)} quan se validen {enEspera.length} session(s)</p>
        )}
        <div className="mt-4 border-t border-linha pt-3">
          <PasosLiq estado={r.estado} />
          <p className="mt-1 text-sm text-suau">{r.estado === 'Pagada' && r.liq?.fechaPago ? `Pagat eth ${fechaTxt(r.liq.fechaPago)}.` : EXPLICA[r.estado]}</p>
        </div>
        {r.sinTarifa > 0 && <p className="mt-2 flex gap-2 rounded-xl bg-avis-suau px-3 py-2 text-sm text-avis"><AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> {r.sinTarifa} session(s) sense tarifa: era administracion l’a de configurar.</p>}
        {r.cedidas > 0 && <p className="mt-2 text-xs text-suau">{r.cedidas} session(s) cedides a substituts: les cobre qui les hè.</p>}
      </section>

      {enEspera.length > 0 && (
        <Seccion titulo="Pendent de validar" n={enEspera.length}>
          <ul className="divide-y divide-linha">
            {enEspera.map(({ ses, estimado }) => (
              <li key={ses.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
                <ChipFecha fecha={ses.fecha} semana />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-snug">{nombreActividad(estado, ses.actividadId)}</span>
                  <span className="block text-xs leading-snug text-suau">{ses.aprobacion ? `Classa ${ses.tipo === 'Recuperacion' ? 'de recuperacion' : 'extraordinària'}` : `Substitucion de ${nombreMonitor(estado, ses.titularId)}`}</span>
                </span>
                <span className="shrink-0 text-sm font-bold text-avis">≈ {euros(estimado)}</span>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      <Seccion titulo="Sessions" n={filas.length}>
        <ul className="divide-y divide-linha">
          {filas.map(({ ses, papel, pago }) => (
            <li key={ses.id}>
              <button onClick={() => setHoja(ses.id)} className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fons">
                <ChipFecha fecha={ses.fecha} hoy={ses.fecha === ahora.fecha} semana />
                <span className="min-w-0 flex-1">
                  <span className={`block font-semibold leading-snug ${ses.tipo === 'Cancelada' ? 'text-suau line-through' : ''}`}>{nombreActividad(estado, ses.actividadId)}</span>
                  <span className="block text-xs leading-snug text-suau">
                    {ses.inicio}–{ses.fin}
                    {papel === 'cedida' && ` · la hè ${nombreMonitor(estado, ses.monitorId)}`}
                    {papel === 'substitucion' && ` · substitucion de ${nombreMonitor(estado, ses.titularId)}`}
                    {ses.plaza === null && ` · ${ses.tipo}`}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  {ses.tipo === 'Cancelada' ? <Etiqueta>Anullada</Etiqueta>
                    : papel === 'cedida' ? <span className="text-sm text-suau">—</span>
                      : pago.estado === 'pagable' ? <span className="text-sm font-bold">{euros(pago.importe)}</span>
                        : <Etiqueta tono={pago.estado === 'refusada' ? 'error' : 'avis'}>{pago.estado === 'refusada' ? 'Refusada' : 'Per validar'}</Etiqueta>}
                  {papel !== 'cedida' && faltaCompletar(estado, ses, ahora) &&
                    <span className="mt-0.5 block text-[11px] font-bold text-avis">{estadoPase(estado, ses, ahora) === 'Lista parciau' ? 'Lista parciau' : 'sense lista'}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!filas.length && <Vacio>Cap session aguest mes.</Vacio>}
      </Seccion>

      {hoja && <HojaSesion ses={hoja} actor={yo} cerrar={() => setHoja(null)} lista={() => { setHoja(null); abrirLista(hoja.id); }} corregir={() => { setCorregir(hoja.id); setHoja(null); }} />}
      {corregir && <CorregirRegistre ses={corregir} cerrar={() => setCorregir(null)} />}
      {extra && <ClaseExtra fecha={ahora.fecha} actor={yo} cerrar={() => setExtra(false)} />}
    </div>
  );
}

function HojaSesion({ ses, actor, cerrar, lista, corregir }: { ses: Sesion; actor: Actor; cerrar: () => void; lista: () => void; corregir: () => void }) {
  const { estado, ahora } = useDatos();
  const fila = sesionesDeMonitor(estado, actor.id, mesDe(ses.fecha)).find(x => x.ses.id === ses.id);
  const editable = ses.plaza !== null && ses.titularId === actor.id && !mesEnviado(estado, actor.id, mesDe(ses.fecha));
  const puedeLista = ses.monitorId === actor.id && ses.tipo !== 'Cancelada' && sesionEmpezada(ses, ahora);
  const el = estadoPase(estado, ses, ahora);
  return (
    <Modal titulo={nombreActividad(estado, ses.actividadId)} onCerrar={cerrar}
      pie={(puedeLista || editable) && <>
        {editable && <Boton variante="secundario" onClick={corregir}><Pencil size={16} aria-hidden /> Corregir</Boton>}
        {puedeLista && <Boton onClick={lista}><ClipboardCheck size={16} aria-hidden /> {el === 'Lista parciau' ? 'Contunhar' : el === 'Lista passada' ? 'Revisar lista' : 'Passar lista'}</Boton>}
      </>}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-suau">Dia</dt><dd className="font-semibold">{fechaTxt(ses.fecha)} · {ses.inicio}–{ses.fin} ({horasTxt(ses.minutos)})</dd>
        <dt className="text-suau">Qui la hè</dt><dd className="font-semibold">{nombreMonitor(estado, ses.monitorId)}{ses.substitucion ? ` (substitucion de ${nombreMonitor(estado, ses.titularId)})` : ''}</dd>
        <dt className="text-suau">Pagament</dt><dd className="font-semibold">{fila ? (fila.pago.estado === 'pagable' && fila.papel !== 'cedida' ? euros(fila.pago.importe) : fila.papel === 'cedida' ? 'La cobre qui la hè' : ESTADO_PAGO_TXT[fila.pago.estado]) : '—'}</dd>
        <dt className="text-suau">Lista</dt><dd className="font-semibold">{el}</dd>
      </dl>
      {editable && <p className="mt-4 text-xs text-suau">«Corregir»: substitucion, classa anullada o ora.</p>}
      {!editable && ses.titularId === actor.id && ses.plaza !== null && <p className="mt-4 text-xs text-suau">Eth mes ja s’a enviat: es sessions non se pòden cambiar.</p>}
    </Modal>
  );
}

type Quien = 'jo' | 'substitucion' | 'anullada';
function CorregirRegistre({ ses, cerrar }: { ses: Sesion; cerrar: () => void }) {
  const { estado, hacer, versiones } = useDatos();
  const inicial: Quien = ses.tipo === 'Cancelada' ? 'anullada' : ses.substitucion && ses.monitorId !== ses.titularId ? 'substitucion' : 'jo';
  const [quien, setQuien] = useState<Quien>(inicial);
  const [sub, setSub] = useState(ses.substitucion ? ses.monitorId : '');
  const [h, setH] = useState({ inicio: ses.inicio, fin: ses.fin });
  const [enviando, setEnviando] = useState(false);
  // Un solo cambio (quién + hora) con la versión que se ve: si otro la cambió, 409 y se recarga.
  const guardar = async () => {
    const marca = quien !== inicial || (quien === 'substitucion' && sub !== ses.monitorId);
    const hora = h.inicio !== ses.inicio || h.fin !== ses.fin;
    if (!marca && !hora) return cerrar();
    const versio = versiones[`s:${ses.id}`];
    setEnviando(true);
    const r = await hacer(marca
      ? { t: 'marcar', id: ses.id, accio: quien === 'jo' ? 'normal' : quien === 'substitucion' ? 'substitut' : 'anullada', substitutId: sub || undefined, ...(hora ? { inici: h.inicio, fi: h.fin } : {}), versio, admin: false }
      : { t: 'hora', id: ses.id, inici: h.inicio, fi: h.fin, versio, admin: false },
    { ok: quien === 'substitucion' ? 'Sauvat. Era substitucion queda pendenta de validar.' : 'Registre sauvat.' });
    setEnviando(false);
    if (r) cerrar();
  };
  return (
    <Modal titulo="Corregir session" onCerrar={cerrar}
      pie={<Boton disabled={(quien === 'substitucion' && !sub) || enviando} onClick={() => void guardar()}>{enviando ? 'Sauvant…' : 'Sauvar'}</Boton>}>
      <p className="mb-3 rounded-xl bg-fons px-3 py-2 text-sm"><b>{nombreActividad(estado, ses.actividadId)}</b> · {fechaTxt(ses.fecha)}</p>
      <div className="grid gap-4">
        <Segmentado etiqueta="Qui a hèt era classa?" valor={quien} onCambio={setQuien}
          opciones={[{ v: 'jo', t: 'Jo' }, { v: 'substitucion', t: 'Un companh' }, { v: 'anullada', t: 'Anullada' }]} />
        {quien === 'substitucion' && (
          <Selector etiqueta="Companh que l’a hèta" valor={sub} onCambio={setSub} opciones={[{ v: '', t: 'Tria…' }, ...candidatosSubstitucion(estado, ses.titularId).map(m => ({ v: m.id, t: m.nombre }))]} />
        )}
        {quien !== 'anullada' && (
          <div className="grid grid-cols-2 gap-2">
            <Campo etiqueta="Inici" type="time" value={h.inicio} onChange={e => setH({ ...h, inicio: e.target.value })} />
            <Campo etiqueta="Fin" type="time" value={h.fin} onChange={e => setH({ ...h, fin: e.target.value })} />
            <p className="col-span-2 text-sm text-suau" aria-live="polite">Ores: <b className="text-tinta">{minutosEntre(h.inicio, h.fin) > 0 ? horasTxt(minutosEntre(h.inicio, h.fin)) : '—'}</b></p>
          </div>
        )}
        <p className="text-xs text-suau">Ua substitucion que marques tu non se pague enquia que la valide era administracion. Ua classa anullada non la cobre arrés.</p>
      </div>
    </Modal>
  );
}

function ClaseExtra({ fecha, actor, cerrar }: { fecha: string; actor: Actor; cerrar: () => void }) {
  const { estado, ahora, hacer } = useDatos();
  const [enviando, setEnviando] = useState(false);
  const mias = [...new Set(estado.asignaciones.filter(a => a.monitorId === actor.id).map(a => a.actividadId))].map(id => estado.actividades.find(a => a.id === id)!).filter(Boolean);
  const h = mias[0]?.horarios.at(-1);
  const [f, setF] = useState({ actividadId: mias[0]?.id ?? '', fecha, inicio: h?.inicio ?? '16:30', fin: h?.fin ?? '17:30', tipo: 'Recuperacion' as 'Recuperacion' | 'Extraordinària', detalle: '' });
  const min = minutosEntre(f.inicio, f.fin);
  const registrar = async () => {
    setEnviando(true);
    const r = await hacer({ t: 'extra', admin: false, datos: { ...f, monitorId: actor.id } }, { ok: 'Classa extra registrada: pendenta d’aprovar.' });
    setEnviando(false);
    if (r) cerrar();
  };
  return (
    <Modal titulo="Classa extra" onCerrar={cerrar}
      pie={mias.length > 0 && <Boton disabled={enviando} onClick={() => void registrar()}>Registrar classa extra</Boton>}>
      {!mias.length ? <p className="text-sm text-suau">Non as activitats assignades.</p> : (
        <div className="grid gap-4">
          {mias.length > 1 && (
            <div role="radiogroup" aria-label="Activitat" className="grid gap-2">
              {mias.map(a => (
                <button key={a.id} type="button" role="radio" aria-checked={a.id === f.actividadId}
                  onClick={() => { const hv = a.horarios.at(-1); setF({ ...f, actividadId: a.id, inicio: hv?.inicio ?? f.inicio, fin: hv?.fin ?? f.fin }); }}
                  className={`min-h-12 rounded-xl border px-4 py-2 text-left ${a.id === f.actividadId ? 'border-bosc bg-bosc-suau shadow-[inset_0_0_0_1px_var(--color-bosc)]' : 'border-linha bg-superficie hover:bg-fons'}`}>
                  <span className="block font-bold">{a.nombre}</span><span className="text-xs text-suau">{a.grupo}</span>
                </button>
              ))}
            </div>
          )}
          {mias.length === 1 && <p className="rounded-xl bg-fons px-3 py-2 text-sm font-semibold">{mias[0].nombre} <span className="font-normal text-suau">· {mias[0].grupo}</span></p>}
          <Segmentado etiqueta="Tipe" valor={f.tipo} onCambio={v => setF({ ...f, tipo: v })} opciones={[{ v: 'Recuperacion', t: 'Recuperacion' }, { v: 'Extraordinària', t: 'Extraordinària' }]} />
          <div className="grid grid-cols-2 gap-2">
            <Campo className="col-span-2" etiqueta="Data" type="date" max={ahora.fecha} value={f.fecha} onChange={e => setF({ ...f, fecha: e.target.value })} />
            <Campo etiqueta="Inici" type="time" value={f.inicio} onChange={e => setF({ ...f, inicio: e.target.value })} />
            <Campo etiqueta="Fin" type="time" value={f.fin} onChange={e => setF({ ...f, fin: e.target.value })} />
            <p className="col-span-2 text-sm text-suau" aria-live="polite">Ores: <b className="text-tinta">{min > 0 ? horasTxt(min) : '—'}</b></p>
          </div>
          <Campo etiqueta="Observacions (opcionau)" value={f.detalle} onChange={e => setF({ ...f, detalle: e.target.value })} />
          <p className="text-xs text-suau">Es classes extra se paguen sonque quan les aprove era administracion.</p>
        </div>
      )}
    </Modal>
  );
}
