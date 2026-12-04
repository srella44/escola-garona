import { useState } from 'react';
import { History, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  ESTADO_ALTA_TXT, aCentimos, centimosATexto, esSocio, euros, frecuenciasDisponibles, historiaAlumno, historialAsistenciaAlumno, nombreActividad, NIVELES, preverEdicionInscripcion,
  pruebasDeAlumno, resumenCobros, saldoConcepto, deudaVencida, tarifaDe,
  type Alumno, type CambioCargo, type Concepto, type Frecuencia, type Inscripcion, type Metodo, type EstadoCobro,
} from '@garona/reglas-aee';
import { idPeticion, useApp, useCerrarSiDesaparece, useDatos } from '../datos';
import { useNav } from '../App';
import { Boton, Cabecera, Campo, Etiqueta, Fila, MenuMas, Modal, Seccion, Segmentado, Selector, Vacio } from '../ui';
import { ChipFecha, fechaCorta } from './comun';
import { HojaCrubar } from './VistaFamilias';
import { NuevaInscripcion } from './VistaInscripciones';

export const TONO_COBRO: Record<EstadoCobro, 'ok' | 'avis' | 'error' | 'neutro' | 'marca'> = {
  Pagat: 'ok', Exempt: 'ok', Saldat: 'neutro', 'Pagament parciau': 'avis', Pendent: 'avis', Anullat: 'neutro',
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
  | { tipo: 'saldar'; c: Concepto } | { tipo: 'reabrir'; c: Concepto }
  | { tipo: 'anullarPagament'; id: string } | { tipo: 'baixa'; id: string } | { tipo: 'soci' };

/**
 * Ficha de la familia. Con `soloLectura` (una temporada anterior elegida en «Familhes»), se ve todo
 * lo de esa temporada pero sin acciones: lo que cambia es siempre de la temporada activa.
 */
export function FichaAlumno({ alumnoId, volver }: { alumnoId: string; volver: () => void }) {
  const { estado, ahora, hacer, extra } = useDatos();
  const soloLectura = !!extra.soloLectura;
  const a = estado.alumnos.find(x => x.id === alumnoId);
  const [dlg, setDlg] = useState<Dialogo | null>(null);
  const [verAnulados, setVerAnulados] = useState(false);
  const ins = estado.inscripciones.filter(i => i.alumnoId === alumnoId);
  const conceptos = estado.conceptos.filter(c => c.alumnoId === alumnoId && (verAnulados || !c.anulado))
    .sort((x, y) => (x.actividadId === 'member' ? -1 : 0) - (y.actividadId === 'member' ? -1 : 0) || x.etiqueta.localeCompare(y.etiqueta));
  const cobros = estado.cobros.filter(c => c.alumnoId === alumnoId).sort((x, y) => y.fecha.localeCompare(x.fecha));
  const [crubar, setCrubar] = useState(false);
  const [inscriuer, setInscriuer] = useState(false);
  const [editar, setEditar] = useState(false);
  const [editarIns, setEditarIns] = useState<Inscripcion | null>(null);
  const { ir } = useNav();
  const [abierto, setAbierto] = useState<string | null>(null);
  const alternar = (id: string) => setAbierto(x => (x === id ? null : id));
  // Inscripción o cargo abierto que ya no está (eliminado tras refrescar): se cierra.
  useCerrarSiDesaparece(!!abierto, !!abierto && (abierto.startsWith('as-') || estado.inscripciones.some(i => i.id === abierto) || estado.conceptos.some(c => c.id === abierto)), () => setAbierto(null));
  if (!a) return <div className="mx-auto max-w-3xl space-y-3"><Cabecera titulo="Alumne non trobat" volver={{ t: 'Familhes', onClick: volver }} /></div>;
  const r = resumenCobros(estado, a.id);
  // API: la historia se cuenta en toda la base (todas las temporadas); demo: en el estado.
  const h = (extra.historia as ReturnType<typeof historiaAlumno> | undefined) ?? historiaAlumno(estado, a.id);
  const historia = Object.values(h).some(n => n > 0);
  const socio = esSocio(estado, a.id);
  const vencido = deudaVencida(estado, a.id, ahora);
  const desplegable = 'border-t border-linha bg-fons/50 px-4 py-3';
  const asistencia = historialAsistenciaAlumno(estado, a.id);
  const pruebas = pruebasDeAlumno(estado, a.id);

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <Cabecera volver={{ t: 'Familhes', onClick: volver }} titulo={a.nombre}
        sub={<span className="flex flex-wrap items-center gap-2">{a.clase}{a.nivel ? ` · ${a.nivel}` : ''}{a.estado === 'Baixa' && <Etiqueta tono="avis">Baisha escolar</Etiqueta>}{socio && <Etiqueta tono="ok">Sòci</Etiqueta>}{a.archivado && <Etiqueta>Archivat en AEE</Etiqueta>}</span>}
        accion={soloLectura ? undefined : <>
          <Boton variante="secundario" className="px-3" onClick={() => setEditar(true)}><Pencil size={15} aria-hidden /> Editar</Boton>
          <MenuMas opciones={[{ t: 'Istoriau de cambis dera ficha', icono: History, onClick: () => ir('registre', { q: a.nombre }) }]} />
        </>} />
      {soloLectura && (
        <p role="note" className="rounded-2xl border border-linha bg-superficie px-4 py-3 text-sm text-suau" data-testid="sonque-lectura">
          <b className="text-tinta">{estado.temporada.nombre}</b> · temporada barrada, sonque lectura.
        </p>
      )}

      <section aria-label="Saldo" className="flex flex-wrap items-center gap-3 rounded-2xl border border-linha bg-superficie p-4">
        <div className="min-w-0 flex-1">
          <p className={`text-2xl font-bold tracking-tight ${vencido ? '' : 'text-ok'}`}>{vencido ? euros(vencido) : 'Ath dia'}</p>
          <p className="text-sm text-suau">{vencido ? 'de deute vençut · ' : ''}crubat {euros(r.cobrado)} de {euros(r.previsto)}{r.pendiente > vencido ? ` · ${euros(r.pendiente - vencido)} encara non vençuts` : ''}</p>
        </div>
        {r.pendiente > 0 && !a.archivado && !soloLectura && <Boton className="min-h-12 px-5" onClick={() => setCrubar(true)}>Crubar</Boton>}
      </section>

      <Seccion titulo="Inscripcions" n={ins.length}
        accion={!a.archivado && !soloLectura && <Boton variante="fila" className="px-3" onClick={() => setInscriuer(true)}><Plus size={16} aria-hidden /> Inscriuer</Boton>}>
        <ul className="divide-y divide-linha">
          {ins.map(i => (
            <li key={i.id}>
              <Fila onClick={soloLectura ? undefined : () => alternar(i.id)} abierta={soloLectura ? undefined : abierto === i.id} tachado={i.estado !== 'Actiu'} titulo={nombreActividad(estado, i.actividadId)}
                detalle={<><Etiqueta tono={i.estado === 'Actiu' ? 'ok' : 'neutro'}>{ESTADO_ALTA_TXT[i.estado]}</Etiqueta> {i.inicio} → {i.fin} · {i.frecuencia} · {i.exento ? 'exempta' : euros(i.importe)}{i.motivo ? ` · ${i.motivo}` : ''}</>} />
              {abierto === i.id && (
                <div className={`${desplegable} flex flex-wrap gap-2`}>
                  {i.estado === 'Actiu' && <Boton variante="fila" onClick={() => setEditarIns(i)}><Pencil size={15} aria-hidden /> Modificar</Boton>}
                  {i.estado === 'Actiu' && <Boton variante="secundario" onClick={() => setDlg({ tipo: 'baixa', id: i.id })}>Dar de baisha</Boton>}
                  <Boton variante="borrar" onClick={() => hacer({ t: 'eliminarInscripcion', id: i.id }, { ok: 'Inscripcion eliminada.' })}><Trash2 size={15} aria-hidden /> Eliminar</Boton>
                </div>
              )}
            </li>
          ))}
          {!ins.length && <li><Vacio>Sense inscripcions.</Vacio></li>}
        </ul>
      </Seccion>

      {(asistencia.length > 0 || pruebas.length > 0) && (
        <Seccion titulo="Assisténcia e pròves">
          <ul className="divide-y divide-linha">
            {asistencia.map(h => {
              const total = h.presentes + h.ausentes;
              const k = `as-${h.actividadId}`;
              return (
                <li key={k}>
                  <Fila onClick={() => alternar(k)} abierta={abierto === k} titulo={nombreActividad(estado, h.actividadId)}
                    detalle={`${h.presentes} present${h.presentes === 1 ? '' : 's'} · ${h.ausentes} absent${h.ausentes === 1 ? '' : 's'} · darrèra ${fechaCorta(h.ultimas[0].fecha)}`}
                    derecha={<b className="text-sm">{total ? `${Math.round((h.presentes / total) * 100)} %` : '—'}</b>} />
                  {abierto === k && (
                    <ul aria-label={`Darrères sessions de ${nombreActividad(estado, h.actividadId)}`} className={`${desplegable} flex flex-wrap gap-1.5`}>
                      {h.ultimas.map(u => (
                        <li key={u.sesionId}><Etiqueta tono={u.estado === 'PRESENT' ? 'ok' : 'error'}>{fechaCorta(u.fecha)} · {u.estado === 'PRESENT' ? 'Present' : 'Absent'}</Etiqueta></li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
            {pruebas.map(p => (
              <li key={p.id}>
                <Fila ancla={<ChipFecha fecha={p.fecha} />} titulo={`A pròva · ${nombreActividad(estado, p.actividadId)}`}
                  detalle={{ Pendent: 'Pendenta de respòsta', Revisat: 'Revisada', Inscrit: 'Inscrit dempús dera pròva', Descartat: 'Descartada', Anullada: 'Anullada' }[p.estado]}
                  derecha={<Etiqueta tono={p.estado === 'Inscrit' ? 'ok' : p.estado === 'Pendent' ? 'avis' : 'neutro'}>{p.estado}</Etiqueta>} />
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      <Seccion titulo="Crubaments" n={conceptos.filter(c => !c.anulado).length}
        accion={<label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-5 accent-[var(--color-bosc)]" checked={verAnulados} onChange={e => setVerAnulados(e.target.checked)} /> Veir anullats</label>}>
        <ul className="divide-y divide-linha">
          {conceptos.map(c => {
            const sal = saldoConcepto(estado, c);
            return (
              <li key={c.id}>
                <Fila onClick={c.anulado || soloLectura ? undefined : () => alternar(c.id)} abierta={c.anulado || soloLectura ? undefined : abierto === c.id} tachado={c.anulado} titulo={c.etiqueta}
                  detalle={<><Etiqueta tono={TONO_COBRO[sal.estado]}>{sal.estado}</Etiqueta> {euros(c.importe)}{c.importe !== c.original ? ` (estandard ${euros(c.original)})` : ''} · pagat {euros(sal.pagado)}{c.motivo ? ` · ${c.motivo}` : ''}{sal.estado === 'Saldat' && c.motivoSaldat ? ` · saldat: ${c.motivoSaldat}` : ''}</>} />
                {abierto === c.id && !c.anulado && !soloLectura && (
                  <div className={`${desplegable} flex flex-wrap gap-2`}>
                    {sal.pendiente > 0 && <Boton variante="fila" onClick={() => setDlg({ tipo: 'pagar', c })}>Crubar {euros(sal.pendiente)}</Boton>}
                    {sal.estado !== 'Saldat' && <Boton variante="secundario" onClick={() => setDlg({ tipo: 'adaptar', c })}>Adaptar</Boton>}
                    {sal.pendiente > 0 && sal.pagado > 0 && <Boton variante="secundario" onClick={() => setDlg({ tipo: 'saldar', c })}>Deishar saldat</Boton>}
                    {sal.estado === 'Saldat' && <Boton variante="secundario" onClick={() => setDlg({ tipo: 'reabrir', c })}>Tornar a dubrir</Boton>}
                    {sal.pagado === 0 && <Boton variante="borrar" onClick={() => setDlg({ tipo: 'anullarConcepte', c })}><Trash2 size={15} aria-hidden /> Anullar</Boton>}
                    {sal.pendiente > 0 && sal.pagado === 0 && <Boton variante="secundario" onClick={() => setDlg({ tipo: 'saldar', c })}>Deishar saldat</Boton>}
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
              {!c.anulado && !soloLectura && <Boton variante="secundario" className="shrink-0 px-3" onClick={() => setDlg({ tipo: 'anullarPagament', id: c.id })}>Anullar</Boton>}
            </li>
          ))}
          {!cobros.length && <li><Vacio>Sense pagaments.</Vacio></li>}
        </ul>
      </Seccion>

      {!soloLectura && <Seccion titulo="Sòci e gestion">
        <ul className="divide-y divide-linha">
          <li>
            {socio
              ? <Fila onClick={() => hacer({ t: 'socio', alumnoId: a.id, socio: false }, { ok: 'Baisha de sòci.' })} titulo="Dar de baisha coma sòci" detalle="Anulle era quòta pendenta (se non i a pagaments)." />
              : <Fila onClick={() => setDlg({ tipo: 'soci' })} titulo="Dar d’alta coma sòci" detalle={`Quòta dera temporada: ${euros(estado.temporada.config.cuotaSocio)}`} />}
          </li>
          <li>
            <Fila onClick={() => hacer({ t: 'archivar', id: a.id, archivar: !a.archivado }, { ok: a.archivado ? 'Alumne restablit.' : 'Alumne archivat: er istoriau se consèrve.' })}
              titulo={a.archivado ? 'Restablir' : 'Archivar'}
              detalle={historia ? `Damb istoriau (${h.inscripciones} inscripcions, ${h.cobros} pagaments, ${h.asistencias} assisténcies) non se pòt eliminar: sonque archivar (s’amague e non se pòt inscriuer).` : undefined} />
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
      </Seccion>}

      {crubar && <HojaCrubar alumnoId={a.id} cerrar={() => setCrubar(false)} />}
      {inscriuer && <NuevaInscripcion alumnoId={a.id} titulo={`Inscriuer · ${a.nombre}`} cerrar={() => setInscriuer(false)} />}
      {dlg && <DialogoFicha dlg={dlg} alumnoId={a.id} hoy={ahora.fecha} cerrar={() => setDlg(null)} />}
      {editar && <EditarAlumno a={a} cerrar={() => setEditar(false)} />}
      {editarIns && <EditarInscripcion ins={editarIns} cerrar={() => setEditarIns(null)} />}
    </div>
  );
}

/** Corregir la ficha: nombre, grupo, curso y estado escolar (único por nombre + grupo; queda en el registro). */
function EditarAlumno({ a, cerrar }: { a: Alumno; cerrar: () => void }) {
  const { hacer } = useDatos();
  const [f, setF] = useState({ nombre: a.nombre, clase: a.clase, nivel: a.nivel, estado: a.estado });
  const [enviando, setEnviando] = useState(false);
  const niveles = NIVELES.includes(f.nivel) || !f.nivel ? NIVELES : [f.nivel, ...NIVELES];
  const cambiado = f.nombre !== a.nombre || f.clase !== a.clase || f.nivel !== a.nivel || f.estado !== a.estado;
  const guardar = async () => {
    setEnviando(true);
    const r = await hacer({ t: 'editarAlumno', id: a.id, datos: f }, { ok: 'Ficha sauvada.' });
    setEnviando(false);
    if (r) cerrar();
  };
  return (
    <Modal titulo="Editar ficha" onCerrar={cerrar} pie={<Boton disabled={!cambiado || enviando || !f.nombre.trim() || !f.clase.trim()} onClick={() => void guardar()}>{enviando ? 'Sauvant…' : 'Sauvar'}</Boton>}>
      <div className="grid gap-3">
        <Campo etiqueta="Nòm complèt" value={f.nombre} onChange={e => setF({ ...f, nombre: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <Campo etiqueta="Grop" placeholder="3au A" value={f.clase} onChange={e => setF({ ...f, clase: e.target.value })} />
          <Selector etiqueta="Cors" valor={f.nivel} onCambio={v => setF({ ...f, nivel: v })} opciones={[{ v: '', t: '—' }, ...niveles.map(v => ({ v, t: v }))]} />
        </div>
        <Segmentado etiqueta="Estat escolar" valor={f.estado} onCambio={v => setF({ ...f, estado: v })} opciones={[{ v: 'Actiu', t: 'Actiu' }, { v: 'Baixa', t: 'Baisha' }]} />
        <p className="text-xs text-suau">Nòm e grop identifiquen er alumne: non pòden coïncidir damb es d’un aute. Eth cambi (abans e dempús) quede en registre de cambis.</p>
      </div>
    </Modal>
  );
}

const FREC_TXT: Record<Frecuencia, string> = { Mensuau: 'Per mes', Annau: 'Per cors', Pack: 'Pack' };

/**
 * Modificar una inscripción (fechas, periodicidad, tarifa, exención) con la previsión de los cargos:
 * los pagados no se tocan; los que salen de las fechas se anulan; los que faltan se crean; los sin
 * pagar desde este mes toman el importe nuevo. Misma regla en la pantalla y en el servidor.
 */
function EditarInscripcion({ ins, cerrar }: { ins: Inscripcion; cerrar: () => void }) {
  const { estado, ahora, hacer } = useDatos();
  const [f, setF] = useState({ inicio: ins.inicio, fin: ins.fin, frecuencia: ins.frecuencia, importe: ins.exento ? '' : centimosATexto(ins.importe), tocado: false, exento: ins.exento, motivo: ins.motivo });
  const [enviando, setEnviando] = useState(false);
  const frecs = [...new Set([...frecuenciasDisponibles(estado, ins.actividadId), ins.frecuencia])];
  const estandar = tarifaDe(estado, ins.actividadId, f.frecuencia);
  // Sin tocar el importe, al cambiar de periodicidad se propone la tarifa estándar de la nueva.
  const texto = f.tocado || f.frecuencia === ins.frecuencia ? f.importe : centimosATexto(estandar ?? ins.importe);
  const importe = f.exento ? 0 : aCentimos(texto);
  const d = { inicio: f.inicio, fin: f.fin, frecuencia: f.frecuencia, importe: importe ?? undefined, exento: f.exento, motivo: f.motivo };
  const pre = importe === null ? { ok: false as const, mensaje: 'Impòrt non valid.' } : preverEdicionInscripcion(estado, ins.id, d, ahora);
  const cambios = pre.ok ? pre.plan.crear.length + pre.plan.actualizar.length + pre.plan.anular.length : 0;
  const cambiaIns = f.inicio !== ins.inicio || f.fin !== ins.fin || f.frecuencia !== ins.frecuencia || importe !== (ins.exento ? 0 : ins.importe) || f.exento !== ins.exento || f.motivo.trim() !== ins.motivo;
  const guardar = async () => {
    setEnviando(true);
    const r = await hacer({ t: 'editarInscripcion', id: ins.id, datos: d });
    setEnviando(false);
    if (r) cerrar();
  };
  const linea = (c: CambioCargo, tipo: 'nau' | 'cambi' | 'anullat' | 'pagat' | 'passat') => (
    <li key={`${tipo}-${c.periodo}-${c.conceptoId ?? ''}`} className="flex min-h-10 items-center gap-2 px-3 py-1.5 text-sm">
      <span className={`min-w-0 flex-1 ${tipo === 'anullat' ? 'text-suau line-through' : ''}`}>{c.etiqueta}</span>
      <span className="shrink-0 text-xs text-suau">{tipo === 'nau' ? 'nau' : tipo === 'anullat' ? 'anullat' : tipo === 'pagat' ? `pagat ${euros(c.pagado)} · non se tòque` : tipo === 'passat' ? 'passat · se consèrve' : euros(c.antes)}</span>
      {(tipo === 'nau' || tipo === 'cambi') && <b className="shrink-0">{tipo === 'cambi' ? '→ ' : ''}{euros(c.despues)}</b>}
    </li>
  );
  return (
    <Modal titulo={`Modificar · ${nombreActividad(estado, ins.actividadId)}`} onCerrar={cerrar} completo
      pie={<Boton disabled={!pre.ok || (!cambios && !cambiaIns) || enviando} onClick={() => void guardar()}>{enviando ? 'Sauvant…' : 'Sauvar cambis'}</Boton>}>
      <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-2">
          <Campo etiqueta="Alta" type="date" value={f.inicio} onChange={e => setF({ ...f, inicio: e.target.value })} />
          <Campo etiqueta="Baisha" type="date" value={f.fin} onChange={e => setF({ ...f, fin: e.target.value })} />
        </div>
        {frecs.length > 1
          ? <Segmentado etiqueta="Periodicitat" valor={f.frecuencia} onCambio={v => setF({ ...f, frecuencia: v })} opciones={frecs.map(x => ({ v: x, t: FREC_TXT[x], sub: euros(tarifaDe(estado, ins.actividadId, x)) }))} />
          : <p className="rounded-xl bg-fons px-3 py-2 text-sm">{FREC_TXT[f.frecuencia]} · estandard {euros(estandar)}</p>}
        <div className="grid grid-cols-[1fr_auto] items-end gap-3">
          <Campo etiqueta={`Tarifa (€${f.frecuencia === 'Mensuau' ? ' per mes' : ''})`} inputMode="decimal" disabled={f.exento} value={f.exento ? '' : texto}
            onChange={e => setF({ ...f, importe: e.target.value, tocado: true })} />
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-5 accent-[var(--color-bosc)]" checked={f.exento} onChange={e => setF({ ...f, exento: e.target.checked })} /> Exempta</label>
        </div>
        <Campo etiqueta="Motiu (obligatòri se exempta o tarifa adaptada)" value={f.motivo} onChange={e => setF({ ...f, motivo: e.target.value })} />
        <section aria-label="Prevision des crubaments" data-testid="previsio-inscripcio" className="space-y-2">
          <h3 className="rotul-seccio">Çò que cambiarà enes crubaments</h3>
          {!pre.ok ? <p role="alert" className="rounded-xl bg-error-suau px-3 py-2 text-sm font-semibold text-error">{pre.mensaje}</p> : (
            <>
              <p className="rounded-xl bg-bosc-suau px-3 py-2 text-sm text-bosc">
                {cambios ? <><b>{pre.plan.crear.length}</b> nau(s) · <b>{pre.plan.actualizar.length}</b> actualizat(s) · <b>{pre.plan.anular.length}</b> anullat(s)</> : 'Cap crubament cambie.'}
                {pre.plan.sinCambio ? ` · ${pre.plan.sinCambio} sense cambi` : ''}
              </p>
              {(cambios > 0 || pre.plan.pagadosIntactos.length > 0 || pre.plan.pasadosIntactos.length > 0) && (
                <ul className="divide-y divide-linha rounded-xl border border-linha bg-superficie">
                  {pre.plan.crear.map(c => linea(c, 'nau'))}
                  {pre.plan.actualizar.map(c => linea(c, 'cambi'))}
                  {pre.plan.anular.map(c => linea(c, 'anullat'))}
                  {pre.plan.pagadosIntactos.map(c => linea(c, 'pagat'))}
                  {pre.plan.pasadosIntactos.map(c => linea(c, 'passat'))}
                </ul>
              )}
              {pre.plan.avisos.map(x => <p key={x} className="rounded-xl bg-avis-suau px-3 py-2 text-xs text-avis">{x}</p>)}
            </>
          )}
        </section>
      </div>
    </Modal>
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
    if (dlg.tipo === 'saldar' || dlg.tipo === 'reabrir') {
      if (motivo.trim().length < 3) return avisar('error', 'Cau indicar eth motiu.');
      return fin(hacer({ t: 'saldar', id: dlg.c.id, saldat: dlg.tipo === 'saldar', motivo }));
    }
    if (dlg.tipo === 'anullarPagament') return fin(hacer({ t: 'anularCobros', ids: [dlg.id], motivo }, { texto: 'Movement anullat.' }));
    if (dlg.tipo === 'baixa') return fin(hacer({ t: 'baixa', id: dlg.id, fecha, motivo }));
    return fin(hacer({ t: 'socio', alumnoId, socio: true, importe: c ?? undefined, exento, motivo }, { ok: 'Alta de sòci: quòta creada.' }));
  };
  const destructiva = dlg.tipo === 'anullarConcepte' || dlg.tipo === 'anullarPagament';
  const titulo = {
    pagar: 'Enregistrar crubament', adaptar: 'Tarifa adaptada o exempcion', anullarConcepte: 'Anullar crubament', anullarPagament: 'Anullar movement',
    baixa: 'Baisha dera inscripcion', soci: 'Alta de sòci', saldar: 'Deishar saldat', reabrir: 'Tornar a dubrir eth crubament',
  }[dlg.tipo];
  const sal = 'c' in dlg ? saldoConcepto(estado, dlg.c) : null;
  return (
    <Modal titulo={titulo} onCerrar={cerrar}
      pie={<Boton variante={destructiva ? 'peligro' : 'primario'} disabled={enviando} onClick={() => void confirmar()}>{enviando ? 'Sauvant…' : 'Confirmar'}</Boton>}>
      {'c' in dlg && <p className="mb-3 text-sm text-suau">{dlg.c.etiqueta}{dlg.tipo === 'pagar' ? ` · pendent ${euros(pendiente)}` : ''}</p>}
      {dlg.tipo === 'saldar' && sal && (
        <p className="mb-3 rounded-xl bg-fons px-3 py-2 text-sm" data-testid="previsio-saldar">
          Pagat <b>{euros(sal.pagado)}</b> de {euros(dlg.c.importe)}. Se dèishe de crubar <b>{euros(sal.pendiente)}</b> e non comptarà coma deute.
          Es pagaments se consèrven. Se pòt tornar a dubrir.
        </p>
      )}
      {dlg.tipo === 'reabrir' && sal && (
        <p className="mb-3 rounded-xl bg-fons px-3 py-2 text-sm">
          Saldat{dlg.c.motivoSaldat ? ` («${dlg.c.motivoSaldat}»)` : ''}. En tornar-lo a dubrir, tornarà a auer un deute de <b>{euros(Math.max(0, dlg.c.importe - sal.pagado))}</b>.
        </p>
      )}
      <div className="grid gap-3">
        {(dlg.tipo === 'pagar' || dlg.tipo === 'adaptar' || dlg.tipo === 'soci') && !exento && <Campo etiqueta="Impòrt (€)" inputMode="decimal" value={importe} onChange={e => setImporte(e.target.value)} />}
        {(dlg.tipo === 'pagar' || dlg.tipo === 'baixa') && <Campo etiqueta="Data" type="date" value={fecha} onChange={e => setFecha(e.target.value)} />}
        {dlg.tipo === 'pagar' && <Selector etiqueta="Metòde" valor={metodo} onCambio={setMetodo} opciones={(['Efectiu', 'Transferéncia', 'D’auti'] as const).map(v => ({ v, t: v }))} />}
        {(dlg.tipo === 'adaptar' || dlg.tipo === 'soci') && (
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold"><input type="checkbox" className="size-5 accent-[var(--color-bosc)]" checked={exento} onChange={e => setExento(e.target.checked)} /> Exempt</label>
        )}
        {dlg.tipo !== 'pagar' && <Campo etiqueta={dlg.tipo === 'soci' ? 'Motiu (obligatòri se exempt o quòta adaptada)' : dlg.tipo === 'saldar' || dlg.tipo === 'reabrir' ? 'Motiu (obligatòri)' : 'Motiu'} value={motivo} onChange={e => setMotivo(e.target.value)} />}
      </div>
    </Modal>
  );
}
