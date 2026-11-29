import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle, BookCheck, BookDown, BookUp, CalendarPlus, Check, ChevronDown, Expand, IdCard, Keyboard, LogOut, MapPin, ScanLine, Search,
  ShieldAlert, ShieldCheck, Shrink, Star, Undo2, WifiOff, X,
} from 'lucide-react';
import { HOY, type BibliotecaId, type EstadoDemo } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  anularPrestamoEn, biblioteca, buscarEjemplar, decidirLectura, devolverEn, diasEntre, ejemplar, fechaLarga, identificarEn, motivoNoProrroga,
  nombrePublico, prestamoActivoDe, prestarEn, renovarEn, textoUbicacion, titulo, tituloDeEjemplar, valorar, type CodigoError,
} from '../demo/logica';
import { TEMAS, acento, variablesTema } from '../temas';
import {
  AvisoK, BORDE_ACC, BotonK, BotonRespuesta, EntradaManual, EtiquetaK, FondoQuiosco, Insignia, PantallaRespuesta, TINTE, useLectorCodigos,
} from './QuioscUi';
import { Catalogo } from './Catalogo';
import { Portada } from '../ui';

const INACTIVIDAD_MS = 90_000;
const ESPERA_CARNET_MS = 30_000;

type Vista =
  | { v: 'inici' }
  | { v: 'lector' }
  /** Libro primero: espera el carnet para prestarlo. */
  | { v: 'pendent'; ejemplarId: string }
  /** ISBN con varios ejemplares: elegir el que se tiene en la mano. */
  | { v: 'triar'; ids: string[]; para: 'prestec' | 'retorn' }
  | { v: 'catalog' };

type Respuesta =
  | { r: 'prestec'; prestamoId: string; tituloId: string; vence: string; carnet: string }
  | { r: 'retorn'; tituloId: string; destino: string; fuera: boolean; estrellas?: number; guardada?: boolean }
  | { r: 'jaTieu'; tituloId: string; vence: string; codigo: string }
  | { r: 'ok'; titulo: string; mensaje: ReactNode }
  | { r: 'error'; titulo: string; mensaje: string; ayuda?: string };

const TITULO_ERROR: Partial<Record<CodigoError, string>> = {
  CARNET_DESCONEGUT: 'Carnet desconegut', CARNET_INACTIU: 'Carnet inactiu', PRESTECS_VENCUDI: 'As un libre vençut',
  LIMIT: 'Ja as eth maxim de libres', SENSE_PERMIS: 'Sense permís en aguesta bibliotèca', AUTA_BIBLIOTECA: 'Libre d’auta bibliotèca',
  INCIDENCIA_DUBERTA: 'Libre en revision', NON_DISPONIBLE: 'Libre non disponible', JA_PRESTAT: 'Libre ja prestat',
  QUIOSC_NON_AUTORIZAT: 'Quiòsc non autorizat', MAXIM_PRORROGUES: 'Ja l’as prorrogat', VENCUT: 'Prèstec vençut', NON_LEGIT: 'Non se pòt valorar',
};
const AYUDA_ERROR: Partial<Record<CodigoError, string>> = {
  CARNET_DESCONEGUT: 'Demana ajuda ath responsable dera bibliotèca.',
  CARNET_INACTIU: 'Demana ajuda ath responsable dera bibliotèca.',
  SENSE_PERMIS: 'Demana ajuda ath responsable dera bibliotèca.',
  PRESTECS_VENCUDI: 'Torna-lo e dempús poderàs manlevar.',
  LIMIT: 'Torna un libre entà poder-ne manlevar un aute.',
  AUTA_BIBLIOTECA: 'Hè-lo en quiòsc dera sua bibliotèca.',
  INCIDENCIA_DUBERTA: 'Da-lo ath responsable dera bibliotèca.',
};

/** Carnets y libros ficticios de ejemplo para la demo (simulan el lector USB). */
const CARNETS_DEMO: { c: string; nota: string; bib?: BibliotecaId }[] = [
  { c: 'EG-000108', nota: '4au · sense prèstes', bib: '4au' },
  { c: 'EG-000101', nota: '4au · 1 prèstec', bib: '4au' },
  { c: 'EG-000104', nota: '6au · sense prèstes', bib: 'generau' },
  { c: 'EG-000107', nota: '6au · ja prorrogat', bib: 'generau' },
  { c: 'EG-000102', nota: 'prèstec vençut' },
  { c: 'EG-000201', nota: 'mèstra · limit 3/3' },
  { c: 'EG-000105', nota: '3au · sense permís', bib: 'generau' },
  { c: 'EG-000106', nota: 'carnet inactiu' },
];

function useEnLinea(simularCaida: boolean) {
  const [en, setEn] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const a = () => setEn(true), b = () => setEn(false);
    window.addEventListener('online', a); window.addEventListener('offline', b);
    return () => { window.removeEventListener('online', a); window.removeEventListener('offline', b); };
  }, []);
  return en && !simularCaida;
}

/**
 * Quiosco de préstamo (Raspberry Pi + Chromium en modo quiosco + lector USB).
 * «Escaneja quinsevolh causa»: no hay que elegir modo. Un carnet abre los préstamos de la persona;
 * un libro prestado se devuelve (sin carnet); un libro de la estantería se presta (pide el carnet si
 * aún no se ha leído). Cada resultado se muestra en una pantalla de color a pantalla completa.
 */
export function VistaQuiosco({ bibliotecaId, cambiarBiblioteca, pantallaCompleta, alternarPantallaCompleta }: {
  bibliotecaId: BibliotecaId; cambiarBiblioteca: (b: BibliotecaId) => void; pantallaCompleta: boolean; alternarPantallaCompleta: () => void;
}) {
  const { estado, set } = useDemo();
  const tema = TEMAS[bibliotecaId];
  const q = estado.quioscos.find(x => x.bibliotecaId === bibliotecaId)!;
  const origen = { quioscoId: q.id };
  const b = biblioteca(estado, bibliotecaId);
  const [carnet, setCarnet] = useState<string | null>(null);
  const [vista, setVista] = useState<Vista>({ v: 'inici' });
  const [resp, setResp] = useState<Respuesta | null>(null);
  const [manual, setManual] = useState(false);
  const [demo, setDemo] = useState(false);
  const [caida, setCaida] = useState(false);
  const [aviso, setAviso] = useState('');
  const enLinea = useEnLinea(caida);
  const scroll = useRef<HTMLDivElement>(null);

  const alInicio = () => { setCarnet(null); setVista({ v: 'inici' }); setResp(null); };

  // Privacidad: 90 s sin tocar nada → se borran los datos del lector y vuelve a la portada.
  const ocupado = carnet !== null || vista.v !== 'inici';
  const conCarnet = useRef(false);
  useEffect(() => { conCarnet.current = carnet !== null; }, [carnet]);
  useEffect(() => {
    if (!ocupado) return;
    let t: number | undefined;
    const reiniciar = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        if (conCarnet.current) setAviso('Era session s’a barrat per inactivitat.');
        alInicio();
      }, INACTIVIDAD_MS);
    };
    reiniciar();
    window.addEventListener('pointerdown', reiniciar);
    window.addEventListener('keydown', reiniciar);
    return () => { window.clearTimeout(t); window.removeEventListener('pointerdown', reiniciar); window.removeEventListener('keydown', reiniciar); };
  }, [ocupado]);

  useEffect(() => {
    if (!aviso) return;
    const t = window.setTimeout(() => setAviso(''), 8000);
    return () => window.clearTimeout(t);
  }, [aviso]);

  useEffect(() => { scroll.current?.scrollTo(0, 0); }, [vista.v]);

  const fallo = (titulo: string, mensaje: string, ayuda?: string) => setResp({ r: 'error', titulo, mensaje, ayuda });

  const hacerPrestamo = (base: EstadoDemo, c: string, ejemplarId: string) => {
    const e = ejemplar(base, ejemplarId);
    const r = prestarEn(base, origen, { carnet: c, codigoEjemplar: e.codigo, hoy: HOY });
    setCarnet(c); setVista({ v: 'lector' });
    if (!r.ok) return fallo(TITULO_ERROR[r.codigo] ?? 'Non se pòt manlevar', r.mensaje, AYUDA_ERROR[r.codigo]);
    set(r.estado);
    setResp({ r: 'prestec', prestamoId: r.prestamo.id, tituloId: e.tituloId, vence: r.prestamo.vence, carnet: c });
  };

  const hacerRetorno = (ejemplarId: string) => {
    const e = ejemplar(estado, ejemplarId);
    const r = devolverEn(estado, origen, { codigoEjemplar: e.codigo, hoy: HOY });
    setVista({ v: carnet ? 'lector' : 'inici' });
    if (!r.ok) return fallo(TITULO_ERROR[r.codigo] ?? 'Non se pòt tornar', r.mensaje, AYUDA_ERROR[r.codigo]);
    set(r.estado);
    setResp({ r: 'retorn', tituloId: e.tituloId, destino: r.destino, fuera: r.ejemplar.estado === 'perdido' || r.ejemplar.estado === 'deteriorado' });
  };

  const alCarnet = (c: string) => {
    let base = estado;
    let valorada = false;
    // Valoración pendiente tras un retorno sin carnet: el carnet que se escanea la guarda.
    if (resp?.r === 'retorn' && resp.estrellas && !resp.guardada) {
      const v = valorar(base, { quioscoId: q.id, carnet: c, tituloId: resp.tituloId, estrellas: resp.estrellas });
      if (!v.ok) return fallo(TITULO_ERROR[v.codigo] ?? 'Non se pòt valorar', v.mensaje);
      base = v.estado; set(base); valorada = true;
    }
    const id = identificarEn(base, origen, c, HOY);
    if (!id.ok) return fallo(TITULO_ERROR[id.codigo] ?? 'Carnet non valid', id.mensaje, AYUDA_ERROR[id.codigo]);
    if (vista.v === 'pendent') return hacerPrestamo(base, c, vista.ejemplarId);
    setCarnet(c); setVista({ v: 'lector' });
    setResp(valorada ? { r: 'ok', titulo: 'Mercés!', mensaje: 'Era tua valoracion ja ei guardada.' } : null);
  };

  const procesar = (codigo: string) => {
    setManual(false); setDemo(false); setAviso('');
    if (!q.autorizado) return;
    if (!enLinea) return fallo('Sense connexion', 'Es prèstes e es retorns son blocadi enquia que torne era connexion.', 'Torna a provar d’aciu a un moment.');
    const d = decidirLectura(estado, bibliotecaId, codigo, carnet, HOY);
    switch (d.tipo) {
      case 'carnet': return alCarnet(d.carnet);
      case 'tornar': return hacerRetorno(d.ejemplar.id);
      case 'prestar': return hacerPrestamo(estado, carnet!, d.ejemplar.id);
      case 'jaTieu': return setResp({ r: 'jaTieu', tituloId: d.ejemplar.tituloId, vence: d.prestamo.vence, codigo: d.ejemplar.codigo });
      case 'pedirCarnet': setResp(null); return setVista({ v: 'pendent', ejemplarId: d.ejemplar.id });
      case 'triar': setResp(null); return setVista({ v: 'triar', ids: d.candidatos.map(x => x.id), para: d.para });
      case 'error': return fallo(buscarEjemplar(estado, codigo) ? 'Non se pòt manlevar' : 'Còdi desconegut', d.mensaje);
    }
  };

  useLectorCodigos(procesar, !manual);

  const renovarLibro = (prestamoId: string) => {
    const r = renovarEn(estado, origen, { carnet: carnet!, prestamoId, hoy: HOY });
    if (!r.ok) return fallo(TITULO_ERROR[r.codigo] ?? 'Non se pòt prorrogar', r.mensaje, AYUDA_ERROR[r.codigo]);
    set(r.estado);
    setResp({ r: 'ok', titulo: 'Prorrogat!', mensaje: <>Ara torna-lo abans deth <b className="block text-4xl">{fechaLarga(r.prestamo.vence, HOY)}</b></> });
  };

  const cuerpo = !q.autorizado ? <NoAutorizado /> : vista.v === 'catalog' ? (
    <div style={acento('catalog')} className="mx-auto max-w-6xl p-3 sm:p-4"><Catalogo variante="quiosc" bibliotecaId={bibliotecaId} onAtras={alInicio} onCodigo={procesar} /></div>
  ) : vista.v === 'lector' && carnet ? (
    <PanelLector carnet={carnet} bibliotecaId={bibliotecaId} origen={origen} onAcabar={alInicio} onRenovar={renovarLibro} />
  ) : vista.v === 'pendent' ? (
    <EsperaCarnet ejemplarId={vista.ejemplarId} onCancelar={() => setVista({ v: carnet ? 'lector' : 'inici' })} />
  ) : vista.v === 'triar' ? (
    <TriarEjemplar ids={vista.ids} para={vista.para} onCancelar={() => setVista({ v: carnet ? 'lector' : 'inici' })}
      onElegir={id => vista.para === 'retorn' ? hacerRetorno(id) : carnet ? hacerPrestamo(estado, carnet, id) : setVista({ v: 'pendent', ejemplarId: id })} />
  ) : (
    <Inicio bibliotecaId={bibliotecaId} aviso={aviso} onCatalogo={() => setVista({ v: 'catalog' })} onEscriuer={() => setManual(true)} />
  );

  return (
    <section style={variablesTema(tema)} aria-label={`Quiòsc · ${b.nombre}`} onContextMenu={e => e.preventDefault()}
      className="quiosc relative flex h-full flex-col overflow-hidden text-[var(--k-texto)] select-none">
      <FondoQuiosco tema={tema} />
      <header className="relative z-10 flex h-12 shrink-0 items-center gap-3 border-b border-[var(--k-borde)] bg-[var(--k-fondo-a)] px-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--k-ins-fondo)]"><Insignia tema={tema} size={34} /></span>
        <p className="min-w-0 flex-1 truncate font-bold">{b.nombre}</p>
        {!enLinea ? (
          <span className="flex items-center gap-1.5 rounded-full bg-[var(--k-err-f)] px-3 py-1 text-sm font-bold text-[var(--k-err-t)]"><WifiOff size={16} /> Sense connexion</span>
        ) : (
          <span title={q.autorizado ? `Quiòsc autorizat: ${q.hardware}` : 'Dispositiu non autorizat'}
            className={`flex items-center gap-1.5 text-xs font-semibold ${q.autorizado ? 'text-[var(--k-suave)]' : 'text-[var(--k-err-t)]'}`}>
            {q.autorizado ? <ShieldCheck size={16} className="text-[var(--k-prestec)]" /> : <ShieldAlert size={16} />}
            <span className="hidden sm:inline">{q.autorizado ? `Quiòsc autorizat · ${q.hardware}` : 'Non autorizat'}</span>
          </span>
        )}
        <span className="hidden text-sm font-semibold text-[var(--k-suave)] md:inline">{fechaLarga(HOY)}</span>
      </header>

      <div className="relative min-h-0 flex-1">
        <div ref={scroll} className="h-full overflow-y-auto">{cuerpo}</div>
        {resp && <Respuestas resp={resp} carnet={carnet} quioscoId={q.id} onCerrar={() => setResp(null)} setResp={setResp}
          onDesfer={(prestamoId, c) => {
            const r = anularPrestamoEn(estado, origen, { carnet: c, prestamoId, hoy: HOY });
            if (!r.ok) return fallo('Non se pòt desfer', r.mensaje);
            set(r.estado);
            setResp({ r: 'ok', titulo: 'Prèstec desfèt', mensaje: 'Pòs tornar a deishar eth libre ena prestatgèra.' });
          }}
          onTornarAra={codigo => { const e = buscarEjemplar(estado, codigo); if (e) hacerRetorno(e.id); }} />}
        {manual && <EntradaManual onCodigo={procesar} onCerrar={() => setManual(false)} />}
      </div>

      <button data-demo onClick={() => setDemo(v => !v)} aria-expanded={demo}
        className="absolute right-3 bottom-3 z-40 min-h-12 rounded-full border-2 border-dashed border-[var(--k-borde)] bg-[var(--k-sup2)] px-4 text-sm font-bold text-[var(--k-suave)] shadow-lg">
        {demo ? 'Barrar demo' : 'Demo: escanejar'}
      </button>
      {demo && (
        <PanelDemo bibliotecaId={bibliotecaId} cambiarBiblioteca={id => { setDemo(false); alInicio(); cambiarBiblioteca(id); }} onCodigo={procesar}
          pantallaCompleta={pantallaCompleta} alternarPantallaCompleta={() => { setDemo(false); alternarPantallaCompleta(); }}
          caida={caida} alternarCaida={() => setCaida(v => !v)} />
      )}
    </section>
  );
}

/* ---------------- Portada: «escaneja quinsevolh causa» ---------------- */

function Inicio({ bibliotecaId, aviso, onCatalogo, onEscriuer }: { bibliotecaId: BibliotecaId; aviso: string; onCatalogo: () => void; onEscriuer: () => void }) {
  const tema = TEMAS[bibliotecaId];
  const pista = (icono: ReactNode, color: 'estat' | 'prestec' | 'retorn', fuerte: string, resto: string) => (
    <li style={acento(color)} className="flex items-center gap-3">
      <span className={`grid size-12 shrink-0 place-items-center rounded-xl ${TINTE} text-[var(--k-acc)] ring-1 ${BORDE_ACC}`}>{icono}</span>
      <p className="text-lg leading-snug"><b>{fuerte}</b> <span className="text-[var(--k-suave)]">{resto}</span></p>
    </li>
  );
  return (
    <div className="relative mx-auto grid min-h-full max-w-5xl content-center gap-5 px-4 py-4 pb-16 md:grid-cols-[1.45fr_1fr] md:items-center md:gap-8 md:px-6">
      <section>
        {aviso && <div className="mb-3"><AvisoK tono="avis">{aviso}</AvisoK></div>}
        <div className="flex items-center gap-4">
          <span className="shrink-0 [&_svg]:size-16 md:[&_svg]:size-20"><Insignia tema={tema} size={80} /></span>
          <h1 className="font-serif leading-none">
            <span className="block text-xl font-semibold text-[var(--k-suave)]">{tema.nombre[0]}</span>
            <span className="block text-4xl font-bold">{tema.nombre[1]}</span>
          </h1>
        </div>
        <p className="mt-4 flex items-center gap-3 text-3xl leading-tight font-extrabold md:text-4xl">
          <ScanLine size={40} className="shrink-0 text-[var(--k-prestec)]" /> Escaneja eth tòn carnet o un libre
        </p>
        <ul className="mt-4 space-y-2.5">
          {pista(<IdCard size={24} />, 'estat', 'Carnet:', 'es tòns libres e prorrogar-les')}
          {pista(<BookUp size={24} />, 'prestec', 'Libre dera prestatgèra:', 'manlevar-lo')}
          {pista(<BookDown size={24} />, 'retorn', 'Libre que tornes:', 'ja ei tornat, sense carnet')}
        </ul>
      </section>
      <section className="flex flex-col gap-3">
        <button onClick={onCatalogo} style={acento('catalog')}
          className={`flex min-h-24 items-center gap-4 rounded-3xl px-5 text-left ${TINTE} ring-2 ${BORDE_ACC} hover:brightness-125`}>
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-[var(--k-acc)] text-[var(--k-sobre)]"><Search size={30} /></span>
          <span className="min-w-0">
            <span className="block text-2xl font-extrabold">Cercar un libre</span>
            <span className="block text-[var(--k-suave)]">Mira se ei disponible e a on ei</span>
          </span>
        </button>
        <BotonK variante="contorno" onClick={onEscriuer} className="w-full"><Keyboard size={22} /> Escriuer eth còdi</BotonK>
        <p className="flex items-center justify-center gap-2 text-sm text-[var(--k-suave)]">
          <span className="size-2.5 rounded-full bg-[var(--k-prestec)]" /> Lector de còdis a punt
        </p>
      </section>
    </div>
  );
}

function NoAutorizado() {
  return (
    <div className="grid min-h-full place-items-center p-6 text-center">
      <div className="max-w-lg rounded-3xl bg-[var(--k-sup)] p-6 ring-1 ring-[var(--k-borde)]">
        <ShieldAlert className="mx-auto text-[var(--k-err-t)]" size={56} />
        <p className="mt-3 text-2xl font-bold">Aguest dispositiu non ei autorizat coma quiòsc.</p>
        <p className="mt-2 text-[var(--k-suave)]">Era consòla dera bibliotèca lo pòt tornar a autorizar en «Quiòsques e normes». Sense autorizacion non se mòstren dades.</p>
      </div>
    </div>
  );
}

/* ---------------- Lector identificado: estado, prórrogas y préstamo continuo ---------------- */

function PanelLector({ carnet, bibliotecaId, origen, onAcabar, onRenovar }: {
  carnet: string; bibliotecaId: BibliotecaId; origen: { quioscoId: string }; onAcabar: () => void; onRenovar: (prestamoId: string) => void;
}) {
  const { estado } = useDemo();
  const [historia, setHistoria] = useState(false);
  const id = identificarEn(estado, origen, carnet, HOY);
  if (!id.ok) return null;
  const b = biblioteca(estado, bibliotecaId);
  const enOtra = id.activosTotal - id.activosAqui.length;
  const historial = estado.prestamos.filter(p => p.lectorId === id.lector.id && p.bibliotecaId === bibliotecaId && p.estado === 'devuelto')
    .sort((a, c) => (c.devuelto ?? '').localeCompare(a.devuelto ?? '')).slice(0, 50);

  return (
    <div className="mx-auto max-w-5xl space-y-3 px-4 py-3 pb-20 md:px-5">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold tracking-wider text-[var(--k-suave)] uppercase">Carnet {id.lector.carnet}</p>
          <p className="truncate font-serif text-3xl font-bold">Adiu, {nombrePublico(id.lector)}</p>
        </div>
        <div className="shrink-0 rounded-2xl bg-[var(--k-sup)] px-3 py-1.5 text-center ring-1 ring-[var(--k-borde)]" aria-label={`${id.activosTotal} de ${b.maxActivos} libres`}>
          <p className="text-2xl leading-none font-extrabold">{id.activosTotal}<span className="text-base text-[var(--k-suave)]">/{b.maxActivos}</span></p>
          <p className="text-xs text-[var(--k-suave)]">libres</p>
        </div>
        <BotonK variante="contorno" onClick={onAcabar} aria-label="Ja è acabat" className="shrink-0 px-4"><LogOut size={22} /> <span className="hidden sm:inline">Ja è acabat</span></BotonK>
      </div>

      {id.puedePrestar ? (
        <div style={acento('prestec')} className={`flex min-h-16 items-center gap-3 rounded-2xl px-4 py-2 ring-2 ${TINTE} ${BORDE_ACC}`}>
          <ScanLine size={30} className="shrink-0 text-[var(--k-acc)]" />
          <p className="text-xl font-extrabold">Escaneja un libre entà manlevar-lo</p>
          <p className="ml-auto hidden text-[var(--k-suave)] lg:block">Entà tornar-ne un, escaneja-lo tanben.</p>
        </div>
      ) : (
        <AvisoK>
          <p className="text-xl font-extrabold">{id.vencidos.length ? 'As un libre vençut: ara non pòs manlevar' : 'Ara non pòs manlevar'}</p>
          {id.vencidos.length ? (
            <ul className="mt-1 font-normal">
              {id.vencidos.map(p => (
                <li key={p.id}><b>{tituloDeEjemplar(estado, p.ejemplarId).titulo}</b> · {diasEntre(p.vence, HOY)} dies de retard
                  {p.bibliotecaId !== bibliotecaId ? ` · ${biblioteca(estado, p.bibliotecaId).nombre}` : ''}</li>
              ))}
            </ul>
          ) : <p className="font-normal">{id.motivo}</p>}
          <p className="mt-1 font-normal">Entà tornar un libre, escaneja-lo.</p>
        </AvisoK>
      )}

      <h2 className="pt-1 font-serif text-xl font-bold">Es tòns libres d’aguesta bibliotèca</h2>
      {id.activosAqui.length === 0
        ? <p className="text-[var(--k-suave)]">Encara non n’as cap.</p>
        : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {id.activosAqui.map(p => {
              const t = tituloDeEjemplar(estado, p.ejemplarId);
              const dias = diasEntre(HOY, p.vence);
              const motivo = motivoNoProrroga(b, p, HOY);
              const tono = dias < 0 ? 'text-[var(--k-err-t)]' : dias <= 2 ? 'text-[var(--k-avis-t)]' : 'text-[var(--k-ok-t)]';
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-[var(--k-sup)] p-3 ring-1 ring-[var(--k-borde)]">
                  <Portada titulo={t.titulo} color={t.color} compacta className="w-12 shrink-0" />
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="line-clamp-2 text-lg leading-tight font-bold">{t.titulo}</p>
                    <p className={`font-semibold ${tono}`}>
                      {dias < 0 ? `Vençut fa ${-dias} dies` : dias === 0 ? 'Torna-lo avui' : `Enquia eth ${fechaLarga(p.vence, HOY)} · ${dias} dies`}
                    </p>
                    {motivo && <p className="text-sm text-[var(--k-suave)]">{motivo.codigo === 'VENCUT' ? 'Non se pòt prorrogar: torna-lo.' : 'Ja l’as prorrogat.'}</p>}
                  </div>
                  {!motivo && (
                    <span style={acento('estat')} className="w-full shrink-0 sm:w-auto">
                      <BotonK variante="tinte" onClick={() => onRenovar(p.id)} className="w-full flex-col gap-0 px-3 leading-tight">
                        <span className="flex items-center gap-1.5"><CalendarPlus size={20} /> Prorrogar</span>
                        <span className="text-xs font-semibold text-[var(--k-suave)]">+{b.diasProrroga} dies</span>
                      </BotonK>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      {enOtra > 0 && <p className="text-[var(--k-suave)]">E {enOtra} libre{enOtra > 1 ? 's' : ''} ena auta bibliotèca (compten entath limit).</p>}

      {historial.length > 0 && (
        <div>
          <button onClick={() => setHistoria(v => !v)} aria-expanded={historia}
            className="flex min-h-16 w-full items-center gap-2 rounded-2xl bg-[var(--k-sup)] px-4 text-left text-lg font-bold ring-1 ring-[var(--k-borde)]">
            <BookCheck size={22} /> <span className="flex-1">Libres que as tornat ({historial.length})</span>
            <ChevronDown className={historia ? 'rotate-180' : ''} />
          </button>
          {historia && (
            <ul className="mt-2 divide-y divide-[var(--k-borde)] rounded-2xl bg-[var(--k-sup)] px-4 ring-1 ring-[var(--k-borde)]">
              {historial.map(p => (
                <li key={p.id} className="flex items-baseline justify-between gap-3 py-2.5">
                  <span className="font-semibold">{tituloDeEjemplar(estado, p.ejemplarId).titulo}</span>
                  <span className="shrink-0 text-sm text-[var(--k-suave)]">tornat eth {fechaLarga(p.devuelto!, HOY)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <p className="text-center text-sm text-[var(--k-suave)]">Es tues dades se borren deth quiòsc en acabar o après 90 segontes sense tocar arren.</p>
    </div>
  );
}

/* ---------------- Libro primero: falta el carnet ---------------- */

function EsperaCarnet({ ejemplarId, onCancelar }: { ejemplarId: string; onCancelar: () => void }) {
  const { estado } = useDemo();
  const cancelar = useRef(onCancelar);
  useEffect(() => { cancelar.current = onCancelar; });
  useEffect(() => { const t = window.setTimeout(() => cancelar.current(), ESPERA_CARNET_MS); return () => window.clearTimeout(t); }, [ejemplarId]);
  const t = tituloDeEjemplar(estado, ejemplarId);
  return (
    <div className="mx-auto grid min-h-full max-w-4xl content-center items-center gap-5 px-4 py-4 pb-16 sm:grid-cols-[auto_1fr] md:gap-8">
      <Portada titulo={t.titulo} autor={t.autor} color={t.color} className="mx-auto w-28 sm:w-36 md:w-44" />
      <div>
        <p className="text-lg font-bold text-[var(--k-suave)]">Vòs manlevar</p>
        <p className="font-serif text-3xl leading-tight font-bold">{t.titulo}</p>
        <div style={acento('prestec')} className={`mt-4 flex items-center gap-4 rounded-3xl p-4 ring-2 ${TINTE} ${BORDE_ACC}`}>
          <IdCard size={52} className="shrink-0 text-[var(--k-acc)]" />
          <p className="text-3xl leading-tight font-extrabold">Ara escaneja eth tòn carnet</p>
        </div>
        <BotonK variante="contorno" onClick={onCancelar} className="mt-4"><X size={22} /> Anullar</BotonK>
      </div>
    </div>
  );
}

/* ---------------- ISBN con varios ejemplares ---------------- */

function TriarEjemplar({ ids, para, onElegir, onCancelar }: { ids: string[]; para: 'prestec' | 'retorn'; onElegir: (id: string) => void; onCancelar: () => void }) {
  const { estado } = useDemo();
  const t = tituloDeEjemplar(estado, ids[0]);
  return (
    <div className="mx-auto max-w-4xl space-y-3 px-4 py-4 pb-20">
      <p className="font-serif text-3xl font-bold">Quin exemplar as ena man?</p>
      <p className="text-lg text-[var(--k-suave)]">I a {ids.length} exemplars de «{t.titulo}». Escaneja era etiqueta deth darrèr o tria’l:</p>
      <ul className="grid gap-3 md:grid-cols-2">
        {ids.map(id => {
          const e = ejemplar(estado, id);
          const pr = prestamoActivoDe(estado, id);
          return (
            <li key={id}>
              <button onClick={() => onElegir(id)} style={acento(para === 'retorn' ? 'retorn' : 'prestec')}
                className={`flex min-h-20 w-full items-center gap-3 rounded-2xl bg-[var(--k-sup)] p-3 text-left ring-2 ring-[var(--k-borde)] hover:ring-[var(--k-acc)]`}>
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-xl font-bold">{e.codigo}</span>
                  <span className="flex items-start gap-1 text-sm text-[var(--k-suave)]"><MapPin size={14} className="mt-0.5 shrink-0" />{textoUbicacion(e.ubicacionId, false)} · {e.fondo}</span>
                  {pr && <span className="block text-sm text-[var(--k-suave)]">Enquia eth {fechaLarga(pr.vence, HOY)}</span>}
                </span>
                <EtiquetaK tono={para === 'retorn' ? 'acc' : 'ok'} className="text-sm">{para === 'retorn' ? 'Tornar' : 'Manlevar'}</EtiquetaK>
              </button>
            </li>
          );
        })}
      </ul>
      <BotonK variante="contorno" onClick={onCancelar}><X size={22} /> Anullar</BotonK>
    </div>
  );
}

/* ---------------- Pantallas de respuesta ---------------- */

function Respuestas({ resp, carnet, quioscoId, onCerrar, setResp, onDesfer, onTornarAra }: {
  resp: Respuesta; carnet: string | null; quioscoId: string; onCerrar: () => void; setResp: (r: Respuesta) => void;
  onDesfer: (prestamoId: string, carnet: string) => void; onTornarAra: (codigo: string) => void;
}) {
  const { estado, set } = useDemo();
  if (resp.r === 'prestec') {
    const t = titulo(estado, resp.tituloId);
    return (
      <PantallaRespuesta tono="ok" segundos={7} onCerrar={onCerrar} icono={<Check size={56} strokeWidth={3} />} titulo="Prestat!"
        acciones={<>
          <BotonRespuesta tono="ok" onClick={() => onDesfer(resp.prestamoId, resp.carnet)}><Undo2 size={22} /> Desfer</BotonRespuesta>
          <BotonRespuesta tono="ok" principal onClick={onCerrar}>D’acòrd</BotonRespuesta>
        </>}>
        <p className="text-2xl font-bold">{t.titulo}</p>
        <p className="text-xl">Torna-lo abans deth <b className="block text-4xl font-extrabold [@media(min-height:561px)]:text-5xl">{fechaLarga(resp.vence, HOY)}</b></p>
        <p className="text-lg opacity-90">Pòs escanejar un aute libre.</p>
      </PantallaRespuesta>
    );
  }
  if (resp.r === 'retorn') {
    const t = titulo(estado, resp.tituloId);
    // En el quiosco ya se sabe la biblioteca: solo el espacio, la zona, la estantería y la balda.
    const [etiqueta, lugar] = resp.destino.startsWith('Deisha-lo en: ')
      ? ['Deisha-lo en', resp.destino.slice(14).replace(/^Bibliotèca (de 4au|generau) · /, '')] : ['', resp.destino];
    const tono = resp.fuera ? 'avis' : 'ok';
    const puntuar = (n: number) => {
      if (carnet) {
        const r = valorar(estado, { quioscoId, carnet, tituloId: resp.tituloId, estrellas: n });
        if (!r.ok) return setResp({ r: 'error', titulo: 'Non se pòt valorar', mensaje: r.mensaje });
        set(r.estado);
        return setResp({ ...resp, estrellas: n, guardada: true });
      }
      setResp({ ...resp, estrellas: n });
    };
    return (
      <PantallaRespuesta tono={tono} segundos={resp.estrellas && !resp.guardada ? 20 : 12} onCerrar={onCerrar}
        icono={resp.fuera ? <AlertTriangle size={52} strokeWidth={2.5} /> : <Check size={56} strokeWidth={3} />} titulo="Tornat!"
        acciones={<BotonRespuesta tono={tono} principal onClick={onCerrar}>D’acòrd</BotonRespuesta>}>
        <p className="text-2xl font-bold">{t.titulo}</p>
        <p className="text-xl">{etiqueta && <>{etiqueta}:</>}<b className="block text-2xl leading-tight font-extrabold [@media(min-height:561px)]:text-4xl">{lugar}</b></p>
        {!resp.fuera && (
          <div className="mt-1">
            <p className="text-lg font-semibold">{resp.guardada ? 'Mercés pera tua valoracion!' : resp.estrellas ? 'Ara escaneja eth tòn carnet entà guardar-la.' : 'Qué t’a semblat?'}</p>
            <div role="group" aria-label="Valoracion" className="mt-1 flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map(n => (
                <button key={n} aria-label={`${n} estèles`} aria-pressed={(resp.estrellas ?? 0) >= n} disabled={resp.guardada} onClick={() => puntuar(n)}
                  className="grid size-16 place-items-center rounded-2xl" style={{ boxShadow: 'inset 0 0 0 2px currentColor' }}>
                  <Star size={34} fill={(resp.estrellas ?? 0) >= n ? 'currentColor' : 'none'} />
                </button>
              ))}
            </div>
          </div>
        )}
      </PantallaRespuesta>
    );
  }
  if (resp.r === 'jaTieu') {
    const t = titulo(estado, resp.tituloId);
    return (
      <PantallaRespuesta tono="avis" segundos={10} onCerrar={onCerrar} icono={<BookCheck size={52} />} titulo="Aguest libre ja ei tòn"
        acciones={<>
          <BotonRespuesta tono="avis" onClick={() => onTornarAra(resp.codigo)}><BookDown size={22} /> Tornar-lo ara</BotonRespuesta>
          <BotonRespuesta tono="avis" principal onClick={onCerrar}>D’acòrd</BotonRespuesta>
        </>}>
        <p className="text-2xl font-bold">{t.titulo}</p>
        <p className="text-xl">L’as manlevat avui. Torna-lo abans deth {fechaLarga(resp.vence, HOY)}.</p>
      </PantallaRespuesta>
    );
  }
  if (resp.r === 'ok') {
    return (
      <PantallaRespuesta tono="ok" segundos={5} onCerrar={onCerrar} icono={<Check size={56} strokeWidth={3} />} titulo={resp.titulo}
        acciones={<BotonRespuesta tono="ok" principal onClick={onCerrar}>D’acòrd</BotonRespuesta>}>
        <div className="text-2xl">{resp.mensaje}</div>
      </PantallaRespuesta>
    );
  }
  return (
    <PantallaRespuesta tono="error" segundos={10} onCerrar={onCerrar} icono={<X size={60} strokeWidth={3} />} titulo={resp.titulo}
      acciones={<BotonRespuesta tono="error" principal onClick={onCerrar}>D’acòrd</BotonRespuesta>}>
      <p className="max-w-3xl text-2xl font-semibold">{resp.mensaje}</p>
      {resp.ayuda && <p className="text-xl">{resp.ayuda}</p>}
    </PantallaRespuesta>
  );
}

/* ---------------- Demo: simula el lector USB ---------------- */

function PanelDemo({ bibliotecaId, cambiarBiblioteca, onCodigo, pantallaCompleta, alternarPantallaCompleta, caida, alternarCaida }: {
  bibliotecaId: BibliotecaId; cambiarBiblioteca: (b: BibliotecaId) => void; onCodigo: (c: string) => void;
  pantallaCompleta: boolean; alternarPantallaCompleta: () => void; caida: boolean; alternarCaida: () => void;
}) {
  const { estado } = useDemo();
  const aqui = estado.ejemplares.filter(e => e.bibliotecaId === bibliotecaId);
  const nombre = (id: string) => tituloDeEjemplar(estado, id).titulo.slice(0, 22);
  const grupos: [string, { c: string; nota: string }[]][] = [
    ['Carnets', CARNETS_DEMO.filter(x => !x.bib || x.bib === bibliotecaId)],
    ['Libres dera prestatgèra', aqui.filter(e => e.estado === 'disponible' && !prestamoActivoDe(estado, e.id)).slice(0, 4).map(e => ({ c: e.codigo, nota: nombre(e.id) }))],
    ['Libres prestadi (entà tornar)', aqui.filter(e => prestamoActivoDe(estado, e.id)).slice(0, 4).map(e => ({ c: e.codigo, nota: nombre(e.id) }))],
    ['Auti casi', [
      ...(() => { const t = estado.titulos.find(x => x.isbn && aqui.filter(e => e.tituloId === x.id).length > 1); return t ? [{ c: t.isbn!, nota: `ISBN · ${t.titulo.slice(0, 16)}` }] : []; })(),
      ...aqui.filter(e => e.estado === 'pendienteColocar' || e.estado === 'perdido').slice(0, 1).map(e => ({ c: e.codigo, nota: 'non disponible' })),
      ...estado.ejemplares.filter(e => e.bibliotecaId !== bibliotecaId && e.estado === 'disponible').slice(0, 1).map(e => ({ c: e.codigo, nota: 'auta bibliotèca' })),
    ]],
  ];
  return (
    <div data-demo className="absolute inset-x-2 bottom-16 z-40 max-h-[75%] overflow-y-auto rounded-2xl border-2 border-dashed border-[var(--k-borde)] bg-[var(--k-sup2)] p-3 text-[var(--k-texto)] shadow-2xl">
      <p className="text-xs font-bold tracking-wider text-[var(--k-suave)] uppercase">Demo · simula eth lector de còdis</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {(['4au', 'generau'] as const).map(id => (
          <button key={id} onClick={() => cambiarBiblioteca(id)} aria-pressed={id === bibliotecaId}
            className={`min-h-12 rounded-xl px-3 text-sm font-bold ring-1 ring-[var(--k-borde)] ${id === bibliotecaId ? 'bg-[var(--k-texto)] text-[var(--k-fondo-a)]' : ''}`}>
            Quiòsc {id}
          </button>
        ))}
        <button onClick={alternarPantallaCompleta} className="inline-flex min-h-12 items-center gap-1.5 rounded-xl px-3 text-sm font-bold ring-1 ring-[var(--k-borde)]">
          {pantallaCompleta ? <><Shrink size={16} /> Gésser dera pantalla completa</> : <><Expand size={16} /> Pantalla completa (coma ena Raspberry)</>}
        </button>
        <button onClick={alternarCaida} aria-pressed={caida} className="inline-flex min-h-12 items-center gap-1.5 rounded-xl px-3 text-sm font-bold ring-1 ring-[var(--k-borde)]">
          <WifiOff size={16} /> {caida ? 'Tornar era connexion' : 'Simular sense connexion'}
        </button>
      </div>
      {grupos.filter(([, l]) => l.length).map(([t, lista]) => (
        <div key={t} className="mt-3">
          <p className="mb-1 text-xs font-bold text-[var(--k-suave)]">{t}</p>
          <div className="flex flex-wrap gap-2">
            {lista.map(x => (
              <button key={x.c} onClick={() => onCodigo(x.c)}
                className="flex min-h-12 flex-col items-start justify-center rounded-xl bg-[var(--k-sup)] px-3 py-1 text-left ring-1 ring-[var(--k-borde)] hover:ring-[var(--k-acc)]">
                <span className="font-mono text-sm font-bold">{x.c}</span>
                <span className="text-[11px] text-[var(--k-suave)]">{x.nota}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
