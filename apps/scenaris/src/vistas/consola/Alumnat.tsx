import { pl } from '@garona/reglas-escenarios';
import { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, FileUp, RefreshCw, Trash2, Undo2, UserMinus, UserPlus, Users } from 'lucide-react';
import {
  anyoNacimiento, CAMPOS_IMPORTACION, clase as claseDe, entradasConMapeo, guardarAlumno, MAX_FILAS_IMPORTACION, pareceCabecera, partesNombre, parsearCsv,
  resumenPrevia, resumenUsuarios, sugerirMapeo, sugerirUsuario, textoCelda, usuariosOcupados,
  type Alumno, type EstadoFilaImportacion, type FilaPrevista, type Mapeo,
} from '@garona/reglas-escenarios';
import { useDatos } from '../../datos';
import { fuente } from '../../fuente';
import { mensajeError } from '../../fuente/tipos';
import { Avatar, Boton, Buscador, Campo, Etiqueta, Modal, Segmentado, Selector, Vacio, type Tono } from '../../ui';
import { CabeceraConsola } from './Consola';

/*
 * Consòla › Alumnat: buscar, filtrar por clase, alta, cambios (también de clase) y baja en una hoja inferior;
 * importación desde Excel (.xlsx) o CSV (fichero o pegado) con vista previa de errores y repetidos antes de
 * guardar. El usuario escolar se propone solo («a.serra2017») y se puede cambiar; el servidor lo vuelve a
 * comprobar contra toda la base.
 */

const norm = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function VistaConsolaAlumnat() {
  const { estado } = useDatos();
  const [q, setQ] = useState('');
  const [claseF, setClaseF] = useState('toti');
  const [vista, setVista] = useState<'actius' | 'baixes'>('actius');
  const [hoja, setHoja] = useState<{ alumno: Alumno | null } | null>(null);
  const [importar, setImportar] = useState(false);
  const [eliminar, setEliminar] = useState<Alumno[] | null>(null);
  const bajas = estado.bajas ?? [];
  const base = vista === 'actius' ? estado.alumnos : bajas;
  const lista = base.filter(a => (claseF === 'toti' || a.claseId === claseF) && (!q.trim() || norm(`${a.nombre} ${a.usuario ?? ''}`).includes(norm(q.trim()))));
  const nombreClase = (id: string) => claseDe(estado, id)?.nombre ?? '—';
  return (
    <div className="space-y-3">
      <CabeceraConsola titulo="Alumnat" icono={<Users />} subtitulo={`${pl(estado.alumnos.length, 'alumne', 'alumnes')} · ${estado.curso.nombre}`} />
      <div className="grid grid-cols-2 gap-2">
        <Boton variante="accio" onClick={() => setHoja({ alumno: null })}><UserPlus size={18} /> Nau alumne</Boton>
        <Boton variante="secundario" onClick={() => setImportar(true)}><FileUp size={18} /> Importar</Boton>
      </div>
      <Buscador valor={q} onCambio={setQ} placeholder="Cercar nòm o usatgèr…" />
      <div className="grid grid-cols-[1fr_auto] items-end gap-2">
        <Selector etiqueta="Classa" valor={claseF} onCambio={setClaseF}
          opciones={[{ v: 'toti', t: 'Totes es classes' }, ...estado.clases.map(c => ({ v: c.id, t: `${c.nombre} (${base.filter(a => a.claseId === c.id).length})` }))]} />
        <Segmentado etiqueta="Alumnat actiu o de baixa" valor={vista} onCambio={setVista} className="min-w-44"
          opciones={[{ v: 'actius', t: 'Actius' }, { v: 'baixes', t: <>Baixes{bajas.length ? <span className="text-xs">({bajas.length})</span> : null}</> }]} />
      </div>
      <div className="flex min-h-11 items-center justify-between gap-2 px-1">
        <p className="text-xs font-bold text-suau" aria-live="polite">{lista.length} {lista.length === 1 ? 'alumne' : 'alumnes'}</p>
        {vista === 'baixes' && lista.length > 1 && (
          <Boton variante="secundario" className="text-error" onClick={() => setEliminar(lista)}><Trash2 size={16} /> Eliminar es {lista.length}…</Boton>
        )}
      </div>
      {!lista.length ? <Vacio>{vista === 'baixes' ? 'Cap d’alumne de baixa.' : 'Cap d’alumne damb aguest filtre.'}</Vacio> : (
        <ul className="divide-y-2 divide-linha overflow-hidden rounded-3xl border-2 border-linha bg-superficie" aria-label="Alumnat">
          {lista.map(a => (
            <li key={a.id}>
              <button type="button" onClick={() => setHoja({ alumno: a })} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-fons/60">
                <Avatar nombre={a.nombre} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-extrabold">{a.nombre}</span>
                  <span className="block truncate text-xs font-semibold text-suau">{nombreClase(a.claseId)} · {a.usuario ? <code>{a.usuario}</code> : 'sense usatgèr'}</span>
                </span>
                {vista === 'baixes' && <Etiqueta>Baixa</Etiqueta>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {hoja && <HojaAlumno alumno={hoja.alumno} baja={vista === 'baixes'} cerrar={() => setHoja(null)} eliminar={a => { setHoja(null); setEliminar([a]); }} />}
      {eliminar && <ConfirmarEliminar alumnos={eliminar} cerrar={() => setEliminar(null)} />}
      {importar && <HojaImportar cerrar={() => setImportar(false)} />}
    </div>
  );
}

/** Alta o cambio de un alumno (hoja inferior). */
function HojaAlumno({ alumno, baja, cerrar, eliminar }: { alumno: Alumno | null; baja: boolean; cerrar: () => void; eliminar: (a: Alumno) => void }) {
  const { estado, yo, ejecutar, avisar } = useDatos();
  const partes = alumno ? partesNombre(alumno) : { nombrePila: '', apellidos: '' };
  const [d, setD] = useState({ ...partes, claseId: alumno?.claseId ?? estado.clases.find(c => c.nivel === '4au')?.id ?? estado.clases[0]?.id ?? '', usuario: alumno?.usuario ?? '' });
  const [tocado, setTocado] = useState(!!alumno?.usuario);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const cl = claseDe(estado, d.claseId);
  const sugerido = useMemo(() => {
    const ocup = usuariosOcupados(estado, alumno?.id);
    return sugerirUsuario(d.nombrePila, d.apellidos, cl ? anyoNacimiento(cl.nivel, estado.curso.nombre) : null, u => ocup.has(u));
  }, [estado, alumno?.id, d.nombrePila, d.apellidos, cl]);
  // Alta: el usuario sigue al nombre hasta que se escribe a mano.
  const usuario = tocado ? d.usuario : sugerido;
  const cambiaClase = !!alumno && alumno.claseId !== d.claseId;
  const guardar = async () => {
    const datos = { ...d, usuario };
    const prueba = guardarAlumno(estado, yo, alumno?.id ?? null, datos, 'previa', '');
    if (!prueba.ok) return setError(prueba.mensaje);
    setEnviando(true);
    const r = await ejecutar({ t: 'alumno', id: alumno?.id ?? null, datos }, { silencio: true });
    setEnviando(false);
    if (!r.ok) return setError(r.mensaje);
    avisar('ok', alumno ? (cambiaClase ? `${prueba.alumno.nombre}: ara en ${cl?.nombre}.` : 'Cambis sauvadi.') : `${prueba.alumno.nombre} creat · ${usuario}`);
    cerrar();
  };
  const alternarBaja = async () => {
    if (!alumno) return;
    const r = await ejecutar({ t: 'bajaAlumno', id: alumno.id, activo: baja });
    if (r.ok) { avisar('ok', baja ? `${alumno.nombre} torne a èster actiu.` : `${alumno.nombre} de baixa. Lo pòs tornar a dar d’alta des de «Baixes».`); cerrar(); }
  };
  return (
    <Modal titulo={alumno ? alumno.nombre : 'Nau alumne'} onCerrar={cerrar}>
      <form className="space-y-3" onSubmit={e => { e.preventDefault(); void guardar(); }}>
        <div className="grid grid-cols-2 gap-2">
          <Campo etiqueta="Nòm" value={d.nombrePila} autoComplete="off" onChange={e => { setD({ ...d, nombrePila: e.target.value }); setError(''); }} />
          <Campo etiqueta="Cognòms" value={d.apellidos} autoComplete="off" onChange={e => { setD({ ...d, apellidos: e.target.value }); setError(''); }} />
        </div>
        <Selector etiqueta="Classa" valor={d.claseId} onCambio={v => { setD({ ...d, claseId: v }); setError(''); }} opciones={estado.clases.map(c => ({ v: c.id, t: c.nombre }))} />
        {cambiaClase && <p className="rounded-2xl bg-info-suau p-3 text-xs font-semibold text-info">Cambi de classa: es eleccions ja hètes guarden era classa d’alavetz (eth cupo se comptèc atau).</p>}
        <div>
          <div className="flex items-end gap-2">
            <Campo className="flex-1" etiqueta="Usatgèr escolar (corrèu, abans de @)" value={usuario} autoCapitalize="none" spellCheck={false} autoComplete="off"
              onChange={e => { setTocado(true); setD({ ...d, usuario: e.target.value }); setError(''); }} />
            <Boton variante="secundario" className="min-h-12" aria-label="Prepausar usatgèr" title="Prepausar usatgèr" disabled={!sugerido}
              onClick={() => { setTocado(false); setError(''); }}><RefreshCw size={16} /></Boton>
          </div>
          <p className="mt-1 text-xs text-suau">{!tocado && sugerido ? 'Prepausat a compdar deth nòm, eth prumèr cognòm e er an de naishença deth nivèu. Ei unic.' : 'Damb eth que l’alumne entre ena web d’eleccion.'}</p>
        </div>
        {error && <p role="alert" className="rounded-2xl bg-error-suau p-3 text-sm font-bold text-error">{error}</p>}
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-between">
          {alumno ? (
            <Boton variante="secundario" className={baja ? '' : 'text-error'} onClick={() => void alternarBaja()}>
              {baja ? <><Undo2 size={16} /> Tornar a dar d’alta</> : <><UserMinus size={16} /> Dar de baixa</>}
            </Boton>
          ) : <span />}
          <Boton type="submit" variante="accio" disabled={enviando || !d.nombrePila.trim() || !usuario.trim()}>{alumno ? 'Sauvar' : 'Crear alumne'}</Boton>
        </div>
        {alumno && baja && (
          <div className="mt-2 border-t-2 border-linha pt-3">
            <Boton variante="secundario" className="w-full text-error" onClick={() => eliminar(alumno)}><Trash2 size={16} /> Eliminar definitivament…</Boton>
            <p className="mt-1 text-xs text-suau">Eliminar er alumne e totes es sues donades. Non se pòt desfèr.</p>
          </div>
        )}
      </form>
    </Modal>
  );
}

/**
 * Eliminar DEFINITIVAMENTE alumnos de baja con todos sus datos. Confirmación fuerte: explica qué se borra y pide
 * escribir el nombre del alumno (o «ELIMINAR» si son varios) antes de activar el botón. El servidor lo repite todo.
 */
function ConfirmarEliminar({ alumnos, cerrar }: { alumnos: Alumno[]; cerrar: () => void }) {
  const { estado, ejecutar, avisar } = useDatos();
  const [escrito, setEscrito] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const uno = alumnos.length === 1 ? alumnos[0] : null;
  const clave = uno ? uno.nombre : 'ELIMINAR';
  const coincide = norm(escrito.trim()).replace(/\s+/g, ' ') === norm(clave).replace(/\s+/g, ' ');
  const confirmar = async () => {
    if (!coincide) return;
    setEnviando(true);
    const r = await ejecutar({ t: 'eliminarAlumnos', ids: alumnos.map(a => a.id) }, { silencio: true });
    setEnviando(false);
    if (!r.ok) return setError(r.mensaje);
    avisar('ok', uno ? `${uno.nombre} eliminat definitivament.` : `${alumnos.length} alumnes eliminadi definitivament.`);
    cerrar();
  };
  return (
    <Modal titulo={uno ? `Eliminar definitivament ${uno.nombre}?` : `Eliminar definitivament ${alumnos.length} alumnes?`} onCerrar={cerrar}>
      <form className="space-y-3 text-sm" onSubmit={e => { e.preventDefault(); void confirmar(); }}>
        <p className="rounded-2xl bg-error-suau p-3 font-bold text-error">
          {uno ? 'S’eliminarà er alumne' : 'S’eliminaràn aguesti alumnes'} e <strong>totes es sues donades</strong>: eleccions, avaloracions damb es nòtes,
          tèxtes, informes, ajustaments e matricules. <strong>Non se pòt desfèr.</strong>
        </p>
        {!uno && (
          <ul className="max-h-40 list-disc overflow-y-auto pl-5 font-semibold">
            {alumnos.map(a => <li key={a.id}>{a.nombre} <span className="text-suau">· {claseDe(estado, a.claseId)?.nombre ?? '—'}</span></li>)}
          </ul>
        )}
        <p className="text-xs text-suau">Se vòs conservar es sues donades, deisha-lo de baixa. En registre quedarà qu’as eliminat {uno ? 'er alumne' : 'es alumnes'}.</p>
        <Campo etiqueta={uno ? 'Entà confirmar, escriu eth nòm der alumne' : 'Entà confirmar, escriu ELIMINAR'} placeholder={clave} value={escrito}
          autoComplete="off" spellCheck={false} onChange={e => { setEscrito(e.target.value); setError(''); }} />
        {error && <p role="alert" className="rounded-2xl bg-error-suau p-3 text-sm font-bold text-error">{error}</p>}
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Boton variante="secundario" onClick={cerrar}>Anullar</Boton>
          <Boton type="submit" variante="peligro" disabled={!coincide || enviando}><Trash2 size={16} /> {enviando ? 'Eliminant…' : 'Eliminar definitivament'}</Boton>
        </div>
      </form>
    </Modal>
  );
}

/* ---------------------------------------------------------------- Importación */

export const MAX_BYTES = 5_000_000;
export const TONO: Record<EstadoFilaImportacion, Tono> = { crear: 'ok', existent: 'info', repetit: 'neutro', error: 'error' };
export const TXT: Record<EstadoFilaImportacion, string> = { crear: 'Nau', existent: 'Ja existís', repetit: 'Repetit', error: 'Error' };

export async function leerFichero(f: File): Promise<string[][]> {
  const nombre = f.name.toLowerCase();
  if (nombre.endsWith('.csv') || nombre.endsWith('.txt') || f.type === 'text/csv') return parsearCsv(await f.text());
  if (nombre.endsWith('.xlsx')) {
    const { readSheet } = await import('read-excel-file/browser');
    return (await readSheet(f)).map(fila => fila.map(textoCelda)).filter(fila => fila.some(Boolean));
  }
  throw new Error('Formats acceptadi: .xlsx o .csv (es .xls ancians, sauva-les coma .xlsx).');
}

/** Importar alumnado: pegar o subir → vista previa (con las columnas a mano si hace falta) → «Importar N». */
function HojaImportar({ cerrar }: { cerrar: () => void }) {
  const { avisar, recargar } = useDatos();
  const [texto, setTexto] = useState('');
  const [tabla, setTabla] = useState<string[][] | null>(null);
  const [cabecera, setCabecera] = useState(true);
  const [mapeo, setMapeo] = useState<Mapeo>({});
  const [previa, setPrevia] = useState<FilaPrevista[] | null>(null);
  const [soloErrores, setSoloErrores] = useState(false);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const preparar = (t: string[][], nombre = '') => {
    if (t.length < 1) throw new Error('Non i a cap de fila.');
    if (t.length > MAX_FILAS_IMPORTACION + 1) throw new Error(`Massa files (maxim ${MAX_FILAS_IMPORTACION}). Dividís eth fichèr.`);
    const cab = pareceCabecera(t[0]);
    setCabecera(cab);
    const m = cab ? sugerirMapeo(t[0]) : {};
    // Sin cabecera: nombre, apellidos, clase y usuario, en ese orden (lo que dice el ejemplo).
    setMapeo(cab ? m : { nombre: 0, ...(t[0].length > 2 ? { apellidos: 1, clase: 2 } : { clase: 1 }), ...(t[0].length > 3 ? { usuario: 3 } : {}) });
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
  const entradas = useMemo(() => entradasConMapeo(datos, mapeo), [datos, mapeo]);
  const listo = mapeo.nombre !== undefined && mapeo.clase !== undefined && entradas.length > 0;
  // Vista previa (en la app real, del servidor: conoce todos los usuarios escolares).
  useEffect(() => {
    if (!tabla || !listo) { setPrevia(null); return; }
    let vigente = true;
    setOcupado(true);
    fuente.importarAlumnos(entradas, false).then(r => { if (vigente) setPrevia(r.files); }).catch(e => { if (vigente) setError(mensajeError(e)); })
      .finally(() => { if (vigente) setOcupado(false); });
    return () => { vigente = false; };
  }, [tabla, listo, entradas]);
  const res = previa ? resumenPrevia(previa) : null;
  const us = previa ? resumenUsuarios(previa) : null;
  const importar = async () => {
    setOcupado(true);
    try {
      const r = await fuente.importarAlumnos(entradas, true);
      avisar('ok', `${pl(r.creats, 'alumne importat', 'alumnes importadi')}.`);
      await recargar();
      cerrar();
    } catch (e) { setError(mensajeError(e)); }
    setOcupado(false);
  };
  const columnas = tabla ? Math.max(...tabla.slice(0, 20).map(f => f.length)) : 0;
  const nomCol = (i: number) => (cabecera && tabla?.[0][i] ? tabla[0][i] : `Colomna ${i + 1}`) + (datos[0]?.[i] ? ` · p. ex. «${datos[0][i].slice(0, 18)}»` : '');

  return (
    <Modal titulo="Importar alumnat" onCerrar={cerrar}>
      {!tabla ? (
        <div className="space-y-3">
          <p className="text-sm text-suau">Ua fila per alumne: <b>nòm</b>, <b>cognòms</b>, <b>classa</b> (p. ex. «4au A» o «4A») e <b>usatgèr</b> escolar. Se se coneish era capçalera («Usuari», «Nom d’usuari», «Username», «Correu»…), es colomnes se trien soletes. Cèla d’usatgèr vueta: se’n prepause un.</p>
          <label className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-3xl border-2 border-dashed border-linha bg-fons/60 p-4 text-center hover:border-blau/40">
            <FileSpreadsheet className="text-blau" aria-hidden />
            <span className="font-extrabold text-blau">Triar un fichèr Excel o CSV</span>
            <span className="text-xs text-suau">.xlsx o .csv · maxim {MAX_FILAS_IMPORTACION} files</span>
            <input type="file" className="sr-only" data-testid="fichèr-importacio" accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={e => void desdeFichero(e.target.files?.[0])} />
          </label>
          <p className="text-center text-xs font-bold text-suau">o pega es files (copiades d’un full de calcul)</p>
          <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={5} aria-label="Files entà importar"
            placeholder={'Nòm;Cognòms;Classa;Usatgèr\nNora;Pradèr Lana;4au A;\nPau;Tuca Sola;4B;p.tuca2017'}
            className="w-full rounded-2xl border-2 border-linha bg-superficie p-3 font-mono text-sm outline-none focus:border-blau/60" />
          {error && <p role="alert" className="text-sm font-bold text-error">{error}</p>}
          <Boton className="w-full" disabled={!texto.trim() || ocupado} onClick={desdeTexto}>Veir era vista prèvia</Boton>
        </div>
      ) : (
        <div className="space-y-3">
          <details className="rounded-2xl border-2 border-linha bg-fons/50 px-3" open={!listo}>
            <summary className="cursor-pointer py-2.5 text-sm font-extrabold">Colomnes {listo ? '· revisar' : '· cau triar nòm e classa'}</summary>
            <label className="mt-2 flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" className="size-5 accent-[var(--color-blau)]" checked={cabecera} onChange={e => setCabecera(e.target.checked)} /> Era prumèra fila ei era capçalera
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              {CAMPOS_IMPORTACION.map(c => (
                <Selector key={c.campo} etiqueta={c.t + (c.obligatorio ? ' *' : '')} valor={mapeo[c.campo] === undefined ? '' : String(mapeo[c.campo])}
                  onCambio={v => setMapeo(m => { const n = { ...m }; if (v === '') delete n[c.campo]; else n[c.campo] = Number(v); return n; })}
                  opciones={[{ v: '', t: c.obligatorio ? '— tria —' : '— cap —' }, ...Array.from({ length: columnas }, (_, i) => ({ v: String(i), t: nomCol(i) }))]} />
              ))}
            </div>
            <div className="h-3" />
          </details>
          {res && (
            <div className="flex flex-wrap gap-1.5" aria-label="Resum dera vista prèvia" data-testid="resum-importacio">
              <Etiqueta tono="ok">{res.crear} naui</Etiqueta>
              {res.existent > 0 && <Etiqueta tono="info">{res.existent} ja existissen</Etiqueta>}
              {res.repetit > 0 && <Etiqueta>{res.repetit} repetits</Etiqueta>}
              {res.error > 0 && <Etiqueta tono="error">{res.error} damb error</Etiqueta>}
            </div>
          )}
          {us && res && res.crear > 0 && (
            <p className="px-1 text-xs font-semibold text-suau" data-testid="resum-usatgers">
              {mapeo.usuario === undefined
                ? 'Sense colomna d’usatgèr: se prepause un entà cada alumne.'
                : `Usatgèrs: ${us.fichero} deth fichèr${us.sugeridos ? ` · ${us.sugeridos} prepausats (cèla vueta)` : ''}.`}
            </p>
          )}
          {res && res.error > 0 && (
            <label className="flex min-h-9 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" className="size-5 accent-[var(--color-blau)]" checked={soloErrores} onChange={e => setSoloErrores(e.target.checked)} /> Mostrar sonque es errors
            </label>
          )}
          {ocupado && !previa && <p className="text-sm text-suau" role="status">Preparant era vista prèvia…</p>}
          {previa && (
            <ul className="max-h-[42dvh] divide-y-2 divide-linha overflow-y-auto rounded-2xl border-2 border-linha" aria-label="Vista prèvia">
              {previa.filter(f => !soloErrores || f.estado === 'error').map(f => (
                <li key={f.n} className={`flex items-start gap-2 px-3 py-2 text-sm ${f.estado === 'error' ? 'bg-error-suau/50' : ''}`}>
                  <span className="w-6 shrink-0 pt-0.5 text-right font-mono text-xs text-suau">{f.n}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-extrabold">{`${f.nombrePila} ${f.apellidos}`.trim() || '—'}</span>
                    <span className="block truncate text-xs text-suau">{f.clase || '—'}{f.usuario ? <> · <code className={f.usuarioSugerido ? '' : 'font-bold text-tinta'}>{f.usuario}</code></> : null}</span>
                    {f.mensaje && <span className={`block text-xs font-semibold ${f.estado === 'error' ? 'text-error' : 'text-suau'}`}>{f.mensaje}</span>}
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
              Importar {res?.crear ?? 0} {res?.crear === 1 ? 'alumne' : 'alumnes'}
            </Boton>
          </div>
          {res && res.crear > 0 && res.error + res.repetit + res.existent > 0 && (
            <p className="text-xs text-suau">Es files damb error, repetides o que ja existissen se sauten. Pòs corregir eth fichèr e tornar-lo a importar: es que ja i son non se dobblen.</p>
          )}
        </div>
      )}
    </Modal>
  );
}
