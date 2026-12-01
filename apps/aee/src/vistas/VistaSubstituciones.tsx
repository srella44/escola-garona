import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  DIAS_CORTOS, aCentimos, asignacionesVigentes, candidatosSubstitucion, euros, horarioVigente, nombreActividad, nombreMonitor,
} from '@garona/reglas-aee';
import { ConPantalla, useDatos } from '../datos';
import { Boton, Cabecera, Campo, Etiqueta, Modal, Seccion, Selector, Vacio } from '../ui';
import { ChipFecha, fechaCorta } from './comun';

export function VistaSubstituciones() {
  return <ConPantalla p={{ p: 'activitats' }}><VistaSubstitucionesIn /></ConPantalla>;
}

function VistaSubstitucionesIn() {
  const { estado, ahora, hacer, avisar } = useDatos();
  const activas = estado.actividades.filter(a => a.estado === 'Activa');
  const [f, setF] = useState({ actividadId: activas[0]?.id ?? '', plaza: '1', substitutoId: '', desde: ahora.fecha, hasta: ahora.fecha, dias: [] as number[], tarifa: '', observaciones: '' });
  const act = estado.actividades.find(a => a.id === f.actividadId);
  const plazas = asignacionesVigentes(estado, f.actividadId, f.desde);
  const titular = plazas.find(p => String(p.plaza) === f.plaza);
  const diasAct = act ? horarioVigente(act, f.desde)?.dias ?? [] : [];
  const [nueva, setNueva] = useState(false);
  const guardar = () => {
    const tarifaHora = f.tarifa.trim() ? aCentimos(f.tarifa) : null;
    if (f.tarifa.trim() && tarifaHora === null) return avisar('error', 'Tarifa non valida.');
    const dias = f.dias.length === diasAct.length ? [] : f.dias;
    void hacer({ t: 'substitucion', datos: { actividadId: f.actividadId, plaza: Number(f.plaza), substitutoId: f.substitutoId, desde: f.desde, hasta: f.hasta, dias, tarifaHora, observaciones: f.observaciones } },
      { ok: 'Substitucion temporau sauvada.' }).then(r => { if (r) setNueva(false); });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <Cabecera titulo="Substitucions" accion={<Boton className="px-3" onClick={() => setNueva(true)}><Plus size={16} aria-hidden /> Substitucion</Boton>} />
      <Seccion titulo="Temporaus" n={estado.substituciones.length}>
        <ul className="divide-y divide-linha">
          {[...estado.substituciones].sort((x, y) => x.desde.localeCompare(y.desde)).map(t => {
            const enCors = t.desde <= ahora.fecha && ahora.fecha <= t.hasta;
            return (
              <li key={t.id} className="flex min-h-16 items-center gap-3 py-2.5 pl-4 pr-2">
                <ChipFecha fecha={t.desde} hoy={enCors} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <b className="leading-snug">{nombreActividad(estado, t.actividadId)} · plaça {t.plaza}</b>
                    {enCors && <Etiqueta tono="ok">En cors</Etiqueta>}
                  </span>
                  <span className="mt-0.5 block text-sm">{nombreMonitor(estado, t.titularId)} → <b>{nombreMonitor(estado, t.substitutoId)}</b></span>
                  <span className="mt-0.5 block text-xs leading-snug text-suau">enquia {fechaCorta(t.hasta)} · {t.dias.length ? t.dias.map(d => DIAS_CORTOS[d]).join(', ') : 'toti es dies'} · {t.tarifaHora === null ? 'tarifa normau' : `${euros(t.tarifaHora)}/h`}{t.observaciones ? ` · ${t.observaciones}` : ''}</span>
                </span>
                <button aria-label={`Eliminar substitucion ${nombreActividad(estado, t.actividadId)}`} className="grid size-11 shrink-0 place-items-center rounded-full text-error hover:bg-error-suau"
                  onClick={() => hacer({ t: 'eliminarSubstitucion', id: t.id }, { ok: 'Substitucion eliminada.' })}><Trash2 size={17} aria-hidden /></button>
              </li>
            );
          })}
        </ul>
        {!estado.substituciones.length && <Vacio>Cap substitucion temporau.</Vacio>}
      </Seccion>
      <p className="px-1 text-xs text-suau">Pendent eth periòde, es sessions dera plaça les hè (e les cobre) eth substitut, ja validades. Es sessions intactes de mesi dubèrts s’ajusten soletes; es de mesi barradi non se tòquen.</p>
        {nueva && <Modal titulo="Substitucion naua" onCerrar={() => setNueva(false)}
          pie={<Boton disabled={!f.substitutoId} onClick={guardar}>Sauvar</Boton>}>
          <div className="grid gap-3">
            <Selector etiqueta="Activitat" valor={f.actividadId} onCambio={v => setF({ ...f, actividadId: v, plaza: '1', dias: [] })} opciones={activas.map(a => ({ v: a.id, t: a.nombre }))} />
            <Selector etiqueta="Plaça" valor={f.plaza} onCambio={v => setF({ ...f, plaza: v })} opciones={plazas.length ? plazas.map(p => ({ v: String(p.plaza), t: `Plaça ${p.plaza} · ${nombreMonitor(estado, p.monitorId)}` })) : [{ v: '1', t: 'Sense monitor ena data' }]} />
            <Selector etiqueta="Substitut" valor={f.substitutoId} onCambio={v => setF({ ...f, substitutoId: v })} opciones={[{ v: '', t: 'Tria…' }, ...candidatosSubstitucion(estado, titular?.monitorId ?? '').map(m => ({ v: m.id, t: m.nombre }))]} />
            <div className="grid grid-cols-2 gap-2">
              <Campo etiqueta="Des de" type="date" value={f.desde} onChange={e => setF({ ...f, desde: e.target.value })} />
              <Campo etiqueta="Enquia (inclòs)" type="date" value={f.hasta} onChange={e => setF({ ...f, hasta: e.target.value })} />
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold text-suau">Dies afectadi (cap = toti)</p>
              <div className="flex flex-wrap gap-1.5">
                {diasAct.map(d => (
                  <button key={d} type="button" aria-pressed={f.dias.includes(d)} onClick={() => setF({ ...f, dias: f.dias.includes(d) ? f.dias.filter(x => x !== d) : [...f.dias, d].sort() })}
                    className={`min-h-11 min-w-12 rounded-xl border text-sm font-bold ${f.dias.includes(d) ? 'border-bosc bg-bosc text-white' : 'border-linha bg-superficie text-tinta hover:bg-fons'}`}>{DIAS_CORTOS[d]}</button>
                ))}
              </div>
            </div>
            <Campo etiqueta="Tarifa pròpria (€/h, opcionau)" inputMode="decimal" value={f.tarifa} onChange={e => setF({ ...f, tarifa: e.target.value })} />
            <Campo etiqueta="Observacions" value={f.observaciones} onChange={e => setF({ ...f, observaciones: e.target.value })} />
          </div>
        </Modal>}
    </div>
  );
}
