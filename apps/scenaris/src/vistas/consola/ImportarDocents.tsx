import { pl } from '@garona/reglas-escenarios';
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ClipboardCopy, Download, FileSpreadsheet } from 'lucide-react';
import {
  CAMPOS_IMPORTACION_DOCENTES, entradasDocentesConMapeo, MAX_FILAS_IMPORTACION_DOCENTES, mapeoDocentesSinCabecera, pareceCabeceraDocentes, parsearCsv,
  resumenPreviaDocentes, sugerirMapeoDocentes, type FilaPreviaDocente, type MapeoDocentes,
} from '@garona/reglas-escenarios';
import { useDatos } from '../../datos';
import { fuente } from '../../fuente';
import { mensajeError, type DocenteCreado } from '../../fuente/tipos';
import { Boton, Etiqueta, Modal, Selector } from '../../ui';
import { leerFichero, MAX_BYTES, TONO, TXT } from './Alumnat';
import { ROLES } from './Professorat';

/*
 * Consòla › Professorat › «Importar» (solo la administración): como la importación del alumnado (fichero
 * .xlsx/.csv o filas pegadas → columnas detectadas → vista previa del servidor → «Importar N»). Después, un
 * código de activación por cuenta nueva (una petición por cuenta, como «Còdi d’accès»), que se enseña UNA sola
 * vez con «Copiar» y «Descargar CSV» (generado aquí, en el navegador: el servidor solo guarda su hash).
 */

interface Codigo { nom: string; usuari: string; rol: string; codi: string | null; caduca: string | null }

/** «dd/mm/aaaa hh:mm» (hora local del dispositivo). */
const fechaHora = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const celdaCsv = (t: string) => (/[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t);

export function HojaImportarDocentes({ cerrar, alCambiar }: { cerrar: () => void; alCambiar: () => Promise<void> }) {
  const { avisar } = useDatos();
  const [texto, setTexto] = useState('');
  const [tabla, setTabla] = useState<string[][] | null>(null);
  const [cabecera, setCabecera] = useState(true);
  const [mapeo, setMapeo] = useState<MapeoDocentes>({});
  const [previa, setPrevia] = useState<FilaPreviaDocente[] | null>(null);
  const [soloProblemas, setSoloProblemas] = useState(false);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [codigos, setCodigos] = useState<Codigo[] | null>(null);

  const preparar = (t: string[][], nombre = '') => {
    if (t.length < 1) throw new Error('Non i a cap de fila.');
    if (t.length > MAX_FILAS_IMPORTACION_DOCENTES + 1) throw new Error(`Massa files (maxim ${MAX_FILAS_IMPORTACION_DOCENTES}). Dividís eth fichèr.`);
    const cab = pareceCabeceraDocentes(t[0]);
    setCabecera(cab);
    setMapeo(cab ? sugerirMapeoDocentes(t[0]) : mapeoDocentesSinCabecera(t[0].length));
    setTabla(t);
    if (nombre) avisar('ok', `${nombre}: ${pl(t.length - (cab ? 1 : 0), 'fila', 'files')}.`);
  };
  const desdeTexto = () => {
    setError('');
    try { preparar(parsearCsv(texto)); } catch (e) { setError(e instanceof Error ? e.message : 'Non se pòt léger.'); }
  };
  const desdeFichero = async (f: File | undefined) => {
    if (!f) return;
    setError('');
    if (f.size > MAX_BYTES) return setError('Eth fichèr ei massa gran (maxim 5 MB).');
    setOcupado(true);
    try { preparar(await leerFichero(f), f.name); } catch (e) { setError(e instanceof Error ? e.message : 'Non s’a podut léger eth fichèr.'); }
    setOcupado(false);
  };
  const datos = useMemo(() => (tabla ? (cabecera ? tabla.slice(1) : tabla) : []), [tabla, cabecera]);
  const entradas = useMemo(() => entradasDocentesConMapeo(datos, mapeo), [datos, mapeo]);
  const listo = mapeo.nombre !== undefined && entradas.length > 0;
  useEffect(() => {
    if (!tabla || !listo || codigos) { setPrevia(null); return; }
    let vigente = true;
    setOcupado(true);
    fuente.importarDocentes(entradas, false).then(r => { if (vigente) setPrevia(r.files); }).catch(e => { if (vigente) setError(mensajeError(e)); })
      .finally(() => { if (vigente) setOcupado(false); });
    return () => { vigente = false; };
  }, [tabla, listo, entradas, codigos]);
  const res = previa ? resumenPreviaDocentes(previa) : null;
  const conAvisos = previa?.filter(f => f.estado === 'crear' && f.avisos.length).length ?? 0;

  const importar = async () => {
    setOcupado(true); setError('');
    let creats: DocenteCreado[];
    try {
      creats = (await fuente.importarDocentes(entradas, true)).creats;
    } catch (e) { setError(mensajeError(e)); setOcupado(false); return; }
    // Un código por cuenta (una petición cada uno: un solo PBKDF2 por petición en el servidor).
    const lista: Codigo[] = [];
    for (const d of creats) {
      try {
        const c = await fuente.codigo(d.id);
        lista.push({ nom: d.nom, usuari: d.usuari, rol: d.rol, codi: c.codi, caduca: c.caduca });
      } catch {
        lista.push({ nom: d.nom, usuari: d.usuari, rol: d.rol, codi: null, caduca: null });
      }
    }
    setCodigos(lista);
    setOcupado(false);
    await alCambiar();
  };

  if (codigos) return <ResultadoCodigos codigos={codigos} cerrar={cerrar} />;

  const columnas = tabla ? Math.max(...tabla.slice(0, 20).map(f => f.length)) : 0;
  const nomCol = (i: number) => (cabecera && tabla?.[0][i] ? tabla[0][i] : `Colomna ${i + 1}`) + (datos[0]?.[i] ? ` · p. ex. «${datos[0][i].slice(0, 18)}»` : '');
  const visibles = previa?.filter(f => !soloProblemas || f.estado !== 'crear' || f.avisos.length) ?? [];

  return (
    <Modal titulo="Importar professorat" onCerrar={cerrar}>
      {!tabla ? (
        <div className="space-y-3">
          <p className="text-sm text-suau">
            Ua fila per docent: <b>nòm</b>, <b>cognòms</b> e, se vos, <b>usatgèr</b>, <b>ròtle</b> (mèstre, direccion o administracion; vuet = mèstre),
            {' '}<b>tutoria</b> (p. ex. «4au A») e <b>scenaris</b> deth quau ei responsable, damb era etapa («Codina (Cicle superior); Teatre (Infantila)»).
            Usatgèr vuet: se’n prepause un. Es compdes qu’existissen non se cambien.
          </p>
          <label className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-3xl border-2 border-dashed border-linha bg-fons/60 p-4 text-center hover:border-blau/40">
            <FileSpreadsheet className="text-blau" aria-hidden />
            <span className="font-extrabold text-blau">Triar un fichèr Excel o CSV</span>
            <span className="text-xs text-suau">.xlsx o .csv · maxim {MAX_FILAS_IMPORTACION_DOCENTES} files</span>
            <input type="file" className="sr-only" data-testid="fichèr-importacio-docents" accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={e => void desdeFichero(e.target.files?.[0])} />
          </label>
          <p className="text-center text-xs font-bold text-suau">o pega es files (copiades d’un full de calcul)</p>
          <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={5} aria-label="Files entà importar"
            placeholder={'Nòm;Cognòms;Usatgèr;Ròtle;Tutoria;Scenaris\nAura;Sèrra Pont;;mèstra;4au A;Codina (Cicle superior)\nPèir;Tuca;pere.tuca;direccion;;'}
            className="w-full rounded-2xl border-2 border-linha bg-superficie p-3 font-mono text-sm outline-none focus:border-blau/60" />
          {error && <p role="alert" className="text-sm font-bold text-error">{error}</p>}
          <Boton className="w-full" disabled={!texto.trim() || ocupado} onClick={desdeTexto}>Veir era vista prèvia</Boton>
        </div>
      ) : (
        <div className="space-y-3">
          <details className="rounded-2xl border-2 border-linha bg-fons/50 px-3" open={!listo}>
            <summary className="cursor-pointer py-2.5 text-sm font-extrabold">Colomnes {listo ? '· revisar' : '· cau triar eth nòm'}</summary>
            <label className="mt-2 flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" className="size-5 accent-[var(--color-blau)]" checked={cabecera} onChange={e => setCabecera(e.target.checked)} /> Era prumèra fila ei era capçalera
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              {CAMPOS_IMPORTACION_DOCENTES.map(c => (
                <Selector key={c.campo} etiqueta={c.t + (c.obligatorio ? ' *' : '')} valor={mapeo[c.campo] === undefined ? '' : String(mapeo[c.campo])}
                  onCambio={v => setMapeo(m => { const n = { ...m }; if (v === '') delete n[c.campo]; else n[c.campo] = Number(v); return n; })}
                  opciones={[{ v: '', t: c.obligatorio ? '— tria —' : '— cap —' }, ...Array.from({ length: columnas }, (_, i) => ({ v: String(i), t: nomCol(i) }))]} />
              ))}
            </div>
            <div className="h-3" />
          </details>
          {res && (
            <div className="flex flex-wrap gap-1.5" aria-label="Resum dera vista prèvia" data-testid="resum-importacio-docents">
              <Etiqueta tono="ok">{res.crear} naui</Etiqueta>
              {res.existent > 0 && <Etiqueta tono="info">{res.existent} ja existissen</Etiqueta>}
              {res.repetit > 0 && <Etiqueta>{res.repetit} repetits</Etiqueta>}
              {res.error > 0 && <Etiqueta tono="error">{res.error} damb error</Etiqueta>}
              {conAvisos > 0 && <Etiqueta tono="avis">{conAvisos} damb avís</Etiqueta>}
            </div>
          )}
          {res && res.error + res.repetit + res.existent + conAvisos > 0 && (
            <label className="flex min-h-9 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" className="size-5 accent-[var(--color-blau)]" checked={soloProblemas} onChange={e => setSoloProblemas(e.target.checked)} /> Mostrar sonque es problèmes
            </label>
          )}
          {ocupado && !previa && <p className="text-sm text-suau" role="status">Preparant era vista prèvia…</p>}
          {previa && (
            <ul className="max-h-[42dvh] divide-y-2 divide-linha overflow-y-auto rounded-2xl border-2 border-linha" aria-label="Vista prèvia">
              {visibles.map(f => (
                <li key={f.n} className={`flex items-start gap-2 px-3 py-2 text-sm ${f.estado === 'error' ? 'bg-error-suau/50' : ''}`}>
                  <span className="w-6 shrink-0 pt-0.5 text-right font-mono text-xs text-suau">{f.n}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-extrabold">{f.nombre || '—'}</span>
                    <span className="block truncate text-xs text-suau">
                      {f.usuario ? <code className={f.usuarioSugerido ? '' : 'font-bold text-tinta'}>{f.usuario}</code> : '—'} · {ROLES[f.rol]}
                    </span>
                    {f.estado === 'crear' && (f.tutorias.length > 0 || f.responsabilidades.length > 0) && (
                      <span className="block text-xs font-semibold text-info">
                        {[...f.tutorias.map(t => `tutor de ${t.clase}`), ...f.responsabilidades.map(x => `${x.escenario} (${x.etapa})`)].join(' · ')}
                      </span>
                    )}
                    {f.mensaje && <span className={`block text-xs font-semibold ${f.estado === 'error' ? 'text-error' : 'text-suau'}`}>{f.mensaje}</span>}
                    {f.estado === 'crear' && f.avisos.map(a => <span key={a} className="block text-xs font-semibold text-avis">{a}</span>)}
                  </span>
                  <Etiqueta tono={TONO[f.estado]}>{TXT[f.estado]}</Etiqueta>
                </li>
              ))}
            </ul>
          )}
          {error && <p role="alert" className="text-sm font-bold text-error">{error}</p>}
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Boton variante="secundario" onClick={() => { setTabla(null); setPrevia(null); setError(''); }}>Tornar</Boton>
            <Boton variante="accio" disabled={ocupado || !res?.crear} onClick={() => void importar()}>
              {ocupado && previa ? 'Important…' : `Importar ${res?.crear ?? 0} ${res?.crear === 1 ? 'docent' : 'docents'}`}
            </Boton>
          </div>
          {res && res.crear > 0 && (
            <p className="text-xs text-suau">Es files damb error, repetides o que ja existissen se sauten. Cada compde nau recep un còdi d’activacion d’un solet usatge, que veiràs ara madeish.</p>
          )}
        </div>
      )}
    </Modal>
  );
}

/** Resultado: los códigos, una sola vez, con «Copiar» y «Descargar CSV». Cerrar sin guardarlos pide confirmación. */
function ResultadoCodigos({ codigos, cerrar }: { codigos: Codigo[]; cerrar: () => void }) {
  const { avisar } = useDatos();
  const [guardados, setGuardados] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const con = codigos.filter(c => c.codi);
  const sin = codigos.filter(c => !c.codi);
  const caduca = con.map(c => c.caduca!).sort()[0];
  const copiar = async () => {
    const t = con.map(c => `${c.nom}\t${c.usuari}\t${c.codi}`).join('\n');
    try {
      await navigator.clipboard.writeText(t);
      setGuardados(true);
      avisar('ok', `${pl(con.length, 'còdi copiat', 'còdis copiadi')}.`);
    } catch { avisar('error', 'Non s’an podut copiar: descarga eth CSV.'); }
  };
  const descargar = () => {
    const filas = [['nom', 'usuari', 'rotle', 'codi', 'caduca'], ...con.map(c => [c.nom, c.usuari, c.rol, c.codi!, c.caduca ? fechaHora(c.caduca) : ''])];
    const csv = `﻿${filas.map(f => f.map(celdaCsv).join(';')).join('\r\n')}\r\n`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `codis-professorat-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setGuardados(true);
  };
  const intentarCerrar = () => (guardados || !con.length ? cerrar() : setConfirmar(true));
  return (
    <Modal titulo="Còdis d’accès" onCerrar={intentarCerrar}>
      <div className="space-y-3">
        <p className="flex gap-2 rounded-2xl bg-avis-suau p-3 text-sm font-semibold text-avis" role="note" data-testid="avis-codis">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            {codigos.length} {codigos.length === 1 ? 'compde creat' : 'compdes creadi'}. <b>Es còdis se mostren sonque ara</b>: copia-les o descarga-les abans de barrar.
            {caduca && <> Cadufen en 72 h (eth {fechaHora(caduca)}) e son d’un solet usatge: damb eth sòn usatgèr e eth còdi, cada docent entre en «Prumèr accès» e trie un PIN.</>}
          </span>
        </p>
        <ul className="divide-y-2 divide-linha overflow-hidden rounded-2xl border-2 border-linha" aria-label="Còdis d’accès" data-testid="codis-importacio">
          {con.map(c => (
            <li key={c.usuari} className="flex items-center gap-3 px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-extrabold">{c.nom}</span>
                <code className="block truncate text-xs text-suau">{c.usuari}</code>
              </span>
              <span className="shrink-0 rounded-xl bg-sorelh-suau px-2.5 py-1 font-mono text-lg font-black tracking-[.15em]">{c.codi}</span>
            </li>
          ))}
        </ul>
        {sin.length > 0 && (
          <p role="alert" className="rounded-2xl bg-error-suau p-3 text-sm font-bold text-error">
            Sense còdi (torna-i a ensajar dès era sua fiha, «Còdi d’accès»): {sin.map(c => c.usuari).join(', ')}.
          </p>
        )}
        {con.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            <Boton variante="secundario" onClick={() => void copiar()}><ClipboardCopy size={16} /> Copiar</Boton>
            <Boton variante="secundario" onClick={descargar}><Download size={16} /> Descargar CSV</Boton>
          </div>
        )}
        {confirmar ? (
          <div className="space-y-2 rounded-2xl border-2 border-error/30 p-3" role="group" aria-label="Barrar sense guardar">
            <p className="text-sm font-semibold">Non as copiat ni descargat es còdis. Se barres, non se tornaràn a mostrar (cauderà generar-ne de naui un per un).</p>
            <div className="grid grid-cols-2 gap-2">
              <Boton variante="secundario" onClick={() => setConfirmar(false)}>Tornar</Boton>
              <Boton variante="peligro" onClick={cerrar}>Barrar ath madeish</Boton>
            </div>
          </div>
        ) : <Boton className="w-full" onClick={intentarCerrar}>{guardados || !con.length ? 'Acabat' : 'Barrar'}</Boton>}
      </div>
    </Modal>
  );
}
