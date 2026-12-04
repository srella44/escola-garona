import { useState } from 'react';
import { CalendarRange, ChartColumn, ChevronRight, LayoutGrid, Lock, LockOpen, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useSesion } from '../sesion';
import { claseDeAlumno, clasesConAlumnos } from '../componentes/comun';
import { BarraApilada, Boton, Buscador, COLOR_ESTADO, Confirmar, Etiqueta, Progreso, Segmentado, Selector, Tarjeta, Vacio } from '../ui';
import { esResponsable, contarEstados, EXPLICACION_MEDIA, FORMAS_CARATULA, type ModoMedia , pl } from '@garona/reglas-escenarios';
import { fuente } from '../fuente';
import { useDatos } from '../datos';
import { CabeceraConsola } from './consola/Consola';
import { NOMBRE_FORMA } from './consola/Scenaris';
import { Caratula } from '../componentes/Caratula';

/*
 * Consola · Resum. En Zite: cabecera decorativa, cuatro cifras de inventario (alumnos, clases,
 * escenarios) y cuatro tarjetas-enlace. Aquí: dónde va retrasada la evaluación (por clase y
 * por docente) y el estado de los informes.
 */
export function VistaResum() {
  const { estado } = useDatos();
  const { ir } = useSesion();
  const c = contarEstados(estado.participaciones);
  const informes = (e: string) => estado.documentos.filter(d => d.estado === e).length;
  const [tri, setTri] = useState('toti');
  const deTri = estado.participaciones.filter(p => (tri === 'toti' || p.trimestreId === tri) && p.estado !== 'ABSENT');
  const fila = (ps: typeof deTri) => {
    const hechas = ps.filter(p => p.estado === 'Acabada').length;
    return { hechas, total: ps.length, pend: ps.length - hechas, pct: ps.length ? Math.round((hechas / ps.length) * 100) : 100 };
  };
  const porClase = clasesConAlumnos(estado).map(cl => ({ cl, ...fila(deTri.filter(p => claseDeAlumno(estado, p.alumnoId).id === cl.id)) }))
    .sort((x, y) => x.pct - y.pct);
  const porDocente = estado.docentes.map(d => ({ d, ...fila(deTri.filter(p => esResponsable(estado, d.id, p))) }))
    .filter(x => x.total).sort((x, y) => x.pct - y.pct || y.pend - x.pend);
  const media = porDocente.length ? porDocente.reduce((a, x) => a + x.pct, 0) / porDocente.length : 100;
  const validas = estado.participaciones.length - c.ABSENT;
  const color = (pct: number) => (pct >= 80 ? 'var(--color-ok-viu)' : pct >= 50 ? 'var(--color-avis-viu)' : 'var(--color-error-viu)');
  return (
    <div className="space-y-4">
      <CabeceraConsola titulo="Progrès" icono={<ChartColumn />} subtitulo={`${estado.curso.nombre} · on va endarrèr era avaloracion.`} />
      <Tarjeta>
        <p className="mb-2 text-sm"><b className="text-2xl font-black">{validas ? Math.round((c.Acabada / validas) * 100) : 0}%</b> des avaloracions acabades · {c.Pendent + c['En cors']} pendentes</p>
        <BarraApilada partes={[
          { n: c.Acabada, color: COLOR_ESTADO.Acabada, t: 'acabades' }, { n: c['En cors'], color: COLOR_ESTADO['En cors'], t: 'en cors' },
          { n: c.Pendent, color: COLOR_ESTADO.Pendent, t: 'pendentes' }, { n: c.ABSENT, color: COLOR_ESTADO.ABSENT, t: 'absències' },
        ]} />
        <p className="mt-3 border-t-2 border-linha pt-2 text-sm text-suau">
          Informes 2au trimèstre: <b className="text-tinta">{informes('Validat')} validadi</b> · {informes('Entà revisar')} entà revisar · {informes('En cors')} en cors
        </p>
      </Tarjeta>
      <h2 className="px-1 pt-1 text-lg font-black">Progrès dera avaloracion</h2>
      <Segmentado etiqueta="Trimèstre deth progrès" valor={tri} onCambio={setTri}
        opciones={[{ v: 'toti', t: 'Toti' }, ...estado.trimestres.map(t => ({ v: t.id, t: `T${t.numero}`, aria: t.nombre }))]} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta className="p-0">
          <h3 className="px-4 pt-3 pb-1 font-black">Per classa</h3>
          <ul className="divide-y-2 divide-linha" aria-label="Progrès per classa">
            {porClase.map(({ cl, hechas, total, pct }) => (
              <li key={cl.id}>
                <button type="button" onClick={() => ir({ v: 'clase', claseId: cl.id })} className="flex min-h-12 w-full items-center gap-3 px-4 text-left hover:bg-fons/60">
                  <span className="w-12 font-black">{cl.nombre}</span>
                  <span className="flex-1"><Progreso valor={hechas} max={total} color={color(pct)} /></span>
                  <span className="w-16 text-right text-xs font-bold text-suau">{hechas}/{total}</span>
                  <ChevronRight size={16} className="text-suau" />
                </button>
              </li>
            ))}
          </ul>
        </Tarjeta>
        <Tarjeta className="p-0">
          <h3 className="px-4 pt-3 pb-1 font-black">Per docent · qui va endarrèr</h3>
          <ul className="divide-y-2 divide-linha" aria-label="Progrès per docent">
            {porDocente.map(({ d, hechas, total, pend, pct }) => (
              <li key={d.id} className="flex min-h-12 items-center gap-3 px-4 py-1.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 font-extrabold">{d.nombre}{pct < media - 15 && pend > 0 && <Etiqueta tono="error">endarrèr</Etiqueta>}</span>
                  <span className="mt-1 block"><Progreso valor={hechas} max={total} color={color(pct)} /></span>
                </span>
                <span className="w-14 text-right text-xs font-bold text-suau">{hechas}/{total}</span>
                <span className={`min-w-10 rounded-full px-2 text-center font-black ${pend ? 'bg-avis-suau text-avis' : 'bg-ok-suau text-ok'}`} title="pendentes">{pend}</span>
              </li>
            ))}
          </ul>
        </Tarjeta>
      </div>
    </div>
  );
}

/**
 * Consòla › Trimèstres: barrar o tornar a dubrir cada trimestre (con lo que supone, dicho antes) y las rúbricas
 * activas por etapa (versionadas), con acceso al seguimiento general.
 */
export function VistaTrimestres() {
  const { estado, ejecutar } = useDatos();
  const { raiz } = useSesion();
  const [cerrar, setCerrar] = useState<{ id: string; nombre: string; cerrado: boolean } | null>(null);
  return (
    <div className="space-y-4">
      <CabeceraConsola titulo="Trimèstres" icono={<CalendarRange />} subtitulo="Barrar trimèstres e rubriques actives." />
      <ul className="space-y-2">
        {estado.trimestres.map(t => {
          const c = contarEstados(estado.participaciones.filter(p => p.trimestreId === t.id));
          const abiertas = c.Pendent + c['En cors'];
          return (
            <li key={t.id} className="flex flex-wrap items-center gap-3 rounded-3xl border-2 border-linha bg-superficie p-3">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 font-black">{t.nombre} <Etiqueta tono={t.cerrado ? 'error' : 'ok'}>{t.cerrado ? 'Barrat' : 'Dubèrt'}</Etiqueta></span>
                <span className="block text-xs font-semibold text-suau">{t.modo === 'escrita' ? 'Comentari compartit' : 'Rubrica'} · {pl(c.Acabada, 'acabada', 'acabades')} · {pl(abiertas, 'pendenta', 'pendentes')}</span>
              </span>
              <Boton variante={t.cerrado ? 'secundario' : 'primario'} onClick={() => setCerrar({ id: t.id, nombre: t.nombre, cerrado: !t.cerrado })}>
                {t.cerrado ? <><LockOpen size={15} /> Dubrir</> : <><Lock size={15} /> Barrar</>}
              </Boton>
            </li>
          );
        })}
      </ul>
      <Boton variante="secundario" onClick={() => raiz({ v: 'seguiment', general: true })}><LayoutGrid size={16} /> Seguiment generau</Boton>
      <h2 className="px-1 pt-2 text-lg font-black">Rubriques</h2>
      {!estado.rubricas.length && <Vacio>Encara non i a rubriques.</Vacio>}
      {estado.rubricas.map(r => {
        const areas = [...new Set(r.indicadores.map(i => i.area))];
        return (
          <details key={r.id} className="group rounded-3xl border-2 border-linha bg-superficie">
            <summary className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2">
              <span className="min-w-0 flex-1"><b>{r.nombre} · v{r.version}</b><span className="block text-xs text-suau">{r.etapa} · {pl(r.indicadores.length, 'indicador', 'indicadors')} · {r.activa ? 'activa' : 'non activa'}</span></span>
              <ChevronRight size={18} className="text-suau transition group-open:rotate-90" />
            </summary>
            <div className="px-4 pb-3">
              {areas.map(area => {
                const inds = r.indicadores.filter(i => i.area === area);
                return (
                  <div key={area} className="mb-3">
                    <p className="text-xs font-bold tracking-wider text-suau uppercase">{inds[0].areaTitulo}</p>
                    {[...new Set(inds.map(i => i.bloque))].map(b => (
                      <p key={b} className="text-sm"><b>{b}</b> · {inds.find(i => i.bloque === b)!.bloqueTitulo} <span className="text-suau">({inds.filter(i => i.bloque === b).length})</span></p>
                    ))}
                  </div>
                );
              })}
            </div>
          </details>
        );
      })}
      <p className="rounded-2xl border border-dashed border-linha bg-superficie/60 p-4 text-sm text-suau">Version naua de rubrica e anullacion d’avaloracions damb còpia recuperabla: pendents (era base ja guarde era version de cada avaloracion).</p>
      {cerrar && (
        <Confirmar titulo={cerrar.cerrado ? `Barrar eth ${cerrar.nombre}?` : `Tornar a dubrir eth ${cerrar.nombre}?`} textoOk={cerrar.cerrado ? 'Barrar' : 'Dubrir'} peligro={cerrar.cerrado}
          onCerrar={() => setCerrar(null)} onOk={() => { const c = cerrar; setCerrar(null); void ejecutar({ t: 'trimestre', trimestreId: c.id, cerrado: c.cerrado }); }}>
          {cerrar.cerrado
            ? <p>Ja non se podràn cambiar eleccions, nòtes, tèxtes ni ajustaments d’aguest trimèstre, e era web der alumnat se barre. Sonque era direccion lo pòt tornar a dubrir.</p>
            : <p>Eth profesorat poderà tornar a cambiar eleccions e avaloracions d’aguest trimèstre.</p>}
        </Confirmar>
      )}
    </div>
  );
}

/** Consòla › Configuracion: regla de la media, forma de las carátulas, registro de cambios y (demo) reinicio. */
export function VistaConfig() {
  const { estado, ejecutar, avisar, recargar } = useDatos();
  const [q, setQ] = useState('');
  const registro = estado.registro.filter(r => `${r.accion} ${r.quien} ${r.detalle}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-4">
      <CabeceraConsola titulo="Configuracion" icono={<SlidersHorizontal />} subtitulo="Règla dera mèdia, caratules e registre de cambis." />
      <Tarjeta>
        <h2 className="mb-2 font-bold">Mèdia de blòc e d’area</h2>
        <Selector etiqueta="Règla deth centre" valor={estado.config.modoMedia} onCambio={m => void ejecutar({ t: 'modoMedia', modo: m as ModoMedia })}
          opciones={[{ v: 'medias', t: 'Mèdia des mèdies de cada indicador (per defècte)' }, { v: 'celdas', t: 'Totes es cèlules (coma en Zite)' }]} />
        <p className="mt-2 text-sm text-suau">{EXPLICACION_MEDIA[estado.config.modoMedia]}</p>
      </Tarjeta>
      <Tarjeta>
        <h2 className="mb-1 font-bold">Forma des caratules</h2>
        <p className="mb-3 text-sm text-suau">Coma se ven es cartèls des scenaris, tanben ena web der alumnat. Eth cartèl se ve sencer.</p>
        <div className="grid grid-cols-3 gap-3" role="group" aria-label="Forma des caratules">
          {FORMAS_CARATULA.map(f => {
            const e = estado.escenarios[0];
            const on = (estado.config.formaCaratula ?? 'adhesiu') === f;
            return (
              <button key={f} type="button" aria-pressed={on} onClick={() => void ejecutar({ t: 'formaCaratula', forma: f })}
                className={`flex flex-col items-center gap-2 rounded-3xl border-2 p-3 pt-4 text-sm font-extrabold ${on ? 'border-irange bg-sorelh-suau' : 'border-linha hover:bg-fons'}`}>
                {e && <Caratula e={e} forma={f} mida="sm" className="w-full max-w-24" />}
                {NOMBRE_FORMA[f]}
              </button>
            );
          })}
        </div>
      </Tarjeta>
      <Tarjeta>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Registre de cambis</h2>
          {fuente.demo && <Boton variante="suave" onClick={() => { fuente.demo!.reiniciar(); void recargar(); avisar('ok', 'Demo reiniciada.'); }}><RotateCcw size={15} /> Reiniciar demo</Boton>}
        </div>
        <Buscador valor={q} onCambio={setQ} placeholder="Filtrar…" />
        {!registro.length && <p className="mt-3 text-sm text-suau">{estado.registro.length ? 'Cap de cambi damb aguest filtre.' : 'Encara non i a cambis enregistradi.'}</p>}
        <ul className="mt-3 divide-y-2 divide-linha text-sm">
          {registro.map((r, i) => (
            <li key={i} className="py-2">
              <p className="flex flex-wrap justify-between gap-x-3"><span className="font-semibold">{r.accion}</span><span className="font-mono text-xs text-suau">{(r.at || '').slice(0, 16).replace('T', ' ')}</span></p>
              <p className="text-suau">{r.quien} · {r.detalle}</p>
            </li>
          ))}
        </ul>
      </Tarjeta>
    </div>
  );
}
