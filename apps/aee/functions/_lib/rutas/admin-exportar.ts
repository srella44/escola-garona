import {
  csvActividades, csvAsistencia, csvLiquidaciones, csvMonitores, csvRegistro, csvSesiones, MAX_MESES_INFORME, mesDe, mesesEntre, sumarDias,
  type FiltroAsistencia,
} from '@garona/reglas-aee';
import { Carga, filas } from '../carga';
import { quien, type Ruta } from '../comun';
import { anotacion } from '../guardar';
import { instantanea } from '../instantanea';
import { invalid, json, mes as validarMes, noTrobat, RE_FECHA } from '../http';
import { finDeMes } from '../tiempo';
import type { Ctx } from '../tipos';

/*
 * Exportaciones CSV (todas de la administración, filtradas y sin truncar en silencio: si el
 * intervalo es demasiado grande se rechaza) e informe de asistencia con filtros. Cada descarga
 * queda en el registro («Exportacion CSV»). Ninguna lleva IBAN.
 */

const MAX_DIAS = 366;

/** Meses `desde`–`fins` (AAAA-MM) del informe; por defecto el mes actual; máximo 12. */
function rangoMeses(ctx: Ctx): { desde: string; hasta: string } {
  const sp = ctx.url.searchParams;
  const unMes = sp.get('mes');
  const desde = validarMes(sp.get('desde') ?? unMes ?? mesDe(ctx.ahora.fecha), 'desde');
  const hasta = validarMes(sp.get('fins') ?? unMes ?? desde, 'fins');
  if (hasta < desde) throw invalid('«fins» a d’èster igual o posterior a «desde».');
  if (mesesEntre(`${desde}-01`, `${hasta}-01`).length > MAX_MESES_INFORME) throw invalid(`Massa mesi (màxim ${MAX_MESES_INFORME}).`);
  return { desde, hasta };
}
function rangoFechas(ctx: Ctx): { desde: string; hasta: string } {
  const sp = ctx.url.searchParams;
  const desde = sp.get('desde') ?? '';
  const hasta = sp.get('fins') ?? '';
  if (!RE_FECHA.test(desde) || !RE_FECHA.test(hasta)) throw invalid('«desde» e «fins» an d’èster dates (AAAA-MM-DD).');
  if (hasta < desde) throw invalid('«fins» a d’èster igual o posterior a «desde».');
  if (sumarDias(desde, MAX_DIAS) < hasta) throw invalid(`Interval massa gran (màxim ${MAX_DIAS} dies).`);
  return { desde, hasta };
}

/** Estado del informe de asistencia: sesiones del intervalo (y actividad), su asistencia, pruebas y alumnado. */
export async function cargarAsistencia(ctx: Ctx, f: FiltroAsistencia) {
  const c = await Carga.abrir(ctx);
  const ses = await c.sesionesRango(`${f.desde}-01`, finDeMes(f.hasta), { actividadId: f.actividadId ?? undefined });
  await c.asistencias(ses.map(x => x.id));
  await c.pruebasDeSesiones(ses.map(x => x.id));
  const s = c.estado();
  await c.alumnosIds([...s.asistencias.map(a => a.alumnoId), ...s.pruebas.map(p => p.alumnoId)]);
  return c;
}
function filtroAsistencia(ctx: Ctx): FiltroAsistencia {
  const sp = ctx.url.searchParams;
  return { ...rangoMeses(ctx), actividadId: sp.get('activitat')?.slice(0, 100) || null, alumnoId: sp.get('alumne')?.slice(0, 100) || null };
}

/** GET /api/admin/assistencia?desde=&fins=&activitat= (o ?mes=): estado para el informe (los filtros de alumno, en la pantalla). */
export async function informeAsistenciaRuta(ctx: Ctx) {
  const f = filtroAsistencia(ctx);
  const c = await cargarAsistencia(ctx, f);
  return json({ mes: f.desde, desde: f.desde, fins: f.hasta, ...instantanea(c, ctx.usuario!) });
}

const csv = (texto: string, nombre: string) => new Response(texto, {
  headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${nombre}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});

/** GET /api/admin/exportar/:fitxer (assistencia.csv, sessions.csv, activitats.csv, monitors.csv, liquidacions.csv, registre.csv). */
async function exportar(ctx: Ctx) {
  const u = ctx.usuario!;
  const fitxer = ctx.params.fitxer;
  let texto: string;
  let nombre: string;
  let detalle: string;
  switch (fitxer) {
    case 'assistencia.csv': {
      const f = filtroAsistencia(ctx);
      const c = await cargarAsistencia(ctx, f);
      texto = csvAsistencia(c.estado(), f);
      nombre = `assistencia-${f.desde}${f.hasta !== f.desde ? `_${f.hasta}` : ''}.csv`;
      detalle = `Assisténcia · ${f.desde}${f.hasta !== f.desde ? `→${f.hasta}` : ''}${f.actividadId ? ` · ${c.estado().actividades.find(a => a.id === f.actividadId)?.nombre ?? f.actividadId}` : ''}${f.alumnoId ? ' · un alumne' : ''}`;
      break;
    }
    case 'sessions.csv': {
      const { desde, hasta } = rangoFechas(ctx);
      const c = await Carga.abrir(ctx);
      await c.sesionesRango(desde, hasta);
      texto = csvSesiones(c.estado(), desde, hasta);
      nombre = `sessions-${desde}_${hasta}.csv`;
      detalle = `Sessions · ${desde}→${hasta}`;
      break;
    }
    case 'activitats.csv': {
      const c = await Carga.abrir(ctx);
      await c.asignacionesVigentesDesde(ctx.ahora.fecha);
      await c.tarifas();
      texto = csvActividades(c.estado(), ctx.ahora.fecha);
      nombre = 'activitats.csv';
      detalle = 'Activitats';
      break;
    }
    case 'monitors.csv': {
      const c = await Carga.abrir(ctx);
      texto = csvMonitores(c.estado());
      nombre = 'monitors.csv';
      detalle = 'Monitors (sense IBAN)';
      break;
    }
    case 'liquidacions.csv': {
      const { desde, hasta } = rangoMeses(ctx);
      const meses = mesesEntre(`${desde}-01`, `${hasta}-01`);
      const c = await Carga.abrir(ctx);
      await c.sesionesRango(`${desde}-01`, finDeMes(hasta));
      await c.liquidacionesMeses(meses);
      texto = csvLiquidaciones(c.estado(), meses);
      nombre = `liquidacions-${desde}${hasta !== desde ? `_${hasta}` : ''}.csv`;
      detalle = `Liquidacions · ${desde}${hasta !== desde ? `→${hasta}` : ''}`;
      break;
    }
    case 'registre.csv': {
      const { desde, hasta } = rangoFechas(ctx);
      const q = (ctx.url.searchParams.get('q') ?? '').trim().slice(0, 60);
      const w = ['at >= ?', 'at < ?'];
      const p: string[] = [`${desde}T00:00:00`, `${sumarDias(hasta, 1)}T00:00:00`];
      if (q) { const l = `%${q.replace(/[\\%_]/g, x => `\\${x}`)}%`; w.push(`(accio LIKE ? ESCAPE '\\' OR detall LIKE ? ESCAPE '\\' OR actor_nom LIKE ? ESCAPE '\\')`); p.push(l, l, l); }
      const rs = await filas(ctx.db, `SELECT at, actor_nom, accio, detall FROM registre WHERE ${w.join(' AND ')} ORDER BY id`, ...p);
      texto = csvRegistro(rs.map(r => ({ at: String(r.at), quien: String(r.actor_nom), accion: String(r.accio), detalle: String(r.detall) })));
      nombre = `registre-${desde}_${hasta}.csv`;
      detalle = `Registre · ${desde}→${hasta}${q ? ` · «${q}»` : ''} · ${rs.length} entrada(s)`;
      break;
    }
    default: throw noTrobat('Exportacion non trobada.');
  }
  await anotacion(ctx.db, quien(u), 'Exportacion CSV', detalle, ['exportacio', fitxer]).run();
  return csv(texto, nombre);
}

export const RUTAS_EXPORTAR: Ruta[] = [
  { m: 'GET', p: '/api/admin/exportar/:fitxer', a: 'admin', f: exportar },
];
