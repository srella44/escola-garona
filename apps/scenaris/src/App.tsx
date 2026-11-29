import { DemoProvider, useDemo } from './demo/store';
import { SesionProvider, useSesion } from './sesion';
import { BarraSuperior, FranjaDemo, MenuLateral, NavInferior } from './componentes/Marco';
import { VistaAlumno } from './vistas/VistaAlumno';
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
import { VistaAvaloracionsAdmin, VistaCentre, VistaConfig, VistaResum } from './vistas/VistaAdmin';
import { trimestre } from './demo/datos';

export default function App() {
  return <DemoProvider><SesionProvider><Marco /></SesionProvider></DemoProvider>;
}

function Marco() {
  const { aviso } = useDemo();
  const { modo } = useSesion();
  return (
    <div className="min-h-dvh">
      <FranjaDemo />
      <BarraSuperior alumnat={modo === 'alumnat'} />
      {modo === 'alumnat' ? (
        <main className="mx-auto max-w-6xl px-4 py-5"><VistaAlumno /></main>
      ) : (
        <div className="lg:flex">
          <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-72 shrink-0 flex-col bg-petroli-fosc pt-3 text-white lg:flex">
            <MenuLateral />
          </aside>
          <main className="mx-auto w-full max-w-5xl min-w-0 px-4 pt-4 pb-28 lg:px-8 lg:pt-6 lg:pb-16"><Pantalla /></main>
          <NavInferior />
        </div>
      )}
      {aviso && (
        <div role="status" className={`fixed inset-x-4 z-[70] lg:bottom-4 ${modo === 'alumnat' ? 'top-24' : 'bottom-[5.5rem]'} mx-auto max-w-md rounded-2xl px-4 py-3 text-sm font-semibold shadow-lg ${aviso.tipo === 'ok' ? 'bg-petroli text-white' : 'bg-error text-white'}`}>
          {aviso.texto}
        </div>
      )}
    </div>
  );
}

function Pantalla() {
  const { ruta, yo } = useSesion();
  // `key` por persona y pantalla: el estado local (filtros, borradores) no se arrastra.
  const k = `${yo.id}-${ruta.v}`;
  switch (ruta.v) {
    case 'inici': return <VistaInici key={k} />;
    case 'clase': return <VistaClase key={k + ruta.claseId} claseId={ruta.claseId} />;
    case 'tutoria': return <VistaClase key={k} tutoria />;
    case 'estadisticas': return <VistaEstadisticas key={k} claseId={ruta.claseId} />;
    case 'ficha': return <VistaFicha key={k + ruta.alumnoId} ruta={ruta} />;
    case 'informe': return trimestre(ruta.trimestreId).modo === 'escrita'
      ? <VistaInformeEscrito key={k + ruta.alumnoId} alumnoId={ruta.alumnoId} trimestreId={ruta.trimestreId} />
      : <VistaInforme key={k + ruta.alumnoId} alumnoId={ruta.alumnoId} trimestreId={ruta.trimestreId} />;
    case 'mesScenaris': return <VistaScenaris key={k} mios />;
    case 'scenaris': return <VistaScenaris key={k} />;
    case 'seguiment': return <VistaSeguimiento key={k + ruta.general} general={ruta.general} />;
    case 'eleccions': return <VistaElecciones key={k + (ruta.claseId ?? '') + (ruta.turnoId ?? '')} claseInicial={ruta.claseId} turnoInicial={ruta.turnoId} />;
    case 'resum': return <VistaResum key={k} />;
    case 'centre': return <VistaCentre key={k} />;
    case 'adminScenaris': return <VistaDireccion key={k} />;
    case 'adminAvaloracions': return <VistaAvaloracionsAdmin key={k} />;
    case 'config': return <VistaConfig key={k} />;
  }
}
