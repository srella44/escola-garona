import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Download, Printer } from 'lucide-react';
import { fechaTxt, type Ahora, type DocumentoPago } from '@garona/reglas-aee';
import logoAee from '../../public/logo-aee.png?inline';
import { Boton } from '../ui';

/*
 * Documento de pago a pantalla completa, optimizado para imprimir (`window.print`, con `@media print`
 * en index.css: solo se imprime el documento, en A4) y con «Baixar PDF» (pdf-lib, cargado al pedirlo).
 * El contenido sale de las reglas (`documentoLiquidacion`, `documentoResumenMes`): igual en la página
 * y en el PDF.
 */

/** «Generat eth dijaus 26 de noveme a 17:40 per …» (hora de negocio del servidor). */
export const pieDocumento = (ahora: Ahora, quien: string) => `Generat eth ${fechaTxt(ahora.fecha).toLowerCase()} a ${ahora.hora} per ${quien}`;

/** Clases de una celda: el IBAN se parte (letra fija), las cifras y estados no; el texto (1.ª columna, actividad, motivo), sí. */
function celda(columna: string | undefined, derecha: boolean, j: number) {
  if (columna === 'IBAN') return 'break-all font-mono text-[10px] sm:text-[11px]';
  if (derecha) return 'whitespace-nowrap text-right tabular-nums';
  if (j === 0 || columna === 'Activitat' || columna === 'Motiu') return 'break-words';
  return 'whitespace-nowrap';
}

export function VistaDocumento({ doc, cerrar }: { doc: DocumentoPago; cerrar: () => void }) {
  const [pdf, setPdf] = useState<'' | 'fent' | 'fet' | 'error'>('');
  const cerrarRef = useRef(cerrar);
  cerrarRef.current = cerrar;
  // Mientras se ve el documento, la app de detrás no se pinta (index.css); al volver, a donde se estaba.
  useEffect(() => {
    const previo = document.title;
    const y = window.scrollY;
    document.title = doc.fichero;
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrarRef.current(); };
    document.addEventListener('keydown', tecla);
    window.scrollTo({ top: 0 });
    return () => { document.title = previo; document.removeEventListener('keydown', tecla); window.setTimeout(() => window.scrollTo({ top: y }), 0); };
  }, [doc]);
  const baixar = async () => {
    setPdf('fent');
    try {
      const { descargarPdf } = await import('../pdfPago');
      await descargarPdf(doc);
      setPdf('fet');
    } catch (e) {
      console.error(e);
      setPdf('error');
    }
  };
  return createPortal(
    <div className="doc-impresion min-h-dvh bg-fons" role="dialog" aria-modal="true" aria-label={`${doc.titulo} · ${doc.subtitulo}`}>
      <div className="sticky top-0 z-10 border-b border-linha bg-superficie/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-[210mm] items-center gap-2 px-4 py-2">
          <button type="button" onClick={cerrar} className="-ml-2 flex min-h-11 min-w-0 flex-1 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-suau hover:text-tinta">
            <ArrowLeft size={18} aria-hidden className="shrink-0" /> <span className="truncate">Tornar</span>
          </button>
          <Boton variante="secundario" className="px-3" onClick={() => window.print()}><Printer size={16} aria-hidden /> Imprimir</Boton>
          <Boton className="px-3" disabled={pdf === 'fent'} onClick={() => void baixar()}><Download size={16} aria-hidden /> {pdf === 'fent' ? 'Hènt…' : 'PDF'}</Boton>
        </div>
        {(pdf === 'fet' || pdf === 'error') && (
          <p role="status" className={`mx-auto max-w-[210mm] px-4 pb-2 text-xs font-semibold ${pdf === 'fet' ? 'text-ok' : 'text-error'}`}>{pdf === 'fet' ? 'PDF baishat.' : 'Non s’a podut hèr eth PDF. Torna-i a ensajar o imprimís-lo.'}</p>
        )}
      </div>
      <article data-testid="document-pagament" className="mx-auto my-4 max-w-[210mm] bg-white px-4 py-5 text-tinta shadow-sm ring-1 ring-linha sm:px-8 sm:py-8 print:m-0 print:max-w-none print:p-0 print:shadow-none print:ring-0">
        <header className="flex items-start justify-between gap-4">
          <img src={logoAee} alt={doc.entidad.nombre} className="h-12 w-auto sm:h-14" />
          <div className="min-w-0 text-right text-xs text-suau sm:text-sm">
            <p className="font-bold text-tinta">{doc.entidad.nombre}</p>
            {doc.entidad.nif && <p>NIF {doc.entidad.nif}</p>}
            {doc.entidad.direccion && <p>{doc.entidad.direccion}</p>}
            <p>{doc.temporada}</p>
          </div>
        </header>
        <div className="mt-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-linha pb-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-tight tracking-tight">{doc.titulo}</h1>
            <p className="text-base text-suau">{doc.subtitulo}</p>
          </div>
          {doc.conIban && <p className="text-xs font-bold text-error">Damb IBAN complèt · document confidenciau</p>}
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          {doc.datos.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[11px] font-bold uppercase tracking-wide text-suau">{k}</dt>
              <dd className={`break-words ${k === 'IBAN' ? 'font-mono text-[13px]' : 'font-semibold'}`}>{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 flex items-baseline justify-between gap-3 rounded-xl border border-linha bg-fons px-4 py-2.5 print:bg-white">
          <span className="text-sm font-bold text-suau">{doc.total.t}</span>
          <b className="text-xl text-bosc" data-testid="document-total">{doc.total.v}</b>
        </p>
        {doc.tablas.map(t => (
          <section key={t.titulo} className="mt-5 break-inside-avoid-page">
            <h2 className="mb-1 text-sm font-bold">{t.titulo}</h2>
            {/* En el móvil, columnas a su medida (cifras y estados sin partir; el IBAN se parte); en papel, anchos fijos. */}
            <table className="w-full border-collapse text-[11px] sm:table-fixed sm:text-xs print:table-fixed">
              <colgroup>{t.columnas.map(c => <col key={c.t} className="sm:w-[var(--w)] print:w-[var(--w)]" style={{ ['--w' as string]: `${c.ancho}%` }} />)}</colgroup>
              <thead>
                <tr className="bg-fons text-suau print:bg-white">
                  {t.columnas.map((c, j) => <th key={c.t} scope="col" className={`px-1.5 py-1.5 font-bold ${j ? 'whitespace-nowrap' : ''} ${c.derecha ? 'text-right' : 'text-left'}`}>{c.t}</th>)}
                </tr>
              </thead>
              <tbody>
                {t.filas.map((f, i) => (
                  <tr key={i} className="border-b border-linha">
                    {f.map((c, j) => <td key={j} className={`px-1.5 py-1 align-top ${celda(t.columnas[j]?.t, !!t.columnas[j]?.derecha, j)}`}>{c}</td>)}
                  </tr>
                ))}
                {!t.filas.length && <tr><td colSpan={t.columnas.length} className="px-1.5 py-2 text-suau">{t.vacio ?? '—'}</td></tr>}
              </tbody>
              {t.pie && (
                <tfoot>
                  <tr className="bg-fons font-bold print:bg-white">
                    {t.pie.map((c, j) => <td key={j} className={`px-1.5 py-1.5 ${celda(t.columnas[j]?.t, !!t.columnas[j]?.derecha, j)}`}>{c}</td>)}
                  </tr>
                </tfoot>
              )}
            </table>
          </section>
        ))}
        {doc.notas.length > 0 && <ul className="mt-5 space-y-1 text-xs text-suau">{doc.notas.map(n => <li key={n}>{n}</li>)}</ul>}
        <footer className="mt-6 border-t border-linha pt-2 text-[11px] text-suau">{doc.pie}</footer>
      </article>
    </div>,
    document.body,
  );
}
