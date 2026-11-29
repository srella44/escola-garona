import { ChevronLeft, ChevronRight, FileText, GraduationCap, PencilLine, UserRound, UserX } from 'lucide-react';
import { TRIMESTRES, trimestre, type Participacion } from '../demo/datos';
import { useDemo } from '../demo/store';
import { alternarAbsencia, alumno, claseDe, documentoDe, eleccionDe, escenario, esTutorDe, puedeEvaluar } from '../demo/logica';
import { useSesion, type Ruta } from '../sesion';
import { nombresResponsables, turnosDe } from '../componentes/comun';
import { Rubrica } from '../componentes/Rubrica';
import { TextoCompartido } from '../componentes/TextoCompartido';
import { Boton, Etiqueta, Tarjeta, Volver, type Tono } from '../ui';

type RutaFicha = Extract<Ruta, { v: 'ficha' }>;

const ESTILO_TRIM = {
  t1: { fondo: '#e8f3f4', borde: '#9cc9cc', icono: '#1f6f74', Icono: GraduationCap, sub: 'Rubrica d’avaloracion' },
  t2: { fondo: '#f6ebf1', borde: '#d6abc3', icono: '#7b3c66', Icono: PencilLine, sub: 'Avaloracion escrita' },
  t3: { fondo: '#e6f6ec', borde: '#99d3ae', icono: '#1d8a4d', Icono: GraduationCap, sub: 'Rubrica d’avaloracion' },
} as const;

/** Ficha del alumno: primero el trimestre; dentro, escenarios elegidos y evaluación del seleccionado. */
export function VistaFicha({ ruta }: { ruta: RutaFicha }) {
  const { estado, set, avisar } = useDemo();
  const { yo, tornar, reemplazar, ir } = useSesion();
  const { alumnoId, lista, trimestreId } = ruta;
  const a = alumno(alumnoId);
  const clase = claseDe(alumnoId);
  const pos = Math.max(0, lista.indexOf(alumnoId));
  const mover = (d: number) => reemplazar({ ...ruta, alumnoId: lista[pos + d], partId: undefined, foco: false });
  const esTutor = esTutorDe(yo, clase.id) || yo.rol === 'admin';

  const cabecera = (
    <div className="mb-3">
      <div className="flex items-center justify-between gap-2">
        {trimestreId
          ? <Volver onClick={() => reemplazar({ ...ruta, trimestreId: undefined, partId: undefined })}>Trigar un aute trimèstre</Volver>
          : <Volver onClick={tornar}>Tornar ara lista</Volver>}
        {lista.length > 1 && (
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Alumne anterior" disabled={pos === 0} onClick={() => mover(-1)}
              className="grid size-11 place-items-center rounded-xl hover:bg-petroli/5 disabled:opacity-30"><ChevronLeft size={20} /></button>
            <span className="min-w-12 text-center text-sm font-semibold text-suau">{pos + 1}/{lista.length}</span>
            <button type="button" aria-label="Alumne següent" disabled={pos === lista.length - 1} onClick={() => mover(1)}
              className="grid size-11 place-items-center rounded-xl hover:bg-petroli/5 disabled:opacity-30"><ChevronRight size={20} /></button>
          </div>
        )}
      </div>
      <h1 className="text-2xl font-extrabold">{a.nombre}</h1>
      <p className="text-sm text-suau">{clase.nombre}</p>
    </div>
  );

  if (!trimestreId) {
    return (
      <div>
        {cabecera}
        <p className="mb-3 text-sm text-suau">Triga eth trimèstre entà començar era avaloracion:</p>
        <div className="grid gap-3 md:grid-cols-3">
          {TRIMESTRES.map(t => {
            const est = ESTILO_TRIM[t.id as keyof typeof ESTILO_TRIM];
            const parts = estado.participaciones.filter(p => p.alumnoId === alumnoId && p.trimestreId === t.id);
            const hechas = parts.filter(p => p.estado === 'Acabada' || p.estado === 'ABSENT').length;
            const doc = t.modo === 'escrita' ? documentoDe(estado, alumnoId, t.id) : null;
            return (
              <button key={t.id} type="button" onClick={() => reemplazar({ ...ruta, trimestreId: t.id })}
                className="flex min-h-28 items-center gap-4 rounded-3xl p-5 text-left ring-2 transition hover:-translate-y-0.5 hover:shadow-md"
                style={{ background: est.fondo, ['--tw-ring-color' as string]: est.borde }}>
                <span className="grid size-14 shrink-0 place-items-center rounded-2xl text-white" style={{ background: est.icono }}><est.Icono size={26} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xl font-extrabold">{t.nombre}</span>
                  <span className="block text-sm text-suau">{est.sub}</span>
                  <span className="mt-1 block text-xs font-semibold text-suau">
                    {parts.length ? `${hechas}/${parts.length} torns acabadi` : 'Encara sense scenaris'}{doc && doc.revision > 0 ? ` · ${doc.estado}` : ''}
                  </span>
                </span>
                <ChevronRight className="shrink-0 text-suau" />
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const tri = trimestre(trimestreId);
  const turnos = turnosDe(estado, trimestreId);
  const filas = turnos.map(t => ({
    turno: t.numero,
    eleccion: eleccionDe(estado, alumnoId, trimestreId, t.numero),
    p: estado.participaciones.find(p => p.alumnoId === alumnoId && p.trimestreId === trimestreId && p.turno === t.numero),
  }));
  const conPart = filas.filter((f): f is typeof f & { p: Participacion } => !!f.p);
  const elegida = conPart.find(f => f.p.id === ruta.partId)?.p
    ?? conPart.find(f => puedeEvaluar(yo, f.p) && f.p.estado !== 'Acabada')?.p
    ?? conPart[0]?.p;
  const hechas = conPart.filter(f => f.p.estado === 'Acabada' || f.p.estado === 'ABSENT').length;
  const doc = tri.modo === 'escrita' ? documentoDe(estado, alumnoId, trimestreId) : null;
  const est = ESTILO_TRIM[trimestreId as keyof typeof ESTILO_TRIM];

  const absencia = (p: Participacion) => {
    const r = alternarAbsencia(estado, yo, p.id);
    if (!r.ok) return avisar('error', r.mensaje);
    set(r.estado);
    avisar('ok', r.marcada ? 'Absència mercada: non compde ena mèdia.' : 'Absència desmercada.');
  };

  return (
    <div className="space-y-4">
      <div>
        {cabecera}
        <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold" style={{ background: est.fondo, color: est.icono }}>
          <est.Icono size={15} /> {tri.nombre}
        </span>
      </div>

      <Tarjeta className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-suau">{tri.nombre} · {tri.modo === 'escrita' ? 'Avaloracion qualitativa' : 'Rubrica'}{doc && doc.revision > 0 ? ` · informe ${doc.estado}` : ''}</p>
          <div className="mt-2 flex gap-1">
            {conPart.length ? conPart.map(f => (
              <span key={f.p.id} className="h-2 flex-1 rounded-full"
                style={{ background: f.p.estado === 'Acabada' ? '#237479' : f.p.estado === 'En cors' ? '#c9a046' : f.p.estado === 'ABSENT' ? '#a9b6bf' : '#e3e9ed' }} />
            )) : <span className="h-2 flex-1 rounded-full bg-fons" />}
          </div>
        </div>
        <span className="text-lg font-extrabold">{hechas}/{conPart.length}</span>
        {esTutor && conPart.length > 0 && (
          <button type="button" onClick={() => ir({ v: 'informe', alumnoId, trimestreId })}
            className="flex min-h-11 flex-col items-center justify-center rounded-xl px-2 text-xs font-semibold text-petroli hover:bg-petroli/5">
            <FileText size={18} /> Informe
          </button>
        )}
      </Tarjeta>

      <section>
        <h2 className="text-lg font-bold">Scenaris trigadi</h2>
        <p className="mb-3 text-xs text-suau">Un scenari per torn. Toca un scenari entà avalorar-lo; es eleccions venen deth quadèrn d’eleccions.</p>
        {!filas.length && <Tarjeta><p className="text-sm text-suau">Encara non i a torns en aguest trimèstre.</p></Tarjeta>}
        <div className="grid gap-3 md:grid-cols-2">
          {filas.map(f => {
            const esc = escenario(f.p?.escenarioId ?? f.eleccion?.escenarioId ?? null);
            const sel = !!f.p && f.p.id === elegida?.id;
            const chip: [string, Tono] | null = !f.p ? null
              : sel ? ['SELECCIONAT', 'petroli']
              : f.p.estado === 'Pendent' ? ['ENTÀ AVALORAR', 'avis']
              : f.p.estado === 'En cors' ? ['EN CORS', 'info']
              : f.p.estado === 'Acabada' ? ['ACABADA', 'ok'] : ['ABSÈNCIA', 'neutro'];
            return (
              <div key={f.turno} className={`rounded-2xl bg-superficie p-3 shadow-sm ring-1 ${sel ? 'ring-2 ring-petroli' : 'ring-linha'}`}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-bold">
                    <span className="grid size-7 place-items-center rounded-lg bg-petroli text-sm text-white">{f.turno}</span>Scenari {f.turno}
                  </span>
                  {chip && <Etiqueta tono={chip[1]}>{chip[0]}</Etiqueta>}
                </div>
                {f.eleccion?.estado === 'ABSENT' ? (
                  <p className="rounded-xl bg-fons p-3 text-sm text-suau">ABSENT · torn non realizat (alumne incorporat a mieg cors)</p>
                ) : !esc || !f.p ? (
                  <div className="rounded-xl bg-fons p-3 text-sm text-suau">
                    {esc ? `${esc.emoji} ${esc.nombre} · eleccion pendenta d’enlaç` : 'Sense scenari en aguest torn.'}
                    {esTutor && yo.rol !== 'mestre' && (
                      <button type="button" onClick={() => ir({ v: 'eleccions', claseId: clase.id })} className="ml-1 min-h-11 font-semibold text-petroli underline">Assignar</button>
                    )}
                  </div>
                ) : (
                  <button type="button" onClick={() => reemplazar({ ...ruta, partId: f.p!.id, foco: false })} aria-pressed={sel}
                    className={`flex min-h-16 w-full items-center gap-3 rounded-xl p-2 text-left ring-1 ${sel ? 'bg-petroli/5 ring-petroli/40' : 'ring-linha hover:bg-fons'}`}>
                    <span className="grid size-12 shrink-0 place-items-center rounded-xl text-2xl" style={{ background: esc.color }}>{esc.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">{esc.nombre}</span>
                      <span className="block text-xs text-suau">
                        {sel ? 'Estàs avalorant aguest scenari' : puedeEvaluar(yo, f.p) ? 'Tocar entà avalorar' : 'Tocar entà consultar'}
                      </span>
                    </span>
                  </button>
                )}
                {f.p && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-suau">
                    <UserRound size={13} /> {f.p.responsables.length ? `Responsables d’avalorar: ${nombresResponsables(f.p.responsables)}` : 'Sense mèstre responsable assignat'}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {elegida && (
        <>
          <Tarjeta className="ring-2 ring-petroli/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Etiqueta tono="petroli">ARA AVALORANT · SCENARI {elegida.turno}</Etiqueta>
              <Etiqueta tono={elegida.estado === 'Acabada' ? 'ok' : elegida.estado === 'En cors' ? 'info' : elegida.estado === 'ABSENT' ? 'neutro' : 'avis'}>
                {elegida.estado === 'ABSENT' ? 'ABSÈNCIA' : elegida.estado.toUpperCase()}
              </Etiqueta>
            </div>
            <p className="mt-2 text-2xl font-extrabold">{escenario(elegida.escenarioId)?.emoji} {escenario(elegida.escenarioId)?.nombre}</p>
            <div className="mt-2 rounded-xl bg-fons p-3">
              <p className="text-[11px] font-bold tracking-wider text-suau">RESPONSABLES D’AGUESTA AVALORACION</p>
              <p className="font-semibold">{nombresResponsables(elegida.responsables)}</p>
            </div>
            <p className="mt-2 text-xs text-suau">Avaloracion independenta: pòs passar a quinsevolh aute scenari quan volgues.</p>
          </Tarjeta>
          {(puedeEvaluar(yo, elegida) || esTutorDe(yo, clase.id)) && doc?.estado !== 'Validat' && (
            <Boton variante="secundario" onClick={() => absencia(elegida)}>
              <UserX size={16} /> {elegida.estado === 'ABSENT' ? 'Desmercar absència' : 'Mercar absència'}
            </Boton>
          )}
          {elegida.estado === 'ABSENT'
            ? <Tarjeta><p className="text-sm text-suau">Absència mercada: aguesta avaloracion non compde ena mèdia ni en informe. Pòs desmercar-la quan volgues.</p></Tarjeta>
            : tri.modo === 'escrita'
              ? <TextoCompartido key={elegida.id} p={elegida} yo={yo} />
              : <Rubrica key={elegida.id} p={elegida} yo={yo} foco={ruta.foco && elegida.id === ruta.partId} />}
        </>
      )}
    </div>
  );
}
