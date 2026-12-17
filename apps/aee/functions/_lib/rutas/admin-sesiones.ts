import { estadoPase, mesDe, mesesEntre, minF, pagoSesion, sesionesPrevistas, sumarDias } from '@garona/reglas-aee';
import { Carga } from '../carga';
import { nombres, type Ruta } from '../comun';
import { generarPendientes } from '../generacion';
import { instantanea } from '../instantanea';
import { invalid, json, RE_FECHA } from '../http';
import { inicioMesAnterior } from '../tiempo';
import type { Ctx } from '../tipos';
import { extra, hora, marcar } from './sesion-acciones';

/* Agenda de sesiones de la administración (filtrada por fechas, monitor y actividad). */

const MAX_DIAS = 62;

/** GET /api/admin/sessions?desde=&fins=&monitor=&activitat= */
async function agenda(ctx: Ctx) {
  const sp = ctx.url.searchParams;
  const hoy = ctx.ahora.fecha;
  const desde = sp.get('desde') ?? sumarDias(hoy, -7);
  const fins = sp.get('fins') ?? sumarDias(hoy, 7);
  if (!RE_FECHA.test(desde) || !RE_FECHA.test(fins) || fins < desde) throw invalid('Dates non valides.');
  if (sumarDias(desde, MAX_DIAS) < fins) throw invalid(`Eth periòde non pòt passar de ${MAX_DIAS} dies.`);
  const monitor = sp.get('monitor') || undefined;
  const actividad = sp.get('activitat') || undefined;
  if (fins >= inicioMesAnterior(hoy)) await generarPendientes(ctx);
  const c = await Carga.abrir(ctx);
  await c.calendario(desde, fins);
  const ses = await c.sesionesRango(desde, fins, { deMonitor: monitor, actividadId: actividad });
  await c.asistencias(ses.map(x => x.id));
  // Lo pendiente de resolver (de cualquier fecha) va siempre: la agenda lo cuenta y lo enseña aparte.
  const porResolver = await c.sesionesPorResolver();
  await c.totalesLista();
  await c.liquidacionesMeses([...new Set([...mesesEntre(desde, fins), ...porResolver.map(x => mesDe(x.fecha))])]);
  const s = c.estado();
  const previstas = fins >= hoy ? sesionesPrevistas(s, desde < hoy ? hoy : desde, fins, ctx.ahora)
    .filter(p => (!monitor || p.monitorId === monitor || p.titularId === monitor) && (!actividad || p.actividadId === actividad)) : [];
  return json({
    desde, fins,
    sesiones: s.sesiones.filter(x => x.fecha >= desde && x.fecha <= fins && (!monitor || x.monitorId === monitor || x.titularId === monitor) && (!actividad || x.actividadId === actividad))
      .map(x => ({ ...x, pago: pagoSesion(s, x), lista: estadoPase(s, x, ctx.ahora) })),
    previstas, liquidaciones: s.liquidaciones.filter(l => l.mes >= mesDe(desde) && l.mes <= mesDe(minF(fins, hoy))).map(l => ({ monitorId: l.monitorId, mes: l.mes, estado: l.estado })),
    ...nombres(s), ...instantanea(c, ctx.usuario!),
  });
}

export const RUTAS_SESIONES: Ruta[] = [
  { m: 'GET', p: '/api/admin/sessions', a: 'admin', f: agenda },
  { m: 'POST', p: '/api/admin/sessions/:id/marcar', a: 'admin', f: marcar(true) },
  { m: 'POST', p: '/api/admin/sessions/:id/hora', a: 'admin', f: hora(true) },
  { m: 'POST', p: '/api/admin/extra', a: 'admin', f: extra(true) },
];
