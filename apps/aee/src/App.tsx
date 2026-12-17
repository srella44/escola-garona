import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, ClipboardCheck, HandCoins, House, Menu, Shield, Users, X, type LucideIcon } from 'lucide-react';
import { agendaMonitor, type Actor } from '@garona/reglas-aee';
import { ConPantalla, DatosProvider, hoyInicial, useApp } from './datos';
import { fuente } from './fuente';
import { clavePantalla } from './fuente/tipos';
import { Guardando, Toast, iniciales } from './ui';
import { Creditos } from './Creditos';
import { Acceso, BannerDemo, Marca } from './vistas/Acceso';
import { HojaPerfil } from './vistas/Perfil';
import { Ara } from './vistas/Ara';
import { PasarLista } from './vistas/PasarLista';
import { MonMes } from './vistas/MonMes';
import { VistaFamilias } from './vistas/VistaFamilias';
import { VistaSesiones } from './vistas/VistaSesiones';
import { VistaLiquidaciones } from './vistas/VistaLiquidaciones';
import { VistaConsola } from './vistas/VistaConsola';
import { BarraConsola, COLOR_CONSOLA, MenuLateral, enConsola, type DatosMenu, type Modal } from './menu';
import {
  barraInferior, caraDeVista, caraGuardada, guardarCara, inicioDe, resolverVista, rolesDeCara, tieneInterruptor, type Cara, type PestanaBarra,
} from './navegacion';
import { varCss } from './util';
import { VistaMonitores } from './vistas/VistaMonitores';
import { VistaActividades } from './vistas/VistaActividades';
import { VistaSubstituciones } from './vistas/VistaSubstituciones';
import { VistaInformes } from './vistas/VistaInformes';
import { VistaAsistencia } from './vistas/VistaAsistencia';
import { VistaRegistro } from './vistas/VistaRegistro';
import { VistaCalendario } from './vistas/VistaCalendario';
import { VistaNuevoCurso } from './vistas/VistaNuevoCurso';
import { PantallaActualizacion } from '@garona/actualizacion/react';
import { AvisoInstalar } from '@garona/actualizacion/instalar-react';
import { actualizador } from './version';
import { instalador } from './pwa';

/**
 * Pantallas. «ara» es «Inici», el inicio de quien da clases (también de la administración que da clases); la
 * administración que no da clases tiene su inicio en la Consòla (ADR 0020). Nombres antiguos que se siguen
 * aceptando: «mas» → Consòla; «inici» → el inicio de cada uno (`resolverVista`).
 */
export type Vista = 'ara' | 'mes' | 'inici' | 'familhes' | 'sessions' | 'pagaments' | 'consola' | 'mas'
  | 'monitors' | 'activitats' | 'substitucions' | 'informes' | 'assistencia' | 'registre' | 'calendari' | 'nauCors';
/** Parámetros de navegación (abrir un mes, un filtro, una ficha, una búsqueda, una temporada o una hoja de la Consòla). */
export interface Params { mes?: string; filtro?: string; alumnoId?: string; q?: string; temporadaId?: string; abrir?: Modal }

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
  return <DatosProvider><Marco /><AvisoInstalar instalador={instalador} actualizador={actualizador} marca={<Marca alto={40} />} colores={COLORES_INSTALAR} radio={24} /><Actualizacion /></DatosProvider>;
}

/**
 * Hoja «Ahíger era app ara pantalha d’inici» (ADR 0014): al abrir la app en un teléfono o una tableta sin
 * instalarla (no en la demo). Verde de la AEE para la acción; por debajo de «Ia ua version naua».
 */
const COLORES_INSTALAR = {
  superficie: 'var(--color-superficie)', tinta: 'var(--color-tinta)', suau: 'var(--color-suau)', linha: 'var(--color-linha)',
  suave: 'var(--color-bosc-suau)', accion: 'var(--color-bosc)', textoAccion: '#ffffff',
};

/** Colores de la AEE para la pantalla «Ia ua version naua» (variables del tema de index.css). */
const COLORES_ACTUALIZACION = {
  fondo: 'var(--color-fons)', superficie: 'var(--color-superficie)', tinta: 'var(--color-tinta)', suau: 'var(--color-suau)',
  accion: 'var(--color-marca)', textoAccion: '#ffffff', aviso: 'var(--color-avis)', avisoFondo: 'var(--color-avis-suau)',
};

/**
 * Hay otra versión desplegada (ADR 0011): pantalla completa que obliga a actualizar. Si se está
 * guardando algo, el botón espera a que acabe.
 */
function Actualizacion() {
  const { guardando } = useApp();
  return <PantallaActualizacion actualizador={actualizador} ocupado={guardando > 0} marca={<Marca alto={48} />} colores={COLORES_ACTUALIZACION} />;
}

const ROL_TXT = { Monitor: 'Monitor', 'Administrador AEE': 'Administracion', 'Administrador AEE + Monitor': 'Administracion e monitor' } as const;

/** Curso escolar de hoy («Cors 2026/27»): de setembre a agost. */
function cursoActual(): string {
  const f = hoyInicial();
  const a = Number(f.slice(0, 4)) - (Number(f.slice(5, 7)) < 9 ? 1 : 0);
  return `Cors ${a}/${String(a + 1).slice(2)}`;
}

function Marco() {
  const { perfil: yo, listo, fijarPerfil, salir: salirApp, aviso, cerrarAviso, guardando, cache } = useApp();
  const [vista, setVista] = useState<Vista>('ara');
  const [params, setParams] = useState<Params>({});
  const [listaId, setListaId] = useState<string | null>(null);
  const [perfil, setPerfil] = useState(false);
  // Cajón «Mès» del móvil.
  const [menu, setMenu] = useState(false);
  // Cara de quien es administración y monitor («Monitor» o «Consòla», ADR 0020); recordada en el aparato.
  const [cara, setCara] = useState<Cara>(caraGuardada);
  // Cada navegación (también tocar la sección actual) vuelve a la raíz de la pantalla.
  const [visita, setVisita] = useState(0);
  // Desplazamiento de la pantalla al abrir el pase de lista: al volver, se deja donde estaba.
  const scrollLista = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (listaId || scrollLista.current === null) return;
    window.scrollTo({ top: scrollLista.current });
    scrollLista.current = null;
  }, [listaId]);
  const toast = (conNav: boolean) => <Toast aviso={aviso} deshacer={() => aviso?.deshacer?.()} cerrar={cerrarAviso} conNav={conNav} />;

  if (!listo) return <div className="min-h-dvh bg-fons" aria-busy="true" />;

  if (!yo) {
    return (
      <div className="min-h-dvh overflow-x-clip">
        <BannerDemo />
        <Acceso entrar={p => {
          fijarPerfil(p);
          setListaId(null); setParams({}); setPerfil(false);
          setVista('inici');
        }} />
        {toast(false)}
      </div>
    );
  }

  const admin = yo.admin;
  const imparte = yo.imparte;
  /*
   * Quien es administración y monitor ve UNA cara cada vez (interruptor de la barra superior): la de monitor o la
   * de la Consòla, cada una con los menús de ese rol y nada de la otra. Los demás, su única cara.
   */
  const interruptor = tieneInterruptor({ admin, imparte });
  const roles = rolesDeCara({ admin, imparte }, cara);
  const inicio = inicioDe(roles);
  // Sin administración, la Consòla no existe; sin clases, ni Inici ni Es mies classes (su inicio es la Consòla).
  const actual = resolverVista(vista, roles);
  const ponerCara = (c: Cara) => { setCara(c); guardarCara(c); };
  const nav: Nav = {
    vista: actual, params, yo: { id: yo.id, nombre: yo.nombre, admin: false }, imparte, abrirPerfil: () => setPerfil(true),
    ir: (v, p = {}) => {
      // Un enlace a una pantalla de la otra cara (p. ej. desde la carpeta de pendientes) cambia de cara.
      const c = interruptor ? caraDeVista(v) : null;
      if (c && c !== cara) ponerCara(c);
      scrollLista.current = null; setVista(v); setParams(p); setListaId(null); setMenu(false); setVisita(n => n + 1); window.scrollTo({ top: 0 });
    },
    abrirLista: id => { if (!listaId) scrollLista.current = window.scrollY; setListaId(id); setMenu(false); window.scrollTo({ top: 0 }); },
  };
  // Quien es administrador pasa lista con permisos de administración (puede abrir cualquier sesión).
  const actorLista: Actor = { id: yo.id, nombre: yo.nombre, admin };

  /*
   * El pase de lista va a pantalla completa ENCIMA de la pantalla de la que se viene, que sigue montada (oculta):
   * al volver está como se dejó (filas abiertas, filtros, semana o mes, hoja abierta y desplazamiento), con los
   * datos ya refrescados tras sauvar la lista.
   */
  const pase = listaId && (
    <div className="min-h-dvh overflow-x-clip">
      <BannerDemo />
      <ConPantalla p={{ p: 'lista', id: listaId }}>
        <PasarLista key={listaId} sesionId={listaId} actor={actorLista} volver={() => setListaId(null)} />
      </ConPantalla>
    </div>
  );

  const salir = () => { setListaId(null); setPerfil(false); void salirApp(); };
  const curso = cursoActual();
  const irInicio = () => (actual === inicio ? window.scrollTo({ top: 0, behavior: 'smooth' }) : nav.ir(inicio));
  const consola = roles.admin && enConsola(actual);
  const cambiarCara = (c: Cara) => { if (c === cara) return; ponerCara(c); nav.ir(c === 'monitor' ? 'ara' : 'consola'); };

  /*
   * Acción del día (botón central de la barra inferior y botón grande de la barra lateral):
   * en la cara de monitor, «Passar lista» (abre directamente la clase de ahora o la lista pendiente más
   * reciente; si no hay, su inicio); en la de la Consòla (administración), «Crubar».
   */
  const passarLista = async () => {
    try {
      const d = fuente.leerYa?.({ p: 'ara' }) ?? cache.get(clavePantalla({ p: 'ara' })) ?? await fuente.leer({ p: 'ara' });
      const a = agendaMonitor(d.estado, yo.id, d.ahora);
      const ses = a.foco && (a.foco.fase === 'en-curso' || a.foco.fase === 'lista-pendiente') ? a.foco.ses : a.listasPendientes[0];
      if (ses) { nav.abrirLista(ses.id); return; }
    } catch { /* sin datos: al inicio */ }
    nav.ir(inicio);
  };
  const diaria = roles.imparte
    ? { t: 'Passar lista', icono: ClipboardCheck, hacer: () => void passarLista() }
    : { t: 'Crubar', icono: HandCoins, hacer: () => nav.ir('familhes', { filtro: 'deute' }) };
  const datosMenu: DatosMenu = roles;

  /*
   * Barra inferior (móvil), como la de Scenaris, según la cara (`barraInferior`): monitor «Inici · [Passar lista] ·
   * Es mies classes»; Consòla «Consòla · Familhes · [Crubar] · Sessions · Mès» («Mès» abre el cajón con las secciones de la Consòla).
   */
  const { izquierda, derecha } = barraInferior(roles);
  const ICONO: Record<PestanaBarra['id'], LucideIcon> = { inici: House, mies: CalendarDays, consola: Shield, familhes: Users, sessions: CalendarDays, mas: Menu };
  const columnas = izquierda.length + derecha.length + 1;
  const itemAbajo = (it: PestanaBarra) => {
    const Icono = ICONO[it.id];
    if (it.cajon) {
      return (
        <button key={it.id} type="button" onClick={() => setMenu(true)} aria-expanded={menu} className="flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 text-[11px] font-extrabold text-suau">
          <span className="grid h-8 w-11 place-items-center"><Icono size={20} aria-hidden /></span>{it.t}
        </button>
      );
    }
    const on = it.consola ? consola && actual !== 'familhes' && actual !== 'sessions' : actual === it.v;
    return (
      <button key={it.id} type="button" onClick={() => nav.ir(it.v!)} aria-current={on ? 'page' : undefined} style={it.consola ? varCss('--g', COLOR_CONSOLA) : undefined}
        className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 text-[11px] font-extrabold ${on ? (it.consola ? 'tinta-g' : 'text-bosc') : it.consola ? 'tinta-g' : 'text-suau hover:text-tinta'}`}>
        <span className={`grid h-8 w-11 place-items-center rounded-xl ${on ? (it.consola ? 'fons-g' : 'bg-bosc-suau') : ''}`}><Icono size={20} aria-hidden /></span>
        <span className="max-w-full truncate">{it.t}</span>
      </button>
    );
  };

  return (
    <NavCtx.Provider value={nav}>
      {pase}
      <div className="min-h-dvh overflow-x-clip" hidden={!!listaId}>
        <BannerDemo />
        {/* Barra superior (todas las anchuras, como Scenaris): la marca, «Consòla» si se está en ella, el curso y el perfil. */}
        <header className={`sticky top-0 z-40 border-b-2 bg-fons/90 backdrop-blur ${consola || (interruptor && cara === 'consola') ? 'border-lila/40' : 'border-linha/70'}`}>
          <div className="flex h-16 items-center gap-2 pl-4 pr-2 sm:pr-3">
            <button className="-m-1 shrink-0 rounded-lg p-1" onClick={irInicio} aria-label={inicio === 'ara' ? 'Inici' : 'Consòla'}><Marca alto={40} /></button>
            {consola && !interruptor && (
              <span className="fons-g ml-1 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black uppercase tracking-wide" style={varCss('--g', COLOR_CONSOLA)}>
                <Shield size={13} aria-hidden /> Consòla
              </span>
            )}
            <span className="ml-auto hidden text-xs font-bold text-suau sm:block">{curso}</span>
            {interruptor && <InterruptorCara cara={cara} cambiar={cambiarCara} />}
            <button className={`grid size-12 shrink-0 place-items-center rounded-full hover:bg-superficie ${interruptor ? '' : 'ml-auto sm:ml-0'}`} onClick={() => setPerfil(true)} aria-label={`Eth mèn perfil · ${yo.nombre}`}>
              <span className="grid size-10 place-items-center rounded-full bg-bosc text-sm font-bold text-white" aria-hidden>{iniciales(yo.nombre)}</span>
            </button>
          </div>
        </header>

        <div className="lg:flex">
          {/* Barra lateral (pantallas anchas): «Passar lista» (o «Crubar») grande y el menú (lo de monitor · línea · Consòla). */}
          <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-72 shrink-0 flex-col border-r-2 border-linha bg-superficie/80 lg:flex">
            <div className="px-3 pt-3">
              <button onClick={diaria.hacer} data-accion-dia className="accion-dia flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl px-4 text-[19px] font-extrabold shadow-sm">
                <diaria.icono size={21} aria-hidden /> {diaria.t}
              </button>
            </div>
            <MenuLateral m={datosMenu} />
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            {consola && actual !== 'consola' && <BarraConsola />}
            <main key={visita} className="mx-auto w-full min-w-0 max-w-5xl flex-1 px-4 pb-10 pt-5 lg:px-8 lg:pb-12 lg:pt-6">
              {actual === 'ara' && <Ara />}
              {actual === 'mes' && <MonMes key={yo.id} />}
              {actual === 'familhes' && <VistaFamilias />}
              {actual === 'sessions' && <VistaSesiones />}
              {actual === 'pagaments' && <VistaLiquidaciones />}
              {actual === 'consola' && <VistaConsola />}
              {actual === 'monitors' && <VistaMonitores />}
              {actual === 'activitats' && <VistaActividades />}
              {actual === 'substitucions' && <VistaSubstituciones />}
              {actual === 'informes' && <VistaInformes />}
              {actual === 'assistencia' && <VistaAsistencia />}
              {actual === 'registre' && <VistaRegistro />}
              {actual === 'calendari' && <VistaCalendario />}
              {actual === 'nauCors' && <VistaNuevoCurso />}
            </main>
            <Creditos relleno />
          </div>
        </div>

        {/* Barra inferior (móvil). */}
        <nav aria-label="Seccions" className="nav-baix fixed inset-x-0 bottom-0 z-40 bg-superficie pb-[env(safe-area-inset-bottom)] lg:hidden">
          <div className="mx-auto grid max-w-lg px-1" style={{ gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))` }}>
            {izquierda.map(itemAbajo)}
            <button onClick={diaria.hacer} data-accion-dia className="group relative flex min-h-16 min-w-0 flex-col items-center justify-end pb-2 text-[11px] font-black text-marca">
              <span className="accion-dia nav-fab absolute -top-6 grid size-14 place-items-center rounded-3xl transition group-active:scale-95 motion-reduce:group-active:scale-100">
                <diaria.icono size={26} aria-hidden />
              </span>
              <span className="max-w-full truncate">{diaria.t}</span>
            </button>
            {derecha.map(itemAbajo)}
          </div>
        </nav>
        {/* «Mès» (móvil): las secciones de la Consòla en un cajón (lo demás ya está en la barra y el perfil, arriba). */}
        {menu && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Mès">
            <div className="absolute inset-0 bg-tinta/45" onClick={() => setMenu(false)} />
            <div className="puja absolute inset-y-0 right-0 flex w-80 max-w-[86vw] flex-col rounded-l-[2rem] bg-superficie pb-[env(safe-area-inset-bottom)] shadow-2xl">
              <div className="flex h-16 shrink-0 items-center justify-between pl-4 pr-2">
                <Marca alto={36} />
                <button type="button" aria-label="Barrar eth menú" onClick={() => setMenu(false)} className="grid size-11 place-items-center rounded-2xl hover:bg-fons"><X size={22} /></button>
              </div>
              <MenuLateral m={datosMenu} cajon alNavegar={() => setMenu(false)} />
            </div>
          </div>
        )}
        {perfil && <HojaPerfil perfil={yo} rol={ROL_TXT[yo.rol]} curso={curso} cerrar={() => setPerfil(false)} salir={salir} />}
      </div>
      <Guardando n={guardando} />
      {toast(!listaId)}
    </NavCtx.Provider>
  );
}

/**
 * Interruptor de cara (ADR 0020), en la barra superior en todas las anchuras, solo para quien es administración y
 * monitor: «Monitor» (verde) o «Consòla» (lila). Cambia la app entera y lleva al inicio de esa cara.
 */
function InterruptorCara({ cara, cambiar }: { cara: Cara; cambiar: (c: Cara) => void }) {
  const opciones: { c: Cara; t: string; icono: LucideIcon; on: string }[] = [
    { c: 'monitor', t: 'Monitor', icono: CalendarDays, on: 'bg-bosc text-white' },
    { c: 'consola', t: 'Consòla', icono: Shield, on: 'bg-lila text-white' },
  ];
  return (
    <div role="group" aria-label="Cara dera app" data-testid="interruptor-cara" className="ml-auto flex shrink-0 rounded-2xl bg-superficie p-1 ring-1 ring-linha sm:ml-2">
      {opciones.map(o => (
        <button key={o.c} type="button" aria-pressed={cara === o.c} onClick={() => cambiar(o.c)}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-extrabold transition motion-reduce:transition-none ${cara === o.c ? o.on : 'text-suau hover:text-tinta'}`}>
          <o.icono size={15} aria-hidden className="hidden sm:inline" />{o.t}
        </button>
      ))}
    </div>
  );
}

