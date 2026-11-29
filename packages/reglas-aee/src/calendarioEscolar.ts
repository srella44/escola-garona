import { anotar, actividad, bien, fallo, SOLO_ADMIN } from './base';
import { esNoLectivo, mesCerrado } from './calendario';
import { diaSemana, esFecha, mesDe, sumarDias } from './formato';
import { planDia } from './sesiones';
import type { Actor, EstadoAee, NoLectivo, Resultado, Sesion } from './tipos';

/*
 * «Calendari escolar»: días no lectivos en bloque, documento del calendario de la escuela y
 * sugerencias de fechas leídas del PDF. Mismas reglas que `anadirNoLectivo`:
 * - al añadir un día, las sesiones automáticas intactas de ese día en meses abiertos quedan
 *   anuladas; nunca se tocan meses cerrados (Revisada/Pagada) ni sesiones tocadas a mano;
 * - al quitar un día, las sesiones que se anularon por ser no lectivo (y siguen intactas, en meses
 *   abiertos) vuelven a su estado programado; las que aún no existían las crea el generador.
 */

/** Cambio de un día: `motivo` null = deja de ser no lectivo. */
export interface CambioNoLectivo { fecha: string; motivo: string | null }

export interface EfectoNoLectivos {
  anadidos: string[];
  quitados: string[];
  /** Ya eran no lectivos: solo cambia el motivo. */
  renombrados: string[];
  /** Sesiones ya generadas que quedan anuladas. */
  anuladas: number;
  /** Sesiones anuladas por un día no lectivo que vuelven a su estado. */
  restauradas: number;
  /** Sesiones automáticas afectadas que no se tocan: mes cerrado o modificadas a mano. */
  sinTocar: number;
}

export const MAX_CAMBIOS_NO_LECTIVOS = 400;
export const MOTIVO_NO_LECTIVO = 'Non lectiu';
const PREFIJO_DETALLE = 'Dia non lectiu';

/** Fecha real (esFecha acepta «2026-02-30»). */
const fechaReal = (f: string) => esFecha(f) && sumarDias(f, 0) === f;
const cerrada = (s: EstadoAee, x: Sesion) => [x.monitorId, x.titularId].some(m => mesCerrado(s, m, mesDe(x.fecha)));

function calcular(s: EstadoAee, cambios: CambioNoLectivo[]): { ok: true; estado: EstadoAee; efecto: EfectoNoLectivos } | { ok: false; mensaje: string } {
  if (!cambios.length) return { ok: false, mensaje: 'Non i a cap cambi.' };
  if (cambios.length > MAX_CAMBIOS_NO_LECTIVOS) return { ok: false, mensaje: `Massa cambis de còp (màxim ${MAX_CAMBIOS_NO_LECTIVOS}).` };
  const vistos = new Set<string>();
  for (const c of cambios) {
    if (!fechaReal(c.fecha)) return { ok: false, mensaje: `Data non valida: ${c.fecha}.` };
    if (vistos.has(c.fecha)) return { ok: false, mensaje: `Data repetida: ${c.fecha}.` };
    vistos.add(c.fecha);
    if (c.motivo !== null && diaSemana(c.fecha) > 5) return { ok: false, mensaje: `${c.fecha}: tria un dia laborable.` };
    if (c.motivo !== null && c.motivo.length > 200) return { ok: false, mensaje: 'Motiu massa long.' };
  }
  const efecto: EfectoNoLectivos = { anadidos: [], quitados: [], renombrados: [], anuladas: 0, restauradas: 0, sinTocar: 0 };
  const porFecha = new Map(s.noLectivos.map(n => [n.fecha, n]));
  for (const c of cambios) {
    const prev = porFecha.get(c.fecha);
    if (c.motivo === null) {
      if (prev) { porFecha.delete(c.fecha); efecto.quitados.push(c.fecha); }
      continue;
    }
    const motivo = c.motivo.trim() || MOTIVO_NO_LECTIVO;
    if (!prev) { porFecha.set(c.fecha, { fecha: c.fecha, motivo }); efecto.anadidos.push(c.fecha); } else if (prev.motivo !== motivo) {
      porFecha.set(c.fecha, { fecha: c.fecha, motivo });
      efecto.renombrados.push(c.fecha);
    }
  }
  const noLectivos: NoLectivo[] = [...porFecha.values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const despues: EstadoAee = { ...s, noLectivos };
  const anadidos = new Map(efecto.anadidos.map(f => [f, porFecha.get(f)!.motivo]));
  const quitados = new Set(efecto.quitados);
  const sesiones = s.sesiones.map(x => {
    if (!x.automatica) return x;
    const motivo = anadidos.get(x.fecha);
    if (motivo !== undefined) {
      if (x.tipo === 'Cancelada') return x;
      if (x.manual || cerrada(s, x)) { efecto.sinTocar++; return x; }
      efecto.anuladas++;
      return { ...x, tipo: 'Cancelada' as const, monitorId: x.titularId, substitucion: false, validacion: null, susTemporalId: null, detalle: `${PREFIJO_DETALLE}: ${motivo}` };
    }
    if (quitados.has(x.fecha) && x.tipo === 'Cancelada' && x.detalle.startsWith(PREFIJO_DETALLE)) {
      if (x.manual || cerrada(s, x)) { efecto.sinTocar++; return x; }
      const a = actividad(despues, x.actividadId);
      const p = a ? planDia(despues, a, x.fecha).find(y => y.clave === x.clave) : undefined;
      if (!p) return x;
      if ([p.monitorId, p.titularId].some(m => mesCerrado(s, m, mesDe(x.fecha)))) { efecto.sinTocar++; return x; }
      efecto.restauradas++;
      const { clave: _c, actividadId: _a, fecha: _f, plaza: _p, ...esperado } = p;
      return { ...x, ...esperado, tipo: 'Ordinària' as const, detalle: '' };
    }
    return x;
  });
  return { ok: true, estado: { ...despues, sesiones }, efecto };
}

/** Lo que pasaría (sin guardar): días que cambian y sesiones ya generadas que se anulan o vuelven. */
export function preverNoLectivos(s: EstadoAee, cambios: CambioNoLectivo[]): { ok: true; efecto: EfectoNoLectivos } | { ok: false; mensaje: string } {
  const r = calcular(s, cambios);
  return r.ok ? { ok: true, efecto: r.efecto } : r;
}

export const textoEfecto = (e: EfectoNoLectivos) => [
  e.anadidos.length ? `${e.anadidos.length} dia(s) non lectiu(s) apondut(s)` : '',
  e.quitados.length ? `${e.quitados.length} tirat(s)` : '',
  e.renombrados.length ? `${e.renombrados.length} motiu(s) cambiat(s)` : '',
  e.anuladas ? `${e.anuladas} session(s) anullada(s)` : '',
  e.restauradas ? `${e.restauradas} session(s) restablida(s)` : '',
  e.sinTocar ? `${e.sinTocar} sense tocar (mes barrat o modificada a man)` : '',
].filter(Boolean).join(' · ') || 'Sense cambis.';

/**
 * Guarda varios días no lectivos de una vez (idempotente: repetir los mismos cambios no cambia
 * nada). Una sola entrada en el registro con el resumen.
 */
export function aplicarNoLectivos(s: EstadoAee, cambios: CambioNoLectivo[], actor: Actor, accion = 'Dies non lectius'): Resultado & { efecto?: EfectoNoLectivos } {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const r = calcular(s, cambios);
  if (!r.ok) return r;
  const e = r.efecto;
  if (!e.anadidos.length && !e.quitados.length && !e.renombrados.length) return { ...bien(s, 'Sense cambis.'), efecto: e };
  const rango = (xs: string[]) => (xs.length ? `${xs[0]}${xs.length > 1 ? `…${xs.at(-1)}` : ''}` : '');
  const detalle = [
    e.anadidos.length ? `+${e.anadidos.length} (${rango([...e.anadidos].sort())})` : '',
    e.quitados.length ? `−${e.quitados.length} (${rango([...e.quitados].sort())})` : '',
    e.renombrados.length ? `motiu: ${e.renombrados.length}` : '',
    `${e.anuladas} anullada(s), ${e.restauradas} restablida(s)${e.sinTocar ? `, ${e.sinTocar} sense tocar` : ''}`,
  ].filter(Boolean).join(' · ');
  return { ...bien(anotar(r.estado, actor.nombre, accion, detalle), textoEfecto(e)), efecto: e };
}

/** Quitar un día no lectivo (las sesiones anuladas por él, intactas y en meses abiertos, vuelven). */
export function quitarNoLectivo(s: EstadoAee, fecha: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!esNoLectivo(s, fecha)) return fallo('Aguest dia non ei non lectiu.');
  return aplicarNoLectivos(s, [{ fecha, motivo: null }], actor, 'Dia non lectiu tirat');
}

/**
 * Inicio y fin de la temporada (p. ej. las fechas de las actividades de la AEE que da el calendario
 * de la escuela). Las sesiones ya generadas no se tocan; las nuevas se generan dentro de las fechas.
 */
export function cambiarFechasTemporada(s: EstadoAee, inicio: string, fin: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!fechaReal(inicio) || !fechaReal(fin)) return fallo('Data non valida.');
  if (fin <= inicio) return fallo('Era data de fin a d’èster posterior ara d’inici.');
  const t = s.temporada;
  if (t.inicio === inicio && t.fin === fin) return bien(s, 'Sense cambis.');
  return bien(anotar({ ...s, temporada: { ...t, inicio, fin } }, actor.nombre, 'Dates dera temporada', `${t.nombre} · ${t.inicio}→${t.fin} ⇒ ${inicio}→${fin}`),
    'Dates dera temporada cambiades.');
}

/** Días laborables (deluns–divendres) de un intervalo, ambos incluidos. */
export function laborablesEntre(desde: string, hasta: string): string[] {
  const out: string[] = [];
  if (!fechaReal(desde) || !fechaReal(hasta)) return out;
  const [a, b] = desde <= hasta ? [desde, hasta] : [hasta, desde];
  for (let f = a; f <= b && out.length < 400; f = sumarDias(f, 1)) if (diaSemana(f) <= 5) out.push(f);
  return out;
}

/* ---------- Documento del calendario ---------- */

/**
 * Límite del fichero: D1 admite filas de hasta 2 000 000 bytes, así que el calendario (PDF o
 * imagen) cabe en una fila si no pasa de 1,9 MB.
 */
export const MAX_DOCUMENTO = 1_900_000;
export const TIPOS_DOCUMENTO = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];

/** Tipo real según los primeros bytes (no se fía del nombre ni del tipo que dice el navegador). */
export function tipoPorContenido(b: Uint8Array): TipoDocumento | null {
  const empieza = (xs: number[], desde = 0) => xs.every((x, i) => b[desde + i] === x);
  if (empieza([0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf';
  if (empieza([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (empieza([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (empieza([0x52, 0x49, 0x46, 0x46]) && empieza([0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  return null;
}

/** Valida un calendario subido; devuelve el mensaje de error o null. */
export function validarDocumento(d: { nombre: string; mime: string; bytes: Uint8Array }): string | null {
  if (!d.nombre.trim() || d.nombre.length > 200) return 'Nòm de fichèr non valid.';
  if (!d.bytes.length) return 'Eth fichèr ei vuet.';
  if (d.bytes.length > MAX_DOCUMENTO) return 'Eth fichèr ei massa gran (màxim 1,9 MB).';
  if (!(TIPOS_DOCUMENTO as readonly string[]).includes(d.mime)) return 'Sonque PDF o imatge (PNG, JPEG, WebP).';
  if (tipoPorContenido(d.bytes) !== d.mime) return 'Eth contengut deth fichèr non correspon damb eth tipe.';
  return null;
}

/* ---------- Sugerencias a partir del texto del PDF ---------- */

export interface SugerenciaFecha { desde: string; hasta: string; etiqueta: string; dias: string[] }

const RE_DATA = /(?<!\d)(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?(?!\d)/g;

function aFecha(d: string, m: string, y: string | undefined): string | null {
  if (!y) return null;
  const any = y.length === 2 ? 2000 + Number(y) : Number(y);
  const f = `${any}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  return fechaReal(f) ? f : null;
}

/**
 * Busca fechas dd/mm/aa(aa) (también con «.» o «-») en el texto de un calendario, una línea cada
 * vez: la etiqueta es el resto de la línea. Dos fechas en la misma línea unidas por «-», «a», «al»
 * o «fins» se leen como intervalo; «dd/mm» sin año, como inicio de un intervalo que acaba en una
 * fecha con año. Solo son SUGERENCIAS: la administración confirma cada una.
 */
export function detectarFechas(texto: string, op: { desde?: string; hasta?: string } = {}): SugerenciaFecha[] {
  const out: SugerenciaFecha[] = [];
  const vistos = new Set<string>();
  for (const linea of texto.split(/\r?\n/)) {
    const ms = [...linea.matchAll(RE_DATA)];
    if (!ms.length) continue;
    const borde = /^(?:[\s:;,·–—-]+|(?:del|des de|de|deth|dera|al|a|fins|to)(?=\s|$))+|(?:[\s:;,·–—-]+|(?<=\s|^)(?:del|des de|de|deth|dera|al|a|fins|to))+$/gi;
    const etiqueta = linea.replace(RE_DATA, ' ').replace(/\s+/g, ' ').replace(borde, '').trim().slice(0, 80);
    for (let i = 0; i < ms.length; i++) {
      const m = ms[i];
      let desde = aFecha(m[1], m[2], m[3]);
      let hasta = desde;
      const sig = ms[i + 1];
      if (sig) {
        const entre = linea.slice(m.index! + m[0].length, sig.index);
        if (/^\s*(-|–|—|a|al|fins(\s+a|\s+al)?|to)\s*$/i.test(entre)) {
          const fin = aFecha(sig[1], sig[2], sig[3]);
          if (fin) {
            if (!desde) {
              // «21/12 - 7/1/27»: el año del inicio es el del final (o el anterior si el mes es mayor).
              const y = Number(fin.slice(0, 4)) - (Number(m[2]) > Number(fin.slice(5, 7)) ? 1 : 0);
              desde = aFecha(m[1], m[2], String(y));
            }
            if (desde && desde <= fin) { hasta = fin; i++; }
          }
        }
      }
      if (!desde || !hasta) continue;
      if (op.desde && hasta < op.desde) continue;
      if (op.hasta && desde > op.hasta) continue;
      const clave = `${desde}|${hasta}`;
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      const dias = laborablesEntre(desde, hasta).filter(f => (!op.desde || f >= op.desde) && (!op.hasta || f <= op.hasta));
      if (dias.length) out.push({ desde, hasta, etiqueta: etiqueta || MOTIVO_NO_LECTIVO, dias });
    }
  }
  return out.sort((a, b) => a.desde.localeCompare(b.desde));
}
