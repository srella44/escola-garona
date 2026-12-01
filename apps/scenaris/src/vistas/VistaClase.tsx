import { useState } from 'react';
import { ChartColumn, FileText, GraduationCap } from 'lucide-react';
import { useSesion } from '../sesion';
import {
  alumnosDeClase, claseTutor, ordenEstado, pasaFiltro, resumenAlumno, trimestrePorDefecto, type FiltroAlumnos, clasesConAlumnos,
} from '../componentes/comun';
import { Avatar, Buscador, Chips, LeyendaPuntos, Puntos, Vacio, Volver } from '../ui';
import { useDatos } from '../datos';

/*
 * Lista de una clase (o la tutoría): una fila densa por alumno con un grupo de
 * puntos por trimestre (un punto por turno, color = estado). Tocar un trimestre
 * abre la ficha directamente en ese trimestre: en Zite eran tarjetas grandes y
 * después otra pantalla para elegir el trimestre.
 */
export function VistaClase({ claseId, tutoria = false }: { claseId?: string; tutoria?: boolean }) {
  const { estado, avisar, yo } = useDatos();
  const { ir, tornar } = useSesion();
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = useState<FiltroAlumnos>('toti');
  const clase = tutoria ? claseTutor(estado, yo.id) : clasesConAlumnos(estado).find(c => c.id === claseId);

  if (!clase) {
    return (
      <div className="space-y-4">
        <h1 className="flex items-center gap-2 text-2xl font-extrabold"><GraduationCap /> Tutoria</h1>
        <Vacio>Non ès tutor de cap de classa. Es tues avaloracions son en «Auei» e «Seguiment».</Vacio>
      </div>
    );
  }
  const alumnos = alumnosDeClase(estado, clase.id).map(a => ({ a, c: resumenAlumno(estado, a.id) }));
  const norm = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const visibles = alumnos.filter(x => pasaFiltro(x.c, filtro) && norm(x.a.nombre).includes(norm(q.trim())));
  const n = (f: FiltroAlumnos) => alumnos.filter(x => pasaFiltro(x.c, f)).length;
  const lista = visibles.map(x => x.a.id);

  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          {!tutoria && <Volver onClick={tornar}>Auei</Volver>}
          <h1 className="text-2xl font-extrabold">{tutoria ? `Tutoria · ${clase.nombre}` : `Classa ${clase.nombre}`}</h1>
          <p className="text-sm text-suau">{alumnos.length} alumnes · {n('pendents')} damb avaloracions pendentes</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button type="button" aria-label="Estadistiques dera classa" title="Estadistiques dera classa" onClick={() => ir({ v: 'estadisticas', claseId: clase.id })}
            className="grid size-11 place-items-center rounded-xl bg-superficie text-petroli ring-1 ring-linha hover:bg-fons"><ChartColumn size={18} /></button>
          <button type="button" aria-label="PDF de comentaris dera classa" title="PDF de comentaris dera classa"
            onClick={() => avisar('ok', 'Demo: eth PDF de comentaris dera classa se genère en servidor ena version reau.')}
            className="grid size-11 place-items-center rounded-xl bg-superficie text-petroli ring-1 ring-linha hover:bg-fons"><FileText size={18} /></button>
        </div>
      </div>

      <Buscador valor={q} onCambio={setQ} />
      <Chips valor={filtro} onCambio={setFiltro} opciones={[
        { v: 'toti', t: 'Toti', n: n('toti') }, { v: 'pendents', t: 'Pendents', n: n('pendents') },
        { v: 'contunhar', t: 'En cors', n: n('contunhar') }, { v: 'acabades', t: 'Acabadi', n: n('acabades') },
      ]} />

      {!visibles.length ? <Vacio>Cap d’alumne damb aguest filtre.</Vacio> : (
        <ul className="divide-y divide-linha overflow-hidden rounded-2xl bg-superficie shadow-sm ring-1 ring-linha">
          <li className="hidden items-center gap-2 bg-fons/60 px-3 py-1.5 text-[11px] font-bold tracking-wider text-suau uppercase sm:flex" aria-hidden>
            <span className="flex-1">Alumne</span>
            {estado.trimestres.map(t => <span key={t.id} className="w-20 text-center">{t.nombre.replace(' trimèstre', ' trim.')}</span>)}
          </li>
          {visibles.map(({ a }) => {
            const parts = estado.participaciones.filter(p => p.alumnoId === a.id);
            return (
              <li key={a.id} className="flex items-center gap-1 pr-1">
                <button type="button" onClick={() => ir({ v: 'ficha', alumnoId: a.id, lista, trimestreId: trimestrePorDefecto(estado, a.id, yo) })}
                  className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-1.5 pl-3 text-left hover:bg-fons/60">
                  <Avatar nombre={a.nombre} className="size-9 text-xs" />
                  <span className="truncate font-semibold">{a.nombre}</span>
                </button>
                {estado.trimestres.map(t => {
                  const pt = parts.filter(p => p.trimestreId === t.id).sort((x, y) => x.turno - y.turno);
                  const pend = pt.filter(p => ordenEstado[p.estado] <= 1).length;
                  return (
                    <button key={t.id} type="button" onClick={() => ir({ v: 'ficha', alumnoId: a.id, lista, trimestreId: t.id })}
                      aria-label={`${a.nombre} · ${t.nombre}${pt.length ? `: ${pend} pendentes de ${pt.length}` : ': sense scenaris'}`}
                      className="flex min-h-11 w-[4.25rem] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl hover:bg-fons sm:w-20">
                      <span className="text-[10px] font-bold text-suau sm:hidden">T{t.numero}</span>
                      <Puntos estados={pt.map(p => p.estado)} className="justify-center" />
                    </button>
                  );
                })}
              </li>
            );
          })}
        </ul>
      )}
      <LeyendaPuntos />
    </div>
  );
}
