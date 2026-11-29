import { useState } from 'react';
import { AlertTriangle, Lock, NotebookPen, RotateCcw, Save } from 'lucide-react';
import { docente, type Docente, type EstadoDemo, type Participacion } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  atribuirAutoria, barrarTorn, documentoDe, edicionSimulada, escenario, guardarTexto, participacionDe,
  puedeBarrarTorn, puedeEvaluar, reabrirTorn, versionesDe,
} from '../demo/logica';
import { Boton, Confirmar, Etiqueta, Tarjeta } from '../ui';

/** Color de cada turno en el documento compartido. */
export const COLOR_TURNO = [
  { fondo: '#e1edfb', texto: '#174b80', borde: '#3b7dc4' },
  { fondo: '#fbe3ec', texto: '#86244b', borde: '#c8507e' },
  { fondo: '#e0f3e8', texto: '#1c6640', borde: '#2f9e62' },
  { fondo: '#fcefd9', texto: '#7d5210', borde: '#d8a24a' },
];
export const colorTurno = (turno: number | null) => COLOR_TURNO[((turno ?? 1) - 1) % COLOR_TURNO.length];

const dos = (n: number) => String(n).padStart(2, '0');
/** «12/02 · 08:42» (formato fijo: el navegador no siempre tiene locale aranés). */
export const fechaCorta = (iso: string) => {
  const d = new Date(iso);
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)} · ${dos(d.getHours())}:${dos(d.getMinutes())}`;
};

/** El documento con cada parte coloreada según el turno que la escribió (diff por palabras). */
export function DocumentoColoreado({ s, alumnoId, trimestreId }: { s: EstadoDemo; alumnoId: string; trimestreId: string }) {
  const versiones = versionesDe(s, alumnoId, trimestreId);
  if (!versiones.length) return <p className="text-sm text-suau italic">Eth document encara ei vuet.</p>;
  const tramos = atribuirAutoria(versiones);
  const turnos = [...new Set(versiones.map(v => v.turno))].sort((a, b) => a - b);
  return (
    <div>
      <p className="text-[15px] leading-7 whitespace-pre-wrap">
        {tramos.map((t, i) => {
          const c = colorTurno(t.turno);
          return <span key={i} className="rounded-sm" style={{ background: c.fondo, color: c.texto, boxShadow: `inset 0 -2px 0 ${c.borde}` }}>{t.texto}</span>;
        })}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {turnos.map(turno => {
          const p = participacionDe(s, alumnoId, trimestreId, turno);
          const c = colorTurno(turno);
          return (
            <span key={turno} className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: c.fondo, color: c.texto }}>
              <span className="size-2 rounded-full" style={{ background: c.borde }} />Torn {turno}{p ? ` · ${escenario(p.escenarioId)?.nombre}` : ''}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/**
 * 2.º trimestre: un único texto compartido por alumno y trimestre, que los
 * responsables de cada escenario escriben por turnos en cualquier orden.
 */
export function TextoCompartido({ p, yo }: { p: Participacion; yo: Docente }) {
  const { estado, set, avisar } = useDemo();
  const doc = documentoDe(estado, p.alumnoId, p.trimestreId);
  const [borrador, setBorrador] = useState(doc.texto);
  const [base, setBase] = useState(doc.revision);
  const [conflicto, setConflicto] = useState<{ texto: string; revision: number } | null>(null);
  const [confirmarBarrar, setConfirmarBarrar] = useState(false);
  const esc = escenario(p.escenarioId)!;
  const puede = puedeEvaluar(yo, p);
  const validado = doc.estado === 'Validat';
  const editable = puede && (p.estado === 'Pendent' || p.estado === 'En cors') && !validado;
  const sucio = borrador !== versionBase(estado, p, base);
  const cambiadoFuera = doc.revision !== base;
  const cierre = puedeBarrarTorn(estado, p);

  const sauvar = () => {
    const r = guardarTexto(estado, yo, p.id, borrador, base);
    if (!r.ok) {
      if (r.conflicto) setConflicto(r.conflicto);
      return avisar('error', r.mensaje);
    }
    set(r.estado);
    setBase(r.revision);
    setConflicto(null);
    avisar('ok', `Tèxte sauvat · version ${r.revision}.`);
  };
  const cargarActual = () => {
    setBorrador(doc.texto);
    setBase(doc.revision);
    setConflicto(null);
  };
  const barrar = () => {
    setConfirmarBarrar(false);
    const r = barrarTorn(estado, yo, p.id);
    if (!r.ok) return avisar('error', r.mensaje);
    set(r.estado);
    avisar('ok', 'Torn barrat. Gràcies!');
  };
  const reabrir = () => {
    const r = reabrirTorn(estado, yo, p.id);
    if (!r.ok) return avisar('error', r.mensaje);
    set(r.estado);
    setBorrador(documentoDe(r.estado, p.alumnoId, p.trimestreId).texto);
    setBase(documentoDe(r.estado, p.alumnoId, p.trimestreId).revision);
  };

  return (
    <div className="space-y-3">
      <Tarjeta>
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f3e9f0] text-[#7b3c66]"><NotebookPen size={20} /></span>
          <div className="min-w-0 flex-1">
            <p className="font-bold">Un unic tèxte compartit</p>
            <p className="text-xs text-suau">Scenari {p.turno} · {esc.nombre}. Toti es responsables escriuen en madeish document, en quinsevolh orde. Edites era sua version mès recenta.</p>
          </div>
          <Etiqueta tono="petroli">Torn {p.turno}</Etiqueta>
        </div>
        <p className="mt-3 rounded-lg bg-[#f3e9f0] px-3 py-1.5 text-xs font-semibold text-[#7b3c66]" data-testid="regla-t2">
          Tèxte conjunt des mèstres de toti es scenaris der alumne: abans de barrar eth tòn torn, cau que i escrigues o corregisques.
        </p>
      </Tarjeta>

      <Tarjeta>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold tracking-wider text-suau uppercase">Document compartit · cambis en colors</p>
          <span className="text-xs text-suau">Version {doc.revision} · {doc.estado}</span>
        </div>
        <DocumentoColoreado s={estado} alumnoId={p.alumnoId} trimestreId={p.trimestreId} />
      </Tarjeta>

      {editable && (
        <Tarjeta>
          <label htmlFor={`txt-${p.id}`} className="mb-2 block font-bold">Editar eth madeish tèxte</label>
          {cambiadoFuera && !conflicto && (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-avis-suau p-3 text-sm text-avis">
              <AlertTriangle size={16} className="shrink-0" />
              <span className="flex-1">Un aute mèstre a sauvat eth document (version {doc.revision}) dempús que l’aubrisses.</span>
              <Boton variante="secundario" onClick={cargarActual}>Cargar era version actuau</Boton>
            </div>
          )}
          {conflicto && (
            <div className="mb-3 rounded-xl bg-error-suau p-3 text-sm text-error">
              <p className="flex items-center gap-2 font-bold"><AlertTriangle size={16} /> Conflicte: non s’a sauvat arren</p>
              <p className="mt-1 text-tinta">Eth document a cambiat (version {conflicto.revision}). Aguest ei eth tèxte actuau deth servidor; eth tòn tèxte demore en editor entà que lo pogues copiar.</p>
              <p className="mt-2 rounded-lg bg-white p-2 whitespace-pre-wrap text-tinta">{conflicto.texto || '—'}</p>
              <Boton variante="secundario" className="mt-2" onClick={cargarActual}>Partir deth tèxte actuau</Boton>
            </div>
          )}
          <textarea id={`txt-${p.id}`} value={borrador} onChange={e => setBorrador(e.target.value)} rows={8}
            placeholder={`Escriu çò qu’as observat en ${esc.nombre}…`}
            className="w-full rounded-xl p-3 text-[15px] leading-6 ring-1 ring-linha focus:ring-2 focus:ring-petroli/50 focus:outline-none" />
          <div className="mt-1 flex flex-wrap justify-between gap-2 text-xs text-suau">
            <span>{sucio ? 'Cambis sense sauvar' : 'Sauvat'} · basat ena version {base}</span>
            <span>{borrador.trim() ? borrador.trim().split(/\s+/).length : 0} paraules</span>
          </div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Boton onClick={sauvar} disabled={!sucio || !borrador.trim()}><Save size={16} /> Sauvar</Boton>
            <Boton variante="secundario" disabled={sucio || !cierre.ok || cambiadoFuera} onClick={() => setConfirmarBarrar(true)}>Barrar eth mèn torn</Boton>
          </div>
          {!sucio && !cierre.ok && <p className="mt-2 text-xs text-suau">{cierre.mensaje}</p>}
          {sucio && <p className="mt-2 text-xs text-suau">Sauva abans de barrar eth torn.</p>}
          <button type="button" onClick={() => { set(edicionSimulada(estado, p.id)); avisar('ok', 'Demo: un aute mèstre a sauvat eth document.'); }}
            className="mt-3 min-h-11 text-xs font-semibold text-suau underline underline-offset-2">
            Demo · simular qu’un aute mèstre sauve ara
          </button>
        </Tarjeta>
      )}

      {!editable && (
        <Tarjeta className="flex flex-wrap items-center gap-3 text-sm">
          <Lock size={16} className="shrink-0 text-suau" />
          <span className="flex-1 text-suau">
            {validado ? 'Er informe ja ei validat peth tutor.'
              : !puede ? 'Sonque consulta: escriuen es responsables d’aguest scenari.'
              : p.estado === 'ABSENT' ? 'Absència mercada: aguest torn non s’escriu.'
              : 'Eth tòn torn ei barrat.'}
          </span>
          {puede && p.estado === 'Acabada' && !validado && <Boton variante="secundario" onClick={reabrir}><RotateCcw size={15} /> Tornar a dubrir eth torn</Boton>}
        </Tarjeta>
      )}

      <details className="rounded-2xl bg-superficie p-4 text-sm ring-1 ring-linha">
        <summary className="min-h-8 cursor-pointer font-semibold">Istoric de versions ({versionesDe(estado, p.alumnoId, p.trimestreId).length})</summary>
        <ul className="mt-2 space-y-1.5">
          {versionesDe(estado, p.alumnoId, p.trimestreId).reverse().map(v => (
            <li key={v.id} className="flex flex-wrap gap-x-2 border-l-4 pl-2 text-xs" style={{ borderColor: colorTurno(v.turno).borde }}>
              <b>Version {v.revision}</b><span>Torn {v.turno}</span><span className="text-suau">{docente(v.autorId)?.nombre} · {fechaCorta(v.at)}</span>
            </li>
          ))}
        </ul>
      </details>

      {confirmarBarrar && (
        <Confirmar titulo="Barrar eth tòn torn?" textoOk="Barrar eth torn" onOk={barrar} onCerrar={() => setConfirmarBarrar(false)}>
          <p>Eth document sauvat ei era tua darrèra revision (version {doc.revision}).</p>
          <p className="mt-2 text-suau">Quan toti es torns sigen barradi, er informe passarà a «Entà revisar» peth tutor. Pòs tornar a dubrir eth torn mentre er informe non sigue validat.</p>
        </Confirmar>
      )}
    </div>
  );
}

/** Texto de la revisión sobre la que trabaja el editor (para saber si hay cambios sin guardar). */
function versionBase(s: EstadoDemo, p: Participacion, revision: number) {
  return versionesDe(s, p.alumnoId, p.trimestreId).find(v => v.revision === revision)?.texto ?? '';
}
