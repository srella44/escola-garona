import {
  agendaMonitor, candidatosSubstitucion, estadoPase, mesDe, mesEnviado, mesMonitor, minF, pagoSesion, sesionesDeMonitor, sumarDias, vigente,
} from '@garona/reglas-aee';
import { Carga, fila } from '../carga';
import { nombres, type Ruta } from '../comun';
import { generarPendientes } from '../generacion';
import { anotacion } from '../guardar';
import { estadoVisible, instantanea } from '../instantanea';
import { json, mes as validarMes } from '../http';
import { finDeMes, inicioMesAnterior } from '../tiempo';
import type { Ctx } from '../tipos';
import { extra, hora, marcar } from './sesion-acciones';

/* Pantallas del monitor: «Ara» y «Eth mèn mes». Solo sus sesiones (también las que cubre como sustituto). */

/** GET /api/monitor/ara: la clase de ahora, el resto de hoy, listas atrasadas, próximas y el mes de un vistazo. */
async function ara(ctx: Ctx) {
  const u = ctx.usuario!;
  await generarPendientes(ctx);
  const hoy = ctx.ahora.fecha;
  const mes = mesDe(hoy);
  const hasta = sumarDias(hoy, 7);
  const c = await Carga.abrir(ctx);
  await c.calendario(hoy, hasta);
  const ses = await c.sesionesRango(minF(sumarDias(hoy, -14), `${mes}-01`), hasta, { deMonitor: u.id });
  await c.asistencias(ses.map(x => x.id));
  await c.liquidacionesMeses([mes], u.id);
  // Alumnado de las clases de hoy (la tarjeta de «ahora» cuenta alumnos y presentes).
  for (const x of ses.filter(y => y.fecha === hoy && y.monitorId === u.id)) await c.plantillaDe(x.id);
  await c.totalesLista();
  const s = estadoVisible(c.estado(), u);
  const a = agendaMonitor(s, u.id, ctx.ahora);
  const m = mesMonitor(s, u.id, mes);
  return json({
    hoy: a.hoy, foco: a.foco, listasPendientes: a.listasPendientes, proximas: a.proximas,
    mes: { mes, estado: m.r.estado, total: m.r.total, sesiones: m.r.sesiones, minutos: m.r.minutos, enEspera: m.enEspera.length, estimadoEspera: m.estimadoEspera },
    avisoIban: await avisoIban(ctx), ...nombres(s), ...instantanea(c, u),
  });
}

/** Aviso pendiente de un cambio de IBAN (M3): la fecha del cambio, hasta que la persona lo lea. */
async function avisoIban(ctx: Ctx): Promise<{ fecha: string } | null> {
  const r = await fila(ctx.db, `SELECT iban_canviat FROM monitors WHERE id = ? AND iban_avis = 1`, ctx.usuario!.id);
  return r?.iban_canviat ? { fecha: String(r.iban_canviat) } : null;
}

/** POST /api/monitor/iban/vist: la persona ha leído el aviso del cambio de su IBAN (queda en el registro). */
async function ibanVisto(ctx: Ctx) {
  const u = ctx.usuario!;
  const r = await ctx.db.prepare(`UPDATE monitors SET iban_avis = 0 WHERE id = ? AND iban_avis = 1`).bind(u.id).run();
  if ((r.meta.changes ?? 0) > 0) await anotacion(ctx.db, { id: u.id, nombre: u.nombre }, 'Avís de cambi d’IBAN vist', u.nombre, ['monitor', u.id]).run();
  return json({ ok: true });
}

/** GET /api/monitor/mes?mes=AAAA-MM: sesiones del mes (propias, cubiertas y cedidas), importe y lo que espera validación. */
async function mesMonitorRuta(ctx: Ctx) {
  const u = ctx.usuario!;
  const mes = validarMes(ctx.url.searchParams.get('mes') ?? mesDe(ctx.ahora.fecha));
  if (mes >= mesDe(inicioMesAnterior(ctx.ahora.fecha))) await generarPendientes(ctx);
  const c = await Carga.abrir(ctx);
  const ses = await c.sesionesRango(`${mes}-01`, finDeMes(mes), { deMonitor: u.id });
  await c.asistencias(ses.map(x => x.id));
  await c.liquidacionesMeses([mes], u.id);
  await c.asignacionesDeMonitor(u.id);
  await c.totalesLista();
  const s = estadoVisible(c.estado(), u);
  const m = mesMonitor(s, u.id, mes);
  const propias = new Set(s.asignaciones.filter(x => x.monitorId === u.id && vigente(x.desde, x.hasta, ctx.ahora.fecha)).map(x => x.actividadId));
  return json({
    mes, bloqueado: mesEnviado(s, u.id, mes),
    sesiones: sesionesDeMonitor(s, u.id, mes).map(x => ({ ...x, lista: estadoPase(s, x.ses, ctx.ahora), pago: pagoSesion(s, x.ses) })),
    resumen: { ...m.r, liq: undefined }, enEspera: m.enEspera, estimadoEspera: m.estimadoEspera,
    companhs: candidatosSubstitucion(s, u.id).map(x => ({ id: x.id, nombre: x.nombre })),
    activitatsExtra: s.actividades.filter(a => propias.has(a.id)).map(a => ({ id: a.id, nombre: a.nombre })),
    avisoIban: await avisoIban(ctx), ...nombres(s), ...instantanea(c, u),
  });
}

export const RUTAS_MONITOR: Ruta[] = [
  { m: 'GET', p: '/api/monitor/ara', a: 'monitor', f: ara },
  { m: 'GET', p: '/api/monitor/mes', a: 'monitor', f: mesMonitorRuta },
  { m: 'POST', p: '/api/monitor/sessions/:id/marcar', a: 'monitor', f: marcar(false) },
  { m: 'POST', p: '/api/monitor/sessions/:id/hora', a: 'monitor', f: hora(false) },
  { m: 'POST', p: '/api/monitor/extra', a: 'monitor', f: extra(false) },
  { m: 'POST', p: '/api/monitor/iban/vist', a: 'usuario', f: ibanVisto },
];
