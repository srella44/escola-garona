import {
  agendaMonitor, candidatosSubstitucion, estadoLista, mesDe, mesEnviado, mesMonitor, minF, pagoSesion, sesionesDeMonitor, sumarDias, vigente,
} from '@garona/reglas-aee';
import { Carga } from '../carga';
import { nombres, type Ruta } from '../comun';
import { generarPendientes } from '../generacion';
import { instantanea } from '../instantanea';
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
  const s = c.estado();
  const a = agendaMonitor(s, u.id, ctx.ahora);
  const m = mesMonitor(s, u.id, mes);
  return json({
    hoy: a.hoy, foco: a.foco, listasPendientes: a.listasPendientes, proximas: a.proximas,
    mes: { mes, estado: m.r.estado, total: m.r.total, sesiones: m.r.sesiones, minutos: m.r.minutos, enEspera: m.enEspera.length, estimadoEspera: m.estimadoEspera },
    ...nombres(s), ...instantanea(c, u),
  });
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
  const s = c.estado();
  const m = mesMonitor(s, u.id, mes);
  const propias = new Set(s.asignaciones.filter(x => x.monitorId === u.id && vigente(x.desde, x.hasta, ctx.ahora.fecha)).map(x => x.actividadId));
  return json({
    mes, bloqueado: mesEnviado(s, u.id, mes),
    sesiones: sesionesDeMonitor(s, u.id, mes).map(x => ({ ...x, lista: estadoLista(s, x.ses, ctx.ahora), pago: pagoSesion(s, x.ses) })),
    resumen: { ...m.r, liq: undefined }, enEspera: m.enEspera, estimadoEspera: m.estimadoEspera,
    companhs: candidatosSubstitucion(s, u.id).map(x => ({ id: x.id, nombre: x.nombre })),
    activitatsExtra: s.actividades.filter(a => propias.has(a.id)).map(a => ({ id: a.id, nombre: a.nombre })),
    ...nombres(s), ...instantanea(c, u),
  });
}

export const RUTAS_MONITOR: Ruta[] = [
  { m: 'GET', p: '/api/monitor/ara', a: 'monitor', f: ara },
  { m: 'GET', p: '/api/monitor/mes', a: 'monitor', f: mesMonitorRuta },
  { m: 'POST', p: '/api/monitor/sessions/:id/marcar', a: 'monitor', f: marcar(false) },
  { m: 'POST', p: '/api/monitor/sessions/:id/hora', a: 'monitor', f: hora(false) },
  { m: 'POST', p: '/api/monitor/extra', a: 'monitor', f: extra(false) },
];
