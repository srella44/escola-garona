import { Check, UsersRound } from 'lucide-react';
import { esTutorDe, ETAPAS, NIVELES, etapaDe, pendientesClase, trimCorto, trimestreActual, turnoActual, type Clase , pl } from '@garona/reglas-escenarios';
import { useSesion } from '../sesion';
import { BuscadorAlumnos, ESTILO_NIVEL, alumnosDeClase } from '../componentes/comun';
import { varEsc } from '../componentes/Escenario';
import { Cabecera } from '../ui';
import { useDatos } from '../datos';

/*
 * Pestaña «Classes» (opción 1 «Ua fila per nivèu», elegida por el usuario): todo el centro en una pantalla, de
 * I3 a 6au. Cada nivel es una fila con su código grande en su color y una pastilla por grupo (A · B · C) con
 * sus evaluaciones pendientes del trimestre de ahora o un check; la tutoría propia, con contorno naranja.
 * Arriba, el buscador de alumnos. Todo sale del estado (lo que cada docente puede ver).
 */
const RANGO: Record<string, string> = { Infantila: 'I3 – I5', 'Cicle iniciau': '1èr – 3au', 'Cicle superior': '4au – 6au' };

export function VistaAlumnat() {
  const { estado, yo } = useDatos();
  const { ir } = useSesion();
  const tri = trimestreActual(estado);
  const turno = tri ? turnoActual(estado, tri.id) : null;
  const subtitulo = [pl(estado.clases.length, 'classa', 'classes'), pl(estado.alumnos.length, 'alumne', 'alumnes'), tri && trimCorto(tri), turno !== null && `Torn ${turno}`].filter(Boolean).join(' · ');
  return (
    <div className="space-y-3">
      <div>
        <Cabecera titulo="Classes" />
        <p className="-mt-3 mb-3 text-xs font-black tracking-wider text-blau uppercase">{subtitulo}</p>
      </div>
      <BuscadorAlumnos />
      {ETAPAS.map(et => {
        const niveles = NIVELES.filter(n => etapaDe(n) === et && estado.clases.some(c => c.nivel === n));
        if (!niveles.length) return null;
        const color = ESTILO_NIVEL[niveles[0]].color;
        return (
          <section key={et} aria-label={et}>
            <h2 className="mb-1.5 px-1 text-sm font-black" style={{ color }}>{et} <span className="font-semibold text-suau">{RANGO[et]}</span></h2>
            <ul className="space-y-2">
              {niveles.map(n => (
                <li key={n} className="grid grid-cols-[3.5rem_1fr] items-center gap-2">
                  <span className="text-[1.6rem] leading-none font-black" style={{ color: ESTILO_NIVEL[n].color }}>{n}</span>
                  <span className="grid grid-cols-3 gap-2">
                    {estado.clases.filter(c => c.nivel === n).map(c => <Pastilla key={c.id} c={c} propia={esTutorDe(estado, yo, c.id)} trimestreId={tri?.id ?? ''} abrir={() => ir({ v: 'clase', claseId: c.id })} />)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Pastilla({ c, propia, trimestreId, abrir }: { c: Clase; propia: boolean; trimestreId: string; abrir: () => void }) {
  const { estado } = useDatos();
  const st = ESTILO_NIVEL[c.nivel];
  const alumnos = alumnosDeClase(estado, c.id).length;
  // Matriculados en la clase (el servidor lo cuenta para todos; sin el dato, los que se ven).
  const matriculados = estado.alumnosPorClase?.[c.id] ?? alumnos;
  const { pendientes, total } = pendientesClase(estado, c.id, trimestreId);
  const nAl = `${matriculados} ${matriculados === 1 ? 'alumne' : 'alumnes'}`;
  const etiqueta = `${c.nombre}${propia ? ' · era mia tutoria' : ''} · ${nAl}: ${!alumnos ? (matriculados ? 'sense donades visibles' : 'sense alumnat') : pendientes ? `${pendientes} pendentes` : total ? 'tot avalorat' : 'sense avaloracions'}`;
  return (
    <button type="button" onClick={abrir} aria-label={etiqueta} disabled={!alumnos} style={{ ...varEsc({ color: st.color }), background: st.fondo }}
      className={`flex min-h-14 items-center justify-between rounded-2xl border-2 px-3 transition enabled:hover:brightness-[.97] disabled:opacity-45 ${propia ? 'border-irange shadow-[0_0_0_1px_var(--color-irange)]' : 'esc-borde'}`}>
      <span className="flex min-w-0 flex-col items-start leading-none">
        <span className="text-xl font-black" style={{ color: st.color }}>{c.grupo}</span>
        <span className="mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-extrabold text-suau" data-testid="alumnes-classa"><UsersRound size={11} aria-hidden />{matriculados}</span>
      </span>
      {!alumnos ? <span className="text-sm font-bold text-suau">–</span>
        : pendientes ? <span className="grid h-7 min-w-7 place-items-center rounded-full bg-irange px-1.5 text-xs font-black text-irange-tinta">{pendientes}</span>
          : <span className="grid size-7 place-items-center rounded-full bg-ok-suau text-ok"><Check size={15} strokeWidth={3} /></span>}
    </button>
  );
}
