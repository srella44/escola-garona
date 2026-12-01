/*
 * Pantalla «Ia ua version naua»: a pantalla completa y sin forma de cerrarla (la app vieja ya no puede
 * guardar: la API la rechaza). Un solo botón, «Actualizar ara». Estilos en línea (por CSSOM, que la CSP
 * permite; nada de <style>) con `colores` para que cada app ponga los suyos sin depender de su Tailwind.
 */
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { TEXTOS } from './index';
import type { Actualizador, Estado } from './navegador';

export interface Colores {
  fondo: string;
  superficie: string;
  tinta: string;
  suau: string;
  /** Botón principal (fondo) y su texto. */
  accion: string;
  textoAccion: string;
  /** Aviso de cambios sin sauvar. */
  aviso: string;
  avisoFondo: string;
}

const PREDETERMINADOS: Colores = {
  fondo: '#f3f5f2', superficie: '#ffffff', tinta: '#17241f', suau: '#5b6b64',
  accion: '#c94e1f', textoAccion: '#ffffff', aviso: '#9a5a00', avisoFondo: '#fdf0dc',
};

export function useActualizacion(a: Actualizador): Estado {
  return useSyncExternalStore(a.suscribir, a.estado, a.estado);
}

/** Marca (o desmarca) cambios sin sauvar de una pantalla mientras está montada. */
export function useSinSauvar(a: Actualizador, clave: string, hay: boolean) {
  useEffect(() => { a.sinSauvar(clave, hay); }, [a, clave, hay]);
  useEffect(() => () => a.sinSauvar(clave, false), [a, clave]);
}

export function PantallaActualizacion({ actualizador, ocupado = false, marca, colores }: {
  actualizador: Actualizador;
  /** Hay un guardado en curso: se espera a que acabe antes de dejar recargar. */
  ocupado?: boolean;
  /** Logo de la app (arriba). */
  marca?: ReactNode;
  colores?: Partial<Colores>;
}) {
  const e = useActualizacion(actualizador);
  const boton = useRef<HTMLButtonElement>(null);
  const icono = useRef<SVGSVGElement>(null);
  const visible = e.fase !== 'al-dia';
  const gira = e.fase === 'actualizant';
  useEffect(() => { if (visible) boton.current?.focus(); }, [visible]);
  // Detrás no se desplaza nada mientras la pantalla está puesta.
  useEffect(() => {
    if (!visible) return;
    const h = document.documentElement;
    const antes = h.style.overflow;
    h.style.overflow = 'hidden';
    return () => { h.style.overflow = antes; };
  }, [visible]);
  // Giro del icono con Web Animations (sin <style> en línea: la CSP de las apps no lo deja).
  useEffect(() => {
    const el = icono.current;
    if (!gira || !el?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const an = el.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 1200, iterations: Infinity });
    return () => an.cancel();
  }, [gira, visible]);
  if (!visible) return null;
  const c = { ...PREDETERMINADOS, ...colores };
  const actualizant = e.fase === 'actualizant';
  // Tras recargar aún llega la versión vieja: se reintenta solo (y el botón deja hacerlo ya).
  const reintentando = actualizant && e.espera !== null;
  const desactivado = ocupado || (actualizant && !reintentando);
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="actualizacion-titulo" aria-describedby="actualizacion-cuerpo" data-testid="actualizacion"
      onKeyDown={ev => { if (ev.key === 'Tab') { ev.preventDefault(); boton.current?.focus(); } }}
      style={{
        position: 'fixed', inset: 0, zIndex: 2147483000, display: 'grid', placeItems: 'center', overflowY: 'auto',
        padding: 'max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom))', background: c.fondo, color: c.tinta,
      }}>
      <div style={{ width: '100%', maxWidth: 420, textAlign: 'center', background: c.superficie, borderRadius: 24, padding: '32px 24px 24px', boxShadow: '0 10px 30px rgba(0,0,0,.08)' }}>
        {marca && <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>{marca}</div>}
        <div aria-hidden style={{ margin: '0 auto 16px', width: 64, height: 64, borderRadius: 999, display: 'grid', placeItems: 'center', background: c.fondo, color: c.accion }}>
          <svg ref={icono} width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" />
          </svg>
        </div>
        <h1 id="actualizacion-titulo" style={{ margin: 0, fontSize: 26, lineHeight: 1.2, fontWeight: 900 }}>{actualizant ? TEXTOS.actualizant : TEXTOS.titulo}</h1>
        <div id="actualizacion-cuerpo" style={{ margin: '12px 0 0', fontSize: 16, lineHeight: 1.45, color: c.suau }}>
          {reintentando ? <p style={{ margin: 0 }}>{TEXTOS.publicant}</p> : <><p style={{ margin: 0 }}>{TEXTOS.cuerpo}</p>{!e.sinSauvar && <p style={{ margin: '4px 0 0', fontWeight: 700 }}>{TEXTOS.guardados}</p>}</>}
          {e.sinSauvar && (
            <p data-testid="actualizacion-sin-sauvar" style={{ margin: '12px 0 0', padding: '10px 12px', borderRadius: 12, fontSize: 14, fontWeight: 700, color: c.aviso, background: c.avisoFondo }}>
              {TEXTOS.sinSauvar}
            </p>
          )}
        </div>
        <button ref={boton} type="button" disabled={desactivado} aria-busy={desactivado || undefined} onClick={() => void actualizador.actualizar()}
          style={{
            marginTop: 24, width: '100%', minHeight: 56, border: 0, borderRadius: 16, fontSize: 19, fontWeight: 800, fontFamily: 'inherit',
            background: c.accion, color: c.textoAccion, opacity: desactivado ? 0.7 : 1, cursor: desactivado ? 'progress' : 'pointer',
          }}>
          {ocupado ? TEXTOS.sauvant : actualizant && !reintentando ? TEXTOS.actualizant : TEXTOS.boton}
        </button>
      </div>
    </div>
  );
}
