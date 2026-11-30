import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  aCentimos, centimosATexto, esSocio, euros, historiaAlumno, nombreActividad, resumenCobros, saldoConcepto, deudaVencida,
  type Concepto, type Metodo, type EstadoCobro,
} from '@garona/reglas-aee';
import { idPeticion, useApp, useDatos } from '../datos';
import { Boton, Cabecera, Campo, Etiqueta, Fila, Modal, Seccion, Selector, Vacio } from '../ui';
import { ChipFecha } from './comun';
import { HojaCrubar } from './VistaFamilias';
import { NuevaInscripcion } from './VistaInscripciones';

export const TONO_COBRO: Record<EstadoCobro, 'ok' | 'avis' | 'error' | 'neutro' | 'marca'> = {
  Pagat: 'ok', Exempt: 'ok', 'Pagament parciau': 'avis', Pendent: 'avis', Anullat: 'neutro',
};

export function NuevoAlumno({ cerrar, abrir }: { cerrar: () => void; abrir?: (id: string) => void }) {
  const { hacer } = useApp();
  const [f, setF] = useState({ nombre: '', clase: '', nivel: '1èr' });
  const [peticio] = useState(idPeticion);
  const crear = async () => {
    const r = await hacer({ t: 'crearAlumno', ...f, peticio }, { ok: 'Alumne creat.' });
    if (!r) return;
    cerrar();
    const id = (r.datos.alumno as { id?: string } | undefined)?.id;
    if (id) abrir?.(id);
  };
  return (
    <Modal titulo="Alumne nau" onCerrar={cerrar} pie={<Boton onClick={() => void crear()}>Crear</Boton>}>
      <div className="grid gap-3">
        <Campo etiqueta="Nòm complèt" value={f.nombre} onChange={e => setF({ ...f, nombre: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <Campo etiqueta="Grop" placeholder="3au A" value={f.clase} onChange={e => setF({ ...f, clase: e.target.value })} />
          <Selector etiqueta="Cors" valor={f.nivel} onCambio={v => setF({ ...f, nivel: v })} opciones={['I3', 'I4', 'I5', '1èr', '2au', '3au', '4au', '5au', '6au'].map(v => ({ v, t: v }))} />
        </div>
      </div>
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
  const [abierto, setAbierto] = useState<string | null>(null);
  const alternar = (id: string) => setAbierto(x => (x === id ? null : id));
  if (!a) return <div className="mx-auto max-w-3xl space-y-3"><Cabecera titulo="Alumne non trobat" volver={{ t: 'Familhes', onClick: volver }} /></div>;
  const r = resumenCobros(estado, a.id);
  // API: la historia se cuenta en toda la base (todas las temporadas); demo: en el estado.
  const h = (extra.historia as ReturnType<typeof historiaAlumno> | undefined) ?? historiaAlumno(estado, a.id);
  const historia = Object.values(h).some(n => n > 0);
  const socio = esSocio(estado, a.id);
  const vencido = deudaVencida(estado, a.id, ahora);
  const desplegable = 'border-t border-linha bg-fons/50 px-4 py-3';

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <Cabecera volver={{ t: 'Familhes', onClick: volver }} titulo={a.nombre}
        sub={<span className="flex flex-wrap items-center gap-2">{a.clase} · {a.nivel}{socio && <Etiqueta tono="ok">Sòci</Etiqueta>}{a.archivado && <Etiqueta>Archivat en AEE</Etiqueta>}</span>} />

      <section aria-label="Saldo" className="flex flex-wrap items-center gap-3 rounded-2xl border border-linha bg-superficie p-4">
        <div className="min-w-0 flex-1">
          <p className={`text-2xl font-bold tracking-tight ${vencido ? '' : 'text-ok'}`}>{vencido ? euros(vencido) : 'Ath dia'}</p>
          <p className="text-sm text-suau">{vencido ? 'de deute vençut · ' : ''}crubat {euros(r.cobrado)} de {euros(r.previsto)}{r.pendiente > vencido ? ` · ${euros(r.pendiente - vencido)} encara non vençuts` : ''}</p>
        </div>
        {r.pendiente > 0 && !a.archivado && <Boton className="min-h-12 px-5" onClick={() => setCrubar(true)}>Crubar</Boton>}
      </section>

      <Seccion titulo="Inscripcions" n={ins.length}
        accion={!a.archivado && <Boton variante="fila" className="px-3" onClick={() => setInscriuer(true)}><Plus size={16} aria-hidden /> Inscriuer</Boton>}>
        <ul className="divide-y divide-linha">
          {ins.map(i => (
            <li key={i.id}>
              <Fila onClick={() => alternar(i.id)} abierta={abierto === i.id} tachado={i.estado !== 'Actiu'} titulo={nombreActividad(estado, i.actividadId)}
                detalle={<><Etiqueta tono={i.estado === 'Actiu' ? 'ok' : 'neutro'}>{i.estado}</Etiqueta> {i.inicio} → {i.fin} · {i.frecuencia} · {i.exento ? 'exempta' : euros(i.importe)}{i.motivo ? ` · ${i.motivo}` : ''}</>} />
              {abierto === i.id && (
                <div className={`${desplegable} flex flex-wrap gap-2`}>
                  {i.estado === 'Actiu' && <Boton variante="secundario" onClick={() => setDlg({ tipo: 'baixa', id: i.id })}>Dar de baisha</Boton>}
                  <Boton variante="borrar" onClick={() => hacer({ t: 'eliminarInscripcion', id: i.id }, { ok: 'Inscripcion eliminada.' })}><Trash2 size={15} aria-hidden /> Eliminar</Boton>
                </div>
              )}
            </li>
          ))}
          {!ins.length && <li><Vacio>Sense inscripcions.</Vacio></li>}
        </ul>
      </Seccion>

      <Seccion titulo="Crubaments" n={conceptos.filter(c => !c.anulado).length}
        accion={<label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-5 accent-[var(--color-bosc)]" checked={verAnulados} onChange={e => setVerAnulados(e.target.checked)} /> Veir anullats</label>}>
        <ul className="divide-y divide-linha">
          {conceptos.map(c => {
            const sal = saldoConcepto(estado, c);
            return (
              <li key={c.id}>
                <Fila onClick={c.anulado ? undefined : () => alternar(c.id)} abierta={c.anulado ? undefined : abierto === c.id} tachado={c.anulado} titulo={c.etiqueta}
                  detalle={<><Etiqueta tono={TONO_COBRO[sal.estado]}>{sal.estado}</Etiqueta> {euros(c.importe)}{c.importe !== c.original ? ` (estandard ${euros(c.original)})` : ''} · pagat {euros(sal.pagado)}{c.motivo ? ` · ${c.motivo}` : ''}</>} />
                {abierto === c.id && !c.anulado && (
                  <div className={`${desplegable} flex flex-wrap gap-2`}>
                    {sal.pendiente > 0 && <Boton variante="fila" onClick={() => setDlg({ tipo: 'pagar', c })}>Crubar {euros(sal.pendiente)}</Boton>}
                    <Boton variante="secundario" onClick={() => setDlg({ tipo: 'adaptar', c })}>Adaptar</Boton>
                    {sal.pagado === 0 && <Boton variante="borrar" onClick={() => setDlg({ tipo: 'anullarConcepte', c })}><Trash2 size={15} aria-hidden /> Anullar</Boton>}
                  </div>
                )}
              </li>
            );
          })}
          {!conceptos.length && <li><Vacio>Sense crubaments.</Vacio></li>}
        </ul>
      </Seccion>

      <Seccion titulo="Istoriau de movements" n={cobros.length}>
        <ul className="divide-y divide-linha">
          {cobros.map(c => (
            <li key={c.id} className="flex min-h-14 items-center gap-3 py-2 pl-4 pr-3">
              <ChipFecha fecha={c.fecha} />
              <span className={`min-w-0 flex-1 text-sm ${c.anulado ? 'text-suau line-through' : ''}`}>
                <b className="block leading-snug">{euros(c.importe)} · {c.metodo}</b>
                <span className="block text-xs leading-snug text-suau">{estado.conceptos.find(x => x.id === c.conceptoId)?.etiqueta}{c.anulado ? ` · anullat: ${c.motivo}` : ''}</span>
              </span>
              {!c.anulado && <Boton variante="secundario" className="shrink-0 px-3" onClick={() => setDlg({ tipo: 'anullarPagament', id: c.id })}>Anullar</Boton>}
            </li>
          ))}
          {!cobros.length && <li><Vacio>Sense pagaments.</Vacio></li>}
        </ul>
      </Seccion>

      <Seccion titulo="Sòci e gestion">
        <ul className="divide-y divide-linha">
          <li>
            {socio
              ? <Fila onClick={() => hacer({ t: 'socio', alumnoId: a.id, socio: false }, { ok: 'Baisha de sòci.' })} titulo="Dar de baisha coma sòci" detalle="Anulle era quòta pendenta (se non a pagaments)." />
              : <Fila onClick={() => setDlg({ tipo: 'soci' })} titulo="Dar d’alta coma sòci" detalle={`Quòta dera temporada: ${euros(estado.temporada.config.cuotaSocio)}`} />}
          </li>
          <li>
            <Fila onClick={() => hacer({ t: 'archivar', id: a.id, archivar: !a.archivado }, { ok: a.archivado ? 'Alumne restablit.' : 'Alumne archivat: era istoria se consèrve.' })}
              titulo={a.archivado ? 'Restablir' : 'Archivar'}
              detalle={historia ? `Damb istoria (${h.inscripciones} inscripcions, ${h.cobros} pagaments, ${h.asistencias} assisténcies) non se pòt eliminar: sonque archivar (s’amague e non se pòt inscriuer).` : undefined} />
          </li>
          {!historia && (
            <li>
              <button type="button" className="flex min-h-14 w-full items-center gap-2 px-4 text-left font-semibold text-error hover:bg-error-suau"
                onClick={() => hacer({ t: 'eliminarAlumno', id: a.id }, { ok: 'Alumne eliminat.' }).then(x => { if (x) volver(); })}>
                Eliminar
              </button>
            </li>
          )}
        </ul>
      </Seccion>

      {crubar && <HojaCrubar alumnoId={a.id} cerrar={() => setCrubar(false)} />}
      {inscriuer && <NuevaInscripcion alumnoId={a.id} titulo={`Inscriuer · ${a.nombre}`} cerrar={() => setInscriuer(false)} />}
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

  const confirmar = () => {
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
  };
  const destructiva = dlg.tipo === 'anullarConcepte' || dlg.tipo === 'anullarPagament';
  const titulo = { pagar: 'Enregistrar crubament', adaptar: 'Tarifa adaptada o exempcion', anullarConcepte: 'Anullar crubament', anullarPagament: 'Anullar movement', baixa: 'Baisha dera inscripcion', soci: 'Alta de sòci' }[dlg.tipo];
  return (
    <Modal titulo={titulo} onCerrar={cerrar}
      pie={<Boton variante={destructiva ? 'peligro' : 'primario'} disabled={enviando} onClick={() => void confirmar()}>{enviando ? 'Sauvant…' : 'Confirmar'}</Boton>}>
      {'c' in dlg && <p className="mb-3 text-sm text-suau">{dlg.c.etiqueta}{dlg.tipo === 'pagar' ? ` · pendent ${euros(pendiente)}` : ''}</p>}
      <div className="grid gap-3">
        {(dlg.tipo === 'pagar' || dlg.tipo === 'adaptar' || dlg.tipo === 'soci') && !exento && <Campo etiqueta="Impòrt (€)" inputMode="decimal" value={importe} onChange={e => setImporte(e.target.value)} />}
        {(dlg.tipo === 'pagar' || dlg.tipo === 'baixa') && <Campo etiqueta="Data" type="date" value={fecha} onChange={e => setFecha(e.target.value)} />}
        {dlg.tipo === 'pagar' && <Selector etiqueta="Metòde" valor={metodo} onCambio={setMetodo} opciones={(['Efectiu', 'Transferéncia', 'D’auti'] as const).map(v => ({ v, t: v }))} />}
        {(dlg.tipo === 'adaptar' || dlg.tipo === 'soci') && (
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold"><input type="checkbox" className="size-5 accent-[var(--color-bosc)]" checked={exento} onChange={e => setExento(e.target.checked)} /> Exempt</label>
        )}
        {dlg.tipo !== 'pagar' && <Campo etiqueta={dlg.tipo === 'soci' ? 'Motiu (obligatòri se exempt o quòta adaptada)' : 'Motiu'} value={motivo} onChange={e => setMotivo(e.target.value)} />}
      </div>
    </Modal>
  );
}
