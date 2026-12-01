/*
 * Pie con los créditos (misma estructura que los de Mister y TUTOR-ia): franja verde oscuro a todo el ancho,
 * en una fila en escritorio y apilada en el móvil, texto en mayúsculas espaciadas.
 *   © y versión · «Prètzhèt» pasando lista: «Pendent» → «✓ Present» cuando el pie se ve ·
 *   «Desvolopat per» grabado por el láser y el logo animado · «Tornar naut ↑».
 * CSP estricta: solo clases (animaciones en index.css, sin `style`), y con «reducir movimiento» todo sale quieto.
 * `relleno`: deja sitio a la barra inferior fija del móvil (la franja se ve por debajo de ella).
 */
import { useEffect, useRef, useState } from 'react';
import logoPretzhet from '../public/pretzhet-digitau.webp';

declare const __VERSION__: string;
const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : '';
const DEMO = import.meta.env.MODE === 'demo';

export function Creditos({ relleno = false }: { relleno?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  // El grabado y el «Present» empiezan cuando el pie se ve.
  const [visible, setVisible] = useState(false);
  const [present, setPresent] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) { setVisible(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); io.disconnect(); } }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return;
    const quieto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (quieto) { setPresent(true); return; }
    const t = window.setTimeout(() => setPresent(true), 700);
    return () => window.clearTimeout(t);
  }, [visible]);

  const texto = 'text-[11px] font-semibold uppercase tracking-[0.14em] text-white/65';
  return (
    <footer ref={ref} className={`creditos border-t-4 border-bosc bg-[#0f3328] ${relleno ? 'pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0' : 'pb-[env(safe-area-inset-bottom)]'}`}>
      <div className="flex w-full flex-col items-center gap-4 px-4 py-6 text-center md:flex-row md:justify-between md:px-8 md:text-left">
        <p className={`${texto} order-3 md:order-none`}>
          © {new Date().getFullYear()} Prètzhèt Digitau · Val d’Aran
          <span className="block text-white/40">{DEMO ? `AEE v${VERSION} · demo` : `AEE v${VERSION}`}</span>
        </p>
        {/* Pasar lista: el botón de la app, con Prètzhèt en la lista. */}
        <span className="order-1 inline-flex items-center gap-2.5 rounded-[14px] border border-white/15 bg-white/5 py-1.5 pl-3.5 pr-1.5 md:order-none"
          role="img" aria-label={present ? 'Prètzhèt: present' : 'Prètzhèt: pendent'}>
          <span className="text-sm font-bold text-white" aria-hidden>Prètzhèt</span>
          <span aria-hidden className={`passa-lista inline-flex min-h-9 min-w-[6.5rem] items-center justify-center gap-1.5 rounded-[10px] px-3 text-[13px] font-extrabold ${present ? 'present bg-ok-clar text-white' : 'bg-white/10 text-white/70'}`}>
            {present ? <><span className="text-sm">✓</span> Present</> : 'Pendent'}
          </span>
        </span>
        <div className="order-2 flex items-center gap-2.5 md:order-none">
          <span className={`relative inline-block ${texto}`}>
            <span className="text-white/15" aria-hidden>Desvolopat per</span>
            <span className={`grabat absolute inset-0 whitespace-nowrap text-white ${visible ? 'grabant' : ''}`}>Desvolopat per</span>
          </span>
          {/* Animación del láser (del GIF original). Invertido para que se vea sobre el verde oscuro; aparece al acabar el grabado. */}
          <img src={logoPretzhet} alt="Prètzhèt Digitau" width={452} height={202} className={`logo-fosc firma h-11 w-auto ${visible ? 'firmant' : ''}`} loading="lazy" />
        </div>
        <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })} className={`${texto} order-4 min-h-11 hover:text-white md:order-none`}>Tornar naut ↑</button>
      </div>
    </footer>
  );
}
