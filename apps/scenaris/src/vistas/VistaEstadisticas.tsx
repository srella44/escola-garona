import { esResponsable, etapaDe , pl } from '@garona/reglas-escenarios';
import { useSesion } from '../sesion';
import {
  abierta, alumnosDeClase, claseDeAlumno, clasesConAlumnos,
} from '../componentes/comun';
import { BarraApilada, COLOR_ESTADO, Progreso, Tarjeta, Volver } from '../ui';
import { contarEstados, eleccionDe } from '@garona/reglas-escenarios';
import { useDatos } from '../datos';
import { PastillaEsc } from '../componentes/Escenario';

/*
 * Estadísticas de una clase. En Zite: cabecera decorativa, 8 cifras sueltas (alumnos, elecciones…)
 * y 4 tarjetas. Aquí, tres respuestas útiles: cuánto falta, de quién depende y qué falta por registrar;
 * después el progreso por trimestre y los escenarios elegidos.
 */
export function VistaEstadisticas({ claseId }: { claseId: string }) {
  const { estado } = useDatos();
  const { tornar, ir } = useSesion();
  const clase = clasesConAlumnos(estado).find(c => c.id === claseId)!;
  const etapa = etapaDe(clase.nivel);
  const alumnos = alumnosDeClase(estado, claseId);
  const deClase = <T extends { alumnoId: string }>(xs: T[], id = claseId) => xs.filter(x => claseDeAlumno(estado, x.alumnoId).id === id);
  const parts = deClase(estado.participaciones);
  const c = contarEstados(parts);
  const validas = parts.length - c.ABSENT;
  const pct = validas ? Math.round((c.Acabada / validas) * 100) : 0;
  const porDocente = estado.docentes.map(d => ({ d, n: parts.filter(p => abierta(p) && esResponsable(estado, d.id, p)).length }))
    .filter(x => x.n > 0).sort((a, b) => b.n - a.n);
  const sinEleccion = estado.turnos.map(t => ({ t, n: alumnos.filter(a => !eleccionDe(estado, a.id, t.trimestreId, t.numero)).length })).filter(x => x.n);
  const elecciones = deClase(estado.elecciones).filter(e => e.escenarioId);
  const porEscenario = estado.escenarios.map(e => ({ e, n: elecciones.filter(x => x.escenarioId === e.id).length })).filter(x => x.n).sort((a, b) => b.n - a.n);
  const max = Math.max(1, ...porEscenario.map(x => x.n));
  const informes = deClase(estado.documentos);
  const delCiclo = clasesConAlumnos(estado).filter(x => etapaDe(x.nivel) === etapa);

  return (
    <div className="space-y-4">
      <div>
        <Volver onClick={tornar}>Tornar</Volver>
        <h1 className="text-2xl font-black">Estadistiques · {clase.nombre}</h1>
        <p className="text-sm text-suau">{pl(alumnos.length, 'alumne', 'alumnes')} · {etapa}</p>
      </div>

      <Tarjeta>
        <p className="text-sm"><b className="text-3xl font-extrabold text-ok">{pct}%</b> des avaloracions acabades <span className="text-suau">({c.Acabada} de {validas})</span></p>
        <ul className="mt-3 space-y-2.5">
          {estado.trimestres.map(t => {
            const pt = parts.filter(p => p.trimestreId === t.id);
            const ct = contarEstados(pt);
            return (
              <li key={t.id}>
                <p className="mb-1 flex justify-between text-sm"><span className="font-semibold">{t.nombre}</span>
                  <span className="text-xs text-suau">{pt.length ? `${ct.Acabada}/${pt.length - ct.ABSENT} acabades` : 'sense scenaris'}</span></p>
                <BarraApilada partes={[
                  { n: ct.Acabada, color: COLOR_ESTADO.Acabada, t: 'acabades' }, { n: ct['En cors'], color: COLOR_ESTADO['En cors'], t: 'en cors' },
                  { n: ct.Pendent, color: COLOR_ESTADO.Pendent, t: 'pendentes' }, { n: ct.ABSENT, color: COLOR_ESTADO.ABSENT, t: 'absències' },
                ].filter(x => x.n)} />
              </li>
            );
          })}
        </ul>
        {informes.length > 0 && (
          <p className="mt-3 border-t border-linha pt-2 text-sm text-suau">
            Informes deth 2au trimèstre: <b className="text-tinta">{informes.filter(d => d.estado === 'Validat').length} validadi</b> · {informes.filter(d => d.estado === 'Entà revisar').length} entà revisar · {alumnos.length - informes.length} sense començar
          </p>
        )}
      </Tarjeta>

      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta>
          <h2 className="mb-2 font-bold">Qui a avaloracions pendentes</h2>
          {!porDocente.length ? <p className="text-sm text-suau">Arrés: tot ei avalorat.</p> : (
            <ul className="divide-y divide-linha text-sm">
              {porDocente.map(({ d, n }) => (
                <li key={d.id} className="flex items-center justify-between py-2"><span className="font-semibold">{d.nombre}</span><span className="rounded-full bg-avis-suau px-2 font-bold text-avis">{n}</span></li>
              ))}
            </ul>
          )}
        </Tarjeta>
        <Tarjeta>
          <h2 className="mb-2 font-bold">Eleccions sense registrar</h2>
          {!sinEleccion.length ? <p className="text-sm text-suau">Tota era classa a scenari en toti es torns.</p> : (
            <ul className="divide-y divide-linha text-sm">
              {sinEleccion.map(({ t, n }) => (
                <li key={t.id}>
                  <button type="button" onClick={() => ir({ v: 'eleccions', claseId, turnoId: t.id })} className="flex min-h-11 w-full items-center justify-between text-left">
                    <span className="font-semibold">T{estado.trimestres.find(x => x.id === t.trimestreId)?.numero} · {t.nombre}</span>
                    <span className="rounded-full bg-avis-suau px-2 font-bold text-avis">{pl(n, 'alumne', 'alumnes')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
        <Tarjeta>
          <h2 className="font-bold">Scenaris mès triadi</h2>
          <p className="mb-2 text-xs text-suau">Eleccions enregistrades en aguest cors.</p>
          <ul className="space-y-1.5">
            {porEscenario.map(({ e, n }) => (
              <li key={e.id} className="grid grid-cols-[8.5rem_1fr_1.5rem] items-center gap-2 text-sm">
                <span className="flex min-w-0 items-center gap-1.5 font-bold"><PastillaEsc e={e} mida="sm" /><span className="truncate">{e.nombre}</span></span>
                <span className="h-2.5 rounded-full bg-fons"><span className="block h-full rounded-full" style={{ width: `${(n / max) * 100}%`, background: e.color }} /></span>
                <b className="text-right">{n}</b>
              </li>
            ))}
          </ul>
        </Tarjeta>
        <Tarjeta>
          <h2 className="mb-2 font-bold">{etapa}: avaloracions acabades</h2>
          <ul className="space-y-2">
            {delCiclo.map(x => {
              const px = deClase(estado.participaciones, x.id).filter(p => p.estado !== 'ABSENT');
              const hechas = px.filter(p => p.estado === 'Acabada').length;
              return (
                <li key={x.id} className={x.id === claseId ? 'font-bold' : ''}>
                  <div className="mb-1 flex justify-between text-sm"><span>{x.nombre}</span><span>{px.length ? Math.round((hechas / px.length) * 100) : 0}%</span></div>
                  <Progreso valor={hechas} max={px.length} color={x.id === claseId ? 'var(--color-irange)' : undefined} />
                </li>
              );
            })}
          </ul>
        </Tarjeta>
      </div>
    </div>
  );
}
