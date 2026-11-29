import { useState } from 'react';
import { IdCard, Printer, Search } from 'lucide-react';
import { HOY, type Lector, type TipoLector } from '../demo/datos';
import { useDemo } from '../demo/store';
import { activos, curso, vencidos } from '../demo/logica';
import { Boton, Etiqueta, Modal, Selector, Tarjeta } from '../ui';

const TIPO: Record<TipoLector, string> = { alumno: 'Alumne', docente: 'Mèstre', admin: 'Administrador' };

export function ConsolaLectores() {
  const { estado } = useDemo();
  const [texto, setTexto] = useState('');
  const [tipo, setTipo] = useState<TipoLector | ''>('');
  const [carnet, setCarnet] = useState<Lector | null>(null);
  const q = texto.trim().toLowerCase();
  const lista = estado.lectores
    .filter(l => !tipo || l.tipo === tipo)
    .filter(l => !q || [l.nombre, l.carnet, l.grupo].join(' ').toLowerCase().includes(q));

  return (
    <div>
      <div className="mb-3 grid gap-3 sm:grid-cols-[1fr_12rem] sm:items-end">
        <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-suau">Cercar
          <span className="relative">
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
            <input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Nòm, carnet o grop"
              className="min-h-11 w-full rounded-xl bg-superficie pr-3 pl-9 text-sm font-medium text-tinta ring-1 ring-linha" />
          </span>
        </label>
        <Selector etiqueta="Tipe" valor={tipo} onCambio={setTipo}
          opciones={[{ v: '' as const, t: 'Toti' }, { v: 'alumno', t: 'Alumnat' }, { v: 'docente', t: 'Mèstres' }, { v: 'admin', t: 'Administradors' }]} />
      </div>
      <Tarjeta className="p-0">
        <ul className="divide-y divide-linha">
          {lista.map(l => {
            const n = activos(estado, l.id).length;
            const v = vencidos(estado, l.id, HOY).length;
            return (
              <li key={l.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{l.nombre} <span className="font-mono text-xs text-suau">{l.carnet}</span></p>
                  <p className="text-xs text-suau">{TIPO[l.tipo]} · {l.grupo}{l.cursoId ? ` · cors de permís ${curso(l.cursoId)?.nombre}` : ''}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {!l.activo && <Etiqueta tono="error">Carnet inactiu</Etiqueta>}
                    {n > 0 && <Etiqueta tono="petroli">{n} prestadi</Etiqueta>}
                    {v > 0 && <Etiqueta tono="error">{v} vençut{v > 1 ? 'i' : ''}</Etiqueta>}
                  </div>
                </div>
                <Boton variante="secundario" onClick={() => setCarnet(l)}><IdCard size={16} /> Carnet</Boton>
              </li>
            );
          })}
        </ul>
      </Tarjeta>
      {carnet && (
        <Modal titulo="Imprimir carnet · CR80" onCerrar={() => setCarnet(null)}>
          <CarnetCR80 l={carnet} />
          <p className="mt-3 text-xs text-suau">Vista prèvia de 85,6 × 54 mm. Eth còdi de barres ei ua representacion visuau entara demo; ena app reau ei Code128 deth identificador.</p>
          <Boton className="mt-3 w-full" onClick={() => window.print()}><Printer size={16} /> Imprimir</Boton>
        </Modal>
      )}
    </div>
  );
}

/** Barras ilustrativas derivadas del código (no es un Code128 real). */
function Barras({ codigo }: { codigo: string }) {
  const anchos: number[] = [2, 1, 1, 2];
  for (const ch of codigo) {
    const c = ch.charCodeAt(0);
    for (let i = 0; i < 6; i++) anchos.push(1 + ((c >> i) & 1) + ((c >> (i + 1)) & 1));
  }
  anchos.push(2, 3, 1, 1);
  const total = anchos.reduce((a, b) => a + b, 0);
  let x = 0;
  return (
    <svg viewBox={`0 0 ${total} 30`} preserveAspectRatio="none" className="h-10 w-full" aria-hidden>
      {anchos.map((w, i) => { const r = i % 2 === 0 ? <rect key={i} x={x} y={0} width={w} height={30} fill="#24394a" /> : null; x += w; return r; })}
    </svg>
  );
}

function CarnetCR80({ l }: { l: Lector }) {
  const personal = l.tipo !== 'alumno';
  return (
    <div className="imprimible mx-auto aspect-[85.6/54] w-full max-w-sm overflow-hidden rounded-2xl text-white shadow-md ring-1 ring-linha"
      style={{ background: personal ? 'linear-gradient(135deg,#123f48,#237479)' : 'linear-gradient(135deg,#174f5a,#dd8a78)' }}>
      <div className="flex h-full flex-col p-[5%]">
        <div className="flex items-center justify-between text-[11px] font-bold tracking-wider uppercase">
          <span>Bibliotèques · Escòla Garona</span>
          <span className="rounded-full bg-white/20 px-2 py-0.5">{personal ? 'Personau' : 'Alumnat'}</span>
        </div>
        <p className="mt-auto text-center text-xl leading-tight font-extrabold">{l.nombre}</p>
        <p className="text-center text-xs text-white/80">{l.grupo}</p>
        <div className="mt-2 rounded-lg bg-white px-3 pt-1.5 pb-1 text-center">
          <Barras codigo={l.carnet} />
          <p className="font-mono text-xs font-semibold tracking-widest text-tinta">{l.carnet}</p>
        </div>
      </div>
    </div>
  );
}
