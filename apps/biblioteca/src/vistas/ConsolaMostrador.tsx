import { useRef, useState } from 'react';
import { BookDown, BookUp, CalendarPlus, Check, IdCard, ScanLine, Undo2, X } from 'lucide-react';
import { ACTOR, HOY, type BibliotecaId } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  anularPrestamoEn, biblioteca, decidirLectura, devolverEn, diasEntre, ejemplar, fechaCorta, identificarEn, marcarColocado,
  motivoNoProrroga, prestamoActivoDe, prestarEn, renovarEn, textoUbicacion, tituloDeEjemplar, type Origen,
} from '../demo/logica';
import { Boton, Etiqueta, Tarjeta } from '../ui';

interface Movimiento {
  n: number; tipo: 'prestec' | 'retorn' | 'prorroga'; texto: string; detalle: string;
  prestamoId?: string; carnet?: string; ejemplarId?: string; deshecho?: boolean; placat?: boolean;
}

/**
 * Mostrador de préstamo de la consola: el mismo «escaneja quinsevolh causa» del quiosco, para el
 * personal (libros sin etiqueta legible, quiosco caído, alumnado pequeño). Se escanea y se actúa;
 * cada préstamo se puede deshacer desde el registro en lugar de confirmar antes.
 */
export function ConsolaMostrador() {
  const { estado, set } = useDemo();
  const [bib, setBib] = useState<BibliotecaId>('generau');
  const origen: Origen = { consola: ACTOR, bibliotecaId: bib };
  const [codigo, setCodigo] = useState('');
  const [carnet, setCarnet] = useState<string | null>(null);
  const [pendiente, setPendiente] = useState<string | null>(null);
  const [triar, setTriar] = useState<{ ids: string[]; para: 'prestec' | 'retorn' } | null>(null);
  const [error, setError] = useState('');
  const [registro, setRegistro] = useState<Movimiento[]>([]);
  const ref = useRef<HTMLInputElement>(null);
  const foco = () => window.setTimeout(() => ref.current?.focus(), 0);
  const anotar = (m: Omit<Movimiento, 'n'>) => setRegistro(r => [{ ...m, n: (r[0]?.n ?? 0) + 1 }, ...r].slice(0, 12));

  const prestarA = (c: string, ejemplarId: string) => {
    const e = ejemplar(estado, ejemplarId);
    const r = prestarEn(estado, origen, { carnet: c, codigoEjemplar: e.codigo, hoy: HOY });
    setCarnet(c); setPendiente(null); setTriar(null);
    if (!r.ok) return setError(r.mensaje);
    set(r.estado); setError('');
    const l = estado.lectores.find(x => x.carnet === c)!;
    anotar({ tipo: 'prestec', texto: tituloDeEjemplar(estado, e.id).titulo, detalle: `${l.nombre} · enquia eth ${fechaCorta(r.prestamo.vence)}`, prestamoId: r.prestamo.id, carnet: c });
  };
  const tornar = (ejemplarId: string) => {
    const e = ejemplar(estado, ejemplarId);
    const r = devolverEn(estado, origen, { codigoEjemplar: e.codigo, hoy: HOY });
    setTriar(null);
    if (!r.ok) return setError(r.mensaje);
    set(r.estado); setError('');
    anotar({ tipo: 'retorn', texto: tituloDeEjemplar(estado, e.id).titulo, detalle: r.destino, ejemplarId: e.id });
  };

  const procesar = (c: string) => {
    setCodigo(''); foco();
    const d = decidirLectura(estado, bib, c, carnet, HOY);
    if (d.tipo === 'carnet') {
      const id = identificarEn(estado, origen, d.carnet, HOY);
      if (!id.ok) return setError(id.mensaje);
      setError('');
      if (pendiente) return prestarA(d.carnet, pendiente);
      return setCarnet(d.carnet);
    }
    if (d.tipo === 'tornar' || d.tipo === 'jaTieu') return tornar(d.ejemplar.id);
    if (d.tipo === 'prestar') return prestarA(carnet!, d.ejemplar.id);
    if (d.tipo === 'pedirCarnet') { setError(''); setTriar(null); return setPendiente(d.ejemplar.id); }
    if (d.tipo === 'triar') { setError(''); return setTriar({ ids: d.candidatos.map(x => x.id), para: d.para }); }
    setError(d.mensaje);
  };

  const id = carnet ? identificarEn(estado, origen, carnet, HOY) : null;
  const b = biblioteca(estado, bib);
  const ejemplosDemo = [
    'EG-000104', 'EG-000102',
    ...estado.ejemplares.filter(e => e.bibliotecaId === bib && e.estado === 'disponible' && !prestamoActivoDe(estado, e.id)).slice(0, 2).map(e => e.codigo),
    ...estado.ejemplares.filter(e => e.bibliotecaId === bib && prestamoActivoDe(estado, e.id)).slice(0, 2).map(e => e.codigo),
  ];

  return (
    <Tarjeta className="p-0">
      <div className="flex flex-wrap items-center gap-2 border-b border-linha px-4 py-3">
        <ScanLine size={20} className="text-petroli" />
        <h2 className="flex-1 font-bold">Taulell de prèstec</h2>
        <div role="group" aria-label="Bibliotèca deth taulell" className="flex rounded-xl bg-fons p-1">
          {(['4au', 'generau'] as const).map(x => (
            <button key={x} aria-pressed={bib === x} onClick={() => { setBib(x); setCarnet(null); setPendiente(null); setTriar(null); setError(''); foco(); }}
              className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${bib === x ? 'bg-petroli text-white' : 'text-suau'}`}>{x === '4au' ? '4au' : 'Generau'}</button>
          ))}
        </div>
      </div>
      <div className="space-y-3 p-4">
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (codigo.trim()) procesar(codigo); }}>
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Còdi</span>
            <ScanLine size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-suau" />
            <input ref={ref} autoFocus value={codigo} onChange={e => setCodigo(e.target.value)} autoComplete="off"
              placeholder={pendiente ? 'Ara eth carnet…' : carnet ? 'Libre entà prestar o tornar…' : 'Escaneja un carnet o un libre'}
              className="min-h-12 w-full rounded-xl bg-superficie pr-3 pl-10 font-mono text-base uppercase ring-2 ring-petroli/40 outline-none placeholder:font-sans placeholder:normal-case focus:ring-petroli" />
          </label>
          <Boton type="submit" disabled={!codigo.trim()}>D’acòrd</Boton>
        </form>
        <p className="text-xs text-suau">Demo: {ejemplosDemo.map(c => <button key={c} onClick={() => procesar(c)} className="min-h-11 px-1 font-mono font-semibold text-petroli underline underline-offset-2">{c}</button>)}</p>

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-xl bg-error-suau px-3 py-2 text-sm font-semibold text-error">
            <X size={18} className="mt-0.5 shrink-0" /><span className="flex-1">{error}</span>
          </div>
        )}

        {pendiente && (
          <div className="flex items-center gap-3 rounded-xl bg-avis-suau px-3 py-2 text-sm">
            <IdCard size={22} className="shrink-0 text-avis" />
            <p className="flex-1"><b>{tituloDeEjemplar(estado, pendiente).titulo}</b> · escaneja eth carnet entà prestar-lo.</p>
            <Boton variante="suave" onClick={() => { setPendiente(null); foco(); }}>Anullar</Boton>
          </div>
        )}

        {triar && (
          <div className="rounded-xl bg-fons p-3">
            <p className="mb-2 text-sm font-semibold">Quin exemplar de «{tituloDeEjemplar(estado, triar.ids[0]).titulo}»?</p>
            <div className="flex flex-wrap gap-2">
              {triar.ids.map(x => (
                <Boton key={x} variante="secundario" onClick={() => { foco(); if (triar.para === 'retorn') tornar(x); else if (carnet) prestarA(carnet, x); else { setTriar(null); setPendiente(x); } }}>
                  <span className="font-mono">{ejemplar(estado, x).codigo}</span>
                </Boton>
              ))}
            </div>
          </div>
        )}

        {id?.ok && (
          <div className="rounded-xl bg-fons p-3">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-bold">{id.lector.nombre} <span className="font-mono text-xs font-normal text-suau">{id.lector.carnet}</span></p>
                <p className="text-xs text-suau">{id.lector.grupo} · {id.activosTotal}/{b.maxActivos} libres (es dues bibliotèques)</p>
              </div>
              {id.puedePrestar ? <Etiqueta tono="ok">Pòt manlevar</Etiqueta> : <Etiqueta tono="error">Blocat</Etiqueta>}
              <button aria-label="Tancar lector" onClick={() => { setCarnet(null); foco(); }} className="-mt-2 -mr-2 grid size-11 place-items-center rounded-full text-suau hover:bg-superficie"><X size={18} /></button>
            </div>
            {id.motivo && <p className="mt-1 text-sm font-semibold text-error">{id.motivo}</p>}
            {estado.prestamos.filter(p => p.lectorId === id.lector.id && p.estado === 'activo').length > 0 && (
              <ul className="mt-2 divide-y divide-linha">
                {estado.prestamos.filter(p => p.lectorId === id.lector.id && p.estado === 'activo').map(p => {
                  const dias = diasEntre(HOY, p.vence);
                  const aqui = p.bibliotecaId === bib;
                  const motivo = motivoNoProrroga(biblioteca(estado, p.bibliotecaId), p, HOY);
                  return (
                    <li key={p.id} className="flex flex-wrap items-center gap-2 py-1.5 text-sm">
                      <span className="min-w-0 flex-1"><b>{tituloDeEjemplar(estado, p.ejemplarId).titulo}</b>
                        <span className={`block text-xs ${dias < 0 ? 'font-bold text-error' : 'text-suau'}`}>
                          {dias < 0 ? `Vençut fa ${-dias} dies` : `Enquia eth ${fechaCorta(p.vence)}`}{aqui ? '' : ` · ${biblioteca(estado, p.bibliotecaId).nombre}`}
                        </span>
                      </span>
                      {aqui && !motivo && (
                        <Boton variante="secundario" onClick={() => {
                          const r = renovarEn(estado, origen, { carnet: carnet!, prestamoId: p.id, hoy: HOY });
                          if (!r.ok) return setError(r.mensaje);
                          set(r.estado); setError('');
                          anotar({ tipo: 'prorroga', texto: tituloDeEjemplar(estado, p.ejemplarId).titulo, detalle: `Prorrogat enquia eth ${fechaCorta(r.prestamo.vence)}` });
                        }}><CalendarPlus size={15} /> Prorrogar</Boton>
                      )}
                      {aqui && <Boton variante="secundario" onClick={() => tornar(p.ejemplarId)}><BookDown size={15} /> Tornar</Boton>}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {registro.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-bold tracking-wide text-suau uppercase">Ara meteish</p>
            <ul className="divide-y divide-linha">
              {registro.map(m => (
                <li key={m.n} className={`flex flex-wrap items-center gap-2 py-1.5 text-sm ${m.deshecho ? 'opacity-50' : ''}`}>
                  {m.tipo === 'prestec' ? <BookUp size={16} className="shrink-0 text-ok" /> : m.tipo === 'retorn' ? <BookDown size={16} className="shrink-0 text-petroli" /> : <CalendarPlus size={16} className="shrink-0 text-avis" />}
                  <span className="min-w-0 flex-1"><b>{m.deshecho ? 'Desfèt · ' : ''}{m.texto}</b><span className="block text-xs text-suau">{m.detalle}</span></span>
                  {m.tipo === 'prestec' && !m.deshecho && (
                    <Boton variante="suave" onClick={() => {
                      const r = anularPrestamoEn(estado, origen, { carnet: m.carnet!, prestamoId: m.prestamoId!, hoy: HOY });
                      if (!r.ok) return setError(r.mensaje);
                      set(r.estado); setRegistro(rs => rs.map(x => x.n === m.n ? { ...x, deshecho: true } : x)); foco();
                    }}><Undo2 size={15} /> Desfer</Boton>
                  )}
                  {m.tipo === 'retorn' && m.ejemplarId && !m.placat && ejemplar(estado, m.ejemplarId).estado === 'pendienteColocar' && (
                    <Boton variante="suave" onClick={() => {
                      const r = marcarColocado(estado, ACTOR, m.ejemplarId!);
                      if (r.ok) { set(r.estado); setRegistro(rs => rs.map(x => x.n === m.n ? { ...x, placat: true, detalle: textoUbicacion(ejemplar(estado, m.ejemplarId!).ubicacionId) } : x)); }
                      foco();
                    }}><Check size={15} /> Ja ei plaçat</Boton>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {!carnet && !pendiente && !triar && registro.length === 0 && !error && (
          <p className="text-sm text-suau">Carnet → prèstes dera persona · libre prestat → retorn · libre dera prestatgèra → prèstec (demane eth carnet).</p>
        )}
      </div>
    </Tarjeta>
  );
}
