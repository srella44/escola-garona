import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import {
  DIAS_CORTOS, aCentimos, asignacionesVigentes, candidatosSubstitucion, euros, horarioVigente, nombreActividad, nombreMonitor,
} from '@garona/reglas-aee';
import { ConPantalla, useDatos } from '../datos';
import { Boton, Campo, Etiqueta, Modal, Selector, Tarjeta } from '../ui';
import { Plus } from 'lucide-react';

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

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold">Substitucions temporaus</h1>
        <p className="text-sm text-suau">Pendent eth periòde, es sessions dera plaça les fè (e les cobre) eth substitut, ja validades. Es sessions intactes de mesi dubèrts s’ajusten soletes; es de mesi barradi non se tòquen.</p>
      </div>
      <Boton onClick={() => setNueva(true)}><Plus size={16} /> Substitucion naua</Boton>
      <div className="grid gap-4">
        <ul className="space-y-2">
          {estado.substituciones.map(t => {
            const enCors = t.desde <= ahora.fecha && ahora.fecha <= t.hasta;
            return (
              <li key={t.id}>
                <Tarjeta>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold">{nombreActividad(estado, t.actividadId)} · plaça {t.plaza}</p>
                      <p className="text-sm">{nombreMonitor(estado, t.titularId)} → <b>{nombreMonitor(estado, t.substitutoId)}</b></p>
                      <p className="text-xs text-suau">{t.desde} → {t.hasta} · {t.dias.length ? t.dias.map(d => DIAS_CORTOS[d]).join(', ') : 'toti es dies'} · {t.tarifaHora === null ? 'tarifa normau' : `${euros(t.tarifaHora)}/h`}{t.observaciones ? ` · ${t.observaciones}` : ''}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      {enCors && <Etiqueta tono="avis">En cors</Etiqueta>}
                      <button aria-label="Eliminar" className="grid size-11 place-items-center rounded-full text-error hover:bg-error-suau"
                        onClick={() => hacer({ t: 'eliminarSubstitucion', id: t.id }, { ok: 'Substitucion eliminada.' })}><Trash2 size={17} /></button>
                    </div>
                  </div>
                </Tarjeta>
              </li>
            );
          })}
          {!estado.substituciones.length && <Tarjeta><p className="text-sm text-suau">Cap substitucion temporau.</p></Tarjeta>}
        </ul>
        {nueva && <Modal titulo="Substitucion naua" onCerrar={() => setNueva(false)}>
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
                  <button key={d} onClick={() => setF({ ...f, dias: f.dias.includes(d) ? f.dias.filter(x => x !== d) : [...f.dias, d].sort() })}
                    className={`min-h-11 min-w-11 rounded-xl text-sm font-bold ${f.dias.includes(d) ? 'bg-marca text-white' : 'bg-fons text-suau'}`}>{DIAS_CORTOS[d]}</button>
                ))}
              </div>
            </div>
            <Campo etiqueta="Tarifa pròpria (€/h, opcionau)" inputMode="decimal" value={f.tarifa} onChange={e => setF({ ...f, tarifa: e.target.value })} />
            <Campo etiqueta="Observacions" value={f.observaciones} onChange={e => setF({ ...f, observaciones: e.target.value })} />
          </div>
          <Boton className="mt-4 w-full" disabled={!f.substitutoId} onClick={() => {
            const tarifaHora = f.tarifa.trim() ? aCentimos(f.tarifa) : null;
            if (f.tarifa.trim() && tarifaHora === null) return avisar('error', 'Tarifa non valida.');
            const dias = f.dias.length === diasAct.length ? [] : f.dias;
            void hacer({ t: 'substitucion', datos: { actividadId: f.actividadId, plaza: Number(f.plaza), substitutoId: f.substitutoId, desde: f.desde, hasta: f.hasta, dias, tarifaHora, observaciones: f.observaciones } },
              { ok: 'Substitucion temporau sauvada.' }).then(r => { if (r) setNueva(false); });
          }}>Sauvar</Boton>
        </Modal>}
      </div>
    </div>
  );
}
