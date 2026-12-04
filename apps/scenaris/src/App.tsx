import { useCallback, useEffect, useRef, useState } from 'react';
import type { Docente, EstadoEscenaris } from '@garona/reglas-escenarios';
import { DatosProvider, useDatos } from './datos';
import { fuente } from './fuente';
import { mensajeError, type Perfil } from './fuente/tipos';
import { SesionProvider, useSesion } from './sesion';
import { BarraSuperior, FranjaDemo, MenuLateral, NavInferior } from './componentes/Marco';
import { Creditos } from './componentes/Creditos';
import { VistaAvalorar } from './vistas/VistaAvalorar';
import { VistaIndicador } from './vistas/VistaIndicador';
import { VistaAlumnat } from './vistas/VistaAlumnat';
import { VistaInformes } from './vistas/VistaInformes';
import { Acceso } from './vistas/Acceso';
import { WebAlumnat } from './vistas/VistaAlumno';
import { VistaInici } from './vistas/VistaInici';
import { VistaClase } from './vistas/VistaClase';
import { VistaEstadisticas } from './vistas/VistaEstadisticas';
import { VistaFicha } from './vistas/VistaFicha';
import { VistaInforme } from './vistas/VistaInforme';
import { VistaInformeEscrito } from './vistas/VistaInformeEscrito';
import { VistaSeguimiento } from './vistas/VistaSeguimiento';
import { VistaScenaris } from './vistas/VistaScenaris';
import { VistaElecciones } from './vistas/VistaElecciones';
import { VistaDireccion } from './vistas/VistaDireccion';
import { VistaConfig, VistaResum, VistaTrimestres } from './vistas/VistaAdmin';
import { VistaConsola } from './vistas/consola/Consola';
import { VistaConsolaAlumnat } from './vistas/consola/Alumnat';
import { VistaConsolaProfessorat } from './vistas/consola/Professorat';
import { VistaConsolaTutories } from './vistas/consola/Tutories';
import { VistaConsolaInformes } from './vistas/consola/Informes';
import { VistaConsolaEscenari, VistaConsolaScenaris } from './vistas/consola/Scenaris';
import { esDireccion } from '@garona/reglas-escenarios';
import { trimestreDe } from './componentes/comun';
import { PantallaActualizacion } from '@garona/actualizacion/react';
import { AvisoInstalar } from '@garona/actualizacion/instalar-react';
import { actualizador } from './version';
import { instalador } from './pwa';
import { Logo } from './componentes/Marco';
import { Boton, Cargando } from './ui';

/*
 * Dos webs en la misma app: el profesorado (raíz) y el alumnado (`/alumnat`, cerrada por defecto).
 * En la demo de un solo fichero se pasa de una a otra con la franja de arriba.
 */
export default function App() {
  const [alumnat, setAlumnat] = useState(() => typeof location !== 'undefined' && location.pathname.startsWith('/alumnat'));
  const [persona, setPersona] = useState(() => fuente.demo?.persona() ?? '');
  const demo = fuente.demo;
  const franja = demo && (
    <FranjaDemo persona={persona} personas={demo.personas} alumnat={alumnat} alAlumnat={() => setAlumnat(!alumnat)}
      alPersona={id => { demo.setPersona(id); setPersona(id); }} />
  );
  if (alumnat) return <>{franja}<WebAlumnat tornar={demo ? () => setAlumnat(false) : undefined} /><Actualizacion /></>;
  // La hoja de instalar, solo en la web del profesorado (nunca en /alumnat: aparatos compartidos).
  return <>{franja}<Profesorado key={persona} verAlumnat={() => (demo ? setAlumnat(true) : location.assign('/alumnat'))} /><Instalar /></>;
}

/** «Pati de colors» (ADR 0010) para la hoja «Ahíger era app ara pantalha d’inici» (ADR 0014). */
const COLORES_INSTALAR = {
  superficie: 'var(--color-superficie)', tinta: 'var(--color-tinta)', suau: 'var(--color-suau)', linha: 'var(--color-linha)',
  suave: 'var(--color-sorelh-suau)', accion: 'var(--color-irange)', textoAccion: 'var(--color-irange-tinta)',
};
function Instalar() {
  return <AvisoInstalar instalador={instalador} actualizador={actualizador} marca={<Logo />} colores={COLORES_INSTALAR} radio={28} />;
}

/** Colores de Scenaris («Pati de colors», ADR 0010) para la pantalla «Ia ua version naua». */
const COLORES_ACTUALIZACION = {
  fondo: 'var(--color-fons)', superficie: 'var(--color-superficie)', tinta: 'var(--color-tinta)', suau: 'var(--color-suau)',
  accion: 'var(--color-irange)', textoAccion: 'var(--color-irange-tinta)', aviso: 'var(--color-avis)', avisoFondo: 'var(--color-avis-suau)',
};

/**
 * Hay otra versión desplegada (ADR 0011): pantalla completa que obliga a actualizar. Con `ocupado` (algo se
 * está guardando) el botón espera a que acabe.
 */
function Actualizacion({ ocupado = false }: { ocupado?: boolean }) {
  return <PantallaActualizacion actualizador={actualizador} ocupado={ocupado} marca={<Logo />} colores={COLORES_ACTUALIZACION} />;
}
function ActualizacionDatos() {
  const { pendientes } = useDatos();
  return <Actualizacion ocupado={pendientes > 0} />;
}

type Carga = { f: 'cargando' } | { f: 'acceso' } | { f: 'error'; mensaje: string } | { f: 'lista'; estado: EstadoEscenaris; yo: Docente };

function Profesorado({ verAlumnat }: { verAlumnat: () => void }) {
  const [carga, setCarga] = useState<Carga>({ f: 'cargando' });
  const cargar = useCallback(async () => {
    try {
      const p = await fuente.sesion();
      if (!p) return setCarga({ f: 'acceso' });
      const r = await fuente.estado();
      setCarga({ f: 'lista', ...r });
    } catch (e) {
      setCarga({ f: 'error', mensaje: mensajeError(e) });
    }
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);
  const caducar = useCallback(() => setCarga({ f: 'acceso' }), []);
  const salir = useCallback(() => { void fuente.salir().finally(() => setCarga({ f: 'acceso' })); }, []);

  if (carga.f === 'cargando') return <><Cargando /><Actualizacion /></>;
  if (carga.f === 'acceso') return <><Acceso entrar={(_p: Perfil) => { setCarga({ f: 'cargando' }); void cargar(); }} /><Actualizacion /></>;
  if (carga.f === 'error') {
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div><p role="alert" className="font-bold text-error">{carga.mensaje}</p><Boton className="mt-3" onClick={() => void cargar()}>Tornar a ensajar</Boton></div>
        <Actualizacion />
      </div>
    );
  }
  return (
    <DatosProvider inicial={carga.estado} yo={carga.yo} alCaducar={caducar}>
      <SesionProvider salir={salir} verAlumnat={verAlumnat}><Marco /></SesionProvider>
      <ActualizacionDatos />
    </DatosProvider>
  );
}

function Marco() {
  const { aviso } = useDatos();
  return (
    <div className="min-h-dvh">
      <BarraSuperior />
      <div className="lg:flex">
        <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-72 shrink-0 flex-col border-r-2 border-linha bg-superficie/80 pt-3 lg:flex">
          <MenuLateral />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="mx-auto w-full max-w-5xl min-w-0 flex-1 px-4 pt-4 pb-4 lg:px-8 lg:pt-6"><Pantalla /></main>
          {/* Con la barra inferior o la de evaluar fijas abajo, el pie deja sitio para no quedar debajo. */}
          <Creditos relleno />
        </div>
        <NavInferior />
      </div>
      {aviso && (
        <div role="status" className={`puja pointer-events-none fixed inset-x-4 top-[4.5rem] z-[70] mx-auto max-w-md rounded-3xl px-4 py-3 text-sm font-bold shadow-lg lg:top-auto lg:bottom-4 ${aviso.tipo === 'ok' ? 'bg-tinta text-white' : 'bg-error text-white'}`}>
          {aviso.texto}
        </div>
      )}
    </div>
  );
}

/** Pantallas de primer nivel: al entrar en una, se vuelve a leer el estado (lo que han hecho los demás). */
const PRIMER_NIVEL = new Set(['inici', 'avalorar', 'alumnat', 'informes', 'tutoria', 'eleccions', 'seguiment', 'mesScenaris', 'scenaris', 'consola', 'cAlumnat', 'cProfessorat', 'cTutories', 'cScenaris', 'cInformes', 'cWeb', 'cTrimestres', 'resum', 'config']);

function Pantalla() {
  const { ruta } = useSesion();
  const { estado, yo, recargar } = useDatos();
  const nivel = PRIMER_NIVEL.has(ruta.v) ? ruta.v : null;
  const primera = useRef(true);
  useEffect(() => {
    if (primera.current) { primera.current = false; return; }
    if (nivel && fuente.modo === 'api') void recargar();
  }, [nivel, recargar]);
  // Al volver a la pestaña (y cada 2 minutos con ella visible), datos frescos.
  useEffect(() => {
    if (fuente.modo !== 'api') return;
    const alVolver = () => { if (document.visibilityState === 'visible') void recargar(); };
    document.addEventListener('visibilitychange', alVolver);
    const t = window.setInterval(alVolver, 120_000);
    return () => { document.removeEventListener('visibilitychange', alVolver); window.clearInterval(t); };
  }, [recargar]);
  // `key` por persona y pantalla: el estado local (filtros, borradores) no se arrastra.
  const k = `${yo.id}-${ruta.v}`;
  switch (ruta.v) {
    case 'inici': return <VistaInici key={k} />;
    case 'clase': return <VistaClase key={k + ruta.claseId} claseId={ruta.claseId} />;
    case 'tutoria': return <VistaClase key={k} tutoria />;
    case 'estadisticas': return <VistaEstadisticas key={k} claseId={ruta.claseId} />;
    case 'ficha': return <VistaFicha key={k + ruta.alumnoId} ruta={ruta} />;
    case 'informe': return trimestreDe(estado, ruta.trimestreId).modo === 'escrita'
      ? <VistaInformeEscrito key={k + ruta.alumnoId} alumnoId={ruta.alumnoId} trimestreId={ruta.trimestreId} />
      : <VistaInforme key={k + ruta.alumnoId} alumnoId={ruta.alumnoId} trimestreId={ruta.trimestreId} />;
    case 'mesScenaris': return <VistaScenaris key={k} mios />;
    case 'scenaris': return <VistaScenaris key={k} />;
    case 'seguiment': return <VistaSeguimiento key={k + ruta.general} general={ruta.general} />;
    case 'eleccions': return <VistaElecciones key={k + (ruta.claseId ?? '') + (ruta.turnoId ?? '')} claseInicial={ruta.claseId} turnoInicial={ruta.turnoId} />;
    case 'consola': case 'cAlumnat': case 'cProfessorat': case 'cTutories': case 'cScenaris': case 'cEscenari': case 'cInformes': case 'cWeb': case 'cTrimestres':
    case 'resum': case 'config':
      // La Consòla es solo de la dirección (el servidor lo vuelve a comprobar en cada ruta).
      if (!esDireccion(yo)) return <VistaInici key={k} />;
      switch (ruta.v) {
        case 'consola': return <VistaConsola key={k} />;
        case 'cAlumnat': return <VistaConsolaAlumnat key={k} />;
        case 'cProfessorat': return <VistaConsolaProfessorat key={k} />;
        case 'cTutories': return <VistaConsolaTutories key={k} />;
        case 'cScenaris': return <VistaConsolaScenaris key={k} />;
        case 'cEscenari': return <VistaConsolaEscenari key={k + (ruta.id ?? 'nau')} id={ruta.id} />;
        case 'cInformes': return <VistaConsolaInformes key={k + (ruta.claseId ?? '') + (ruta.trimestreId ?? '')} claseInicial={ruta.claseId} trimestreInicial={ruta.trimestreId} />;
        case 'cWeb': return <VistaDireccion key={k} />;
        case 'cTrimestres': return <VistaTrimestres key={k} />;
        case 'resum': return <VistaResum key={k} />;
        default: return <VistaConfig key={k} />;
      }
    case 'avalorar': return <VistaAvalorar key={k} />;
    case 'indicador': return <VistaIndicador key={k + ruta.clave + ruta.rubricaId} ruta={ruta} />;
    case 'alumnat': return <VistaAlumnat key={k} />;
    case 'informes': return <VistaInformes key={k} />;
  }
}
