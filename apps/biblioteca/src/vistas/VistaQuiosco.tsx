import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle, ArrowLeft, BookCheck, BookDown, BookUp, CalendarClock, CalendarPlus, Check, ChevronDown, Delete, IdCard, Info, Keyboard, LogOut,
  MapPin, RefreshCw, ScanLine, Search, ShieldAlert, Star, Undo2, WifiOff, X,
} from 'lucide-react';
import { HOY, type BibliotecaId, type EstadoDemo } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  anularPrestamoEn, biblioteca, buscarEjemplar, decidirLectura, devolverEn, diasEntre, ejemplar, fechaLarga, identificarEn, motivoNoProrroga,
  nombrePublico, prestamoActivoDe, prestarEn, renovarEn, textoUbicacion, titulo, tituloDeEjemplar, valorar, type CodigoError,
} from '../demo/logica';
import { TEMAS, acento, variablesTema, type Accion, type TemaQuiosco } from '../temas';
import {
  AvisoK, BORDE_ACC, BotonK, BotonRespuesta, EntradaManual, EtiquetaK, FondoQuiosco, Insignia, PantallaRespuesta, TINTE, useLectorCodigos,
} from './QuioscUi';
import { Catalogo } from './Catalogo';
import { Portada } from '../ui';

const INACTIVIDAD_MS = 90_000;
const ESPERA_CARNET_MS = 30_000;

type Flujo = 'inici' | 'prestec' | 'retorn' | 'estat' | 'catalog';

type Respuesta =
  | { r: 'prestec'; prestamoId: string; tituloId: string; vence: string; carnet: string }
  | { r: 'retorn'; tituloId: string; destino: string; fuera: boolean; estrellas?: number; guardada?: boolean }
  | { r: 'jaTieu'; tituloId: string; vence: string; codigo: string }
  | { r: 'ok'; titulo: string; mensaje: ReactNode }
  /** Pista amable (ámbar): lo leído no corresponde a este paso. */
  | { r: 'pista'; titulo: string; mensaje: string }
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
/** PIN de mantenimiento del dispositivo en la demo. En la app real lo fija la consola para cada quiosco. */
const PIN_DEMO = '0000';
const PULSACION_PERSONAL_MS = 5000;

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
 * Quiosco de préstamo (Raspberry Pi + Chromium en modo quiosco + lector USB). Lo usan niños:
 * la portada son 4 botones grandes (Prèstec, Retorn, Catalòg, Estat) y cada uno abre un recorrido
 * guiado con una sola instrucción por pantalla y «Pas X de Y». Atajo: escanear en la portada lleva
 * al recorrido adecuado. Cada resultado se muestra a pantalla completa (verde, rojo o ámbar).
 * La consola del personal no es accesible desde aquí; el mantenimiento del dispositivo se abre
 * con una pulsación larga oculta sobre la insignia y un PIN.
 */
export function VistaQuiosco({ bibliotecaId, cambiarBiblioteca, onSortir }: {
  bibliotecaId: BibliotecaId; cambiarBiblioteca: (b: BibliotecaId) => void; onSortir: () => void;
}) {
  const { estado, set } = useDemo();
  const tema = TEMAS[bibliotecaId];
  const q = estado.quioscos.find(x => x.bibliotecaId === bibliotecaId)!;
  const origen = { quioscoId: q.id };
  const b = biblioteca(estado, bibliotecaId);
  const [flujo, setFlujo] = useState<Flujo>('inici');
  const [carnet, setCarnet] = useState<string | null>(null);
  const [pendiente, setPendiente] = useState<string | null>(null);
  const [triar, setTriar] = useState<{ ids: string[]; para: 'prestec' | 'retorn' } | null>(null);
  const [resp, setResp] = useState<Respuesta | null>(null);
  const [manual, setManual] = useState(false);
  const [demo, setDemo] = useState(false);
  const [personal, setPersonal] = useState(false);
  const [caida, setCaida] = useState(false);
  const [aviso, setAviso] = useState('');
  const enLinea = useEnLinea(caida);
  const scroll = useRef<HTMLDivElement>(null);

  const ir = (f: Flujo) => { setFlujo(f); setCarnet(null); setPendiente(null); setTriar(null); setResp(null); setAviso(''); };
  const alInicio = () => ir('inici');

  // Privacidad: 90 s sin tocar nada → se borran los datos del lector y vuelve a la portada.
  const ocupado = flujo !== 'inici' || carnet !== null;
  const conCarnet = useRef(false);
  useEffect(() => { conCarnet.current = carnet !== null; }, [carnet]);
  useEffect(() => {
    if (!ocupado) return;
    let t: number | undefined;
    const reiniciar = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        if (conCarnet.current) setAviso('Era session s’a barrat per inactivitat.');
        setFlujo('inici'); setCarnet(null); setPendiente(null); setTriar(null); setResp(null);
      }, INACTIVIDAD_MS);
    };
    reiniciar();
    window.addEventListener('pointerdown', reiniciar);
    window.addEventListener('keydown', reiniciar);
    return () => { window.clearTimeout(t); window.removeEventListener('pointerdown', reiniciar); window.removeEventListener('keydown', reiniciar); };
  }, [ocupado]);

  // Libro escaneado antes que el carnet: se olvida a los 30 s.
  useEffect(() => {
    if (!pendiente) return;
    const t = window.setTimeout(() => setPendiente(null), ESPERA_CARNET_MS);
    return () => window.clearTimeout(t);
  }, [pendiente]);

  useEffect(() => {
    if (!aviso) return;
    const t = window.setTimeout(() => setAviso(''), 8000);
    return () => window.clearTimeout(t);
  }, [aviso]);

  useEffect(() => { scroll.current?.scrollTo(0, 0); }, [flujo, carnet]);

  const fallo = (titulo: string, mensaje: string, ayuda?: string) => setResp({ r: 'error', titulo, mensaje, ayuda });

  const hacerPrestamo = (base: EstadoDemo, c: string, ejemplarId: string) => {
    const e = ejemplar(base, ejemplarId);
    const r = prestarEn(base, origen, { carnet: c, codigoEjemplar: e.codigo, hoy: HOY });
    setFlujo('prestec'); setCarnet(c); setPendiente(null); setTriar(null);
    if (!r.ok) return fallo(TITULO_ERROR[r.codigo] ?? 'Non se pòt manlevar', r.mensaje, AYUDA_ERROR[r.codigo]);
    set(r.estado);
    setResp({ r: 'prestec', prestamoId: r.prestamo.id, tituloId: e.tituloId, vence: r.prestamo.vence, carnet: c });
  };

  const hacerRetorno = (ejemplarId: string) => {
    const e = ejemplar(estado, ejemplarId);
    const r = devolverEn(estado, origen, { codigoEjemplar: e.codigo, hoy: HOY });
    setTriar(null);
    if (flujo === 'inici' || flujo === 'catalog') setFlujo('retorn');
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
    if (valorada) return setResp({ r: 'ok', titulo: 'Mercés!', mensaje: 'Era tua valoracion ja ei guardada.' });
    if (flujo === 'retorn') return setResp({ r: 'pista', titulo: 'Escaneja eth libre', mensaje: 'Entà tornar un libre non cau eth carnet: escaneja era etiqueta deth libre.' });
    const id = identificarEn(base, origen, c, HOY);
    if (!id.ok) return fallo(TITULO_ERROR[id.codigo] ?? 'Carnet non valid', id.mensaje, AYUDA_ERROR[id.codigo]);
    if (pendiente) return hacerPrestamo(base, c, pendiente);
    // Desde la portada o el catálogo, el carnet lleva a «Prèstec» (lo más habitual); en «Estat» se queda.
    if (flujo !== 'estat') setFlujo('prestec');
    setCarnet(c); setResp(null);
  };

  const procesar = (codigo: string) => {
    setManual(false); setDemo(false); setAviso('');
    if (!q.autorizado || personal) return;
    if (!enLinea) return fallo('Sense connexion', 'Es prèstes e es retorns son blocadi enquia que torne era connexion.', 'Torna a provar d’aciu a un moment.');
    const sesion = flujo === 'prestec' || flujo === 'estat' ? carnet : null;
    const d = decidirLectura(estado, bibliotecaId, codigo, sesion, HOY);
    switch (d.tipo) {
      case 'carnet': return alCarnet(d.carnet);
      case 'tornar': return hacerRetorno(d.ejemplar.id);
      case 'prestar': return hacerPrestamo(estado, carnet!, d.ejemplar.id);
      case 'jaTieu': return setResp({ r: 'jaTieu', tituloId: d.ejemplar.tituloId, vence: d.prestamo.vence, codigo: d.ejemplar.codigo });
      case 'pedirCarnet':
        if (flujo === 'retorn') return setResp({ r: 'pista', titulo: 'Aguest libre non ei prestat', mensaje: 'Ja ei dera bibliotèca: non cau tornar-lo. Entà manlevar-lo, tòca «Prèstec».' });
        setResp(null); setFlujo('prestec'); return setPendiente(d.ejemplar.id);
      case 'triar':
        setResp(null);
        if (d.para === 'prestec' && flujo === 'retorn') return setResp({ r: 'pista', titulo: 'Aguest libre non ei prestat', mensaje: 'Entà manlevar-lo, tòca «Prèstec».' });
        if (flujo === 'inici' || flujo === 'catalog') setFlujo(d.para);
        return setTriar({ ids: d.candidatos.map(x => x.id), para: d.para });
      case 'error': return fallo(buscarEjemplar(estado, codigo) ? 'Non se pòt manlevar' : 'Còdi desconegut', d.mensaje);
    }
  };

  useLectorCodigos(procesar, !manual && !personal);

  const renovarLibro = (prestamoId: string) => {
    const r = renovarEn(estado, origen, { carnet: carnet!, prestamoId, hoy: HOY });
    if (!r.ok) return fallo(TITULO_ERROR[r.codigo] ?? 'Non se pòt prorrogar', r.mensaje, AYUDA_ERROR[r.codigo]);
    set(r.estado);
    setResp({ r: 'ok', titulo: 'Prorrogat!', mensaje: <>Ara torna-lo abans deth <b className="block text-4xl">{fechaLarga(r.prestamo.vence, HOY)}</b></> });
  };

  const escriuer = <BotonK variante="contorno" onClick={() => setManual(true)}><Keyboard size={22} /> Escriuer eth còdi</BotonK>;

  let cuerpo: ReactNode;
  if (!q.autorizado) cuerpo = <NoAutorizado />;
  else if (triar) {
    cuerpo = (
      <Paso accion={triar.para} titulo={triar.para === 'prestec' ? 'Prèstec' : 'Retorn'} paso={triar.para === 'prestec' && carnet ? 2 : 1} total={2} onAtras={() => setTriar(null)} atras="Enrè">
        <TriarEjemplar ids={triar.ids} para={triar.para}
          onElegir={id => triar.para === 'retorn' ? hacerRetorno(id) : carnet ? hacerPrestamo(estado, carnet, id) : (setTriar(null), setPendiente(id))} />
      </Paso>
    );
  } else if (flujo === 'catalog') {
    cuerpo = <div style={acento('catalog')} className="mx-auto max-w-6xl p-3 sm:p-4"><Catalogo variante="quiosc" bibliotecaId={bibliotecaId} onAtras={alInicio} onCodigo={procesar} /></div>;
  } else if (flujo === 'prestec' && !carnet) {
    const t = pendiente ? tituloDeEjemplar(estado, pendiente) : null;
    cuerpo = (
      <Paso accion="prestec" titulo="Prèstec" paso={1} total={2} onAtras={alInicio}>
        <Instruccion icono={<IdCard />} texto="Escaneja eth tòn carnet" detalle={t ? undefined : 'Passa eth carnet per davant deth lector.'} extra={escriuer}>
          {t && (
            <div className="flex items-center gap-3 rounded-2xl bg-[var(--k-sup)] p-2 pr-4 text-left ring-1 ring-[var(--k-borde)]">
              <Portada titulo={t.titulo} color={t.color} compacta className="w-10 shrink-0" />
              <p className="text-lg">Vòs manlevar <b>{t.titulo}</b></p>
            </div>
          )}
        </Instruccion>
      </Paso>
    );
  } else if (flujo === 'prestec' && carnet) {
    cuerpo = (
      <Paso accion="prestec" titulo="Prèstec" paso={2} total={2} onAtras={alInicio} atras="Ja è acabat">
        <PasoLibro carnet={carnet} bibliotecaId={bibliotecaId} origen={origen} extra={escriuer} />
      </Paso>
    );
  } else if (flujo === 'retorn') {
    cuerpo = (
      <Paso accion="retorn" titulo="Retorn" paso={1} total={2} onAtras={alInicio}>
        <Instruccion icono={<BookDown />} texto="Escaneja eth libre que tornes" detalle="Non cau eth carnet. Era etiqueta ei ath darrèr deth libre." extra={escriuer} />
      </Paso>
    );
  } else if (flujo === 'estat' && !carnet) {
    cuerpo = (
      <Paso accion="estat" titulo="Estat" paso={1} total={2} onAtras={alInicio}>
        <Instruccion icono={<IdCard />} texto="Escaneja eth tòn carnet" detalle="Veiràs es tòns libres e quan les as de tornar." extra={escriuer} />
      </Paso>
    );
  } else if (flujo === 'estat' && carnet) {
    cuerpo = (
      <Paso accion="estat" titulo="Estat" paso={2} total={2} onAtras={alInicio} atras="Ja è acabat">
        <PanelLector carnet={carnet} bibliotecaId={bibliotecaId} origen={origen} onRenovar={renovarLibro} />
      </Paso>
    );
  } else {
    cuerpo = <Inicio aviso={aviso} onIr={f => ir(f)} />;
  }

  return (
    <section style={variablesTema(tema)} aria-label={`Quiòsc · ${b.nombre}`} onContextMenu={e => e.preventDefault()}
      className="quiosc relative flex h-full flex-col overflow-hidden text-[var(--k-texto)] select-none">
      <FondoQuiosco tema={tema} />
      <header className="relative z-10 flex h-12 shrink-0 items-center gap-3 border-b border-[var(--k-borde)] bg-[var(--k-fondo-a)] px-4">
        <InsigniaPersonal tema={tema} onAbrir={() => { setDemo(false); setPersonal(true); }} />
        <p className="min-w-0 flex-1 truncate font-bold">{b.nombre}</p>
        {!enLinea ? (
          <span className="flex items-center gap-1.5 rounded-full bg-[var(--k-err-f)] px-3 py-1 text-sm font-bold text-[var(--k-err-t)]"><WifiOff size={16} /> Sense connexion</span>
        ) : !q.autorizado && <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--k-err-t)]"><ShieldAlert size={16} /> Non autorizat</span>}
        <span className="hidden text-sm font-semibold text-[var(--k-suave)] md:inline">{fechaLarga(HOY)}</span>
      </header>

      <div className="relative min-h-0 flex-1">
        <div ref={scroll} className="h-full overflow-y-auto">{cuerpo}</div>
        {resp && <Respuestas resp={resp} carnet={carnet} quioscoId={q.id} onCerrar={() => setResp(null)} setResp={setResp}
          onDesfer={(prestamoId, c) => {
            const r = anularPrestamoEn(estado, origen, { carnet: c, prestamoId, hoy: HOY });
            if (!r.ok) return fallo('Non se pòt desfer', r.mensaje);
            set(r.estado);
            setResp({ r: 'ok', titulo: 'Prèstec desfèt', mensaje: 'Torna a deishar eth libre ena prestatgèra.' });
          }}
          onTornarAra={codigo => { const e = buscarEjemplar(estado, codigo); if (e) hacerRetorno(e.id); }} />}
        {manual && <EntradaManual onCodigo={procesar} onCerrar={() => setManual(false)} />}
        {personal && <MenuPersonal bibliotecaId={bibliotecaId} onCerrar={() => setPersonal(false)}
          cambiarBiblioteca={id => { setPersonal(false); alInicio(); cambiarBiblioteca(id); }} onSortir={onSortir} />}
      </div>

      {!personal && (
        <button data-demo onClick={() => setDemo(v => !v)} aria-expanded={demo}
          className="absolute right-3 bottom-3 z-40 min-h-12 rounded-full border-2 border-dashed border-[var(--k-borde)] bg-[var(--k-sup2)] px-4 text-sm font-bold text-[var(--k-suave)] shadow-lg">
          {demo ? 'Barrar demo' : 'Demo: escanejar'}
        </button>
      )}
      {demo && <PanelDemo bibliotecaId={bibliotecaId} onCodigo={procesar} caida={caida} alternarCaida={() => setCaida(v => !v)} />}
    </section>
  );
}

/* ---------------- Portada: 4 botones grandes ---------------- */

function Inicio({ aviso, onIr }: { aviso: string; onIr: (f: Flujo) => void }) {
  const boton = (f: Exclude<Flujo, 'inici'>, icono: ReactNode, palabra: string, sub: string) => (
    <button onClick={() => onIr(f)} style={acento(f)}
      className="flex min-h-0 flex-col items-center justify-center gap-1 rounded-3xl bg-[var(--k-acc)] p-3 text-[var(--k-sobre)] shadow-lg ring-4 ring-black/10 transition active:scale-[0.98] sm:flex-row sm:gap-4 sm:p-4">
      <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-black/10 sm:size-20 [&_svg]:size-10 sm:[&_svg]:size-12">{icono}</span>
      <span className="min-w-0 text-center sm:text-left">
        <span className="block text-3xl leading-none font-extrabold sm:text-5xl">{palabra}</span>
        <span className="mt-1 block text-base font-semibold opacity-80 sm:text-lg">{sub}</span>
      </span>
    </button>
  );
  return (
    <div className="relative mx-auto flex h-full max-w-5xl flex-col gap-3 p-3 pb-16 sm:p-4 sm:pb-16">
      {aviso && <AvisoK tono="avis">{aviso}</AvisoK>}
      <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-3 sm:gap-4">
        {boton('prestec', <BookUp />, 'Prèstec', 'Manlevar un libre')}
        {boton('retorn', <BookDown />, 'Retorn', 'Tornar un libre')}
        {boton('catalog', <Search />, 'Catalòg', 'Cercar libres')}
        {boton('estat', <CalendarClock />, 'Estat', 'Es mèns libres')}
      </div>
      <p className="flex items-center justify-center gap-2 text-center text-base text-[var(--k-suave)]">
        <ScanLine size={20} className="shrink-0 text-[var(--k-prestec)]" /> Tanben pòs escanejar dirèctament eth carnet o un libre.
      </p>
    </div>
  );
}

/** Marco de un paso guiado: botón grande para volver, título en el color de la acción y «Pas X de Y». */
function Paso({ accion, titulo, paso, total, onAtras, atras = 'Inici', children }: {
  accion: Accion; titulo: string; paso: number; total: number; onAtras: () => void; atras?: string; children: ReactNode;
}) {
  return (
    <div style={acento(accion)} className="mx-auto flex min-h-full max-w-5xl flex-col px-3 py-3 pb-16 sm:px-4">
      <div className="flex items-center gap-3">
        <button onClick={onAtras} className="inline-flex min-h-16 min-w-16 shrink-0 items-center justify-center gap-2 rounded-2xl bg-[var(--k-sup)] px-4 text-lg font-bold ring-1 ring-[var(--k-borde)]">
          <ArrowLeft size={26} /><span className="hidden sm:inline">{atras}</span><span className="sr-only sm:hidden">{atras}</span>
        </button>
        <h1 className="min-w-0 flex-1 truncate font-serif text-4xl font-bold text-[var(--k-acc)]">{titulo}</h1>
        <div className="shrink-0 text-right">
          <p className="text-lg font-bold">Pas {paso} de {total}</p>
          <div className="mt-1 flex gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={paso} aria-label={`Pas ${paso} de ${total}`}>
            {Array.from({ length: total }, (_, i) => <span key={i} className={`h-2.5 w-10 rounded-full ${i < paso ? 'bg-[var(--k-acc)]' : 'bg-[var(--k-borde)]'}`} />)}
          </div>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col pt-3">{children}</div>
    </div>
  );
}

/** Una sola instrucción, muy grande, con su icono. */
function Instruccion({ icono, texto, detalle, extra, children }: { icono: ReactNode; texto: string; detalle?: string; extra?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      {children}
      <span className={`grid size-24 place-items-center rounded-3xl text-[var(--k-acc)] ring-2 ${TINTE} ${BORDE_ACC} [&_svg]:size-14 [@media(max-height:520px)]:size-20`}>{icono}</span>
      <p className="text-4xl leading-tight font-extrabold sm:text-5xl">{texto}</p>
      {detalle && <p className="text-xl text-[var(--k-suave)]">{detalle}</p>}
      {extra}
    </div>
  );
}

/** Pas 2 de «Prèstec»: el lector ya está identificado; escanea uno o varios libros. */
function PasoLibro({ carnet, bibliotecaId, origen, extra }: { carnet: string; bibliotecaId: BibliotecaId; origen: { quioscoId: string }; extra: ReactNode }) {
  const { estado } = useDemo();
  const id = identificarEn(estado, origen, carnet, HOY);
  if (!id.ok) return null;
  const b = biblioteca(estado, bibliotecaId);
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 truncate font-serif text-2xl font-bold">Adiu, {nombrePublico(id.lector)}</p>
        <span className="shrink-0 rounded-2xl bg-[var(--k-sup)] px-3 py-1 text-lg font-bold ring-1 ring-[var(--k-borde)]">{id.activosTotal} de {b.maxActivos} libres</span>
      </div>
      {id.puedePrestar ? (
        <Instruccion icono={<BookUp />} texto="Ara escaneja eth libre" detalle="Pòs manlevar-ne mès d’un: escaneja-les un per un." extra={extra} />
      ) : (
        <AvisoK>
          <p className="text-2xl font-extrabold">{id.vencidos.length ? 'As un libre vençut: ara non pòs manlevar' : 'Ara non pòs manlevar'}</p>
          {id.vencidos.length ? (
            <ul className="mt-1 text-lg font-normal">
              {id.vencidos.map(p => <li key={p.id}><b>{tituloDeEjemplar(estado, p.ejemplarId).titulo}</b> · {diasEntre(p.vence, HOY)} dies de retard</li>)}
            </ul>
          ) : <p className="text-lg font-normal">{id.motivo}</p>}
          <p className="mt-1 text-lg font-normal">{id.vencidos.length ? 'Torna-lo damb eth boton «Retorn».' : 'Demana ajuda ath responsable dera bibliotèca.'}</p>
        </AvisoK>
      )}
    </div>
  );
}

/**
 * Mantenimiento del dispositivo: pulsación larga (5 s) sobre la insignia → PIN. Sin nada visible que
 * lo anuncie. Solo «Recargar», «Cambiar biblioteca» y «Sortir»: nunca la consola.
 */
function InsigniaPersonal({ tema, onAbrir }: { tema: TemaQuiosco; onAbrir: () => void }) {
  const t = useRef<number | undefined>(undefined);
  const parar = () => window.clearTimeout(t.current);
  return (
    <span aria-hidden data-personal onPointerDown={() => { parar(); t.current = window.setTimeout(onAbrir, PULSACION_PERSONAL_MS); }}
      onPointerUp={parar} onPointerLeave={parar} onPointerCancel={parar}
      className="grid size-9 shrink-0 touch-none place-items-center rounded-full bg-[var(--k-ins-fondo)]">
      <Insignia tema={tema} size={34} />
    </span>
  );
}

function MenuPersonal({ bibliotecaId, cambiarBiblioteca, onSortir, onCerrar }: {
  bibliotecaId: BibliotecaId; cambiarBiblioteca: (b: BibliotecaId) => void; onSortir: () => void; onCerrar: () => void;
}) {
  const [pin, setPin] = useState('');
  const [ok, setOk] = useState(false);
  const [mal, setMal] = useState(false);
  const pulsar = (d: string) => {
    const n = (pin + d).slice(0, 4);
    setMal(false); setPin(n);
    if (n.length === 4) { if (n === PIN_DEMO) setOk(true); else { setMal(true); setPin(''); } }
  };
  return (
    <div className="absolute inset-0 z-50 grid place-items-center overflow-y-auto bg-black/75 p-3">
      <div role="dialog" aria-modal="true" aria-label="Manteniment deth quiòsc" className="w-full max-w-md rounded-3xl bg-[var(--k-sup)] p-4 ring-1 ring-[var(--k-borde)]">
        <div className="mb-3 flex items-center gap-3">
          <p className="flex-1 text-xl font-bold">{ok ? 'Manteniment deth quiòsc' : 'PIN deth personau'}</p>
          <button aria-label="Barrar" onClick={onCerrar} className="grid size-16 place-items-center rounded-2xl ring-1 ring-[var(--k-borde)]"><X size={26} /></button>
        </div>
        {!ok ? (
          <>
            <p className={`mb-2 text-center font-mono text-3xl tracking-[0.5em] ${mal ? 'text-[var(--k-err-t)]' : ''}`} aria-live="polite">
              {mal ? 'PIN incorrècte' : '●'.repeat(pin.length).padEnd(4, '○')}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => <BotonK key={d} variante="contorno" onClick={() => pulsar(d)} className="text-2xl">{d}</BotonK>)}
              <BotonK variante="contorno" aria-label="Esborrar" onClick={() => setPin(p => p.slice(0, -1))}><Delete size={24} /></BotonK>
              <BotonK variante="contorno" onClick={() => pulsar('0')} className="text-2xl">0</BotonK>
              <span />
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-2">
            <BotonK variante="contorno" onClick={() => window.location.reload()}><RefreshCw size={22} /> Recargar</BotonK>
            <p className="mt-1 text-sm font-bold text-[var(--k-suave)]">Cambiar biblioteca</p>
            <div className="grid grid-cols-2 gap-2">
              {(['4au', 'generau'] as const).map(id => (
                <BotonK key={id} variante={id === bibliotecaId ? 'solido' : 'contorno'} aria-pressed={id === bibliotecaId} onClick={() => cambiarBiblioteca(id)}>
                  {id === '4au' ? 'De 4au' : 'Generau'}
                </BotonK>
              ))}
            </div>
            <BotonK variante="contorno" onClick={onSortir} className="mt-1"><LogOut size={22} /> Sortir</BotonK>
          </div>
        )}
      </div>
    </div>
  );
}

function NoAutorizado() {
  return (
    <div className="grid min-h-full place-items-center p-6 text-center">
      <div className="max-w-lg rounded-3xl bg-[var(--k-sup)] p-6 ring-1 ring-[var(--k-borde)]">
        <ShieldAlert className="mx-auto text-[var(--k-err-t)]" size={56} />
        <p className="mt-3 text-2xl font-bold">Aguest quiòsc ara non funcione.</p>
        <p className="mt-2 text-lg text-[var(--k-suave)]">Avisa ath responsable dera bibliotèca.</p>
      </div>
    </div>
  );
}

/* ---------------- Lector identificado: estado, prórrogas y préstamo continuo ---------------- */

function PanelLector({ carnet, bibliotecaId, origen, onRenovar }: {
  carnet: string; bibliotecaId: BibliotecaId; origen: { quioscoId: string }; onRenovar: (prestamoId: string) => void;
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
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold tracking-wider text-[var(--k-suave)] uppercase">Carnet {id.lector.carnet}</p>
          <p className="truncate font-serif text-3xl font-bold">Adiu, {nombrePublico(id.lector)}</p>
        </div>
        <div className="shrink-0 rounded-2xl bg-[var(--k-sup)] px-3 py-1.5 text-center ring-1 ring-[var(--k-borde)]" aria-label={`${id.activosTotal} de ${b.maxActivos} libres`}>
          <p className="text-2xl leading-none font-extrabold">{id.activosTotal}<span className="text-base text-[var(--k-suave)]">/{b.maxActivos}</span></p>
          <p className="text-xs text-[var(--k-suave)]">libres</p>
        </div>
      </div>

      {!id.puedePrestar && (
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

/* ---------------- ISBN con varios ejemplares ---------------- */

function TriarEjemplar({ ids, para, onElegir }: { ids: string[]; para: 'prestec' | 'retorn'; onElegir: (id: string) => void }) {
  const { estado } = useDemo();
  const t = tituloDeEjemplar(estado, ids[0]);
  return (
    <div className="space-y-3">
      <p className="text-3xl font-extrabold">Quin exemplar as ena man?</p>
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
  if (resp.r === 'pista') {
    return (
      <PantallaRespuesta tono="avis" segundos={8} onCerrar={onCerrar} icono={<Info size={56} strokeWidth={2.5} />} titulo={resp.titulo}
        acciones={<BotonRespuesta tono="avis" principal onClick={onCerrar}>D’acòrd</BotonRespuesta>}>
        <p className="max-w-3xl text-2xl font-semibold">{resp.mensaje}</p>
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

function PanelDemo({ bibliotecaId, onCodigo, caida, alternarCaida }: {
  bibliotecaId: BibliotecaId; onCodigo: (c: string) => void; caida: boolean; alternarCaida: () => void;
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
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button onClick={alternarCaida} aria-pressed={caida} className="inline-flex min-h-12 items-center gap-1.5 rounded-xl px-3 text-sm font-bold ring-1 ring-[var(--k-borde)]">
          <WifiOff size={16} /> {caida ? 'Tornar era connexion' : 'Simular sense connexion'}
        </button>
        <p className="text-xs text-[var(--k-suave)]">Personau: mantén premuda era insígnia de dalt 5 s (PIN 0000) entà recargar, cambiar de bibliotèca o sortir.</p>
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
