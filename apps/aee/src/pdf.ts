/*
 * Lectura de PDF en el navegador con pdfjs-dist, cargado SOLO en la pantalla «Calendari escolar»
 * (import dinámico: no entra en el paquete principal). La demo de un solo HTML no lo incluye
 * (`import.meta.env.MODE` es constante y el build descarta la rama): allí el PDF se abre tal cual.
 */
import type { PropuestaCalendario } from '@garona/reglas-aee';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { propuestaDePdf } from './pdfCalendario';

export const pdfDisponible = import.meta.env.MODE !== 'demo';

export async function abrirPdf(datos: ArrayBuffer): Promise<PDFDocumentProxy | null> {
  if (import.meta.env.MODE === 'demo') return null;
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  // pdfjs 6 no usa `eval`/`new Function` (la CSP del sitio no lo permite) y su worker es un fichero de /assets (mismo origen).
  return pdfjs.getDocument({ data: new Uint8Array(datos) }).promise;
}

/** Interpreta la plantilla del calendario de la escuela (null si no la reconoce). */
export async function interpretarPdf(doc: PDFDocumentProxy): Promise<PropuestaCalendario | null> {
  if (import.meta.env.MODE === 'demo') return null;
  const pdfjs = await import('pdfjs-dist');
  return propuestaDePdf(doc, pdfjs.OPS);
}

/** Texto del PDF línea a línea (los trozos con la misma altura en la página forman una línea). */
export async function textoPdf(doc: PDFDocumentProxy, maxPaginas = 6): Promise<string> {
  const lineas: string[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, maxPaginas); n++) {
    const pag = await doc.getPage(n);
    const c = await pag.getTextContent();
    const porY = new Map<number, { x: number; t: string }[]>();
    for (const it of c.items) {
      if (!('str' in it) || !it.str.trim()) continue;
      const y = Math.round(it.transform[5]);
      const fila = porY.get(y) ?? [];
      fila.push({ x: it.transform[4], t: it.str });
      porY.set(y, fila);
    }
    for (const y of [...porY.keys()].sort((a, b) => b - a)) lineas.push(porY.get(y)!.sort((a, b) => a.x - b.x).map(x => x.t).join(' '));
  }
  return lineas.join('\n');
}

/** Pinta una página en un canvas al ancho indicado (en píxeles CSS). */
export async function pintarPagina(doc: PDFDocumentProxy, n: number, canvas: HTMLCanvasElement, ancho: number) {
  const pag = await doc.getPage(n);
  const base = pag.getViewport({ scale: 1 });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const vp = pag.getViewport({ scale: (ancho / base.width) * dpr });
  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  canvas.style.width = '100%';
  canvas.style.height = 'auto';
  await pag.render({ canvas, viewport: vp }).promise;
}
