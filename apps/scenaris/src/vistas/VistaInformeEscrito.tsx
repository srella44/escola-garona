import { useState } from 'react';
import { CheckCircle2, Copy, FileText, Lock, RotateCcw } from 'lucide-react';
import { useSesion } from '../sesion';
import {
  turnosDe, alumnoDe, claseDeAlumno, trimestreDe, AvisoBarrat,
} from '../componentes/comun';
import { DocumentoColoreado, colorTurno, fechaCorta } from '../componentes/TextoCompartido';
import { Boton, Confirmar, EstadoChip, Etiqueta, Tarjeta, Volver, type Tono } from '../ui';
import { escenario, docente, esTutorDe, esDireccion, documentoDe, versionesDe } from '@garona/reglas-escenarios';
import { useDatos } from '../datos';

const TONO_INFORME: Record<string, Tono> = { Pendent: 'neutro', 'En cors': 'info', 'Entà revisar': 'avis', Validat: 'ok' };

/** Informe del 2.º trimestre para el tutor: turnos, documento coloreado, versiones internas y texto para las familias. */
export function VistaInformeEscrito({ alumnoId, trimestreId }: { alumnoId: string; trimestreId: string }) {
  const { estado, ejecutar, avisar, yo } = useDatos();
  const { tornar } = useSesion();
  const doc = documentoDe(estado, alumnoId, trimestreId);
  const [familias, setFamilias] = useState(doc.textoFamilias ?? doc.texto);
  const [validar, setValidar] = useState(false);
  const barrat = trimestreDe(estado, trimestreId).cerrado;
  const puedeRevisar = !barrat && (esDireccion(yo) || esTutorDe(estado, yo, claseDeAlumno(estado, alumnoId).id));
  const versiones = versionesDe(estado, alumnoId, trimestreId);
  const turnos = turnosDe(estado, trimestreId).map(t => ({
    turno: t.numero,
    p: estado.participaciones.find(p => p.alumnoId === alumnoId && p.trimestreId === trimestreId && p.turno === t.numero),
  }));
  const hechos = turnos.filter(t => t.p && (t.p.estado === 'Acabada' || t.p.estado === 'ABSENT')).length;
  const conTurno = turnos.filter(t => t.p).length;

  const guardar = (validarlo: boolean) => {
    setValidar(false);
    void ejecutar({ t: 'revisar', alumnoId, trimestreId, textoFamilias: familias, validar: validarlo })
      .then(r => { if (r.ok) avisar('ok', validarlo ? 'Informe validat.' : 'Borrador sauvat.'); });
  };
  const copiar = async () => {
    try { await navigator.clipboard.writeText(doc.textoFamilias ?? doc.texto); avisar('ok', 'Comentari copiat.'); }
    catch { avisar('error', 'Non s’a pogut copiar en aguest navegador.'); }
  };

  const familiasCard = (
    <Tarjeta>
      <h2 className="mb-2 font-bold">Version entàs families</h2>
      {doc.estado === 'Validat' ? (
        <>
          <p className="rounded-xl bg-ok-suau p-3 text-[15px] leading-7 whitespace-pre-wrap">{doc.textoFamilias}</p>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-ok"><CheckCircle2 size={16} /> Validat per {doc.validadoPor}</p>
          {esDireccion(yo) && !barrat && (
            <Boton variante="secundario" className="mt-3" onClick={() => {
              void ejecutar({ t: 'reabrirInforme', alumnoId, trimestreId }).then(r => { if (r.ok) avisar('ok', 'Informe tornat a dubrir.'); });
            }}><RotateCcw size={15} /> Tornar a dubrir (direccion)</Boton>
          )}
        </>
      ) : doc.estado !== 'Entà revisar' ? (
        <p className="flex items-center gap-2 text-sm text-suau">
          <Lock size={16} className="shrink-0" /> Se pòt revisar quan toti es torns sigen barradi o absents ({hechos}/{conTurno}).
        </p>
      ) : !puedeRevisar ? (
        <p className="text-sm text-suau">{barrat ? 'Eth trimèstre ei barrat: er informe non se pòt modificar.' : 'Er informe ei entà revisar peth tutor dera classa.'}</p>
      ) : (
        <>
          <p className="mb-2 text-xs text-suau">Partís deth tèxte compartit: unifica ortografia, repeticions e ton. Eth document des mèstres non cambie.</p>
          <textarea value={familias} onChange={e => setFamilias(e.target.value)} rows={8} aria-label="Version unificada entàs families"
            className="w-full rounded-xl p-3 text-[15px] leading-6 border-2 border-linha focus:ring-2 focus:ring-blau/50 focus:outline-none" />
          <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Boton variante="secundario" onClick={() => guardar(false)}>Sauvar borrador</Boton>
            <Boton disabled={!familias.trim()} onClick={() => setValidar(true)}><CheckCircle2 size={16} /> Validar</Boton>
          </div>
        </>
      )}
    </Tarjeta>
  );
  const principal = doc.estado === 'Entà revisar' && puedeRevisar;

  return (
    <div className="space-y-4">
      <div>
        <Volver onClick={tornar}>Tornar</Volver>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-extrabold">{alumnoDe(estado, alumnoId).nombre}</h1>
            <p className="text-sm text-suau">{claseDeAlumno(estado, alumnoId).nombre} · {trimestreDe(estado, trimestreId).nombre} · avaloracion qualitativa</p>
          </div>
          <Etiqueta tono={TONO_INFORME[doc.estado]}>{doc.estado}</Etiqueta>
        </div>
        <ul className="mt-3 flex flex-wrap gap-2">
          {turnos.map(({ turno, p }) => (
            <li key={turno} className="flex items-center gap-2 rounded-full py-1 pr-1 pl-3 text-sm" style={{ background: colorTurno(turno).fondo }}>
              <b style={{ color: colorTurno(turno).texto }}>T{turno}</b>
              <span>{p ? escenario(estado, p.escenarioId)?.nombre : 'sense scenari'}</span>
              {p && <EstadoChip estado={p.estado} />}
            </li>
          ))}
        </ul>
        <AvisoBarrat trimestreId={trimestreId} className="mt-3" />
        <div className="mt-3 flex flex-wrap gap-2">
          <Boton variante="secundario" onClick={copiar}><Copy size={16} /> Copiar</Boton>
          <Boton variante="secundario" onClick={() => window.print()}><FileText size={16} /> Imprimir</Boton>
        </div>
      </div>

      {principal && familiasCard}

      <Tarjeta>
        <h2 className="mb-2 font-bold">Tèxte compartit des mèstres <span className="text-xs font-normal text-suau">· colors per torn</span></h2>
        <DocumentoColoreado s={estado} alumnoId={alumnoId} trimestreId={trimestreId} />
      </Tarjeta>

      {!principal && familiasCard}

      <details className="rounded-2xl bg-superficie px-4 text-sm border-2 border-linha">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Versions intèrnes ({versiones.length}) · non se mòstren as families</summary>
        {!versiones.length && <p className="pb-3 text-suau">Encara non i a versions.</p>}
        <div className="space-y-3 pb-3">
          {turnos.filter(t => versiones.some(v => v.turno === t.turno)).map(({ turno, p }) => (
            <div key={turno} className="border-l-4 pl-3" style={{ borderColor: colorTurno(turno).borde }}>
              <p className="font-bold">Torn {turno} · {p ? escenario(estado, p.escenarioId)?.nombre : ''}</p>
              <ul className="mt-1 space-y-2">
                {versiones.filter(v => v.turno === turno).reverse().map(v => (
                  <li key={v.id} className="rounded-xl bg-fons p-2.5">
                    <p className="mb-1 text-xs text-suau">Version {v.revision} · {docente(estado, v.autorId)?.nombre} · {fechaCorta(v.at)}</p>
                    <p className="whitespace-pre-wrap">{v.texto}</p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>

      {validar && (
        <Confirmar titulo="Validar er informe?" textoOk="Validar" onOk={() => guardar(true)} onCerrar={() => setValidar(false)}>
          <p>Eth tèxte unificat serà eth que veiràn es families.</p>
          <p className="mt-2 text-suau">Un còp validat, es torns ja non se pòden tornar a dubrir. Sonque era direccion pòt tornar a dubrir er informe.</p>
        </Confirmar>
      )}
    </div>
  );
}
