import { useState, type ReactNode } from 'react';
import {
  Bell, BookOpen, Building2, ChevronDown, ClipboardCheck, ClipboardList, GraduationCap, House, LayoutGrid,
  ListChecks, Menu, Plus, Settings2, Shield, SlidersHorizontal, UserRound, Users, X,
} from 'lucide-react';
import { useSesion, type Ruta } from '../sesion';
import { Logo } from '../vistas/Acceso';
import { Perfil } from './Perfil';
import { Modal } from '../ui';
import { esDireccion, puedeAsignar, avisosDe, type Docente, type RolDocente } from '@garona/reglas-escenarios';
import { useDatos } from '../datos';
import { clasesConAlumnos } from './comun';

export const ROL: Record<RolDocente, string> = { admin: 'Administracion', direccio: 'Direccion', mestre: 'Mèstre' };

/** Franja de la demo: persona y web del alumnado. No existe en la app real. */
export function FranjaDemo({ persona, personas, alPersona, alumnat, alAlumnat }: {
  persona: string; personas: Docente[]; alPersona: (id: string) => void; alumnat: boolean; alAlumnat: () => void;
}) {
  return (
    <div className="bg-corau/90 text-petroli-fosc">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-1.5">
        <p className="mr-auto text-xs font-bold">DEMO · donades ficticies en memòria</p>
        {!alumnat && (
          <label className="flex items-center gap-1.5 text-xs font-semibold">
            <span className="sr-only sm:not-sr-only">Entrar coma</span>
            <select value={persona} onChange={e => alPersona(e.target.value)} aria-label="Demo · entrar coma"
              className="min-h-11 max-w-44 rounded-xl bg-white/85 px-2 text-sm font-semibold text-tinta">
              {personas.map(d => <option key={d.id} value={d.id}>{d.nombre} · {ROL[d.rol]}</option>)}
            </select>
          </label>
        )}
        <button type="button" onClick={alAlumnat} className="min-h-11 rounded-xl bg-petroli-fosc px-3 text-sm font-semibold text-white">
          {alumnat ? 'Tornar ath professorat' : 'Web der alumnat'}
        </button>
      </div>
    </div>
  );
}

export function BarraSuperior() {
  const { estado, yo, pendientes } = useDatos();
  const { ir, ruta, salir } = useSesion();
  const [verAvisos, setVerAvisos] = useState(false);
  const avisos = avisosDe(estado, yo);
  const asignar = puedeAsignar(estado, yo);
  const [perfil, setPerfil] = useState(false);
  return (
    <>
      <header className="sticky top-0 z-40 bg-petroli text-white shadow">
        <div className="flex h-16 items-center gap-1 px-2 sm:px-4">
          <span className="pl-2 lg:pl-0"><Logo /></span>
          {(
            <div className="ml-auto flex items-center gap-1">
              {pendientes > 0 && <span className="px-1 text-xs text-white/80" role="status">Sauvant…</span>}
              {asignar && (
                <button type="button" aria-label="Assignar scenaris" title="Assignar scenaris"
                  onClick={() => ruta.v !== 'eleccions' && ir({ v: 'eleccions' })}
                  className="grid size-11 place-items-center rounded-xl hover:bg-white/10"><Plus size={22} /></button>
              )}
              <button type="button" aria-label={`Avisos (${avisos.length})`} onClick={() => setVerAvisos(true)}
                className="relative grid size-11 place-items-center rounded-xl hover:bg-white/10">
                <Bell size={20} />
                {avisos.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 grid min-w-5 place-items-center rounded-full bg-corau px-1 text-[11px] font-bold text-petroli-fosc">{avisos.length}</span>
                )}
              </button>
              <button type="button" aria-label={`Eth mèn perfil · ${yo.nombre}`} onClick={() => setPerfil(true)}
                className="ml-1 grid size-10 place-items-center rounded-full bg-white/15 text-sm font-bold hover:bg-white/25">
                {yo.nombre.replace(/[^\p{L}\s]/gu, '').split(/\s+/).filter(Boolean).map(x => x[0]).join('').slice(0, 2).toUpperCase()}
              </button>
            </div>
          )}
        </div>
      </header>
      {perfil && <Perfil onCerrar={() => setPerfil(false)} salir={salir} />}
      {verAvisos && (
        <Modal titulo="Avisos" onCerrar={() => setVerAvisos(false)}>
          {!avisos.length && <p className="text-sm text-suau">Non i a avisos naui.</p>}
          <ul className="space-y-2">
            {avisos.map(a => (
              <li key={a.id}>
                <button type="button" onClick={() => {
                  setVerAvisos(false);
                  ir(a.tipo === 'informe'
                    ? { v: 'informe', alumnoId: a.alumnoId, trimestreId: a.trimestreId }
                    : { v: 'ficha', alumnoId: a.alumnoId, lista: [a.alumnoId], trimestreId: a.trimestreId, partId: a.partId });
                }} className="w-full rounded-xl bg-fons px-3 py-2.5 text-left hover:bg-petroli/5">
                  <p className="text-sm font-semibold">{a.titulo}</p>
                  <p className="text-xs text-suau">{a.detalle}</p>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
}

type Entrada = { t: string; icono: typeof House; ruta: Ruta; activa: (r: Ruta) => boolean };

/**
 * Barra inferior en el móvil: lo que se usa cada día a un toque del pulgar
 * (en Zite todo pasaba por el menú lateral: dos toques y un cajón).
 */
export function NavInferior() {
  const { estado, yo } = useDatos();
  const { ruta, raiz } = useSesion();
  const [menu, setMenu] = useState(false);
  const esTutor = clasesConAlumnos(estado).some(c => c.tutorId === yo.id);
  const items: { t: string; icono: typeof House; r: Ruta; activa: (x: Ruta) => boolean }[] = [
    { t: 'Auei', icono: House, r: { v: 'inici' }, activa: x => x.v === 'inici' || x.v === 'clase' || x.v === 'estadisticas' },
    esDireccion(yo)
      ? { t: 'Consòla', icono: Shield, r: { v: 'resum' }, activa: x => ['resum', 'centre', 'adminScenaris', 'adminAvaloracions', 'config'].includes(x.v) }
      : esTutor
        ? { t: 'Tutoria', icono: GraduationCap, r: { v: 'tutoria' }, activa: x => x.v === 'tutoria' }
        : { t: 'Scenaris', icono: BookOpen, r: { v: 'mesScenaris' }, activa: x => x.v === 'mesScenaris' || x.v === 'scenaris' },
    ...(puedeAsignar(estado, yo) ? [{ t: 'Eleccions', icono: ListChecks, r: { v: 'eleccions' } as Ruta, activa: (x: Ruta) => x.v === 'eleccions' }] : []),
    { t: 'Seguiment', icono: ClipboardCheck, r: { v: 'seguiment', general: false }, activa: x => x.v === 'seguiment' },
  ];
  return (
    <>
      <nav aria-label="Navegacion rapida" className="fixed inset-x-0 bottom-0 z-40 border-t border-linha bg-superficie/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-lg">
          {items.map(it => {
            const act = it.activa(ruta);
            return (
              <button key={it.t} type="button" onClick={() => raiz(it.r)} aria-current={act ? 'page' : undefined}
                className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${act ? 'text-petroli' : 'text-suau'}`}>
                <span className={`grid h-7 w-12 place-items-center rounded-full ${act ? 'bg-petroli/10' : ''}`}><it.icono size={20} /></span>{it.t}
              </button>
            );
          })}
          <button type="button" onClick={() => setMenu(true)} className="flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-suau">
            <span className="grid h-7 w-12 place-items-center"><Menu size={20} /></span>Mès
          </button>
        </div>
      </nav>
      {menu && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-tinta/50" onClick={() => setMenu(false)} />
          <div className="absolute inset-y-0 left-0 flex w-80 max-w-[85vw] flex-col bg-petroli-fosc text-white shadow-2xl">
            <div className="flex h-16 items-center justify-between px-3">
              <Logo />
              <button type="button" aria-label="Barrar eth menú" onClick={() => setMenu(false)} className="grid size-11 place-items-center rounded-xl hover:bg-white/10"><X size={22} /></button>
            </div>
            <MenuLateral alNavegar={() => setMenu(false)} />
          </div>
        </div>
      )}
    </>
  );
}

/** Menú del profesorado: cajón en móvil, barra lateral fija en escritorio. */
export function MenuLateral({ alNavegar }: { alNavegar?: () => void }) {
  const { estado, yo } = useDatos();
  const { ruta, raiz } = useSesion();
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({ classes: true, seguiment: true, admin: true });
  const esTutor = clasesConAlumnos(estado).some(c => c.tutorId === yo.id);
  const go = (r: Ruta) => { raiz(r); alNavegar?.(); };

  const Item = ({ e, sub = false }: { e: Entrada; sub?: boolean }) => {
    const activa = e.activa(ruta);
    return (
      <button type="button" onClick={() => go(e.ruta)} aria-current={activa ? 'page' : undefined}
        className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold transition ${sub ? 'pl-9' : ''} ${activa ? 'bg-white/15 text-white' : 'text-white/80 hover:bg-white/10'}`}>
        <e.icono size={18} className="shrink-0" /> <span className="flex-1">{e.t}</span>
        {activa && <span className="size-1.5 rounded-full bg-corau" />}
      </button>
    );
  };
  const Grupo = ({ id, t, icono: Icono, children }: { id: string; t: string; icono: typeof House; children: ReactNode }) => (
    <div>
      <button type="button" onClick={() => setAbiertos(a => ({ ...a, [id]: !a[id] }))} aria-expanded={abiertos[id]}
        className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-white/80 hover:bg-white/10">
        <Icono size={18} /> <span className="flex-1">{t}</span>
        <ChevronDown size={16} className={`transition ${abiertos[id] ? 'rotate-180' : ''}`} />
      </button>
      {abiertos[id] && <div className="mt-0.5 space-y-0.5">{children}</div>}
    </div>
  );
  const e = (t: string, icono: typeof House, r: Ruta, activa?: (x: Ruta) => boolean): Entrada =>
    ({ t, icono, ruta: r, activa: activa ?? (x => x.v === r.v) });

  return (
    <nav className="flex flex-1 flex-col overflow-y-auto px-3 pb-4" aria-label="Menú principal">
      <div className="space-y-0.5">
        <Item e={e('Auei', House, { v: 'inici' }, x => x.v === 'inici' || x.v === 'clase' || x.v === 'estadisticas')} />
        <Grupo id="classes" t="Es mies classes" icono={Users}>
          <Item sub e={e('Es mèns scenaris', BookOpen, { v: 'mesScenaris' })} />
          {esTutor && <Item sub e={e('Tutoria', GraduationCap, { v: 'tutoria' })} />}
          {puedeAsignar(estado, yo) && <Item sub e={e('Assignar scenaris', ListChecks, { v: 'eleccions' })} />}
        </Grupo>
        <Item e={e('Scenari', LayoutGrid, { v: 'scenaris' })} />
        <Grupo id="seguiment" t="Seguiment" icono={ClipboardList}>
          <Item sub e={e('Eth mèn seguiment', ClipboardCheck, { v: 'seguiment', general: false }, x => x.v === 'seguiment' && !x.general)} />
          <Item sub e={e('Seguiment generau', ListChecks, { v: 'seguiment', general: true }, x => x.v === 'seguiment' && x.general)} />
        </Grupo>
      </div>
      {esDireccion(yo) && (
        <div className="mt-4 border-t border-white/10 pt-3">
          <Grupo id="admin" t="ADMINISTRACION" icono={Shield}>
            <Item sub e={e('Resum deth centre', LayoutGrid, { v: 'resum' })} />
            <Item sub e={e('Centre', Building2, { v: 'centre' })} />
            <Item sub e={e('Scenaris', BookOpen, { v: 'adminScenaris' })} />
            <Item sub e={e('Avaloracions', ClipboardCheck, { v: 'adminAvaloracions' })} />
            <Item sub e={e('Configuracion', SlidersHorizontal, { v: 'config' })} />
          </Grupo>
        </div>
      )}
      <p className="mt-auto flex items-center gap-2 px-3 pt-6 text-xs text-white/60">
        {esDireccion(yo) ? <Settings2 size={14} /> : <UserRound size={14} />} Avaloracion Scenaris · {yo.nombre} · {ROL[yo.rol]}
      </p>
    </nav>
  );
}
