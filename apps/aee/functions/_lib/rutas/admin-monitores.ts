import {
  anadirAjuste, avanzarLiquidaciones, enmascararIban, cambiarEstadoLiquidacion, copiarIban, corregirLiquidacionPagada, eliminarAjuste, eliminarMonitor, ENTIDAD_AEE_DEFECTO,
  guardarEntidad, guardarMonitor, mesesEntre, minF, type HistoriaMonitor,
  guardarObservaciones, monitoresConImporte, resumenesMes, revelarIban, revelarIbanesMes, type DatosMonitor, type EntidadAee, type EstadoLiq, type Rol,
} from '@garona/reglas-aee';
import { cerrarReautenticacion, desbloquear, generarCodigo, verificarPinPropio } from '../acceso';
import { generarPendientes } from '../generacion';
import { Carga, fila, filas, filasEn } from '../carga';
import { ejecutar, nombres, quien, type Ruta } from '../comun';
import { descifrarIban, ibanValido } from '../cripto';
import { aAjuste } from '../filas';
import { anotacion } from '../guardar';
import { instantanea } from '../instantanea';
import type { Credencial } from '@garona/reglas-aee';
import { booleano, conflicte, entero, enteroONulo, json, lista, mes as validarMes, noTrobat, regla, texto, uno, type Cuerpo } from '../http';
import { finDeMes } from '../tiempo';
import { actorDe, type Ctx } from '../tipos';

/* Monitores (IBAN siempre enmascarado; revelarlo queda en el registro) y liquidaciones como pasos del mes. */

const ROLES = ['Monitor', 'Administrador AEE', 'Administrador AEE + Monitor'] as const;

/** GET /api/admin/monitors */
async function listar(ctx: Ctx) {
  const rs = await filas(ctx.db, `SELECT m.id, m.nom, m.usuari, m.rol, m.actiu, m.tarifa_hora, m.iban_mascara,
      c.pin_hash IS NOT NULL AS activat, c.codi_caduca, c.bloquejada, c.bloquejat_fins, coalesce(c.intents, 0) AS intents
    FROM monitors m LEFT JOIN credencials c ON c.monitor_id = m.id ORDER BY m.actiu DESC, m.nom`);
  const asig = await filas(ctx.db, `SELECT monitor_id, activitat_id, placa, desde, fins FROM assignacions WHERE fins IS NULL OR fins >= ?`, ctx.ahora.fecha);
  const c = await Carga.abrir(ctx);
  await c.asignacionesVigentesDesde(ctx.ahora.fecha);
  const historia = await historiasEnBase(ctx.db);
  // Estado de acceso para la interfaz, sin hashes ni códigos: «•» solo dice que hay PIN o código.
  const credenciales: Credencial[] = rs.map(r => ({
    monitorId: String(r.id), pin: Number(r.activat) === 1 ? '•' : null, codigoActivacion: r.codi_caduca && String(r.codi_caduca) > ctx.instante ? '•' : null,
    codigoCaduca: r.codi_caduca ? String(r.codi_caduca) : null, intentos: Number(r.intents),
    // «Blocat» = sin poder intentar AHORA (bloqueo temporal vigente; los permanentes ya no existen, ADR 0008).
    bloqueado: Number(r.bloquejada) === 1 || (!!r.bloquejat_fins && String(r.bloquejat_fins) > ctx.instante),
    bloqueadoHasta: r.bloquejat_fins ? String(r.bloquejat_fins) : null,
  }));
  return json({
    ...instantanea(c, ctx.usuario!, { credenciales }),
    monitors: rs.map(r => ({
      id: r.id, nombre: r.nom, usuario: r.usuari, rol: r.rol, activo: Number(r.actiu) === 1, tarifaHora: r.tarifa_hora, iban: r.iban_mascara ?? null,
      acceso: {
        activado: Number(r.activat) === 1, codigoPendiente: !!r.codi_caduca && String(r.codi_caduca) > ctx.instante,
        bloqueado: Number(r.bloquejada) === 1, pausaHasta: r.bloquejat_fins && String(r.bloquejat_fins) > ctx.instante ? r.bloquejat_fins : null, intentos: Number(r.intents),
      },
      actividades: asig.filter(a => a.monitor_id === r.id).map(a => ({ id: a.activitat_id, plaza: a.placa, desde: a.desde, hasta: a.fins })),
    })),
    // Historia en TODA la base: sin nada, se puede eliminar; con algo, solo desactivar (y se dice por qué).
    historia: Object.fromEntries(rs.map(r => [String(r.id), historia(String(r.id))])),
  });
}

/**
 * Lo que tiene cada monitor en la base (todas las temporadas), con consultas agrupadas (tablas
 * pequeñas). `otros`: pagos, ajustes, listas o documentos registrados por esa persona.
 */
async function historiasEnBase(db: D1Database): Promise<(id: string) => HistoriaMonitor> {
  const cuenta = async (sql: string) => new Map((await filas(db, sql)).map(r => [String(r.id), Number(r.n)]));
  const [asig, ses, tit, subs, sust, liq, aj, pr, otros] = await Promise.all([
    cuenta(`SELECT monitor_id AS id, count(*) AS n FROM assignacions GROUP BY monitor_id`),
    cuenta(`SELECT monitor_id AS id, count(*) AS n FROM sessions GROUP BY monitor_id`),
    cuenta(`SELECT titular_id AS id, count(*) AS n FROM sessions WHERE titular_id <> monitor_id GROUP BY titular_id`),
    cuenta(`SELECT titular_id AS id, count(*) AS n FROM substitucions_temporals GROUP BY titular_id`),
    cuenta(`SELECT substitut_id AS id, count(*) AS n FROM substitucions_temporals GROUP BY substitut_id`),
    cuenta(`SELECT monitor_id AS id, count(*) AS n FROM liquidacions GROUP BY monitor_id`),
    cuenta(`SELECT monitor_id AS id, count(*) AS n FROM ajustos GROUP BY monitor_id`),
    cuenta(`SELECT monitor_id AS id, count(*) AS n FROM proves GROUP BY monitor_id`),
    cuenta(`SELECT id, sum(n) AS n FROM (
      SELECT actor_id AS id, count(*) AS n FROM cobraments WHERE actor_id IS NOT NULL GROUP BY actor_id
      UNION ALL SELECT actor_id, count(*) FROM ajustos WHERE actor_id IS NOT NULL GROUP BY actor_id
      UNION ALL SELECT monitor_id, count(*) FROM assistencia WHERE monitor_id IS NOT NULL GROUP BY monitor_id
      UNION ALL SELECT pujat_per, count(*) FROM documents WHERE pujat_per IS NOT NULL GROUP BY pujat_per) GROUP BY id`),
  ]);
  const n = (m: Map<string, number>, id: string) => m.get(id) ?? 0;
  return id => ({
    asignaciones: n(asig, id), sesiones: n(ses, id) + n(tit, id), substituciones: n(subs, id) + n(sust, id), liquidaciones: n(liq, id),
    ajustes: n(aj, id), pruebas: n(pr, id), otros: n(otros, id),
  });
}

/**
 * POST /api/admin/monitors/:id/eliminar: solo sin NINGUNA historia en la base (regla `eliminarMonitor`);
 * si la tiene, 422 con la explicación (solo se puede desactivar). En el mismo lote se borran antes su
 * credencial y sus sesiones de navegador.
 */
async function eliminar(ctx: Ctx) {
  const id = ctx.params.id;
  const c = await Carga.abrir(ctx);
  if (!c.estado().monitores.some(m => m.id === id)) throw noTrobat('Monitor non trobat.');
  const h = (await historiasEnBase(ctx.db))(id);
  const u = ctx.usuario!;
  const db = ctx.db;
  await ejecutar(c, s => eliminarMonitor(s, id, actorDe(u, true), h), {
    actor: quien(u), entidad: ['monitor', id],
    // Antes de borrar la fila del monitor (claves foráneas): su acceso.
    guardas: [db.prepare(`DELETE FROM sessions_auth WHERE monitor_id = ?`).bind(id), db.prepare(`DELETE FROM credencials WHERE monitor_id = ?`).bind(id)],
  });
  return json({ ok: true });
}

/**
 * POST /api/admin/monitors {id?, nom, usuari, rol, actiu, tarifaHora, iban?, pin?}: IBAN validado (módulo 97)
 * y cifrado al guardar. Cambiar (o poner) un IBAN exige el PIN actual de quien lo hace (reautenticación,
 * mismos contadores que el acceso; M3), deja el antes y el después enmascarados en el registro y un aviso
 * para el monitor en su app («Eth tòn IBAN a cambiat…») hasta que lo lea.
 */
async function guardar(ctx: Ctx, b: Cuerpo) {
  let iban = texto(b, 'iban', { opcional: true, max: 40 }).replace(/\s/g, '').toUpperCase();
  if (iban && !ibanValido(iban)) throw regla('IBAN non valid (ES + 22 chifres damb digits de contròl corrèctes).');
  const id = texto(b, 'id', { opcional: true, max: 100 }) || undefined;
  const u = ctx.usuario!;
  // El mismo IBAN que ya tenía no es un cambio (ni pide PIN ni avisa).
  const previo = id ? await fila(ctx.db, `SELECT iban_cifrat, iban_mascara FROM monitors WHERE id = ?`, id) : null;
  if (iban && previo?.iban_cifrat && await descifrarIban(String(previo.iban_cifrat), ctx.env.IBAN_CLAU, id!).then(x => x === iban, () => false)) iban = '';
  const d: DatosMonitor = {
    id, nombre: texto(b, 'nom', { max: 120 }), usuario: texto(b, 'usuari', { max: 40 }),
    rol: uno(b, 'rol', ROLES) as Rol, activo: booleano(b, 'actiu', true), tarifaHora: enteroONulo(b, 'tarifaHora'), iban,
  };
  const c = await Carga.abrir(ctx);
  const antes = c.estado().monitores.find(m => m.id === d.id);
  if (d.id && !antes) throw noTrobat('Monitor non trobat.');
  // Reautenticación ANTES de tocar nada (un PIN erróneo cuenta como fallo de acceso).
  const reaut = iban ? await verificarPinPropio(ctx, u, texto(b, 'pin', { opcional: true, max: 12 }), 'Entà cambiar un IBAN cau eth tòn PIN actuau (non ei corrècte).') : null;
  // Desactivar a alguien cierra sus sesiones abiertas en el mismo lote.
  const extra = antes?.activo && !d.activo ? [ctx.db.prepare(`UPDATE sessions_auth SET revocada = 1 WHERE monitor_id = ? AND revocada = 0`).bind(d.id!)] : [];
  const { estado } = await ejecutar(c, s => guardarMonitor(s, d, actorDe(u, true)), {
    actor: quien(u), entidad: ['monitor', d.id ?? null], extra,
    despues: (st) => {
      if (!reaut) return [];
      const m = d.id ? st.monitores.find(x => x.id === d.id)! : st.monitores.at(-1)!;
      const viejo = previo?.iban_mascara ? String(previo.iban_mascara) : 'sense IBAN';
      return [...cerrarReautenticacion(ctx, u.id, reaut),
        anotacion(ctx.db, quien(u), 'IBAN cambiat', `${m.nombre} · ${viejo} → ${enmascararIban(iban)}`, ['monitor', m.id])];
    },
  });
  const m = d.id ? estado.monitores.find(x => x.id === d.id)! : estado.monitores.at(-1)!;
  return json({ ok: true, monitor: { id: m.id, nombre: m.nombre, usuario: m.usuario } }, d.id ? 200 : 201);
}

/** POST /api/admin/monitors/:id/desblocar: quitar antes de tiempo el bloqueo temporal de una cuenta (registro). */
const desblocar = (ctx: Ctx) => desbloquear(ctx, ctx.params.id);

/** POST /api/admin/monitors/:id/iban: descifra el IBAN para la administración; queda «IBAN consultat» en el registro. */
async function revelar(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  const u = ctx.usuario!;
  const r = revelarIban(c.estado(), ctx.params.id, actorDe(u, true));
  if (!r.ok) throw regla(r.mensaje);
  const row = await fila(ctx.db, `SELECT nom, iban_cifrat FROM monitors WHERE id = ?`, ctx.params.id);
  if (!row?.iban_cifrat) throw regla('Aguest monitor non a IBAN.');
  await anotacion(ctx.db, quien(u), 'IBAN consultat', String(row.nom), ['monitor', ctx.params.id]).run();
  return json({ iban: await descifrarIban(String(row.iban_cifrat), ctx.env.IBAN_CLAU, ctx.params.id) });
}

/** POST /api/admin/monitors/:id/iban/copiat: el IBAN ya consultado se ha copiado (queda en el registro). */
async function copiado(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  const u = ctx.usuario!;
  const r = copiarIban(c.estado(), ctx.params.id, actorDe(u, true));
  if (!r.ok) throw regla(r.mensaje);
  await anotacion(ctx.db, quien(u), 'IBAN copiat', r.estado.registro[0].detalle, ['monitor', ctx.params.id]).run();
  return json({ ok: true });
}

/** Identidad de la AEE para los documentos (parámetros opcionales `aee.entitat_nom`, `aee.entitat_nif` y `aee.entitat_adreca`). */
export async function entidad(db: D1Database): Promise<EntidadAee> {
  const rs = await filas(db, `SELECT clau, valor FROM parametres WHERE clau IN ('aee.entitat_nom', 'aee.entitat_nif', 'aee.entitat_adreca')`);
  const v = (k: string) => String(rs.find(r => r.clau === k)?.valor ?? '').trim();
  return { nombre: v('aee.entitat_nom') || ENTIDAD_AEE_DEFECTO.nombre, nif: v('aee.entitat_nif'), direccion: v('aee.entitat_adreca') };
}

/** GET /api/admin/entitat: identidad que sale en los documentos. */
async function verEntidad(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  return json({ entitat: await entidad(ctx.db), defecte: ENTIDAD_AEE_DEFECTO, ...instantanea(c, ctx.usuario!) });
}

/**
 * POST /api/admin/entitat {nom, nif, adreca}: solo administración, validada en la regla (NIF con su
 * control) y con el antes y el después en el registro. Un campo vacío quita el parámetro.
 */
async function guardarEntidadRuta(ctx: Ctx, b: Cuerpo) {
  const d = { nombre: texto(b, 'nom', { max: 200 }), nif: texto(b, 'nif', { opcional: true, max: 30 }), direccion: texto(b, 'adreca', { opcional: true, max: 400 }) };
  const antes = await entidad(ctx.db);
  const c = await Carga.abrir(ctx);
  const u = ctx.usuario!;
  const r = guardarEntidad(c.estado(), antes, d, actorDe(u, true));
  if (!r.ok) throw regla(r.mensaje);
  const e = r.entidad!;
  if (!r.estado.registro.length) return json({ ok: true, aviso: r.aviso ?? null, entitat: e });
  const db = ctx.db;
  const poner = (clau: string, valor: string) => (valor
    ? db.prepare(`INSERT INTO parametres (clau, valor) VALUES (?, ?) ON CONFLICT (clau) DO UPDATE SET valor = excluded.valor, modificat = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`).bind(clau, valor)
    : db.prepare(`DELETE FROM parametres WHERE clau = ?`).bind(clau));
  await db.batch([
    poner('aee.entitat_nom', e.nombre === ENTIDAD_AEE_DEFECTO.nombre ? '' : e.nombre), poner('aee.entitat_nif', e.nif), poner('aee.entitat_adreca', e.direccion ?? ''),
    anotacion(db, quien(u), r.estado.registro[0].accion, r.estado.registro[0].detalle, ['parametres', 'aee.entitat']),
  ]);
  return json({ ok: true, aviso: r.aviso ?? null, entitat: e });
}

/**
 * GET /api/admin/anual?monitor=: lo que necesitan los resúmenes anuales de la temporada activa (el de un
 * monitor o el general), calculados en el navegador con las reglas (`documentoAnualMonitor`,
 * `documentoAnualGeneral`): sus sesiones hasta hoy (filtradas por monitor si se pide), las
 * liquidaciones y ajustes de los meses de la temporada y la identidad de la AEE.
 */
async function anual(ctx: Ctx) {
  const monitorId = ctx.url.searchParams.get('monitor') || undefined;
  await generarPendientes(ctx);
  const c = await Carga.abrir(ctx);
  if (monitorId && !c.estado().monitores.some(m => m.id === monitorId)) throw noTrobat('Monitor non trobat.');
  const hasta = minF(c.temporada.fin, ctx.ahora.fecha);
  if (hasta >= c.temporada.inicio) {
    await c.sesionesRango(c.temporada.inicio, hasta, monitorId ? { deMonitor: monitorId } : {});
    await c.liquidacionesMeses(mesesEntre(c.temporada.inicio, hasta), monitorId);
  }
  return json({ ...instantanea(c, ctx.usuario!), entitat: await entidad(ctx.db), hasta });
}

/* ---------- Liquidaciones ---------- */

/**
 * B3: al pasar a Revisada se congela la instantánea calculada con las sesiones y ajustes LEÍDOS. Firma
 * de lo que entra en el cálculo de cada monitor (número, versiones y último cambio de sus sesiones del
 * mes; número e importe de sus ajustes), leída ANTES de cargar; en el lote, una guarda por monitor:
 * si algo cambió entre medias, el lote entero se anula (409) y no se congela nada desfasado.
 */
const FIRMA_MES = `(SELECT count(*) || ':' || coalesce(sum(versio), 0) || ':' || coalesce(max(modificat), '') FROM sessions
    WHERE data BETWEEN ? AND ? AND (monitor_id = ? OR titular_id = ?)) || '|' ||
  (SELECT count(*) || ':' || coalesce(sum(import), 0) FROM ajustos WHERE monitor_id = ? AND mes = ?)`;
async function guardasRevisada(ctx: Ctx, mes: string, ids: string[], desti: EstadoLiq): Promise<D1PreparedStatement[]> {
  if (desti !== 'Revisada') return [];
  const p = (id: string) => [`${mes}-01`, finDeMes(mes), id, id, id, mes];
  const out: D1PreparedStatement[] = [];
  for (const id of ids) {
    const r = await fila(ctx.db, `SELECT ${FIRMA_MES} AS f`, ...p(id));
    out.push(ctx.db.prepare(`SELECT json(CASE WHEN ${FIRMA_MES} = ? THEN '1' ELSE 'conflicte' END)`).bind(...p(id), String(r?.f ?? '')));
  }
  return out;
}

async function cargarMes(ctx: Ctx, mes: string) {
  const c = await Carga.abrir(ctx);
  await c.sesionesRango(`${mes}-01`, finDeMes(mes));
  await c.liquidacionesMeses([mes]);
  return c;
}

/** GET /api/admin/liquidacions?mes= */
async function ver(ctx: Ctx) {
  const mes = validarMes(ctx.url.searchParams.get('mes'));
  // Las clases del calendario cuentan para el pago sin que nadie las marque: antes de calcular,
  // se crean las sesiones que falten hasta hoy (idempotente; no toca meses cerrados).
  await generarPendientes(ctx);
  const c = await cargarMes(ctx, mes);
  const s = c.estado();
  const rs = resumenesMes(s, mes);
  return json({
    ...instantanea(c, ctx.usuario!),
    mes, resumenes: rs, ajustes: s.ajustes,
    totales: { total: rs.reduce((t, r) => t + r.total, 0), pagado: rs.filter(r => r.estado === 'Pagada').reduce((t, r) => t + r.total, 0), sinTarifa: rs.reduce((t, r) => t + r.sinTarifa, 0) },
    ibanes: Object.fromEntries(s.monitores.map(m => [m.id, m.iban || null])), entitat: await entidad(ctx.db), ...nombres(s),
  });
}

/**
 * POST /api/admin/liquidacions/ibans {mes, monitors?}: IBAN completos para el documento «damb IBAN»
 * (resumen de transferencias o la hoja de un monitor). Solo la administración; queda en el registro.
 * Sin `monitors`, los que tienen importe ese mes.
 */
async function ibanesMes(ctx: Ctx, b: Cuerpo) {
  const mes = validarMes(texto(b, 'mes', { max: 7 }));
  const c = await cargarMes(ctx, mes);
  const s = c.estado();
  const ids = b.monitors === undefined ? monitoresConImporte(s, mes) : lista(b, 'monitors', 100);
  const u = ctx.usuario!;
  const r = revelarIbanesMes(s, mes, ids, actorDe(u, true));
  if (!r.ok) throw regla(r.mensaje);
  const rs = await filasEn(ctx.db, `SELECT id, iban_cifrat FROM monitors WHERE iban_cifrat IS NOT NULL AND id IN (?#)`, ids);
  const ibanes: Record<string, string> = {};
  for (const x of rs) ibanes[String(x.id)] = await descifrarIban(String(x.iban_cifrat), ctx.env.IBAN_CLAU, String(x.id));
  await anotacion(ctx.db, quien(u), r.estado.registro[0].accion, r.estado.registro[0].detalle, ['liquidacio', mes]).run();
  return json({ ibanes });
}

const ESTADOS: EstadoLiq[] = ['Borrador', 'Enviada', 'Revisada', 'Pagada'];

/** POST /api/admin/liquidacions/avancar {mes, monitors, desti, dataPagament?}: un paso para varios monitores; las que no pueden, se saltan y se dice por qué. */
async function avanzar(ctx: Ctx, b: Cuerpo) {
  const mes = validarMes(texto(b, 'mes', { max: 7 }));
  const ids = lista(b, 'monitors');
  const desti = uno(b, 'desti', ESTADOS);
  const fechaPago = texto(b, 'dataPagament', { opcional: true, max: 10 }) || undefined;
  const guardas = await guardasRevisada(ctx, mes, ids, desti);
  const c = await cargarMes(ctx, mes);
  const u = ctx.usuario!;
  const { r } = await ejecutar(c, s => avanzarLiquidaciones(s, mes, ids, desti, actorDe(u, true), { fechaPago, hoy: ctx.ahora.fecha }), { actor: quien(u), entidad: ['liquidacio', mes], guardas });
  return json({ ok: true, aviso: r.aviso ?? null, saltades: (r as { saltadas?: unknown[] }).saltadas ?? [] });
}

/** POST /api/admin/liquidacions/estat {mes, monitorId, desti, dataPagament?, motiu?}: transición de una (Revisada → Enviada exige motivo). */
async function estat(ctx: Ctx, b: Cuerpo) {
  const mes = validarMes(texto(b, 'mes', { max: 7 }));
  const monitorId = texto(b, 'monitorId', { max: 100 });
  const desti = uno(b, 'desti', ESTADOS);
  const op = { fechaPago: texto(b, 'dataPagament', { opcional: true, max: 10 }) || undefined, motivo: texto(b, 'motiu', { opcional: true, max: 300 }) || undefined, hoy: ctx.ahora.fecha };
  const guardas = await guardasRevisada(ctx, mes, [monitorId], desti);
  const c = await cargarMes(ctx, mes);
  // Versión que tenía la pantalla (opcional): si otra persona movió esta liquidación entre medias, 409.
  if (b.versio !== undefined && b.versio !== null && c.versiones.get(`l:${monitorId}|${mes}`) !== entero(b, 'versio', { min: 0 })) {
    throw conflicte('Aguesta liquidacion a cambiat dempús que la dubrisses: torna a cargar.');
  }
  const u = ctx.usuario!;
  const { r } = await ejecutar(c, s => cambiarEstadoLiquidacion(s, monitorId, mes, desti, actorDe(u, true), op), { actor: quien(u), entidad: ['liquidacio', `${monitorId}|${mes}`], guardas });
  return json({ ok: true, aviso: r.aviso ?? null });
}

/** POST /api/admin/liquidacions/corregir {mes, monitorId, motiu}: Pagada → Revisada con corrección registrada. */
async function corregir(ctx: Ctx, b: Cuerpo) {
  const mes = validarMes(texto(b, 'mes', { max: 7 }));
  const monitorId = texto(b, 'monitorId', { max: 100 });
  const motiu = texto(b, 'motiu', { max: 300 });
  const c = await cargarMes(ctx, mes);
  const u = ctx.usuario!;
  await ejecutar(c, s => corregirLiquidacionPagada(s, monitorId, mes, motiu, actorDe(u, true), ctx.ahora.fecha), { actor: quien(u), entidad: ['liquidacio', `${monitorId}|${mes}`] });
  return json({ ok: true });
}

async function observaciones(ctx: Ctx, b: Cuerpo) {
  const mes = validarMes(texto(b, 'mes', { max: 7 }));
  const monitorId = texto(b, 'monitorId', { max: 100 });
  const t = texto(b, 'text', { opcional: true, max: 2000 });
  const c = await Carga.abrir(ctx);
  await c.liquidacionesMeses([mes], monitorId);
  const u = ctx.usuario!;
  await ejecutar(c, s => guardarObservaciones(s, monitorId, mes, t, actorDe(u, true)), {
    actor: quien(u), entidad: ['liquidacio', `${monitorId}|${mes}`], accion: 'Observacions sauvades', detalle: `${monitorId} · ${mes}`,
  });
  return json({ ok: true });
}

async function ajuste(ctx: Ctx, b: Cuerpo) {
  const a = { monitorId: texto(b, 'monitorId', { max: 100 }), mes: validarMes(texto(b, 'mes', { max: 7 })), motivo: texto(b, 'motiu', { max: 300 }), importe: entero(b, 'import', { min: -9_999_999, max: 9_999_999 }) };
  const c = await Carga.abrir(ctx);
  await c.liquidacionesMeses([a.mes], a.monitorId);
  const u = ctx.usuario!;
  const { estado } = await ejecutar(c, s => anadirAjuste(s, a, actorDe(u, true)), { actor: quien(u), entidad: ['liquidacio', `${a.monitorId}|${a.mes}`] });
  return json({ ok: true, ajuste: estado.ajustes.at(-1) }, 201);
}

async function eliminarAjusteRuta(ctx: Ctx) {
  const r = await fila(ctx.db, `SELECT * FROM ajustos WHERE id = ?`, ctx.params.id);
  if (!r) throw noTrobat('Ajustament non trobat.');
  const a = aAjuste(r);
  const c = await Carga.abrir(ctx);
  await c.liquidacionesMeses([a.mes], a.monitorId);
  const u = ctx.usuario!;
  await ejecutar(c, s => eliminarAjuste(s, a.id, actorDe(u, true)), { actor: quien(u), entidad: ['liquidacio', `${a.monitorId}|${a.mes}`] });
  return json({ ok: true });
}

export const RUTAS_MONITORES: Ruta[] = [
  { m: 'GET', p: '/api/admin/monitors', a: 'admin', f: listar },
  { m: 'POST', p: '/api/admin/monitors', a: 'admin', f: guardar },
  { m: 'POST', p: '/api/admin/monitors/:id/iban', a: 'admin', f: revelar },
  { m: 'POST', p: '/api/admin/monitors/:id/eliminar', a: 'admin', f: eliminar },
  { m: 'GET', p: '/api/admin/entitat', a: 'admin', f: verEntidad },
  { m: 'POST', p: '/api/admin/entitat', a: 'admin', f: guardarEntidadRuta },
  { m: 'GET', p: '/api/admin/anual', a: 'admin', f: anual },
  { m: 'POST', p: '/api/admin/monitors/:id/iban/copiat', a: 'admin', f: copiado },
  { m: 'POST', p: '/api/admin/monitors/:id/codi', a: 'admin', f: ctx => generarCodigo(ctx, ctx.params.id) },
  { m: 'POST', p: '/api/admin/monitors/:id/desblocar', a: 'admin', f: desblocar },
  { m: 'POST', p: '/api/admin/liquidacions/ibans', a: 'admin', f: ibanesMes },
  { m: 'GET', p: '/api/admin/liquidacions', a: 'admin', f: ver },
  { m: 'POST', p: '/api/admin/liquidacions/avancar', a: 'admin', f: avanzar },
  { m: 'POST', p: '/api/admin/liquidacions/estat', a: 'admin', f: estat },
  { m: 'POST', p: '/api/admin/liquidacions/corregir', a: 'admin', f: corregir },
  { m: 'POST', p: '/api/admin/liquidacions/observacions', a: 'admin', f: observaciones },
  { m: 'POST', p: '/api/admin/ajustos', a: 'admin', f: ajuste },
  { m: 'POST', p: '/api/admin/ajustos/:id/eliminar', a: 'admin', f: eliminarAjusteRuta },
];
