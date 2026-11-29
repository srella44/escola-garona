import { useState } from 'react';
import { ChartColumn, ChevronRight, FileText, GraduationCap, Users } from 'lucide-react';
import { CLASES } from '../demo/datos';
import { useDemo } from '../demo/store';
import { useSesion } from '../sesion';
import { alumnosDeClase, claseTutor, pasaFiltro, resumenAlumno, type FiltroAlumnos } from '../componentes/comun';
import { Avatar, Boton, Buscador, Cabecera, Chips, Etiqueta, Tarjeta, Volver } from '../ui';

/** Lista de una clase (o la tutoría propia): buscar, filtrar y abrir la ficha. */
export function VistaClase({ claseId, tutoria = false }: { claseId?: string; tutoria?: boolean }) {
  const { estado, avisar } = useDemo();
  const { yo, ir, tornar } = useSesion();
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = useState<FiltroAlumnos>('toti');
  const clase = tutoria ? claseTutor(yo.id) : CLASES.find(c => c.id === claseId);

  if (!clase) {
    return (
      <div>
        <Cabecera titulo="Tutoria" icono={<GraduationCap />} subtitulo="Sonque er alumnat deth tòn grop classa." />
        <Tarjeta><p className="text-sm text-suau">Non ès tutor de cap de classa.</p></Tarjeta>
      </div>
    );
  }
  const alumnos = alumnosDeClase(clase.id).map(a => ({ a, c: resumenAlumno(estado, a.id) }));
  const norm = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const visibles = alumnos.filter(x => pasaFiltro(x.c, filtro) && norm(x.a.nombre).includes(norm(q.trim())));
  const n = (f: FiltroAlumnos) => alumnos.filter(x => pasaFiltro(x.c, f)).length;

  return (
    <div className="space-y-4">
      {tutoria
        ? <Cabecera titulo="Tutoria" icono={<GraduationCap />} subtitulo={`Sonque er alumnat deth tòn grop classa · ${clase.nombre}.`} />
        : <div><Volver onClick={tornar}>Totes es classes</Volver><h1 className="text-2xl font-extrabold">Classa {clase.nombre}</h1></div>}
      <Buscador valor={q} onCambio={setQ} />
      <Chips valor={filtro} onCambio={setFiltro} opciones={[
        { v: 'toti', t: 'Toti', n: n('toti') }, { v: 'pendents', t: 'Sonque pendents', n: n('pendents') },
        { v: 'contunhar', t: 'Contunhar', n: n('contunhar') }, { v: 'acabades', t: 'Acabades', n: n('acabades') },
      ]} />

      <Tarjeta className="flex flex-wrap items-center gap-3">
        <span className="grid size-11 place-items-center rounded-xl bg-petroli/10 text-petroli"><Users size={20} /></span>
        <div className="min-w-0 flex-1">
          <p className="font-bold">Es nòsti alumnes</p>
          <p className="text-sm text-suau">{alumnos.length} alumnes · {clase.nombre}</p>
        </div>
        <Boton variante="secundario" aria-label="Estadistiques dera classa" title="Estadistiques dera classa"
          onClick={() => ir({ v: 'estadisticas', claseId: clase.id })} className="px-3"><ChartColumn size={18} /></Boton>
        <Boton className="w-full sm:w-auto" onClick={() => avisar('ok', 'Demo: eth PDF de comentaris dera classa se genère en servidor ena version reau.')}>
          <FileText size={16} /> PDF de comentaris
        </Boton>
      </Tarjeta>

      <Tarjeta className="p-0">
        {!visibles.length && <p className="p-4 text-sm text-suau">Cap d’alumne damb aguest filtre.</p>}
        <ul className="divide-y divide-linha">
          {visibles.map(({ a, c }) => (
            <li key={a.id}>
              <button type="button" onClick={() => ir({ v: 'ficha', alumnoId: a.id, lista: visibles.map(x => x.a.id) })}
                className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fons">
                <Avatar nombre={a.nombre} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{a.nombre}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {c.Pendent > 0 && <Etiqueta tono="avis">{c.Pendent} pendents</Etiqueta>}
                    {c['En cors'] > 0 && <Etiqueta tono="info">{c['En cors']} en cors</Etiqueta>}
                    {c.Acabada > 0 && <Etiqueta tono="ok">{c.Acabada} acabades</Etiqueta>}
                    {c.ABSENT > 0 && <Etiqueta>{c.ABSENT} absències</Etiqueta>}
                  </span>
                </span>
                <ChevronRight size={18} className="shrink-0 text-suau" />
              </button>
            </li>
          ))}
        </ul>
      </Tarjeta>
    </div>
  );
}
