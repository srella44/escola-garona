import { useState } from 'react';
import {
  Building2, CalendarDays, CalendarPlus, CalendarRange, ChartColumn, ChevronDown, ChevronLeft, ClipboardList, FileText, History, House,
  Shapes, Shield, Tag, UserCog, UserRoundCog, Users, Wallet, type LucideIcon,
} from 'lucide-react';
import type { EstadoAee } from '@garona/reglas-aee';
import { useNav, type Params, type Vista } from './App';
import { iniciales } from './ui';
import { varCss } from './util';

/*
 * Navegación de la AEE con la misma estructura que el menú del profesorado de Scenaris (ADR 0016):
 * arriba, lo de cada monitor (Inici y Es mies classes; «Passar lista» es el botón grande); una línea; y
 * abajo, solo para la administración, la «Consòla» (una entrada que abre la página de secciones) con sus
 * grupos de colores, cerrados por defecto. Quien no es de la administración no ve la Consòla.
 */

/** Color de la Consòla (lila: ni el verde de la AEE ni el naranja de la acción del día). */
export const COLOR_CONSOLA = '#5b43a8';

export type Modal = 'tarifes' | 'entitat';
export interface EntradaConsola { v: Vista; abrir?: Modal; t: string; icono: LucideIcon; sub: (s: EstadoAee) => string }
export interface GrupoConsola { id: string; t: string; color: string; icono: LucideIcon; entradas: EntradaConsola[] }

/** Secciones de la Consòla por grupos (cada pantalla de gestión, en uno). */
export const GRUPOS_CONSOLA: GrupoConsola[] = [
  {
    id: 'familhes', t: 'Familhes e crubaments', color: '#18654c', icono: Users, entradas: [
      { v: 'familhes', t: 'Familhes', icono: Users, sub: () => 'Alumnat, inscripcions, crubaments e importar' },
      { v: 'consola', abrir: 'tarifes', t: 'Tarifes dera temporada', icono: Tag, sub: s => `${s.temporada.nombre} · quòta, pack e prètzi` },
    ],
  },
  {
    id: 'classes', t: 'Classes e monitors', color: '#2f5fb3', icono: CalendarDays, entradas: [
      { v: 'sessions', t: 'Sessions', icono: CalendarDays, sub: () => 'Totes es classes · per resòlver e cancellades' },
      { v: 'activitats', t: 'Activitats', icono: Shapes, sub: s => `${s.actividades.filter(a => a.estado === 'Activa').length} actives · orari e monitors` },
      { v: 'monitors', t: 'Monitors', icono: UserCog, sub: s => `${s.monitores.filter(m => m.activo).length} actius · tarifes, accès e IBAN` },
      { v: 'substitucions', t: 'Substitucions temporaus', icono: UserRoundCog, sub: s => `${s.substituciones.length} programades` },
      { v: 'pagaments', t: 'Pagaments', icono: Wallet, sub: () => 'Liquidacions des monitors, mes a mes' },
    ],
  },
  {
    id: 'temporada', t: 'Temporada', color: '#0f7c86', icono: CalendarRange, entradas: [
      { v: 'calendari', t: 'Calendari escolar', icono: CalendarRange, sub: s => `${s.noLectivos.length} dies non lectius` },
      { v: 'nauCors', t: 'Nau cors', icono: CalendarPlus, sub: () => 'Preparar e activar era temporada vinenta' },
      { v: 'consola', abrir: 'entitat', t: 'Identitat dera AEE', icono: Building2, sub: () => 'Nòm legau, NIF e adreça des documents' },
    ],
  },
  {
    id: 'consultes', t: 'Consultes', color: '#5b6b64', icono: ChartColumn, entradas: [
      { v: 'informes', t: 'Informes', icono: FileText, sub: () => 'Mensuau generau, per monitor e crubaments' },
      { v: 'assistencia', t: 'Assisténcia', icono: ClipboardList, sub: () => 'Per mesi, activitat e alumne · CSV' },
      { v: 'registre', t: 'Registre de cambis', icono: History, sub: () => 'Tot çò que s’a hèt, sense possibilitat d’eliminar-lo' },
    ],
  },
];

/** Pantallas (vistas) de la Consòla: la entrada «Consòla» queda marcada en todas. */
export const VISTAS_CONSOLA: Vista[] = ['consola', ...new Set(GRUPOS_CONSOLA.flatMap(g => g.entradas.map(e => e.v)))];
export const enConsola = (v: Vista) => VISTAS_CONSOLA.includes(v);
/** Ir a una entrada: su pantalla o, si es una hoja (tarifas, identidad), la Consòla con la hoja abierta. */
export const irEntrada = (ir: (v: Vista, p?: Params) => void, e: EntradaConsola) => ir(e.v, e.abrir ? { abrir: e.abrir } : {});

/** Grupos abiertos o cerrados (por dispositivo; nada personal). */
const CLAU_MENU = 'aee-menu-grops';
function leerMenu(): Record<string, boolean> {
  try { return JSON.parse(localStorage.getItem(CLAU_MENU) ?? '{}') as Record<string, boolean>; } catch { return {}; }
}
function guardarMenu(m: Record<string, boolean>) {
  try { localStorage.setItem(CLAU_MENU, JSON.stringify(m)); } catch { /* sin almacenamiento: cerrados por defecto */ }
}

export interface DatosMenu {
  admin: boolean; imparte: boolean; inicio: Vista; nombre: string; rol: string; curso: string;
  abrirPerfil: () => void;
}

/**
 * Menú completo: barra lateral fija en pantallas anchas y cajón «Mès» en el móvil. Arriba lo de cada monitor;
 * debajo de la línea, la Consòla (solo administración) con sus grupos de color, cerrados por defecto salvo el de
 * la pantalla actual. Abajo, quién ha entrado (abre «Eth mèn perfil»).
 */
export function MenuLateral({ m, alNavegar }: { m: DatosMenu; alNavegar?: () => void }) {
  const { vista, params, ir } = useNav();
  const [guardados, setGuardados] = useState<Record<string, boolean>>(leerMenu);
  const [cerradoAqui, setCerradoAqui] = useState<{ v: Vista; id: string } | null>(null);
  const go = (v: Vista, p?: Params) => { ir(v, p); alNavegar?.(); };

  const Item = ({ t, icono: Icono, activa, onClick, color }: { t: string; icono: LucideIcon; activa: boolean; onClick: () => void; color?: string }) => (
    <button type="button" onClick={onClick} aria-current={activa ? 'page' : undefined} style={color ? varCss('--g', color) : undefined}
      className={`flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-bold transition ${color ? 'menu-sub' : ''} ${activa ? (color ? 'menu-sub-activo' : 'bg-bosc-suau text-tinta shadow-[inset_4px_0_0_var(--color-bosc)]') : 'text-tinta/85 hover:bg-fons'}`}>
      <Icono size={18} aria-hidden className={`shrink-0 ${color ? 'menu-g-icono' : activa ? 'text-bosc' : 'text-suau'}`} /><span className="min-w-0 flex-1">{t}</span>
    </button>
  );

  const Grupo = ({ g }: { g: GrupoConsola }) => {
    const activa = (e: EntradaConsola) => vista === e.v && (e.v !== 'consola' || params.abrir === e.abrir);
    const contiene = g.entradas.some(e => e.v !== 'consola' && vista === e.v);
    const cerradoForzado = cerradoAqui?.id === g.id && cerradoAqui.v === vista;
    const abierto = contiene ? !cerradoForzado : !!guardados[g.id];
    const alternar = () => {
      if (contiene) { setCerradoAqui(abierto ? { v: vista, id: g.id } : null); return; }
      const x = { ...guardados, [g.id]: !abierto };
      setGuardados(x); guardarMenu(x);
    };
    return (
      <div className="rounded-2xl" style={varCss('--g', g.color)} data-grupo={g.id}>
        <button type="button" onClick={alternar} aria-expanded={abierto}
          className={`menu-g-cap flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-extrabold ${contiene ? 'menu-g-cap-activo' : ''}`}>
          <g.icono size={18} aria-hidden className="menu-g-icono shrink-0" /><span className="min-w-0 flex-1">{g.t}</span>
          {contiene && !abierto && <span className="size-2 rounded-full bg-[var(--g)]" aria-hidden />}
          <ChevronDown size={16} aria-hidden className={`shrink-0 transition motion-reduce:transition-none ${abierto ? 'rotate-180' : ''}`} />
        </button>
        {abierto && (
          <div className="menu-g-items mt-0.5 ml-4 space-y-0.5 pl-2">
            {g.entradas.map(e => <Item key={e.t} t={e.t} icono={e.icono} color={g.color} activa={activa(e)} onClick={() => go(e.v, e.abrir ? { abrir: e.abrir } : {})} />)}
          </div>
        )}
      </div>
    );
  };

  return (
    <nav aria-label="Seccions" className="flex flex-1 flex-col overflow-y-auto px-3 pb-3">
      {m.imparte ? <p className="rotul-menu px-3 pb-1 pt-2">Es mies classes</p> : <div className="pt-2" />}
      <div className="space-y-1">
        <Item t="Inici" icono={House} activa={vista === m.inicio} onClick={() => go(m.inicio)} />
        {m.imparte && <Item t="Es mies classes" icono={CalendarDays} activa={vista === 'mes'} onClick={() => go('mes')} />}
      </div>
      {m.admin && (
        <div className="mt-4 space-y-1 border-t-2 border-linha pt-3" data-testid="menu-consola">
          <Item t="Consòla" icono={Shield} color={COLOR_CONSOLA} activa={vista === 'consola' && !params.abrir} onClick={() => go('consola')} />
          {GRUPOS_CONSOLA.map(g => <Grupo key={g.id} g={g} />)}
        </div>
      )}
      <button type="button" onClick={() => { alNavegar?.(); m.abrirPerfil(); }} aria-label={`Eth mèn perfil · ${m.nombre}`}
        className="mt-auto flex min-h-12 w-full min-w-0 items-center gap-2.5 rounded-2xl px-2 pt-2 text-left hover:bg-fons">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-bosc text-xs font-bold text-white" aria-hidden>{iniciales(m.nombre)}</span>
        <span className="min-w-0"><span className="block truncate text-sm font-bold">{m.nombre}</span><span className="block truncate text-xs text-suau">{m.rol} · {m.curso}</span></span>
      </button>
    </nav>
  );
}

/**
 * Encima de cada pantalla de la Consòla (no en la lista de secciones): «‹ Consòla» y una fila de accesos a las
 * demás secciones, como en Scenaris. Va fuera de <main>.
 */
export function BarraConsola() {
  const { vista, ir } = useNav();
  const entradas = GRUPOS_CONSOLA.flatMap(g => g.entradas.filter(e => e.v !== 'consola').map(e => ({ ...e, color: g.color })));
  return (
    <nav aria-label="Consòla" className="mx-auto w-full max-w-5xl px-4 pt-3 lg:px-8 lg:pt-5" style={varCss('--g', COLOR_CONSOLA)}>
      <div className="no-scrollbar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
        <button type="button" onClick={() => ir('consola')} className="fons-g inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full pl-2 pr-3 text-sm font-extrabold">
          <ChevronLeft size={17} aria-hidden /><Shield size={15} aria-hidden /> Consòla
        </button>
        {entradas.map(e => {
          const on = vista === e.v;
          return (
            <button key={e.v} type="button" onClick={() => ir(e.v)} aria-current={on ? 'page' : undefined} style={varCss('--g', e.color)}
              className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm font-bold ${on ? 'fons-g border-transparent' : 'border-linha bg-superficie text-tinta hover:bg-fons'}`}>
              <e.icono size={15} aria-hidden className="tinta-g" />{e.t}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
