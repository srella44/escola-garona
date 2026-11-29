import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Pencil, Plus } from 'lucide-react';
import {
  aCentimos, accesoPendiente, centimosATexto, enmascararIban, euros, formatearIban, nombreActividad, normalizar, type Monitor, type Rol,
} from '@garona/reglas-aee';
import { ConPantalla, useDatos } from '../datos';
import { fuente } from '../fuente';
import { Avatar, Boton, Buscador, Campo, Etiqueta, Modal, Pildora, Selector } from '../ui';

/** Monitores: lista buscable (estado de acceso y tarifa a la vista); IBAN, código y edición en una hoja. */
export function VistaMonitores() {
  return <ConPantalla p={{ p: 'monitors' }}><VistaMonitoresIn /></ConPantalla>;
}

function VistaMonitoresIn() {
  const { estado, ahora, hacer, avisar, fallo } = useDatos();
  const [pestana, setPestana] = useState<'actius' | 'desactivadi'>('actius');
  const [texto, setTexto] = useState('');
  const [hoja, setHoja] = useState<string | null>(null);
  const [verIban, setVerIban] = useState<string | null>(null);
  const [editar, setEditar] = useState<Monitor | 'nau' | null>(null);
  const [codigo, setCodigo] = useState<{ nombre: string; usuario: string; codigo: string } | null>(null);
  const lista = estado.monitores.filter(m => (pestana === 'actius') === m.activo)
    .filter(m => !texto || normalizar(`${m.nombre} ${m.usuario}`).includes(normalizar(texto)));
  const actsDe = (id: string) => [...new Set(estado.asignaciones.filter(a => a.monitorId === id && (a.hasta === null || a.hasta >= ahora.fecha)).map(a => a.actividadId))];
  const m = hoja ? estado.monitores.find(x => x.id === hoja) : undefined;
  const cred = (id: string) => estado.credenciales.find(c => c.monitorId === id);

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-48 flex-1"><Buscador etiqueta="Cercar monitor" placeholder="Cercar monitor" valor={texto} onCambio={setTexto} /></div>
        <Boton onClick={() => setEditar('nau')}><Plus size={16} /> Monitor</Boton>
      </div>
      <div className="flex gap-2">
        <Pildora activa={pestana === 'actius'} onClick={() => setPestana('actius')}>Actius</Pildora>
        <Pildora activa={pestana === 'desactivadi'} onClick={() => setPestana('desactivadi')}>Desactivadi</Pildora>
      </div>
      <ul className="divide-y divide-linha overflow-hidden rounded-2xl bg-superficie ring-1 ring-linha">
        {lista.map(x => {
          const acts = actsDe(x.id);
          return (
            <li key={x.id}>
              <button onClick={() => { setHoja(x.id); setVerIban(null); }} className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fons">
                <Avatar nombre={x.nombre} tono="marca" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{x.nombre}</span>
                  <span className="block truncate text-xs text-suau">{x.rol === 'Administrador AEE' ? 'Administracion' : acts.length ? acts.map(a => nombreActividad(estado, a)).join(' · ') : 'Sense activitats'}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {x.rol !== 'Administrador AEE' && (x.tarifaHora === null ? <Etiqueta tono="avis">Sense tarifa</Etiqueta> : <span className="text-sm font-bold">{euros(x.tarifaHora)}/h</span>)}
                  {cred(x.id)?.bloqueado ? <Etiqueta tono="error">Blocat</Etiqueta> : accesoPendiente(estado, x.id) && <Etiqueta tono="avis">Prumèr accès pendent</Etiqueta>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {m && !editar && !codigo && (
        <Modal titulo={m.nombre} onCerrar={() => setHoja(null)}>
          <p className="text-sm text-suau">{m.usuario} · {m.rol}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {accesoPendiente(estado, m.id) ? <Etiqueta tono="avis">Prumèr accès pendent</Etiqueta> : <Etiqueta tono="ok">Accès actiu</Etiqueta>}
            {cred(m.id)?.bloqueado && <Etiqueta tono="error">Blocat per intents</Etiqueta>}
            {m.rol !== 'Administrador AEE' && <Etiqueta tono={m.tarifaHora === null ? 'avis' : 'ok'}>{m.tarifaHora === null ? 'Tarifa pendenta' : `${euros(m.tarifaHora)}/h`}</Etiqueta>}
          </div>
          {m.rol !== 'Administrador AEE' && (
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-fons px-3 py-1">
              <span className="min-w-0 flex-1 truncate font-mono text-sm" data-testid={`iban-${m.id}`}>{verIban ? formatearIban(verIban) : enmascararIban(m.iban)}</span>
              {m.iban && (
                <button className="grid size-11 shrink-0 place-items-center rounded-full text-marca hover:bg-superficie" aria-label={verIban ? 'Amagar er IBAN' : 'Mostrar er IBAN'}
                  onClick={() => {
                    if (verIban) return setVerIban(null);
                    fuente.revelarIban(m.id).then(v => { setVerIban(v); avisar('ok', 'IBAN consultat: queda en registre de cambis.'); }).catch(fallo);
                  }}>
                  {verIban ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              )}
            </div>
          )}
          <p className="mt-3 text-sm"><span className="text-suau">Activitats:</span> {actsDe(m.id).map(a => nombreActividad(estado, a)).join(' · ') || '—'}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Boton variante="secundario" onClick={() => setEditar(m)}><Pencil size={15} /> Editar</Boton>
            <Boton variante="secundario" onClick={() => {
              void hacer({ t: 'codigo', monitorId: m.id }, { silencio: true }).then(r => { if (r) setCodigo({ nombre: m.nombre, usuario: m.usuario, codigo: String(r.datos.codi) }); });
            }}><KeyRound size={15} /> Còdi d’accès</Boton>
          </div>
        </Modal>
      )}
      {codigo && (
        <Modal titulo={`Còdi d’accès · ${codigo.nombre}`} onCerrar={() => setCodigo(null)}>
          <p className="text-sm text-suau">Balha aguest còdi d’un sol usatge a {codigo.nombre} (usuari <b>{codigo.usuario}</b>). Damb eth, triarà un PIN naut. Eth PIN anterior ja non vau. Non se tornarà a mostrar.</p>
          <p className="my-4 text-center font-mono text-4xl font-extrabold tracking-[0.3em] text-marca">{codigo.codigo}</p>
        </Modal>
      )}
      {editar && <EditarMonitor m={editar === 'nau' ? null : editar} cerrar={() => setEditar(null)} />}
    </div>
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
    <Modal titulo={m ? `Editar · ${m.nombre}` : 'Monitor nau'} onCerrar={cerrar}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Nòm" value={f.nombre} onChange={e => {
          const nombre = e.target.value;
          setF({ ...f, nombre, usuario: m ? f.usuario : normalizar(nombre).replace(/[^a-z0-9 ]/g, '').split(' ').slice(0, 2).join('.') });
        }} />
        <Campo etiqueta="Usuari" value={f.usuario} onChange={e => setF({ ...f, usuario: e.target.value })} />
        <Selector etiqueta="Ròtle" valor={f.rol} onCambio={v => setF({ ...f, rol: v })} opciones={(['Monitor', 'Administrador AEE + Monitor', 'Administrador AEE'] as const).map(v => ({ v, t: v }))} />
        <Campo etiqueta="Tarifa (€/ora)" inputMode="decimal" placeholder="Pendenta" value={f.tarifa} onChange={e => setF({ ...f, tarifa: e.target.value })} />
        <Campo className="sm:col-span-2" etiqueta="IBAN (vuet = mantier)" placeholder={m?.iban ? enmascararIban(m.iban) : 'ES00 0000 0000 0000 0000 0000'} value={f.iban} onChange={e => setF({ ...f, iban: e.target.value })} />
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold sm:col-span-2">
          <input type="checkbox" className="size-5" checked={f.activo} onChange={e => setF({ ...f, activo: e.target.checked })} /> Actiu
        </label>
      </div>
      <Boton className="mt-4 w-full" onClick={guardar}>Sauvar</Boton>
    </Modal>
  );
}
