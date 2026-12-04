import { Link2, Radio } from 'lucide-react';
import { esAdministracion, escenario, motivoPendiente, nombreAlumno, trimestre } from '@garona/reglas-escenarios';
import { Boton, Etiqueta, Interruptor, Tarjeta, Vacio } from '../ui';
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
      <CabeceraConsola titulo="Web der alumnat" icono={<Radio />} subtitulo={admin ? 'Torns d’eleccion de 4au a 6au: dobrir e barrar era web der alumnat.' : 'Torns d’eleccion de 4au a 6au. Sonque era administracion dobrís o barra era web der alumnat.'} />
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
                  <p className="flex items-center gap-2 text-xs font-bold tracking-wider text-suau uppercase">{tri.nombre}{tri.cerrado && <Etiqueta tono="error">Barrat</Etiqueta>}</p>
                  {!tri.cerrado && <Boton variante="suave" aria-label={`Naut torn en ${tri.nombre}`} onClick={() => void ejecutar({ t: 'nuevoTurno', trimestreId: tri.id })}>+ Naut torn</Boton>}
                </div>
                {!turnos.length && <Vacio>Sense torns en aguest trimèstre.</Vacio>}
                <ul className="space-y-2">
                  {turnos.map(t => (
                    <li key={t.id} className="flex items-center justify-between gap-3 rounded-xl bg-fons px-3 py-2">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-semibold">{t.nombre} {t.abierto && <Etiqueta tono="ok">Dubèrt entar alumnat</Etiqueta>}</p>
                        <p className="text-xs text-suau">Nivèus: {t.niveles.join(', ') || 'toti'} · Scenaris: {t.escenarios.length || 'catalòg complèt'}</p>
                      </div>
                      {admin ? (
                        <Interruptor activo={t.abierto} disabled={tri.cerrado} etiqueta={`${tri.nombre} · ${t.nombre}: web der alumnat`}
                          onCambio={() => void ejecutar({ t: 'webTurno', turnoId: t.id, abierto: !t.abierto }).then(r => {
                            if (r.ok) avisar('ok', t.abierto ? 'Web der alumnat barrada entad aguest torn.' : 'Web der alumnat dubèrta entad aguest torn.');
                          })} />
                      ) : <Etiqueta tono={t.abierto ? 'ok' : 'neutro'}>{t.abierto ? 'Torn dubèrt' : 'Torn barrat'}</Etiqueta>}
                    </li>
                  ))}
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
