import {
  aplicarNoLectivos, cambiarFechasTemporada, MAX_CAMBIOS_NO_LECTIVOS, MAX_DOCUMENTO, mesDe, preverNoLectivos, quitarNoLectivo, validarDocumento,
  type CambioNoLectivo, type EfectoNoLectivos,
} from '@garona/reglas-aee';
import { Carga, fila, filas } from '../carga';
import { aTemporada } from '../filas';
import { ejecutar, quien, type Ruta } from '../comun';
import { generarPendientes, inicioUso, P_INICI_US } from '../generacion';
import { anotacion } from '../guardar';
import { ErrorApi, fecha, invalid, json, noTrobat, regla, RE_FECHA, texto, type Cuerpo } from '../http';
import { instantanea } from '../instantanea';
import { actorDe, type Ctx } from '../tipos';

/*
 * «Calendari escolar» (administración): el calendario de la escuela de cada temporada (PDF o
 * imagen, en D1, uno actual por temporada y los anteriores conservados) y los días no lectivos en
 * bloque, con previsión de las sesiones que se anulan. Las reglas son las de siempre
 * (`aplicarNoLectivos`, paquete de reglas): nunca se tocan meses cerrados ni sesiones a mano.
 */

interface MetaDocumento { id: string; nom: string; mime: string; mida: number; actual: boolean; pujatAt: string; pujatPer: string }
const aMeta = (r: Record<string, unknown>): MetaDocumento => ({
  id: String(r.id), nom: String(r.nom), mime: String(r.mime), mida: Number(r.mida), actual: Number(r.actual) === 1,
  pujatAt: String(r.pujat_at), pujatPer: r.per === null || r.per === undefined ? '—' : String(r.per),
});

/** GET /api/admin/calendari?temporada=<id>: temporadas, la elegida (por defecto la activa), su calendario y sus días no lectivos. */
async function calendari(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  const temporadas = (await filas(ctx.db, `SELECT id, nom, inici, fi, estat FROM temporades WHERE descartada = 0 ORDER BY inici DESC`))
    .map(r => ({ id: String(r.id), nombre: String(r.nom), inicio: String(r.inici), fin: String(r.fi), estado: String(r.estat) }));
  const id = ctx.url.searchParams.get('temporada') || c.temporada.id;
  const sel = temporadas.find(t => t.id === id);
  if (!sel) throw noTrobat('Temporada non trobada.');
  const noLectivos = (await filas(ctx.db, `SELECT data, motiu FROM dies_non_lectius WHERE data BETWEEN ? AND ? ORDER BY data`, sel.inicio, sel.fin))
    .map(r => ({ fecha: String(r.data), motivo: String(r.motiu) }));
  const docs = (await filas(ctx.db, `SELECT d.id, d.nom, d.mime, d.mida, d.actual, d.pujat_at, m.nom AS per FROM documents d LEFT JOIN monitors m ON m.id = d.pujat_per
    WHERE d.temporada_id = ? AND d.tipus = 'calendari' ORDER BY d.pujat_at DESC, d.rowid DESC LIMIT 20`, sel.id)).map(aMeta);
  return json({
    inicioUso: await inicioUso(ctx.db), temporadaSel: sel, temporadas, noLectivosSel: noLectivos, documento: docs.find(d => d.actual) ?? null, anteriores: docs.filter(d => !d.actual),
    ...instantanea(c, ctx.usuario!),
  });
}

/** Base64 → bytes (lo que manda la interfaz en JSON: así el POST sigue con la protección CSRF de siempre). */
function deBase64(t: string): Uint8Array {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(t)) throw invalid('«contingut» non valid.');
  let bin: string;
  try { bin = atob(t); } catch { throw invalid('«contingut» non valid.'); }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** BLOB de D1 (ArrayBuffer, vista o lista de números, según el entorno) → bytes. */
function aBytes(v: unknown): Uint8Array {
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  if (Array.isArray(v)) return Uint8Array.from(v as number[]);
  throw new Error('documents: contengut non legible');
}

/** Cuerpo máximo de la subida: el fichero en base64 (4/3) y algo de margen para el resto de campos. */
const MAX_CUERPO = Math.ceil(MAX_DOCUMENTO / 3) * 4 + 2_000;

/**
 * POST /api/admin/calendari/document {temporadaId, nom, mime, contingut (base64)}: calendario nuevo
 * de la temporada. En un solo lote: el anterior deja de ser el actual (se conserva), entra el nuevo
 * y queda en el registro. Tipo comprobado por el contenido (PDF, PNG, JPEG o WebP), máximo 1,9 MB.
 */
async function subir(ctx: Ctx, b: Cuerpo) {
  const temporadaId = texto(b, 'temporadaId', { max: 100 });
  const nom = [...texto(b, 'nom', { max: 200 })].map(ch => (ch.charCodeAt(0) < 32 || ch === '/' || ch === '\\' ? '_' : ch)).join('').trim();
  const mime = texto(b, 'mime', { max: 60 });
  const bytes = deBase64(texto(b, 'contingut', { max: MAX_CUERPO }));
  const e = validarDocumento({ nombre: nom, mime, bytes });
  if (e) throw new ErrorApi(e.includes('massa gran') ? 413 : 422, e.includes('massa gran') ? 'massa_gran' : 'regla', e);
  const t = await fila(ctx.db, `SELECT id, nom FROM temporades WHERE id = ? AND descartada = 0`, temporadaId);
  if (!t) throw noTrobat('Temporada non trobada.');
  const u = ctx.usuario!;
  const id = ctx.uuid();
  await ctx.db.batch([
    ctx.db.prepare(`UPDATE documents SET actual = 0 WHERE temporada_id = ? AND tipus = 'calendari' AND actual = 1`).bind(temporadaId),
    ctx.db.prepare(`INSERT INTO documents (id, temporada_id, tipus, nom, mime, mida, contingut, actual, pujat_per, pujat_at) VALUES (?, ?, 'calendari', ?, ?, ?, ?, 1, ?, ?)`)
      .bind(id, temporadaId, nom, mime, bytes.length, bytes, u.id, ctx.instante),
    anotacion(ctx.db, quien(u), 'Calendari escolar pujat', `${String(t.nom)} · ${nom} · ${Math.ceil(bytes.length / 1024)} KB`, ['temporada', temporadaId]),
  ]);
  return json({ ok: true, aviso: 'Calendari escolar pujat.', documento: { id, nom, mime, mida: bytes.length, actual: true, pujatAt: ctx.instante, pujatPer: u.nombre } }, 201);
}

/** GET /api/admin/documents/:id: el fichero, solo para la administración (sesión), sin caché compartida. */
async function documento(ctx: Ctx) {
  const r = await fila(ctx.db, `SELECT nom, mime, contingut FROM documents WHERE id = ?`, ctx.params.id);
  if (!r) throw noTrobat('Document non trobat.');
  const bytes = aBytes(r.contingut);
  const nombre = String(r.nom);
  const ascii = nombre.replace(/[^\x20-\x7e]|["\\]/g, '_');
  const mime = String(r.mime);
  // B4: el fichero nunca corre como página del sitio. CSP `sandbox` (origen opaco, sin scripts) y nada
  // que cargar; un PDF, además, se DESCARGA (attachment) en lugar de abrirse en una pestaña del propio
  // origen (la app lo pinta con pdfjs a partir de los bytes); las imágenes se ven en <img>.
  const disposicion = mime === 'application/pdf' ? 'attachment' : 'inline';
  return new Response(bytes, {
    headers: {
      'Content-Type': mime, 'Content-Length': String(bytes.length),
      'Content-Disposition': `${disposicion}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nombre)}`,
      'Content-Security-Policy': "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; frame-ancestors 'self'",
      'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

/* ---------- Días no lectivos en bloque ---------- */

function cambios(b: Cuerpo): CambioNoLectivo[] {
  const v = b.canvis;
  if (!Array.isArray(v) || !v.length || v.length > MAX_CAMBIOS_NO_LECTIVOS) throw invalid('«canvis» non valid.');
  return v.map(x => {
    if (!x || typeof x !== 'object' || Array.isArray(x)) throw invalid('«canvis» non valid.');
    const c = x as Cuerpo;
    if (typeof c.data !== 'string' || !RE_FECHA.test(c.data)) throw invalid('«data» a d’èster ua data (AAAA-MM-DD).');
    if (c.motiu !== null && (typeof c.motiu !== 'string' || c.motiu.length > 200)) throw invalid('«motiu» non valid.');
    return { fecha: c.data, motivo: c.motiu as string | null };
  });
}

/** Lo que necesita la regla: calendario del intervalo, sesiones de esas fechas y liquidaciones de esos meses. */
async function cargarPara(ctx: Ctx, fechas: string[]) {
  const c = await Carga.abrir(ctx);
  const ord = [...fechas].sort();
  await c.calendario(ord[0], ord.at(-1)!);
  await c.sesionesFechas(fechas);
  await c.liquidacionesMeses([...new Set(fechas.map(mesDe))]);
  return c;
}

const resumen = (e: EfectoNoLectivos) => ({
  anadits: e.anadidos.length, tirats: e.quitados.length, renomenats: e.renombrados.length, anullades: e.anuladas, restablides: e.restauradas, senseTocar: e.sinTocar,
});

/** POST /api/admin/non-lectius/previsualitzar {canvis: [{data, motiu|null}]}: qué pasaría, sin guardar. */
async function previsualitzar(ctx: Ctx, b: Cuerpo) {
  const cs = cambios(b);
  const c = await cargarPara(ctx, cs.map(x => x.fecha));
  const r = preverNoLectivos(c.estado(), cs);
  if (!r.ok) throw regla(r.mensaje);
  return json({ efecte: resumen(r.efecto) });
}

async function guardarCambios(ctx: Ctx, cs: CambioNoLectivo[], quitarUno = false) {
  const fechas = cs.map(x => x.fecha);
  const c = await cargarPara(ctx, fechas);
  const u = ctx.usuario!;
  const ord = [...fechas].sort();
  const { r } = await ejecutar(c, s => (quitarUno ? quitarNoLectivo(s, fechas[0], actorDe(u, true)) : aplicarNoLectivos(s, cs, actorDe(u, true))),
    { actor: quien(u), entidad: ['calendari', ord.length > 1 ? `${ord[0]}…${ord.at(-1)}` : ord[0]] });
  const e = (r as { efecto?: EfectoNoLectivos }).efecto;
  // Días que dejan de ser no lectivos: el generador crea las sesiones que no llegaron a existir.
  if (e?.quitados.length) await generarPendientes(ctx, { forzar: true, desde: [...e.quitados].sort()[0] });
  return json({ ok: true, aviso: r.aviso ?? null, efecte: e ? resumen(e) : null });
}

/** POST /api/admin/non-lectius/lot {canvis}: todo en un lote (idempotente). */
const lot = (ctx: Ctx, b: Cuerpo) => guardarCambios(ctx, cambios(b));

/** POST /api/admin/non-lectius/:data/eliminar: quita un día no lectivo. */
async function eliminar(ctx: Ctx) {
  const data = ctx.params.data;
  if (!RE_FECHA.test(data)) throw invalid('Data non valida.');
  return guardarCambios(ctx, [{ fecha: data, motivo: null }], true);
}

/**
 * POST /api/admin/temporades/:id/dates {inici, fi}: fechas de la temporada (las de las actividades de
 * la AEE que trae el calendario de la escuela). Las sesiones ya generadas no se tocan.
 */
async function fechasTemporada(ctx: Ctx, b: Cuerpo) {
  const inici = fecha(b, 'inici');
  const fi = fecha(b, 'fi');
  const r = await fila(ctx.db, `SELECT * FROM temporades WHERE id = ? AND descartada = 0`, ctx.params.id);
  if (!r) throw noTrobat('Temporada non trobada.');
  const t = aTemporada(r);
  const c = await Carga.abrir(ctx);
  const u = ctx.usuario!;
  if (c.temporada.id === t.id) {
    const { r: res } = await ejecutar(c, s => cambiarFechasTemporada(s, inici, fi, actorDe(u, true)), { actor: quien(u), entidad: ['temporada', t.id] });
    await generarPendientes(ctx, { forzar: true });
    return json({ ok: true, aviso: res.aviso ?? null });
  }
  // Temporada preparada (no activa): misma regla, guardado directo.
  const res = cambiarFechasTemporada({ ...c.estado(), temporada: t }, inici, fi, actorDe(u, true));
  if (!res.ok) throw regla(res.mensaje);
  if (res.aviso !== 'Sense cambis.') {
    await ctx.db.batch([
      ctx.db.prepare(`UPDATE temporades SET inici = ?, fi = ? WHERE id = ?`).bind(inici, fi, t.id),
      anotacion(ctx.db, quien(u), 'Dates dera temporada', res.estado.registro[0]?.detalle ?? '', ['temporada', t.id]),
    ]);
  }
  return json({ ok: true, aviso: res.aviso ?? null });
}

/**
 * POST /api/admin/parametres/inici-usatge {data: 'AAAA-MM-DD' | null}: «Data d’inici d’usatge dera app».
 * Antes de esa fecha el generador no crea sesiones (las que ya existen no se tocan). null la quita.
 */
async function inicioUsoRuta(ctx: Ctx, b: Cuerpo) {
  const v = b.data;
  if (v !== null && (typeof v !== 'string' || !RE_FECHA.test(v))) throw invalid('«data» a d’èster ua data (AAAA-MM-DD) o null.');
  const antes = await inicioUso(ctx.db);
  if (antes === v) return json({ ok: true, aviso: 'Sense cambis.' });
  const u = ctx.usuario!;
  await ctx.db.batch([
    v === null
      ? ctx.db.prepare(`DELETE FROM parametres WHERE clau = ?`).bind(P_INICI_US)
      : ctx.db.prepare(`INSERT INTO parametres (clau, valor, modificat) VALUES (?, ?, ?) ON CONFLICT (clau) DO UPDATE SET valor = excluded.valor, modificat = excluded.modificat`)
        .bind(P_INICI_US, v, ctx.instante),
    anotacion(ctx.db, quien(u), 'Data d’inici d’usatge', `${antes ?? '—'} → ${v ?? '—'}`, ['parametre', P_INICI_US]),
  ]);
  return json({ ok: true, aviso: v ? 'Data d’inici d’usatge sauvada.' : 'Data d’inici d’usatge tirada.' });
}

export const RUTAS_CALENDARI: Ruta[] = [
  { m: 'GET', p: '/api/admin/calendari', a: 'admin', f: calendari },
  { m: 'POST', p: '/api/admin/calendari/document', a: 'admin', f: subir, max: MAX_CUERPO },
  { m: 'GET', p: '/api/admin/documents/:id', a: 'admin', f: documento },
  { m: 'POST', p: '/api/admin/non-lectius/previsualitzar', a: 'admin', f: previsualitzar },
  { m: 'POST', p: '/api/admin/non-lectius/lot', a: 'admin', f: lot },
  { m: 'POST', p: '/api/admin/non-lectius/:data/eliminar', a: 'admin', f: eliminar },
  { m: 'POST', p: '/api/admin/temporades/:id/dates', a: 'admin', f: fechasTemporada },
  { m: 'POST', p: '/api/admin/parametres/inici-usatge', a: 'admin', f: inicioUsoRuta },
];
