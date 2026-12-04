import { useEffect, useState } from 'react';
import { Copy, Link2 } from 'lucide-react';
import { fuente } from '../fuente';
import { mensajeError, type EstatClauEnllac } from '../fuente/tipos';
import { useDatos } from '../datos';
import { Boton, Confirmar } from '../ui';

/** «dd/mm/aaaa hh:mm» (hora local del dispositivo). */
const fechaHora = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/**
 * «Clau d'enllaç entà Tutoria» (ADR 0022): el tutor la crea aquí y la pega una vez en Tutoria (Ajustes › Enllaç damb
 * Scenaris). Se ve UNA sola vez; aquí solo queda la pista, cuándo se creó y su último uso. «Revocar» la anula al momento.
 */
export function EnllacTutoria() {
  const { avisar } = useDatos();
  const [estat, setEstat] = useState<EstatClauEnllac | null | undefined>(undefined);
  // Solo los docentes con el enlace activado (TUTORIA_ENLLAC en el servidor) ven el apartado.
  const [permes, setPermes] = useState(false);
  const [nova, setNova] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [ocupat, setOcupat] = useState(false);
  const [pregunta, setPregunta] = useState<'naua' | 'revocar' | null>(null);
  useEffect(() => {
    let viu = true;
    fuente.clauEnllac().then(e => { if (viu && e !== undefined) { setPermes(true); setEstat(e); } }).catch(() => { /* sin permiso o sin red: no se enseña */ });
    return () => { viu = false; };
  }, []);
  const fer = async (f: () => Promise<void>) => {
    setOcupat(true); setError('');
    try { await f(); } catch (e) { setError(mensajeError(e)); } finally { setOcupat(false); }
  };
  const crear = () => fer(async () => {
    setPregunta(null);
    const r = await fuente.crearClauEnllac();
    setNova(r.clau); setEstat(r.estat);
  });
  const revocar = () => fer(async () => {
    setPregunta(null);
    await fuente.revocarClauEnllac();
    setNova(null); setEstat(null);
    avisar('ok', 'Clau revocada.');
  });
  const copiar = async () => {
    if (!nova) return;
    try { await navigator.clipboard.writeText(nova); avisar('ok', 'Clau copiada.'); } catch { /* sense pòrtapapèrs: se còpie a man */ }
  };
  if (!permes) return null;
  return (
    <details className="mb-4 rounded-2xl bg-fons px-3" open={nova !== null || undefined}>
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold"><Link2 size={16} /> Enllaç damb Tutoria</summary>
      <div className="grid gap-2 pb-3 text-sm">
        <p className="text-suau">Era clau d’enllaç entà Tutoria dèishe que Tutoria liege, sonque entà liéger, es scenaris, es nòtes dera rubrica e es informes dera tua tutoria d’aguest cors.</p>
        {nova && (
          <div role="status" className="grid gap-2 rounded-xl border-2 border-blau/40 bg-superficie p-3">
            <p className="font-semibold">Còpia-la ara e empega-la en Tutoria (Ajustes › Enllaç damb Scenaris). Non se tornarà a veir.</p>
            <code className="break-all rounded-lg bg-fons p-2 font-mono text-xs" aria-label="Clau d’enllaç">{nova}</code>
            <Boton variante="secundario" onClick={() => void copiar()}><Copy size={16} /> Copiar era clau</Boton>
          </div>
        )}
        {estat === undefined && <p className="text-suau">…</p>}
        {estat && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-suau">Clau</dt><dd className="font-mono">{estat.pista}</dd>
            <dt className="text-suau">Creada</dt><dd>{fechaHora(estat.creada)}</dd>
            <dt className="text-suau">Darrèr usatge</dt><dd>{estat.darrerUs ? fechaHora(estat.darrerUs) : 'Encara non s’a utilizat'}</dd>
          </dl>
        )}
        {estat === null && !nova && <p className="font-semibold">Non as cap clau activa.</p>}
        {error && <p role="alert" className="rounded-xl bg-error-suau p-2 text-sm font-semibold text-error">{error}</p>}
        <div className="grid grid-cols-2 gap-2">
          <Boton disabled={ocupat || estat === undefined} onClick={() => (estat ? setPregunta('naua') : void crear())} className={estat ? '' : 'col-span-2'}>{estat ? 'Clau naua' : 'Crear era clau'}</Boton>
          {estat && <Boton variante="peligro" disabled={ocupat} onClick={() => setPregunta('revocar')}>Revocar</Boton>}
        </div>
        {pregunta === 'naua' && (
          <Confirmar titulo="Clau naua" textoOk="Crear ua clau naua" onOk={() => void crear()} onCerrar={() => setPregunta(null)}>
            Era clau d’ara deishará de foncionar e caderà empegar era naua en Tutoria.
          </Confirmar>
        )}
        {pregunta === 'revocar' && (
          <Confirmar titulo="Revocar era clau" textoOk="Revocar" peligro onOk={() => void revocar()} onCerrar={() => setPregunta(null)}>
            Tutoria ja non poderà liéger es tues donades de Scenaris enquia que crees ua clau naua.
          </Confirmar>
        )}
      </div>
    </details>
  );
}
