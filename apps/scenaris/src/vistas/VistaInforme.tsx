import { useState } from 'react';
import { FileText, Info, PencilLine } from 'lucide-react';
import { ALUMNOS, trimestre } from '../demo/datos';
import { useDemo } from '../demo/store';
import { anotar, claseDe, escenario, esTutorDe, informe, type ModoMedia } from '../demo/logica';
import { useSesion } from '../sesion';
import { Boton, EstadoChip, Etiqueta, Modal, Selector, Tarjeta, Volver } from '../ui';

const fmt = (n: number | null) => (n === null ? '—' : n.toFixed(2).replace('.', ','));

/** Informe trimestral con rúbrica: medias y ajustes finales (tutor o dirección). */
export function VistaInforme({ alumnoId, trimestreId }: { alumnoId: string; trimestreId: string }) {
  const { estado, set, avisar } = useDemo();
  const { yo, tornar } = useSesion();
  const puedeAjustar = yo.rol === 'admin' || esTutorDe(yo, claseDe(alumnoId).id);
  const [modo, setModo] = useState<ModoMedia>('celdas');
  const [ajustando, setAjustando] = useState<{ objetivo: string; titulo: string; calculada: number | null } | null>(null);
  const [valor, setValor] = useState('');
  const [motivo, setMotivo] = useState('');
  const tri = trimestre(trimestreId);
  const inf = informe(estado, alumnoId, trimestreId, modo);
  const ajuste = (objetivo: string) => estado.ajustes.find(a => a.alumnoId === alumnoId && a.trimestreId === trimestreId && a.objetivo === objetivo);

  const guardarAjuste = () => {
    if (!ajustando) return;
    const v = Number(valor.replace(',', '.'));
    if (!Number.isFinite(v) || v < 1 || v > 4) return avisar('error', 'Era nòta finau a d’èster entre 1 e 4.');
    if (!motivo.trim()) return avisar('error', 'Cau indicar eth motiu pedagogic.');
    const nuevo = { alumnoId, trimestreId, objetivo: ajustando.objetivo, valor: Math.round(v * 100) / 100, motivo, autor: yo.nombre, calculada: ajustando.calculada };
    set(anotar({ ...estado, ajustes: [...estado.ajustes.filter(a => !(a.alumnoId === alumnoId && a.trimestreId === trimestreId && a.objetivo === ajustando.objetivo)), nuevo] },
      yo.nombre, 'Ajustament finau', `${ALUMNOS.find(a => a.id === alumnoId)?.nombre} · ${ajustando.titulo}: ${fmt(ajustando.calculada)} → ${fmt(nuevo.valor)} · ${motivo}`));
    setAjustando(null);
    avisar('ok', 'Ajustament enregistrat.');
  };

  const CeldaMedia = ({ objetivo, titulo, m }: { objetivo: string; titulo: string; m: number | null }) => {
    const a = ajuste(objetivo);
    return (
      <div className="flex items-center justify-end gap-2">
        {a ? <span title={`${a.motivo} · ${a.autor}`}><s className="text-suau">{fmt(m)}</s> <b className="text-avis">{fmt(a.valor)}</b></span> : <b>{fmt(m)}</b>}
        {puedeAjustar && <button aria-label={`Ajustar ${titulo}`} className="grid size-11 place-items-center rounded-lg text-suau hover:bg-fons"
          onClick={() => { setAjustando({ objetivo, titulo, calculada: m }); setValor(a ? String(a.valor) : m ? String(m) : ''); setMotivo(a?.motivo ?? ''); }}>
          <PencilLine size={15} />
        </button>}
      </div>
    );
  };

  const areas = inf.areas.map(a => ({ ...a, bloques: inf.bloques.filter(b => inf.filas.some(f => f.ind.bloque === b.codigo && f.ind.area === a.codigo)) }));
  const valorCelda = (v: number | 'NO' | undefined) => (v === 'NO' ? 'NO' : v ?? '·');

  return (
    <div className="space-y-4">
      <div>
        <Volver onClick={tornar}>Tornar ara ficha</Volver>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">{ALUMNOS.find(a => a.id === alumnoId)?.nombre}</h1>
            <p className="text-sm text-suau">{claseDe(alumnoId).nombre} · {tri.nombre} · Informe de rubrica</p>
          </div>
          <Boton variante="secundario" onClick={() => avisar('ok', 'Demo: eth PDF der informe se genère en servidor ena version reau.')}><FileText size={16} /> PDF</Boton>
        </div>
        <ul className="mt-3 flex flex-wrap gap-2 text-xs">
          {inf.partes.map(p => {
            const e = escenario(p.escenarioId)!;
            return <li key={p.id} className="flex items-center gap-1.5 rounded-full bg-superficie px-2.5 py-1 ring-1 ring-linha"><span aria-hidden>{e.emoji}</span><b>{e.nombre}</b><EstadoChip estado={p.estado} /></li>;
          })}
        </ul>
      </div>

      {/* Primero el resumen (áreas y bloques), que es lo que se mira y se ajusta. */}
      <Tarjeta className="p-0">
        <h2 className="px-4 pt-3 font-bold">Resum</h2>
        <ul className="divide-y divide-linha">
          {areas.map(a => (
            <li key={a.codigo} className="px-4 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold">{a.titulo}</span>
                <CeldaMedia objetivo={`area:${a.codigo}`} titulo={a.titulo} m={a.media} />
              </div>
              <ul>
                {a.bloques.map(b => (
                  <li key={b.codigo} className="flex items-center justify-between gap-2 pl-3 text-sm">
                    <span className="min-w-0 text-suau"><b className="text-tinta">{b.codigo}</b> · {b.titulo}</span>
                    <CeldaMedia objetivo={`block:${b.codigo}`} titulo={b.titulo} m={b.media} />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </Tarjeta>

      <details className="rounded-2xl bg-superficie px-4 text-sm ring-1 ring-linha">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold"><Info size={16} className="text-avis" /> Com se calcula era mèdia de blòc e area</summary>
        <div className="space-y-2 pb-3">
          <Selector etiqueta="Decision de direccion" valor={modo} onCambio={setModo}
            opciones={[{ v: 'celdas', t: 'Totes es cèlules (coma ara en Zite)' }, { v: 'medias', t: 'Mèdia des mèdies de cada indicador' }]} />
          <p className="text-suau">{modo === 'celdas'
            ? 'Cada nòta compte parièr: un indicador observat en mès scenaris pese mès ena mèdia deth blòc.'
            : 'Prumèr se hè era mèdia de cada indicador; dempús, era mèdia d’aguestes mèdies. Toti es indicadors pesen parièr.'}</p>
          <p className="text-suau">Sonque compten es avaloracions acabades; «Non avalorat» e absències non compten coma zèro.</p>
        </div>
      </details>

      {/* Indicadores: tabla en pantalla ancha; en el móvil, una fila por indicador sin desplazamiento lateral. */}
      <Tarjeta className="hidden overflow-x-auto p-0 md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-linha text-left text-xs text-suau">
              <th className="p-3">Indicador</th>
              {inf.partes.map(p => {
                const e = escenario(p.escenarioId)!;
                return <th key={p.id} className="p-3 text-center" style={{ borderBottom: `3px solid ${e.color}` }}>{e.emoji} {e.nombre}</th>;
              })}
              <th className="p-3 text-right">Mèdia</th>
            </tr>
          </thead>
          <tbody>
            {inf.filas.map(f => (
              <tr key={f.ind.id} className="border-b border-linha/60">
                <td className="p-3"><span className="font-bold text-suau">{f.ind.codigo}</span> {f.ind.texto}</td>
                {f.celdas.map((c, i) => (
                  <td key={i} className={`p-3 text-center ${c.estado !== 'Acabada' ? 'text-suau/50' : ''}`}>{valorCelda(c.v)}</td>
                ))}
                <td className="p-3"><CeldaMedia objetivo={`item:${f.ind.codigo}`} titulo={f.ind.codigo} m={f.media} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Tarjeta>
      <Tarjeta className="p-0 md:hidden">
        <h2 className="px-4 pt-3 font-bold">Indicadors</h2>
        <ul className="divide-y divide-linha">
          {inf.filas.map(f => (
            <li key={f.ind.id} className="px-4 py-2">
              <p className="text-sm"><b className="text-suau">{f.ind.codigo}.</b> {f.ind.texto}</p>
              <div className="flex items-center justify-between gap-2">
                <span className="flex flex-wrap gap-1">
                  {f.celdas.map((c, i) => (
                    <span key={i} className={`rounded-md bg-fons px-1.5 py-0.5 text-xs font-bold ${c.estado !== 'Acabada' ? 'opacity-50' : ''}`}>
                      <span aria-hidden>{escenario(inf.partes[i].escenarioId)?.emoji}</span> {valorCelda(c.v)}
                    </span>
                  ))}
                </span>
                <CeldaMedia objetivo={`item:${f.ind.codigo}`} titulo={f.ind.codigo} m={f.media} />
              </div>
            </li>
          ))}
        </ul>
      </Tarjeta>
      {inf.partes.some(p => p.estado !== 'Acabada') && <p className="text-xs text-suau">Es valors en gris son d’avaloracions non barrades: non compten ena mèdia.</p>}

      {ajustando && (
        <Modal titulo={`Ajustar · ${ajustando.titulo}`} onCerrar={() => setAjustando(null)}>
          <p className="text-sm">Mèdia calculada: <b>{fmt(ajustando.calculada)}</b></p>
          <input value={valor} onChange={e => setValor(e.target.value)} inputMode="decimal" placeholder="Nòta finau (1–4)"
            className="mt-3 min-h-11 w-full rounded-xl px-3 ring-1 ring-linha" />
          <textarea value={motivo} onChange={e => setMotivo(e.target.value)} rows={3} placeholder="Motiu pedagogic (obligatòri)"
            className="mt-2 w-full rounded-xl p-3 text-sm ring-1 ring-linha" />
          <div className="mt-4 flex justify-end gap-2">
            <Boton variante="secundario" onClick={() => setAjustando(null)}>Tornar</Boton>
            <Boton onClick={guardarAjuste}>Sauvar ajustament</Boton>
          </div>
        </Modal>
      )}
      <p className="text-xs text-suau"><Etiqueta tono="avis">ajustat</Etiqueta> Es nòtes ajustades se mòstren en color, damb era mèdia calculada barrada.</p>
    </div>
  );
}
