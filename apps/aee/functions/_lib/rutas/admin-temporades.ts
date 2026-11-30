import {
  activarTemporadaPreparada, descartarTemporadaPreparada, planTemporadaInicial, type ConservaDescarte, resumenPlanTemporada, validarNuevaTemporada, validarPlanTemporada,
  type ConfigTemporada, type PlanTemporada, type Temporada,
} from '@garona/reglas-aee';
import { Carga, fila } from '../carga';
import { ejecutar, nombres, quien, type Ruta } from '../comun';
import { aTemporada } from '../filas';
import { anotacion } from '../guardar';
import { conflicte, fecha, invalid, json, noTrobat, regla, texto, type Cuerpo } from '../http';
import { instantanea } from '../instantanea';
import { actorDe, type Ctx } from '../tipos';

/*
 * «Nau cors» (sustituye a crear y activar temporadas solo por la API): la temporada siguiente se
 * prepara aparte (`temporades` en Arxivada + `preparacio_temporada` con el plan) y nada de la activa
 * cambia hasta «Activar», que lo aplica todo en un único lote (regla `activarTemporadaPreparada`).
 */

/** Estado con lo que necesita el plan: tarifas de la temporada activa y asignaciones de esta temporada en adelante. */
async function cargar(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  await c.tarifas();
  await c.asignacionesVigentesDesde(c.temporada.inicio);
  return c;
}

async function preparada(ctx: Ctx): Promise<{ temporada: Temporada; plan: PlanTemporada } | null> {
  const r = await fila(ctx.db, `SELECT t.*, p.pla FROM preparacio_temporada p JOIN temporades t ON t.id = p.temporada_id`);
  if (!r) return null;
  return { temporada: aTemporada(r), plan: JSON.parse(String(r.pla)) as PlanTemporada };
}

/** GET /api/admin/nau-cors: la temporada activa, la preparada (si hay) con su plan, su calendario y el resumen de lo que hará «Activar». */
async function ver(ctx: Ctx) {
  const c = await cargar(ctx);
  const p = await preparada(ctx);
  const s = c.estado();
  let calendari = null;
  if (p) {
    const n = await fila(ctx.db, `SELECT count(*) AS n FROM dies_non_lectius WHERE data BETWEEN ? AND ?`, p.temporada.inicio, p.temporada.fin);
    const d = await fila(ctx.db, `SELECT nom FROM documents WHERE temporada_id = ? AND tipus = 'calendari' AND actual = 1`, p.temporada.id);
    calendari = { nonLectius: Number(n?.n ?? 0), document: d ? String(d.nom) : null };
  }
  return json({
    preparada: p ? { temporada: p.temporada, plan: p.plan, calendari, conserva: await conserva(ctx, p.temporada), resumen: resumenPlanTemporada(s, p.plan, p.temporada), error: validarNuevaTemporada(s, p.temporada) ?? validarPlanTemporada(s, p.plan) } : null,
    ...nombres(s), ...instantanea(c, ctx.usuario!),
  });
}

function datos(b: Cuerpo) {
  return { nombre: texto(b, 'nom', { max: 60 }).trim(), inicio: fecha(b, 'inici'), fin: fecha(b, 'fi') };
}

/** POST /api/admin/nau-cors {nom, inici, fi} (y la ruta antigua POST /api/admin/temporades): prepara la temporada siguiente con el plan inicial. */
async function crear(ctx: Ctx, b: Cuerpo) {
  const d = datos(b);
  const c = await cargar(ctx);
  const s = c.estado();
  const e = validarNuevaTemporada(s, d);
  if (e) throw regla(e);
  if (await fila(ctx.db, `SELECT 1 AS x FROM preparacio_temporada`)) throw conflicte('Ja i a ua temporada preparada: contunha-la o activa-la.');
  if (await fila(ctx.db, `SELECT 1 AS x FROM temporades WHERE nom = ? AND descartada = 0`, d.nombre)) throw regla('Ja i a ua temporada damb aguest nòm.');
  const plan = planTemporadaInicial(s);
  const id = ctx.uuid();
  const u = ctx.usuario!;
  await ctx.db.batch([
    ctx.db.prepare(`INSERT INTO temporades (id, nom, inici, fi, estat, config) VALUES (?, ?, ?, ?, 'Arxivada', ?)`).bind(id, d.nombre, d.inicio, d.fin, JSON.stringify(plan.config)),
    ctx.db.prepare(`INSERT INTO preparacio_temporada (temporada_id, pla) VALUES (?, ?)`).bind(id, JSON.stringify(plan)),
    anotacion(ctx.db, quien(u), 'Temporada preparada', `${d.nombre} · ${d.inicio}→${d.fin} (activa: ${s.temporada.nombre})`, ['temporada', id]),
  ]);
  return json({ ok: true, id, aviso: `${d.nombre} preparada. Era temporada activa non cambie enquia «Activar».` }, 201);
}

/** Forma del plan (los valores los valida la regla). */
function plan(v: unknown): PlanTemporada {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw invalid('«pla» non valid.');
  const p = v as { config?: unknown; actividades?: unknown };
  if (!p.config || typeof p.config !== 'object' || !Array.isArray(p.actividades) || p.actividades.length > 300) throw invalid('«pla» non valid.');
  const c = p.config as Record<string, unknown>;
  const n = (k: string) => { if (typeof c[k] !== 'number') throw invalid(`«${k}» non valid.`); return c[k] as number; };
  if (typeof c.etiquetaPack !== 'string' || !Array.isArray(c.packIncluye) || c.packIncluye.some(x => typeof x !== 'string')) throw invalid('«config» non valida.');
  const config: ConfigTemporada = {
    cuotaSocio: n('cuotaSocio'), precioPack: n('precioPack'), etiquetaPack: c.etiquetaPack, packIncluye: c.packIncluye as string[], anualEsperado: n('anualEsperado'),
    mensualSugerido: n('mensualSugerido'), mensualSugeridoTarde: n('mensualSugeridoTarde'), anualSugerido: n('anualSugerido'),
  };
  const actividades = p.actividades.map(x => {
    const a = x as Record<string, unknown>;
    const t = a.tarifas as Record<string, unknown> | undefined;
    const imp = (k: string) => { const y = t?.[k]; if (y !== null && typeof y !== 'number') throw invalid('«tarifas» non valides.'); return y as number | null; };
    if (typeof a.actividadId !== 'string' || typeof a.mantener !== 'boolean' || !t || !Array.isArray(a.asignaciones) || a.asignaciones.some(y => typeof y !== 'string')) throw invalid('«pla» non valid.');
    return { actividadId: a.actividadId, mantener: a.mantener, tarifas: { Mensuau: imp('Mensuau'), Annau: imp('Annau') }, asignaciones: a.asignaciones as string[] };
  });
  return { config, actividades };
}

async function deId(ctx: Ctx) {
  const p = await preparada(ctx);
  if (!p || p.temporada.id !== ctx.params.id) throw noTrobat('Temporada preparada non trobada.');
  return p;
}

/** POST /api/admin/nau-cors/:id {nom?, inici?, fi?, pla?}: cambia la temporada preparada (no toca la activa). */
async function guardar(ctx: Ctx, b: Cuerpo) {
  const p = await deId(ctx);
  const c = await cargar(ctx);
  const s = c.estado();
  const t = b.nom === undefined ? p.temporada : { ...p.temporada, ...datos(b) };
  const pl = b.pla === undefined ? p.plan : plan(b.pla);
  const e = validarNuevaTemporada(s, t) ?? validarPlanTemporada(s, pl);
  if (e) throw regla(e);
  if (t.nombre !== p.temporada.nombre && await fila(ctx.db, `SELECT 1 AS x FROM temporades WHERE nom = ? AND id <> ? AND descartada = 0`, t.nombre, t.id)) throw regla('Ja i a ua temporada damb aguest nòm.');
  const r = resumenPlanTemporada(s, pl, t);
  const u = ctx.usuario!;
  await ctx.db.batch([
    ctx.db.prepare(`UPDATE temporades SET nom = ?, inici = ?, fi = ?, config = ? WHERE id = ? AND estat = 'Arxivada'`).bind(t.nombre, t.inicio, t.fin, JSON.stringify(pl.config), t.id),
    ctx.db.prepare(`UPDATE preparacio_temporada SET pla = ?, modificat = ? WHERE temporada_id = ?`).bind(JSON.stringify(pl), ctx.instante, t.id),
    anotacion(ctx.db, quien(u), 'Temporada preparada: cambis', `${t.nombre} · ${t.inicio}→${t.fin} · ${r.siguen.length} activitat(s), ${r.tarifas} tarifa(s), ${r.asignacionesSiguen + r.asignacionesNuevas} assignacion(s)`, ['temporada', t.id]),
  ]);
  return json({ ok: true, aviso: 'Preparacion sauvada.' });
}

/**
 * POST /api/admin/nau-cors/:id/activar (y la ruta antigua /api/admin/temporades/:id/activar): aplica el plan
 * y la nueva pasa a ser la activa, todo en un lote. Después el generador empieza la temporada nueva desde cero.
 */
async function activar(ctx: Ctx) {
  const p = await deId(ctx);
  const c = await cargar(ctx);
  const u = ctx.usuario!;
  const db = ctx.db;
  const { r } = await ejecutar(c, s => activarTemporadaPreparada(s, p.temporada, p.plan, actorDe(u, true)), {
    actor: quien(u), entidad: ['temporada', p.temporada.id],
    extra: [
      db.prepare(`UPDATE temporades SET estat = 'Arxivada' WHERE estat = 'Activa'`),
      db.prepare(`UPDATE temporades SET estat = 'Activa' WHERE id = ?`).bind(p.temporada.id),
      db.prepare(`DELETE FROM preparacio_temporada WHERE temporada_id = ?`).bind(p.temporada.id),
      db.prepare(`DELETE FROM parametres WHERE clau = 'sessions:generades_fins'`),
    ],
  });
  return json({ ok: true, aviso: r.aviso ?? null });
}

/** Lo que se conserva al descartar: días no lectivos de sus fechas y su calendario (los documentos no se borran). */
async function conserva(ctx: Ctx, t: Temporada): Promise<ConservaDescarte> {
  const n = await fila(ctx.db, `SELECT count(*) AS n FROM dies_non_lectius WHERE data BETWEEN ? AND ?`, t.inicio, t.fin);
  const d = await fila(ctx.db, `SELECT nom FROM documents WHERE temporada_id = ? AND tipus = 'calendari' AND actual = 1`, t.id);
  return { nonLectius: Number(n?.n ?? 0), documento: d ? String(d.nom) : null };
}

/**
 * POST /api/admin/nau-cors/:id/descartar: tira la preparación (el plan) y marca la temporada como
 * descartada (la app ya no la ve; sus documentos no se borran). La temporada activa no cambia.
 */
async function descartar(ctx: Ctx) {
  const p = await deId(ctx);
  const c = await Carga.abrir(ctx);
  const u = ctx.usuario!;
  const r = descartarTemporadaPreparada(c.estado(), p.temporada, actorDe(u, true), await conserva(ctx, p.temporada));
  if (!r.ok) throw regla(r.mensaje);
  const db = ctx.db;
  await db.batch([
    db.prepare(`DELETE FROM preparacio_temporada WHERE temporada_id = ?`).bind(p.temporada.id),
    db.prepare(`UPDATE temporades SET descartada = 1 WHERE id = ? AND estat = 'Arxivada'`).bind(p.temporada.id),
    anotacion(db, quien(u), r.estado.registro[0].accion, r.estado.registro[0].detalle, ['temporada', p.temporada.id]),
  ]);
  return json({ ok: true, aviso: r.aviso ?? null });
}

export const RUTAS_TEMPORADES: Ruta[] = [
  { m: 'POST', p: '/api/admin/nau-cors/:id/descartar', a: 'admin', f: descartar },
  { m: 'GET', p: '/api/admin/nau-cors', a: 'admin', f: ver },
  { m: 'POST', p: '/api/admin/nau-cors', a: 'admin', f: crear },
  { m: 'POST', p: '/api/admin/nau-cors/:id', a: 'admin', f: guardar },
  { m: 'POST', p: '/api/admin/nau-cors/:id/activar', a: 'admin', f: activar },
  { m: 'POST', p: '/api/admin/temporades', a: 'admin', f: crear },
  { m: 'POST', p: '/api/admin/temporades/:id/activar', a: 'admin', f: activar },
];
