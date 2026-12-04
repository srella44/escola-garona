import { useState } from 'react';
import { useSinSauvar } from '@garona/actualizacion/react';
import { actualizador } from '../version';
import { AlertTriangle, Lock, NotebookPen, RotateCcw, Save } from 'lucide-react';
import { Boton, Segmentado, Tarjeta } from '../ui';
import { escenario, nombreAutor, puedeEvaluar, participacionDe, documentoDe, versionesDe, atribuirAutoria, puedeBarrarTorn, trimestre, type Participacion, type Docente, type EstadoEscenaris } from '@garona/reglas-escenarios';
import { fuente } from '../fuente';
import { useDatos } from '../datos';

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
export function DocumentoColoreado({ s, alumnoId, trimestreId }: { s: EstadoEscenaris; alumnoId: string; trimestreId: string }) {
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
              <span className="size-2 rounded-full" style={{ background: c.borde }} />Torn {turno}{p ? ` · ${escenario(s, p.escenarioId)?.nombre}` : ''}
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
 * Respecto a Zite: una sola tarjeta (editar | ver autoría por colores) en lugar de
 * tres con el texto repetido, barra fija con «Sauvar» y «Sauvar e barrar» (un toque),
 * y barrar sin confirmación porque se deshace con «Tornar a dubrir».
 */
export function TextoCompartido({ p, yo }: { p: Participacion; yo: Docente }) {
  const { estado, ejecutar, avisar, recargar } = useDatos();
  const doc = documentoDe(estado, p.alumnoId, p.trimestreId);
  const [borrador, setBorrador] = useState(doc.texto);
  const [base, setBase] = useState(doc.revision);
  const [conflicto, setConflicto] = useState<{ texto: string; revision: number } | null>(null);
  const [pestana, setPestana] = useState<'editar' | 'autoria'>('editar');
  const esc = escenario(estado, p.escenarioId)!;
  const puede = puedeEvaluar(estado, yo, p);
  const validado = doc.estado === 'Validat';
  const barrat = !!trimestre(estado, p.trimestreId)?.cerrado;
  const editable = puede && !barrat && (p.estado === 'Pendent' || p.estado === 'En cors') && !validado;
  const sucio = borrador !== versionBase(estado, p, base);
  const cambiadoFuera = doc.revision !== base;
  // Texto escrito y aún sin sauvar: si llega una versión nueva, la pantalla de actualizar avisa de que se perderá.
  useSinSauvar(actualizador, `texte-${p.id}`, sucio);
  const cierre = puedeBarrarTorn(estado, p);
  const versiones = versionesDe(estado, p.alumnoId, p.trimestreId);

  const sauvar = async (yBarrar = false) => {
    const r = await ejecutar({ t: 'texto', partId: p.id, texto: borrador, revision: base, barrar: yBarrar });
    if (!r.ok) {
      if (r.conflicto) { setConflicto(r.conflicto); avisar('error', r.mensaje); }
      return;
    }
    const rev = Number(r.extra?.revision ?? r.extra?.revisio ?? base + 1);
    setBase(rev);
    setConflicto(null);
    avisar('ok', yBarrar ? 'Tèxte sauvat e torn barrat. Gràcies!' : `Tèxte sauvat · version ${rev}.`);
  };
  const cargarActual = () => {
    setBorrador(doc.texto);
    setBase(doc.revision);
    setConflicto(null);
  };
  const barrar = async () => {
    const r = await ejecutar({ t: 'barrarTorn', partId: p.id });
    if (r.ok) avisar('ok', 'Torn barrat. Gràcies!');
  };
  const reabrir = async () => {
    const r = await ejecutar({ t: 'reabrirTorn', partId: p.id });
    if (!r.ok) return;
    const d = documentoDe(r.estado, p.alumnoId, p.trimestreId);
    setBorrador(d.texto);
    setBase(d.revision);
  };
  const palabras = borrador.trim() ? borrador.trim().split(/\s+/).length : 0;

  return (
    <div className="space-y-3">
      <Tarjeta className="p-0">
        <div className="flex items-start gap-3 px-4 pt-3">
          <NotebookPen size={18} className="mt-0.5 shrink-0 text-[#7b3c66]" />
          <div className="min-w-0 flex-1">
            <p className="font-bold">Tèxte compartit <span className="font-normal text-suau">· version {doc.revision} · {doc.estado}</span></p>
            <p className="text-xs text-[#7b3c66]" data-testid="regla-t2">
              Un sol tèxte des mèstres de toti es scenaris der alumne. Abans de barrar eth tòn torn, cau que i escrigues o corregisques.
            </p>
          </div>
        </div>
        {editable && (
          <div className="mx-4 mt-3"><Segmentado etiqueta="Vista deth tèxte" valor={pestana} onCambio={setPestana}
            opciones={[{ v: 'editar', t: 'Editar' }, { v: 'autoria', t: 'Qui a escrit qué' }]} /></div>
        )}
        <div className="p-4 pt-3">
          {(!editable || pestana === 'autoria') ? (
            <DocumentoColoreado s={estado} alumnoId={p.alumnoId} trimestreId={p.trimestreId} />
          ) : (
            <>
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
              <label htmlFor={`txt-${p.id}`} className="sr-only">Tèxte compartit</label>
              <textarea id={`txt-${p.id}`} value={borrador} onChange={e => setBorrador(e.target.value)} rows={9}
                placeholder={`Escriu çò qu’as observat en ${esc.nombre}…`}
                className="w-full rounded-xl p-3 text-[15px] leading-6 border-2 border-linha focus:ring-2 focus:ring-blau/50 focus:outline-none" />
            </>
          )}
        </div>
      </Tarjeta>

      {editable && (
        <div className="sticky bottom-[5.25rem] z-10 rounded-2xl bg-superficie/95 p-2 shadow-lg border-2 border-linha backdrop-blur lg:bottom-3">
          <p className="px-1 pb-1.5 text-xs text-suau">
            {sucio ? <b className="text-avis">Cambis sense sauvar</b> : 'Sauvat'} · {palabras} paraules
            {!sucio && !cierre.ok ? ` · ${cierre.mensaje}` : ''}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Boton variante="secundario" onClick={() => sauvar()} disabled={!sucio || !borrador.trim()}><Save size={16} /> Sauvar</Boton>
            {sucio ? (
              <Boton onClick={() => sauvar(true)} disabled={!borrador.trim() || cambiadoFuera}><Lock size={16} /> Sauvar e barrar</Boton>
            ) : (
              <Boton onClick={barrar} disabled={!cierre.ok || cambiadoFuera}><Lock size={16} /> Barrar eth torn</Boton>
            )}
          </div>
        </div>
      )}

      {!editable && (
        <div className={`flex flex-wrap items-center gap-3 rounded-2xl p-3 text-sm ring-1 ${barrat ? 'aviso-barrat' : p.estado === 'Acabada' && puede ? 'bg-ok-suau text-ok ring-ok/20' : 'bg-superficie text-suau ring-linha'}`}>
          <Lock size={16} className="shrink-0" />
          <span className="flex-1">
            {barrat ? 'Eth trimèstre ei barrat: eth tèxte sonque se pòt consultar.'
              : validado ? 'Er informe ja ei validat peth tutor.'
              : !puede ? 'Consulta e avaloracions: escriuen es responsables d’aguest scenari.'
              : p.estado === 'ABSENT' ? 'Absència mercada: aguest torn non s’escriu.'
              : 'Eth tòn torn ei barrat. Gràcies!'}
          </span>
          {puede && !barrat && p.estado === 'Acabada' && !validado && <Boton variante="secundario" onClick={reabrir}><RotateCcw size={15} /> Tornar a dubrir</Boton>}
        </div>
      )}

      <details className="rounded-2xl bg-superficie px-4 text-sm border-2 border-linha">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Istoric de versions ({versiones.length})</summary>
        <ul className="space-y-1.5 pb-3">
          {[...versiones].reverse().map(v => (
            <li key={v.id} className="flex flex-wrap gap-x-2 border-l-4 pl-2 text-xs" style={{ borderColor: colorTurno(v.turno).borde }}>
              <b>Version {v.revision}</b><span>Torn {v.turno}</span><span className="text-suau">{nombreAutor(estado, v.autorId, v.sustituyeA)} · {fechaCorta(v.at)}</span>
            </li>
          ))}
        </ul>
      </details>
      {editable && fuente.demo && (
        <button type="button" onClick={() => { fuente.demo?.simularEdicion(p.id); void recargar(); avisar('ok', 'Demo: un aute mèstre a sauvat eth document.'); }}
          className="min-h-11 px-1 text-xs font-semibold text-suau underline underline-offset-2">
          Demo · simular qu’un aute mèstre sauve ara
        </button>
      )}
    </div>
  );
}

/** Texto de la revisión sobre la que trabaja el editor (para saber si hay cambios sin guardar). */
function versionBase(s: EstadoEscenaris, p: Participacion, revision: number) {
  return versionesDe(s, p.alumnoId, p.trimestreId).find(v => v.revision === revision)?.texto ?? '';
}
