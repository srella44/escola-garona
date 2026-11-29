import { useState } from 'react';
import { ChevronRight, ClipboardCheck, ListChecks } from 'lucide-react';
import { CLASES, DOCENTES, ESCENARIOS, TRIMESTRES, type Participacion } from '../demo/datos';
import { useDemo } from '../demo/store';
import { alumno, claseDe, contarEstados, escenario } from '../demo/logica';
import { useSesion } from '../sesion';
import { alumnosDeClase, nombresResponsables, ordenEstado, trimCorto } from '../componentes/comun';
import { Cabecera, Chips, Cifra, EstadoChip, Selector, Tarjeta } from '../ui';

type FiltroEstado = 'toti' | Participacion['estado'];

/** «Eth mèn seguiment» (mis evaluaciones) y «Seguiment generau» (todas, solo consulta). */
export function VistaSeguimiento({ general }: { general: boolean }) {
  const { estado } = useDemo();
  const { yo, ir } = useSesion();
  const [esc, setEsc] = useState('');
  const [clase, setClase] = useState('');
  const [tri, setTri] = useState('');
  const [turno, setTurno] = useState('');
  const [resp, setResp] = useState('');
  const [filtro, setFiltro] = useState<FiltroEstado>('toti');

  const base = general ? estado.participaciones : estado.participaciones.filter(p => p.responsables.includes(yo.id));
  const filtradas = base.filter(p => (!esc || p.escenarioId === esc) && (!clase || claseDe(p.alumnoId).id === clase) &&
    (!tri || p.trimestreId === tri) && (!turno || String(p.turno) === turno) && (!resp || p.responsables.includes(resp)));
  const c = contarEstados(filtradas);
  const lista = filtradas.filter(p => filtro === 'toti' || p.estado === filtro)
    .sort((a, b) => ordenEstado[a.estado] - ordenEstado[b.estado] || a.trimestreId.localeCompare(b.trimestreId) || a.turno - b.turno);
  const turnos = [...new Set(estado.turnos.map(t => t.numero))].sort((a, b) => a - b);
  const TOTI = { v: '', t: 'Toti' };

  return (
    <div className="space-y-4">
      <Cabecera titulo={general ? 'Seguiment generau' : 'Eth mèn seguiment'} icono={general ? <ListChecks /> : <ClipboardCheck />}
        subtitulo={general ? 'Seguiment de toti es docents des tòns cicles. Sonque consulta.' : 'Sonque es avaloracions que t’an assignat, prumèr es pendentes.'} />
      {!general && yo.rol === 'admin' && (
        <Tarjeta><p className="text-sm text-suau">Era direccion non a avaloracions assignades. Consulta eth seguiment generau.</p></Tarjeta>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra n={filtradas.length} t={general ? 'Avaloracions' : 'Assignades'} />
        <Cifra n={c.Pendent} t="Pendentes" tono="avis" />
        <Cifra n={c['En cors']} t="En cors" tono="info" />
        <Cifra n={c.Acabada} t="Avaloradi" tono="ok" />
      </div>
      <Tarjeta className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Selector etiqueta="Scenari" valor={esc} onCambio={setEsc} opciones={[TOTI, ...ESCENARIOS.map(e => ({ v: e.id, t: e.nombre }))]} />
        <Selector etiqueta="Classa" valor={clase} onCambio={setClase} opciones={[{ v: '', t: 'Totes' }, ...CLASES.map(x => ({ v: x.id, t: x.nombre }))]} />
        <Selector etiqueta="Trimèstre" valor={tri} onCambio={setTri} opciones={[TOTI, ...TRIMESTRES.map(t => ({ v: t.id, t: t.nombre }))]} />
        <Selector etiqueta="Torn" valor={turno} onCambio={setTurno} opciones={[TOTI, ...turnos.map(n => ({ v: String(n), t: `Torn ${n}` }))]} />
        {general && <Selector etiqueta="Responsable" valor={resp} onCambio={setResp} opciones={[TOTI, ...DOCENTES.filter(d => d.rol !== 'admin').map(d => ({ v: d.id, t: d.nombre }))]} />}
      </Tarjeta>
      <Chips valor={filtro} onCambio={setFiltro} opciones={[
        { v: 'toti', t: 'Toti', n: filtradas.length }, { v: 'Pendent', t: 'Pendents', n: c.Pendent },
        { v: 'En cors', t: 'En cors', n: c['En cors'] }, { v: 'Acabada', t: 'Avaloradi', n: c.Acabada },
      ]} />
      <Tarjeta className="p-0">
        {!lista.length && <p className="p-4 text-sm text-suau">Cap d’avaloracion damb aguesti filtres.</p>}
        <ul className="divide-y divide-linha">
          {lista.slice(0, 60).map(p => {
            const e = escenario(p.escenarioId)!;
            return (
              <li key={p.id}>
                <button type="button" onClick={() => ir({ v: 'ficha', alumnoId: p.alumnoId, lista: alumnosDeClase(claseDe(p.alumnoId).id).map(a => a.id), trimestreId: p.trimestreId, partId: p.id })}
                  className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fons">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl text-xl" style={{ background: e.color + '22' }}>{e.emoji}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{alumno(p.alumnoId).nombre} <span className="font-normal text-suau">· {claseDe(p.alumnoId).nombre}</span></span>
                    <span className="block truncate text-xs text-suau">{e.nombre} · {trimCorto(p.trimestreId)} · Torn {p.turno}{general ? ` · ${nombresResponsables(p.responsables)}` : ''}</span>
                  </span>
                  <EstadoChip estado={p.estado} />
                  <ChevronRight size={16} className="shrink-0 text-suau" />
                </button>
              </li>
            );
          })}
        </ul>
        {lista.length > 60 && <p className="px-4 py-3 text-xs text-suau">Se mòstren 60 de {lista.length}. Afina es filtres entà veir es autes.</p>}
      </Tarjeta>
    </div>
  );
}
