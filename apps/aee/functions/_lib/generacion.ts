import { generarSesiones, maxF, mesDe, mesesEntre, minF, sumarDias } from '@garona/reglas-aee';
import { Carga, fila, temporadaActiva } from './carga';
import { guardar } from './guardar';
import { ErrorApi } from './http';
import { finDeMes, inicioMesAnterior } from './tiempo';
import type { Ctx } from './tipos';

/*
 * Generación de sesiones perezosa e idempotente. Pages no tiene cron: las lecturas que
 * muestran sesiones (Ara, listas, agenda, inicio de la administración) llaman aquí antes
 * de cargar. Se trabaja mes a mes (cada mes, solo sus sesiones) y se apoya en las claves
 * únicas de D1: dos peticiones a la vez no duplican nada (INSERT … ON CONFLICT DO NOTHING)
 * y el generador nunca pisa una sesión tocada a mano (UPDATE … WHERE versio = ? AND manual = 0).
 *
 * Ventana: desde el día siguiente a la última generación (o el inicio de la temporada la
 * primera vez) y, como mínimo, desde el día 1 del mes anterior (meses que aún se pueden
 * liquidar: un cambio de horario o de monitor resincroniza sus sesiones intactas).
 * Más tarde se puede añadir un Worker con Cron Trigger que llame a esta misma función
 * cada madrugada (ver docs/despliegue-aee.md); seguirá siendo idempotente.
 */

const P_FINS = 'sessions:generades_fins';
/**
 * Fecha de puesta en marcha (parámetro `aee.generar_des_de`, AAAA-MM-DD): el generador nunca crea
 * sesiones antes de ella (p. ej. tras borrar las sesiones de prueba migradas de Zite). Sin ella, nada cambia.
 */
export const P_INICI_US = 'aee.generar_des_de';
export async function inicioUso(db: D1Database): Promise<string | null> {
  const v = (await fila(db, `SELECT valor FROM parametres WHERE clau = ?`, P_INICI_US))?.valor;
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}
const P_DARRERA = 'sessions:darrera_generacio';
/** Entre lecturas, no se repite la revisión durante este tiempo si ya está generado hasta hoy. */
const PAUSA_MS = 10 * 60_000;

export async function generarPendientes(ctx: Ctx, op: { forzar?: boolean; desde?: string } = {}): Promise<{ nuevas: number }> {
  const db = ctx.db;
  let t;
  try { t = await temporadaActiva(db); } catch (e) { if (e instanceof ErrorApi) return { nuevas: 0 }; throw e; }
  const hoy = ctx.ahora.fecha;
  if (hoy < t.inicio) return { nuevas: 0 };
  const hasta = minF(hoy, t.fin);
  const fins = (await fila(db, `SELECT valor FROM parametres WHERE clau = ?`, P_FINS))?.valor as string | undefined;
  const darrera = (await fila(db, `SELECT valor FROM parametres WHERE clau = ?`, P_DARRERA))?.valor as string | undefined;
  if (!op.forzar && fins === hasta && darrera && Date.parse(ctx.instante) - Date.parse(darrera) < PAUSA_MS && Date.parse(ctx.instante) >= Date.parse(darrera)) {
    return { nuevas: 0 };
  }
  let desde = inicioMesAnterior(hoy);
  if (!fins || fins < t.inicio) desde = t.inicio;
  else if (sumarDias(fins, 1) < desde) desde = sumarDias(fins, 1);
  if (op.desde && op.desde < desde) desde = op.desde;
  desde = maxF(desde, t.inicio);
  const uso = await inicioUso(db);
  if (uso) desde = maxF(desde, uso);

  let nuevas = 0;
  for (const mes of desde <= hasta ? mesesEntre(desde, hasta) : []) {
    const a = maxF(desde, `${mes}-01`);
    const b = minF(hasta, finDeMes(mes));
    const carga = await Carga.abrir(ctx);
    await carga.calendario(a, b);
    await carga.sesionesRango(a, b);
    await carga.liquidacionesMeses([mes]);
    const antes = carga.estado();
    const despues = generarSesiones(antes, { fecha: b, hora: '23:59' }, a);
    if (despues === antes) continue;
    const previas = new Set(antes.sesiones.map(x => x.id));
    const n = despues.sesiones.filter(x => !previas.has(x.id)).length;
    const r = await guardar(carga, antes, despues, {
      actor: { id: null, nombre: 'Automatic' }, modo: 'generacio', accion: 'Sessions generades', detalle: `${mesDe(a)} · ${n} naua(s)`, entidad: ['sessions', mes],
    });
    nuevas += r.nuevasSesiones.length;
  }
  const up = `INSERT INTO parametres (clau, valor, modificat) VALUES (?, ?, ?) ON CONFLICT (clau) DO UPDATE SET valor = excluded.valor, modificat = excluded.modificat`;
  await db.batch([
    db.prepare(up).bind(P_FINS, fins && fins > hasta ? fins : hasta, ctx.instante),
    db.prepare(up).bind(P_DARRERA, ctx.instante, ctx.instante),
  ]);
  return { nuevas };
}
