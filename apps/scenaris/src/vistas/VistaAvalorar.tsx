import { useState } from 'react';
import { ArrowRight, ListChecks, UserRound } from 'lucide-react';
import { useSesion } from '../sesion';
import { abierta, agrupar, claseDeAlumno, guardarModo, leerModo, rutaGrupo, trimCorto, trimestreDe, type ModoAvaluar } from '../componentes/comun';
import { COLOR_ETAPA, PastillaEsc, varEsc } from '../componentes/Escenario';
import { Cabecera, Chips, Puntos, Segmentado, Vacio } from '../ui';
import { ETAPAS, esResponsable, escenario, pl } from '@garona/reglas-escenarios';
import { useDatos } from '../datos';

/*
 * «Avalorar» (botón central): mis grupos (escenario · trimestre · turno) con lo pendiente primero. Un modo
 * recordado en el dispositivo: por alumno (la ficha, alumno a alumno) o por indicador (un indicador y todo
 * el grupo con 1–4). «Contunhar» abre el grupo en ese modo, en el siguiente alumno o indicador pendiente.
 */
export function VistaAvalorar() {
  const { estado, yo } = useDatos();
  const { ir } = useSesion();
  const [modo, setModo] = useState<ModoAvaluar>(leerModo);
  const [filtro, setFiltro] = useState<'pend' | 'toti'>('pend');
  const mias = estado.participaciones.filter(p => esResponsable(estado, yo.id, p));
  const grupos = agrupar(estado, mias);
  const abiertos = grupos.filter(g => g.parts.some(abierta));
  const lista = (filtro === 'pend' ? abiertos : grupos).sort((a, b) => Number(b.parts.some(abierta)) - Number(a.parts.some(abierta)));

  return (
    <div className="space-y-3">
      <Cabecera titulo="Avalorar" subtitulo="Es tòns grops, per cicle, scenari e torn." />
      <Segmentado etiqueta="Mòde d’avalorar" valor={modo} onCambio={m => { setModo(m); guardarModo(m); }} opciones={[
        { v: 'alumne', t: <><UserRound size={16} /> Per alumne</> },
        { v: 'indicador', t: <><ListChecks size={16} /> Per indicador</> },
      ]} />
      <p className="px-1 text-xs font-semibold text-suau">
        {modo === 'indicador' ? 'Un indicador e tot eth grop damb 1–4: ideau entà avalorar ena classa.' : 'Un alumne e tota era sua rubrica; desliza entà passar ath següent.'}
      </p>
      <Chips valor={filtro} onCambio={setFiltro} opciones={[{ v: 'pend', t: 'Damb pendents', n: abiertos.length }, { v: 'toti', t: 'Toti', n: grupos.length }]} />
      {!lista.length && <Vacio>{mias.length ? 'Non as cap d’avaloracion pendenta. Bon trabalh!' : 'Encara non t’an assignat cap d’avaloracion.'}</Vacio>}
      {ETAPAS.map(et => {
        const gs = lista.filter(g => g.etapa === et);
        if (!gs.length) return null;
        const color = COLOR_ETAPA[et];
        return (
          <section key={et} aria-label={et} className="ciclo rounded-[1.75rem] p-2.5 sm:p-3" style={{ ['--g' as string]: color }}>
            <h2 className="mb-2 flex items-center gap-2 px-1">
              <span className="size-3 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
              <span className="text-lg font-black" style={{ color: `color-mix(in srgb, ${color} 70%, var(--color-tinta))` }}>{et}</span>
              <span className="ml-auto rounded-full bg-superficie px-2 py-0.5 text-xs font-bold text-suau">{pl(gs.length, 'grop', 'grops')}</span>
            </h2>
            <ul className="space-y-2.5">
              {gs.map(g => {
                const e = escenario(estado, g.escenarioId);
                const validas = g.parts.filter(p => p.estado !== 'ABSENT');
                const pend = validas.filter(abierta).length;
                const escrita = trimestreDe(estado, g.trimestreId).modo === 'escrita';
                const clases = [...new Set(g.parts.map(p => claseDeAlumno(estado, p.alumnoId).nombre))].join(', ');
                return (
                  <li key={g.clave} className="rounded-3xl border-2 border-linha bg-superficie p-3" style={varEsc(e)}>
                    <div className="flex items-center gap-3">
                      <PastillaEsc e={e} mida="lg" tono="fuerte" inclinada="e" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-black">{e?.nombre ?? '—'} <span className="font-bold text-suau">· Torn {g.turno}</span></p>
                        <p className="truncate text-xs font-semibold text-suau">{trimCorto(estado, g.trimestreId)} · {escrita ? 'tèxte compartit' : 'rubrica'} · {clases}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-black ${pend ? 'bg-avis-suau text-avis' : 'bg-ok-suau text-ok'}`}>{pend ? `${pend} pend.` : 'Fèt'}</span>
                    </div>
                    <div className="mt-2.5 flex items-center gap-3">
                      <Puntos estados={g.parts.map(p => p.estado)} className="min-w-0 flex-1" />
                      <button type="button" onClick={() => ir(rutaGrupo(estado, yo, g, modo))}
                        aria-label={`Avalorar ${e?.nombre ?? ''}${g.etapa ? ` (${g.etapa})` : ''}, torn ${g.turno}: ${pend} ${pend === 1 ? 'pendent' : 'pendents'}`}
                        className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-2xl px-4 text-sm font-black ${pend ? 'bg-irange text-irange-tinta' : 'border-2 border-linha text-blau'}`}>
                        {pend ? 'Contunhar' : 'Veir'} {modo === 'indicador' && !escrita ? <ListChecks size={16} /> : <ArrowRight size={16} />}
                      </button>
                    </div>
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
