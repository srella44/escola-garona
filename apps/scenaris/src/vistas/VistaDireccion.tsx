import { useState } from 'react';
import { Link2, Radio } from 'lucide-react';
import { fuente } from '../fuente';
import { mensajeError, type PendienteEnlace } from '../fuente/tipos';
import { Boton, Etiqueta, Interruptor, Tarjeta, Vacio } from '../ui';
import { CabeceraConsola } from './consola/Consola';
import { useDatos } from '../datos';

/*
 * Consòla › Web der alumnat (dirección): web del alumnado turno a turno (cerrada por defecto; solo la
 * dirección la abre), turnos nuevos y enlace elección → evaluación con la lista de pendientes y su causa.
 * El cierre de trimestres está en «Trimèstres»; el catálogo y los responsables, en «Scenaris».
 */
export function VistaDireccion() {
  const { estado, ejecutar, avisar } = useDatos();
  const [pendientes, setPendientes] = useState<PendienteEnlace[] | null>(null);
  const sinEnlace = estado.elecciones.filter(e => e.estado === 'Enregistrada').length;
  const abiertos = estado.turnos.filter(t => t.abierto);

  const comprobar = async () => {
    try { setPendientes((await fuente.enlacePendientes()).pendents); } catch (e) { avisar('error', mensajeError(e)); }
  };
  const enlace = async (activo: boolean) => {
    const r = await ejecutar({ t: 'enlace', activo });
    if (r.ok) avisar('ok', activo ? 'Enlaç activat: es eleccions pendentes an era sua avaloracion.' : 'Enlaç desactivat.');
    if (activo) void comprobar();
  };

  return (
    <div className="space-y-4">
      <CabeceraConsola titulo="Web der alumnat" icono={<Radio />} subtitulo="Torns d’eleccion de 4au a 6au e enlaç damb era avaloracion." />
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
                      <Interruptor activo={t.abierto} disabled={tri.cerrado} etiqueta={`${tri.nombre} · ${t.nombre}: web der alumnat`}
                        onCambio={() => void ejecutar({ t: 'webTurno', turnoId: t.id, abierto: !t.abierto }).then(r => {
                          if (r.ok) avisar('ok', t.abierto ? 'Web der alumnat barrada entad aguest torn.' : 'Web der alumnat dubèrta entad aguest torn.');
                        })} />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </Tarjeta>

        <div className="space-y-4">
          <Tarjeta>
            <h2 className="mb-1 flex items-center gap-2 font-bold"><Link2 size={18} /> Enlaç eleccion → avaloracion</h2>
            <p className="text-sm text-suau">Quan ei actiu, cada eleccion cree en madeish moment era ficha d’avaloracion damb es responsables deth scenari ena etapa. Per defècte ei desactivat.</p>
            <div className="mt-3 flex items-center justify-between rounded-xl bg-fons px-3 py-2">
              <span className="font-semibold">{estado.config.enlace ? 'Actiu' : 'Desactivat'}</span>
              <Boton variante={estado.config.enlace ? 'secundario' : 'primario'} onClick={() => void enlace(!estado.config.enlace)}>{estado.config.enlace ? 'Desactivar' : 'Activar'}</Boton>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>Eleccions sense avaloracion: <Etiqueta tono={sinEnlace ? 'avis' : 'ok'}>{sinEnlace}</Etiqueta></span>
              <Boton variante="suave" onClick={() => void comprobar()}>Comprovar enlaç</Boton>
            </div>
            {pendientes && (pendientes.length ? (
              <ul className="mt-2 divide-y-2 divide-linha rounded-xl border-2 border-linha">
                {pendientes.map((x, i) => (
                  <li key={i} className="px-3 py-2 text-sm"><b>{x.alumne}</b> · {x.escenari} · {x.trimestre} · Torn {x.torn}<p className="text-xs text-error">{x.motiu}</p></li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-ok">Totes es eleccions se pòden enlaçar: cap de problèma.</p>)}
          </Tarjeta>

        </div>
      </div>
    </div>
  );
}
