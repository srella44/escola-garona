import { useState } from 'react';
import { Bell, History, Home, Shapes, UserCog, Users } from 'lucide-react';
import { useDemo } from '../demo/store';
import { pagoSesion } from '../demo/logica';
import { VistaTauler } from './VistaTauler';
import { VistaInformes } from './VistaInformes';
import { VistaAlumnado } from './VistaAlumnado';
import { VistaInscripciones } from './VistaInscripciones';
import { VistaCrubaments } from './VistaCrubaments';
import { VistaAsistencia } from './VistaAsistencia';
import { VistaMonitores } from './VistaMonitores';
import { VistaSesiones } from './VistaSesiones';
import { VistaSubstituciones } from './VistaSubstituciones';
import { VistaLiquidaciones } from './VistaLiquidaciones';
import { VistaActividades } from './VistaActividades';
import { VistaCalendariAdmin } from './VistaCalendariAdmin';
import { VistaAvisi } from './VistaAvisi';
import { VistaRegistro } from './VistaRegistro';

type Seccion = 'tauler' | 'informes' | 'alumnat' | 'inscripcions' | 'crubaments' | 'assistencia' | 'monitors' | 'sessions'
  | 'substitucions' | 'pagaments' | 'activitats' | 'calendari' | 'avisi' | 'registre';
type Grupo = 'inici' | 'familhes' | 'monitors' | 'activitats' | 'registre';

const GRUPOS: { id: Grupo; t: string; icono: typeof Home; secciones: { id: Seccion; t: string }[] }[] = [
  { id: 'inici', t: 'Inici', icono: Home, secciones: [{ id: 'tauler', t: 'Tauler' }, { id: 'informes', t: 'Informes' }] },
  { id: 'familhes', t: 'Familhes', icono: Users, secciones: [{ id: 'alumnat', t: 'Alumnat' }, { id: 'inscripcions', t: 'Inscripcions' }, { id: 'crubaments', t: 'Crubaments' }, { id: 'assistencia', t: 'Assisténcia' }] },
  { id: 'monitors', t: 'Monitors', icono: UserCog, secciones: [{ id: 'monitors', t: 'Monitors' }, { id: 'sessions', t: 'Registres' }, { id: 'substitucions', t: 'Substitucions' }, { id: 'pagaments', t: 'Pagaments' }] },
  { id: 'activitats', t: 'Activitats', icono: Shapes, secciones: [{ id: 'activitats', t: 'Activitats' }, { id: 'calendari', t: 'Calendari' }, { id: 'avisi', t: 'Avisi' }] },
  { id: 'registre', t: 'Registre', icono: History, secciones: [{ id: 'registre', t: 'Registre de cambis' }] },
];

/** Consola agrupada en 5 secciones con un segundo nivel compacto: nada queda escondido en una tira horizontal. */
export function Consola() {
  const { estado } = useDemo();
  const [seccion, setSeccion] = useState<Seccion>('tauler');
  const grupo = GRUPOS.find(g => g.secciones.some(s => s.id === seccion))!;
  const avisos = estado.pruebas.filter(p => p.estado === 'Pendent').length
    + estado.sesiones.filter(x => ['pendent-validacion', 'pendent-aprovacion'].includes(pagoSesion(estado, x).estado)).length;
  const ir = (s: string) => setSeccion(s === 'liquidacions' ? 'pagaments' : s as Seccion);

  return (
    <div>
      <nav aria-label="Seccions" className="mb-2 grid grid-cols-5 gap-1 rounded-2xl bg-superficie p-1 ring-1 ring-linha">
        {GRUPOS.map(g => (
          <button key={g.id} onClick={() => setSeccion(g.secciones[0].id)} aria-current={grupo.id === g.id ? 'true' : undefined}
            className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-bold sm:flex-row sm:gap-2 sm:text-sm ${grupo.id === g.id ? 'bg-marca text-white' : 'text-suau hover:bg-fons'}`}>
            <g.icono size={18} /> {g.t}
            {g.id === 'activitats' && avisos > 0 && <span className="absolute right-1 top-1 grid min-w-5 place-items-center rounded-full bg-error px-1 text-[10px] text-white">{avisos}</span>}
          </button>
        ))}
      </nav>
      {grupo.secciones.length > 1 && (
        <div role="tablist" className="mb-5 flex flex-wrap gap-1.5">
          {grupo.secciones.map(s => (
            <button key={s.id} role="tab" aria-selected={seccion === s.id} onClick={() => setSeccion(s.id)}
              className={`flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 ${seccion === s.id ? 'bg-marca-suau text-marca-fosc ring-marca' : 'bg-superficie text-suau ring-linha'}`}>
              {s.id === 'avisi' && <Bell size={14} />}{s.t}{s.id === 'avisi' && avisos > 0 && <span className="rounded-full bg-error px-1.5 text-[10px] text-white">{avisos}</span>}
            </button>
          ))}
        </div>
      )}
      {grupo.secciones.length === 1 && <div className="mb-3" />}
      {seccion === 'tauler' && <VistaTauler ir={ir} />}
      {seccion === 'informes' && <VistaInformes />}
      {seccion === 'alumnat' && <VistaAlumnado />}
      {seccion === 'inscripcions' && <VistaInscripciones />}
      {seccion === 'crubaments' && <VistaCrubaments />}
      {seccion === 'assistencia' && <VistaAsistencia />}
      {seccion === 'monitors' && <VistaMonitores />}
      {seccion === 'sessions' && <VistaSesiones />}
      {seccion === 'substitucions' && <VistaSubstituciones />}
      {seccion === 'pagaments' && <VistaLiquidaciones />}
      {seccion === 'activitats' && <VistaActividades />}
      {seccion === 'calendari' && <VistaCalendariAdmin />}
      {seccion === 'avisi' && <VistaAvisi irSesiones={() => setSeccion('sessions')} />}
      {seccion === 'registre' && <VistaRegistro />}
    </div>
  );
}
