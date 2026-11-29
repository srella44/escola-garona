import { useState } from 'react';
import { Building2, ChevronRight, ClipboardCheck, LayoutGrid, RotateCcw, Shield, SlidersHorizontal } from 'lucide-react';
import { ALUMNOS, CLASES, CLASES_CENTRE, DOCENTES, INDICADORES, docente } from '../demo/datos';
import { useDemo } from '../demo/store';
import { claseDe, contarEstados } from '../demo/logica';
import { useSesion, type Ruta } from '../sesion';
import { abierta, alumnosDeClase } from '../componentes/comun';
import { BarraApilada, Boton, Buscador, Cabecera, Chips, COLOR_ESTADO, Progreso, Tarjeta, Vacio } from '../ui';

/** Accesos a las secciones de la consola (una fila de chips: en el móvil, a un toque). */
export function SeccionesConsola() {
  const { ruta, raiz } = useSesion();
  const sec: { t: string; r: Ruta }[] = [
    { t: 'Resum', r: { v: 'resum' } }, { t: 'Centre', r: { v: 'centre' } }, { t: 'Scenaris', r: { v: 'adminScenaris' } },
    { t: 'Avaloracions', r: { v: 'adminAvaloracions' } }, { t: 'Configuracion', r: { v: 'config' } },
  ];
  return <Chips valor={ruta.v} onCambio={v => raiz(sec.find(x => x.r.v === v)!.r)} opciones={sec.map(x => ({ v: x.r.v, t: x.t }))} />;
}

/*
 * Consola · Resum. En Zite: cabecera decorativa, cuatro cifras de inventario (alumnos, clases,
 * escenarios) y cuatro tarjetas-enlace. Aquí: dónde va retrasada la evaluación (por clase y
 * por docente) y el estado de los informes; las secciones, en una fila de chips.
 */
export function VistaResum() {
  const { estado } = useDemo();
  const { raiz } = useSesion();
  const c = contarEstados(estado.participaciones);
  const informes = (e: string) => estado.documentos.filter(d => d.estado === e).length;
  const porDocente = DOCENTES.filter(d => d.rol !== 'admin').map(d => {
    const ps = estado.participaciones.filter(p => p.responsables.includes(d.id));
    return { d, pend: ps.filter(abierta).length, total: ps.length };
  }).filter(x => x.total).sort((a, b) => b.pend - a.pend);
  const validas = estado.participaciones.length - c.ABSENT;
  return (
    <div className="space-y-4">
      <Cabecera titulo="Consòla" icono={<Shield />} subtitulo="2026–2027 · on cau actuar." />
      <SeccionesConsola />
      <Tarjeta>
        <p className="mb-2 text-sm"><b className="text-2xl font-extrabold">{validas ? Math.round((c.Acabada / validas) * 100) : 0}%</b> des avaloracions acabades · {c.Pendent + c['En cors']} pendentes</p>
        <BarraApilada partes={[
          { n: c.Acabada, color: COLOR_ESTADO.Acabada, t: 'acabades' }, { n: c['En cors'], color: COLOR_ESTADO['En cors'], t: 'en cors' },
          { n: c.Pendent, color: COLOR_ESTADO.Pendent, t: 'pendentes' }, { n: c.ABSENT, color: COLOR_ESTADO.ABSENT, t: 'absències' },
        ]} />
        <p className="mt-3 border-t border-linha pt-2 text-sm text-suau">
          Informes 2au trimèstre: <b className="text-tinta">{informes('Validat')} validadi</b> · {informes('Entà revisar')} entà revisar · {informes('En cors')} en cors
        </p>
      </Tarjeta>
      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta className="p-0">
          <h2 className="px-4 pt-3 pb-1 font-bold">Per classa</h2>
          <ul className="divide-y divide-linha">
            {CLASES.map(cl => {
              const ps = estado.participaciones.filter(p => claseDe(p.alumnoId).id === cl.id && p.estado !== 'ABSENT');
              const hechas = ps.filter(p => p.estado === 'Acabada').length;
              return (
                <li key={cl.id}>
                  <button type="button" onClick={() => raiz({ v: 'clase', claseId: cl.id })} className="flex min-h-12 w-full items-center gap-3 px-4 text-left hover:bg-fons/60">
                    <span className="w-12 font-bold">{cl.nombre}</span>
                    <span className="flex-1"><Progreso valor={hechas} max={ps.length} /></span>
                    <span className="w-20 text-right text-xs text-suau">{hechas}/{ps.length}</span>
                    <ChevronRight size={16} className="text-suau" />
                  </button>
                </li>
              );
            })}
          </ul>
        </Tarjeta>
        <Tarjeta className="p-0">
          <h2 className="px-4 pt-3 pb-1 font-bold">Per docent · pendentes</h2>
          <ul className="divide-y divide-linha">
            {porDocente.map(({ d, pend, total }) => (
              <li key={d.id} className="flex min-h-12 items-center gap-3 px-4 text-sm">
                <span className="flex-1 font-semibold">{d.nombre}</span>
                <span className="text-xs text-suau">{total - pend}/{total} acabades</span>
                <span className={`min-w-10 rounded-full px-2 text-center font-bold ${pend ? 'bg-avis-suau text-avis' : 'bg-ok-suau text-ok'}`}>{pend}</span>
              </li>
            ))}
          </ul>
        </Tarjeta>
      </div>
    </div>
  );
}

/** Consola · Centre: buscar un alumno (con su usuario, para ayudarle en la web) y las clases. */
export function VistaCentre() {
  const [q, setQ] = useState('');
  const norm = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const res = q.trim() ? ALUMNOS.filter(a => norm(`${a.nombre} ${a.usuario}`).includes(norm(q.trim()))) : [];
  const conAlumnos = CLASES_CENTRE.filter(c => alumnosDeClase(c.id).length);
  const vacias = CLASES_CENTRE.filter(c => !alumnosDeClase(c.id).length);
  return (
    <div className="space-y-4">
      <Cabecera titulo="Centre" icono={<Building2 />} subtitulo="Alumnes, classes e tutors." />
      <SeccionesConsola />
      <Buscador valor={q} onCambio={setQ} placeholder="Cercar alumne o usatgèr…" />
      {q.trim() && (res.length ? (
        <ul className="divide-y divide-linha overflow-hidden rounded-2xl bg-superficie ring-1 ring-linha">
          {res.map(a => (
            <li key={a.id} className="flex min-h-12 items-center justify-between gap-3 px-4 text-sm">
              <span className="font-semibold">{a.nombre} <span className="font-normal text-suau">· {CLASES.find(c => c.id === a.claseId)?.nombre}</span></span>
              <code className="rounded bg-fons px-1.5 text-xs">{a.usuario}</code>
            </li>
          ))}
        </ul>
      ) : <Vacio>Cap d’alumne trobat.</Vacio>)}
      <Tarjeta className="p-0">
        <h2 className="px-4 pt-3 pb-1 font-bold">Classes damb alumnat</h2>
        <ul className="divide-y divide-linha">
          {conAlumnos.map(c => (
            <li key={c.id} className="flex min-h-12 items-center justify-between gap-3 px-4 text-sm">
              <span className="font-semibold">{c.nombre}</span>
              <span className="text-suau">{c.tutorId ? docente(c.tutorId)?.nombre : 'sense tutor'} · {alumnosDeClase(c.id).length} alumnes</span>
            </li>
          ))}
        </ul>
        <p className="border-t border-linha px-4 py-2 text-xs text-suau">Sense alumnat ena demo: {vacias.map(c => c.nombre).join(', ')}.</p>
      </Tarjeta>
      <Pendiente texto="Importacion d’Excel, altes e traslats, cursi e trimèstres, professorat e accèssi: en version reau." />
    </div>
  );
}

/** Consola · Avaloracions: estructura de la rúbrica (la gestión de versiones queda para la versión real). */
export function VistaAvaloracionsAdmin() {
  const { raiz } = useSesion();
  const areas = [...new Set(INDICADORES.map(i => i.area))];
  return (
    <div className="space-y-4">
      <Cabecera titulo="Avaloracions" icono={<ClipboardCheck />} subtitulo="Seguiment, rubriques versionades, informes e barrada de trimèstre." />
      <SeccionesConsola />
      <Boton variante="secundario" onClick={() => raiz({ v: 'seguiment', general: true })}><LayoutGrid size={16} /> Seguiment generau</Boton>
      <Tarjeta>
        <h2 className="mb-1 font-bold">Rubrica de Cicle superior · version 1</h2>
        <p className="mb-3 text-xs text-suau">{INDICADORES.length} indicadors · rubrica ficticia dera demo</p>
        {areas.map(area => {
          const inds = INDICADORES.filter(i => i.area === area);
          return (
            <div key={area} className="mb-3">
              <p className="text-xs font-bold tracking-wider text-suau uppercase">{inds[0].areaTitulo}</p>
              {[...new Set(inds.map(i => i.bloque))].map(b => (
                <p key={b} className="text-sm"><b>{b}</b> · {inds.find(i => i.bloque === b)!.bloqueTitulo} <span className="text-suau">({inds.filter(i => i.bloque === b).length})</span></p>
              ))}
            </div>
          );
        })}
      </Tarjeta>
      <Pendiente texto="Version naua de rubrica, gestion d’avaloracions damb còpia recuperabla e barrada de trimèstre: en version reau." />
    </div>
  );
}

/** Consola · Configuracion: registro de cambios y reinicio de la demo. */
export function VistaConfig() {
  const { estado, reiniciar, avisar } = useDemo();
  const [q, setQ] = useState('');
  const registro = estado.registro.filter(r => `${r.accion} ${r.quien} ${r.detalle}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-4">
      <Cabecera titulo="Configuracion" icono={<SlidersHorizontal />} subtitulo="Paramètres, exportacion, cambi de cors e registre de cambis." />
      <SeccionesConsola />
      <Pendiente texto={`Paramètres, exportacion JSON e cambi de cors: en version reau. Classes damb alumnat ena demo: ${CLASES.map(c => c.nombre).join(', ')}.`} />
      <Tarjeta>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Registre de cambis</h2>
          <Boton variante="suave" onClick={() => { reiniciar(); avisar('ok', 'Demo reiniciada.'); }}><RotateCcw size={15} /> Reiniciar demo</Boton>
        </div>
        <Buscador valor={q} onCambio={setQ} placeholder="Filtrar…" />
        {!registro.length && <p className="mt-3 text-sm text-suau">{estado.registro.length ? 'Cap de cambi damb aguest filtre.' : 'Encara non i a cambis enregistradi.'}</p>}
        <ul className="mt-3 divide-y divide-linha text-sm">
          {registro.map((r, i) => (
            <li key={i} className="py-2">
              <p className="flex flex-wrap justify-between gap-x-3"><span className="font-semibold">{r.accion}</span><span className="font-mono text-xs text-suau">{r.at.slice(0, 16).replace('T', ' ')}</span></p>
              <p className="text-suau">{r.quien} · {r.detalle}</p>
            </li>
          ))}
        </ul>
      </Tarjeta>
    </div>
  );
}

function Pendiente({ texto }: { texto: string }) {
  return <p className="rounded-2xl border border-dashed border-linha bg-superficie/60 p-4 text-sm text-suau">{texto}</p>;
}
