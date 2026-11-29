import { useState } from 'react';
import { RotateCcw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ACTOR, CURSOS, HOY } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  autorizarQuiosco, biblioteca, cambiarPermisoCurso, fechaCorta, marcarColocado, tituloDeEjemplar, textoUbicacion,
} from '../demo/logica';
import { Boton, Etiqueta, Pestanas, Tarjeta } from '../ui';
import { ConsolaPrestamos } from './ConsolaPrestamos';
import { ConsolaTitulos } from './ConsolaTitulos';
import { ConsolaLectores } from './ConsolaLectores';
import { ConsolaIncidencias } from './ConsolaIncidencias';
import { ConsolaInventario } from './ConsolaInventario';

type Seccion = 'resum' | 'prestes' | 'titols' | 'usatgers' | 'incidencies' | 'inventari' | 'quiosques' | 'auditoria';

/** Consola del personal. En la demo se entra como responsable con todos los permisos de las dos bibliotecas. */
export function VistaConsola() {
  const { estado } = useDemo();
  const [seccion, setSeccion] = useState<Seccion>('resum');
  const vencidos = estado.prestamos.filter(p => p.estado === 'activo' && p.vence < HOY).length;
  const abiertas = estado.incidencias.filter(i => !i.resuelta).length;
  const pendSin = estado.titulos.filter(t => t.sinopsis?.revision === 'Pendent de revision').length;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold">Consòla dera bibliotèca</h1>
          <p className="text-sm text-suau">Demo · session de {ACTOR} · es dues bibliotèques</p>
        </div>
      </div>
      <Pestanas className="mb-5" valor={seccion} onCambio={setSeccion} opciones={[
        { v: 'resum', t: 'Resum' },
        { v: 'prestes', t: 'Prèstes', n: vencidos || undefined },
        { v: 'titols', t: 'Títols e exemplars', n: pendSin || undefined },
        { v: 'usatgers', t: 'Usatgèrs e carnets' },
        { v: 'incidencies', t: 'Incidéncies', n: abiertas || undefined },
        { v: 'inventari', t: 'Inventari' },
        { v: 'quiosques', t: 'Quiòsques e normes' },
        { v: 'auditoria', t: 'Auditoria' },
      ]} />
      {seccion === 'resum' && <Resum />}
      {seccion === 'prestes' && <ConsolaPrestamos />}
      {seccion === 'titols' && <ConsolaTitulos />}
      {seccion === 'usatgers' && <ConsolaLectores />}
      {seccion === 'incidencies' && <ConsolaIncidencias />}
      {seccion === 'inventari' && <ConsolaInventario />}
      {seccion === 'quiosques' && <Quiosques />}
      {seccion === 'auditoria' && <Auditoria />}
    </div>
  );
}

function Cifra({ t, n, tono = 'tinta' }: { t: string; n: number; tono?: 'tinta' | 'error' | 'avis' | 'ok' }) {
  const color = { tinta: 'text-tinta', error: 'text-error', avis: 'text-avis', ok: 'text-ok' }[tono];
  return (
    <Tarjeta className="p-3">
      <p className="text-xs font-semibold text-suau">{t}</p>
      <p className={`text-2xl font-extrabold ${color}`}>{n}</p>
    </Tarjeta>
  );
}

function Resum() {
  const { estado, set, avisar } = useDemo();
  const ej = estado.ejemplares;
  const activos = estado.prestamos.filter(p => p.estado === 'activo');
  const pendientes = ej.filter(e => e.estado === 'pendienteColocar');
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Cifra t="Títols" n={estado.titulos.length} />
        <Cifra t="Exemplars" n={ej.length} />
        <Cifra t="Disponibles" n={ej.filter(e => e.estado === 'disponible').length} tono="ok" />
        <Cifra t="Prestadi" n={activos.length} />
        <Cifra t="Vençudi" n={activos.filter(p => p.vence < HOY).length} tono="error" />
        <Cifra t="Pendent de plaçar" n={pendientes.length} tono="avis" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta>
          <h3 className="mb-2 font-bold">Per bibliotèca</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-suau"><th className="py-1 pr-2">Bibliotèca</th><th className="px-2">Exemplars</th><th className="px-2">Prestadi</th><th className="px-2">Vençudi</th></tr></thead>
              <tbody>
                {estado.bibliotecas.map(b => (
                  <tr key={b.id} className="border-t border-linha">
                    <td className="py-2 pr-2 font-semibold">{b.nombre}</td>
                    <td className="px-2">{ej.filter(e => e.bibliotecaId === b.id).length}</td>
                    <td className="px-2">{activos.filter(p => p.bibliotecaId === b.id).length}</td>
                    <td className="px-2">{activos.filter(p => p.bibliotecaId === b.id && p.vence < HOY).length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Tarjeta>
        <Tarjeta>
          <h3 className="mb-2 font-bold">Pendent de tornar a plaçar</h3>
          {pendientes.length === 0 ? <p className="text-sm text-suau">Cap exemplar pendent.</p> : (
            <ul className="divide-y divide-linha">
              {pendientes.map(e => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{tituloDeEjemplar(estado, e.id).titulo}</p>
                    <p className="text-xs text-suau"><span className="font-mono">{e.codigo}</span> · {textoUbicacion(e.ubicacionId)}</p>
                  </div>
                  <Boton variante="secundario" onClick={() => {
                    const r = marcarColocado(estado, ACTOR, e.id);
                    if (r.ok) { set(r.estado); avisar('ok', `${e.codigo} plaçat.`); }
                  }}>Plaçat</Boton>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>
    </div>
  );
}

function Quiosques() {
  const { estado, set, avisar, reiniciar } = useDemo();
  const gen = biblioteca(estado, 'generau');
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Tarjeta>
        <h3 className="mb-1 font-bold">Dispositius de quiòsc</h3>
        <p className="mb-3 text-sm text-suau">Cada quiòsc ei un dispositiu registrat damb un token secret. Sense autorizacion non pòt prestar, tornar ne consultar carnets.</p>
        <ul className="space-y-2">
          {estado.quioscos.map(q => (
            <li key={q.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-fons px-3 py-2">
              <div className="min-w-0">
                <p className="font-semibold">{q.nombre} · {q.hardware}</p>
                <p className="text-xs text-suau">{biblioteca(estado, q.bibliotecaId).nombre} · darrèra connexion {fechaCorta(q.ultimaConexion)} {q.ultimaConexion.slice(11, 16)}</p>
                <p className="mt-1">{q.autorizado ? <Etiqueta tono="ok"><ShieldCheck size={12} /> Autorizat</Etiqueta> : <Etiqueta tono="error"><ShieldAlert size={12} /> Revocat</Etiqueta>}</p>
              </div>
              <Boton variante={q.autorizado ? 'secundario' : 'primario'} onClick={() => {
                set(autorizarQuiosco(estado, ACTOR, q.id, !q.autorizado));
                avisar('ok', q.autorizado ? 'Quiòsc revocat.' : 'Quiòsc autorizat.');
              }}>{q.autorizado ? 'Revocar' : 'Autorizar'}</Boton>
            </li>
          ))}
        </ul>
      </Tarjeta>
      <Tarjeta>
        <h3 className="mb-2 font-bold">Normes de prèstec</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-suau"><th className="py-1 pr-2"></th>{estado.bibliotecas.map(b => <th key={b.id} className="px-2">{b.nombre}</th>)}</tr></thead>
            <tbody>
              {([
                ['Dies de prèstec', b => `${b.duracionDias}`],
                ['Limit de libres', b => `${b.maxActivos} (comptant es dues)`],
                ['Prorrògues maximes', b => `${b.maxProrrogas}`],
                ['Dies per prorròga', b => `${b.diasProrroga}`],
                ['Retorn', b => b.modoRetorno === 'punto' ? `Punt de retorn: ${b.puntoRetorno}` : 'Dirèctament ena prestatgèra'],
                ['Alumnat', b => b.id === '4au' ? 'Sonque 4au' : b.permiteAlumnado ? 'Segons permís de cors' : 'Non'],
              ] as [string, (b: typeof gen) => string][]).map(([t, f]) => (
                <tr key={t} className="border-t border-linha align-top">
                  <th className="py-2 pr-2 text-left text-xs font-semibold text-suau">{t}</th>
                  {estado.bibliotecas.map(b => <td key={b.id} className="px-2 py-2">{f(b)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h4 className="mt-4 mb-2 text-sm font-bold">Permisi per cors · Bibliotèca generau</h4>
        <ul className="grid grid-cols-2 gap-2">
          {CURSOS.map(c => (
            <li key={c.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-fons px-3 text-sm font-semibold">
                <input type="checkbox" className="size-5 accent-petroli" checked={gen.permisosCurso[c.id] === true}
                  onChange={e => set(cambiarPermisoCurso(estado, ACTOR, c.id, e.target.checked))} />
                {c.nombre} pòt prestar
              </label>
            </li>
          ))}
        </ul>
        <Boton variante="suave" className="mt-4" onClick={() => { reiniciar(); avisar('ok', 'Demo reiniciada.'); }}><RotateCcw size={15} /> Reiniciar demo</Boton>
      </Tarjeta>
    </div>
  );
}

function Auditoria() {
  const { estado } = useDemo();
  return (
    <Tarjeta>
      <h3 className="mb-2 font-bold">Auditoria · darrères 100 entrades</h3>
      <ul className="divide-y divide-linha text-sm">
        {estado.auditoria.slice(0, 100).map((r, i) => (
          <li key={i} className="flex flex-wrap gap-x-3 gap-y-0.5 py-2">
            <span className="font-mono text-xs text-suau">{r.at.slice(0, 16).replace('T', ' ')}</span>
            <span className="font-semibold">{r.accion}</span>
            <span className="text-suau">{r.detalle}</span>
            <span className="ml-auto text-xs text-suau">{r.actor}{r.bibliotecaId ? ` · ${biblioteca(estado, r.bibliotecaId).nombre}` : ''}</span>
          </li>
        ))}
      </ul>
    </Tarjeta>
  );
}
