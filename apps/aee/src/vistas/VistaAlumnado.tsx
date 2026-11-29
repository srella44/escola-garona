import { useState } from 'react';
import { Archive, ArrowLeft, ArchiveRestore, Plus, Search, Trash2 } from 'lucide-react';
import type { Concepto, Metodo } from '../demo/datos';
import { useDemo } from '../demo/store';
import { ADMIN } from '../demo/semilla';
import {
  aCentimos, ajustarConcepto, anularCobro, anularConcepto, archivarAlumno, baixaInscripcion, cambiarSocio, centimosATexto, crearAlumno,
  eliminarAlumno, eliminarInscripcion, esSocio, estadoPagoAlumno, euros, historiaAlumno, nombreActividad, normalizar, registrarCobro,
  resumenCobros, saldoConcepto, tieneHistoria, type EstadoCobro,
} from '../demo/logica';
import { Boton, Campo, Etiqueta, Kpi, Modal, Selector, Tarjeta } from '../ui';

export const TONO_COBRO: Record<EstadoCobro, 'ok' | 'avis' | 'error' | 'neutro' | 'marca'> = {
  Pagat: 'ok', Exempt: 'marca', 'Pagament parciau': 'avis', Pendent: 'error', Anullat: 'neutro',
};

export function VistaAlumnado() {
  const { estado } = useDemo();
  const [texto, setTexto] = useState('');
  const [archivo, setArchivo] = useState<'actiu' | 'archivat' | 'toti'>('actiu');
  const [ficha, setFicha] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState(false);
  if (ficha && estado.alumnos.some(a => a.id === ficha)) return <FichaAlumno alumnoId={ficha} volver={() => setFicha(null)} />;

  const lista = estado.alumnos
    .filter(a => archivo === 'toti' || (archivo === 'archivat') === a.archivado)
    .filter(a => !texto || normalizar(`${a.nombre} ${a.clase}`).includes(normalizar(texto)))
    .sort((a, b) => a.clase.localeCompare(b.clase) || a.nombre.localeCompare(b.nombre));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">Alumnat AEE</h1>
          <p className="text-sm text-suau">Cens propi dera AEE (non ei eth cens dera escòla).</p>
        </div>
        <Boton onClick={() => setNuevo(true)}><Plus size={16} /> Alumne nau</Boton>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <label className="flex min-h-11 items-center gap-2 rounded-xl bg-superficie px-3 ring-1 ring-linha">
          <Search size={16} className="text-suau" />
          <input className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder="Cercar per nòm o grop" value={texto} onChange={e => setTexto(e.target.value)} />
        </label>
        <Selector etiqueta="" valor={archivo} onCambio={setArchivo} opciones={[{ v: 'actiu', t: 'Actius' }, { v: 'archivat', t: 'Archivadi en AEE' }, { v: 'toti', t: 'Toti' }]} />
      </div>
      <ul className="divide-y divide-linha overflow-hidden rounded-2xl bg-superficie ring-1 ring-linha">
        {lista.map(a => {
          const ep = estadoPagoAlumno(estado, a.id);
          const n = estado.inscripciones.filter(i => i.alumnoId === a.id && i.estado === 'Actiu').length;
          return (
            <li key={a.id}>
              <button onClick={() => setFicha(a.id)} className="flex min-h-14 w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-left hover:bg-fons">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{a.nombre}</span>
                  <span className="text-xs text-suau">{a.clase} · {n} activitat(s)</span>
                </span>
                <span className="flex flex-wrap gap-1">
                  {a.archivado && <Etiqueta>Archivat</Etiqueta>}
                  {esSocio(estado, a.id) ? <Etiqueta tono="marca">Sòci</Etiqueta> : <Etiqueta>Non sòci</Etiqueta>}
                  {ep && <Etiqueta tono={TONO_COBRO[ep]}>{ep}</Etiqueta>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {nuevo && <NuevoAlumno cerrar={() => setNuevo(false)} />}
    </div>
  );
}

function NuevoAlumno({ cerrar }: { cerrar: () => void }) {
  const { estado, ejecutar } = useDemo();
  const [f, setF] = useState({ nombre: '', clase: '', nivel: '1èr' });
  return (
    <Modal titulo="Alumne nau" onCerrar={cerrar}>
      <div className="grid gap-3">
        <Campo etiqueta="Nòm complèt" value={f.nombre} onChange={e => setF({ ...f, nombre: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <Campo etiqueta="Grop" placeholder="3au A" value={f.clase} onChange={e => setF({ ...f, clase: e.target.value })} />
          <Selector etiqueta="Cors" valor={f.nivel} onCambio={v => setF({ ...f, nivel: v })} opciones={['I3', 'I4', 'I5', '1èr', '2au', '3au', '4au', '5au', '6au'].map(v => ({ v, t: v }))} />
        </div>
      </div>
      <Boton className="mt-4 w-full" onClick={() => { if (ejecutar(crearAlumno(estado, f, ADMIN), 'Alumne creat.')) cerrar(); }}>Crear</Boton>
    </Modal>
  );
}

type Dialogo =
  | { tipo: 'pagar'; c: Concepto } | { tipo: 'adaptar'; c: Concepto } | { tipo: 'anullarConcepte'; c: Concepto }
  | { tipo: 'anullarPagament'; id: string } | { tipo: 'baixa'; id: string } | { tipo: 'soci' };

export function FichaAlumno({ alumnoId, volver }: { alumnoId: string; volver: () => void }) {
  const { estado, ahora, ejecutar } = useDemo();
  const a = estado.alumnos.find(x => x.id === alumnoId)!;
  const [dlg, setDlg] = useState<Dialogo | null>(null);
  const [verAnulados, setVerAnulados] = useState(false);
  const ins = estado.inscripciones.filter(i => i.alumnoId === a.id);
  const conceptos = estado.conceptos.filter(c => c.alumnoId === a.id && (verAnulados || !c.anulado))
    .sort((x, y) => (x.actividadId === 'member' ? -1 : 0) - (y.actividadId === 'member' ? -1 : 0) || x.etiqueta.localeCompare(y.etiqueta));
  const cobros = estado.cobros.filter(c => c.alumnoId === a.id).sort((x, y) => y.fecha.localeCompare(x.fecha));
  const r = resumenCobros(estado, a.id);
  const historia = tieneHistoria(estado, a.id);
  const h = historiaAlumno(estado, a.id);
  const socio = esSocio(estado, a.id);

  return (
    <div className="space-y-4">
      <button onClick={volver} className="flex min-h-11 items-center gap-2 text-sm font-semibold text-marca"><ArrowLeft size={18} /> Alumnat</button>
      <Tarjeta>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold">{a.nombre}</h1>
            <p className="text-sm text-suau">{a.clase} · {a.nivel} {a.archivado && <Etiqueta>Archivat en AEE</Etiqueta>}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Boton variante="secundario" onClick={() => ejecutar(archivarAlumno(estado, a.id, !a.archivado, ADMIN), a.archivado ? 'Alumne restablit.' : 'Alumne archivat: era istoria se consèrve.')}>
              {a.archivado ? <><ArchiveRestore size={15} /> Restablir</> : <><Archive size={15} /> Archivar</>}
            </Boton>
            <Boton variante="peligro" disabled={historia} title={historia ? 'Damb istoria sonque se pòt archivar' : ''}
              onClick={() => { if (ejecutar(eliminarAlumno(estado, a.id, ADMIN), 'Alumne eliminat.')) volver(); }}>
              <Trash2 size={15} /> Eliminar
            </Boton>
          </div>
        </div>
        {historia && <p className="mt-2 text-xs text-suau">Istoria: {h.inscripciones} inscripcions · {h.conceptos} crubaments · {h.cobros} pagaments · {h.asistencias} assisténcies. Damb istoria non se pòt eliminar: sonque archivar (s’amague e non se pòt inscriuer).</p>}
      </Tarjeta>

      <div className="grid grid-cols-3 gap-2">
        <Kpi titulo="Previst" valor={euros(r.previsto)} />
        <Kpi titulo="Crubat" valor={euros(r.cobrado)} tono="ok" />
        <Kpi titulo="Pendent" valor={euros(r.pendiente)} tono={r.pendiente ? 'avis' : undefined} />
      </div>

      <Tarjeta>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Sòci · {estado.temporada.nombre}</h2>
          {socio
            ? <Boton variante="secundario" onClick={() => ejecutar(cambiarSocio(estado, a.id, false, {}, ADMIN), 'Baisha de sòci.')}>Dar de baisha coma sòci</Boton>
            : <Boton onClick={() => setDlg({ tipo: 'soci' })}>Dar d’alta coma sòci</Boton>}
        </div>
        <p className="mt-1 text-sm text-suau">{socio ? 'Ei sòci. Dar de baisha anulle era quòta pendenta (se non a pagaments).' : `Non ei sòci. Quòta dera temporada: ${euros(estado.temporada.config.cuotaSocio)}.`}</p>
      </Tarjeta>

      <Tarjeta>
        <h2 className="mb-2 font-bold">Inscripcions</h2>
        <ul className="space-y-2">
          {ins.map(i => (
            <li key={i.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-fons px-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{nombreActividad(estado, i.actividadId)}</p>
                <p className="text-xs text-suau">{i.inicio} → {i.fin} · {i.frecuencia} · {i.exento ? 'exempta' : euros(i.importe)}{i.motivo ? ` · ${i.motivo}` : ''}</p>
              </div>
              <Etiqueta tono={i.estado === 'Actiu' ? 'ok' : 'neutro'}>{i.estado}</Etiqueta>
              {i.estado === 'Actiu' && <Boton variante="secundario" onClick={() => setDlg({ tipo: 'baixa', id: i.id })}>Baisha</Boton>}
              <Boton variante="suave" aria-label="Eliminar inscripcion" onClick={() => ejecutar(eliminarInscripcion(estado, i.id, ADMIN), 'Inscripcion eliminada.')}><Trash2 size={15} /></Boton>
            </li>
          ))}
          {!ins.length && <li className="text-sm text-suau">Sense inscripcions. Hè-les dès «Inscripcions».</li>}
        </ul>
      </Tarjeta>

      <Tarjeta>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Crubaments</h2>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="size-5" checked={verAnulados} onChange={e => setVerAnulados(e.target.checked)} /> Veir anullats</label>
        </div>
        <ul className="divide-y divide-linha">
          {conceptos.map(c => {
            const sal = saldoConcepto(estado, c);
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className={`font-semibold ${c.anulado ? 'line-through opacity-60' : ''}`}>{c.etiqueta}</p>
                  <p className="text-xs text-suau">{euros(c.importe)}{c.importe !== c.original ? ` (estandard ${euros(c.original)})` : ''} · pagat {euros(sal.pagado)}{c.motivo ? ` · ${c.motivo}` : ''}</p>
                </div>
                <Etiqueta tono={TONO_COBRO[sal.estado]}>{sal.estado}</Etiqueta>
                {!c.anulado && sal.pendiente > 0 && <Boton onClick={() => setDlg({ tipo: 'pagar', c })}>Crubar</Boton>}
                {!c.anulado && <Boton variante="secundario" onClick={() => setDlg({ tipo: 'adaptar', c })}>Adaptar</Boton>}
                {!c.anulado && sal.pagado === 0 && <Boton variante="suave" aria-label="Anullar crubament" onClick={() => setDlg({ tipo: 'anullarConcepte', c })}><Trash2 size={15} /></Boton>}
              </li>
            );
          })}
        </ul>
        <h3 className="mb-1 mt-4 text-sm font-bold">Istoriau de movements</h3>
        <ul className="divide-y divide-linha text-sm">
          {cobros.map(c => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className={`min-w-0 flex-1 ${c.anulado ? 'line-through opacity-60' : ''}`}>{c.fecha} · {estado.conceptos.find(x => x.id === c.conceptoId)?.etiqueta} · {c.metodo}</span>
              <b>{euros(c.importe)}</b>
              {c.anulado ? <Etiqueta>Anullat: {c.motivo}</Etiqueta> : <Boton variante="suave" onClick={() => setDlg({ tipo: 'anullarPagament', id: c.id })}>Anullar movement</Boton>}
            </li>
          ))}
          {!cobros.length && <li className="py-2 text-suau">Sense pagaments.</li>}
        </ul>
      </Tarjeta>

      {dlg && <DialogoFicha dlg={dlg} alumnoId={a.id} hoy={ahora.fecha} cerrar={() => setDlg(null)} />}
    </div>
  );
}

function DialogoFicha({ dlg, alumnoId, hoy, cerrar }: { dlg: Dialogo; alumnoId: string; hoy: string; cerrar: () => void }) {
  const { estado, ejecutar } = useDemo();
  const pendiente = 'c' in dlg ? saldoConcepto(estado, dlg.c).pendiente : 0;
  const [importe, setImporte] = useState('c' in dlg ? centimosATexto(dlg.tipo === 'pagar' ? pendiente : dlg.c.importe) : centimosATexto(estado.temporada.config.cuotaSocio));
  const [fecha, setFecha] = useState(hoy);
  const [metodo, setMetodo] = useState<Metodo>('Transferéncia');
  const [motivo, setMotivo] = useState('');
  const [exento, setExento] = useState(false);
  const [requestId] = useState(() => `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const c = aCentimos(importe);
  const fin = (ok: boolean) => { if (ok) cerrar(); };

  const titulo = { pagar: 'Enregistrar crubament', adaptar: 'Tarifa adaptada o exempcion', anullarConcepte: 'Anullar crubament', anullarPagament: 'Anullar movement', baixa: 'Baisha dera inscripcion', soci: 'Alta de sòci' }[dlg.tipo];
  return (
    <Modal titulo={titulo} onCerrar={cerrar}>
      {'c' in dlg && <p className="mb-3 text-sm text-suau">{dlg.c.etiqueta}{dlg.tipo === 'pagar' ? ` · pendent ${euros(pendiente)}` : ''}</p>}
      <div className="grid gap-3">
        {(dlg.tipo === 'pagar' || dlg.tipo === 'adaptar' || dlg.tipo === 'soci') && !exento && <Campo etiqueta="Impòrt (€)" inputMode="decimal" value={importe} onChange={e => setImporte(e.target.value)} />}
        {(dlg.tipo === 'pagar' || dlg.tipo === 'baixa') && <Campo etiqueta="Data" type="date" value={fecha} onChange={e => setFecha(e.target.value)} />}
        {dlg.tipo === 'pagar' && <Selector etiqueta="Metòde" valor={metodo} onCambio={setMetodo} opciones={(['Efectiu', 'Transferéncia', 'D’auti'] as const).map(v => ({ v, t: v }))} />}
        {(dlg.tipo === 'adaptar' || dlg.tipo === 'soci') && (
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-5" checked={exento} onChange={e => setExento(e.target.checked)} /> Exempt</label>
        )}
        {dlg.tipo !== 'pagar' && <Campo etiqueta={dlg.tipo === 'soci' ? 'Motiu (obligatòri se exempt o quòta adaptada)' : 'Motiu'} value={motivo} onChange={e => setMotivo(e.target.value)} />}
      </div>
      <Boton className="mt-4 w-full" onClick={() => {
        if (dlg.tipo === 'pagar') return fin(ejecutar(registrarCobro(estado, { requestId, conceptoId: dlg.c.id, importe: c ?? 0, fecha, metodo }, ADMIN), 'Pagament enregistrat.'));
        if (dlg.tipo === 'adaptar') return fin(ejecutar(ajustarConcepto(estado, dlg.c.id, { importe: c ?? -1, exento }, motivo, ADMIN), 'Crubament actualizat.'));
        if (dlg.tipo === 'anullarConcepte') return fin(ejecutar(anularConcepto(estado, dlg.c.id, motivo, ADMIN), 'Crubament anullat.'));
        if (dlg.tipo === 'anullarPagament') return fin(ejecutar(anularCobro(estado, dlg.id, motivo, ADMIN), 'Movement anullat.'));
        if (dlg.tipo === 'baixa') return fin(ejecutar(baixaInscripcion(estado, dlg.id, fecha, motivo, ADMIN)));
        return fin(ejecutar(cambiarSocio(estado, alumnoId, true, { importe: c ?? undefined, exento, motivo }, ADMIN), 'Alta de sòci: quòta creada.'));
      }}>Confirmar</Boton>
    </Modal>
  );
}
