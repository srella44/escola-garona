import { useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { ETAPAS, etapaDe } from '@garona/reglas-escenarios';
import { useDatos } from '../../datos';
import { alumnosDeClase, ESTILO_NIVEL } from '../../componentes/comun';
import { Chips, Selector } from '../../ui';
import { CabeceraConsola } from './Consola';

/*
 * Consòla › Tutories: el tutor de cada clase del curso, cambiado con un solo toque (se guarda al momento y queda
 * en el registro). Las clases se ven por etapa; «Sense tutor» filtra las que faltan.
 */
export function VistaConsolaTutories() {
  const { estado, ejecutar, avisar } = useDatos();
  const [filtro, setFiltro] = useState<'toti' | 'sense'>('toti');
  const sin = estado.clases.filter(c => !c.tutorId);
  const opciones = [{ v: '', t: '— sense tutor —' }, ...estado.docentes.map(d => ({ v: d.id, t: d.nombre }))];
  const cambiar = async (claseId: string, nombre: string, docenteId: string) => {
    const r = await ejecutar({ t: 'tutor', claseId, docenteId: docenteId || null });
    if (r.ok) avisar('ok', docenteId ? `${nombre}: ${estado.docentes.find(d => d.id === docenteId)?.nombre}.` : `${nombre}: sense tutor.`);
  };
  return (
    <div className="space-y-3">
      <CabeceraConsola titulo="Tutories" icono={<GraduationCap />} subtitulo={`Tutor de cada classa · ${estado.curso.nombre}`} />
      <Chips valor={filtro} onCambio={setFiltro} opciones={[{ v: 'toti', t: 'Totes', n: estado.clases.length }, { v: 'sense', t: 'Sense tutor', n: sin.length }]} />
      {ETAPAS.map(et => {
        const clases = estado.clases.filter(c => etapaDe(c.nivel) === et && (filtro === 'toti' || !c.tutorId));
        if (!clases.length) return null;
        return (
          <section key={et}>
            <h2 className="mb-1.5 px-1 text-xs font-black tracking-wider text-suau uppercase">{et}</h2>
            <ul className="divide-y-2 divide-linha overflow-hidden rounded-3xl border-2 border-linha bg-superficie">
              {clases.map(c => {
                const n = alumnosDeClase(estado, c.id).length;
                const st = ESTILO_NIVEL[c.nivel];
                return (
                  <li key={c.id} className="flex items-center gap-3 px-3 py-2">
                    <span className="grid size-11 shrink-0 place-items-center rounded-2xl text-sm font-black" style={{ background: st.fondo, color: st.color }}>{c.nombre.replace(' ', '')}</span>
                    <span className="w-20 shrink-0 text-xs font-semibold text-suau">{n ? `${n} alumnes` : 'sense alumnat'}</span>
                    <Selector className="flex-1" oculta etiqueta={`Tutor de ${c.nombre}`} valor={c.tutorId ?? ''} onCambio={v => void cambiar(c.id, c.nombre, v)} opciones={opciones} />
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
