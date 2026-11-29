import { interpretarCalendario, rectangulosRellenos, type OpsPdf, type PropuestaCalendario, type TextoPdf } from '@garona/reglas-aee';
import type { PDFDocumentProxy } from 'pdfjs-dist';

/*
 * Del PDF (ya abierto con pdfjs, en el navegador o en Node) a la propuesta de días no lectivos:
 * textos con posición (`getTextContent`) + rectángulos rellenos con su color (`getOperatorList`),
 * interpretados por las reglas puras de `@garona/reglas-aee` (plantilla del calendario de la escuela).
 * null si la primera página no parece la plantilla.
 */
export async function propuestaDePdf(doc: PDFDocumentProxy, ops: OpsPdf): Promise<PropuestaCalendario | null> {
  const pag = await doc.getPage(1);
  const [tc, ol] = await Promise.all([pag.getTextContent(), pag.getOperatorList()]);
  const textos: TextoPdf[] = [];
  for (const it of tc.items) {
    if (!('str' in it) || !it.str) continue;
    textos.push({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height || Math.abs(it.transform[3]) });
  }
  return interpretarCalendario(textos, rectangulosRellenos(ol.fnArray, ol.argsArray, ops));
}
