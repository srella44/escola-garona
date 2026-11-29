import { useState } from 'react';
import { ArrowLeft, LogOut } from 'lucide-react';
import { AHORA_DEMO } from './demo/datos';
import { DemoProvider, useDemo } from './demo/store';
import { fijarAdministrador } from './demo/semilla';
import { esAdminRol, esMonitorQueImparte, fechaTxt, monitor, type Actor } from './demo/logica';
import { Acceso, Marca } from './vistas/Acceso';
import { Inicio, type Pantalla } from './vistas/Inicio';
import { VistaPasarLista } from './vistas/VistaPasarLista';
import { MiesClasses } from './vistas/MiesClasses';
import { Consola } from './vistas/Consola';

export default function App() {
  return <DemoProvider><Marco /></DemoProvider>;
}

const TITULOS: Record<Pantalla, string> = { inici: '', lista: 'Passar lista', classes: 'Es mies classes', admin: 'Administracion' };

function Marco() {
  const { estado, aviso } = useDemo();
  const [yoId, setYoId] = useState<string | null>(null);
  const [pantalla, setPantalla] = useState<Pantalla>('inici');
  const yo = yoId ? monitor(estado, yoId) : undefined;

  const toast = aviso && (
    <div role="status" className={`fixed inset-x-4 bottom-20 z-[60] mx-auto max-w-md rounded-2xl px-4 py-3 text-sm font-semibold shadow-lg ${aviso.tipo === 'ok' ? 'bg-marca-fosc text-white' : 'bg-error text-white'}`}>
      {aviso.texto}
    </div>
  );
  const banner = (
    <div className="bg-acent px-4 py-1 text-center text-xs font-semibold text-marca-fosc">
      DEMO · donades ficticies · auè ei {fechaTxt(AHORA_DEMO.fecha)}, {AHORA_DEMO.hora}
    </div>
  );

  if (!yo) {
    return (
      <div className="min-h-dvh overflow-x-clip">
        {banner}
        <Acceso entrar={id => {
          const m = monitor(estado, id);
          if (m && esAdminRol(m.rol)) fijarAdministrador(m.id, m.nombre);
          setYoId(id); setPantalla('inici');
        }} />
        {toast}
      </div>
    );
  }

  const comoMonitor: Actor = { id: yo.id, nombre: yo.nombre, admin: false };
  const paraLista: Actor = { id: yo.id, nombre: yo.nombre, admin: esAdminRol(yo.rol) };
  const visible = (p: Pantalla) => p === 'inici' || p === 'lista' || (p === 'classes' && esMonitorQueImparte(yo)) || (p === 'admin' && esAdminRol(yo.rol));
  const actual = visible(pantalla) ? pantalla : 'inici';
  const iniciales = yo.nombre.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div className="min-h-dvh overflow-x-clip">
      {banner}
      <header className="sticky top-0 z-40 border-b border-linha bg-superficie/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2">
          {actual !== 'inici' && (
            <button aria-label="Tornar ar inici" className="grid size-11 place-items-center rounded-full text-marca hover:bg-fons" onClick={() => setPantalla('inici')}><ArrowLeft size={20} /></button>
          )}
          <button className="flex min-h-11 items-center" onClick={() => setPantalla('inici')} aria-label="Inici"><Marca /></button>
          {TITULOS[actual] && <span className="hidden truncate text-sm font-bold text-suau sm:inline">· {TITULOS[actual]}</span>}
          <span className="ml-auto grid size-10 place-items-center rounded-full bg-marca text-xs font-bold text-white" title={yo.nombre}>{iniciales}</span>
          <button aria-label="Barrar session" className="grid size-11 place-items-center rounded-full text-suau ring-1 ring-linha hover:bg-fons" onClick={() => { setYoId(null); setPantalla('inici'); }}>
            <LogOut size={18} />
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-5 pb-28">
        {actual === 'inici' && <Inicio yo={yo} ir={setPantalla} />}
        {actual === 'lista' && <VistaPasarLista key={yo.id} actor={paraLista} />}
        {actual === 'classes' && <MiesClasses key={yo.id} actor={comoMonitor} irLista={() => setPantalla('lista')} />}
        {actual === 'admin' && <Consola />}
      </main>
      {toast}
    </div>
  );
}
