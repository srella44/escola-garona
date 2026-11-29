import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IdCard, Printer, Search } from 'lucide-react';
import { HOY, type Lector, type TipoLector } from '../demo/datos';
import { useDemo } from '../demo/store';
import { activos, curso, vencidos } from '../demo/logica';
import { anchosCode128 } from '../code128';
import { Boton, Etiqueta, Modal, Selector, Tarjeta } from '../ui';

const TIPO: Record<TipoLector, string> = { alumno: 'Alumne', docente: 'Mèstre', admin: 'Administrador' };
const POR_HOJA = 10;

export function ConsolaLectores() {
  const { estado } = useDemo();
  const [texto, setTexto] = useState('');
  const [tipo, setTipo] = useState<TipoLector | ''>('');
  const [grupo, setGrupo] = useState('');
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [imprimir, setImprimir] = useState<Lector[] | null>(null);
  const q = texto.trim().toLowerCase();
  const grupos = [...new Set(estado.lectores.map(l => l.grupo))].sort((a, b) => a.localeCompare(b, 'oc'));
  const lista = estado.lectores
    .filter(l => !tipo || l.tipo === tipo)
    .filter(l => !grupo || l.grupo === grupo)
    .filter(l => !q || [l.nombre, l.carnet, l.grupo].join(' ').toLowerCase().includes(q));
  const todosVisibles = lista.length > 0 && lista.every(l => marcados.has(l.id));
  const alternar = (id: string) => setMarcados(m => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div>
      <div className="mb-3 grid gap-3 sm:grid-cols-[1fr_10rem_10rem] sm:items-end">
        <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-suau">Cercar
          <span className="relative">
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
            <input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Nòm, carnet o grop"
              className="min-h-11 w-full rounded-xl bg-superficie pr-3 pl-9 text-sm font-medium text-tinta ring-1 ring-linha" />
          </span>
        </label>
        <Selector etiqueta="Tipe" valor={tipo} onCambio={setTipo}
          opciones={[{ v: '' as const, t: 'Toti' }, { v: 'alumno', t: 'Alumnat' }, { v: 'docente', t: 'Mèstres' }, { v: 'admin', t: 'Administradors' }]} />
        <Selector etiqueta="Grop" valor={grupo} onCambio={setGrupo} opciones={[{ v: '', t: 'Toti' }, ...grupos.map(g => ({ v: g, t: g }))]} />
      </div>

      <div className="sticky top-[3.75rem] z-10 mb-2 flex flex-wrap items-center gap-2 rounded-2xl bg-superficie px-3 py-1.5 ring-1 ring-linha">
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="size-5 accent-petroli" checked={todosVisibles}
            onChange={() => setMarcados(m => { const n = new Set(m); lista.forEach(l => todosVisibles ? n.delete(l.id) : n.add(l.id)); return n; })} />
          {grupo ? `Tot eth grop ${grupo}` : 'Toti es visibles'}
        </label>
        <span className="ml-auto text-sm text-suau">{marcados.size} seleccionat{marcados.size === 1 ? '' : 's'}</span>
        <Boton disabled={!marcados.size} onClick={() => setImprimir(estado.lectores.filter(l => marcados.has(l.id)))}>
          <Printer size={16} /> Imprimir carnets{marcados.size ? ` (${marcados.size})` : ''}
        </Boton>
      </div>

      <Tarjeta className="p-0">
        <ul className="divide-y divide-linha">
          {lista.map(l => {
            const n = activos(estado, l.id).length;
            const v = vencidos(estado, l.id, HOY).length;
            return (
              <li key={l.id} className="flex items-center gap-3 px-3 py-2">
                <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
                  <span className="sr-only">Seleccionar {l.nombre}</span>
                  <input type="checkbox" className="size-5 accent-petroli" checked={marcados.has(l.id)} onChange={() => alternar(l.id)} />
                </label>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{l.nombre} <span className="font-mono text-xs text-suau">{l.carnet}</span></p>
                  <p className="text-xs text-suau">{TIPO[l.tipo]} · {l.grupo}{l.cursoId ? ` · cors de permís ${curso(l.cursoId)?.nombre}` : ''}</p>
                  {(!l.activo || n > 0 || v > 0) && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {!l.activo && <Etiqueta tono="error">Carnet inactiu</Etiqueta>}
                      {n > 0 && <Etiqueta tono="petroli">{n} prestadi</Etiqueta>}
                      {v > 0 && <Etiqueta tono="error">{v} vençut{v > 1 ? 'i' : ''}</Etiqueta>}
                    </div>
                  )}
                </div>
                <Boton variante="secundario" onClick={() => setImprimir([l])} aria-label={`Carnet de ${l.nombre}`}><IdCard size={16} /> <span className="hidden sm:inline">Carnet</span></Boton>
              </li>
            );
          })}
        </ul>
      </Tarjeta>
      {imprimir && <VistaImpresion lectores={imprimir} onCerrar={() => setImprimir(null)} />}
    </div>
  );
}

/* ---------------- Impresión: CR80 individual o A4 de 10 ---------------- */

function VistaImpresion({ lectores, onCerrar }: { lectores: Lector[]; onCerrar: () => void }) {
  const [formato, setFormato] = useState<'cr80' | 'a4'>(lectores.length === 1 ? 'cr80' : 'a4');
  const hojas: Lector[][] = [];
  for (let i = 0; i < lectores.length; i += POR_HOJA) hojas.push(lectores.slice(i, i + POR_HOJA));
  const paginas = formato === 'cr80' ? lectores.map(l => <PaginaCR80 key={l.id} l={l} />) : hojas.map((h, i) => <HojaA4 key={i} lectores={h} />);
  return (
    <Modal titulo={lectores.length === 1 ? `Carnet de ${lectores[0].nombre}` : `Imprimir ${lectores.length} carnets`} onCerrar={onCerrar}>
      <div role="group" aria-label="Format" className="mb-3 flex rounded-xl bg-fons p-1">
        {([['cr80', 'Carnet sol · CR80'], ['a4', `Fuelha A4 · ${POR_HOJA} per fuelha`]] as const).map(([v, t]) => (
          <button key={v} aria-pressed={formato === v} onClick={() => setFormato(v)}
            className={`min-h-11 flex-1 rounded-lg px-2 text-sm font-semibold ${formato === v ? 'bg-petroli text-white' : 'text-suau'}`}>{t}</button>
        ))}
      </div>
      <Previa>{paginas}</Previa>
      <p className="mt-2 text-xs text-suau">
        {formato === 'cr80' ? `${lectores.length} pagina${lectores.length === 1 ? '' : 's'} de 85,6 × 54 mm (impressora de carnets).`
          : `${hojas.length} fuelha${hojas.length === 1 ? '' : 's'} A4 · talha per es linhes.`} Eth còdi de barres ei Code 128: eth lector deth quiòsc lo ligerà.
      </p>
      <Boton className="mt-3 w-full" onClick={() => window.print()}><Printer size={16} /> Imprimir</Boton>
      {createPortal(<div className="zona-impresion">{paginas}</div>, document.body)}
    </Modal>
  );
}

/** Vista previa a escala: las páginas se dibujan en milímetros reales y se reducen para caber. */
function Previa({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(0.5);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => {
      const pag = el.querySelector<HTMLElement>('[data-pagina]');
      if (pag) setEscala(Math.min(1, (el.clientWidth - 16) / pag.offsetWidth));
    };
    medir();
    const o = new ResizeObserver(medir);
    o.observe(el);
    return () => o.disconnect();
  }, [children]);
  return (
    <div ref={ref} className="max-h-[55dvh] overflow-y-auto rounded-xl bg-fons p-2">
      <div className="flex flex-col items-center gap-3" style={{ zoom: escala }}>{children}</div>
    </div>
  );
}

function PaginaCR80({ l }: { l: Lector }) {
  return <div data-pagina className="pagina-cr80 bg-white"><Carnet l={l} /></div>;
}

function HojaA4({ lectores }: { lectores: Lector[] }) {
  return (
    <div data-pagina className="pagina-a4 grid content-start justify-center bg-white shadow"
      style={{ width: '210mm', height: '297mm', padding: '7mm 12mm', gridTemplateColumns: 'repeat(2, 85.6mm)', gap: '3mm 4mm' }}>
      {lectores.map(l => <div key={l.id} style={{ outline: '0.2mm dashed #b8c4cc' }}><Carnet l={l} /></div>)}
    </div>
  );
}

/** Carnet CR80 (85,6 × 54 mm) en unidades reales, igual en pantalla y en papel. */
function Carnet({ l }: { l: Lector }) {
  const personal = l.tipo !== 'alumno';
  return (
    <div className="flex flex-col overflow-hidden text-white"
      style={{ width: '85.6mm', height: '53.98mm', padding: '3.2mm 4mm', borderRadius: '3mm', background: personal ? 'linear-gradient(135deg,#123f48,#237479)' : 'linear-gradient(135deg,#174f5a,#c9735f)' }}>
      <div className="flex items-center justify-between font-bold tracking-wider uppercase" style={{ fontSize: '6.5pt' }}>
        <span>Bibliotèques · Escòla Garona</span>
        <span className="rounded-full bg-white/20" style={{ padding: '0.4mm 2mm' }}>{personal ? 'Personau' : 'Alumnat'}</span>
      </div>
      <p className="mt-auto text-center leading-tight font-extrabold" style={{ fontSize: '13pt' }}>{l.nombre}</p>
      <p className="text-center text-white/85" style={{ fontSize: '7.5pt' }}>{l.grupo}</p>
      <div className="bg-white text-center" style={{ marginTop: '1.8mm', borderRadius: '1.5mm', padding: '1.4mm 3mm 0.8mm' }}>
        <CodigoBarras codigo={l.carnet} />
        <p className="font-mono font-semibold tracking-widest text-tinta" style={{ fontSize: '7pt' }}>{l.carnet}</p>
      </div>
    </div>
  );
}

/** Code 128 B real (ver code128.ts) con zona de silencio de 10 módulos a cada lado. */
export function CodigoBarras({ codigo, alto = '10mm' }: { codigo: string; alto?: string }) {
  const anchos = anchosCode128(codigo);
  const total = anchos.reduce((a, b) => a + b, 0) + 20;
  let x = 10;
  return (
    <svg viewBox={`0 0 ${total} 30`} preserveAspectRatio="none" style={{ width: '100%', height: alto, display: 'block' }} role="img" aria-label={`Còdi de barres ${codigo}`}>
      {anchos.map((w, i) => { const r = i % 2 === 0 ? <rect key={i} x={x} y={0} width={w} height={30} fill="#000" /> : null; x += w; return r; })}
    </svg>
  );
}
