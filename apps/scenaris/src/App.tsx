import { useState } from 'react';
import { BarChart3, ClipboardCheck, GraduationCap, ListChecks, Settings2 } from 'lucide-react';
import { DOCENTES } from './demo/datos';
import { DemoProvider, useDemo } from './demo/store';
import { VistaAlumno } from './vistas/VistaAlumno';
import { VistaElecciones } from './vistas/VistaElecciones';
import { VistaEvaluacion } from './vistas/VistaEvaluacion';
import { VistaInforme } from './vistas/VistaInforme';
import { VistaDireccion } from './vistas/VistaDireccion';
import { Selector } from './ui';

type Pestana = 'eleccions' | 'avaloracion' | 'informe' | 'direccion';

export default function App() {
  return <DemoProvider><Marco /></DemoProvider>;
}

function Marco() {
  const { aviso } = useDemo();
  const [modo, setModo] = useState<'alumnat' | 'professorat'>('professorat');
  const [yoId, setYoId] = useState('d-t4a');
  const [pestana, setPestana] = useState<Pestana>('eleccions');
  const yo = DOCENTES.find(d => d.id === yoId)!;
  const pestanas: { id: Pestana; t: string; icono: typeof ListChecks; visible: boolean }[] = [
    { id: 'eleccions', t: 'Eleccions', icono: ListChecks, visible: yo.rol !== 'mestre' },
    { id: 'avaloracion', t: 'Avaloracion', icono: ClipboardCheck, visible: true },
    { id: 'informe', t: 'Informe', icono: BarChart3, visible: yo.rol !== 'mestre' },
    { id: 'direccion', t: 'Direccion', icono: Settings2, visible: yo.rol === 'admin' },
  ];
  const visibles = pestanas.filter(p => p.visible);
  const activa = visibles.some(p => p.id === pestana) ? pestana : visibles[0].id;

  return (
    <div className="min-h-dvh">
      <div className="bg-corau/90 px-4 py-1.5 text-center text-xs font-semibold text-petroli-fosc">
        DEMO · donades ficticies en memòria · es cambis se pèrden en recargar
      </div>
      <header className="sticky top-0 z-40 bg-petroli text-white shadow">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-xl bg-white/15"><GraduationCap size={20} /></span>
            <div className="leading-tight">
              <p className="text-sm font-extrabold">Scenaris</p>
              <p className="text-xs text-white/75">Escòla Garona</p>
            </div>
          </div>
          <div className="ml-auto flex rounded-xl bg-white/10 p-1">
            {(['professorat', 'alumnat'] as const).map(m => (
              <button key={m} onClick={() => setModo(m)}
                className={`min-h-9 rounded-lg px-3 text-sm font-semibold ${modo === m ? 'bg-white text-petroli' : 'text-white/85'}`}>
                {m === 'alumnat' ? 'Web der alumnat' : 'Professorat'}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5">
        {modo === 'alumnat' ? <VistaAlumno /> : (
          <>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <Selector etiqueta="Demo · entrar coma" valor={yoId} onCambio={setYoId}
                opciones={DOCENTES.map(d => ({ v: d.id, t: `${d.nombre} · ${d.rol === 'admin' ? 'direccion' : d.rol === 'tutor' ? 'tutor' : 'mèstre'}` }))} />
              <nav className="flex gap-1 overflow-x-auto rounded-2xl bg-superficie p-1 ring-1 ring-linha">
                {visibles.map(p => (
                  <button key={p.id} onClick={() => setPestana(p.id)}
                    className={`flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold ${activa === p.id ? 'bg-petroli text-white' : 'text-suau hover:bg-fons'}`}>
                    <p.icono size={16} /> {p.t}
                  </button>
                ))}
              </nav>
            </div>
            {activa === 'eleccions' && <VistaElecciones key={yo.id} yo={yo} />}
            {activa === 'avaloracion' && <VistaEvaluacion key={yo.id} yo={yo} />}
            {activa === 'informe' && <VistaInforme key={yo.id} yo={yo} />}
            {activa === 'direccion' && <VistaDireccion />}
          </>
        )}
      </main>

      {aviso && (
        <div role="status" className={`fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-2xl px-4 py-3 text-sm font-semibold shadow-lg ${aviso.tipo === 'ok' ? 'bg-petroli text-white' : 'bg-error text-white'}`}>
          {aviso.texto}
        </div>
      )}
    </div>
  );
}
