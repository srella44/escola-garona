/*
 * PDF de los documentos de pago (hoja de liquidación y resumen de transferencias) en el navegador,
 * con pdf-lib cargado SOLO al pedir el PDF (import dinámico: no entra en el paquete principal). El
 * contenido es el mismo modelo (`DocumentoPago`, reglas) que pinta la página para imprimir.
 * Nada pasa por el servidor: los IBAN completos solo están si la administración los ha pedido.
 */
import type { DocumentoPago, TablaDoc } from '@garona/reglas-aee';
import logoAee from '../public/logo-aee.png?inline';

/** Bytes de una URL `data:…;base64,…`. */
const bytesDeDataUrl = (u: string) => Uint8Array.from(atob(u.slice(u.indexOf(',') + 1)), c => c.charCodeAt(0));

const A4: [number, number] = [595.28, 841.89];
const M = 42;
/** Lo que la letra estándar (WinAnsi) no tiene: se cambia por lo más parecido. */
const EQUIV: Record<string, string> = { '−': '-', '→': '->', '⇒': '=>', '✓': 'v', ' ': ' ', ' ': ' ' };

export async function pdfDocumento(d: DocumentoPago): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${d.titulo} · ${d.subtitulo}`);
  pdf.setAuthor(d.entidad.nombre);
  pdf.setCreator('AEE Escòla Garona');
  pdf.setProducer('AEE Escòla Garona');
  const f = await pdf.embedFont(StandardFonts.Helvetica);
  const fb = await pdf.embedFont(StandardFonts.HelveticaBold);
  // El logo va dentro del paquete como `data:` (?inline): se decodifica aquí, sin `fetch` (la CSP solo deja `connect-src 'self'`).
  const logo = await pdf.embedPng(bytesDeDataUrl(logoAee));
  const posibles = new Set(f.getCharacterSet());
  const limpio = (t: string) => [...t].map(ch => (posibles.has(ch.codePointAt(0)!) ? ch : EQUIV[ch] ?? '?')).join('');
  const tinta = rgb(0.09, 0.14, 0.12);
  const suau = rgb(0.36, 0.42, 0.39);
  const bosc = rgb(0.094, 0.396, 0.298);
  const linha = rgb(0.86, 0.89, 0.87);
  const fons = rgb(0.953, 0.961, 0.949);
  const ancho = A4[0] - 2 * M;

  let page = pdf.addPage(A4);
  let y = A4[1] - M;
  const texto = (t: string, x: number, yy: number, op: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; derecha?: boolean } = {}) => {
    const fuente = op.bold ? fb : f;
    const size = op.size ?? 9;
    const s = limpio(t);
    const w = fuente.widthOfTextAtSize(s, size);
    page.drawText(s, { x: op.derecha ? x - w : x, y: yy, size, font: fuente, color: op.color ?? tinta });
  };
  const recortar = (t: string, w: number, size: number, bold = false) => {
    const fuente = bold ? fb : f;
    let s = limpio(t);
    if (fuente.widthOfTextAtSize(s, size) <= w) return s;
    while (s.length > 1 && fuente.widthOfTextAtSize(`${s}…`, size) > w) s = s.slice(0, -1);
    return `${s}…`;
  };
  const partir = (t: string, w: number, size: number) => {
    const lineas: string[] = [];
    let l = '';
    for (const p of limpio(t).split(/\s+/)) {
      const c = l ? `${l} ${p}` : p;
      if (f.widthOfTextAtSize(c, size) > w && l) { lineas.push(l); l = p; } else l = c;
    }
    if (l) lineas.push(l);
    return lineas;
  };
  const nuevaPagina = () => { page = pdf.addPage(A4); y = A4[1] - M; };
  const sitio = (h: number) => { if (y - h < M + 24) nuevaPagina(); };

  // Cabecera: logo, identidad de la AEE, temporada.
  const altoLogo = 46;
  const anchoLogo = (logo.width / logo.height) * altoLogo;
  page.drawImage(logo, { x: M, y: y - altoLogo, width: anchoLogo, height: altoLogo });
  texto(d.entidad.nombre, A4[0] - M, y - 12, { size: 11, bold: true, derecha: true });
  // Debajo del nombre: NIF, dirección (recortada al ancho que deja el logo) y temporada.
  const lineasCab = [d.entidad.nif ? `NIF ${d.entidad.nif}` : '', d.entidad.direccion ? recortar(d.entidad.direccion, ancho - anchoLogo - 20, 9) : '', d.temporada].filter(Boolean);
  lineasCab.forEach((l, i) => texto(l, A4[0] - M, y - 25 - i * 13, { color: suau, derecha: true }));
  y -= Math.max(altoLogo, 12 + lineasCab.length * 13) + 22;
  texto(d.titulo, M, y, { size: 18, bold: true });
  y -= 18;
  texto(d.subtitulo, M, y, { size: 12, color: suau });
  if (d.conIban) texto('Damb IBAN complèt · document confidenciau', A4[0] - M, y, { size: 8, bold: true, color: rgb(0.77, 0.24, 0.24), derecha: true });
  y -= 18;
  page.drawLine({ start: { x: M, y }, end: { x: A4[0] - M, y }, thickness: 0.8, color: linha });
  y -= 16;

  // Datos (dos columnas) y cifra principal.
  const col = ancho / 2;
  d.datos.forEach(([k, v], i) => {
    const x = M + (i % 2) * col;
    if (i % 2 === 0 && i) y -= 26;
    texto(k.toUpperCase(), x, y, { size: 7, bold: true, color: suau });
    texto(recortar(v, col - 10, 10), x, y - 12, { size: 10 });
  });
  y -= 40;
  page.drawRectangle({ x: M, y: y - 8, width: ancho, height: 30, color: fons, borderColor: linha, borderWidth: 0.6 });
  texto(d.total.t, M + 10, y + 3, { size: 10, bold: true, color: suau });
  texto(d.total.v, A4[0] - M - 10, y + 2, { size: 15, bold: true, color: bosc, derecha: true });
  y -= 34;

  const tabla = (t: TablaDoc) => {
    const ws = t.columnas.map(c => (c.ancho / 100) * ancho);
    const xs = ws.map((_, i) => M + ws.slice(0, i).reduce((a, b) => a + b, 0));
    const fila = (celdas: string[], op: { bold?: boolean; fondo?: boolean; color?: ReturnType<typeof rgb> } = {}) => {
      sitio(16);
      if (op.fondo) page.drawRectangle({ x: M, y: y - 4, width: ancho, height: 15, color: fons });
      celdas.forEach((c, i) => {
        const derecha = t.columnas[i]?.derecha;
        const s = recortar(c, ws[i] - 6, 8.5, op.bold);
        texto(s, derecha ? xs[i] + ws[i] - 3 : xs[i] + 3, y, { size: 8.5, bold: op.bold, color: op.color, derecha });
      });
      y -= 15;
    };
    sitio(50);
    y -= 6;
    texto(t.titulo, M, y, { size: 11, bold: true });
    y -= 16;
    const cabecera = () => fila(t.columnas.map(c => c.t), { bold: true, fondo: true, color: suau });
    cabecera();
    if (!t.filas.length) fila([t.vacio ?? '—'], { color: suau });
    for (const r of t.filas) {
      if (y - 15 < M + 24) { nuevaPagina(); cabecera(); }
      fila(r);
      page.drawLine({ start: { x: M, y: y + 11 }, end: { x: A4[0] - M, y: y + 11 }, thickness: 0.4, color: linha });
    }
    if (t.pie) fila(t.pie, { bold: true, fondo: true });
    y -= 8;
  };
  for (const t of d.tablas) tabla(t);

  if (d.notas.length) {
    sitio(30);
    y -= 4;
    for (const n of d.notas) {
      for (const l of partir(n, ancho, 8.5)) { sitio(12); texto(l, M, y, { size: 8.5, color: suau }); y -= 12; }
      y -= 2;
    }
  }

  // Pie de cada página.
  const paginas = pdf.getPages();
  paginas.forEach((p, i) => {
    page = p;
    page.drawLine({ start: { x: M, y: M - 6 }, end: { x: A4[0] - M, y: M - 6 }, thickness: 0.4, color: linha });
    texto(recortar(d.pie, ancho - 80, 7.5), M, M - 18, { size: 7.5, color: suau });
    texto(`${i + 1} / ${paginas.length}`, A4[0] - M, M - 18, { size: 7.5, color: suau, derecha: true });
  });
  return pdf.save();
}

/** Genera el PDF y lo descarga con el nombre del documento. */
export async function descargarPdf(d: DocumentoPago): Promise<void> {
  const bytes = await pdfDocumento(d);
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${d.fichero}.pdf`;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
