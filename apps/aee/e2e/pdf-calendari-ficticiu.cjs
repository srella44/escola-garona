/*
 * PDF FICTICIO con la misma estructura que la plantilla del calendario escolar de la escuela
 * (12 tablas de mes de agosto a julio, columna «Set.» + Dl..Dg, celdas rellenas de color, leyenda
 * «Hèstes e diades» con erratas en el año y nota al pie con las fechas de la AEE). Curso 2030/31:
 * ninguna fecha ni texto es real. Lo usan el test de `interpretarCalendario` y el e2e.
 */

const COLOR = {
  festiu: '0.976 0.863 0.855', // rosa (#f9dcda)
  vacances: '0.859 0.878 0.988', // lavanda (#dbe0fc)
  inici: '0.702 0.882 0.839', // verde (#b3e1d6)
  aee: '0.824 0.890 0.718', // verde oliva (#d2e3b7)
  dubtos: '0.973 0.922 0.835', // naranja claro (#f8ebd5)
  banda: '0.561 0.682 0.886', // banda azul del título del mes
};
const MESES = ['Agost', 'Seteme', 'Octobre', 'Noveme', 'Deseme', 'Gèr', 'Hereuèr', 'Març', 'Abriu', 'Mai', 'Junh', 'Junhsèga'];

/** `a`: año de inicio del curso (por defecto 2030; el e2e usa el de la temporada de la semilla). */
function pdfCalendariFicticiu(a = 2030) {
  const A = a;
  const B = a + 1;
  // Fechas marcadas (con a = 2030: curso 2030/31, el del test).
  const MARCAS = {
  inici: [`${A}-09-10`, `${B}-06-20`],
  aee: [`${A}-10-07`, `${B}-06-06`],
  festiu: [`${A}-10-11`, `${A}-12-06`, `${B}-02-17`, `${B}-06-24`],
  dubtos: [`${B}-06-09`, `${B}-06-10`, `${B}-06-11`, `${B}-06-12`, `${B}-06-13`],
};
  const rango = (a, b) => { const out = []; for (let d = new Date(`${a}T00:00:00Z`); d <= new Date(`${b}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10)); return out; };
  const VACANCES = [...rango(`${A}-12-23`, `${B}-01-07`), ...rango(`${B}-04-14`, `${B}-04-18`)];
  const ESTIU = [...rango(`${A}-08-01`, `${A}-08-31`), ...rango(`${B}-06-23`, `${B}-07-31`)];

  const ops = [];
  const texto = (x, y, size, s) => {
    // WinAnsi: «è», «ç» están en latin1; se escapan ( ) y \.
    ops.push(`BT /F1 ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${s.replace(/[()\\]/g, m => `\\${m}`)}) Tj ET`);
  };
  const rect = (x, y, w, h, c) => ops.push(`${c} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w} ${h} re f 0 0 0 rg`);
  texto(60, 560, 20, 'Calendari Escola Ficticia');
  texto(680, 560, 20, `cors ${A}/${String(B).slice(2)}`);
  const ANCHO = 200;
  const PASO = 20;
  MESES.forEach((nom, i) => {
    const tx = 40 + (i % 4) * ANCHO;
    const ty = 520 - Math.floor(i / 4) * 150;
    const mes = (i + 7) % 12; // 0 = gèr
    const any = i < 5 ? A : B;
    if (i >= 5) rect(tx, ty - 3, 175, 15, COLOR.banda);
    texto(tx + 60, ty, 12, nom);
    texto(tx, ty - 16, 9, 'Set.');
    ['Dl', 'Dr', 'Dc', 'Dj', 'Dv'].forEach((d, k) => texto(tx + 25 + k * PASO, ty - 16, 9, d));
    texto(tx + 25 + 5 * PASO, ty - 16, 9, 'Ds Dg');
    const dias = new Date(Date.UTC(any, mes + 1, 0)).getUTCDate();
    let fila = 0;
    for (let d = 1; d <= dias; d++) {
      const f = `${any}-${String(mes + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const ds = (new Date(`${f}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = deluns
      if (d > 1 && ds === 0) fila++;
      const x = tx + 25 + ds * PASO;
      const y = ty - 32 - fila * 16;
      if (ds === 0 || d === 1) texto(tx, y, 9, String(30 + fila));
      const clase = MARCAS.inici.includes(f) ? 'inici' : MARCAS.aee.includes(f) ? 'aee' : MARCAS.festiu.includes(f) ? 'festiu'
        : MARCAS.dubtos.includes(f) ? 'dubtos' : VACANCES.includes(f) || ESTIU.includes(f) || ds >= 5 ? 'vacances' : null;
      if (clase) rect(x - 3, y - 3, 18, 13, COLOR[clase]);
      texto(x, y, 9, String(d));
    }
  });
  texto(60, 70, 11, 'Hestes e diades deth cors 2030/31');
  texto(60, 55, 8, '10/09/30 Inici de cors');
  texto(200, 55, 8, '11/11/29 Hesta ficticia');
  texto(340, 55, 8, '06/12/30 Liure disposicion');
  texto(480, 55, 8, '23/12/30 Inici vacances de Nadau');
  texto(60, 42, 8, '17/02/31 Liure disposicion');
  texto(200, 42, 8, '14/04/31 Inici vacances S.Santa');
  texto(340, 42, 8, '20/06/31 Finau jornada lectiva');
  texto(480, 42, 8, '24/06/31 Hesta ficticia de junh');
  texto(60, 25, 8, `*Gessen mercades es dies d'inici e finalizacion ders activitats dera AEE (7 d'octobre de ${A} e 6 de junh de ${B})`);

  const contenido = ops.join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${Buffer.byteLength(contenido, 'latin1')} >>\nstream\n${contenido}\nendstream`,
  ];
  let out = '%PDF-1.4\n';
  const offs = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

module.exports = { pdfCalendariFicticiu };
