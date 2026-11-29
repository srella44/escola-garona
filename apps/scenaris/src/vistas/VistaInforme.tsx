import { useState } from 'react';
import { Info, PencilLine } from 'lucide-react';
import { ALUMNOS, CLASES, TRIMESTRES, type Docente } from '../demo/datos';
import { useDemo } from '../demo/store';
import { anotar, escenario, informe, type ModoMedia } from '../demo/logica';
import { Boton, Etiqueta, Modal, Selector, Tarjeta } from '../ui';

const fmt = (n: number | null) => (n === null ? '—' : n.toFixed(2).replace('.', ','));

/** Informe trimestral con medias y ajustes finales (tutor o dirección). */
export function VistaInforme({ yo }: { yo: Docente }) {
  const { estado, set, avisar } = useDemo();
  const clases = yo.rol === 'admin' ? CLASES : CLASES.filter(c => c.tutorId === yo.id);
  const alumnos = ALUMNOS.filter(a => clases.some(c => c.id === a.claseId));
  const [alumnoId, setAlumnoId] = useState(alumnos[0]?.id ?? '');
  const [modo, setModo] = useState<ModoMedia>('celdas');
  const [ajustando, setAjustando] = useState<{ objetivo: string; titulo: string; calculada: number | null } | null>(null);
  const [valor, setValor] = useState('');
  const [motivo, setMotivo] = useState('');
  if (!alumnos.length) return <Tarjeta><p className="text-suau">Er informe lo revise eth tutor dera classa o era direccion.</p></Tarjeta>;

  const inf = informe(estado, alumnoId, 't1', modo);
  const ajuste = (objetivo: string) => estado.ajustes.find(a => a.alumnoId === alumnoId && a.trimestreId === 't1' && a.objetivo === objetivo);

  const guardarAjuste = () => {
    if (!ajustando) return;
    const v = Number(valor.replace(',', '.'));
    if (!Number.isFinite(v) || v < 1 || v > 4) return avisar('error', 'Era nòta finau a d’èster entre 1 e 4.');
    if (!motivo.trim()) return avisar('error', 'Cau indicar eth motiu pedagogic.');
    const nuevo = { alumnoId, trimestreId: 't1', objetivo: ajustando.objetivo, valor: Math.round(v * 100) / 100, motivo, autor: yo.nombre, calculada: ajustando.calculada };
    set(anotar({ ...estado, ajustes: [...estado.ajustes.filter(a => !(a.alumnoId === alumnoId && a.objetivo === ajustando.objetivo)), nuevo] },
      yo.nombre, 'Ajustament finau', `${ALUMNOS.find(a => a.id === alumnoId)?.nombre} · ${ajustando.titulo}: ${fmt(ajustando.calculada)} → ${fmt(nuevo.valor)} · ${motivo}`));
    setAjustando(null);
    avisar('ok', 'Ajustament enregistrat.');
  };

  const CeldaMedia = ({ objetivo, titulo, m }: { objetivo: string; titulo: string; m: number | null }) => {
    const a = ajuste(objetivo);
    return (
      <div className="flex items-center justify-end gap-2">
        {a ? <span title={`${a.motivo} · ${a.autor}`}><s className="text-suau">{fmt(m)}</s> <b className="text-avis">{fmt(a.valor)}</b></span> : <b>{fmt(m)}</b>}
        <button aria-label={`Ajustar ${titulo}`} className="grid size-9 place-items-center rounded-lg text-suau hover:bg-fons"
          onClick={() => { setAjustando({ objetivo, titulo, calculada: m }); setValor(a ? String(a.valor) : m ? String(m) : ''); setMotivo(a?.motivo ?? ''); }}>
          <PencilLine size={15} />
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Selector etiqueta="Alumne" valor={alumnoId} onCambio={setAlumnoId}
          opciones={alumnos.map(a => ({ v: a.id, t: `${a.nombre} · ${CLASES.find(c => c.id === a.claseId)?.nombre}` }))} />
        <Selector etiqueta="Mèdia de blòc e area (decision de direccion)" valor={modo} onCambio={setModo}
          opciones={[{ v: 'celdas', t: 'Totes es cèlules (coma ara en Zite)' }, { v: 'medias', t: 'Mèdia des mèdies de cada indicador' }]} />
      </div>
      <Tarjeta className="flex gap-2 bg-avis-suau text-sm ring-avis/20">
        <Info size={18} className="shrink-0 text-avis" />
        <p>{modo === 'celdas'
          ? 'Cada nòta compte parièr: un indicador observat en mès scenaris pese mès ena mèdia deth blòc.'
          : 'Prumèr se hè era mèdia de cada indicador; dempús, era mèdia d’aguestes mèdies. Toti es indicadors pesen parièr.'}</p>
      </Tarjeta>

      <Tarjeta className="overflow-x-auto p-0">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-linha text-left text-xs text-suau">
              <th className="p-3">Indicador · {TRIMESTRES[0].nombre}</th>
              {inf.partes.map(p => {
                const e = escenario(p.escenarioId)!;
                return <th key={p.id} className="p-3 text-center" style={{ borderBottom: `3px solid ${e.color}` }}>{e.emoji} {e.nombre}<br /><span className="font-normal">{p.estado}</span></th>;
              })}
              <th className="p-3 text-right">Mèdia</th>
            </tr>
          </thead>
          <tbody>
            {inf.filas.map(f => (
              <tr key={f.ind.id} className="border-b border-linha/60">
                <td className="p-3"><span className="font-bold text-suau">{f.ind.codigo}</span> {f.ind.texto}</td>
                {f.celdas.map((c, i) => (
                  <td key={i} className={`p-3 text-center ${c.estado !== 'Acabada' ? 'text-suau/50' : ''}`}>{c.v ?? '·'}</td>
                ))}
                <td className="p-3"><CeldaMedia objetivo={`item:${f.ind.codigo}`} titulo={f.ind.codigo} m={f.media} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {inf.partes.some(p => p.estado !== 'Acabada') && <p className="p-3 text-xs text-suau">Es valors en gris son d’avaloracions non barrades: non compten ena mèdia.</p>}
      </Tarjeta>

      <div className="grid gap-4 sm:grid-cols-2">
        {([['Blòcs', inf.bloques, 'block'], ['Arees', inf.areas, 'area']] as const).map(([t, lista, pre]) => (
          <Tarjeta key={t}>
            <h3 className="mb-2 font-bold">{t}</h3>
            {lista.map(b => (
              <div key={b.codigo} className="flex items-center justify-between border-b border-linha/60 py-1.5 last:border-0">
                <span className="text-sm">{b.titulo}</span>
                <CeldaMedia objetivo={`${pre}:${b.codigo}`} titulo={b.titulo} m={b.media} />
              </div>
            ))}
          </Tarjeta>
        ))}
      </div>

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
