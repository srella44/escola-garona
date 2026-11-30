import { useState } from 'react';
import { Copy, Download, Eye, EyeOff, Plus } from 'lucide-react';
import {
  aCentimos, accesoPendiente, centimosATexto, enmascararIban, euros, formatearIban, nombreActividad, normalizar, type Monitor, type Rol,
} from '@garona/reglas-aee';
import { ConPantalla, useDatos } from '../datos';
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
  const lista = estado.monitores.filter(m => (pestana === 'actius') === m.activo)
    .filter(m => !texto || normalizar(`${m.nombre} ${m.usuario}`).includes(normalizar(texto)));
  const actsDe = (id: string) => [...new Set(estado.asignaciones.filter(a => a.monitorId === id && (a.hasta === null || a.hasta >= ahora.fecha)).map(a => a.actividadId))];
  const m = hoja ? estado.monitores.find(x => x.id === hoja) : undefined;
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
      <Lista etiqueta={`${lista.length} monitors`}>
        {lista.map(x => {
          const acts = cortos(actsDe(x.id).map(a => nombreActividad(estado, a)));
          const bloqueado = cred(x.id)?.bloqueado;
          const pendiente = accesoPendiente(estado, x.id);
          return (
            <li key={x.id}>
              <Fila onClick={() => setHoja(x.id)} ancla={<Avatar nombre={x.nombre} tono="marca" />} titulo={x.nombre}
                detalle={<>
                  {x.rol === 'Administrador AEE' ? 'Administracion' : acts.length ? acts.join(', ') : 'Sense activitats'}
                  {(bloqueado || pendiente) && <span className="mt-1 flex flex-wrap gap-1">{bloqueado ? <Etiqueta tono="error">Blocat</Etiqueta> : <Etiqueta tono="avis">Prumèr accès pendent</Etiqueta>}</span>}
                </>}
                derecha={x.rol === 'Administrador AEE' ? undefined : x.tarifaHora === null ? <Etiqueta tono="avis">Sense tarifa</Etiqueta> : <b className="text-sm">{euros(x.tarifaHora)}/h</b>} />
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
  const { estado, hacer, avisar, fallo } = useDatos();
  const [verIban, setVerIban] = useState<string | null>(null);
  const [codigo, setCodigo] = useState<string | null>(null);
  const bloqueado = estado.credenciales.find(c => c.monitorId === m.id)?.bloqueado;
  const generar = () => {
    void hacer({ t: 'codigo', monitorId: m.id }, { silencio: true }).then(r => { if (r) setCodigo(String(r.datos.codi)); });
  };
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
        {m.rol !== 'Administrador AEE' && <Etiqueta tono={m.tarifaHora === null ? 'avis' : 'ok'}>{m.tarifaHora === null ? 'Tarifa pendenta' : `${euros(m.tarifaHora)}/h`}</Etiqueta>}
      </div>

      {codigo && (
        <section aria-label="Còdi d’accès" className="mt-4 rounded-2xl bg-bosc-suau p-4">
          <p className="text-center font-mono text-4xl font-extrabold tracking-[0.3em] text-bosc" data-testid="codi-acces">{codigo}</p>
          <p className="mt-2 text-sm text-tinta">Balha aguest còdi d’un sol usatge a {m.nombre} (usuari <b>{m.usuario}</b>). Damb eth, triarà un PIN naut. Eth PIN anterior ja non vau. Non se tornarà a mostrar.</p>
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
    </Modal>
  );
}

function EditarMonitor({ m, cerrar }: { m: Monitor | null; cerrar: () => void }) {
  const { hacer, avisar } = useDatos();
  const [f, setF] = useState({ nombre: m?.nombre ?? '', usuario: m?.usuario ?? '', rol: m?.rol ?? 'Monitor' as Rol, activo: m?.activo ?? true, tarifa: centimosATexto(m?.tarifaHora ?? null), iban: '' });
  const guardar = () => {
    const tarifa = f.tarifa.trim() ? aCentimos(f.tarifa) : null;
    if (f.tarifa.trim() && tarifa === null) return avisar('error', 'Tarifa non valida.');
    void hacer({ t: 'guardarMonitor', datos: { id: m?.id, nombre: f.nombre, usuario: f.usuario, rol: f.rol, activo: f.activo, tarifaHora: tarifa, iban: f.iban.replace(/\s/g, '').toUpperCase() } }, { ok: 'Monitor sauvat.' })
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
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold sm:col-span-2">
          <input type="checkbox" className="size-5 accent-[var(--color-bosc)]" checked={f.activo} onChange={e => setF({ ...f, activo: e.target.checked })} /> Actiu
        </label>
      </div>
    </Modal>
  );
}
