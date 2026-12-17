/*
 * Pie con los créditos (como el de la AEE, con la estética de Scenaris): © y versión · la píldora «Prètzhèt»
 * con un contador de rúbrica que pasa de «0/4» a «4/4 ✓» (verde) cuando el pie se ve · «Desvolopat per» y el
 * logo · «Tornar naut ↑».
 * CSP estricta: solo clases (animaciones en index.css); con «reducir movimiento», todo sale quieto y completo.
 * `relleno`: deja sitio a la barra inferior fija del móvil (o a la barra de acción de evaluar).
 */
import { useEffect, useRef, useState } from 'react';
import logoPretzhet from '../../public/pretzhet-digitau.webp';

declare const __VERSION__: string;
const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : '';
const DEMO = import.meta.env.MODE === 'demo';
const PASSES = 4;

export function Creditos({ relleno = false }: { relleno?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) { setVisible(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); io.disconnect(); } }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setN(PASSES); return; }
    // Como evaluar: un indicador cada poco.
    const t = window.setInterval(() => setN(x => {
      if (x + 1 >= PASSES) window.clearInterval(t);
      return Math.min(PASSES, x + 1);
    }), 320);
    return () => window.clearInterval(t);
  }, [visible]);
  const complet = n === PASSES;

  const texto = 'text-[10px] font-extrabold uppercase tracking-[0.06em] sm:text-[11px] sm:tracking-[0.1em] text-suau';
  return (
    <footer ref={ref} className={`mt-3 border-t-2 border-linha/70 bg-superficie/40 ${relleno ? 'mb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:mb-0' : 'pb-[env(safe-area-inset-bottom)]'}`}>
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 py-3 text-left sm:px-6 lg:px-8">
        <p className={`${texto} order-3 min-w-0 flex-1 md:order-none md:flex-initial`}>
          © {new Date().getFullYear()} Prètzhèt Digitau · Val d’Aran
          <span className="block text-suau/70">{DEMO ? `Scenaris v${VERSION} · demo` : `Scenaris v${VERSION}`}</span>
        </p>
        <span className="creditos-pastilha order-1 inline-flex items-center gap-1.5 rounded-full border border-linha bg-superficie py-0.5 pr-0.5 pl-2.5 md:order-none"
          role="img" aria-label={complet ? 'Prètzhèt: 4 de 4, avalorat' : `Prètzhèt: ${n} de 4`}>
          <span className="text-xs font-black text-tinta" aria-hidden>Prètzhèt</span>
          <span aria-hidden className={`passa-lista inline-flex min-h-7 min-w-14 items-center justify-center gap-1 rounded-full px-2 text-xs font-black tabular-nums ${complet ? 'complet bg-ok text-white' : 'bg-linha text-suau'}`}>
            {n}/{PASSES}{complet && <span className="text-sm">✓</span>}
          </span>
        </span>
        <div className="order-2 flex items-center justify-end gap-1 md:order-none md:gap-2">
          <span className={`${texto} max-[440px]:sr-only`}>Desvolopat per</span>
          <img src={logoPretzhet} alt="Prètzhèt Digitau" width={452} height={202} className={`firma h-8 w-auto ${visible ? 'firmant' : ''}`} loading="lazy" />
        </div>
        <span aria-hidden className="order-2 basis-full md:hidden" />
        <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
          className={`${texto} order-4 min-h-11 hover:text-tinta md:order-none`}>Tornar naut ↑</button>
      </div>
    </footer>
  );
}
