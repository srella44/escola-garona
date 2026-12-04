import { useState } from 'react';
import { Copy, Download, Plus } from 'lucide-react';
import {
  DIAS_CORTOS, FRANJA_TXT, MAX_DESCRIPCION, TIPO_TARIFA_TXT, aCentimos, candidatosSubstitucion, centimosATexto, euros,
  horarioVigente, horasTxt, minutosEntre, nombreCopia, nombreMonitor, type Actividad, type Franja,
  type TipoTarifa, type DatosActividad,
} from '@garona/reglas-aee';
import { ConPantalla, useCerrarSiDesaparece, useDatos } from '../datos';
import { fuente } from '../fuente';
import { Boton, Cabecera, Campo, Etiqueta, Fila, Lista, MenuMas, Modal, Segmentado, Selector } from '../ui';

export function VistaActividades() {
  return <ConPantalla p={{ p: 'activitats' }}><VistaActividadesIn /></ConPantalla>;
}

/**
 * Actividades: una fila por actividad (días, hora y monitores); al tocarla se despliega debajo el
 * detalle (grupo, tarifa, plazas con sus fechas) y sus tres acciones. Nada de tarjetas con botones.
 */
function VistaActividadesIn() {
  const { estado, ahora } = useDatos();
  const [filtro, setFiltro] = useState<'Activa' | 'toti'>('Activa');
  const [abierta, setAbierta] = useState<string | null>(null);
  const [editar, setEditar] = useState<Actividad | 'naua' | null>(null);
  const [horario, setHorario] = useState<Actividad | null>(null);
  const [asignar, setAsignar] = useState<Actividad | null>(null);
  const [duplicar, setDuplicar] = useState<Actividad | null>(null);
  const lista = estado.actividades.filter(a => filtro === 'toti' || a.estado === 'Activa');
  useCerrarSiDesaparece(!!abierta, estado.actividades.some(a => a.id === abierta), () => setAbierta(null));
  const nActivas = estado.actividades.filter(a => a.estado === 'Activa').length;
  // Las actividades del pack (p. ex. «Pack complèt de psicomotricitat»), plegadas en una fila por defecto;
  // se abre sola si la actividad abierta es del pack.
  const packIds = new Set(estado.temporada.config.packIncluye);
  const enPack = lista.filter(a => packIds.has(a.id));
  const [packToque, setPackAbierto] = useState<boolean | null>(null);
  const packAb = packToque ?? (!!abierta && packIds.has(abierta));
  const filaActividad = (a: Actividad) => {
    const h = horarioVigente(a, ahora.fecha);
    const asig = estado.asignaciones.filter(x => x.actividadId === a.id).sort((x, y) => x.plaza - y.plaza || x.desde.localeCompare(y.desde));
    const vigentes = asig.filter(x => !x.hasta || x.hasta >= ahora.fecha);
    const ab = abierta === a.id;
    const sinTarifa = a.tipoTarifa !== 'monitor' && a.tarifa === null;
    return (
      <li key={a.id}>
        <Fila onClick={() => setAbierta(ab ? null : a.id)} abierta={ab} titulo={a.nombre}
          detalle={`${h ? `${h.dias.map(d => DIAS_CORTOS[d]).join(', ')} · ${h.inicio}–${h.fin}` : 'Sense orari'} · ${vigentes.length ? vigentes.map(x => nombreMonitor(estado, x.monitorId)).join(', ') : 'sense monitor'}`}
          derecha={a.estado !== 'Activa' ? <Etiqueta>{a.estado}</Etiqueta>
            : !vigentes.length ? <Etiqueta tono="avis">Sense monitor</Etiqueta>
              : sinTarifa ? <Etiqueta tono="avis">Sense tarifa</Etiqueta> : undefined} />
        {ab && (
          <div role="region" aria-label={a.nombre} className="space-y-3 border-t border-linha bg-fons/50 px-4 py-3 text-sm">
            {a.descripcion && <p className="whitespace-pre-line text-tinta" data-testid={`descripcio-${a.id}`}>{a.descripcion}</p>}
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
              <dt className="text-suau">Grop</dt><dd>{a.grupo} · {FRANJA_TXT[a.franja]}</dd>
              {h && <><dt className="text-suau">Orari</dt><dd>{h.dias.map(d => DIAS_CORTOS[d]).join(', ')} · {h.inicio}–{h.fin} · {horasTxt(minutosEntre(h.inicio, h.fin))}</dd></>}
              <dt className="text-suau">Tarifa</dt>
              <dd>{TIPO_TARIFA_TXT[a.tipoTarifa]}{a.tipoTarifa !== 'monitor' && <> · {a.tarifa === null ? <Etiqueta tono="avis">Pendent</Etiqueta> : `${euros(a.tarifa)}${a.tipoTarifa === 'activitat' ? '/h' : ' per classa'}`}</>}</dd>
              {asig.map(x => (
                <div key={x.id} className="contents">
                  <dt className="text-suau">Plaça {x.plaza}</dt>
                  <dd className={x.hasta && x.hasta < ahora.fecha ? 'text-suau' : ''}>
                    <b>{nombreMonitor(estado, x.monitorId)}</b> · des de {x.desde}{x.hasta ? ` enquia ${x.hasta}` : ''}
                    {x.hasta && x.hasta < ahora.fecha && <> <Etiqueta>Finalizada</Etiqueta></>}
                  </dd>
                </div>
              ))}
            </dl>
            {!asig.length && <p><Etiqueta tono="avis">Pendent d’assignar</Etiqueta></p>}
            {a.horarios.length > 1 && <p className="text-xs text-suau">Orari istoric: {a.horarios.map(x => `des de ${x.desde}: ${x.inicio}–${x.fin}`).join(' · ')}</p>}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Boton variante="secundario" className="px-2" onClick={() => setEditar(a)}>Editar</Boton>
              <Boton variante="secundario" className="px-2" onClick={() => setHorario(a)}>Orari</Boton>
              <Boton variante="secundario" className="px-2" onClick={() => setAsignar(a)}>Monitors</Boton>
              <Boton variante="secundario" className="px-2" onClick={() => setDuplicar(a)}><Copy size={15} aria-hidden /> Duplicar</Boton>
            </div>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <Cabecera titulo="Activitats" accion={<>
        <Boton className="px-3" onClick={() => setEditar('naua')}><Plus size={16} aria-hidden /> Activitat</Boton>
        <MenuMas opciones={[{ t: 'Exportar CSV', icono: Download, onClick: () => void fuente.exportar('activitats') }]} />
      </>} />
      <Segmentado etiqueta="Estat" ocultarEtiqueta valor={filtro} onCambio={setFiltro}
        opciones={[{ v: 'Activa', t: 'Actives', sub: String(nActivas) }, { v: 'toti', t: 'Totes', sub: String(estado.actividades.length) }]} />
      <Lista>
        {lista.map(a => {
          if (!packIds.has(a.id)) return filaActividad(a);
          // Las actividades del pack van juntas en UNA fila plegable, donde salía la primera.
          if (a.id !== enPack[0]?.id) return null;
          return (
            <li key="pack" data-testid="pack-activitats-lista">
              <Fila onClick={() => setPackAbierto(!packAb)} abierta={packAb} titulo={estado.temporada.config.etiquetaPack}
                detalle={`Pack · ${enPack.length} ${enPack.length === 1 ? 'activitat' : 'activitats'}`} />
              {packAb && (
                <ul aria-label={`Activitats deth pack · ${enPack.length}`} className="divide-y divide-linha border-t border-linha border-l-4 border-l-bosc/30">
                  {enPack.map(filaActividad)}
                </ul>
              )}
            </li>
          );
        })}
      </Lista>
      {editar && <EditarActividad a={editar === 'naua' ? null : editar} cerrar={() => setEditar(null)} />}
      {horario && <CambiarHorario a={horario} cerrar={() => setHorario(null)} />}
      {asignar && <Asignaciones a={asignar} cerrar={() => setAsignar(null)} />}
      {duplicar && <DuplicarActividad a={duplicar} cerrar={() => setDuplicar(null)} abrir={id => { setDuplicar(null); setFiltro('toti'); setAbierta(id); }} />}
    </div>
  );
}

/** «Duplicar»: misma actividad (datos, descripción y horario vigente) sin monitores; se le pone nombre antes. */
function DuplicarActividad({ a, cerrar, abrir }: { a: Actividad; cerrar: () => void; abrir: (id: string) => void }) {
  const { estado, ahora, hacer } = useDatos();
  const [nombre, setNombre] = useState(() => nombreCopia(estado, a.nombre));
  const [enviando, setEnviando] = useState(false);
  const h = horarioVigente(a, ahora.fecha) ?? a.horarios.at(-1);
  const crear = async () => {
    setEnviando(true);
    const r = await hacer({ t: 'duplicarActividad', id: a.id, nombre });
    setEnviando(false);
    const nueva = r?.datos.actividad as { id?: string } | undefined;
    if (r) { if (nueva?.id) abrir(nueva.id); else cerrar(); }
  };
  return (
    <Modal titulo={`Duplicar · ${a.nombre}`} onCerrar={cerrar} pie={<Boton disabled={!nombre.trim() || enviando} onClick={() => void crear()}>{enviando ? 'Sauvant…' : 'Duplicar'}</Boton>}>
      <div className="grid gap-3">
        <Campo etiqueta="Nòm dera activitat naua" value={nombre} onChange={e => setNombre(e.target.value)} />
        <ul className="space-y-1 rounded-xl bg-fons px-3 py-2 text-sm">
          <li>Se còpien: grop, franja, tarifa{a.descripcion ? ', descripcion' : ''} e er orari{h ? ` (${h.dias.map(d => DIAS_CORTOS[d]).join(', ')} · ${h.inicio}–${h.fin})` : ''}.</li>
          <li><b>Sense monitors</b>: non aurà sessions enquia que n’assignes un.</li>
        </ul>
      </div>
    </Modal>
  );
}

function EditarActividad({ a, cerrar }: { a: Actividad | null; cerrar: () => void }) {
  const { estado, hacer, avisar } = useDatos();
  const [f, setF] = useState({
    nombre: a?.nombre ?? '', grupo: a?.grupo ?? '', franja: a?.franja ?? 'Primària' as Franja, estado: a?.estado ?? 'Activa' as Actividad['estado'],
    tipoTarifa: a?.tipoTarifa ?? 'monitor' as TipoTarifa, tarifa: centimosATexto(a?.tarifa ?? null), inicio: a?.inicio ?? '', fin: a?.fin ?? '',
    dias: [1] as number[], hInicio: '16:30', hFin: '17:30', descripcion: a?.descripcion ?? '',
  });
  const guardar = () => {
    const tarifa = f.tarifa.trim() ? aCentimos(f.tarifa) : null;
    if (f.tarifa.trim() && tarifa === null) return avisar('error', 'Tarifa non valida.');
    const d: DatosActividad = {
      id: a?.id, nombre: f.nombre, grupo: f.grupo, franja: f.franja, estado: f.estado, tipoTarifa: f.tipoTarifa,
      tarifa: f.tipoTarifa === 'monitor' ? null : tarifa, inicio: f.inicio || null, fin: f.fin || null,
      horario: a ? undefined : { desde: estado.temporada.inicio, dias: f.dias, inicio: f.hInicio, fin: f.hFin }, descripcion: f.descripcion,
    };
    void hacer({ t: 'guardarActividad', datos: d }, { ok: a ? 'Activitat sauvada.' : 'Activitat creada.' }).then(r => { if (r) cerrar(); });
  };
  return (
    <Modal titulo={a ? `Editar · ${a.nombre}` : 'Activitat naua'} onCerrar={cerrar} pie={<Boton onClick={guardar}>Sauvar</Boton>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Nòm" value={f.nombre} onChange={e => setF({ ...f, nombre: e.target.value })} />
        <Campo etiqueta="Grop" value={f.grupo} onChange={e => setF({ ...f, grupo: e.target.value })} />
        <Selector etiqueta="Franja" valor={f.franja} onCambio={v => setF({ ...f, franja: v })} opciones={(['Infantila', 'Primària', 'Tarde'] as const).map(v => ({ v, t: FRANJA_TXT[v] }))} />
        <Selector etiqueta="Estat" valor={f.estado} onCambio={v => setF({ ...f, estado: v })} opciones={(['Activa', 'Inactiva', 'Arxivada'] as const).map(v => ({ v, t: v }))} />
        <Selector etiqueta="Tipe de tarifa" valor={f.tipoTarifa} onCambio={v => setF({ ...f, tipoTarifa: v })} opciones={(Object.keys(TIPO_TARIFA_TXT) as TipoTarifa[]).map(v => ({ v, t: TIPO_TARIFA_TXT[v] }))} />
        {f.tipoTarifa !== 'monitor' && <Campo etiqueta={f.tipoTarifa === 'activitat' ? 'Tarifa (€/ora)' : 'Impòrt per classa (€)'} inputMode="decimal" value={f.tarifa} onChange={e => setF({ ...f, tarifa: e.target.value })} />}
        <Campo etiqueta="Data d’inici (opcionau)" type="date" value={f.inicio} onChange={e => setF({ ...f, inicio: e.target.value })} />
        <Campo etiqueta="Data de fin (opcionau)" type="date" value={f.fin} onChange={e => setF({ ...f, fin: e.target.value })} />
        <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-suau sm:col-span-2">
          Descripcion (opcionau)
          <textarea rows={3} maxLength={MAX_DESCRIPCION} value={f.descripcion} onChange={e => setF({ ...f, descripcion: e.target.value })}
            className="min-h-11 min-w-0 rounded-xl border border-linha bg-superficie px-3 py-2 text-base font-medium text-tinta outline-none focus:border-tinta sm:text-sm" />
          <span className="text-right font-normal">{f.descripcion.length}/{MAX_DESCRIPCION}</span>
        </label>
      </div>
      {!a && <DiasHoras dias={f.dias} inicio={f.hInicio} fin={f.hFin} cambio={(dias, hInicio, hFin) => setF({ ...f, dias, hInicio, hFin })} />}
      {a && <p className="mt-3 text-xs text-suau">Er orari se cambie damb «Orari» e ua data d’efècte.</p>}
    </Modal>
  );
}

function DiasHoras({ dias, inicio, fin, cambio }: { dias: number[]; inicio: string; fin: string; cambio: (d: number[], i: string, f: string) => void }) {
  return (
    <div className="mt-3 space-y-3">
      <div>
        <p className="mb-1 text-xs font-semibold text-suau">Dies</p>
        <div className="flex flex-wrap gap-1.5">
          {[1, 2, 3, 4, 5].map(d => (
            <button key={d} type="button" aria-pressed={dias.includes(d)} onClick={() => cambio(dias.includes(d) ? dias.filter(x => x !== d) : [...dias, d].sort(), inicio, fin)}
              className={`min-h-11 min-w-12 rounded-xl border text-sm font-bold ${dias.includes(d) ? 'border-bosc bg-bosc text-white' : 'border-linha bg-superficie text-tinta hover:bg-fons'}`}>{DIAS_CORTOS[d]}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Campo etiqueta="Inici" type="time" value={inicio} onChange={e => cambio(dias, e.target.value, fin)} />
        <Campo etiqueta="Fin" type="time" value={fin} onChange={e => cambio(dias, inicio, e.target.value)} />
      </div>
    </div>
  );
}

function CambiarHorario({ a, cerrar }: { a: Actividad; cerrar: () => void }) {
  const { ahora, hacer } = useDatos();
  const h = horarioVigente(a, ahora.fecha) ?? a.horarios.at(-1) ?? { dias: [1], inicio: '16:30', fin: '17:30', desde: ahora.fecha };
  const [f, setF] = useState({ desde: ahora.fecha, dias: h.dias, inicio: h.inicio, fin: h.fin });
  return (
    <Modal titulo={`Cambiar orari · ${a.nombre}`} onCerrar={cerrar}
      pie={<Boton onClick={() => hacer({ t: 'horario', id: a.id, ...f }, { ok: 'Orari cambiat.' }).then(r => { if (r) cerrar(); })}>Sauvar orari</Boton>}>
      <p className="text-sm text-suau">Era session se identifique per activitat, data e plaça, non pera ora. Es sessions intactes des mesi dubèrts s’actualizen sense duplicar-se; es des mesi barradi non se tòquen.</p>
      <Campo className="mt-3" etiqueta="A partir deth dia" type="date" value={f.desde} onChange={e => setF({ ...f, desde: e.target.value })} />
      <DiasHoras dias={f.dias} inicio={f.inicio} fin={f.fin} cambio={(dias, inicio, fin) => setF({ ...f, dias, inicio, fin })} />
    </Modal>
  );
}

function Asignaciones({ a, cerrar }: { a: Actividad; cerrar: () => void }) {
  const { estado, ahora, hacer } = useDatos();
  const asig = estado.asignaciones.filter(x => x.actividadId === a.id);
  const [f, setF] = useState({ monitorId: '', plaza: '1', desde: ahora.fecha, hasta: '' });
  const [fin, setFin] = useState<Record<string, string>>({});
  return (
    <Modal titulo={`Monitors · ${a.nombre}`} onCerrar={cerrar}
      pie={<Boton disabled={!f.monitorId}
        onClick={() => hacer({ t: 'asignar', datos: { actividadId: a.id, monitorId: f.monitorId, plaza: Number(f.plaza), desde: f.desde, hasta: f.hasta || null } }, { ok: 'Monitor assignat.' })}>
        Assignar
      </Boton>}>
      <p className="mb-3 text-sm text-suau">Cada plaça a un monitor titular damb dates de vigéncia. Damb dues places, cada monitor s’encuede des sues sessions.</p>
      <ul className="divide-y divide-linha rounded-2xl border border-linha">
        {asig.map(x => (
          <li key={x.id} className="px-4 py-2.5 text-sm">
            <p className="font-semibold">Plaça {x.plaza}: {nombreMonitor(estado, x.monitorId)}</p>
            <p className="text-xs text-suau">des de {x.desde}{x.hasta ? ` enquia ${x.hasta}` : ' · sense fin'}</p>
            {!x.hasta && (
              <div className="mt-2 flex items-end gap-2">
                <Campo className="flex-1" etiqueta="Finalizar eth dia" type="date" value={fin[x.id] ?? ''} onChange={e => setFin({ ...fin, [x.id]: e.target.value })} />
                <Boton variante="secundario" disabled={!fin[x.id]} onClick={() => hacer({ t: 'finalizarAsignacion', id: x.id, fins: fin[x.id] }, { ok: 'Assignacion finalizada.' })}>Finalizar</Boton>
              </div>
            )}
          </li>
        ))}
      </ul>
      <h3 className="rotul-seccio mb-2 mt-5">Assignar monitor</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        <Selector etiqueta="Monitor" valor={f.monitorId} onCambio={v => setF({ ...f, monitorId: v })} opciones={[{ v: '', t: 'Tria…' }, ...candidatosSubstitucion(estado, '').map(m => ({ v: m.id, t: m.nombre }))]} />
        <Selector etiqueta="Plaça" valor={f.plaza} onCambio={v => setF({ ...f, plaza: v })} opciones={['1', '2', '3'].map(v => ({ v, t: `Plaça ${v}` }))} />
        <Campo etiqueta="Des de" type="date" value={f.desde} onChange={e => setF({ ...f, desde: e.target.value })} />
        <Campo etiqueta="Enquia (opcionau)" type="date" value={f.hasta} onChange={e => setF({ ...f, hasta: e.target.value })} />
      </div>
    </Modal>
  );
}
