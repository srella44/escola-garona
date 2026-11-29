import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle, ArrowRight, BookOpen, CalendarClock, Check, CheckCircle2, Clock, Library, MapPin, RefreshCw, Search, ShieldAlert,
  ShieldCheck, Star, Undo2, UserRound, X,
} from 'lucide-react';
import { HOY, type BibliotecaId, type Ejemplar, type Lector } from '../demo/datos';
import { useDemo } from '../demo/store';
import {
  biblioteca, devolver, diasEntre, ejemplar, fechaCorta, identificar, leerCodigoQuiosco, nombrePublico, prestamoActivoDe, prestar,
  renovar, sumarDias, textoUbicacion, tituloDeEjemplar, valorar,
} from '../demo/logica';
import { TEMAS, acento, variablesTema, type Accion, type TemaQuiosco } from '../temas';
import {
  AvisoK, BotonK, CabeceraPaso, EscanerK, EtiquetaK, FondoQuiosco, Insignia, InsigniaMini, PanelK, TINTE, BORDE_ACC,
} from './QuioscUi';
import { QuioscCatalogo } from './QuioscCatalogo';
import { Portada } from '../ui';

type Pantalla = 'inici' | Accion;
const INACTIVIDAD_MS = 90_000;

/** Carnets ficticios de ejemplo y lo que demuestra cada uno. */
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
const fechaLarga = (f: string) => {
  const meses = ['gèr', 'heruèr', 'març', 'abriu', 'mai', 'junh', 'junhsèga', 'agost', 'seteme', 'octobre', 'noveme', 'deseme'];
  const [a, m, d] = f.split('-').map(Number);
  return `${d} de ${meses[m - 1]} ${a}`;
};

export function VistaQuiosco({ bibliotecaId, cambiarBiblioteca }: { bibliotecaId: BibliotecaId; cambiarBiblioteca: (b: BibliotecaId) => void }) {
  const { estado } = useDemo();
  const tema = TEMAS[bibliotecaId];
  const q = estado.quioscos.find(x => x.bibliotecaId === bibliotecaId)!;
  const [pantalla, setPantalla] = useState<Pantalla>('inici');
  const [aviso, setAviso] = useState('');
  const [retornPrevio, setRetornPrevio] = useState('');
  const [sensible, setSensible] = useState(false);
  const temporizador = useRef<number | undefined>(undefined);

  // Sesión sensible: 90 s sin interacción tras identificar un carnet → vuelve a la portada.
  useEffect(() => {
    if (!sensible) return;
    const reiniciar = () => {
      window.clearTimeout(temporizador.current);
      temporizador.current = window.setTimeout(() => {
        setPantalla('inici'); setSensible(false); setAviso('Era session s’a barrat per inactivitat.');
      }, INACTIVIDAD_MS);
    };
    reiniciar();
    window.addEventListener('pointerdown', reiniciar);
    window.addEventListener('keydown', reiniciar);
    return () => {
      window.clearTimeout(temporizador.current);
      window.removeEventListener('pointerdown', reiniciar);
      window.removeEventListener('keydown', reiniciar);
    };
  }, [sensible]);

  const ir = (p: Pantalla) => { setAviso(''); setSensible(false); setPantalla(p); window.scrollTo(0, 0); };
  const inicio = () => ir('inici');

  return (
    <div>
      <div className="flex flex-wrap items-center justify-center gap-2 bg-fons px-4 py-2 text-xs font-semibold text-suau">
        Demo · tria eth quiòsc:
        <div role="group" aria-label="Quiòsc" className="flex rounded-xl bg-superficie p-1 ring-1 ring-linha">
          {(['4au', 'generau'] as const).map(id => (
            <button key={id} onClick={() => cambiarBiblioteca(id)} aria-pressed={id === bibliotecaId}
              className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${id === bibliotecaId ? 'bg-petroli text-white' : 'text-suau'}`}>
              {id === '4au' ? 'Quiòsc 4au' : 'Quiòsc generau'}
            </button>
          ))}
        </div>
      </div>

      <section style={variablesTema(tema)} aria-label={`Quiòsc · ${biblioteca(estado, bibliotecaId).nombre}`}
        className="relative flex min-h-[calc(100dvh-7rem)] flex-col text-[var(--k-texto)]">
        <FondoQuiosco tema={tema} />
        <header className="relative border-b border-[var(--k-borde)] bg-[color-mix(in_srgb,var(--k-fondo-a)_85%,transparent)] backdrop-blur">
          <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-2.5">
            {pantalla === 'inici'
              ? <span className="grid size-10 place-items-center rounded-xl ring-1 ring-[var(--k-borde)]"><BookOpen size={20} /></span>
              : <InsigniaMini tema={tema} />}
            <p className="min-w-0 flex-1 truncate text-sm font-bold">
              {pantalla === 'inici' ? 'Bibliotèques dera Escòla Garona' : biblioteca(estado, bibliotecaId).nombre}
            </p>
            <span title={q.autorizado ? `Quiòsc autorizat: ${q.hardware} · ${biblioteca(estado, bibliotecaId).nombre}` : 'Dispositiu non autorizat'}
              className={`flex items-center gap-1 text-[11px] font-semibold ${q.autorizado ? 'text-[var(--k-suave)]' : 'text-[#ffaaa0]'}`}>
              {q.autorizado ? <ShieldCheck size={15} className="text-[var(--k-prestec)]" /> : <ShieldAlert size={15} />}
              <span className="hidden sm:inline">{q.autorizado ? `Quiòsc autorizat: ${q.hardware}` : 'Non autorizat'}</span>
            </span>
            {pantalla === 'inici' && (
              <button aria-label="Actualizar eth catalòg" onClick={() => setAviso('')}
                className="grid size-11 place-items-center rounded-xl ring-1 ring-[var(--k-borde)] hover:bg-white/5"><RefreshCw size={18} /></button>
            )}
          </div>
        </header>

        <div className="relative mx-auto w-full max-w-xl flex-1 px-4 pt-5 pb-36">
          {aviso && <div className="mb-4"><AvisoK tono="avis">{aviso}</AvisoK></div>}
          {!q.autorizado ? (
            <PanelK className="mt-10 text-center">
              <ShieldAlert className="mx-auto text-[#ffaaa0]" size={40} />
              <p className="mt-2 text-lg font-bold">Aguest dispositiu non ei autorizat coma quiòsc.</p>
              <p className="text-sm text-[var(--k-suave)]">Era consòla dera bibliotèca lo pòt tornar a autorizar en «Quiòsques e normes».</p>
            </PanelK>
          ) : pantalla === 'inici' ? (
            <Inici tema={tema} ir={p => { if (p === 'retorn') setRetornPrevio(''); ir(p); }} q={q} />
          ) : pantalla === 'prestec' ? (
            <div style={acento('prestec')}><Prestec quioscoId={q.id} bibliotecaId={bibliotecaId} alIdentificar={() => setSensible(true)} onAtras={inicio} /></div>
          ) : pantalla === 'retorn' ? (
            <div style={acento('retorn')}><Retorn quioscoId={q.id} bibliotecaId={bibliotecaId} codigoInicial={retornPrevio} onAtras={inicio} /></div>
          ) : pantalla === 'estat' ? (
            <div style={acento('estat')}><Estat quioscoId={q.id} bibliotecaId={bibliotecaId} alIdentificar={() => setSensible(true)} onAtras={inicio}
              tornar={c => { setRetornPrevio(c); ir('retorn'); }} /></div>
          ) : (
            <div style={acento('catalog')}><QuioscCatalogo bibliotecaId={bibliotecaId} onAtras={inicio} /></div>
          )}
        </div>
        <p className="relative px-4 pb-4 text-center text-xs text-[var(--k-suave)]">
          Es dades des prèstes se borren deth quiòsc après 90 segontes d’inactivitat.
        </p>
      </section>
    </div>
  );
}

function Inici({ tema, ir, q }: { tema: TemaQuiosco; ir: (p: Pantalla) => void; q: { hardware: string } }) {
  const grande = (a: Accion, t: string, icono: ReactNode) => (
    <button style={acento(a)} onClick={() => ir(a)}
      className={`flex min-h-16 w-full items-center gap-3 rounded-2xl px-4 text-left ${TINTE} ring-1 ${BORDE_ACC} transition hover:brightness-125`}>
      <span className="grid size-10 place-items-center rounded-xl text-[var(--k-acc)] ring-1 ring-[color-mix(in_srgb,var(--k-acc)_50%,transparent)]">{icono}</span>
      <span className="flex-1 text-2xl font-bold text-[var(--k-texto)]">{t}</span>
      <ArrowRight className="text-[var(--k-texto)]" />
    </button>
  );
  const pequeno = (a: Accion, t: string, icono: ReactNode) => (
    <button style={acento(a)} onClick={() => ir(a)}
      className="flex min-h-14 items-center gap-2 rounded-2xl bg-[color-mix(in_srgb,var(--k-acc)_14%,white)] px-3 text-left text-[#1d2430] transition hover:brightness-105">
      <span className="grid size-8 place-items-center rounded-full bg-[color-mix(in_srgb,var(--k-acc)_30%,white)] text-[color-mix(in_srgb,var(--k-acc)_60%,black)]">{icono}</span>
      <span className="flex-1 text-base font-bold">{t}</span>
      <ArrowRight size={18} />
    </button>
  );
  return (
    <div className="flex flex-col items-center pt-4">
      <Insignia tema={tema} />
      <h1 className="mt-4 text-center font-serif leading-none">
        <span className="block text-2xl font-semibold">{tema.nombre[0]}</span>
        <span className="block text-5xl font-bold">{tema.nombre[1]}</span>
      </h1>
      <PanelK className="mt-8 w-full space-y-3 bg-[color-mix(in_srgb,var(--k-sup)_75%,transparent)] backdrop-blur-sm">
        {grande('prestec', 'Prèstec', <BookOpen size={22} />)}
        {grande('retorn', 'Retorn', <Undo2 size={22} />)}
        <div className="grid grid-cols-2 gap-3">
          {pequeno('catalog', 'Catalòg', <Search size={16} />)}
          {pequeno('estat', 'Estat', <Clock size={16} />)}
        </div>
      </PanelK>
      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-[var(--k-suave)] sm:hidden"><ShieldCheck size={13} /> Quiòsc autorizat: {q.hardware}</p>
    </div>
  );
}

/* ---------------- Paso de carnet (común a Prèstec y Estat) ---------------- */

function PasoCarnet({ titulo, subtitulo, icono, boton, onCarnet, error, bibliotecaId }:
  { titulo: string; subtitulo: string; icono: ReactNode; boton: string; onCarnet: (c: string) => void; error: string; bibliotecaId: BibliotecaId }) {
  const ejemplos = CARNETS_DEMO.filter(x => !x.bib || x.bib === bibliotecaId).map(({ c, nota }) => ({ c, nota }));
  return (
    <PanelK>
      <div className="mb-4 flex items-start gap-3">
        <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${TINTE} text-[var(--k-acc)]`}>{icono}</span>
        <div>
          <p className="text-lg font-bold text-[var(--k-acc)]">{titulo}</p>
          <p className="text-xs text-[var(--k-suave)]">{subtitulo}</p>
        </div>
      </div>
      <EscanerK etiqueta="Còdi deth carnet" boton={boton} onLeer={onCarnet} ejemplos={ejemplos} />
      {error && <div className="mt-3"><AvisoK>{error}</AvisoK></div>}
    </PanelK>
  );
}

function CarnetValido({ l, activosTotal, extra }: { l: Lector; activosTotal: number; extra?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--k-acc)] text-[var(--k-sobre)]"><Check size={22} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold tracking-widest text-[var(--k-acc)] uppercase">Carnet valid</p>
        <p className="font-serif text-2xl font-bold">Adiu, {nombrePublico(l)}</p>
        <p className="text-sm text-[var(--k-suave)]">Tens {activosTotal} prèstec{activosTotal === 1 ? '' : 's'} actiu{activosTotal === 1 ? '' : 's'}{activosTotal ? ' (es dues bibliotèques)' : ''}.</p>
      </div>
      {extra}
    </div>
  );
}

/* ---------------- Selección de ejemplar: código o ISBN con selector ---------------- */

function ElegirEjemplar({ candidatos, onElegir }: { candidatos: Ejemplar[]; onElegir: (e: Ejemplar) => void }) {
  const { estado } = useDemo();
  return (
    <div className="mt-3">
      <p className="mb-2 text-sm font-semibold">I a {candidatos.length} exemplars de «{tituloDeEjemplar(estado, candidatos[0].id).titulo}». Tria eth que as ena man:</p>
      <ul className="space-y-2">
        {candidatos.map(e => (
          <li key={e.id}>
            <button onClick={() => onElegir(e)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-[var(--k-sup2)] p-3 text-left ring-1 ring-[var(--k-borde)] hover:ring-[var(--k-acc)]">
              <span className="font-mono text-sm font-bold">{e.codigo}</span>
              <span className="min-w-0 flex-1 text-xs text-[var(--k-suave)]">{textoUbicacion(e.ubicacionId, false)} · {e.fondo}</span>
              <ArrowRight size={18} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- Préstamo ---------------- */

function Prestec({ quioscoId, bibliotecaId, alIdentificar, onAtras }:
  { quioscoId: string; bibliotecaId: BibliotecaId; alIdentificar: () => void; onAtras: () => void }) {
  const { estado, set, avisar } = useDemo();
  const [carnet, setCarnet] = useState<string | null>(null);
  const [errorCarnet, setErrorCarnet] = useState('');
  const [elegido, setElegido] = useState<Ejemplar | null>(null);
  const [candidatos, setCandidatos] = useState<Ejemplar[] | null>(null);
  const [error, setError] = useState('');
  const [hecho, setHecho] = useState<{ titulo: string; autor: string; vence: string } | null>(null);
  const b = biblioteca(estado, bibliotecaId);

  if (!carnet) {
    return (
      <>
        <CabeceraPaso paso={1} total={2} titulo="Prèstec" subtitulo="Escaneja eth carnet e, dempús, era etiqueta deth libre." onAtras={onAtras} />
        <PasoCarnet titulo="Identifica-te damb eth carnet" subtitulo="Escaneja damb eth lector o introdusís eth còdi." icono={<UserRound size={22} />}
          boton="Identificar" error={errorCarnet} bibliotecaId={bibliotecaId} onCarnet={c => {
            const r = identificar(estado, quioscoId, c, HOY);
            if (!r.ok) return setErrorCarnet(r.mensaje);
            setErrorCarnet(''); setCarnet(c); alIdentificar();
          }} />
      </>
    );
  }
  const id = identificar(estado, quioscoId, carnet, HOY);
  if (!id.ok) return <AvisoK>{id.mensaje}</AvisoK>;
  const cambiarCarnet = () => { setCarnet(null); setElegido(null); setCandidatos(null); setHecho(null); setError(''); };
  const cabecera = <CabeceraPaso paso={2} total={2} titulo="Prèstec" subtitulo="Escaneja era etiqueta der exemplar (o er ISBN)." onAtras={cambiarCarnet} />;

  if (hecho) {
    return (
      <>
        {cabecera}
        <PanelK className="text-center">
          <CheckCircle2 size={48} className="mx-auto text-[var(--k-acc)]" />
          <p className="mt-2 font-serif text-2xl font-bold">Prèstec enregistrat!</p>
          <p className="mt-1 font-semibold">{hecho.titulo}</p>
          <p className="text-sm text-[var(--k-suave)]">{hecho.autor}</p>
          <p className={`mt-4 rounded-2xl ${TINTE} px-3 py-2 font-semibold text-[var(--k-acc)]`}>Deu tornar-lo abans deth {fechaLarga(hecho.vence)}</p>
          <div className="mt-4 flex flex-col gap-2">
            <BotonK onClick={() => { setHecho(null); setElegido(null); setCandidatos(null); }}>Prestar un aute libre</BotonK>
            <BotonK variante="tinte" onClick={cambiarCarnet}>Càmbia de carnet</BotonK>
          </div>
        </PanelK>
      </>
    );
  }

  const listaActivos = (
    <ul className="mb-4 space-y-2">
      {estado.prestamos.filter(p => p.lectorId === id.lector.id && p.estado === 'activo').map(p => (
        <li key={p.id} className="flex items-center gap-2 rounded-xl bg-[var(--k-sup2)] px-3 py-2 text-sm">
          <BookOpen size={15} className="shrink-0 text-[var(--k-suave)]" />
          <span className="min-w-0 flex-1 truncate font-semibold">{tituloDeEjemplar(estado, p.ejemplarId).titulo}</span>
          <span className={`shrink-0 text-xs ${p.vence < HOY ? 'font-bold text-[#ffaaa0]' : 'text-[var(--k-suave)]'}`}>
            {p.bibliotecaId !== bibliotecaId ? `${biblioteca(estado, p.bibliotecaId).nombre.replace('Bibliotèca ', '')} · ` : ''}Fins ath {fechaCorta(p.vence)}
          </span>
        </li>
      ))}
    </ul>
  );

  if (id.vencidos.length || !id.puedePrestar) {
    return (
      <>
        {cabecera}
        <PanelK>
          <CarnetValido l={id.lector} activosTotal={id.activosTotal} />
          {listaActivos}
          {id.vencidos.length ? (
            <AvisoK>
              <p className="flex items-center gap-2 font-bold"><AlertTriangle size={18} /> Prèst vençut</p>
              <ul className="mt-1 font-normal">
                {id.vencidos.map(p => <li key={p.id}><b>{tituloDeEjemplar(estado, p.ejemplarId).titulo}</b> · {diasEntre(p.vence, HOY)} dies de retard</li>)}
              </ul>
              <p className="mt-1 font-normal">Non pòs manlevar cap libre nau enquia regularizar toti es prèstes vençudi, en quinsevolh bibliotèca.</p>
            </AvisoK>
          ) : <AvisoK tono="avis">{id.motivo}</AvisoK>}
          <BotonK variante="enlace" className="mt-3" onClick={cambiarCarnet}>Càmbia de carnet</BotonK>
        </PanelK>
      </>
    );
  }

  const disponiblesAqui = estado.ejemplares.filter(e => e.bibliotecaId === bibliotecaId && e.estado === 'disponible' && !prestamoActivoDe(estado, e.id))
    .slice(0, 4).map(e => ({ c: e.codigo, nota: tituloDeEjemplar(estado, e.id).titulo.slice(0, 20) }));
  const conIsbn = estado.titulos.find(t => t.isbn && estado.ejemplares.filter(e => e.tituloId === t.id && e.bibliotecaId === bibliotecaId && e.estado === 'disponible').length > 0);
  const otro = estado.ejemplares.find(e => e.bibliotecaId !== bibliotecaId && e.estado === 'disponible');
  const ejemplos = [
    ...disponiblesAqui,
    ...(conIsbn ? [{ c: conIsbn.isbn!, nota: 'ISBN (alternativa)' }] : []),
    ...(otro ? [{ c: otro.codigo, nota: 'auta bibliotèca' }] : []),
  ];

  const confirmar = (e: Ejemplar) => {
    const r = prestar(estado, { quioscoId, carnet, codigoEjemplar: e.codigo, hoy: HOY });
    if (!r.ok) { setError(r.mensaje); return; }
    set(r.estado); setError('');
    const t = tituloDeEjemplar(r.estado, e.id);
    setHecho({ titulo: t.titulo, autor: t.autor, vence: r.prestamo.vence });
    avisar('ok', 'Prèstec enregistrat.');
  };

  return (
    <>
      {cabecera}
      <PanelK>
        <CarnetValido l={id.lector} activosTotal={id.activosTotal}
          extra={<span className="shrink-0"><EtiquetaK tono="neutro">{id.activosTotal}/{b.maxActivos}</EtiquetaK></span>} />
        {listaActivos}
        {!elegido ? (
          <>
            <EscanerK key={candidatos ? 'c' : 'e'} etiqueta="Còdi der exemplar o ISBN" boton="Cercar exemplar" ejemplos={candidatos ? [] : ejemplos} onLeer={c => {
              const l = leerCodigoQuiosco(estado, bibliotecaId, c, 'prestec');
              setError(''); setCandidatos(null);
              if (l.tipo === 'ejemplar') return setElegido(l.ejemplar);
              if (l.tipo === 'isbn') {
                if (l.candidatos.length === 0) return setError('Non i a cap exemplar disponible d’aguest ISBN en aguesta bibliotèca.');
                if (l.candidatos.length === 1) return setElegido(l.candidatos[0]);
                return setCandidatos(l.candidatos);
              }
              setError('Non trobam cap exemplar damb aguest còdi.');
            }} />
            {candidatos && <ElegirEjemplar candidatos={candidatos} onElegir={e => { setElegido(e); setCandidatos(null); }} />}
          </>
        ) : (
          <div className="flex gap-4 rounded-2xl bg-[var(--k-sup2)] p-3 ring-1 ring-[var(--k-borde)]">
            <Portada titulo={tituloDeEjemplar(estado, elegido.id).titulo} color={tituloDeEjemplar(estado, elegido.id).color} className="w-20 shrink-0 self-start" />
            <div className="min-w-0 flex-1">
              <p className="font-bold">{tituloDeEjemplar(estado, elegido.id).titulo}</p>
              <p className="text-sm text-[var(--k-suave)]">{tituloDeEjemplar(estado, elegido.id).autor}</p>
              <p className="mt-1 font-mono text-xs text-[var(--k-suave)]">{elegido.codigo} · {biblioteca(estado, elegido.bibliotecaId).nombre}</p>
              <p className="mt-1 text-xs text-[var(--k-suave)]">Tornar abans deth {fechaLarga(sumarDias(HOY, b.duracionDias))}</p>
            </div>
          </div>
        )}
        {elegido && (
          <div className="mt-3 flex flex-col gap-2">
            <BotonK onClick={() => confirmar(elegido)}><Check size={18} /> Prestar aguest exemplar</BotonK>
            <BotonK variante="tinte" onClick={() => { setElegido(null); setError(''); }}>Un aute libre</BotonK>
          </div>
        )}
        {error && <div className="mt-3"><AvisoK>{error}</AvisoK></div>}
        <BotonK variante="enlace" className="mt-2" onClick={cambiarCarnet}>Càmbia de carnet</BotonK>
      </PanelK>
    </>
  );
}

/* ---------------- Devolución: un paso, sin carnet ---------------- */

function Retorn({ quioscoId, bibliotecaId, codigoInicial, onAtras }: { quioscoId: string; bibliotecaId: BibliotecaId; codigoInicial: string; onAtras: () => void }) {
  const { estado, set, avisar } = useDemo();
  const [resultado, setResultado] = useState<{ destino: string; tituloId: string; fuera: boolean } | null>(null);
  const [candidatos, setCandidatos] = useState<Ejemplar[] | null>(null);
  const [error, setError] = useState('');
  const [valorando, setValorando] = useState<'no' | 'si' | 'hecho'>('no');
  const [carnet, setCarnet] = useState('');
  const [errorVal, setErrorVal] = useState('');
  const auto = useRef(false);

  const registrar = (codigo: string) => {
    const r = devolver(estado, { quioscoId, codigoEjemplar: codigo, hoy: HOY });
    if (!r.ok) return setError(r.mensaje);
    set(r.estado); setError(''); setCandidatos(null);
    setResultado({ destino: r.destino, tituloId: r.ejemplar.tituloId, fuera: r.ejemplar.estado === 'perdido' || r.ejemplar.estado === 'deteriorado' });
    avisar('ok', 'Retorn enregistrat.');
  };
  const leer = (c: string) => {
    const l = leerCodigoQuiosco(estado, bibliotecaId, c, 'retorn');
    setError(''); setCandidatos(null);
    if (l.tipo === 'ejemplar') return registrar(l.ejemplar.codigo);
    if (l.tipo === 'isbn') {
      if (l.candidatos.length === 0) return setError('Non i a cap prèstec actiu d’aguest ISBN en aguesta bibliotèca.');
      if (l.candidatos.length === 1) return registrar(l.candidatos[0].codigo);
      return setCandidatos(l.candidatos);
    }
    setError('Non trobam cap exemplar damb aguest còdi.');
  };
  // Desde «Estat» llega con el código del ejemplar y se registra directamente.
  useEffect(() => {
    if (codigoInicial && !auto.current) { auto.current = true; leer(codigoInicial); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codigoInicial]);

  const otraVez = () => { setResultado(null); setValorando('no'); setCarnet(''); setErrorVal(''); };

  if (resultado) {
    const t = estado.titulos.find(x => x.id === resultado.tituloId)!;
    return (
      <>
        <CabeceraPaso paso={2} total={2} titulo="Retorn" subtitulo="Retorn enregistrat." onAtras={otraVez} />
        <PanelK>
          <div className="text-center">
            <CheckCircle2 size={48} className={`mx-auto ${resultado.fuera ? 'text-[var(--k-estat)]' : 'text-[var(--k-acc)]'}`} />
            <p className="mt-2 font-serif text-2xl font-bold">Retorn enregistrat</p>
            <p className="font-semibold">{t.titulo}</p>
            <p className={`mt-3 flex items-start justify-center gap-2 rounded-2xl px-3 py-2 text-sm font-semibold ${resultado.fuera ? 'bg-[#efb04a]/15 text-[#f7d08a]' : `${TINTE} text-[var(--k-texto)]`}`}>
              <MapPin size={16} className="mt-0.5 shrink-0" /> {resultado.destino}
            </p>
          </div>
          {valorando !== 'hecho' && (
            <div className="mt-5 rounded-2xl bg-[var(--k-sup2)] p-4">
              <p className="font-bold">Qué t’a semblat aguest libre?</p>
              {valorando === 'no' ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  <BotonK variante="tinte" onClick={() => setValorando('si')}><Star size={16} /> Valorar</BotonK>
                  <BotonK variante="enlace" onClick={otraVez}>Sautar</BotonK>
                </div>
              ) : (
                <div className="mt-2">
                  <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--k-suave)]">Còdi deth carnet
                    <input value={carnet} onChange={e => setCarnet(e.target.value)} placeholder="EG-000000"
                      className="min-h-11 rounded-xl bg-[var(--k-sup)] px-3 font-mono text-base text-[var(--k-texto)] uppercase ring-1 ring-[var(--k-borde)]" />
                  </label>
                  <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Estèles">
                    {[1, 2, 3, 4, 5].map(n => (
                      <button key={n} aria-label={`${n} estèles`} onClick={() => {
                        const r = valorar(estado, { quioscoId, carnet, tituloId: resultado.tituloId, estrellas: n });
                        if (!r.ok) return setErrorVal(r.mensaje);
                        set(r.estado); setValorando('hecho'); avisar('ok', 'Mercés pera tua valoracion!');
                      }} className="grid size-12 place-items-center rounded-xl bg-[var(--k-sup)] text-[var(--k-estat)] ring-1 ring-[var(--k-borde)] hover:bg-white/5">
                        <span className="text-xs font-bold">{n}</span><Star size={16} fill="currentColor" />
                      </button>
                    ))}
                  </div>
                  <p className="mt-1 text-xs text-[var(--k-suave)]">Demo: EG-000101 o EG-000108 an tornat libres en 4au.</p>
                  {errorVal && <div className="mt-2"><AvisoK>{errorVal}</AvisoK></div>}
                </div>
              )}
            </div>
          )}
          <BotonK className="mt-4 w-full" onClick={otraVez}>Tornar un aute libre</BotonK>
        </PanelK>
      </>
    );
  }

  const prestadosAqui = estado.ejemplares.filter(e => e.bibliotecaId === bibliotecaId && prestamoActivoDe(estado, e.id))
    .slice(0, 5).map(e => ({ c: e.codigo, nota: tituloDeEjemplar(estado, e.id).titulo.slice(0, 20) }));
  return (
    <>
      <CabeceraPaso paso={1} total={2} titulo="Retorn" subtitulo="Escaneja era etiqueta der exemplar. Non cau eth carnet." onAtras={onAtras} />
      <PanelK>
        <div className="mb-4 flex items-start gap-3">
          <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${TINTE} text-[var(--k-acc)]`}><Undo2 size={22} /></span>
          <div>
            <p className="text-lg font-bold text-[var(--k-acc)]">Torna eth libre</p>
            <p className="text-xs text-[var(--k-suave)]">Cada exemplar a eth sòn còdi: se registre en un solet pas. Er ISBN tanben se pòt escanejar.</p>
          </div>
        </div>
        <EscanerK etiqueta="Còdi der exemplar o ISBN" boton="Enregistrar eth retorn" ejemplos={candidatos ? [] : prestadosAqui} onLeer={leer} />
        {candidatos && <ElegirEjemplar candidatos={candidatos} onElegir={e => registrar(e.codigo)} />}
        {error && <div className="mt-3"><AvisoK>{error}</AvisoK></div>}
      </PanelK>
    </>
  );
}

/* ---------------- Estado del lector ---------------- */

function Estat({ quioscoId, bibliotecaId, alIdentificar, tornar, onAtras }:
  { quioscoId: string; bibliotecaId: BibliotecaId; alIdentificar: () => void; tornar: (codigo: string) => void; onAtras: () => void }) {
  const { estado, set, avisar } = useDemo();
  const [carnet, setCarnet] = useState<string | null>(null);
  const [error, setError] = useState('');
  if (!carnet) {
    return (
      <>
        <CabeceraPaso paso={1} total={2} titulo="Estat" subtitulo="Escaneja eth carnet entà consultar es tòns prèstes." onAtras={onAtras} />
        <PasoCarnet titulo="Consulta es tòns prèstes" subtitulo="Escaneja damb eth lector o introdusís eth còdi." icono={<CalendarClock size={22} />}
          boton="Consultar estat" error={error} bibliotecaId={bibliotecaId} onCarnet={c => {
            const r = identificar(estado, quioscoId, c, HOY);
            if (!r.ok) return setError(r.mensaje);
            setError(''); setCarnet(c); alIdentificar();
          }} />
      </>
    );
  }
  const id = identificar(estado, quioscoId, carnet, HOY);
  if (!id.ok) return <AvisoK>{id.mensaje}</AvisoK>;
  const b = biblioteca(estado, bibliotecaId);
  const historial = estado.prestamos.filter(p => p.lectorId === id.lector.id && p.bibliotecaId === bibliotecaId && p.estado === 'devuelto')
    .sort((a, c) => c.fecha.localeCompare(a.fecha)).slice(0, 50);
  const enOtra = id.activosTotal - id.activosAqui.length;

  return (
    <>
      <CabeceraPaso paso={2} total={2} titulo="Estat" subtitulo="Escaneja eth carnet entà consultar es tòns prèstes." onAtras={() => setCarnet(null)} />
      <PanelK>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold tracking-widest text-[var(--k-acc)] uppercase">Eth tòn estat</p>
            <p className="font-serif text-2xl font-bold">Adiu, {nombrePublico(id.lector)}</p>
          </div>
          <BotonK variante="enlace" onClick={() => setCarnet(null)}><X size={16} /> Tancar</BotonK>
        </div>
        <h3 className="mb-2 flex items-center gap-2 font-serif text-xl font-bold">Prèstes actius <EtiquetaK>{id.activosAqui.length}</EtiquetaK></h3>
        {id.activosAqui.length === 0 && <p className="text-sm text-[var(--k-suave)]">Cap prèstec actiu en aguesta bibliotèca.</p>}
        <ul className="space-y-2">
          {id.activosAqui.map(p => {
            const t = tituloDeEjemplar(estado, p.ejemplarId);
            const dias = diasEntre(HOY, p.vence);
            const puede = dias >= 0 && p.prorrogas < b.maxProrrogas;
            return (
              <li key={p.id} className="rounded-2xl bg-[var(--k-sup2)] p-4 ring-1 ring-[var(--k-borde)]">
                <p className="font-bold">{t.titulo}</p>
                <p className="text-sm text-[var(--k-suave)]">Prestat eth {fechaLarga(p.fecha)} · Vencís eth {fechaLarga(p.vence)}{p.prorrogas ? ' · ja prorrogat' : ''}</p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  {dias < 0 ? <EtiquetaK tono="error">{-dias} dies de retard</EtiquetaK>
                    : <span className={`text-sm font-semibold ${dias <= 2 ? 'text-[#f7cf85]' : 'text-[#7fe0b0]'}`}>{dias} dies restants</span>}
                  <div className="flex gap-2">
                    <BotonK disabled={!puede} title={!puede ? (dias < 0 ? 'Vençut' : 'Ja prorrogat') : undefined} className="min-h-11 px-4" onClick={() => {
                      const r = renovar(estado, { quioscoId, carnet, prestamoId: p.id, hoy: HOY });
                      if (!r.ok) return avisar('error', r.mensaje);
                      set(r.estado); avisar('ok', `Prorrogat enquia eth ${fechaLarga(r.prestamo.vence)}.`);
                    }}>Prorrogar</BotonK>
                    <BotonK variante="tinte" onClick={() => tornar(ejemplar(estado, p.ejemplarId).codigo)}>Tornar</BotonK>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        {enOtra > 0 && <p className="mt-2 flex items-center gap-1.5 text-sm text-[var(--k-suave)]"><Library size={15} /> {enOtra} prèstec{enOtra > 1 ? 's' : ''} actiu{enOtra > 1 ? 's' : ''} ena auta bibliotèca (compten entath limit).</p>}
        <h3 className="mt-6 mb-2 font-serif text-xl font-bold">Istòria personau</h3>
        {historial.length === 0 ? <p className="text-sm text-[var(--k-suave)]">Encara non i a libres tornadi.</p> : (
          <ul className="divide-y divide-[var(--k-borde)]">
            {historial.map(p => (
              <li key={p.id} className="py-2">
                <p className="font-semibold">{tituloDeEjemplar(estado, p.ejemplarId).titulo}</p>
                <p className="text-xs text-[var(--k-suave)]">Retornat eth {fechaLarga(p.devuelto!)}</p>
              </li>
            ))}
          </ul>
        )}
      </PanelK>
    </>
  );
}
