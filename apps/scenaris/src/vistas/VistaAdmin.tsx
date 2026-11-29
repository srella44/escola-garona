import { useState } from 'react';
import { BookOpen, Building2, ChevronRight, ClipboardCheck, LayoutGrid, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { ALUMNOS, CLASES, CLASES_CENTRE, ESCENARIOS, INDICADORES, docente } from '../demo/datos';
import { useDemo } from '../demo/store';
import { contarEstados } from '../demo/logica';
import { useSesion, type Ruta } from '../sesion';
import { alumnosDeClase } from '../componentes/comun';
import { BarraApilada, Boton, Buscador, Cabecera, COLOR_ESTADO, Cifra, Tarjeta } from '../ui';

/** Consola · Resum deth centre. */
export function VistaResum() {
  const { estado } = useDemo();
  const { raiz } = useSesion();
  const c = contarEstados(estado.participaciones);
  const informes = (e: string) => estado.documentos.filter(d => d.estado === e).length;
  const accesos: { t: string; d: string; icono: typeof Building2; r: Ruta }[] = [
    { t: 'Centre', d: 'Alumnes, matricules, classes e usatgers', icono: Building2, r: { v: 'centre' } },
    { t: 'Scenaris', d: 'Catalòg, responsables, torns e enlaç', icono: BookOpen, r: { v: 'adminScenaris' } },
    { t: 'Avaloracions', d: 'Seguiment, rubriques e informes', icono: ClipboardCheck, r: { v: 'adminAvaloracions' } },
    { t: 'Configuracion', d: 'Paramètres e registre de cambis', icono: SlidersHorizontal, r: { v: 'config' } },
  ];
  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-3xl bg-petroli p-5 text-white">
        <p className="text-xs font-bold tracking-widest text-white/70">ESCÒLA GARONA · CONSÒLA</p>
        <h1 className="text-3xl font-extrabold">Panèu de contròl</h1>
        <p className="text-sm text-white/75">2026–2027 · Resum dera escòla e accèssi rapids</p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra n={ALUMNOS.length} t="Alumnes matriculadi" />
        <Cifra n={CLASES_CENTRE.length} t="Classes" />
        <Cifra n={ESCENARIOS.length} t="Scenaris disponibles" />
        <Cifra n={c.Acabada} t="Avaloracions acabades" tono="ok" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta>
          <h2 className="mb-3 font-bold">Estat des avaloracions</h2>
          <BarraApilada partes={[
            { n: c.Acabada, color: COLOR_ESTADO.Acabada, t: 'Acabades' }, { n: c['En cors'], color: COLOR_ESTADO['En cors'], t: 'En cors' },
            { n: c.Pendent, color: COLOR_ESTADO.Pendent, t: 'Pendentes' }, { n: c.ABSENT, color: COLOR_ESTADO.ABSENT, t: 'Absències' },
          ]} />
        </Tarjeta>
        <Tarjeta>
          <h2 className="mb-3 font-bold">Informes deth 2au trimèstre</h2>
          <BarraApilada partes={[
            { n: informes('Validat'), color: COLOR_ESTADO.Acabada, t: 'Validadi' }, { n: informes('Entà revisar'), color: '#c8507e', t: 'Entà revisar' },
            { n: informes('En cors'), color: COLOR_ESTADO['En cors'], t: 'En cors' },
          ]} />
        </Tarjeta>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {accesos.map(a => (
          <button key={a.t} type="button" onClick={() => raiz(a.r)}
            className="flex min-h-16 items-center gap-3 rounded-2xl bg-superficie p-4 text-left shadow-sm ring-1 ring-linha hover:ring-petroli/40">
            <span className="grid size-11 place-items-center rounded-xl bg-petroli/10 text-petroli"><a.icono size={20} /></span>
            <span className="flex-1"><span className="block font-bold">{a.t}</span><span className="block text-xs text-suau">{a.d}</span></span>
            <ChevronRight size={18} className="text-suau" />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Consola · Centre (resumen; la gestión completa queda para la versión real). */
export function VistaCentre() {
  return (
    <div className="space-y-4">
      <Cabecera titulo="Centre" icono={<Building2 />} subtitulo="Alumnes e matricules, classes e tutors, professorat e accèssi." />
      <Tarjeta className="p-0">
        <ul className="divide-y divide-linha">
          {CLASES_CENTRE.map(c => (
            <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
              <span className="font-semibold">{c.nombre}</span>
              <span className="text-suau">{c.tutorId ? docente(c.tutorId)?.nombre : 'sense tutor ena demo'} · {alumnosDeClase(c.id).length} alumnes</span>
            </li>
          ))}
        </ul>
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
      <Pendiente texto={`Paramètres, exportacion JSON e cambi de cors: en version reau. Classes damb alumnat ena demo: ${CLASES.map(c => c.nombre).join(', ')}.`} />
      <Tarjeta>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Registre de cambis</h2>
          <Boton variante="suave" onClick={() => { reiniciar(); avisar('ok', 'Demo reiniciada.'); }}><RotateCcw size={15} /> Reiniciar demo</Boton>
        </div>
        <Buscador valor={q} onCambio={setQ} placeholder="Filtrar…" />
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
