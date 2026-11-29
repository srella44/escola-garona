import { describe, expect, it } from 'vitest';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { claseColor, diaSemana, laborablesEntre, leerFechasAee, leerLeyenda, asignarEtiquetas, type OpsPdf } from '@garona/reglas-aee';
import { propuestaDePdf } from '../src/pdfCalendario';
// @ts-expect-error módulo CommonJS sin tipos (generador compartido con el e2e)
import { pdfCalendariFicticiu } from '../e2e/pdf-calendari-ficticiu.cjs';

/*
 * Interpretación del calendario escolar con un PDF FICTICIO (curso 2030/31) con la estructura de la
 * plantilla de la escuela. Comprobación con el PDF real: `scripts/comprobar-calendari.js` (solo en local).
 */

const FUENTES = new URL('../../../node_modules/pdfjs-dist/standard_fonts/', import.meta.url).pathname;

async function propuesta(b: Uint8Array) {
  const doc = await pdfjs.getDocument({ data: b, standardFontDataUrl: FUENTES }).promise;
  return propuestaDePdf(doc as never, pdfjs.OPS as unknown as OpsPdf);
}

describe('calendario escolar en PDF (plantilla)', () => {
  it('marca fiestas y vacaciones del curso, separa lo dudoso y lee las fechas de la AEE', async () => {
    const p = await propuesta(new Uint8Array(pdfCalendariFicticiu()));
    expect(p).not.toBeNull();
    const fechas = p!.noLectivos.map(x => x.fecha);
    const esperado = ['2030-10-11', '2030-12-06', ...laborablesEntre('2030-12-23', '2031-01-07'), '2031-02-17', ...laborablesEntre('2031-04-14', '2031-04-18'), '2031-06-24'];
    expect(fechas).toEqual(esperado);
    // Verano (agosto, después del final de curso, julio), fines de semana y el lunes con solo el texto azul: no.
    expect(fechas.some(f => f < '2030-09-01' || f.startsWith('2031-07') || f === '2031-06-23' || f === '2031-05-05')).toBe(false);
    expect(fechas.every(f => diaSemana(f) <= 5)).toBe(true);
    expect(p!.dubtosos.map(x => x.fecha)).toEqual(laborablesEntre('2031-06-09', '2031-06-13'));
    expect(p!.curso).toEqual({ inicio: '2030-09-10', fin: '2031-06-20' });
    expect(p!.aee).toEqual({ inicio: '2030-10-07', fin: '2031-06-06' });
    const motivo = (f: string) => p!.noLectivos.find(x => x.fecha === f)!.motivo;
    // La leyenda pone «11/11/29» (mes y año erróneos): la fecha sale de la cuadrícula; el nombre, de la leyenda.
    expect(motivo('2030-10-11')).toBe('Hesta ficticia');
    expect(motivo('2030-12-06')).toBe('Liure disposicion');
    expect(motivo('2031-01-07')).toBe('Vacances de Nadau');
    expect(motivo('2031-04-15')).toBe('Vacances S.Santa');
    expect(motivo('2031-06-24')).toBe('Hesta ficticia de junh');
  });

  it('un PDF que no es la plantilla → null (la pantalla vuelve a las sugerencias por texto)', async () => {
    const t = '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>\nendobj\n';
    const xref = t.length;
    const pdf = `${t}xref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    expect(await propuesta(Uint8Array.from(pdf, c => c.charCodeAt(0)))).toBeNull();
  });

  it('piezas: colores, leyenda con erratas y nota de la AEE', () => {
    expect([claseColor('#f9dcda'), claseColor('#dbe0fc'), claseColor('#b3e1d6'), claseColor('#d2e3b7'), claseColor('#f8ebd5'), claseColor('#ffffff'), claseColor('#e6e6e6')])
      .toEqual(['festiu', 'vacances', 'inici-fin', 'inici-fin', 'dubtos', null, null]);
    const l = leerLeyenda(['08/09/26 Hesta A   08/11/25 Heira B   11/090/25 Diada C']);
    expect(l).toEqual([{ dia: 8, mes: 9, etiqueta: 'Hesta A' }, { dia: 8, mes: 11, etiqueta: 'Heira B' }, { dia: 11, mes: 9, etiqueta: 'Diada C' }]);
    const e = asignarEtiquetas(['2026-09-08', '2026-10-08', '2026-09-11'], l);
    expect(Object.fromEntries(e)).toEqual({ '2026-09-08': 'Hesta A', '2026-10-08': 'Heira B', '2026-09-11': 'Diada C' });
    expect(leerFechasAee('*Gessen mercades ... AEE (5 d’octobre de 2026 e 4 de junh de 2027)')).toEqual({ inicio: '2026-10-05', fin: '2027-06-04' });
  });
});
