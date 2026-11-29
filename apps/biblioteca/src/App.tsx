import { useState } from 'react';
import { BookOpen, LibraryBig, MonitorSmartphone, Settings2 } from 'lucide-react';
import type { BibliotecaId } from './demo/datos';
import { DemoProvider, useDemo } from './demo/store';
import { VistaCatalogo } from './vistas/VistaCatalogo';
import { VistaQuiosco } from './vistas/VistaQuiosco';
import { VistaConsola } from './vistas/VistaConsola';

type Modo = 'catalog' | 'quiosc' | 'consola';

export default function App() {
  return <DemoProvider><Marco /></DemoProvider>;
}

function Marco() {
  const { aviso } = useDemo();
  const [modo, setModo] = useState<Modo>('catalog');
  const [bib, setBib] = useState<BibliotecaId>('4au');
  const modos: { id: Modo; t: string; icono: typeof BookOpen }[] = [
    { id: 'catalog', t: 'Catalòg', icono: BookOpen },
    { id: 'quiosc', t: 'Quiòsc', icono: MonitorSmartphone },
    { id: 'consola', t: 'Consòla', icono: Settings2 },
  ];

  return (
    <div className="min-h-dvh overflow-x-clip">
      <div className="bg-corau/90 px-4 py-1.5 text-center text-xs font-semibold text-petroli-fosc">
        DEMO · donades ficticies en memòria · es cambis se pèrden en recargar
      </div>
      <header className="sticky top-0 z-40 bg-petroli text-white shadow">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-xl bg-white/15"><LibraryBig size={20} /></span>
            <div className="leading-tight">
              <p className="text-sm font-extrabold">Bibliotèques</p>
              <p className="text-xs text-white/75">Escòla Garona</p>
            </div>
          </div>
          <nav className="ml-auto flex rounded-xl bg-white/10 p-1" aria-label="Mòdes dera demo">
            {modos.map(m => (
              <button key={m.id} onClick={() => setModo(m.id)} aria-pressed={modo === m.id}
                className={`flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold sm:px-3 ${modo === m.id ? 'bg-white text-petroli' : 'text-white/85'}`}>
                <m.icono size={16} /> {m.t}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {modo === 'quiosc' ? (
        <main><VistaQuiosco key={bib} bibliotecaId={bib} cambiarBiblioteca={setBib} /></main>
      ) : (
        <main className="mx-auto max-w-6xl px-4 py-5">
          {modo === 'catalog' ? <VistaCatalogo /> : <VistaConsola />}
        </main>
      )}

      {aviso && (
        <div role="status" className={`fixed inset-x-4 bottom-4 z-[60] mx-auto max-w-md rounded-2xl px-4 py-3 text-sm font-semibold shadow-lg ${aviso.tipo === 'ok' ? 'bg-petroli text-white' : 'bg-error text-white'}`}>
          {aviso.texto}
        </div>
      )}
    </div>
  );
}
