import { useState } from 'react';
import { AlertTriangle, Settings2 } from 'lucide-react';
import { PACK_ID, type ConfigTemporada, type Frecuencia } from '../demo/datos';
import { useDemo } from '../demo/store';
import { ADMIN } from '../demo/semilla';
import {
  aCentimos, alumno, centimosATexto, euros, frecuenciasDisponibles, guardarConfigTemporada, guardarTarifa, inscribir, minF,
  nombreActividad, planCargos, resumenCobros, revisarTarifas, saldoConcepto, tarifaDe, type Resultado,
} from '../demo/logica';
import { Boton, Campo, Etiqueta, Kpi, Modal, Selector, Tabla, Tarjeta } from '../ui';
import { FichaAlumno } from './VistaAlumnado';

export function VistaInscripciones() {
  const { estado } = useDemo();
  const [filtro, setFiltro] = useState('toti');
  const [ficha, setFicha] = useState<string | null>(null);
  const [config, setConfig] = useState(false);
  if (ficha) return <FichaAlumno alumnoId={ficha} volver={() => setFicha(null)} />;
  const r = resumenCobros(estado);
  const problemas = revisarTarifas(estado);
  const ins = estado.inscripciones.filter(i => filtro === 'toti' || i.actividadId === filtro)
    .sort((a, b) => nombreActividad(estado, a.actividadId).localeCompare(nombreActividad(estado, b.actividadId)) || (alumno(estado, a.alumnoId)?.nombre ?? '').localeCompare(alumno(estado, b.alumnoId)?.nombre ?? ''));
  const opcionesAct = [{ v: PACK_ID, t: estado.temporada.config.etiquetaPack }, ...estado.actividades.filter(a => a.estado === 'Activa').map(a => ({ v: a.id, t: a.nombre }))];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-xl font-extrabold">Inscripcions e crubaments</h1>
        <Boton variante="secundario" onClick={() => setConfig(true)}><Settings2 size={16} /> Tarifes dera temporada</Boton>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Kpi titulo="Totau previst" valor={euros(r.previsto)} />
        <Kpi titulo="Crubat" valor={euros(r.cobrado)} tono="ok" />
        <Kpi titulo="Pendent" valor={euros(r.pendiente)} tono="avis" />
      </div>
      {problemas.length > 0 && (
        <Tarjeta className="bg-avis-suau/50">
          <p className="flex items-center gap-2 font-bold text-avis"><AlertTriangle size={16} /> Revisar tarifes · {problemas.length}</p>
          <ul className="mt-1 list-disc pl-5 text-sm">{problemas.map(p => <li key={p}>{p}</li>)}</ul>
        </Tarjeta>
      )}
      <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
        <NuevaInscripcion opcionesAct={opcionesAct} />
        <Tarjeta className="min-w-0">
          <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
            <h2 className="font-bold">Inscripcions · {ins.length}</h2>
            <Selector etiqueta="Activitat" valor={filtro} onCambio={setFiltro} opciones={[{ v: 'toti', t: 'Totes' }, ...opcionesAct]} />
          </div>
          <Tabla cabecera={['Alumne', 'Activitat', 'Periodicitat', 'Impòrt', 'Pagat', 'Estat']}>
            {ins.map(i => {
              const cs = estado.conceptos.filter(c => c.inscripcionId === i.id && !c.anulado).map(c => saldoConcepto(estado, c));
              const pend = cs.reduce((t, c) => t + c.pendiente, 0);
              return (
                <tr key={i.id} className="cursor-pointer hover:bg-fons" onClick={() => setFicha(i.alumnoId)}>
                  <td className="px-2 py-2 font-semibold">{alumno(estado, i.alumnoId)?.nombre}</td>
                  <td className="px-2 py-2">{nombreActividad(estado, i.actividadId)}</td>
                  <td className="px-2 py-2">{i.frecuencia}</td>
                  <td className="px-2 py-2">{i.exento ? <Etiqueta tono="marca">Exempta</Etiqueta> : euros(i.importe)}</td>
                  <td className="px-2 py-2">{euros(cs.reduce((t, c) => t + c.pagado, 0))}{pend > 0 && <span className="text-xs text-avis"> · pend. {euros(pend)}</span>}</td>
                  <td className="px-2 py-2"><Etiqueta tono={i.estado === 'Actiu' ? 'ok' : 'neutro'}>{i.estado}</Etiqueta></td>
                </tr>
              );
            })}
          </Tabla>
        </Tarjeta>
      </div>
      {config && <ConfigTarifas cerrar={() => setConfig(false)} />}
    </div>
  );
}

function NuevaInscripcion({ opcionesAct }: { opcionesAct: { v: string; t: string }[] }) {
  const { estado, ejecutar } = useDemo();
  const alumnos = estado.alumnos.filter(a => !a.archivado).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const [f, setF] = useState({ alumnoId: alumnos[0]?.id ?? '', actividadId: opcionesAct[1]?.v ?? PACK_ID, frecuencia: '' as Frecuencia | '', inicio: '2026-12-01', fin: '', importe: '', exento: false, motivo: '' });
  const frecs = frecuenciasDisponibles(estado, f.actividadId);
  const frecuencia = (f.frecuencia && frecs.includes(f.frecuencia) ? f.frecuencia : frecs[0]) as Frecuencia | undefined;
  const estandar = frecuencia ? tarifaDe(estado, f.actividadId, frecuencia) : null;
  const act = estado.actividades.find(a => a.id === f.actividadId);
  const fin = f.fin || minF(estado.temporada.fin, act?.fin ?? estado.temporada.fin);
  const n = frecuencia && f.inicio && fin >= f.inicio ? planCargos(f.inicio, fin, frecuencia).length : 0;
  const importe = f.exento ? 0 : f.importe.trim() ? aCentimos(f.importe) : estandar;

  return (
    <Tarjeta className="min-w-0">
      <h2 className="mb-3 font-bold">Inscripcion naua</h2>
      <div className="grid gap-3">
        <Selector etiqueta="Alumne (sonque non archivadi)" valor={f.alumnoId} onCambio={v => setF({ ...f, alumnoId: v })} opciones={alumnos.map(a => ({ v: a.id, t: `${a.nombre} · ${a.clase}` }))} />
        <Selector etiqueta="Activitat" valor={f.actividadId} onCambio={v => setF({ ...f, actividadId: v, frecuencia: '' })} opciones={opcionesAct} />
        {f.actividadId === PACK_ID && <p className="text-xs text-suau">Inclou: {estado.temporada.config.packIncluye.map(id => nombreActividad(estado, id)).join(', ')}</p>}
        <Selector etiqueta="Periodicitat" valor={frecuencia ?? ''} onCambio={v => setF({ ...f, frecuencia: v as Frecuencia })}
          opciones={frecs.length ? frecs.map(x => ({ v: x, t: `${x === 'Mensuau' ? 'Per mes' : x === 'Annau' ? 'Per cors' : 'Pack'} · ${euros(tarifaDe(estado, f.actividadId, x))}` })) : [{ v: '', t: 'Tarifa non configurada' }]} />
        <div className="grid grid-cols-2 gap-2">
          <Campo etiqueta="Alta" type="date" value={f.inicio} onChange={e => setF({ ...f, inicio: e.target.value })} />
          <Campo etiqueta="Baisha (opc.)" type="date" value={f.fin} onChange={e => setF({ ...f, fin: e.target.value })} />
        </div>
        <Campo etiqueta="Tarifa adaptada (€, opcionau)" inputMode="decimal" placeholder={centimosATexto(estandar)} value={f.importe} disabled={f.exento} onChange={e => setF({ ...f, importe: e.target.value })} />
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-5" checked={f.exento} onChange={e => setF({ ...f, exento: e.target.checked })} /> Exempta</label>
        <Campo etiqueta="Motiu (obligatòri se exempta o adaptada)" value={f.motivo} onChange={e => setF({ ...f, motivo: e.target.value })} />
        {frecuencia && importe !== null && (
          <p className="rounded-xl bg-fons px-3 py-2 text-sm">Tarifes familhaus: <b>{euros(importe)} × {n} {frecuencia === 'Mensuau' ? 'mesi' : 'crubament'} = {euros(importe * n)}</b></p>
        )}
      </div>
      <Boton className="mt-4 w-full" disabled={!frecuencia}
        onClick={() => {
          if (importe === null) return ejecutar({ ok: false, mensaje: 'Impòrt non valid.' });
          if (ejecutar(inscribir(estado, { alumnoId: f.alumnoId, actividadId: f.actividadId, frecuencia, inicio: f.inicio, fin: f.fin || undefined, importe, exento: f.exento, motivo: f.motivo }, ADMIN))) {
            setF({ ...f, importe: '', exento: false, motivo: '' });
          }
        }}>
        Inscriuer
      </Boton>
    </Tarjeta>
  );
}

export function ConfigTarifas({ cerrar }: { cerrar: () => void }) {
  const { estado, ejecutar } = useDemo();
  const c = estado.temporada.config;
  const [f, setF] = useState({ cuota: centimosATexto(c.cuotaSocio), pack: centimosATexto(c.precioPack), anual: centimosATexto(c.anualEsperado) });
  const [t, setT] = useState<Record<string, string>>({});
  const activas = estado.actividades.filter(a => a.estado === 'Activa');
  const guardar = () => {
    const cuotaSocio = aCentimos(f.cuota); const precioPack = aCentimos(f.pack); const anualEsperado = aCentimos(f.anual);
    if (cuotaSocio === null || precioPack === null || anualEsperado === null) return ejecutar({ ok: false, mensaje: 'Impòrts non valids.' });
    const nueva: ConfigTemporada = { ...c, cuotaSocio, precioPack, anualEsperado };
    ejecutar(guardarConfigTemporada(estado, nueva, ADMIN), 'Configuracion sauvada. S’aplique as inscripcions naues.');
  };
  return (
    <Modal titulo={`Tarifes · ${estado.temporada.nombre}`} onCerrar={cerrar}>
      <p className="mb-3 text-sm text-suau">Es prètzi son configuracion dera temporada (non i a impòrts fixi en còdi). Cambiar-les non recalcule es inscripcions ja hètes.</p>
      <div className="grid grid-cols-3 gap-2">
        <Campo etiqueta="Quòta sòci (€)" inputMode="decimal" value={f.cuota} onChange={e => setF({ ...f, cuota: e.target.value })} />
        <Campo etiqueta="Pack (€)" inputMode="decimal" value={f.pack} onChange={e => setF({ ...f, pack: e.target.value })} />
        <Campo etiqueta="Per cors esperat (€)" inputMode="decimal" value={f.anual} onChange={e => setF({ ...f, anual: e.target.value })} />
      </div>
      <Boton className="mt-2 w-full" variante="secundario" onClick={guardar}>Sauvar configuracion</Boton>
      <h3 className="mb-1 mt-4 text-sm font-bold">Tarifes per activitat</h3>
      <ul className="divide-y divide-linha">
        {activas.map(a => (
          <li key={a.id} className="py-2">
            <p className="text-sm font-semibold">{a.nombre} <span className="text-xs text-suau">· {a.franja}</span></p>
            <div className="mt-1 grid grid-cols-[1fr_1fr_auto] items-end gap-2">
              {(['Mensuau', 'Annau'] as const).map(fr => {
                const k = `${a.id}|${fr}`;
                return <Campo key={fr} etiqueta={fr === 'Mensuau' ? 'Per mes (€)' : 'Per cors (€)'} inputMode="decimal"
                  value={t[k] ?? centimosATexto(tarifaDe(estado, a.id, fr))} onChange={e => setT({ ...t, [k]: e.target.value })} />;
              })}
              <Boton variante="secundario" onClick={() => {
                let r: Resultado = { ok: true, estado, aviso: 'Sense cambis.' };
                for (const fr of ['Mensuau', 'Annau'] as const) {
                  const k = `${a.id}|${fr}`;
                  if (t[k] === undefined || !r.ok) continue;
                  const v = t[k].trim() ? aCentimos(t[k]) : null;
                  r = t[k].trim() && v === null ? { ok: false, mensaje: 'Impòrt non valid.' } : guardarTarifa(r.estado, a.id, fr, v, ADMIN);
                }
                ejecutar(r);
              }}>Sauvar</Boton>
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
