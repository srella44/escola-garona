import { diaSemana, esFecha, sumarDias } from './formato';
import { MESES } from './textos';

/*
 * Interpretación del calendario escolar de la escuela (plantilla fija cada curso: 12 tablas de mes
 * de agosto a julio, columna «Set.» con la semana y columnas Dl..Dg; las celdas de los días van
 * rellenas de color). Funciones puras: reciben lo que pdfjs da de la página (textos con posición y
 * operadores de dibujo) y devuelven propuestas que la administración revisa antes de guardar.
 *
 * Colores (tono del relleno de la celda):
 *  - rojo/rosa      → fiesta o «Liure disposicion»          → no lectivo
 *  - azul/lavanda   → vacaciones (Nadau, Setmana Santa)       → no lectivo (solo entre el inicio y el final del curso)
 *  - verde          → inicio/final de curso y de la AEE        → no es no lectivo (fechas de referencia)
 *  - naranja/amarillo → otra cosa de la escuela               → «dubtós», nunca se marca solo
 * El año de la leyenda tiene erratas: la fecha sale siempre de la cuadrícula (mes de la tabla,
 * fila y columna) y la leyenda solo da el nombre cuando el día coincide.
 */

/* ---------- Geometría a partir de los operadores de pdfjs ---------- */

export interface TextoPdf { str: string; x: number; y: number; w: number; h: number }
export interface Rectangulo { x0: number; y0: number; x1: number; y1: number; color: string }
/** Números de operador de pdfjs (`pdfjs.OPS`) que hacen falta (se pasan para no depender de pdfjs aquí). */
export interface OpsPdf { save: number; restore: number; transform: number; setFillRGBColor: number; constructPath: number; fill: number; eoFill: number; fillStroke: number; eoFillStroke: number }

type Matriz = [number, number, number, number, number, number];
const mult = (m: Matriz, n: Matriz): Matriz => [
  n[0] * m[0] + n[1] * m[2], n[0] * m[1] + n[1] * m[3], n[2] * m[0] + n[3] * m[2], n[2] * m[1] + n[3] * m[3],
  n[4] * m[0] + n[5] * m[2] + m[4], n[4] * m[1] + n[5] * m[3] + m[5],
];

/**
 * Rectángulos rellenos (caja de cada trazado relleno, en coordenadas de página) con su color.
 * Sigue la pila save/restore, la matriz de transformación y el color de relleno. Formato de
 * `constructPath` de pdfjs ≥ 5: [operación de pintado, [datos del trazado], caja].
 */
export function rectangulosRellenos(fnArray: ArrayLike<number>, argsArray: ArrayLike<unknown>, ops: OpsPdf): Rectangulo[] {
  const out: Rectangulo[] = [];
  let ctm: Matriz = [1, 0, 0, 1, 0, 0];
  let color = '#000000';
  const pila: [Matriz, string][] = [];
  const pintaRelleno = new Set([ops.fill, ops.eoFill, ops.fillStroke, ops.eoFillStroke]);
  for (let i = 0; i < fnArray.length; i++) {
    const f = fnArray[i];
    const a = argsArray[i] as unknown[] | null;
    if (f === ops.save) pila.push([ctm, color]);
    else if (f === ops.restore) [ctm, color] = pila.pop() ?? [ctm, color];
    else if (f === ops.transform && a) ctm = mult(ctm, a as Matriz);
    else if (f === ops.setFillRGBColor && a && typeof a[0] === 'string') color = a[0];
    else if (f === ops.constructPath && a && pintaRelleno.has(a[0] as number)) {
      const datos = (a[1] as ArrayLike<number>[] | undefined)?.[0];
      if (!datos) continue;
      const xs: number[] = [];
      const ys: number[] = [];
      // Órdenes de dibujo: 0 moveTo, 1 lineTo (x,y); 2 curveTo (6); 3 quadraticCurveTo (4); 4 closePath.
      for (let k = 0; k < datos.length;) {
        const op = datos[k++];
        const n = op === 0 || op === 1 ? 2 : op === 2 ? 6 : op === 3 ? 4 : 0;
        for (let j = 0; j < n; j += 2) {
          const x = datos[k + j];
          const y = datos[k + j + 1];
          xs.push(ctm[0] * x + ctm[2] * y + ctm[4]);
          ys.push(ctm[1] * x + ctm[3] * y + ctm[5]);
        }
        k += n;
      }
      if (xs.length) out.push({ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys), color });
    }
  }
  return out;
}

/* ---------- Colores ---------- */

export type ClaseColor = 'festiu' | 'vacances' | 'inici-fin' | 'dubtos' | null;

function hsl(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return null;
  const [r, g, b] = [m[1], m[2], m[3]].map(x => parseInt(x, 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

/** Clase de un relleno por su tono; blancos y grises (poca saturación) no cuentan. */
export function claseColor(hex: string): ClaseColor {
  const v = hsl(hex);
  if (!v) return null;
  const [h, s, l] = v;
  if (s < 0.25 || l > 0.97 || l < 0.2) return null;
  if (h >= 335 || h < 18) return 'festiu';
  if (h >= 18 && h < 70) return 'dubtos';
  if (h >= 70 && h < 185) return 'inici-fin';
  if (h >= 200 && h < 290) return 'vacances';
  return null;
}

/* ---------- Cuadrícula ---------- */

/** Nombres de los meses tal como salen en la plantilla (aranés), en orden de curso (agosto → julio). */
const MESES_CURSO = [7, 8, 9, 10, 11, 0, 1, 2, 3, 4, 5, 6];
const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const NOMBRE_MES = new Map(MESES.map((m, i) => [norm(m), i]));
const COLUMNAS = ['dl', 'dr', 'dc', 'dj', 'dv', 'ds', 'dg'];

export interface CeldaCalendario { fecha: string; clase: Exclude<ClaseColor, null> | null; color: string | null; texto: string }

/** Anchura relativa aproximada de un carácter (Helvetica/Arial): bastan para situar cada palabra en su columna. */
const anchoCar = (c: string) => (c === ' ' || c === '.' || c === 'l' || c === 'i' || c === 'j' || c === 't' || c === 'f' || c === 'r' ? 0.278 : c === 'D' ? 0.722 : c === 'm' ? 0.833 : 0.556);

/** pdfjs a veces junta varias celdas en un trozo («Ds Dg», «1 2»): se parten por espacios con su posición estimada. */
export function trocear(textos: TextoPdf[]): TextoPdf[] {
  const out: TextoPdf[] = [];
  for (const t of textos) {
    const s = t.str;
    if (!/\S\s+\S/.test(s.trim())) { if (s.trim()) out.push({ ...t, str: s.trim() }); continue; }
    const total = [...s].reduce((n, c) => n + anchoCar(c), 0) || 1;
    const k = t.w / total;
    let x = t.x;
    for (const m of s.matchAll(/\S+|\s+/g)) {
      const w = [...m[0]].reduce((n, c) => n + anchoCar(c), 0) * k;
      if (m[0].trim()) out.push({ str: m[0], x, y: t.y, w, h: t.h });
      x += w;
    }
  }
  return out;
}

const centro = (t: TextoPdf) => ({ x: t.x + t.w / 2, y: t.y + t.h / 3 });

/**
 * Lee la cuadrícula: cada número de día bajo una columna Dl..Dg de una tabla de mes, con la fecha
 * deducida de la fila (un número con errata se corrige con los demás de la misma fila) y la clase
 * del relleno más pequeño que contiene el número.
 */
export function leerCuadricula(textosPdf: TextoPdf[], rects: Rectangulo[], anyInicio: number): CeldaCalendario[] {
  const textos = trocear(textosPdf);
  const titulos = textos.filter(t => NOMBRE_MES.has(norm(t.str)));
  const cabeceras = textos.filter(t => COLUMNAS.includes(norm(t.str)));
  const out: CeldaCalendario[] = [];
  for (const tit of titulos) {
    const mes = NOMBRE_MES.get(norm(tit.str))!;
    const any = MESES_CURSO.indexOf(mes) <= 4 ? anyInicio : anyInicio + 1;
    // Cabecera de esta tabla: la fila de Dl..Dg más cercana por debajo del título, en su anchura.
    const debajo = cabeceras.filter(c => c.y < tit.y && tit.y - c.y < tit.h * 4);
    if (!debajo.length) continue;
    const yCab = Math.max(...debajo.map(c => c.y));
    const fila = debajo.filter(c => Math.abs(c.y - yCab) < 2);
    // De cada columna, la cabecera más cercana al centro del título (las tablas vecinas tienen las mismas).
    const cx = centro(tit).x;
    const xs = COLUMNAS.map(n => fila.filter(c => norm(c.str) === n).sort((a, b) => Math.abs(centro(a).x - cx) - Math.abs(centro(b).x - cx))[0]).map(c => (c ? centro(c).x : NaN));
    if (xs.some(Number.isNaN) || xs.some((x, k) => k > 0 && x <= xs[k - 1])) continue;
    const paso = (xs[6] - xs[0]) / 6;
    const izq = xs[0] - paso * 0.6;
    const der = xs[6] + paso * 0.6;
    // Siguiente título por debajo en la misma columna de tablas = límite inferior.
    const siguiente = titulos.filter(t => t !== tit && t.y < tit.y && Math.abs(centro(t).x - centro(tit).x) < paso * 2).map(t => t.y);
    const yMin = siguiente.length ? Math.max(...siguiente) : -Infinity;
    const nums = textos.filter(t => /^\d{1,2}$/.test(t.str.trim()) && t.y < yCab - 1 && t.y > yMin && centro(t).x > izq && centro(t).x < der);
    const filas = new Map<number, { col: number; t: TextoPdf }[]>();
    for (const t of nums) {
      const cx = centro(t).x;
      let col = 0;
      for (let k = 1; k < 7; k++) if (Math.abs(xs[k] - cx) < Math.abs(xs[col] - cx)) col = k;
      if (Math.abs(xs[col] - cx) > paso * 0.55) continue;
      const y = Math.round(t.y);
      const clave = [...filas.keys()].find(k => Math.abs(k - y) < 2) ?? y;
      filas.set(clave, [...(filas.get(clave) ?? []), { col, t }]);
    }
    for (const fila of filas.values()) {
      // Ancla: un número cuya fecha cae en su columna; las demás celdas se cuentan desde ella.
      const mm = String(mes + 1).padStart(2, '0');
      const ancla = fila.map(c => ({ ...c, f: `${any}-${mm}-${c.t.str.trim().padStart(2, '0')}` }))
        .find(c => esFecha(c.f) && sumarDias(c.f, 0) === c.f && diaSemana(c.f) === c.col + 1);
      if (!ancla) continue;
      for (const c of fila) {
        const fecha = sumarDias(ancla.f, c.col - ancla.col);
        if (Number(fecha.slice(5, 7)) !== mes + 1) continue;
        const p = centro(c.t);
        const rel = rects.filter(r => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1 && claseColor(r.color) !== null && (r.x1 - r.x0) < paso * 3)
          .sort((a, b) => (a.x1 - a.x0) * (a.y1 - a.y0) - (b.x1 - b.x0) * (b.y1 - b.y0))[0];
        out.push({ fecha, clase: rel ? claseColor(rel.color) : null, color: rel?.color ?? null, texto: c.t.str.trim() });
      }
    }
  }
  return out.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/* ---------- Leyenda y nota de la AEE ---------- */

export interface EntradaLeyenda { dia: number; mes: number; etiqueta: string }

/** «dd/mm/aa Etiqueta» de la leyenda (el año no se usa: tiene erratas). */
export function leerLeyenda(lineas: string[]): EntradaLeyenda[] {
  const out: EntradaLeyenda[] = [];
  for (const l of lineas) {
    for (const m of l.matchAll(/(\d{1,2})\/(\d{1,3})\/\d{2,4}\s+(.+?)(?=\s{2,}\d{1,2}\/|\s*$)/g)) {
      const mes = Number(m[2]) > 12 ? Number(String(m[2]).slice(0, 2)) : Number(m[2]);
      if (mes >= 1 && mes <= 12) out.push({ dia: Number(m[1]), mes, etiqueta: m[3].trim() });
    }
  }
  return out;
}

/**
 * Nombres de los días según la leyenda. Primero los que coinciden en día y mes; luego, con las
 * entradas que quedan, mismo día y mes vecino (erratas de la plantilla: «08/11/25» para octubre).
 */
export function asignarEtiquetas(fechas: string[], leyenda: EntradaLeyenda[]): Map<string, string> {
  const out = new Map<string, string>();
  const usadas = new Set<EntradaLeyenda>();
  const dist = (a: number, m: number) => Math.min(Math.abs(a - m), 12 - Math.abs(a - m));
  for (const max of [0, 1]) {
    for (const f of fechas) {
      if (out.has(f)) continue;
      const d = Number(f.slice(8, 10));
      const m = Number(f.slice(5, 7));
      const e = leyenda.find(x => !usadas.has(x) && x.dia === d && dist(x.mes, m) <= max);
      if (e) { out.set(f, e.etiqueta); usadas.add(e); }
    }
  }
  return out;
}

const MESES_TXT: Record<string, number> = {
  ...Object.fromEntries(MESES.map((m, i) => [norm(m), i + 1])), octobre: 10, octubre: 10, junh: 6, junio: 6,
};

/** «(5 d’octobre de 2026 e 4 de junh de 2027)» → fechas de inicio y fin de las actividades de la AEE. */
export function leerFechasAee(texto: string): { inicio: string; fin: string } | null {
  const linea = texto.split('\n').find(l => /AEE/.test(l)) ?? '';
  const ms = [...linea.matchAll(/(\d{1,2})\s+d[e’']\s*([a-zàèéíòóúç]+)\s+de\s+(\d{4})/gi)];
  const fechas = ms.map(m => {
    const mes = MESES_TXT[norm(m[2])];
    return mes ? `${m[3]}-${String(mes).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
  }).filter((f): f is string => !!f && esFecha(f) && sumarDias(f, 0) === f);
  return fechas.length >= 2 ? { inicio: fechas[0], fin: fechas[1] } : null;
}

/* ---------- Propuesta ---------- */

export interface PropuestaCalendario {
  /** Días no lectivos propuestos (laborables), con motivo. */
  noLectivos: { fecha: string; motivo: string; clase: 'festiu' | 'vacances' }[];
  /** Días de color dudoso (naranja/amarillo): se enseñan, nunca se marcan solos. */
  dubtosos: { fecha: string; motivo: string }[];
  /** Inicio y fin de curso (verde que no es de la AEE). */
  curso: { inicio: string | null; fin: string | null };
  /** Inicio y fin de las actividades de la AEE (nota al pie). */
  aee: { inicio: string; fin: string } | null;
}

/**
 * De la cuadrícula a la propuesta. Rojo → no lectivo siempre (dentro del curso, de septiembre a
 * junio); azul → vacaciones solo entre el inicio y el final de curso (el resto es verano). Solo
 * días laborables. null si la página no parece la plantilla (menos de 10 meses o sin colores).
 */
export function interpretarCalendario(textos: TextoPdf[], rects: Rectangulo[]): PropuestaCalendario | null {
  const todo = textos.map(t => t.str).join(' ');
  const mCurso = /(20\d{2})\s*\/\s*(\d{2})/.exec(todo);
  if (!mCurso) return null;
  const anyInicio = Number(mCurso[1]);
  const celdas = leerCuadricula(textos, rects, anyInicio);
  const meses = new Set(celdas.map(c => c.fecha.slice(0, 7)));
  if (meses.size < 10 || !celdas.some(c => c.clase === 'festiu' || c.clase === 'vacances')) return null;

  const lineas = lineasDe(textos);
  const leyenda = leerLeyenda(lineas);
  const aee = leerFechasAee(lineas.join('\n'));
  const verdes = celdas.filter(c => c.clase === 'inici-fin' && diaSemana(c.fecha) <= 5).map(c => c.fecha).filter(f => f !== aee?.inicio && f !== aee?.fin);
  const curso = { inicio: verdes[0] ?? null, fin: verdes.length > 1 ? verdes.at(-1)! : null };
  const desde = curso.inicio ?? `${anyInicio}-09-01`;
  const hasta = curso.fin ?? `${anyInicio + 1}-06-30`;
  const finCurso = `${anyInicio + 1}-06-30`;

  const etiquetas = asignarEtiquetas(celdas.filter(c => c.clase && diaSemana(c.fecha) <= 5).map(c => c.fecha), leyenda);
  const noLectivos: PropuestaCalendario['noLectivos'] = [];
  const dubtosos: PropuestaCalendario['dubtosos'] = [];
  for (const c of celdas) {
    if (diaSemana(c.fecha) > 5 || !c.clase) continue;
    const etiqueta = etiquetas.get(c.fecha) ?? null;
    if (c.clase === 'festiu' && c.fecha >= `${anyInicio}-09-01` && c.fecha <= finCurso) {
      noLectivos.push({ fecha: c.fecha, motivo: etiqueta ?? 'Hèsta', clase: 'festiu' });
    } else if (c.clase === 'vacances' && c.fecha > desde && c.fecha < hasta) {
      noLectivos.push({ fecha: c.fecha, motivo: 'Vacances', clase: 'vacances' });
    } else if (c.clase === 'dubtos' && c.fecha >= desde && c.fecha <= finCurso) {
      dubtosos.push({ fecha: c.fecha, motivo: etiqueta ?? 'Color ataronjat (dubtós)' });
    }
  }
  nombrarVacaciones(noLectivos, etiquetas);
  return { noLectivos, dubtosos, curso, aee };
}

/** «Inici vacances de Nadau» en la leyenda → «Vacances de Nadau» para todo el tramo seguido. */
function nombrarVacaciones(xs: PropuestaCalendario['noLectivos'], etiquetas: Map<string, string>) {
  let nombre = 'Vacances';
  let previo = '';
  for (const x of xs) {
    if (x.clase !== 'vacances') { previo = ''; continue; }
    const seguido = previo && laborableSiguiente(previo) === x.fecha;
    if (!seguido) {
      const e = etiquetas.get(x.fecha);
      nombre = e ? e.replace(/^Inici\s+(de\s+)?/i, '').replace(/^vacances/i, 'Vacances') : 'Vacances';
      if (!/vacances/i.test(nombre)) nombre = `Vacances (${nombre})`;
    }
    x.motivo = nombre;
    previo = x.fecha;
  }
}
const laborableSiguiente = (f: string) => {
  let g = sumarDias(f, 1);
  while (diaSemana(g) > 5) g = sumarDias(g, 1);
  return g;
};

/** Textos agrupados en líneas (misma altura), de arriba abajo y de izquierda a derecha. */
export function lineasDe(textos: TextoPdf[]): string[] {
  const filas: { y: number; ts: TextoPdf[] }[] = [];
  for (const t of textos) {
    if (!t.str.trim()) continue;
    const f = filas.find(r => Math.abs(r.y - t.y) < 2);
    if (f) f.ts.push(t); else filas.push({ y: t.y, ts: [t] });
  }
  return filas.sort((a, b) => b.y - a.y).map(f => {
    const ts = f.ts.sort((a, b) => a.x - b.x);
    let s = '';
    let fin = -Infinity;
    for (const t of ts) {
      // Hueco grande entre trozos = separador de columnas (dos espacios), como `pdftotext -layout`.
      s += s ? (t.x - fin > t.h * 1.2 ? '   ' : ' ') : '';
      s += t.str.trim();
      fin = t.x + t.w;
    }
    return s;
  });
}
