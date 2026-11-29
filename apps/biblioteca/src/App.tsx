import { useEffect, useState } from 'react';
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

/**
 * `#quiosc/4au` o `#quiosc/generau`: el quiosco a pantalla completa, sin el marco de la demo,
 * tal como lo ve la Raspberry Pi en Chromium `--kiosk` (ruta propia del quiosco, decisión 0003).
 */
const leerHash = (): { modo: Modo; bib: BibliotecaId; completa: boolean } => {
  const m = /^#(catalog|quiosc|consola)(?:\/(4au|generau))?/.exec(window.location.hash);
  return { modo: (m?.[1] as Modo) ?? 'catalog', bib: (m?.[2] as BibliotecaId) ?? '4au', completa: m?.[1] === 'quiosc' && !!m?.[2] };
};

function Marco() {
  const { aviso } = useDemo();
  const [ruta, setRuta] = useState(leerHash);
  useEffect(() => {
    const f = () => setRuta(leerHash());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  const ir = (modo: Modo, bib: BibliotecaId = ruta.bib, completa = false) => {
    window.location.hash = modo === 'quiosc' && completa ? `quiosc/${bib}` : modo;
    setRuta({ modo, bib, completa });
    window.scrollTo(0, 0);
  };
  const { modo, bib, completa } = ruta;
  const modos: { id: Modo; t: string; icono: typeof BookOpen }[] = [
    { id: 'catalog', t: 'Catalòg', icono: BookOpen },
    { id: 'quiosc', t: 'Quiòsc', icono: MonitorSmartphone },
    { id: 'consola', t: 'Consòla', icono: Settings2 },
  ];
  const quiosco = <VistaQuiosco key={bib} bibliotecaId={bib} cambiarBiblioteca={b => ir('quiosc', b, completa)}
    pantallaCompleta={completa} alternarPantallaCompleta={() => ir('quiosc', bib, !completa)} />;

  if (modo === 'quiosc' && completa) return <div className="h-dvh overflow-hidden">{quiosco}</div>;

  return (
    <div className={modo === 'quiosc' ? 'flex h-dvh flex-col overflow-hidden' : 'min-h-dvh overflow-x-clip'}>
      <div className="bg-corau/90 px-4 py-1 text-center text-xs font-semibold text-petroli-fosc">
        DEMO · donades ficticies en memòria · es cambis se pèrden en recargar
      </div>
      <header className="sticky top-0 z-40 bg-petroli text-white shadow">
        <div className="mx-auto flex max-w-6xl items-center gap-x-3 px-4 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/15"><LibraryBig size={20} /></span>
            <div className="hidden leading-tight min-[480px]:block">
              <p className="text-sm font-extrabold">Bibliotèques</p>
              <p className="text-xs text-white/75">Escòla Garona</p>
            </div>
          </div>
          <nav className="ml-auto flex rounded-xl bg-white/10 p-1" aria-label="Mòdes dera demo">
            {modos.map(m => (
              <button key={m.id} onClick={() => ir(m.id)} aria-pressed={modo === m.id}
                className={`flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold sm:px-3 ${modo === m.id ? 'bg-white text-petroli' : 'text-white/85'}`}>
                <m.icono size={16} /> {m.t}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {modo === 'quiosc' ? (
        <main className="min-h-0 flex-1">{quiosco}</main>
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
