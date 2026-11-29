import { useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, Bot, CheckCircle2, Clock, PackageCheck, RotateCcw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ACTOR, CURSOS, HOY } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  autorizarQuiosco, biblioteca, cambiarPermisoCurso, diasEntre, fechaCorta, fechaLarga, marcarColocado, tituloDeEjemplar, textoUbicacion,
  vencidosPorGrupo, type FiltroEstadoPrestamo,
} from '../demo/logica';
import { Boton, Etiqueta, Pestanas, Tarjeta } from '../ui';
import { ConsolaPrestamos } from './ConsolaPrestamos';
import { ConsolaTitulos, type FiltroTitulos } from './ConsolaTitulos';
import { ConsolaLectores } from './ConsolaLectores';
import { ConsolaIncidencias } from './ConsolaIncidencias';
import { ConsolaInventario } from './ConsolaInventario';
import { ConsolaMostrador } from './ConsolaMostrador';

type Seccion = 'avui' | 'prestes' | 'titols' | 'usatgers' | 'incidencies' | 'inventari' | 'quiosques' | 'auditoria';

/**
 * Consola del personal. Se abre en «Avui»: el mostrador de préstamo y lo que hay que hacer hoy
 * (vencidos que reclamar, libros que colocar, incidencias, sinopsis de IA por revisar), no un menú.
 * En la demo se entra como responsable con todos los permisos de las dos bibliotecas.
 */
export function VistaConsola() {
  const { estado } = useDemo();
  const [seccion, setSeccion] = useState<Seccion>('avui');
  const [filtroPrestamos, setFiltroPrestamos] = useState<FiltroEstadoPrestamo>('actius');
  const [filtroTitulos, setFiltroTitulos] = useState<FiltroTitulos>('toti');
  const vencidos = estado.prestamos.filter(p => p.estado === 'activo' && p.vence < HOY).length;
  const abiertas = estado.incidencias.filter(i => !i.resuelta).length;
  const pendSin = estado.titulos.filter(t => t.sinopsis?.revision === 'Pendent de revision').length;
  const porColocar = estado.ejemplares.filter(e => e.estado === 'pendienteColocar').length;
  const ir = (s: Seccion, f?: { prestamos?: FiltroEstadoPrestamo; titulos?: FiltroTitulos }) => {
    if (f?.prestamos) setFiltroPrestamos(f.prestamos);
    if (f?.titulos) setFiltroTitulos(f.titulos);
    setSeccion(s); window.scrollTo(0, 0);
  };

  return (
    <div>
      <div className="mb-3">
        <h1 className="text-2xl font-extrabold">Consòla dera bibliotèca</h1>
        <p className="text-sm text-suau">{fechaLarga(HOY)} · {ACTOR} · es dues bibliotèques</p>
      </div>
      <Pestanas className="mb-5" valor={seccion} onCambio={v => ir(v)} opciones={[
        { v: 'avui', t: 'Avui', n: (vencidos + abiertas + pendSin + porColocar) || undefined },
        { v: 'prestes', t: 'Prèstes' },
        { v: 'titols', t: 'Títols e exemplars' },
        { v: 'usatgers', t: 'Usatgèrs e carnets' },
        { v: 'incidencies', t: 'Incidéncies' },
        { v: 'inventari', t: 'Inventari' },
        { v: 'quiosques', t: 'Quiòsques e normes' },
        { v: 'auditoria', t: 'Auditoria' },
      ]} />
      {seccion === 'avui' && <Avui ir={ir} />}
      {seccion === 'prestes' && <ConsolaPrestamos key={filtroPrestamos} inicial={filtroPrestamos} />}
      {seccion === 'titols' && <ConsolaTitulos key={filtroTitulos} inicial={filtroTitulos} />}
      {seccion === 'usatgers' && <ConsolaLectores />}
      {seccion === 'incidencies' && <ConsolaIncidencias />}
      {seccion === 'inventari' && <ConsolaInventario />}
      {seccion === 'quiosques' && <Quiosques />}
      {seccion === 'auditoria' && <Auditoria />}
    </div>
  );
}

/** Bloque de tarea: título con recuento; vacío se pliega a una línea discreta. */
function Tarea({ icono, titulo, n, tono, vacio, children, pie }: {
  icono: ReactNode; titulo: string; n: number; tono: 'error' | 'avis' | 'petroli'; vacio: string; children: ReactNode; pie?: ReactNode;
}) {
  if (!n) {
    return <p className="flex min-h-11 items-center gap-2 px-1 text-sm text-suau"><CheckCircle2 size={16} className="text-ok" /> {vacio}</p>;
  }
  return (
    <Tarjeta className="p-0">
      <h3 className="flex items-center gap-2 border-b border-linha px-4 py-2.5 font-bold">
        <span className={{ error: 'text-error', avis: 'text-avis', petroli: 'text-petroli' }[tono]}>{icono}</span>
        <span className="flex-1">{titulo}</span><Etiqueta tono={tono === 'petroli' ? 'petroli' : tono}>{n}</Etiqueta>
      </h3>
      <div className="px-4 py-1">{children}</div>
      {pie && <div className="border-t border-linha px-2 py-1">{pie}</div>}
    </Tarjeta>
  );
}

function Avui({ ir }: { ir: (s: Seccion, f?: { prestamos?: FiltroEstadoPrestamo; titulos?: FiltroTitulos }) => void }) {
  const { estado, set, avisar } = useDemo();
  const grupos = vencidosPorGrupo(estado, HOY);
  const nVencidos = grupos.reduce((a, g) => a + g.lista.length, 0);
  const porColocar = estado.ejemplares.filter(e => e.estado === 'pendienteColocar');
  const abiertas = estado.incidencias.filter(i => !i.resuelta);
  const sinopsis = estado.titulos.filter(t => t.sinopsis?.revision === 'Pendent de revision');
  const pronto = estado.prestamos.filter(p => p.estado === 'activo' && p.vence >= HOY && diasEntre(HOY, p.vence) <= 2);
  const ej = estado.ejemplares;
  const activos = estado.prestamos.filter(p => p.estado === 'activo');

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start">
      <ConsolaMostrador />
      <div className="space-y-3">
        <Tarea icono={<AlertTriangle size={18} />} titulo="Vençudi per reclamar" n={nVencidos} tono="error" vacio="Cap prèstec vençut."
          pie={<Boton variante="suave" onClick={() => ir('prestes', { prestamos: 'vencudi' })}>Veir es vençudi <ArrowRight size={15} /></Boton>}>
          {grupos.map(g => (
            <div key={g.grupo} className="py-1.5">
              <p className="text-xs font-bold tracking-wide text-suau uppercase">{g.grupo}</p>
              <ul>
                {g.lista.map(f => (
                  <li key={f.prestamo.id} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                    <b>{f.lector.nombre}</b><span className="min-w-0 flex-1 text-suau">{f.titulo.titulo}</span>
                    <span className="font-bold text-error">{f.dias} dies</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Tarea>
        <Tarea icono={<PackageCheck size={18} />} titulo="Per plaçar ena prestatgèra" n={porColocar.length} tono="avis" vacio="Arren per plaçar.">
          <ul className="divide-y divide-linha">
            {porColocar.map(e => (
              <li key={e.id} className="flex items-center gap-2 py-1.5">
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold">{tituloDeEjemplar(estado, e.id).titulo}</p>
                  <p className="text-xs text-suau"><span className="font-mono">{e.codigo}</span> → {textoUbicacion(e.ubicacionId, false)}</p>
                </div>
                <Boton variante="secundario" onClick={() => {
                  const r = marcarColocado(estado, ACTOR, e.id);
                  if (r.ok) { set(r.estado); avisar('ok', `${e.codigo} plaçat.`); }
                }}>Plaçat</Boton>
              </li>
            ))}
          </ul>
        </Tarea>
        <Tarea icono={<ShieldAlert size={18} />} titulo="Incidéncies dubèrtes" n={abiertas.length} tono="error" vacio="Cap incidéncia dubèrta."
          pie={<Boton variante="suave" onClick={() => ir('incidencies')}>Gestionar <ArrowRight size={15} /></Boton>}>
          <ul>
            {abiertas.map(i => (
              <li key={i.id} className="flex flex-wrap items-baseline gap-x-2 py-1 text-sm">
                <b>{i.tipo === 'perdido' ? 'Perdut' : 'Deteriorat'}</b>
                <span className="min-w-0 flex-1 text-suau">{tituloDeEjemplar(estado, i.ejemplarId).titulo}</span>
                <span className="text-xs text-suau">dubèrta fa {diasEntre(i.fecha, HOY)} dies</span>
              </li>
            ))}
          </ul>
        </Tarea>
        <Tarea icono={<Bot size={18} />} titulo="Sinòpsis d’IA per revisar" n={sinopsis.length} tono="avis" vacio="Totes es sinòpsis son revisades."
          pie={<Boton variante="suave" onClick={() => ir('titols', { titulos: 'revision' })}>Revisar <ArrowRight size={15} /></Boton>}>
          <p className="py-1.5 text-sm text-suau">Non se mòstren en catalòg enquia que ua persona les verifique: {sinopsis.map(t => t.titulo).join(' · ')}.</p>
        </Tarea>
        <Tarea icono={<Clock size={18} />} titulo="Vencen deman o passat deman" n={pronto.length} tono="petroli" vacio="Cap prèstec vence aviat.">
          <ul>
            {pronto.map(p => (
              <li key={p.id} className="flex flex-wrap items-baseline gap-x-2 py-1 text-sm">
                <b>{estado.lectores.find(l => l.id === p.lectorId)!.nombre}</b>
                <span className="min-w-0 flex-1 text-suau">{tituloDeEjemplar(estado, p.ejemplarId).titulo}</span>
                <span className="text-xs text-suau">{fechaCorta(p.vence)}</span>
              </li>
            ))}
          </ul>
        </Tarea>
        <p className="px-1 text-xs text-suau">
          {estado.titulos.length} títols · {ej.length} exemplars · {ej.filter(e => e.estado === 'disponible').length} disponibles · {activos.length} prestadi
          {estado.bibliotecas.map(b => ` · ${b.nombre.replace('Bibliotèca ', '')}: ${activos.filter(p => p.bibliotecaId === b.id).length} prestadi`).join('')}
        </p>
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
              <a href={`#quiosc/${q.bibliotecaId}`} className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-petroli hover:bg-petroli/5">Daubrir <ArrowRight size={15} /></a>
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
