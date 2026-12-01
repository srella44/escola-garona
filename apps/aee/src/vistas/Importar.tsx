import { useState } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import {
  CAMPOS_IMPORTACION, filasConMapeo, MAX_FILAS_IMPORTACION, parsearCsv, sugerirMapeo, sumarDias, textoCelda,
  type EstadoFilaImportacion, type FilaPrevista, type Mapeo,
} from '@garona/reglas-aee';
import { idPeticion, useApp } from '../datos';
import { fuente } from '../fuente';
import { Boton, Campo, Etiqueta, Modal, Selector, type Tono } from '../ui';

/*
 * Importar alumnado desde Excel (xlsx, con un lector que se carga solo aquí) o CSV, en tres pasos:
 * fichero → qué columna es cada dato → vista previa (duplicados por nombre + grupo, en el fichero y
 * en la base, y errores) → «Importar N» en UNA petición idempotente. Opcionalmente, inscribe en la
 * actividad de la columna «Activitat» desde una fecha, con la tarifa estándar.
 */

const MAX_BYTES = 5_000_000;
const TONO: Record<EstadoFilaImportacion, Tono> = { crear: 'ok', existent: 'info', repetit: 'neutro', error: 'error' };
const TXT: Record<EstadoFilaImportacion, string> = { crear: 'Nau', existent: 'Ja existís', repetit: 'Repetit', error: 'Error' };

async function leerFichero(f: File): Promise<string[][]> {
  const nombre = f.name.toLowerCase();
  if (nombre.endsWith('.csv') || nombre.endsWith('.txt') || f.type === 'text/csv') return parsearCsv(await f.text());
  if (nombre.endsWith('.xlsx')) {
    const { readSheet } = await import('read-excel-file/browser');
    return (await readSheet(f)).map(fila => fila.map(textoCelda)).filter(fila => fila.some(Boolean));
  }
  throw new Error('Formats acceptadi: .xlsx o .csv (es .xls ancians, sauva-les coma .xlsx).');
}

export function HojaImportar({ cerrar, primerDia }: { cerrar: () => void; primerDia: string }) {
  const { hacer, fallo } = useApp();
  const [paso, setPaso] = useState<'fichero' | 'mapeo' | 'previa'>('fichero');
  const [nombre, setNombre] = useState('');
  const [tabla, setTabla] = useState<string[][]>([]);
  const [cabecera, setCabecera] = useState(true);
  const [mapeo, setMapeo] = useState<Mapeo>({});
  const [inscribir, setInscribir] = useState(false);
  const [desde, setDesde] = useState(primerDia);
  const [previa, setPrevia] = useState<FilaPrevista[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [peticio] = useState(idPeticion);

  const abrir = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    if (f.size > MAX_BYTES) return setError('Eth fichèr ei massa gran (màxim 5 MB).');
    setOcupado(true);
    try {
      const t = await leerFichero(f);
      if (t.length < 2) throw new Error('Eth fichèr non a files.');
      if (t.length > MAX_FILAS_IMPORTACION + 1) throw new Error(`Massa files (màxim ${MAX_FILAS_IMPORTACION}). Dividís eth fichèr.`);
      setNombre(f.name);
      setTabla(t);
      setMapeo(sugerirMapeo(t[0]));
      setPaso('mapeo');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Non s’a podut léger eth fichèr.');
    } finally { setOcupado(false); }
  };
  const columnas = (tabla[0] ?? []).map((h, i) => ({ v: String(i), t: `${String.fromCharCode(65 + (i % 26))} · ${cabecera ? h || '(vuet)' : `p. ex. ${h}`}` }));
  const filas = filasConMapeo(tabla, mapeo, cabecera);
  const inscribirDesde = inscribir && mapeo.actividad !== undefined ? desde : null;
  const prever = async () => {
    setOcupado(true);
    try {
      setPrevia(await fuente.preverImportacion(filas, inscribirDesde));
      setPaso('previa');
    } catch (e) { fallo(e); } finally { setOcupado(false); }
  };
  const cuenta = (e: EstadoFilaImportacion) => previa?.filter(x => x.estado === e).length ?? 0;
  const importables = previa?.filter(x => x.estado === 'crear' || (x.estado === 'existent' && x.inscribir)).length ?? 0;
  const importar = async () => {
    setOcupado(true);
    const r = await hacer({ t: 'importar', filas, inscribirDesde, peticio });
    setOcupado(false);
    if (r) cerrar();
  };

  const pie = paso === 'mapeo'
    ? <Boton disabled={mapeo.nombre === undefined || mapeo.clase === undefined || !filas.length || ocupado} onClick={() => void prever()}>{ocupado ? 'Comprovant…' : `Previsualizar ${filas.length} fila(s)`}</Boton>
    : paso === 'previa'
      ? <>
        <Boton variante="secundario" onClick={() => setPaso('mapeo')}>Tornar</Boton>
        <Boton disabled={!importables || ocupado} onClick={() => void importar()}>{ocupado ? 'Sauvant…' : `Importar ${importables}`}</Boton>
      </>
      : undefined;

  return (
    <Modal titulo="Importar alumnes" onCerrar={cerrar} completo pie={pie}>
      {paso === 'fichero' && (
        <div className="space-y-3">
          <p className="text-sm text-suau">Ua fuelha de calcul (.xlsx) o un CSV damb ua fila per alumne: nòm (o nòm e cognòms), grop e, se vòs, cors e activitat. Era prumèra fila pòt èster era capçalera.</p>
          <label className={`flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-linha bg-fons px-4 py-6 text-center hover:border-bosc ${ocupado ? 'opacity-60' : ''}`}>
            <Upload size={24} className="text-bosc" aria-hidden />
            <span className="text-sm font-semibold">{ocupado ? 'Liegent…' : 'Tria eth fichèr'}</span>
            <span className="text-xs text-suau">.xlsx o .csv · màxim {MAX_FILAS_IMPORTACION} files</span>
            <input type="file" className="sr-only" data-testid="fichèr-importacio" accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={e => { void abrir(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {error && <p role="alert" className="rounded-xl bg-error-suau px-3 py-2 text-sm font-semibold text-error">{error}</p>}
        </div>
      )}
      {paso === 'mapeo' && (
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm font-semibold"><FileSpreadsheet size={17} className="shrink-0 text-bosc" aria-hidden /> <span className="min-w-0 truncate">{nombre}</span> <span className="shrink-0 text-suau">· {tabla.length - (cabecera ? 1 : 0)} files</span></p>
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
            <input type="checkbox" className="size-5 accent-[var(--color-bosc)]" checked={cabecera} onChange={e => setCabecera(e.target.checked)} /> Era prumèra fila ei era capçalera
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            {CAMPOS_IMPORTACION.map(c => (
              <Selector key={c.campo} etiqueta={c.t} valor={mapeo[c.campo] === undefined ? '' : String(mapeo[c.campo])}
                onCambio={v => setMapeo(m => { const n = { ...m }; if (v === '') delete n[c.campo]; else n[c.campo] = Number(v); return n; })}
                opciones={[{ v: '', t: c.obligatorio ? '— tria ua colomna —' : '— cap —' }, ...columnas]} />
            ))}
          </div>
          {mapeo.actividad !== undefined && (
            <div className="space-y-2 rounded-2xl border border-linha p-3">
              <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
                <input type="checkbox" className="size-5 accent-[var(--color-bosc)]" checked={inscribir} onChange={e => setInscribir(e.target.checked)} /> Inscriuer tanben ena activitat (tarifa estandard)
              </label>
              {inscribir && <Campo etiqueta="Inscripcions a compdar deth" type="date" value={desde} onChange={e => setDesde(e.target.value)} />}
            </div>
          )}
          {filas.length > 0 && (
            <div>
              <h3 className="rotul-seccio mb-1">Exemple</h3>
              <ul className="divide-y divide-linha rounded-xl border border-linha text-sm">
                {filas.slice(0, 3).map((f, i) => <li key={i} className="px-3 py-2"><b>{f.nombre || '—'}</b> · {f.clase || '—'}{f.nivel ? ` · ${f.nivel}` : ''}{f.actividad ? ` · ${f.actividad}` : ''}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
      {paso === 'previa' && previa && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5" data-testid="resum-importacio">
            <Etiqueta tono="ok">{cuenta('crear')} naus</Etiqueta>
            <Etiqueta tono="info">{cuenta('existent')} ja existissen</Etiqueta>
            {cuenta('repetit') > 0 && <Etiqueta>{cuenta('repetit')} repetits</Etiqueta>}
            {cuenta('error') > 0 && <Etiqueta tono="error">{cuenta('error')} damb errors</Etiqueta>}
          </div>
          <p className="text-xs text-suau">S’importen es naus{inscribirDesde ? ' e es inscripcions' : ''}; es repetits, es qu’existissen (sonque se s’inscriu se cau) e es files damb errors s’ignòren. Se vòs corregir quauquarren, corregís eth fichèr e torna a començar.</p>
          <ul className="divide-y divide-linha rounded-2xl border border-linha" aria-label="Previsualizacion">
            {previa.map(x => (
              <li key={x.n} className="flex min-h-12 items-start gap-3 px-3 py-2">
                <span className="w-7 shrink-0 pt-0.5 text-right text-xs font-bold text-suau">{x.n}</span>
                <span className="min-w-0 flex-1 text-sm">
                  <b className="block leading-snug">{x.nombre || '—'} <span className="font-normal text-suau">· {x.clase || '—'}</span></b>
                  <span className="block text-xs leading-snug text-suau">{x.mensaje}</span>
                </span>
                <Etiqueta tono={TONO[x.estado]}>{TXT[x.estado]}</Etiqueta>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}

/** Primer día del mes que viene (fecha por defecto de las inscripciones importadas). */
export const primerDiaMesSiguiente = (hoy: string) => `${sumarDias(`${hoy.slice(0, 7)}-28`, 4).slice(0, 7)}-01`;
