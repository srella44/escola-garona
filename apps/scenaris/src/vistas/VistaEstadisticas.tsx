import { ArrowLeft, Users } from 'lucide-react';
import { etapaDe } from '@garona/reglas-escenarios';
import { CLASES, ESCENARIOS, TRIMESTRES } from '../demo/datos';
import { useDemo } from '../demo/store';
import { claseDe, contarEstados } from '../demo/logica';
import { useSesion } from '../sesion';
import { alumnosDeClase } from '../componentes/comun';
import { BarraApilada, COLOR_ESTADO, Cifra, Progreso, Tarjeta } from '../ui';

/** Estadísticas de una clase: estado de las evaluaciones, progreso por trimestre, escenarios y ciclo. */
export function VistaEstadisticas({ claseId }: { claseId: string }) {
  const { estado } = useDemo();
  const { tornar } = useSesion();
  const clase = CLASES.find(c => c.id === claseId)!;
  const etapa = etapaDe(clase.nivel);
  const deClase = <T extends { alumnoId: string }>(xs: T[], id = claseId) => xs.filter(x => claseDe(x.alumnoId).id === id);
  const elecciones = deClase(estado.elecciones).filter(e => e.escenarioId);
  const parts = deClase(estado.participaciones);
  const c = contarEstados(parts);
  const porEscenario = ESCENARIOS.map(e => ({ e, n: elecciones.filter(x => x.escenarioId === e.id).length }))
    .filter(x => x.n > 0).sort((a, b) => b.n - a.n);
  const max = Math.max(1, ...porEscenario.map(x => x.n));
  const delCiclo = CLASES.filter(x => etapaDe(x.nivel) === etapa);

  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-petroli p-5 text-white">
        <button type="button" onClick={tornar} className="-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-sm font-semibold hover:bg-white/20">
          <ArrowLeft size={16} /> Tornar
        </button>
        <p className="mt-3 text-xs font-bold tracking-widest text-white/70">ESTADISTIQUES DERA CLASSA</p>
        <h1 className="text-3xl font-extrabold">{clase.nombre}</h1>
        <p className="text-sm text-white/75">{etapa}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra n={alumnosDeClase(claseId).length} t="Alumnes" />
        <Cifra n={elecciones.length} t="Eleccions enregistrades" />
        <Cifra n={c.Acabada} t="Avaloracions acabades" tono="ok" />
        <Cifra n={c.Pendent + c['En cors']} t="Avaloracions pendentes" tono="avis" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta>
          <h2 className="mb-3 font-bold">Estat des avaloracions</h2>
          <BarraApilada partes={[
            { n: c.Acabada, color: COLOR_ESTADO.Acabada, t: 'Acabades' },
            { n: c['En cors'], color: COLOR_ESTADO['En cors'], t: 'En cors' },
            { n: c.Pendent, color: COLOR_ESTADO.Pendent, t: 'Pendentes' },
            { n: c.ABSENT, color: COLOR_ESTADO.ABSENT, t: 'Absències' },
          ]} />
        </Tarjeta>

        <Tarjeta>
          <h2 className="mb-3 font-bold">Progression per trimèstre</h2>
          <ul className="space-y-3">
            {TRIMESTRES.map(t => {
              const pt = parts.filter(p => p.trimestreId === t.id && p.estado !== 'ABSENT');
              const hechas = pt.filter(p => p.estado === 'Acabada').length;
              return (
                <li key={t.id}>
                  <div className="mb-1 flex flex-wrap justify-between gap-x-3 text-sm">
                    <span className="font-semibold">{t.nombre}</span>
                    <span className="text-xs text-suau">{hechas}/{pt.length} avaloracions · {elecciones.filter(e => e.trimestreId === t.id).length} eleccions</span>
                  </div>
                  <Progreso valor={hechas} max={pt.length} />
                </li>
              );
            })}
          </ul>
        </Tarjeta>

        <Tarjeta>
          <h2 className="font-bold">Scenaris mès trigadi</h2>
          <p className="mb-3 text-xs text-suau">Nombre d’eleccions enregistrades, non nombre d’avaloracions.</p>
          <ul className="space-y-2.5">
            {porEscenario.map(({ e, n }) => (
              <li key={e.id}>
                <div className="flex justify-between text-sm"><span className="font-semibold">{e.emoji} {e.nombre}</span><b>{n}</b></div>
                <div className="mt-1 h-2.5 rounded-full bg-fons"><div className="h-full rounded-full" style={{ width: `${(n / max) * 100}%`, background: e.color }} /></div>
              </li>
            ))}
          </ul>
        </Tarjeta>

        <Tarjeta className="bg-[#fbf3f6]">
          <h2 className="mb-3 flex items-center gap-2 font-bold"><Users size={18} /> Comparacion de cicle · {etapa}</h2>
          <div className="grid grid-cols-2 gap-2">
            <Cifra n={delCiclo.length} t="Classes" />
            <Cifra n={delCiclo.reduce((a, x) => a + alumnosDeClase(x.id).length, 0)} t="Alumnes" />
            <Cifra n={delCiclo.reduce((a, x) => a + deClase(estado.elecciones, x.id).filter(e => e.escenarioId).length, 0)} t="Eleccions" />
            <Cifra n={delCiclo.reduce((a, x) => a + deClase(estado.participaciones, x.id).filter(p => p.estado === 'Acabada').length, 0)} t="Avaloracions acabades" />
          </div>
          <ul className="mt-4 space-y-2">
            {delCiclo.map(x => {
              const px = deClase(estado.participaciones, x.id).filter(p => p.estado !== 'ABSENT');
              const hechas = px.filter(p => p.estado === 'Acabada').length;
              const pct = px.length ? Math.round((hechas / px.length) * 100) : 0;
              return (
                <li key={x.id} className={x.id === claseId ? 'font-bold' : ''}>
                  <div className="mb-1 flex justify-between text-sm"><span>{x.nombre}{x.id === claseId ? ' · aguesta classa' : ''}</span><span>{pct}% acabades</span></div>
                  <Progreso valor={hechas} max={px.length} color={x.id === claseId ? 'var(--color-corau)' : undefined} />
                </li>
              );
            })}
          </ul>
        </Tarjeta>
      </div>
    </div>
  );
}
