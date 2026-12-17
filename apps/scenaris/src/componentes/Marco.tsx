import { useState } from 'react';
import {
  Bell, BookOpen, School, ChartColumn, ChevronDown, ClipboardCheck, ClipboardList, FileText, GraduationCap, House, LayoutGrid,
  Menu, Plus, Settings2, Shield, Star, Trash2, UserRound, Users, X,
} from 'lucide-react';
import { useSesion, type Ruta } from '../sesion';
import { Perfil } from './Perfil';
import { Modal } from '../ui';
import { clasesTutor, esDireccion, puedeAsignar, type Docente, type RolDocente , pl } from '@garona/reglas-escenarios';
import { tareasDocente } from './Tareas';
import { ChipEtapa } from './Escenario';
import { useDatos } from '../datos';
import { fuente } from '../fuente';
import { mensajeError } from '../fuente/tipos';
import { SECCIONES } from '../vistas/consola/Consola';
import logoEscola from '../../public/logo-escola-garona.webp';

export const ROL: Record<RolDocente, string> = { admin: 'Administracion', direccio: 'Direccion', mestre: 'Mèstre' };

/**
 * Logo de l'Escòla Garona (montañas y río dibujados a mano; WebP 519×200 con transparencia, el doble de lo
 * que se ve). Se importa (no `/logo-…` a pelo): en la app va a /assets con hash (la carcasa del service
 * worker) y en la demo de un solo fichero queda dentro del HTML.
 * `decorativo`: el nombre de la escuela ya está escrito al lado (alt vacío y oculto a los lectores).
 */
export function LogoEscola({ className = '', decorativo = false }: { className?: string; decorativo?: boolean }) {
  return (
    <img src={logoEscola} width={519} height={200} alt={decorativo ? '' : 'Escòla Garona'} aria-hidden={decorativo || undefined}
      draggable={false} data-testid="logo-escola" className={`w-auto max-w-none shrink-0 select-none ${className}`} />
  );
}

/**
 * Logo: estrella sobre amarillo, un poco girada (propuesta D), y «Scenaris». Debajo, `subtitulo` en texto
 * (la web del alumnado); sin él, al lado, el logo de l'Escòla Garona (sustituye al texto «Escòla Garona»),
 * salvo con `escola={false}` (donde el logo grande ya está en la pantalla).
 */
export function Logo({ subtitulo, escola = true }: { subtitulo?: string; escola?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 min-[390px]:gap-2.5">
      <span className="inclinat-e grid size-8 shrink-0 min-[360px]:size-10 place-items-center rounded-[14px] bg-sorelh text-tinta shadow-[0_6px_14px_-8px_rgb(38_48_74/0.6)]"><Star size={22} strokeWidth={2.4} /></span>
      <span className="leading-tight">
        <span className="block text-sm font-black text-tinta min-[360px]:text-base">Scenaris</span>
        {subtitulo && <span className="block text-xs font-semibold text-suau">{subtitulo}</span>}
      </span>
      {!subtitulo && escola && (
        <>
          <span className="hidden h-8 w-0.5 shrink-0 rounded-full bg-linha min-[390px]:block" aria-hidden />
          <LogoEscola className="h-[18px] min-[360px]:h-6 min-[420px]:h-8 sm:h-9" />
        </>
      )}
    </span>
  );
}

/** Franja de la demo: persona y web del alumnado. No existe en la app real. */
export function FranjaDemo({ persona, personas, alPersona, alumnat, alAlumnat }: {
  persona: string; personas: Docente[]; alPersona: (id: string) => void; alumnat: boolean; alAlumnat: () => void;
}) {
  return (
    <div className="bg-tinta text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-1.5">
        <p className="mr-auto text-xs font-extrabold">DEMO · donades ficticies en memòria</p>
        {!alumnat && (
          <label className="flex items-center gap-1.5 text-xs font-semibold">
            <span className="sr-only sm:not-sr-only">Entrar coma</span>
            <select value={persona} onChange={e => alPersona(e.target.value)} aria-label="Demo · entrar coma"
              className="min-h-11 max-w-44 rounded-2xl bg-white px-2 text-sm font-bold text-tinta">
              {personas.map(d => <option key={d.id} value={d.id}>{d.nombre} · {ROL[d.rol]}</option>)}
            </select>
          </label>
        )}
        <button type="button" onClick={alAlumnat} className="min-h-11 rounded-2xl bg-sorelh px-3 text-sm font-extrabold text-tinta">
          {alumnat ? 'Tornar ath professorat' : 'Web der alumnat'}
        </button>
      </div>
    </div>
  );
}

/** Avisos ya vistos (por docente; solo en este navegador). */
const CLAU_VISTS = (id: string) => `scenaris-avisos-vists-${id}`;
function leerVistos(id: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(CLAU_VISTS(id)) ?? '[]') as string[]); } catch { return new Set(); }
}
function guardarVistos(id: string, ks: string[]) {
  try { localStorage.setItem(CLAU_VISTS(id), JSON.stringify(ks.slice(-200))); } catch { /* sin almacenamiento: se vuelven a contar */ }
}

export function BarraSuperior() {
  const { estado, yo, pendientes, avisar } = useDatos();
  const { ir, ruta, salir } = useSesion();
  const [verAvisos, setVerAvisos] = useState(false);
  // Avisos borrados por este docente (en el servidor; aquí también al momento, sin esperar a recargar).
  const [borrados, setBorrados] = useState<Set<string>>(new Set());
  const descartados = new Set([...(estado.avisosDescartados ?? []), ...borrados]);
  // La campana: las mismas tareas que «Per hèr» (y la de «Ara»), cada una con su pantalla, menos las borradas.
  const avisos = tareasDocente(estado, yo).filter(a => !descartados.has(a.k));
  const borrar = (ks: string[]) => {
    if (!ks.length) return;
    setBorrados(b => new Set([...b, ...ks]));
    fuente.descartarAvisos(ks).catch(e => {
      setBorrados(b => new Set([...b].filter(k => !ks.includes(k))));
      avisar('error', mensajeError(e));
    });
  };
  const [vistos, setVistos] = useState(() => leerVistos(yo.id));
  const nuevos = avisos.filter(a => !vistos.has(a.k));
  const [nuevosAlAbrir, setNuevosAlAbrir] = useState<Set<string>>(new Set());
  const abrirAvisos = () => {
    setNuevosAlAbrir(new Set(nuevos.map(a => a.k)));
    const todos = [...new Set([...vistos, ...avisos.map(a => a.k)])];
    guardarVistos(yo.id, todos);
    setVistos(new Set(todos));
    setVerAvisos(true);
  };
  const asignar = puedeAsignar(estado, yo);
  const [perfil, setPerfil] = useState(false);
  return (
    <>
      <header className="sticky top-0 z-40 border-b-2 border-linha/70 bg-fons/90 backdrop-blur">
        <div className="flex h-16 items-center gap-1 px-3 sm:px-4">
          <Logo />
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {pendientes > 0 && <span className="absolute top-full right-2 rounded-b-xl bg-superficie px-2 py-1 text-xs font-semibold text-suau shadow-sm sm:static sm:bg-transparent sm:shadow-none" role="status">Sauvant…</span>}
            {asignar && (
              <button type="button" aria-label="Assignar scenaris" title="Assignar scenaris"
                onClick={() => ruta.v !== 'eleccions' && ir({ v: 'eleccions' })}
                className={`grid size-11 place-items-center rounded-2xl text-tinta hover:bg-tinta/5 ${ruta.v === 'eleccions' ? 'bg-sorelh' : ''}`}><Plus size={22} /></button>
            )}
            <button type="button" aria-label={`Avisos (${pl(nuevos.length, 'nau', 'naui')} de ${avisos.length})`} onClick={abrirAvisos}
              className="relative grid size-11 place-items-center rounded-2xl text-tinta hover:bg-tinta/5">
              <Bell size={21} />
              {nuevos.length > 0 && (
                <span className="absolute top-1 right-1 grid min-w-5 place-items-center rounded-full bg-error-viu px-1 text-[11px] font-extrabold text-white" data-testid="avisos-naui">{nuevos.length}</span>
              )}
            </button>
            <button type="button" aria-label={`Eth mèn perfil · ${yo.nombre}`} onClick={() => setPerfil(true)}
              className="ml-1 grid size-11 place-items-center rounded-full bg-blau-suau text-sm font-black text-blau hover:brightness-95">
              {yo.nombre.replace(/[^\p{L}\s]/gu, '').split(/\s+/).filter(Boolean).map(x => x[0]).join('').slice(0, 2).toUpperCase()}
            </button>
          </div>
        </div>
      </header>
      {perfil && <Perfil onCerrar={() => setPerfil(false)} salir={salir} />}
      {verAvisos && (
        <Modal titulo="Avisos" onCerrar={() => setVerAvisos(false)}>
          {!avisos.length && <p className="text-sm text-suau">Arren entà ara: non i a avisos.</p>}
          <ul className="space-y-2" aria-label="Lista d’avisos">
            {avisos.map(a => (
              <li key={a.k} className="flex items-center gap-1">
                <button type="button" onClick={() => { setVerAvisos(false); ir(a.r); }}
                  className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl border-2 border-linha px-3 py-2 text-left hover:bg-fons">
                  {a.icono}
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-1.5"><span className="truncate text-sm font-extrabold">{a.t}</span><ChipEtapa etapa={a.etapa} /></span>
                    <span className="block truncate text-xs text-suau">{a.d}</span>
                  </span>
                  {nuevosAlAbrir.has(a.k) && <span className="shrink-0 rounded-full bg-error-viu px-2 py-0.5 text-[11px] font-black text-white">NAU</span>}
                </button>
                <button type="button" aria-label={`Esborrar er avís: ${a.t}`} title="Esborrar" onClick={() => borrar([a.k])}
                  className="grid size-11 shrink-0 place-items-center rounded-2xl text-suau hover:bg-fons hover:text-tinta"><X size={18} /></button>
              </li>
            ))}
          </ul>
          {avisos.length > 0 && (
            <div className="mt-3 flex items-center justify-between gap-2 border-t-2 border-linha pt-3">
              <p className="text-xs text-suau">Un avís esborrat non torne enquia que cambie era situacion.</p>
              <button type="button" onClick={() => borrar(avisos.map(a => a.k))}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-2xl border-2 border-linha px-3 text-sm font-extrabold hover:bg-fons"><Trash2 size={16} /> Esborrar totes</button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}

type Entrada = { t: string; icono: typeof House; ruta: Ruta; activa: (r: Ruta) => boolean };

/** Pantallas de trabajo concentrado: sin barra inferior (llevan su propia barra de acción abajo). */
export const sinNavInferior = (r: Ruta) => r.v === 'ficha' || r.v === 'indicador' || r.v === 'cEscenari';

/**
 * Las cuatro pestañas de la barra inferior (la del centro, elevada, es la tarea principal), las mismas para
 * todo el profesorado: la dirección también imparte escenarios. La gestión (web del alumnado, trimestres,
 * cuentas, configuración, progreso por clase y docente) está en «Mès › Consòla», solo para dirección.
 */
const PESTANAS: { t: string; icono: typeof House; r: Ruta; activa: (x: Ruta) => boolean }[] = [
  { t: 'Inici', icono: House, r: { v: 'inici' }, activa: x => x.v === 'inici' },
  { t: 'Classes', icono: School, r: { v: 'alumnat' }, activa: x => ['alumnat', 'clase', 'tutoria'].includes(x.v) },
  { t: 'Avalorar', icono: ClipboardCheck, r: { v: 'avalorar' }, activa: x => x.v === 'avalorar' || x.v === 'indicador' },
  { t: 'Informes', icono: FileText, r: { v: 'informes' }, activa: x => ['informes', 'informe', 'estadisticas'].includes(x.v) },
];

/**
 * Barra inferior en el móvil, por tareas: Inici · Classes · [Avalorar] · Informes · Mès.
 * «Mès» abre el menú completo (con la Consòla para la dirección): nada queda inaccesible.
 */
export function NavInferior() {
  const { ruta, raiz } = useSesion();
  const [menu, setMenu] = useState(false);
  const [a, b, centro, d] = PESTANAS;
  const Boto = ({ it }: { it: (typeof PESTANAS)[number] }) => {
    const act = it.activa(ruta);
    return (
      <button type="button" onClick={() => raiz(it.r)} aria-current={act ? 'page' : undefined}
        className={`flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-extrabold ${act ? 'text-tinta' : 'text-suau'}`}>
        <span className={`grid h-8 w-11 place-items-center rounded-xl ${act ? 'bg-sorelh' : ''}`}><it.icono size={20} /></span>
        <span className="max-w-full truncate">{it.t}</span>
      </button>
    );
  };
  if (sinNavInferior(ruta)) return null;
  const actCentro = centro.activa(ruta);
  return (
    <>
      <nav aria-label="Navegacion rapida" className="nav-baix fixed inset-x-0 bottom-0 z-40 bg-superficie pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto flex max-w-lg items-stretch px-1">
          <Boto it={a} />
          <Boto it={b} />
          <button type="button" onClick={() => raiz(centro.r)} aria-current={actCentro ? 'page' : undefined}
            className="relative flex min-h-16 min-w-0 flex-1 flex-col items-center justify-end pb-2 text-[11px] font-black text-irange-fosc">
            <span className="nav-fab absolute -top-6 grid size-14 place-items-center rounded-3xl bg-irange text-irange-tinta"><centro.icono size={26} strokeWidth={2.3} /></span>
            <span className="max-w-full truncate">{centro.t}</span>
          </button>
          <Boto it={d} />
          <button type="button" onClick={() => setMenu(true)} className="flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-extrabold text-suau">
            <span className="grid h-8 w-11 place-items-center"><Menu size={20} /></span>Mès
          </button>
        </div>
      </nav>
      {menu && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-tinta/45" onClick={() => setMenu(false)} />
          <div className="puja absolute inset-y-0 right-0 flex w-80 max-w-[86vw] flex-col rounded-l-[2rem] bg-superficie shadow-2xl">
            <div className="flex h-16 items-center justify-between px-4">
              <Logo />
              <button type="button" aria-label="Barrar eth menú" onClick={() => setMenu(false)} className="grid size-11 place-items-center rounded-2xl hover:bg-fons"><X size={22} /></button>
            </div>
            <MenuLateral alNavegar={() => setMenu(false)} />
          </div>
        </div>
      )}
    </>
  );
}

/** Grupos del menú abiertos o cerrados (por dispositivo). */
const CLAU_MENU = 'scenaris-menu-grops';
function leerMenu(): Record<string, boolean> {
  try { return JSON.parse(localStorage.getItem(CLAU_MENU) ?? '{}') as Record<string, boolean>; } catch { return {}; }
}
function guardarMenu(m: Record<string, boolean>) {
  try { localStorage.setItem(CLAU_MENU, JSON.stringify(m)); } catch { /* sin almacenamiento: cerrados por defecto */ }
}

/** Color de cada grupo del menú (paleta D): icono, barra izquierda y fondo suave; también en el activo. */
const COLOR_GRUPO = { avaloracion: '#2b59c3', classes: '#17804e', seguiment: '#5647af', consola: '#c75a00' } as const;
type IdGrupo = keyof typeof COLOR_GRUPO;
const varGrupo = (c: string) => ({ ['--g' as string]: c });

/** Pantallas de la Consòla (la entrada única «Consòla» queda activa en todas). */
const enConsola = (r: Ruta) => r.v === 'consola' || r.v === 'cEscenari' || SECCIONES.some(x => x.r.v === r.v);

/**
 * Menú completo del profesorado: cajón en el móvil («Mès»), barra lateral fija en escritorio. Los grupos están
 * cerrados por defecto (salvo el de la pantalla actual) y cada uno tiene su color; lo abierto se recuerda en el
 * dispositivo. La Consòla es UNA entrada (dirección): abre «Seccions» y desde allí se elige la sección.
 */
export function MenuLateral({ alNavegar }: { alNavegar?: () => void }) {
  const { estado, yo } = useDatos();
  const { ruta, raiz } = useSesion();
  const [guardados, setGuardados] = useState<Record<string, boolean>>(leerMenu);
  // Esta pantalla: el grupo que la contiene se abre aunque estuviera cerrado (salvo que se cierre aquí mismo).
  const [cerradoAqui, setCerradoAqui] = useState<{ v: string; id: string } | null>(null);
  // Tutor aunque la clase aún no tenga alumnado (también la dirección y la administración).
  const esTutor = clasesTutor(estado, yo).length > 0;
  const go = (r: Ruta) => { raiz(r); alNavegar?.(); };
  const e = (t: string, icono: typeof House, r: Ruta, activa?: (x: Ruta) => boolean): Entrada =>
    ({ t, icono, ruta: r, activa: activa ?? (x => x.v === r.v) });

  const Item = ({ e, color }: { e: Entrada; color?: string }) => {
    const activa = e.activa(ruta);
    return (
      <button type="button" onClick={() => go(e.ruta)} aria-current={activa ? 'page' : undefined} style={color ? varGrupo(color) : undefined}
        className={`flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-bold transition ${color ? 'menu-sub' : ''} ${activa ? (color ? 'menu-sub-activo' : 'bg-sorelh text-tinta') : 'text-tinta/80 hover:bg-fons'}`}>
        <e.icono size={18} className={`shrink-0 ${color ? 'menu-g-icono' : ''}`} /> <span className="flex-1">{e.t}</span>
      </button>
    );
  };
  const Grupo = ({ id, t, icono: Icono, entradas }: { id: IdGrupo; t: string; icono: typeof House; entradas: Entrada[] }) => {
    const contiene = entradas.some(x => x.activa(ruta));
    const cerradoForzado = cerradoAqui?.id === id && cerradoAqui.v === ruta.v;
    const abierto = contiene ? !cerradoForzado : !!guardados[id];
    const alternar = () => {
      if (contiene) { setCerradoAqui(abierto ? { v: ruta.v, id } : null); return; }
      const m = { ...guardados, [id]: !abierto };
      setGuardados(m); guardarMenu(m);
    };
    const color = COLOR_GRUPO[id];
    return (
      <div className="menu-grupo rounded-2xl" style={varGrupo(color)} data-grupo={id}>
        <button type="button" onClick={alternar} aria-expanded={abierto}
          className={`menu-g-cap flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-extrabold ${contiene ? 'menu-g-cap-activo' : ''}`}>
          <Icono size={18} className="menu-g-icono shrink-0" /> <span className="flex-1">{t}</span>
          {contiene && !abierto && <span className="size-2 rounded-full bg-[var(--g)]" aria-hidden />}
          <ChevronDown size={16} className={`transition ${abierto ? 'rotate-180' : ''}`} />
        </button>
        {abierto && <div className="menu-g-items mt-0.5 ml-4 space-y-0.5 pl-2">{entradas.map(x => <Item key={x.t} e={x} color={color} />)}</div>}
      </div>
    );
  };

  return (
    <nav className="flex flex-1 flex-col overflow-y-auto px-3 pb-4" aria-label="Menú principal">
      <div className="space-y-1">
        <Item e={e('Inici', House, { v: 'inici' })} />
        <Item e={e('Classes', School, { v: 'alumnat' }, x => x.v === 'alumnat' || x.v === 'clase' || x.v === 'estadisticas')} />
        <Grupo id="avaloracion" t="Avaloracion" icono={ClipboardCheck} entradas={[
          e('Avalorar', ClipboardCheck, { v: 'avalorar' }, x => x.v === 'avalorar' || x.v === 'indicador' || x.v === 'ficha'),
          e('Informes', FileText, { v: 'informes' }, x => x.v === 'informes' || x.v === 'informe'),
        ]} />
        <Grupo id="classes" t="Es mies classes" icono={Users} entradas={[
          ...(esTutor ? [e('Tutoria', GraduationCap, { v: 'tutoria' })] : []),
          e('Es mèns scenaris', BookOpen, { v: 'mesScenaris' }),
        ]} />
        <Item e={e('Distribucion Scenaris', LayoutGrid, { v: 'scenaris' })} />
        <Grupo id="seguiment" t="Seguiment" icono={ClipboardList} entradas={[
          e('Eth mèn seguiment', ClipboardCheck, { v: 'seguiment', general: false }, x => x.v === 'seguiment' && !x.general),
          e('Seguiment generau', ChartColumn, { v: 'seguiment', general: true }, x => x.v === 'seguiment' && x.general),
        ]} />
      </div>
      {esDireccion(yo) && (
        <div className="mt-4 border-t-2 border-linha pt-3">
          <Item e={e('Consòla', Shield, { v: 'consola' }, enConsola)} color={COLOR_GRUPO.consola} />
        </div>
      )}
      <p className="mt-auto flex items-center gap-2 px-3 pt-6 text-xs font-semibold text-suau">
        {esDireccion(yo) ? <Settings2 size={14} /> : <UserRound size={14} />} {yo.nombre} · {ROL[yo.rol]}
      </p>
    </nav>
  );
}
