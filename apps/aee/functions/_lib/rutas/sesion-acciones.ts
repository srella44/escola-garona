import { corregirHora, marcarSesion, mesDe, registrarClaseExtra, type Sesion } from '@garona/reglas-aee';
import { Carga } from '../carga';
import { ejecutar, quien } from '../comun';
import { conflicte, entero, fecha, json, noTrobat, prohibit, texto, uno, type Cuerpo } from '../http';
import { actorDe, type Ctx } from '../tipos';

/*
 * Acciones sobre una sesión, compartidas por el monitor (actor sin permisos de administración:
 * solo sus sesiones, mes no enviado) y la administración (cualquier sesión, mes no cerrado).
 * Las comprobaciones finas las hacen las reglas; aquí, además, un monitor nunca llega a ver
 * una sesión que no es suya.
 */

async function cargarSesion(ctx: Ctx, admin: boolean): Promise<[Carga, Sesion]> {
  const u = ctx.usuario!;
  const c = await Carga.abrir(ctx);
  const [ses] = await c.sesionesIds([ctx.params.id]);
  if (!ses) throw noTrobat('Session non trobada.');
  if (!admin && ses.monitorId !== u.id && ses.titularId !== u.id) throw prohibit('Aguesta session non ei tua.');
  await c.calendario(ses.fecha, ses.fecha);
  await c.liquidacionesMeses([mesDe(ses.fecha)]);
  return [c, ses];
}

/**
 * Concurrencia de las ediciones: si la interfaz manda la `versio` de la sesión que tenía en
 * pantalla y ya no es la de la base, 409 (alguien la cambió entre medias): nunca se pisa en silencio.
 */
function comprobarVersion(c: Carga, ses: Sesion, b: Cuerpo) {
  if (b.versio === undefined || b.versio === null) return;
  const v = entero(b, 'versio', { min: 0 });
  if (c.versiones.get(`s:${ses.id}`) !== v) throw conflicte('Aguesta session a cambiat dempús que la dubrisses: torna a cargar.');
}
const versionDe = (c: Carga, id: string) => (c.versiones.get(`s:${id}`) ?? 0) + 1;

/**
 * B3: un monitor no cambia sesiones de un mes que ya ha enviado (Enviada, Revisada o Pagada). La regla
 * lo decide con el estado leído; esta guarda lo vuelve a comprobar DENTRO del lote (transacción): si la
 * administración ha movido la liquidación entre medias, el lote entero se anula (409). La
 * administración sí puede corregir un mes Enviado (máquina de estados); los meses Revisada/Pagada ya
 * los protegen los triggers de D1.
 */
const guardaMesNoEnviado = (ctx: Ctx, admin: boolean, monitorId: string, fecha: string) => (admin ? [] : [
  ctx.db.prepare(`SELECT json(CASE WHEN EXISTS (SELECT 1 FROM liquidacions WHERE monitor_id = ? AND mes = ? AND estat <> 'Borrador') THEN 'mes enviat' ELSE '1' END)`)
    .bind(monitorId, mesDe(fecha)),
]);

export const marcar = (admin: boolean) => async (ctx: Ctx, b: Cuerpo) => {
  const accio = uno(b, 'accio', ['normal', 'substitut', 'anullada'] as const);
  const substitut = texto(b, 'substitutId', { opcional: true, max: 100 }) || undefined;
  // Opcional: hora real en el mismo cambio (un solo lote, una sola versión).
  const h = b.inici !== undefined || b.fi !== undefined ? { inici: texto(b, 'inici', { max: 5 }), fi: texto(b, 'fi', { max: 5 }) } : null;
  const [c, ses] = await cargarSesion(ctx, admin);
  comprobarVersion(c, ses, b);
  const u = ctx.usuario!;
  const act = actorDe(u, admin);
  const { r, estado } = await ejecutar(c, s => {
    const r1 = marcarSesion(s, ses.id, accio, act, substitut);
    if (!r1.ok || !h || accio === 'anullada') return r1;
    const x = r1.estado.sesiones.find(y => y.id === ses.id)!;
    if (x.inicio === h.inici && x.fin === h.fi) return r1;
    const r2 = corregirHora(r1.estado, ses.id, h.inici, h.fi, act);
    return r2.ok ? { ...r2, aviso: r1.aviso ?? r2.aviso } : r2;
  }, { actor: quien(u), entidad: ['sessio', ses.id], guardas: guardaMesNoEnviado(ctx, admin, u.id, ses.fecha) });
  return json({ ok: true, aviso: r.aviso ?? null, sesion: estado.sesiones.find(x => x.id === ses.id), versio: versionDe(c, ses.id) });
};

export const hora = (admin: boolean) => async (ctx: Ctx, b: Cuerpo) => {
  const inici = texto(b, 'inici', { max: 5 });
  const fi = texto(b, 'fi', { max: 5 });
  const [c, ses] = await cargarSesion(ctx, admin);
  comprobarVersion(c, ses, b);
  const u = ctx.usuario!;
  const { r, estado } = await ejecutar(c, s => corregirHora(s, ses.id, inici, fi, actorDe(u, admin)), {
    actor: quien(u), entidad: ['sessio', ses.id], guardas: guardaMesNoEnviado(ctx, admin, u.id, ses.fecha),
  });
  return json({ ok: true, aviso: r.aviso ?? null, sesion: estado.sesiones.find(x => x.id === ses.id), versio: versionDe(c, ses.id) });
};

/** Clase extra o recuperación. Monitor: de sus actividades y pendiente de aprobar; administración: aprobada. */
export const extra = (admin: boolean) => async (ctx: Ctx, b: Cuerpo) => {
  const u = ctx.usuario!;
  const datos = {
    actividadId: texto(b, 'activitatId', { max: 100 }), fecha: fecha(b, 'data'), inicio: texto(b, 'inici', { max: 5 }), fin: texto(b, 'fi', { max: 5 }),
    tipo: uno(b, 'tipus', ['Extraordinària', 'Recuperacion'] as const), monitorId: admin ? texto(b, 'monitorId', { max: 100 }) : u.id,
    detalle: texto(b, 'detall', { opcional: true, max: 500 }),
  };
  const c = await Carga.abrir(ctx);
  await c.calendario(datos.fecha, datos.fecha);
  await c.sesionesRango(datos.fecha, datos.fecha, { actividadId: datos.actividadId });
  await c.liquidacionesMeses([mesDe(datos.fecha)], datos.monitorId);
  const { r, estado } = await ejecutar(c, s => registrarClaseExtra(s, datos, actorDe(u, admin), ctx.ahora), {
    actor: quien(u), entidad: ['sessio', null], guardas: guardaMesNoEnviado(ctx, admin, u.id, datos.fecha),
  });
  const nueva = estado.sesiones.find(x => x.plaza === null && x.fecha === datos.fecha && x.actividadId === datos.actividadId && !c.versiones.has(`s:${x.id}`));
  return json({ ok: true, aviso: r.aviso ?? null, sesion: nueva ?? null }, 201);
};
