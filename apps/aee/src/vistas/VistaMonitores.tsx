import { useState } from 'react';
import { Copy, Download, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import {
  aCentimos, accesoPendiente, centimosATexto, enmascararIban, euros, formatearIban, historiaMonitor, nombreActividad, normalizar, textoHistoriaMonitor,
  tieneHistoriaMonitor, type HistoriaMonitor, type Monitor, type Rol,
} from '@garona/reglas-aee';
import { ConPantalla, useCerrarSiDesaparece, useDatos } from '../datos';
import { useNav } from '../App';
import { fuente } from '../fuente';
import { Avatar, Boton, Buscador, Cabecera, Campo, Etiqueta, Fila, Lista, MenuMas, Modal, Segmentado, Selector, Vacio } from '../ui';
import { copiarTexto } from '../util';

/**
 * Monitores: lista buscable (estado de acceso y tarifa a la vista); en una hoja, el IBAN (oculto
 * hasta pedirlo), las actividades y las acciones (editar, código de acceso, que se ve en la misma hoja).
 */
export function VistaMonitores() {
  return <ConPantalla p={{ p: 'monitors' }}><VistaMonitoresIn /></ConPantalla>;
}

/** Nombres de actividad sin repetir («Psicomotricitat · deluns» y «· dijaus» → «Psicomotricitat»). */
const cortos = (xs: string[]) => [...new Set(xs.map(x => x.split(' · ')[0]))];

function VistaMonitoresIn() {
  const { estado, ahora } = useDatos();
  const [pestana, setPestana] = useState<'actius' | 'desactivadi'>('actius');
  const [texto, setTexto] = useState('');
  const [hoja, setHoja] = useState<string | null>(null);
  const [editar, setEditar] = useState<Monitor | 'nau' | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  const lista = estado.monitores.filter(m => (pestana === 'actius') === m.activo)
    .filter(m => !texto || normalizar(`${m.nombre} ${m.usuario}`).includes(normalizar(texto)));
  const actsDe = (id: string) => [...new Set(estado.asignaciones.filter(a => a.monitorId === id && (a.hasta === null || a.hasta >= ahora.fecha)).map(a => a.actividadId))];
  const m = hoja ? estado.monitores.find(x => x.id === hoja) : undefined;
  // Monitor eliminado (aquí o en otro aparato): su fila y su ficha se cierran.
  useCerrarSiDesaparece(!!abierta, estado.monitores.some(x => x.id === abierta), () => setAbierta(null));
  useCerrarSiDesaparece(!!hoja, !!m, () => setHoja(null));
  const cred = (id: string) => estado.credenciales.find(c => c.monitorId === id);
  const nAct = estado.monitores.filter(x => x.activo).length;

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <Cabecera titulo="Monitors" accion={<>
        <Boton className="px-3" onClick={() => setEditar('nau')}><Plus size={16} aria-hidden /> Monitor</Boton>
        <MenuMas opciones={[{ t: 'Exportar CSV (sense IBAN)', icono: Download, onClick: () => void fuente.exportar('monitors') }]} />
      </>} />
      <Buscador etiqueta="Cercar monitor" placeholder="Cercar monitor" valor={texto} onCambio={setTexto} />
      <Segmentado etiqueta="Estat" ocultarEtiqueta valor={pestana} onCambio={setPestana}
        opciones={[{ v: 'actius', t: 'Actius', sub: String(nAct) }, { v: 'desactivadi', t: 'Desactivadi', sub: String(estado.monitores.length - nAct) }]} />
      {/* Una línea por monitor (también a 390 px); actividades, rol y acceso, al desplegar. */}
      <Lista etiqueta={`${lista.length} monitors`} testid="lista-monitors">
        {lista.map(x => {
          const acts = cortos(actsDe(x.id).map(a => nombreActividad(estado, a)));
          const bloqueado = cred(x.id)?.bloqueado;
          const pendiente = accesoPendiente(estado, x.id);
          const ab = abierta === x.id;
          return (
            <li key={x.id}>
              <Fila onClick={() => setAbierta(ab ? null : x.id)} abierta={ab} ancla={<Avatar nombre={x.nombre} tono="marca" />}
                titulo={<span className="block truncate">{x.nombre}</span>}
                derecha={bloqueado ? <Etiqueta tono="error">Blocat</Etiqueta>
                  : x.rol === 'Administrador AEE' ? <span className="text-xs text-suau">Admin.</span>
                    : x.tarifaHora === null ? <Etiqueta tono="avis">Sense tarifa</Etiqueta> : <b className="text-sm">{euros(x.tarifaHora)}/h</b>} />
              {ab && (
                <div className="space-y-2 border-t border-linha bg-fons/50 px-4 py-2.5 text-sm">
                  <p className="text-suau">
                    {x.rol === 'Administrador AEE' ? 'Administracion' : acts.length ? acts.join(', ') : 'Sense activitats'} · {x.usuario}
                  </p>
                  {(bloqueado || pendiente) && <p className="flex flex-wrap gap-1">{bloqueado ? <Etiqueta tono="error">Blocat per intents</Etiqueta> : <Etiqueta tono="avis">Prumèr accès pendent</Etiqueta>}</p>}
                  <div className="flex flex-wrap gap-2">
                    <Boton variante="fila" onClick={() => setHoja(x.id)}>Veir ficha</Boton>
                    <Boton variante="secundario" onClick={() => setEditar(x)}>Editar</Boton>
                  </div>
                </div>
              )}
            </li>
          );
        })}
        {!lista.length && <li><Vacio>Cap monitor.</Vacio></li>}
      </Lista>
      {m && !editar && <HojaMonitor m={m} acts={actsDe(m.id)} editar={() => setEditar(m)} cerrar={() => setHoja(null)} />}
      {editar && <EditarMonitor m={editar === 'nau' ? null : editar} cerrar={() => setEditar(null)} />}
    </div>
  );
}

function HojaMonitor({ m, acts, editar, cerrar }: { m: Monitor; acts: string[]; editar: () => void; cerrar: () => void }) {
  const { estado, hacer, avisar, fallo, extra } = useDatos();
  const { yo } = useNav();
  const [verIban, setVerIban] = useState<string | null>(null);
  const [codigo, setCodigo] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const bloqueado = estado.credenciales.find(c => c.monitorId === m.id)?.bloqueado;
  // API: historia en toda la base (todas las temporadas y lo registrado por la persona); demo: en el estado.
  const historia = (extra.historia as Record<string, HistoriaMonitor> | undefined)?.[m.id] ?? historiaMonitor(estado, m.id);
  const conHistoria = tieneHistoriaMonitor(historia);
  const generar = () => {
    void hacer({ t: 'codigo', monitorId: m.id }, { silencio: true }).then(r => { if (r) setCodigo(String(r.datos.codi)); });
  };
  const eliminar = async () => {
    setEnviando(true);
    const r = await hacer({ t: 'eliminarMonitor', id: m.id }, { ok: `${m.nombre} eliminat.` });
    setEnviando(false);
    if (r) cerrar();
  };
  const desactivar = () => void hacer({ t: 'guardarMonitor', datos: { id: m.id, nombre: m.nombre, usuario: m.usuario, rol: m.rol, activo: false, tarifaHora: m.tarifaHora, iban: '' } }, { ok: `${m.nombre} desactivat: ja non pòt entrar.` });
  // Confirmar en la misma hoja (nunca una ventana encima de otra), diciendo exactamente qué se pierde.
  if (confirmar) {
    return (
      <Modal titulo={`Eliminar ${m.nombre}?`} onCerrar={() => setConfirmar(false)}
        pie={<>
          <Boton variante="secundario" onClick={() => setConfirmar(false)}>Tornar</Boton>
          <Boton variante="peligro" disabled={enviando} onClick={() => void eliminar()}>{enviando ? 'Eliminant…' : 'Eliminar'}</Boton>
        </>}>
        <p className="text-sm">Se tiren eth monitor <b>{m.nombre}</b>, eth sòn usuari (<b>{m.usuario}</b>) e eth sòn accès. Non a cap istoriau (ni sessions, ni assignacions, ni pagaments). <b>Aquerò non se pòt desfèr</b>; quedarà en registre de cambis.</p>
      </Modal>
    );
  }
  return (
    <Modal titulo={m.nombre} onCerrar={cerrar}
      pie={<>
        <Boton variante="secundario" onClick={editar}>Editar</Boton>
        <Boton variante="secundario" onClick={generar}>{codigo ? 'Còdi nau' : 'Còdi d’accès'}</Boton>
      </>}>
      <p className="text-sm text-suau">{m.usuario} · {m.rol}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {accesoPendiente(estado, m.id) ? <Etiqueta tono="avis">Prumèr accès pendent</Etiqueta> : <Etiqueta tono="ok">Accès actiu</Etiqueta>}
        {bloqueado && <Etiqueta tono="error">Blocat per intents</Etiqueta>}
        {bloqueado && (
          <Boton variante="secundario" className="min-h-8 px-3 py-0 text-xs" onClick={() => void hacer({ t: 'desbloquear', monitorId: m.id }, { ok: `${m.nombre}: compde desblocat.` })}>
            Desblocar
          </Boton>
        )}
        {m.rol !== 'Administrador AEE' && <Etiqueta tono={m.tarifaHora === null ? 'avis' : 'ok'}>{m.tarifaHora === null ? 'Tarifa pendenta' : `${euros(m.tarifaHora)}/h`}</Etiqueta>}
      </div>

      {codigo && (
        <section aria-label="Còdi d’accès" className="mt-4 rounded-2xl bg-bosc-suau p-4">
          <p className="text-center font-mono text-4xl font-extrabold tracking-[0.3em] text-bosc" data-testid="codi-acces">{codigo}</p>
          <p className="mt-2 text-sm text-tinta">Balha aguest còdi d’un sol usatge a {m.nombre} (usuari <b>{m.usuario}</b>). Damb eth, triarà un PIN nau. Eth PIN anterior ja non vau. Non se tornarà a mostrar.</p>
        </section>
      )}

      <dl className="mt-4 divide-y divide-linha rounded-2xl border border-linha text-sm">
        {m.rol !== 'Administrador AEE' && (
          <div className="flex min-h-14 items-center gap-2 py-1.5 pl-4 pr-1">
            <div className="min-w-0 flex-1">
              <dt className="text-xs text-suau">IBAN</dt>
              <dd className="whitespace-nowrap font-mono text-[13px] sm:text-sm" data-testid={`iban-${m.id}`}>{verIban ? formatearIban(verIban) : enmascararIban(m.iban)}</dd>
            </div>
            {verIban && (
              <button className="grid size-11 shrink-0 place-items-center rounded-full text-bosc hover:bg-fons" aria-label="Copiar er IBAN"
                onClick={() => void copiarTexto(verIban).then(okc => {
                  if (!okc) return avisar('error', 'Non s’a podut copiar: selecciona-lo a man.');
                  avisar('ok', 'IBAN copiat.');
                  fuente.ibanCopiado(m.id).catch(fallo);
                })}>
                <Copy size={18} aria-hidden />
              </button>
            )}
            {m.iban && (
              <button className="grid size-11 shrink-0 place-items-center rounded-full text-bosc hover:bg-fons" aria-label={verIban ? 'Amagar er IBAN' : 'Mostrar er IBAN'}
                onClick={() => {
                  if (verIban) return setVerIban(null);
                  fuente.revelarIban(m.id).then(v => { setVerIban(v); avisar('ok', 'IBAN consultat: queda en registre de cambis.'); }).catch(fallo);
                }}>
                {verIban ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
              </button>
            )}
          </div>
        )}
        <div className="px-4 py-2.5">
          <dt className="text-xs text-suau">Activitats</dt>
          <dd>{acts.map(a => nombreActividad(estado, a)).join(', ') || '—'}</dd>
        </div>
      </dl>

      {m.id !== yo.id && (
        <section aria-label="Eliminar o desactivar" className="mt-4 rounded-2xl border border-linha p-3 text-sm" data-testid="eliminar-monitor">
          {conHistoria ? (
            <>
              <p className="text-suau">Non se pòt eliminar: a istoriau (<b className="text-tinta">{textoHistoriaMonitor(historia)}</b>). Se pòt desactivar: ja non podrà entrar e se consèrve tot.</p>
              {m.activo && <Boton variante="secundario" className="mt-2" onClick={desactivar}>Desactivar</Boton>}
            </>
          ) : (
            <>
              <p className="text-suau">Sense cap istoriau (ni sessions, ni assignacions, ni pagaments): se pòt eliminar deth tot.</p>
              <Boton variante="borrar" className="mt-2" onClick={() => setConfirmar(true)}><Trash2 size={15} aria-hidden /> Eliminar monitor…</Boton>
            </>
          )}
        </section>
      )}
    </Modal>
  );
}

function EditarMonitor({ m, cerrar }: { m: Monitor | null; cerrar: () => void }) {
  const { hacer, avisar } = useDatos();
  const [f, setF] = useState({ nombre: m?.nombre ?? '', usuario: m?.usuario ?? '', rol: m?.rol ?? 'Monitor' as Rol, activo: m?.activo ?? true, tarifa: centimosATexto(m?.tarifaHora ?? null), iban: '', pin: '' });
  // Cambiar o poner un IBAN pide el PIN de quien lo hace (ADR 0008): el monitor recibe un aviso en su app.
  const conIban = fuente.modo !== 'demo' && f.iban.trim() !== '';
  const guardar = () => {
    const tarifa = f.tarifa.trim() ? aCentimos(f.tarifa) : null;
    if (f.tarifa.trim() && tarifa === null) return avisar('error', 'Tarifa non valida.');
    if (conIban && !/^\d{4}$/.test(f.pin)) return avisar('error', 'Entà cambiar er IBAN cau eth tòn PIN.');
    void hacer({ t: 'guardarMonitor', datos: { id: m?.id, nombre: f.nombre, usuario: f.usuario, rol: f.rol, activo: f.activo, tarifaHora: tarifa, iban: f.iban.replace(/\s/g, '').toUpperCase() }, pin: conIban ? f.pin : undefined }, { ok: 'Monitor sauvat.' })
      .then(r => { if (r) cerrar(); });
  };
  return (
    <Modal titulo={m ? `Editar · ${m.nombre}` : 'Monitor nau'} onCerrar={cerrar} pie={<Boton onClick={guardar}>Sauvar</Boton>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Nòm" value={f.nombre} onChange={e => {
          const nombre = e.target.value;
          setF({ ...f, nombre, usuario: m ? f.usuario : normalizar(nombre).replace(/[^a-z0-9 ]/g, '').split(' ').slice(0, 2).join('.') });
        }} />
        <Campo etiqueta="Usuari" value={f.usuario} onChange={e => setF({ ...f, usuario: e.target.value })} />
        <Selector etiqueta="Ròtle" valor={f.rol} onCambio={v => setF({ ...f, rol: v })} opciones={(['Monitor', 'Administrador AEE + Monitor', 'Administrador AEE'] as const).map(v => ({ v, t: v }))} />
        <Campo etiqueta="Tarifa (€/ora)" inputMode="decimal" placeholder="Pendenta" value={f.tarifa} onChange={e => setF({ ...f, tarifa: e.target.value })} />
        <Campo className="sm:col-span-2" etiqueta="IBAN (vuet = mantier)" placeholder={m?.iban ? enmascararIban(m.iban) : 'ES00 0000 0000 0000 0000 0000'} value={f.iban} onChange={e => setF({ ...f, iban: e.target.value })} />
        {conIban && (
          <Campo className="sm:col-span-2" etiqueta="Eth tòn PIN (entà cambiar er IBAN)" type="password" inputMode="numeric" autoComplete="off" maxLength={4}
            value={f.pin} onChange={e => setF({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
        )}
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold sm:col-span-2">
          <input type="checkbox" className="size-5 accent-[var(--color-bosc)]" checked={f.activo} onChange={e => setF({ ...f, activo: e.target.checked })} /> Actiu
        </label>
      </div>
    </Modal>
  );
}
