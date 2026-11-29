import { createContext, useContext, useState } from 'react';
import { CalendarDays, Clock, Home, LogOut, Menu, Users, Wallet, type LucideIcon } from 'lucide-react';
import { AHORA_DEMO } from './demo/semilla';
import { DemoProvider, useDemo } from './demo/store';
import { fijarAdministrador } from './demo/semilla';
import { esAdminRol, esMonitorQueImparte, fechaTxt, monitor, type Actor } from '@garona/reglas-aee';
import { Toast, iniciales } from './ui';
import { Acceso, Marca } from './vistas/Acceso';
import { Ara } from './vistas/Ara';
import { PasarLista } from './vistas/PasarLista';
import { MonMes } from './vistas/MonMes';
import { InicioAdmin } from './vistas/InicioAdmin';
import { VistaFamilias } from './vistas/VistaFamilias';
import { VistaSesiones } from './vistas/VistaSesiones';
import { VistaLiquidaciones } from './vistas/VistaLiquidaciones';
import { VistaMas } from './vistas/VistaMas';
import { VistaMonitores } from './vistas/VistaMonitores';
import { VistaActividades } from './vistas/VistaActividades';
import { VistaSubstituciones } from './vistas/VistaSubstituciones';
import { VistaInformes } from './vistas/VistaInformes';
import { VistaAsistencia } from './vistas/VistaAsistencia';
import { VistaRegistro } from './vistas/VistaRegistro';

export type Vista = 'ara' | 'mes' | 'inici' | 'familhes' | 'sessions' | 'pagaments' | 'mas'
  | 'monitors' | 'activitats' | 'substitucions' | 'informes' | 'assistencia' | 'registre';
/** Parámetros de navegación (abrir un mes, un filtro o una ficha directamente desde una tarea). */
export interface Params { mes?: string; filtro?: string; alumnoId?: string }

interface Nav {
  vista: Vista; params: Params;
  ir: (v: Vista, p?: Params) => void;
  /** Abre el pase de lista de una sesión a pantalla completa; al volver, regresa a donde estaba. */
  abrirLista: (sesionId: string) => void;
  yo: Actor;
  /** Persona que además imparte clases (rol monitor o administrador + monitor). */
  imparte: boolean;
}
const NavCtx = createContext<Nav | null>(null);
export function useNav() {
  const n = useContext(NavCtx);
  if (!n) throw new Error('NavCtx');
  return n;
}

export default function App() {
  return <DemoProvider><Marco /></DemoProvider>;
}

const ITEMS: Record<'monitor' | 'admin', { v: Vista; t: string; icono: LucideIcon }[]> = {
  monitor: [{ v: 'ara', t: 'Ara', icono: Clock }, { v: 'mes', t: 'Eth mèn mes', icono: Wallet }],
  admin: [
    { v: 'inici', t: 'Inici', icono: Home }, { v: 'familhes', t: 'Familhes', icono: Users },
    { v: 'sessions', t: 'Sessions', icono: CalendarDays }, { v: 'pagaments', t: 'Pagaments', icono: Wallet }, { v: 'mas', t: 'Mès', icono: Menu },
  ],
};
const TITULOS: Record<Vista, string> = {
  ara: 'Ara', mes: 'Eth mèn mes', inici: 'Inici', familhes: 'Familhes', sessions: 'Sessions', pagaments: 'Pagaments', mas: 'Mès',
  monitors: 'Monitors', activitats: 'Activitats', substitucions: 'Substitucions temporaus', informes: 'Informes', assistencia: 'Assisténcia', registre: 'Registre de cambis',
};
/** Pantallas de «Mès» que marcan «Mès» en la navegación. */
const DE_MAS: Vista[] = ['monitors', 'activitats', 'substitucions', 'informes', 'assistencia', 'registre'];

function Marco() {
  const { estado, aviso, deshacerAviso, cerrarAviso } = useDemo();
  const [yoId, setYoId] = useState<string | null>(null);
  const [vista, setVista] = useState<Vista>('ara');
  const [params, setParams] = useState<Params>({});
  const [listaId, setListaId] = useState<string | null>(null);
  // Cada navegación (también tocar la sección actual) vuelve a la raíz de la pantalla.
  const [visita, setVisita] = useState(0);
  const yo = yoId ? monitor(estado, yoId) : undefined;

  const banner = (
    <div className="bg-acent px-4 py-1 text-center text-xs font-semibold text-marca-fosc">
      DEMO · donades ficticies · ara ei {fechaTxt(AHORA_DEMO.fecha)}, {AHORA_DEMO.hora}
    </div>
  );

  if (!yo) {
    return (
      <div className="min-h-dvh overflow-x-clip">
        {banner}
        <Acceso entrar={id => {
          const m = monitor(estado, id);
          if (m && esAdminRol(m.rol)) fijarAdministrador(m.id, m.nombre);
          setYoId(id); setListaId(null); setParams({});
          setVista(m && esAdminRol(m.rol) ? 'inici' : 'ara');
        }} />
        <Toast aviso={aviso} deshacer={deshacerAviso} cerrar={cerrarAviso} conNav={false} />
      </div>
    );
  }

  const admin = esAdminRol(yo.rol);
  const imparte = esMonitorQueImparte(yo);
  const items = admin ? ITEMS.admin : ITEMS.monitor;
  const permitida = (v: Vista) => (admin ? v !== 'ara' && (v !== 'mes' || imparte) : v === 'ara' || v === 'mes');
  const actual: Vista = permitida(vista) ? vista : items[0].v;
  const marcada = DE_MAS.includes(actual) || (admin && actual === 'mes') ? 'mas' : actual;
  const nav: Nav = {
    vista: actual, params, yo: { id: yo.id, nombre: yo.nombre, admin: false }, imparte,
    ir: (v, p = {}) => { setVista(v); setParams(p); setListaId(null); setVisita(n => n + 1); window.scrollTo({ top: 0 }); },
    abrirLista: id => { setListaId(id); window.scrollTo({ top: 0 }); },
  };
  // Quien es administrador pasa lista con permisos de administración (puede abrir cualquier sesión).
  const actorLista: Actor = { id: yo.id, nombre: yo.nombre, admin };

  if (listaId && estado.sesiones.some(x => x.id === listaId)) {
    return (
      <NavCtx.Provider value={nav}>
        <div className="min-h-dvh overflow-x-clip">
          {banner}
          <PasarLista key={listaId} sesionId={listaId} actor={actorLista} volver={() => setListaId(null)} />
          <Toast aviso={aviso} deshacer={deshacerAviso} cerrar={cerrarAviso} conNav={false} />
        </div>
      </NavCtx.Provider>
    );
  }

  const salir = () => { setYoId(null); setListaId(null); };
  const navegacion = (
    <>
      {items.map(it => {
        const on = marcada === it.v;
        return (
          <button key={it.v} onClick={() => nav.ir(it.v)} aria-current={on ? 'page' : undefined}
            className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold lg:min-h-11 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-sm ${on ? 'text-marca lg:bg-marca-suau lg:text-marca-fosc' : 'text-suau hover:text-tinta lg:hover:bg-fons'}`}>
            <span className={`grid h-7 w-12 place-items-center rounded-full lg:h-auto lg:w-auto ${on ? 'bg-marca-suau lg:bg-transparent' : ''}`}><it.icono size={20} aria-hidden /></span>
            {it.t}
          </button>
        );
      })}
    </>
  );

  return (
    <NavCtx.Provider value={nav}>
      <div className="min-h-dvh overflow-x-clip">
        {banner}
        <header className="sticky top-0 z-40 border-b border-linha bg-superficie/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-1.5">
            <button className="flex min-h-11 items-center" onClick={() => nav.ir(items[0].v)} aria-label="Inici"><Marca /></button>
            <h1 className="min-w-0 truncate text-base font-extrabold lg:hidden">{TITULOS[actual]}</h1>
            <span className="ml-auto hidden text-sm font-semibold text-suau sm:inline">{yo.nombre}</span>
            <span className="ml-auto grid size-9 shrink-0 place-items-center rounded-full bg-marca text-xs font-bold text-white sm:hidden" title={yo.nombre} aria-hidden>{iniciales(yo.nombre)}</span>
            <button aria-label="Barrar session" title="Barrar session" className="grid size-11 shrink-0 place-items-center rounded-full text-suau hover:bg-fons" onClick={salir}>
              <LogOut size={18} />
            </button>
          </div>
        </header>
        <div className="mx-auto flex max-w-6xl gap-6 lg:px-4">
          <nav aria-label="Seccions" className="hidden w-52 shrink-0 lg:block">
            <div className="sticky top-20 flex flex-col gap-1 pt-5">{navegacion}</div>
          </nav>
          <main key={visita} className="min-w-0 flex-1 px-4 pb-28 pt-4 lg:px-0 lg:pb-10 lg:pt-5">
            {actual === 'ara' && <Ara />}
            {actual === 'mes' && <MonMes key={yo.id} />}
            {actual === 'inici' && <InicioAdmin />}
            {actual === 'familhes' && <VistaFamilias />}
            {actual === 'sessions' && <VistaSesiones />}
            {actual === 'pagaments' && <VistaLiquidaciones />}
            {actual === 'mas' && <VistaMas />}
            {actual === 'monitors' && <VistaMonitores />}
            {actual === 'activitats' && <VistaActividades />}
            {actual === 'substitucions' && <VistaSubstituciones />}
            {actual === 'informes' && <VistaInformes />}
            {actual === 'assistencia' && <VistaAsistencia />}
            {actual === 'registre' && <VistaRegistro />}
          </main>
        </div>
        <nav aria-label="Seccions" className="fixed inset-x-0 bottom-0 z-40 border-t border-linha bg-superficie pb-[env(safe-area-inset-bottom)] lg:hidden">
          <div className="mx-auto flex max-w-xl px-1">{navegacion}</div>
        </nav>
        <Toast aviso={aviso} deshacer={deshacerAviso} cerrar={cerrarAviso} conNav />
      </div>
    </NavCtx.Provider>
  );
}
