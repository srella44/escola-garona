import { useState } from 'react';
import { Archive, ArrowLeft, ArchiveRestore, Plus, Trash2 } from 'lucide-react';
import {
  aCentimos, centimosATexto, esSocio, euros, historiaAlumno, nombreActividad, resumenCobros, saldoConcepto, deudaVencida,
  type Concepto, type Metodo, type EstadoCobro,
} from '@garona/reglas-aee';
import { idPeticion, useApp, useDatos } from '../datos';
import { Boton, Campo, Etiqueta, Modal, Selector, Tarjeta } from '../ui';
import { HojaCrubar } from './VistaFamilias';
import { NuevaInscripcion } from './VistaInscripciones';

export const TONO_COBRO: Record<EstadoCobro, 'ok' | 'avis' | 'error' | 'neutro' | 'marca'> = {
  Pagat: 'ok', Exempt: 'marca', 'Pagament parciau': 'avis', Pendent: 'error', Anullat: 'neutro',
};

export function NuevoAlumno({ cerrar, abrir }: { cerrar: () => void; abrir?: (id: string) => void }) {
  const { hacer } = useApp();
  const [f, setF] = useState({ nombre: '', clase: '', nivel: '1èr' });
  const [peticio] = useState(idPeticion);
  return (
    <Modal titulo="Alumne nau" onCerrar={cerrar}>
      <div className="grid gap-3">
        <Campo etiqueta="Nòm complèt" value={f.nombre} onChange={e => setF({ ...f, nombre: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <Campo etiqueta="Grop" placeholder="3au A" value={f.clase} onChange={e => setF({ ...f, clase: e.target.value })} />
          <Selector etiqueta="Cors" valor={f.nivel} onCambio={v => setF({ ...f, nivel: v })} opciones={['I3', 'I4', 'I5', '1èr', '2au', '3au', '4au', '5au', '6au'].map(v => ({ v, t: v }))} />
        </div>
      </div>
      <Boton className="mt-4 w-full" onClick={async () => {
        const r = await hacer({ t: 'crearAlumno', ...f, peticio }, { ok: 'Alumne creat.' });
        if (!r) return;
        cerrar();
        const id = (r.datos.alumno as { id?: string } | undefined)?.id;
        if (id) abrir?.(id);
      }}>Crear</Boton>
    </Modal>
  );
}

type Dialogo =
  | { tipo: 'pagar'; c: Concepto } | { tipo: 'adaptar'; c: Concepto } | { tipo: 'anullarConcepte'; c: Concepto }
  | { tipo: 'anullarPagament'; id: string } | { tipo: 'baixa'; id: string } | { tipo: 'soci' };

export function FichaAlumno({ alumnoId, volver }: { alumnoId: string; volver: () => void }) {
  const { estado, ahora, hacer, extra } = useDatos();
  const a = estado.alumnos.find(x => x.id === alumnoId);
  const [dlg, setDlg] = useState<Dialogo | null>(null);
  const [verAnulados, setVerAnulados] = useState(false);
  const ins = estado.inscripciones.filter(i => i.alumnoId === alumnoId);
  const conceptos = estado.conceptos.filter(c => c.alumnoId === alumnoId && (verAnulados || !c.anulado))
    .sort((x, y) => (x.actividadId === 'member' ? -1 : 0) - (y.actividadId === 'member' ? -1 : 0) || x.etiqueta.localeCompare(y.etiqueta));
  const cobros = estado.cobros.filter(c => c.alumnoId === alumnoId).sort((x, y) => y.fecha.localeCompare(x.fecha));
  const [crubar, setCrubar] = useState(false);
  const [inscriuer, setInscriuer] = useState(false);
  if (!a) return <div className="space-y-4"><button onClick={volver} className="flex min-h-11 items-center gap-2 text-sm font-semibold text-marca"><ArrowLeft size={18} /> Familhes</button><p className="text-sm text-suau">Alumne non trobat.</p></div>;
  const r = resumenCobros(estado, a.id);
  // API: la historia se cuenta en toda la base (todas las temporadas); demo: en el estado.
  const h = (extra.historia as ReturnType<typeof historiaAlumno> | undefined) ?? historiaAlumno(estado, a.id);
  const historia = Object.values(h).some(n => n > 0);
  const socio = esSocio(estado, a.id);
  const vencido = deudaVencida(estado, a.id, ahora);

  return (
    <div className="space-y-4">
      <button onClick={volver} className="flex min-h-11 items-center gap-2 text-sm font-semibold text-marca"><ArrowLeft size={18} /> Familhes</button>
      <div>
        <h2 className="text-2xl font-extrabold">{a.nombre}</h2>
        <p className="flex flex-wrap items-center gap-2 text-sm text-suau">{a.clase} · {a.nivel}{socio && <Etiqueta tono="marca">Sòci</Etiqueta>}{a.archivado && <Etiqueta>Archivat en AEE</Etiqueta>}</p>
      </div>

      <section aria-label="Saldo" className="flex flex-wrap items-center gap-3 rounded-2xl bg-superficie p-4 ring-1 ring-linha">
        <div className="min-w-0 flex-1">
          <p className={`text-2xl font-extrabold ${vencido ? 'text-error' : 'text-ok'}`}>{vencido ? euros(vencido) : 'Ath dia'}</p>
          <p className="text-sm text-suau">{vencido ? 'de deute vençut · ' : ''}crubat {euros(r.cobrado)} de {euros(r.previsto)}{r.pendiente > vencido ? ` · ${euros(r.pendiente - vencido)} encara non vençuts` : ''}</p>
        </div>
        {r.pendiente > 0 && !a.archivado && <Boton className="min-h-12 px-5" onClick={() => setCrubar(true)}>Crubar</Boton>}
      </section>

      <Tarjeta>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Inscripcions</h2>
          {!a.archivado && <Boton variante="secundario" className="px-3" onClick={() => setInscriuer(true)}><Plus size={16} /> Inscriuer</Boton>}
        </div>
        <ul className="divide-y divide-linha">
          {ins.map(i => (
            <li key={i.id} className="py-2 text-sm">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{nombreActividad(estado, i.actividadId)}</p>
                  <p className="text-xs text-suau">{i.inicio} → {i.fin} · {i.frecuencia} · {i.exento ? 'exempta' : euros(i.importe)}{i.motivo ? ` · ${i.motivo}` : ''}</p>
                </div>
                <Etiqueta tono={i.estado === 'Actiu' ? 'ok' : 'neutro'}>{i.estado}</Etiqueta>
              </div>
              <div className="mt-1 flex flex-wrap gap-2">
                {i.estado === 'Actiu' && <Boton variante="secundario" className="px-3" onClick={() => setDlg({ tipo: 'baixa', id: i.id })}>Dar de baisha</Boton>}
                <Boton variante="suave" className="px-3" onClick={() => hacer({ t: 'eliminarInscripcion', id: i.id }, { ok: 'Inscripcion eliminada.' })}><Trash2 size={15} /> Eliminar</Boton>
              </div>
            </li>
          ))}
          {!ins.length && <li className="text-sm text-suau">Sense inscripcions.</li>}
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
              <li key={c.id} className="py-2 text-sm">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className={`font-semibold ${c.anulado ? 'line-through opacity-60' : ''}`}>{c.etiqueta}</p>
                    <p className="text-xs text-suau">{euros(c.importe)}{c.importe !== c.original ? ` (estandard ${euros(c.original)})` : ''} · pagat {euros(sal.pagado)}{c.motivo ? ` · ${c.motivo}` : ''}</p>
                  </div>
                  <Etiqueta tono={TONO_COBRO[sal.estado]}>{sal.estado}</Etiqueta>
                </div>
                {!c.anulado && (
                  <div className="mt-1 flex flex-wrap gap-2">
                    {sal.pendiente > 0 && <Boton className="px-3" onClick={() => setDlg({ tipo: 'pagar', c })}>Crubar</Boton>}
                    <Boton variante="secundario" className="px-3" onClick={() => setDlg({ tipo: 'adaptar', c })}>Adaptar</Boton>
                    {sal.pagado === 0 && <Boton variante="suave" className="px-3" onClick={() => setDlg({ tipo: 'anullarConcepte', c })}><Trash2 size={15} /> Anullar</Boton>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <h3 className="mb-1 mt-4 text-sm font-bold">Istoriau de movements</h3>
        <ul className="divide-y divide-linha text-sm">
          {cobros.map(c => (
            <li key={c.id} className="flex items-center gap-2 py-2">
              <span className={`min-w-0 flex-1 ${c.anulado ? 'line-through opacity-60' : ''}`}><span className="block font-semibold">{euros(c.importe)} · {c.metodo}</span><span className="block text-xs text-suau">{c.fecha} · {estado.conceptos.find(x => x.id === c.conceptoId)?.etiqueta}{c.anulado ? ` · anullat: ${c.motivo}` : ''}</span></span>
              {!c.anulado && <Boton variante="suave" className="shrink-0 px-3" onClick={() => setDlg({ tipo: 'anullarPagament', id: c.id })}>Anullar</Boton>}
            </li>
          ))}
          {!cobros.length && <li className="py-2 text-suau">Sense pagaments.</li>}
        </ul>
      </Tarjeta>

      <Tarjeta>
        <h2 className="font-bold">Sòci e gestion</h2>
        <p className="mt-1 text-sm text-suau">{socio ? 'Ei sòci. Dar de baisha anulle era quòta pendenta (se non a pagaments).' : `Non ei sòci. Quòta dera temporada: ${euros(estado.temporada.config.cuotaSocio)}.`}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {socio
            ? <Boton variante="secundario" onClick={() => hacer({ t: 'socio', alumnoId: a.id, socio: false }, { ok: 'Baisha de sòci.' })}>Dar de baisha coma sòci</Boton>
            : <Boton variante="secundario" onClick={() => setDlg({ tipo: 'soci' })}>Dar d’alta coma sòci</Boton>}
          <Boton variante="secundario" onClick={() => hacer({ t: 'archivar', id: a.id, archivar: !a.archivado }, { ok: a.archivado ? 'Alumne restablit.' : 'Alumne archivat: era istoria se consèrve.' })}>
            {a.archivado ? <><ArchiveRestore size={15} /> Restablir</> : <><Archive size={15} /> Archivar</>}
          </Boton>
          {!historia && <Boton variante="peligro" onClick={() => hacer({ t: 'eliminarAlumno', id: a.id }, { ok: 'Alumne eliminat.' }).then(x => { if (x) volver(); })}><Trash2 size={15} /> Eliminar</Boton>}
        </div>
        {historia && <p className="mt-2 text-xs text-suau">Damb istoria ({h.inscripciones} inscripcions, {h.cobros} pagaments, {h.asistencias} assisténcies) non se pòt eliminar: sonque archivar (s’amague e non se pòt inscriuer).</p>}
      </Tarjeta>

      {crubar && <HojaCrubar alumnoId={a.id} cerrar={() => setCrubar(false)} />}
      {inscriuer && <Modal titulo={`Inscriuer · ${a.nombre}`} onCerrar={() => setInscriuer(false)}><NuevaInscripcion alumnoId={a.id} hecho={() => setInscriuer(false)} /></Modal>}
      {dlg && <DialogoFicha dlg={dlg} alumnoId={a.id} hoy={ahora.fecha} cerrar={() => setDlg(null)} />}
    </div>
  );
}

function DialogoFicha({ dlg, alumnoId, hoy, cerrar }: { dlg: Dialogo; alumnoId: string; hoy: string; cerrar: () => void }) {
  const { estado, hacer, avisar } = useDatos();
  const pendiente = 'c' in dlg ? saldoConcepto(estado, dlg.c).pendiente : 0;
  const [importe, setImporte] = useState('c' in dlg ? centimosATexto(dlg.tipo === 'pagar' ? pendiente : dlg.c.importe) : centimosATexto(estado.temporada.config.cuotaSocio));
  const [fecha, setFecha] = useState(hoy);
  const [metodo, setMetodo] = useState<Metodo>('Transferéncia');
  const [motivo, setMotivo] = useState('');
  const [exento, setExento] = useState(false);
  const [requestId] = useState(idPeticion);
  const [enviando, setEnviando] = useState(false);
  const c = aCentimos(importe);
  const fin = async (p: ReturnType<typeof hacer>) => { setEnviando(true); const r = await p; setEnviando(false); if (r) cerrar(); };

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
      <Boton className="mt-4 w-full" disabled={enviando} onClick={() => {
        if (enviando) return;
        if (dlg.tipo === 'pagar') {
          if (c === null || c <= 0) return avisar('error', 'Er impòrt a d’èster major que 0.');
          return fin(hacer({ t: 'cobro', conceptoId: dlg.c.id, importe: c, fecha, metodo, peticio: requestId }, { ok: 'Pagament enregistrat.' }));
        }
        if (dlg.tipo === 'adaptar') {
          if (!exento && c === null) return avisar('error', 'Impòrt non valid.');
          return fin(hacer({ t: 'ajustarConcepto', id: dlg.c.id, importe: exento ? 0 : c!, exento, motivo }, { ok: 'Crubament actualizat.' }));
        }
        if (dlg.tipo === 'anullarConcepte') return fin(hacer({ t: 'anularConcepto', id: dlg.c.id, motivo }, { ok: 'Crubament anullat.' }));
        if (dlg.tipo === 'anullarPagament') return fin(hacer({ t: 'anularCobros', ids: [dlg.id], motivo }, { texto: 'Movement anullat.' }));
        if (dlg.tipo === 'baixa') return fin(hacer({ t: 'baixa', id: dlg.id, fecha, motivo }));
        return fin(hacer({ t: 'socio', alumnoId, socio: true, importe: c ?? undefined, exento, motivo }, { ok: 'Alta de sòci: quòta creada.' }));
      }}>{enviando ? 'Sauvant…' : 'Confirmar'}</Boton>
    </Modal>
  );
}
