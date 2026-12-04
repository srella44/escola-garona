/*
 * Hoja «Ahíger era app ara pantalha d’inici» (ADR 0014) y los pasos para cada teléfono.
 * Estilos en línea (por CSSOM: la CSP de las apps no deja <style>) con los colores y el radio de cada app.
 * Nunca tapa «Ia ua version naua»: con otra versión desplegada no sale (y la de actualizar va por encima).
 */
import { useEffect, useRef, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { TEXTOS_INSTALAR as T, type Aparato, type EstadoInstalar, type Instalador, type Plataforma } from './instalar';
import type { Actualizador } from './navegador';

export interface ColoresInstalar {
  superficie: string;
  tinta: string;
  suau: string;
  linha: string;
  /** Fondo de los números de los pasos y de los nombres de las opciones. */
  suave: string;
  accion: string;
  textoAccion: string;
}

const PREDETERMINADOS: ColoresInstalar = {
  superficie: '#ffffff', tinta: '#17241f', suau: '#5b6b64', linha: '#dce4df', suave: '#f3f5f2', accion: '#18654c', textoAccion: '#ffffff',
};

export function useInstalar(i: Instalador): EstadoInstalar {
  return useSyncExternalStore(i.suscribir, i.estado, i.estado);
}

const svg = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** Icono «Compartir» de Safari: un cuadrado con una flecha hacia arriba. */
export function IconoCompartir({ tam = '1.2em' }: { tam?: number | string }) {
  return (
    <svg role="img" aria-label={T.compartir} width={tam} height={tam} viewBox="0 0 24 24" {...svg} style={{ display: 'inline-block', verticalAlign: '-0.25em' }}>
      <path d="M8.5 9.5H7a1.5 1.5 0 0 0-1.5 1.5v8A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 17 9.5h-1.5" />
      <path d="M12 14.5V3" /><path d="M8.5 6.5 12 3l3.5 3.5" />
    </svg>
  );
}

/** Menú ⋮ del navegador de Android. */
function IconoMenu() {
  return (
    <svg role="img" aria-label={T.menu} width="1.2em" height="1.2em" viewBox="0 0 24 24" fill="currentColor" style={{ display: 'inline-block', verticalAlign: '-0.25em' }}>
      <circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" />
    </svg>
  );
}

/**
 * Pasos para instalar en un iPhone/iPad o un Android. `puedeInstalar` (Android con el aviso del navegador):
 * el texto del botón «Installar» en lugar de los pasos del menú.
 */
export function PasosInstalar({ plataforma, aparato, safari = true, puedeInstalar = false, colores }: {
  plataforma: Plataforma;
  aparato?: Aparato | null;
  safari?: boolean;
  puedeInstalar?: boolean;
  colores?: Partial<ColoresInstalar>;
}) {
  const c = { ...PREDETERMINADOS, ...colores };
  const opcion: CSSProperties = { fontWeight: 800, whiteSpace: 'nowrap' };
  const nota: CSSProperties = { display: 'block', marginTop: 2, fontSize: 13, lineHeight: 1.35, color: c.suau };
  const lista = (pasos: ReactNode[]) => (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
      {pasos.map((p, n) => (
        <li key={n} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 15, lineHeight: 1.4 }}>
          <span aria-hidden style={{ flex: 'none', width: 26, height: 26, borderRadius: 999, display: 'grid', placeItems: 'center', background: c.suave, color: c.tinta, fontSize: 13, fontWeight: 900 }}>{n + 1}</span>
          <span style={{ minWidth: 0, paddingTop: 2 }}>{p}</span>
        </li>
      ))}
    </ol>
  );
  if (plataforma === 'ios') {
    const quien = aparato === 'iPad' ? 'iPad' : 'iPhone';
    return (
      <div data-testid="instalar-pasos-ios">
        {lista([
          <>{T.iosPaso1} <span style={opcion}><IconoCompartir /> {T.compartir}</span> {T.iosPaso1Fin}</>,
          <>{T.iosPaso2} <span style={opcion}>«{T.iosOpcion}»</span>.<span style={nota}>{T.iosLengua(quien)}</span></>,
          <>{T.iosPaso3} <span style={opcion}>«{T.iosAhiger}»</span> {T.iosAhigerLengua}</>,
        ])}
        {!safari && <p data-testid="instalar-safari" style={{ margin: '12px 0 0', padding: '10px 12px', borderRadius: 12, fontSize: 14, lineHeight: 1.4, fontWeight: 700, background: c.suave }}>{T.iosNoSafari}</p>}
      </div>
    );
  }
  if (puedeInstalar) return <p style={{ margin: 0, fontSize: 15, lineHeight: 1.4 }}>{T.androidBoton}</p>;
  return (
    <div data-testid="instalar-pasos-android">
      {lista([
        <>{T.androidPaso1} <span style={opcion}><IconoMenu /></span> {T.androidPaso1Fin}</>,
        <>{T.androidPaso2} <span style={opcion}>«{T.androidOpcion1}»</span> o <span style={opcion}>«{T.androidOpcion2}»</span>.<span style={nota}>{T.androidLengua}</span></>,
        <>{T.androidPaso3}</>,
      ])}
    </div>
  );
}

/**
 * La hoja que sale al abrir la app en un teléfono o una tableta sin instalarla. Se cierra con «Ara non»
 * (también tocando fuera o con Escape) o «Non tornar a mostrar».
 */
export function AvisoInstalar({ instalador, actualizador, marca, colores, radio = 24 }: {
  instalador: Instalador;
  /** Con otra versión desplegada no sale: manda «Ia ua version naua». */
  actualizador?: Actualizador;
  marca?: ReactNode;
  colores?: Partial<ColoresInstalar>;
  radio?: number;
}) {
  const e = useInstalar(instalador);
  const leerFase = () => actualizador?.estado().fase ?? 'al-dia';
  const fase = useSyncExternalStore(actualizador?.suscribir ?? sinSuscripcion, leerFase, leerFase);
  const visible = e.visible && fase === 'al-dia' && e.plataforma !== null;
  const primero = useRef<HTMLButtonElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  // Foco en la hoja al abrirla y, al cerrarla, de vuelta adonde estaba (p. ej. el campo del PIN).
  useEffect(() => {
    if (!visible) return;
    const antes = document.activeElement as HTMLElement | null;
    primero.current?.focus();
    return () => { if (antes && document.contains(antes)) antes.focus?.(); };
  }, [visible]);
  if (!visible || !e.plataforma) return null;
  const c = { ...PREDETERMINADOS, ...colores };
  const boton: CSSProperties = { width: '100%', minHeight: 48, borderRadius: Math.min(16, radio), fontSize: 16, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer' };
  const instalarBoton = e.plataforma === 'android' && e.puedeInstalar;
  return (
    <div data-testid="instalar-aviso" onClick={ev => { if (ev.target === ev.currentTarget) instalador.araNon(); }}
      onKeyDown={ev => {
        if (ev.key === 'Escape') instalador.araNon();
        // El foco no sale de la hoja.
        if (ev.key === 'Tab') {
          const b = [...(caja.current?.querySelectorAll('button') ?? [])];
          const i = b.indexOf(document.activeElement as HTMLButtonElement);
          const sig = b[(i + (ev.shiftKey ? -1 : 1) + b.length) % b.length];
          if (sig) { ev.preventDefault(); sig.focus(); }
        }
      }}
      style={{
        position: 'fixed', inset: 0, zIndex: 2147482000, display: 'grid', placeItems: 'end center', overflowY: 'auto',
        padding: 'max(16px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom))', background: 'rgba(20, 24, 32, 0.45)',
      }}>
      <div ref={caja} role="dialog" aria-modal="true" aria-labelledby="instalar-titulo" aria-describedby="instalar-cuerpo"
        style={{ width: '100%', maxWidth: 440, background: c.superficie, color: c.tinta, borderRadius: radio, padding: '20px 20px 16px', boxShadow: '0 -6px 30px rgba(0,0,0,.18)' }}>
        {marca && <div style={{ display: 'flex', marginBottom: 12 }}>{marca}</div>}
        <h2 id="instalar-titulo" style={{ margin: 0, fontSize: 21, lineHeight: 1.2, fontWeight: 900 }}>{T.titulo}</h2>
        <p id="instalar-cuerpo" style={{ margin: '10px 0 16px', fontSize: 15, lineHeight: 1.4, color: c.suau }}>{T.cuerpo}</p>
        <PasosInstalar plataforma={e.plataforma} aparato={e.aparato} safari={e.safari} puedeInstalar={instalarBoton} colores={c} />
        <div style={{ display: 'grid', gap: 8, marginTop: 18 }}>
          {instalarBoton && (
            <button ref={primero} type="button" data-testid="instalar-boton" onClick={() => void instalador.instalar()}
              style={{ ...boton, border: 0, background: c.accion, color: c.textoAccion }}>{T.installar}</button>
          )}
          <button ref={instalarBoton ? undefined : primero} type="button" data-testid="instalar-ara-non" onClick={() => instalador.araNon()}
            style={instalarBoton ? { ...boton, border: `2px solid ${c.linha}`, background: c.superficie, color: c.tinta } : { ...boton, border: 0, background: c.accion, color: c.textoAccion }}>{T.araNon}</button>
          <button type="button" data-testid="instalar-nunca" onClick={() => instalador.nunca()}
            style={{ ...boton, minHeight: 44, border: 0, background: 'transparent', color: c.suau, fontWeight: 700, fontSize: 14, textDecoration: 'underline' }}>{T.nunca}</button>
        </div>
      </div>
    </div>
  );
}

const sinSuscripcion = () => () => undefined;
