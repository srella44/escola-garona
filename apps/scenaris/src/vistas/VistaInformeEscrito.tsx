import { useState } from 'react';
import { CheckCircle2, Copy, FileText, Lock, RotateCcw } from 'lucide-react';
import { docente, trimestre } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  alumno, claseDe, documentoDe, escenario, esTutorDe, guardarTextoFamilias, reabrirInforme, versionesDe,
} from '../demo/logica';
import { useSesion } from '../sesion';
import { turnosDe } from '../componentes/comun';
import { DocumentoColoreado, colorTurno, fechaCorta } from '../componentes/TextoCompartido';
import { Boton, Confirmar, EstadoChip, Etiqueta, Tarjeta, Volver, type Tono } from '../ui';

const TONO_INFORME: Record<string, Tono> = { Pendent: 'neutro', 'En cors': 'info', 'Entà revisar': 'avis', Validat: 'ok' };

/** Informe del 2.º trimestre para el tutor: turnos, documento coloreado, versiones internas y texto para las familias. */
export function VistaInformeEscrito({ alumnoId, trimestreId }: { alumnoId: string; trimestreId: string }) {
  const { estado, set, avisar } = useDemo();
  const { yo, tornar } = useSesion();
  const doc = documentoDe(estado, alumnoId, trimestreId);
  const [familias, setFamilias] = useState(doc.textoFamilias ?? doc.texto);
  const [validar, setValidar] = useState(false);
  const puedeRevisar = yo.rol === 'admin' || esTutorDe(yo, claseDe(alumnoId).id);
  const versiones = versionesDe(estado, alumnoId, trimestreId);
  const turnos = turnosDe(estado, trimestreId).map(t => ({
    turno: t.numero,
    p: estado.participaciones.find(p => p.alumnoId === alumnoId && p.trimestreId === trimestreId && p.turno === t.numero),
  }));
  const hechos = turnos.filter(t => t.p && (t.p.estado === 'Acabada' || t.p.estado === 'ABSENT')).length;
  const conTurno = turnos.filter(t => t.p).length;

  const guardar = (validarlo: boolean) => {
    setValidar(false);
    const r = guardarTextoFamilias(estado, yo, alumnoId, trimestreId, familias, validarlo);
    if (!r.ok) return avisar('error', r.mensaje);
    set(r.estado);
    avisar('ok', validarlo ? 'Informe validat.' : 'Borrador sauvat.');
  };
  const copiar = async () => {
    try { await navigator.clipboard.writeText(doc.textoFamilias ?? doc.texto); avisar('ok', 'Comentari copiat.'); }
    catch { avisar('error', 'Non s’a pogut copiar en aguest navegador.'); }
  };

  return (
    <div className="space-y-4">
      <div>
        <Volver onClick={tornar}>Tornar</Volver>
        <h1 className="text-2xl font-extrabold">{alumno(alumnoId).nombre}</h1>
        <p className="text-sm text-suau">{claseDe(alumnoId).nombre} · 2026–2027 · {trimestre(trimestreId).nombre}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Boton variante="secundario" onClick={copiar}><Copy size={16} /> Copiar comentari</Boton>
          <Boton variante="secundario" onClick={() => avisar('ok', 'Demo: eth PDF qualitatiu se genère en servidor ena version reau.')}><FileText size={16} /> PDF qualitatiu</Boton>
        </div>
      </div>

      <Tarjeta>
        <h2 className="mb-2 font-bold">Torns deth trimèstre</h2>
        <ul className="flex flex-wrap gap-2">
          {turnos.map(({ turno, p }) => (
            <li key={turno} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm" style={{ background: colorTurno(turno).fondo }}>
              <b style={{ color: colorTurno(turno).texto }}>Torn {turno}</b>
              <span>{p ? escenario(p.escenarioId)?.nombre : 'sense scenari'}</span>
              {p && <EstadoChip estado={p.estado} />}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-suau">Es torns ABSENT e es absències non compden: sonque es avaloracions valides. {hechos}/{conTurno} torns barradi.</p>
      </Tarjeta>

      <Tarjeta>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-bold">Avaloracion qualitativa</h2>
          <Etiqueta tono={TONO_INFORME[doc.estado]}>{doc.estado}</Etiqueta>
        </div>
        <p className="mb-2 text-xs font-bold tracking-wider text-suau uppercase">Document compartit · cambis en colors</p>
        <div className="rounded-xl bg-fons/60 p-3"><DocumentoColoreado s={estado} alumnoId={alumnoId} trimestreId={trimestreId} /></div>
      </Tarjeta>

      <Tarjeta>
        <h2 className="mb-1 text-xs font-bold tracking-wider text-suau uppercase">Versions d’escritura per scenari (intèrnes)</h2>
        <p className="mb-3 text-xs text-suau">Non se mòstren as families.</p>
        {!versiones.length && <p className="text-sm text-suau">Encara non i a versions.</p>}
        <div className="space-y-3">
          {turnos.filter(t => versiones.some(v => v.turno === t.turno)).map(({ turno, p }) => (
            <div key={turno} className="border-l-4 pl-3" style={{ borderColor: colorTurno(turno).borde }}>
              <p className="text-sm font-bold">Torn {turno} · {p ? escenario(p.escenarioId)?.nombre : ''}</p>
              <ul className="mt-1 space-y-2">
                {versiones.filter(v => v.turno === turno).reverse().map(v => (
                  <li key={v.id} className="rounded-xl bg-fons p-2.5 text-sm">
                    <p className="mb-1 text-xs text-suau">Version {v.revision} · {docente(v.autorId)?.nombre} · {fechaCorta(v.at)}</p>
                    <p className="whitespace-pre-wrap">{v.texto}</p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Tarjeta>

      <Tarjeta>
        <h2 className="mb-2 text-xs font-bold tracking-wider text-suau uppercase">Version unificada entàs families</h2>
        {doc.estado === 'Validat' ? (
          <>
            <p className="rounded-xl bg-ok-suau p-3 text-[15px] leading-7 whitespace-pre-wrap">{doc.textoFamilias}</p>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-ok"><CheckCircle2 size={16} /> Validat per {doc.validadoPor}</p>
            {yo.rol === 'admin' && (
              <Boton variante="secundario" className="mt-3" onClick={() => {
                const r = reabrirInforme(estado, yo, alumnoId, trimestreId);
                if (!r.ok) return avisar('error', r.mensaje);
                set(r.estado);
                avisar('ok', 'Informe tornat a dubrir.');
              }}><RotateCcw size={15} /> Tornar a dubrir (direccion)</Boton>
            )}
          </>
        ) : doc.estado !== 'Entà revisar' ? (
          <p className="flex items-center gap-2 rounded-xl bg-fons p-3 text-sm text-suau">
            <Lock size={16} className="shrink-0" /> Disponible quan toti es torns sigen barradi o absents ({hechos}/{conTurno}).
          </p>
        ) : !puedeRevisar ? (
          <p className="rounded-xl bg-fons p-3 text-sm text-suau">Er informe ei entà revisar peth tutor dera classa.</p>
        ) : (
          <>
            <p className="mb-2 text-xs text-suau">Revisa e unifica eth tèxte (ortografia, repeticions, ton entàs families). Eth document compartit non cambie.</p>
            <textarea value={familias} onChange={e => setFamilias(e.target.value)} rows={8} aria-label="Version unificada entàs families"
              className="w-full rounded-xl p-3 text-[15px] leading-6 ring-1 ring-linha focus:ring-2 focus:ring-petroli/50 focus:outline-none" />
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Boton variante="secundario" onClick={() => guardar(false)}>Sauvar borrador</Boton>
              <Boton disabled={!familias.trim()} onClick={() => setValidar(true)}><CheckCircle2 size={16} /> Validar</Boton>
            </div>
          </>
        )}
      </Tarjeta>

      {validar && (
        <Confirmar titulo="Validar er informe?" textoOk="Validar" onOk={() => guardar(true)} onCerrar={() => setValidar(false)}>
          <p>Eth tèxte unificat serà eth que veiràn es families.</p>
          <p className="mt-2 text-suau">Un còp validat, es torns ja non se pòden tornar a dubrir. Sonque era direccion pòt tornar a dubrir er informe.</p>
        </Confirmar>
      )}
    </div>
  );
}
