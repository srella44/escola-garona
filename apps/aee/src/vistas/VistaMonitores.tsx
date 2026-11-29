import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Pencil, Plus } from 'lucide-react';
import type { Monitor, Rol } from '../demo/datos';
import { useDemo } from '../demo/store';
import { ADMIN } from '../demo/semilla';
import {
  aCentimos, accesoPendiente, centimosATexto, generarCodigoActivacion, enmascararIban, euros, formatearIban, guardarMonitor, nombreActividad, normalizar, revelarIban,
} from '../demo/logica';
import { Boton, Campo, Etiqueta, Modal, Selector, Tarjeta } from '../ui';

export function VistaMonitores() {
  const { estado, ahora, ejecutar } = useDemo();
  const [pestana, setPestana] = useState<'actius' | 'desactivadi'>('actius');
  const [visibles, setVisibles] = useState<Record<string, boolean>>({});
  const [editar, setEditar] = useState<Monitor | 'nau' | null>(null);
  const [codigo, setCodigo] = useState<{ nombre: string; usuario: string; codigo: string } | null>(null);
  const lista = estado.monitores.filter(m => (pestana === 'actius') === m.activo);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-xl font-extrabold">Monitors</h1>
        <div className="flex items-end gap-2">
          <Selector etiqueta="Mostrar" valor={pestana} onCambio={setPestana} opciones={[{ v: 'actius', t: 'Actius' }, { v: 'desactivadi', t: 'Desactivadi' }]} />
          <Boton onClick={() => setEditar('nau')}><Plus size={16} /> Monitor nau</Boton>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {lista.map(m => {
          const acts = [...new Set(estado.asignaciones.filter(a => a.monitorId === m.id && (a.hasta === null || a.hasta >= ahora.fecha)).map(a => a.actividadId))];
          return (
            <Tarjeta key={m.id}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate font-bold">{m.nombre}</h2>
                  <p className="text-xs text-suau">{m.usuario} · {m.rol}</p>
                </div>
                {m.rol !== 'Administrador AEE' && (m.tarifaHora === null ? <Etiqueta tono="avis">Tarifa pendenta</Etiqueta> : <Etiqueta tono="ok">{euros(m.tarifaHora)}/h</Etiqueta>)}
              </div>
              {m.rol !== 'Administrador AEE' && (
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-fons px-3 py-1">
                  <span className="min-w-0 flex-1 truncate font-mono text-sm" data-testid={`iban-${m.id}`}>{visibles[m.id] ? formatearIban(m.iban) : enmascararIban(m.iban)}</span>
                  {m.iban && (
                    <button className="grid size-11 shrink-0 place-items-center rounded-full text-marca hover:bg-superficie" aria-label={visibles[m.id] ? 'Amagar er IBAN' : 'Mostrar er IBAN'}
                      onClick={() => {
                        if (visibles[m.id]) return setVisibles({ ...visibles, [m.id]: false });
                        if (ejecutar(revelarIban(estado, m.id, ADMIN), 'IBAN consultat: queda en registre de cambis.')) setVisibles({ ...visibles, [m.id]: true });
                      }}>
                      {visibles[m.id] ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  )}
                </div>
              )}
              <div className="mt-2 flex flex-wrap gap-1">
                {accesoPendiente(estado, m.id) ? <Etiqueta tono="avis">Prumèr accès pendent</Etiqueta> : <Etiqueta tono="ok">Accès actiu</Etiqueta>}
                {estado.credenciales.find(c => c.monitorId === m.id)?.bloqueado && <Etiqueta tono="error">Blocat</Etiqueta>}
              </div>
              <p className="mt-2 text-sm text-suau">{acts.length ? acts.map(a => nombreActividad(estado, a)).join(' · ') : 'Sense activitats'}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Boton variante="secundario" onClick={() => setEditar(m)}><Pencil size={15} /> Editar</Boton>
                <Boton variante="secundario" onClick={() => {
                  const codigo = String(100000 + Math.floor(Math.random() * 900000));
                  if (ejecutar(generarCodigoActivacion(estado, m.id, codigo, ADMIN))) setCodigo({ nombre: m.nombre, usuario: m.usuario, codigo });
                }}><KeyRound size={15} /> Còdi d’accès</Boton>
              </div>
            </Tarjeta>
          );
        })}
      </div>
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
  const { estado, ejecutar } = useDemo();
  const [f, setF] = useState({ nombre: m?.nombre ?? '', usuario: m?.usuario ?? '', rol: m?.rol ?? 'Monitor' as Rol, activo: m?.activo ?? true, tarifa: centimosATexto(m?.tarifaHora ?? null), iban: '' });
  const guardar = () => {
    const tarifa = f.tarifa.trim() ? aCentimos(f.tarifa) : null;
    if (f.tarifa.trim() && tarifa === null) return ejecutar({ ok: false, mensaje: 'Tarifa non valida.' });
    if (ejecutar(guardarMonitor(estado, { id: m?.id, nombre: f.nombre, usuario: f.usuario, rol: f.rol, activo: f.activo, tarifaHora: tarifa, iban: f.iban }, ADMIN), 'Monitor sauvat.')) cerrar();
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
