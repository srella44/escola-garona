import { createContext, useContext, useState } from 'react';
import { CalendarDays, ClipboardCheck, HandCoins, Home, LogOut, Menu, Users, Wallet, type LucideIcon } from 'lucide-react';
import { agendaMonitor, type Actor } from '@garona/reglas-aee';
import { ConPantalla, DatosProvider, hoyInicial, useApp } from './datos';
import { fuente } from './fuente';
import { clavePantalla } from './fuente/tipos';
import { Guardando, Toast, iniciales } from './ui';
import { Acceso, BannerDemo, Marca } from './vistas/Acceso';
import { HojaPerfil } from './vistas/Perfil';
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
import { VistaCalendario } from './vistas/VistaCalendario';

export type Vista = 'ara' | 'mes' | 'inici' | 'familhes' | 'sessions' | 'pagaments' | 'mas'
  | 'monitors' | 'activitats' | 'substitucions' | 'informes' | 'assistencia' | 'registre' | 'calendari';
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
  /** Hoja «Eth mèn perfil» (cambiar el PIN, salir). */
  abrirPerfil: () => void;
}
const NavCtx = createContext<Nav | null>(null);
export function useNav() {
  const n = useContext(NavCtx);
  if (!n) throw new Error('NavCtx');
  return n;
}

export default function App() {
  return <DatosProvider><Marco /></DatosProvider>;
}

const ITEMS: Record<'monitor' | 'admin', { v: Vista; t: string; icono: LucideIcon }[]> = {
  monitor: [{ v: 'ara', t: 'Inici', icono: Home }, { v: 'mes', t: 'Es mies classes', icono: Wallet }],
  admin: [
    { v: 'inici', t: 'Inici', icono: Home }, { v: 'familhes', t: 'Familhes', icono: Users },
    { v: 'sessions', t: 'Sessions', icono: CalendarDays }, { v: 'pagaments', t: 'Pagaments', icono: Wallet }, { v: 'mas', t: 'Mès', icono: Menu },
  ],
};
const TITULOS: Record<Vista, string> = {
  ara: 'Inici', mes: 'Es mies classes', inici: 'Inici', familhes: 'Familhes', sessions: 'Sessions', pagaments: 'Pagaments', mas: 'Mès',
  monitors: 'Monitors', activitats: 'Activitats', substitucions: 'Substitucions temporaus', informes: 'Informes', assistencia: 'Assisténcia', registre: 'Registre de cambis', calendari: 'Calendari escolar',
};
/** Pantallas de «Mès» que marcan «Mès» en la navegación. */
const DE_MAS: Vista[] = ['monitors', 'activitats', 'substitucions', 'informes', 'assistencia', 'registre', 'calendari'];
/** Pantallas sin título propio: el marco les pone el título grande (como «Convocatòries» en Mister). */
const CON_TITULO: Vista[] = ['familhes', 'sessions', 'pagaments', 'mas', 'mes'];
const ROL_TXT = { Monitor: 'Monitor', 'Administrador AEE': 'Administracion', 'Administrador AEE + Monitor': 'Administracion e monitor' } as const;

/** Curso escolar de hoy («Curs 2026/27»): de setembre a agost. */
function cursoActual(): string {
  const f = hoyInicial();
  const a = Number(f.slice(0, 4)) - (Number(f.slice(5, 7)) < 9 ? 1 : 0);
  return `Curs ${a}/${String(a + 1).slice(2)}`;
}

function Marco() {
  const { perfil: yo, listo, fijarPerfil, salir: salirApp, aviso, cerrarAviso, guardando, cache } = useApp();
  const [vista, setVista] = useState<Vista>('ara');
  const [params, setParams] = useState<Params>({});
  const [listaId, setListaId] = useState<string | null>(null);
  const [perfil, setPerfil] = useState(false);
  // Cada navegación (también tocar la sección actual) vuelve a la raíz de la pantalla.
  const [visita, setVisita] = useState(0);
  const toast = (conNav: boolean) => <Toast aviso={aviso} deshacer={() => aviso?.deshacer?.()} cerrar={cerrarAviso} conNav={conNav} />;

  if (!listo) return <div className="min-h-dvh bg-fons" aria-busy="true" />;

  if (!yo) {
    return (
      <div className="min-h-dvh overflow-x-clip">
        <BannerDemo />
        <Acceso entrar={p => {
          fijarPerfil(p);
          setListaId(null); setParams({}); setPerfil(false);
          setVista(p.admin ? 'inici' : 'ara');
        }} />
        {toast(false)}
      </div>
    );
  }

  const admin = yo.admin;
  const imparte = yo.imparte;
  const items = admin ? ITEMS.admin : ITEMS.monitor;
  // Administración + monitor: también puede abrir «Ara» (sus clases) desde «Mès»/el inicio.
  const permitida = (v: Vista) => (admin ? (v !== 'ara' || imparte) && (v !== 'mes' || imparte) : v === 'ara' || v === 'mes');
  const actual: Vista = permitida(vista) ? vista : items[0].v;
  const marcada = DE_MAS.includes(actual) || (admin && (actual === 'mes' || actual === 'ara')) ? 'mas' : actual;
  const nav: Nav = {
    vista: actual, params, yo: { id: yo.id, nombre: yo.nombre, admin: false }, imparte, abrirPerfil: () => setPerfil(true),
    ir: (v, p = {}) => { setVista(v); setParams(p); setListaId(null); setVisita(n => n + 1); window.scrollTo({ top: 0 }); },
    abrirLista: id => { setListaId(id); window.scrollTo({ top: 0 }); },
  };
  // Quien es administrador pasa lista con permisos de administración (puede abrir cualquier sesión).
  const actorLista: Actor = { id: yo.id, nombre: yo.nombre, admin };

  if (listaId) {
    return (
      <NavCtx.Provider value={nav}>
        <div className="min-h-dvh overflow-x-clip">
          <BannerDemo />
          <ConPantalla p={{ p: 'lista', id: listaId }}>
            <PasarLista key={listaId} sesionId={listaId} actor={actorLista} volver={() => setListaId(null)} />
          </ConPantalla>
          <Guardando n={guardando} />
          {toast(false)}
        </div>
      </NavCtx.Provider>
    );
  }

  const salir = () => { setListaId(null); setPerfil(false); void salirApp(); };
  const curso = cursoActual();
  const irInicio = () => (actual === items[0].v ? window.scrollTo({ top: 0, behavior: 'smooth' }) : nav.ir(items[0].v));
  const contexto = <span className="block truncate text-xs text-suau">{curso} · <b className="font-semibold text-tinta">{ROL_TXT[yo.rol]}</b></span>;

  /*
   * Acción del día (botón central de la barra inferior y botón grande de la barra lateral):
   * quien da clases, «Passar lista» (abre directamente la clase de ahora o la lista pendiente más
   * reciente; si no hay, su inicio); la administración que no da clases, «Crubar».
   */
  const passarLista = async () => {
    try {
      const d = fuente.leerYa?.({ p: 'ara' }) ?? cache.get(clavePantalla({ p: 'ara' })) ?? await fuente.leer({ p: 'ara' });
      const a = agendaMonitor(d.estado, yo.id, d.ahora);
      const ses = a.foco && (a.foco.fase === 'en-curso' || a.foco.fase === 'lista-pendiente') ? a.foco.ses : a.listasPendientes[0];
      if (ses) { nav.abrirLista(ses.id); return; }
    } catch { /* sin datos: al inicio */ }
    nav.ir(admin ? 'ara' : items[0].v);
  };
  const diaria = imparte
    ? { t: 'Passar lista', icono: ClipboardCheck, hacer: () => void passarLista() }
    : { t: 'Crubar', icono: HandCoins, hacer: () => nav.ir('familhes', { filtro: 'deute' }) };
  // Barra inferior: dos secciones a cada lado del botón central; «Mès» de la administración va arriba.
  const abajo = items.filter(it => it.v !== 'mas');
  const mitad = Math.ceil(abajo.length / 2);
  const itemAbajo = (it: (typeof items)[number]) => {
    const on = marcada === it.v;
    return (
      <button key={it.v} onClick={() => nav.ir(it.v)} aria-current={on ? 'page' : undefined}
        className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${on ? 'text-bosc' : 'text-suau hover:text-tinta'}`}>
        <span className={`grid h-7 w-12 place-items-center rounded-full ${on ? 'bg-bosc-suau' : ''}`}><it.icono size={20} aria-hidden /></span>
        <span className="max-w-full truncate">{it.t}</span>
      </button>
    );
  };

  return (
    <NavCtx.Provider value={nav}>
      <div className="min-h-dvh overflow-x-clip">
        <BannerDemo />
        {/* Barra lateral (escritorio): marca y contexto arriba, secciones, y quién ha entrado abajo. */}
        <div className="lg:flex lg:bg-[linear-gradient(to_right,var(--color-superficie)_16rem,var(--color-linha)_16rem,var(--color-linha)_calc(16rem+1px),transparent_calc(16rem+1px))]">
        <aside className="sticky top-0 z-30 hidden h-dvh w-64 shrink-0 flex-col border-r border-linha bg-superficie lg:flex">
          <div className="border-b border-linha px-5 pb-4 pt-5">
            <button className="-m-1 rounded-lg p-1" onClick={irInicio} aria-label="Inici"><Marca alto={48} /></button>
            <div className="mt-2">{contexto}</div>
          </div>
          <div className="px-3 pt-3">
            <button onClick={diaria.hacer} className="flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-marca-clar px-4 text-[19px] font-extrabold text-white shadow-sm hover:bg-[#e35d2a]">
              <diaria.icono size={21} aria-hidden /> {diaria.t}
            </button>
          </div>
          <nav aria-label="Seccions" className="flex-1 space-y-1 overflow-y-auto p-3">
            {items.map(it => {
              const on = marcada === it.v;
              return (
                <button key={it.v} onClick={() => nav.ir(it.v)} aria-current={on ? 'page' : undefined}
                  className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold ${on ? 'bg-bosc-suau text-tinta shadow-[inset_4px_0_0_var(--color-bosc)]' : 'text-tinta hover:bg-fons'}`}>
                  <it.icono size={19} aria-hidden className={on ? 'text-bosc' : 'text-suau'} />{it.t}
                </button>
              );
            })}
          </nav>
          <div className="flex items-center gap-2 border-t border-linha p-3">
            <button className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-1 text-left hover:bg-fons" onClick={() => setPerfil(true)} aria-label={`Eth mèn perfil · ${yo.nombre}`}>
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-bosc text-xs font-bold text-white" aria-hidden>{iniciales(yo.nombre)}</span>
              <span className="min-w-0"><span className="block truncate text-sm font-semibold">{yo.nombre}</span><span className="block text-xs text-suau">{ROL_TXT[yo.rol]}</span></span>
            </button>
            <button aria-label="Barrar session" title="Barrar session" className="grid size-11 shrink-0 place-items-center rounded-xl text-suau hover:bg-fons" onClick={salir}><LogOut size={18} /></button>
          </div>
        </aside>

        {/* Cabecera (móvil): marca con el curso y el perfil. */}
        <header className="sticky top-0 z-40 border-b border-linha bg-superficie/95 backdrop-blur lg:hidden">
          <div className="flex items-center gap-1 py-2 pl-4 pr-2">
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-3">
                <button className="-m-1 shrink-0 rounded-lg p-1" onClick={irInicio} aria-label="Inici"><Marca /></button>
                <div className="min-w-0 leading-tight"><span className="block truncate text-xs font-bold text-tinta">{curso}</span><span className="block truncate text-xs text-suau">{ROL_TXT[yo.rol]}</span></div>
              </div>
            </div>
            {items.some(it => it.v === 'mas') && (
              <nav aria-label="Seccions">
                <button onClick={() => nav.ir('mas')} aria-current={marcada === 'mas' ? 'page' : undefined}
                  className={`flex h-12 w-12 flex-col items-center justify-center rounded-xl text-[10px] font-bold ${marcada === 'mas' ? 'bg-bosc-suau text-bosc' : 'text-suau hover:bg-fons'}`}>
                  <Menu size={19} aria-hidden />Mès
                </button>
              </nav>
            )}
            <button className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-fons" onClick={() => setPerfil(true)} aria-label={`Eth mèn perfil · ${yo.nombre}`}>
              <span className="grid size-9 place-items-center rounded-full bg-bosc text-xs font-bold text-white" aria-hidden>{iniciales(yo.nombre)}</span>
            </button>
            <button aria-label="Barrar session" title="Barrar session" className="grid size-11 shrink-0 place-items-center rounded-full text-suau hover:bg-fons" onClick={salir}>
              <LogOut size={18} />
            </button>
          </div>
        </header>

        <div className="min-w-0 flex-1">
          <main key={visita} className="mx-auto min-w-0 max-w-5xl px-4 pb-8 pt-5 lg:px-8 lg:pb-10 lg:pt-8">
            {CON_TITULO.includes(actual) && <h1 className="mb-4 text-2xl font-bold tracking-tight">{TITULOS[actual]}</h1>}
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
            {actual === 'calendari' && <VistaCalendario />}
          </main>
          <p className="pb-28 text-center text-xs text-suau lg:pb-8">AEE Escòla Garona · Desvolopat per Prètzhèt Digitau</p>
        </div>
        </div>

        {/* Barra inferior (móvil): secciones con su texto y, en el centro, el botón redondo de la acción del día. */}
        <nav aria-label="Seccions" className="fixed inset-x-0 bottom-0 z-40 border-t border-linha bg-superficie/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          <div className="mx-auto grid max-w-xl" style={{ gridTemplateColumns: `repeat(${abajo.length + 1}, minmax(0, 1fr))` }}>
            {abajo.slice(0, mitad).map(itemAbajo)}
            <button onClick={diaria.hacer} className="group flex min-h-16 flex-col items-center justify-end gap-0.5 pb-1.5 text-[11px] font-extrabold text-marca">
              <span className="-mt-7 grid size-16 place-items-center rounded-full bg-marca-clar text-white shadow-lg shadow-marca/30 ring-4 ring-superficie transition group-hover:bg-[#e35d2a] group-active:scale-95 motion-reduce:group-active:scale-100">
                <diaria.icono size={28} aria-hidden />
              </span>
              {diaria.t}
            </button>
            {abajo.slice(mitad).map(itemAbajo)}
          </div>
        </nav>
        <Guardando n={guardando} />
        {toast(true)}
        {perfil && <HojaPerfil perfil={yo} cerrar={() => setPerfil(false)} salir={salir} />}
      </div>
    </NavCtx.Provider>
  );
}
