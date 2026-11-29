import { useState } from 'react';
import { ChevronDown, Download, Settings2 } from 'lucide-react';
import { PACK_ID } from '../demo/datos';
import { useDemo } from '../demo/store';
import { csvCrubaments, esSocio, estadoPagoAlumno, euros, nombreActividad, resumenCobros, saldoConcepto } from '../demo/logica';
import { Boton, Etiqueta, Kpi, Selector } from '../ui';
import { FichaAlumno, TONO_COBRO } from './VistaAlumnado';
import { ConfigTarifas } from './VistaInscripciones';

/** «Crubaments de familhes»: totales, filtros, exportación y desplegable por familia. */
export function VistaCrubaments() {
  const { estado } = useDemo();
  const [f, setF] = useState({ grop: 'toti', cors: 'toti', act: 'toti', soci: 'toti', saldo: 'toti', estat: 'toti' });
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({});
  const [ficha, setFicha] = useState<string | null>(null);
  const [tarifas, setTarifas] = useState(false);
  if (ficha) return <FichaAlumno alumnoId={ficha} volver={() => setFicha(null)} />;

  const r = resumenCobros(estado);
  const vivos = estado.conceptos.filter(c => !c.anulado && c.temporadaId === estado.temporada.id);
  const pendCuota = vivos.filter(c => c.actividadId === 'member' && saldoConcepto(estado, c).pendiente > 0).length;
  const pendAct = new Set(vivos.filter(c => c.actividadId !== 'member' && saldoConcepto(estado, c).pendiente > 0).map(c => c.alumnoId)).size;
  const grupos = [...new Set(estado.alumnos.map(a => a.clase))].sort();
  const niveles = [...new Set(estado.alumnos.map(a => a.nivel))];
  const familias = estado.alumnos.filter(a => vivos.some(c => c.alumnoId === a.id)).filter(a => {
    const cs = vivos.filter(c => c.alumnoId === a.id);
    const pend = cs.reduce((t, c) => t + saldoConcepto(estado, c).pendiente, 0);
    return (f.grop === 'toti' || a.clase === f.grop) && (f.cors === 'toti' || a.nivel === f.cors)
      && (f.act === 'toti' || cs.some(c => c.actividadId === f.act))
      && (f.soci === 'toti' || (f.soci === 'si') === esSocio(estado, a.id))
      && (f.saldo === 'toti' || (f.saldo === 'pendent') === pend > 0)
      && (f.estat === 'toti' || estadoPagoAlumno(estado, a.id) === f.estat);
  }).sort((a, b) => a.clase.localeCompare(b.clase) || a.nombre.localeCompare(b.nombre));

  const exportar = () => {
    const blob = new Blob([csvCrubaments(estado, familias.map(a => a.id))], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url; enlace.download = 'crubaments-aee-demo.csv'; enlace.click();
    URL.revokeObjectURL(url);
  };
  const opt = (v: string[], t = (x: string) => x) => [{ v: 'toti', t: 'Toti' }, ...v.map(x => ({ v: x, t: t(x) }))];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold">Crubaments de familhes</h1>
        <p className="text-sm text-suau">Es crubaments familhaus son independents des remuneracions des monitors.</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Kpi titulo="Totau previst" valor={euros(r.previsto)} />
        <Kpi titulo="Totau crubat" valor={euros(r.cobrado)} tono="ok" />
        <Kpi titulo="Totau pendent" valor={euros(r.pendiente)} tono={r.pendiente ? 'avis' : undefined} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Etiqueta tono={pendCuota ? 'avis' : 'ok'}>Quòta pendenta: {pendCuota}</Etiqueta>
        <Etiqueta tono={pendAct ? 'avis' : 'ok'}>Activitat pendenta de pagament: {pendAct}</Etiqueta>
      </div>
      <div className="flex flex-wrap gap-2">
        <Boton variante="secundario" onClick={exportar}><Download size={16} /> Exportar CSV</Boton>
        <Boton variante="secundario" onClick={() => setTarifas(true)}><Settings2 size={16} /> Tarifes familhaus</Boton>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Selector etiqueta="Grop" valor={f.grop} onCambio={v => setF({ ...f, grop: v })} opciones={opt(grupos)} />
        <Selector etiqueta="Cors" valor={f.cors} onCambio={v => setF({ ...f, cors: v })} opciones={opt(niveles)} />
        <Selector etiqueta="Activitat" valor={f.act} onCambio={v => setF({ ...f, act: v })} opciones={opt(['member', PACK_ID, ...estado.actividades.map(a => a.id)], id => nombreActividad(estado, id))} />
        <Selector etiqueta="Sòci" valor={f.soci} onCambio={v => setF({ ...f, soci: v })} opciones={[{ v: 'toti', t: 'Toti' }, { v: 'si', t: 'Sòci' }, { v: 'non', t: 'Non sòci' }]} />
        <Selector etiqueta="Saldo pendent" valor={f.saldo} onCambio={v => setF({ ...f, saldo: v })} opciones={[{ v: 'toti', t: 'Toti' }, { v: 'pendent', t: 'Damb pendent' }, { v: 'saldat', t: 'Sense pendent' }]} />
        <Selector etiqueta="Estat" valor={f.estat} onCambio={v => setF({ ...f, estat: v })} opciones={opt(['Pendent', 'Pagament parciau', 'Pagat', 'Exempt'])} />
      </div>
      <p className="text-sm font-semibold text-suau">{familias.length} familha(s)</p>
      <ul className="space-y-2">
        {familias.map(a => {
          const cs = vivos.filter(c => c.alumnoId === a.id).map(c => ({ c, s: saldoConcepto(estado, c) }));
          const pend = cs.reduce((t, x) => t + x.s.pendiente, 0);
          const ep = estadoPagoAlumno(estado, a.id);
          const ab = !!abiertos[a.id];
          return (
            <li key={a.id} className="overflow-hidden rounded-2xl bg-superficie ring-1 ring-linha">
              <button className="flex min-h-14 w-full items-center gap-2 px-3 text-left" aria-expanded={ab} onClick={() => setAbiertos({ ...abiertos, [a.id]: !ab })}>
                <ChevronDown size={16} className={`shrink-0 text-suau transition ${ab ? 'rotate-180' : ''}`} />
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{a.nombre}</span><span className="text-xs text-suau">{a.clase} · pendent {euros(pend)}</span></span>
                {ep && <Etiqueta tono={TONO_COBRO[ep]}>{ep}</Etiqueta>}
              </button>
              {ab && (
                <div className="border-t border-linha px-3 py-2">
                  <ul className="divide-y divide-linha text-sm">
                    {cs.map(({ c, s }) => (
                      <li key={c.id} className="flex items-center gap-2 py-1.5">
                        <span className="min-w-0 flex-1 truncate">{c.etiqueta}</span>
                        <span className="text-xs text-suau">{euros(s.pagado)} / {euros(s.esperado)}</span>
                        <Etiqueta tono={TONO_COBRO[s.estado]}>{s.estado}</Etiqueta>
                      </li>
                    ))}
                  </ul>
                  <Boton variante="suave" className="mt-1" onClick={() => setFicha(a.id)}>Veir ficha e crubar</Boton>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {tarifas && <ConfigTarifas cerrar={() => setTarifas(false)} />}
    </div>
  );
}
