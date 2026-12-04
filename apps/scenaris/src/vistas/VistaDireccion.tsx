import { Link2, Radio } from 'lucide-react';
import { ESTADOS_TURNO, esAdministracion, escenario, estadoTurno, motivoPendiente, nombreAlumno, trimestre, type EstadoTurno } from '@garona/reglas-escenarios';
import { EstatTorn } from '../componentes/EstatTorn';
import { Boton, Segmentado, Tarjeta, Vacio } from '../ui';
import { MarcaBarrat } from '../componentes/comun';
import { CabeceraConsola } from './consola/Consola';
import { useDatos } from '../datos';

/*
 * Consòla › Web der alumnat: web del alumnado turno a turno (cerrada por defecto; SOLO la administración la
 * abre o la cierra, aquí y en ningún otro sitio; la dirección la ve en lectura) y turnos nuevos. El enlace
 * elección → evaluación es automático y sin interruptor: aquí solo se listan, si las hay, las elecciones que
 * aún esperan su evaluación y por qué (escenario sin responsables, sin rúbrica…).
 * El cierre de trimestres está en «Trimèstres»; el catálogo y los responsables, en «Scenaris».
 */
export function VistaDireccion() {
  const { estado, ejecutar, avisar, yo } = useDatos();
  const admin = esAdministracion(yo);
  const abiertos = estado.turnos.filter(t => t.abierto);
  const esperando = estado.elecciones.filter(e => e.estado === 'Enregistrada' && e.escenarioId)
    .map(e => ({ e, motivo: motivoPendiente(estado, e) ?? 'Se crearà ena pròcha carga.' }));

  return (
    <div className="space-y-4">
      <CabeceraConsola titulo="Torns" icono={<Radio />} subtitulo={admin ? 'Cada torn: Pròxim (encara non se trie), Dubèrt (web der alumnat e tutors) o Acabat (sonque consultar).' : 'Cada torn: Pròxim, Dubèrt o Acabat. Sonque era administracion cambie er estat.'} />
      <div className={`flex items-center gap-3 rounded-2xl p-3 text-sm ring-1 ${abiertos.length ? 'bg-ok-suau text-ok ring-ok/20' : 'bg-superficie text-suau ring-linha'}`} data-testid="estat-web">
        <Radio size={18} className="shrink-0" />
        <span className="flex-1">{abiertos.length
          ? <><b>Web der alumnat dubèrta</b> · {abiertos.map(t => `${estado.trimestres.find(x => x.id === t.trimestreId)?.nombre ?? ''} · ${t.nombre}`).join(', ')}</>
          : <><b>Web der alumnat barrada.</b> Er alumnat de 4au a 6au sonque pòt triar quan dubrisques un torn.</>}</span>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta>
          <h2 className="mb-3 font-bold">Torns d’eleccion</h2>
          {estado.trimestres.map(tri => {
            const turnos = estado.turnos.filter(t => t.trimestreId === tri.id).sort((a, b) => a.numero - b.numero);
            return (
              <div key={tri.id} className="mb-4 last:mb-0">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                  <p className="flex items-center gap-2 text-xs font-bold tracking-wider text-suau uppercase">{tri.nombre}{tri.cerrado && <span className="trim-barrat-sel rounded-full px-2 py-0.5"><MarcaBarrat /></span>}</p>
                  {!tri.cerrado && <Boton variante="suave" aria-label={`Naut torn en ${tri.nombre}`} onClick={() => void ejecutar({ t: 'nuevoTurno', trimestreId: tri.id })}>+ Naut torn</Boton>}
                </div>
                {!turnos.length && <Vacio>Sense torns en aguest trimèstre.</Vacio>}
                <ul className="space-y-2">
                  {turnos.map(t => {
                    const et = estadoTurno(t);
                    return (
                      <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl bg-fons px-3 py-2">
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-2 font-semibold">{t.nombre} <EstatTorn estado={et} /></p>
                          <p className="text-xs text-suau">Nivèus: {t.niveles.join(', ') || 'toti'} · Scenaris: {t.escenarios.length || 'catalòg complèt'}</p>
                        </div>
                        {admin && (
                          <Segmentado etiqueta={`${tri.nombre} · ${t.nombre}: estat`} valor={et} onCambio={(v: EstadoTurno) => void ejecutar({ t: 'estadoTurno', turnoId: t.id, estado: v }).then(r => {
                            if (r.ok) avisar('ok', v === 'Dubèrt' ? 'Torn dubèrt: era web der alumnat lo mòstre e es tutors i pòden assignar.' : v === 'Acabat' ? 'Torn acabat: se pòt consultar, non assignar.' : 'Torn pròxim: encara non se trie.');
                          })} opciones={ESTADOS_TURNO.map(v => ({ v, t: v, disabled: v === 'Dubèrt' && tri.cerrado }))} />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </Tarjeta>

        {esperando.length > 0 && (
          <Tarjeta data-testid="esperant-avaloracion">
            <h2 className="mb-1 flex items-center gap-2 font-bold"><Link2 size={18} /> Eleccions que demoren era sua avaloracion</h2>
            <p className="text-sm text-suau">Cada eleccion cree soleta era sua ficha d’avaloracion. Aguestes encara non la pòden auer: quan se resolve eth motiu, se cree automaticament.</p>
            <ul className="mt-2 divide-y-2 divide-linha rounded-xl border-2 border-linha">
              {esperando.map(({ e, motivo }) => (
                <li key={e.id} className="px-3 py-2 text-sm"><b>{nombreAlumno(estado, e.alumnoId)}</b> · {escenario(estado, e.escenarioId)?.nombre ?? '—'} · {trimestre(estado, e.trimestreId)?.nombre ?? ''} · Torn {e.turno}<p className="text-xs text-error">{motivo}</p></li>
              ))}
            </ul>
          </Tarjeta>
        )}
      </div>
    </div>
  );
}
