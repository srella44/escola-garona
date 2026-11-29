import { CalendarClock, ChevronRight, Zap } from 'lucide-react';
import { ClasesCentro } from '../componentes/ClasesCentro';
import { useDemo } from '../demo/store';
import { alumno, claseDe, escenario } from '../demo/logica';
import { useSesion } from '../sesion';
import { BuscadorAlumnos, alumnosDeClase, ordenEstado, trimCorto } from '../componentes/comun';
import { Cabecera, EstadoChip, Tarjeta } from '../ui';

export function VistaInici() {
  const { estado } = useDemo();
  const { yo, ir } = useSesion();
  const mias = estado.participaciones
    .filter(p => (p.estado === 'Pendent' || p.estado === 'En cors') && (yo.rol === 'admin' ? p.estado === 'En cors' : p.responsables.includes(yo.id)))
    .sort((a, b) => ordenEstado[a.estado] - ordenEstado[b.estado] || a.trimestreId.localeCompare(b.trimestreId) || a.turno - b.turno);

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


      <ClasesCentro />
    </div>
  );
}
