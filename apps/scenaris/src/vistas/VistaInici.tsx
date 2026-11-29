import { CalendarClock, ChevronRight, GraduationCap, Users, Zap } from 'lucide-react';
import { NIVELES } from '@garona/reglas-escenarios';
import { CLASES_CENTRE } from '../demo/datos';
import { useDemo } from '../demo/store';
import { alumno, claseDe, escenario } from '../demo/logica';
import { useSesion } from '../sesion';
import { BuscadorAlumnos, ESTILO_NIVEL, alumnosDeClase, claseTutor, ordenEstado, resumenAlumno, trimCorto } from '../componentes/comun';
import { Cabecera, EstadoChip, Tarjeta } from '../ui';

export function VistaInici() {
  const { estado } = useDemo();
  const { yo, ir } = useSesion();
  const mias = estado.participaciones
    .filter(p => (p.estado === 'Pendent' || p.estado === 'En cors') && (yo.rol === 'admin' ? p.estado === 'En cors' : p.responsables.includes(yo.id)))
    .sort((a, b) => ordenEstado[a.estado] - ordenEstado[b.estado] || a.trimestreId.localeCompare(b.trimestreId) || a.turno - b.turno);
  const tutoria = claseTutor(yo.id);
  const pendientesTutoria = tutoria ? alumnosDeClase(tutoria.id).filter(a => {
    const c = resumenAlumno(estado, a.id);
    return c.Pendent + c['En cors'] > 0;
  }).length : 0;

  return (
    <div className="space-y-5">
      <Cabecera titulo="Inici" subtitulo={`Bon dia, ${yo.nombre}.`} />
      <BuscadorAlumnos />

      <Tarjeta className="p-0">
        <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-1">
          <h2 className="flex items-center gap-2 font-bold"><Zap size={18} className="text-corau" /> Contunhar avalorant</h2>
          <button type="button" onClick={() => ir({ v: 'seguiment', general: yo.rol === 'admin' })}
            className="min-h-11 rounded-xl px-2 text-sm font-semibold text-petroli hover:bg-petroli/5">Veir totes</button>
        </div>
        {!mias.length && <p className="px-4 pb-4 text-sm text-suau">Non as cap d’avaloracion pendenta. Bon trabalh!</p>}
        <ul className="divide-y divide-linha">
          {mias.slice(0, 4).map(p => (
            <li key={p.id}>
              <button type="button" onClick={() => ir({ v: 'ficha', alumnoId: p.alumnoId, lista: alumnosDeClase(claseDe(p.alumnoId).id).map(a => a.id), trimestreId: p.trimestreId, partId: p.id })}
                className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fons">
                <CalendarClock size={18} className="shrink-0 text-suau" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{alumno(p.alumnoId).nombre}</span>
                  <span className="block truncate text-xs text-suau">{trimCorto(p.trimestreId)} · Torn {p.turno} · {escenario(p.escenarioId)?.nombre} · {claseDe(p.alumnoId).nombre}</span>
                </span>
                <EstadoChip estado={p.estado} />
                <ChevronRight size={16} className="shrink-0 text-suau" />
              </button>
            </li>
          ))}
        </ul>
        {mias.length > 4 && <p className="px-4 py-2 text-xs text-suau">E {mias.length - 4} mès…</p>}
      </Tarjeta>

      {tutoria && (
        <button type="button" onClick={() => ir({ v: 'tutoria' })}
          className="flex w-full items-center gap-3 rounded-2xl bg-[#fbeef2] p-4 text-left ring-1 ring-[#efcbd7] hover:ring-[#d98aa5]">
          <GraduationCap className="shrink-0 text-[#a3375d]" />
          <span className="flex-1">
            <span className="block font-bold">Tutoria · {tutoria.nombre}</span>
            <span className="block text-sm text-suau">{pendientesTutoria} alumnes damb avaloracions pendentes</span>
          </span>
          <ChevronRight size={18} className="text-suau" />
        </button>
      )}

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold tracking-wide text-suau"><Users size={16} /> ALUMNES PER CLASSA</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {NIVELES.map(nivel => {
            const est = ESTILO_NIVEL[nivel];
            const grupos = CLASES_CENTRE.filter(c => c.nivel === nivel);
            return (
              <div key={nivel} className="overflow-hidden rounded-2xl bg-superficie shadow-sm ring-1 ring-linha" style={{ borderTop: `4px solid ${est.color}` }}>
                <div className="flex items-center gap-2 px-3 py-2.5" style={{ background: est.fondo }}>
                  <span className="grid size-8 place-items-center rounded-lg bg-white" style={{ color: est.color }}><est.icono size={17} /></span>
                  <span className="text-lg font-extrabold" style={{ color: est.color }}>{nivel}</span>
                </div>
                <div className="flex gap-1.5 p-2.5">
                  {grupos.map(c => {
                    const n = alumnosDeClase(c.id).length;
                    return (
                      <button key={c.id} type="button" disabled={!n} onClick={() => ir({ v: 'clase', claseId: c.id })}
                        aria-label={`${c.nombre} · ${n ? `${n} alumnes` : 'sense alumnes ena demo'}`}
                        className="flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center rounded-xl bg-superficie ring-1 transition enabled:hover:-translate-y-0.5 enabled:hover:shadow disabled:cursor-default"
                        style={{ ['--tw-ring-color' as string]: est.color + '66' }}>
                        <span className="text-xl font-extrabold" style={{ color: n ? est.color : '#9aa8b2' }}>{c.grupo}</span>
                        <span className="text-[11px] leading-tight text-suau">{n ? `${n} alumnes` : '—'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-suau">Demo: sonque 4au A, 4au B e 5au A an alumnat.</p>
      </section>
    </div>
  );
}
