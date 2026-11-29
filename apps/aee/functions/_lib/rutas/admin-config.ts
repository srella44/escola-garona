import {
  anadirNoLectivo, asignarMonitor, cambiarHorario, csvCrubaments, eliminarSubstitucionTemporal, finalizarAsignacion, generarSesiones, guardarActividad,
  guardarConfigTemporada, guardarSubstitucionTemporal, guardarTarifa, informeMes, maxF, mesDe, mesesEntre, minF, resumenCobros, revisarTarifas, sumarDias,
  type ConfigTemporada, type DatosActividad, type EstadoAee, type Franja, type TipoTarifa,
} from '@garona/reglas-aee';
import { Carga, fila, filas, temporadaActiva } from '../carga';
import { ejecutar, nombres, quien, type Ruta } from '../comun';
import { aTemporada } from '../filas';
import { generarPendientes, inicioUso } from '../generacion';
import { instantanea } from '../instantanea';
import { anotacion } from '../guardar';
import { entero, enteroONulo, fecha, invalid, json, mes as validarMes, noTrobat, regla, RE_FECHA, texto, uno, type Cuerpo } from '../http';
import { finDeMes } from '../tiempo';
import { actorDe, type Ctx } from '../tipos';

/* Actividades, horarios, asignaciones, sustituciones temporales, días no lectivos, temporada, informes, CSV y registro. */

/** GET /api/admin/activitats */
async function actividades(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  await c.asignacionesVigentesDesde(c.temporada.inicio);
  await c.substitucionesDesde(sumarDias(ctx.ahora.fecha, -60));
  await c.noLectivosTemporada();
  await c.tarifas();
  const s = c.estado();
  return json({
    ...instantanea(c, ctx.usuario!),
    actividades: s.actividades, asignaciones: s.asignaciones, substituciones: s.substituciones, noLectivos: s.noLectivos, tarifas: s.tarifas,
    revisarTarifas: revisarTarifas(s), ...nombres(s),
  });
}

function horario(b: unknown) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw invalid('«horari» non valid.');
  const h = b as Cuerpo;
  const dies = h.dies;
  if (!Array.isArray(dies) || dies.length > 7 || dies.some(d => !Number.isInteger(d))) throw invalid('«dies» non valid.');
  return { dias: dies as number[], inicio: texto(h, 'inici', { max: 5 }), fin: texto(h, 'fi', { max: 5 }) };
}

/** POST /api/admin/activitats {id?, nom, grup, franja, estat, tipusTarifa, tarifa, inici, fi, horari?} */
async function guardarActividadRuta(ctx: Ctx, b: Cuerpo) {
  const opFecha = (k: string) => { const v = texto(b, k, { opcional: true, max: 10 }); if (v && !RE_FECHA.test(v)) throw invalid(`«${k}» non valid.`); return v || null; };
  const d: DatosActividad = {
    id: texto(b, 'id', { opcional: true, max: 100 }) || undefined, nombre: texto(b, 'nom', { max: 120 }), grupo: texto(b, 'grup', { opcional: true, max: 120 }),
    franja: uno(b, 'franja', ['Infantila', 'Primària', 'Tarde'] as const) as Franja, estado: uno(b, 'estat', ['Activa', 'Inactiva', 'Arxivada'] as const),
    tipoTarifa: uno(b, 'tipusTarifa', ['monitor', 'activitat', 'fix'] as const) as TipoTarifa, tarifa: enteroONulo(b, 'tarifa'),
    inicio: opFecha('inici'), fin: opFecha('fi'),
  };
  const c = await Carga.abrir(ctx);
  if (!d.id) d.horario = { ...horario(b.horari), desde: c.temporada.inicio };
  const u = ctx.usuario!;
  const { estado } = await ejecutar(c, s => guardarActividad(s, d, actorDe(u, true)), { actor: quien(u), entidad: ['activitat', d.id ?? null] });
  await generarPendientes(ctx, { forzar: true });
  return json({ ok: true, actividad: d.id ? estado.actividades.find(a => a.id === d.id) : estado.actividades.at(-1) }, d.id ? 200 : 201);
}

/** POST /api/admin/activitats/:id/horari {desde, dies, inici, fi}: sesiones intactas de meses abiertos se actualizan (misma clave). */
async function horarioRuta(ctx: Ctx, b: Cuerpo) {
  const h = { ...horario(b), desde: fecha(b, 'desde') };
  const c = await Carga.abrir(ctx);
  const u = ctx.usuario!;
  await ejecutar(c, s => cambiarHorario(s, ctx.params.id, h, actorDe(u, true)), { actor: quien(u), entidad: ['activitat', ctx.params.id] });
  await generarPendientes(ctx, { forzar: true, desde: h.desde });
  return json({ ok: true });
}

/** POST /api/admin/assignacions {activitatId, monitorId, placa, desde, fins?} */
async function asignar(ctx: Ctx, b: Cuerpo) {
  const d = {
    actividadId: texto(b, 'activitatId', { max: 100 }), monitorId: texto(b, 'monitorId', { max: 100 }), plaza: entero(b, 'placa', { min: 1, max: 4 }),
    desde: fecha(b, 'desde'), hasta: texto(b, 'fins', { opcional: true, max: 10 }) || null,
  };
  const c = await Carga.abrir(ctx);
  if (!c.estado().actividades.some(a => a.id === d.actividadId)) throw noTrobat('Activitat non trobada.');
  await c.asignacionesDeActividad(d.actividadId);
  const u = ctx.usuario!;
  const { estado } = await ejecutar(c, s => asignarMonitor(s, d, actorDe(u, true)), { actor: quien(u), entidad: ['activitat', d.actividadId] });
  await generarPendientes(ctx, { forzar: true, desde: d.desde });
  return json({ ok: true, asignacion: estado.asignaciones.at(-1) }, 201);
}

async function finalizar(ctx: Ctx, b: Cuerpo) {
  const fins = fecha(b, 'fins');
  const c = await Carga.abrir(ctx);
  const a = await c.asignacionId(ctx.params.id);
  if (!a) throw noTrobat('Assignacion non trobada.');
  const u = ctx.usuario!;
  await ejecutar(c, s => finalizarAsignacion(s, a.id, fins, actorDe(u, true)), { actor: quien(u), entidad: ['activitat', a.actividadId] });
  await generarPendientes(ctx, { forzar: true, desde: sumarDias(fins, 1) });
  return json({ ok: true });
}

/** POST /api/admin/substitucions {activitatId, placa, substitutId, desde, fins, dies, tarifaHora, observacions} */
async function substitucion(ctx: Ctx, b: Cuerpo) {
  const dies = b.dies ?? [];
  if (!Array.isArray(dies) || dies.some(d => !Number.isInteger(d) || d < 1 || d > 7)) throw invalid('«dies» non valid.');
  const d = {
    actividadId: texto(b, 'activitatId', { max: 100 }), plaza: entero(b, 'placa', { min: 1, max: 4 }), substitutoId: texto(b, 'substitutId', { max: 100 }),
    desde: fecha(b, 'desde'), hasta: fecha(b, 'fins'), dias: dies as number[], tarifaHora: enteroONulo(b, 'tarifaHora'), observaciones: texto(b, 'observacions', { opcional: true, max: 500 }),
  };
  const c = await Carga.abrir(ctx);
  await c.calendario(d.desde, d.hasta < d.desde ? d.desde : d.hasta);
  const u = ctx.usuario!;
  const { estado } = await ejecutar(c, s => guardarSubstitucionTemporal(s, d, actorDe(u, true)), { actor: quien(u), entidad: ['activitat', d.actividadId] });
  await generarPendientes(ctx, { forzar: true, desde: d.desde });
  return json({ ok: true, substitucion: estado.substituciones.at(-1) }, 201);
}

/**
 * POST /api/admin/substitucions/:id/eliminar. En el mismo lote, las sesiones intactas de meses
 * abiertos vuelven al titular (resincronización); si alguna sigue usándola (mes cerrado o tocada
 * a mano), no se puede eliminar.
 */
async function eliminarSubstitucion(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  const st = await c.substitucionId(ctx.params.id);
  if (!st) throw noTrobat('Substitucion non trobada.');
  const hasta = minF(st.hasta, ctx.ahora.fecha);
  if (st.desde <= hasta) {
    await c.calendario(st.desde, hasta);
    await c.sesionesRango(st.desde, hasta, { actividadId: st.actividadId });
    await c.liquidacionesMeses(mesesEntre(st.desde, hasta));
  }
  const u = ctx.usuario!;
  // Nunca se crean sesiones antes de la puesta en marcha (`aee.generar_des_de`).
  const desdeGen = maxF(st.desde, (await inicioUso(ctx.db)) ?? st.desde);
  await ejecutar(c, s0 => {
    const r = eliminarSubstitucionTemporal(s0, st.id, actorDe(u, true));
    if (!r.ok || st.desde > hasta) return r;
    const soloEsta: EstadoAee = { ...r.estado, actividades: r.estado.actividades.filter(a => a.id === st.actividadId) };
    const s = { ...generarSesiones(soloEsta, { fecha: hasta, hora: '23:59' }, desdeGen), actividades: r.estado.actividades };
    if (s.sesiones.some(x => x.susTemporalId === st.id)) {
      return { ok: false as const, mensaje: 'Aguesta substitucion ja s’a utilizat en sessions barrades o modificades a man: non se pòt eliminar.' };
    }
    return { ...r, estado: s };
  }, { actor: quien(u), entidad: ['activitat', st.actividadId] });
  return json({ ok: true, aviso: 'Es sessions intactes de mesi dubèrts tornen ath titular.' });
}

/** POST /api/admin/non-lectius {data, motiu}: las sesiones automáticas intactas de ese día quedan anuladas. */
async function noLectivo(ctx: Ctx, b: Cuerpo) {
  const data = fecha(b, 'data');
  const motiu = texto(b, 'motiu', { opcional: true, max: 200 });
  const c = await Carga.abrir(ctx);
  await c.calendario(data, data);
  await c.sesionesRango(data, data);
  await c.liquidacionesMeses([mesDe(data)]);
  const u = ctx.usuario!;
  const { r } = await ejecutar(c, s => anadirNoLectivo(s, data, motiu, actorDe(u, true)), { actor: quien(u), entidad: ['calendari', data] });
  return json({ ok: true, aviso: r.aviso ?? null }, 201);
}

/* ---------- Temporada y tarifas ---------- */

async function temporada(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  await c.tarifas();
  const s = c.estado();
  const todas = (await filas(ctx.db, `SELECT id, nom, inici, fi, estat FROM temporades ORDER BY inici DESC`)).map(r => ({ id: r.id, nombre: r.nom, inicio: r.inici, fin: r.fi, estado: r.estat }));
  return json({ inicioUso: await inicioUso(ctx.db), temporada: s.temporada, temporadas: todas, tarifas: s.tarifas, revisarTarifas: revisarTarifas(s), ...nombres(s), ...instantanea(c, ctx.usuario!) });
}

function config(b: unknown): ConfigTemporada {
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw invalid('«config» non valida.');
  const c = b as Cuerpo;
  const n = (k: string) => entero(c, k, { min: 0, max: 9_999_999 });
  const inc = c.packIncluye;
  if (!Array.isArray(inc) || inc.some(x => typeof x !== 'string')) throw invalid('«packIncluye» non valid.');
  return {
    cuotaSocio: n('cuotaSocio'), precioPack: n('precioPack'), etiquetaPack: texto(c, 'etiquetaPack', { max: 120 }), packIncluye: inc as string[],
    anualEsperado: n('anualEsperado'), mensualSugerido: n('mensualSugerido'), mensualSugeridoTarde: n('mensualSugeridoTarde'), anualSugerido: n('anualSugerido'),
  };
}

async function guardarConfig(ctx: Ctx, b: Cuerpo) {
  const cfg = config(b.config);
  const c = await Carga.abrir(ctx);
  const u = ctx.usuario!;
  await ejecutar(c, s => guardarConfigTemporada(s, cfg, actorDe(u, true)), { actor: quien(u), entidad: ['temporada', c.temporada.id] });
  return json({ ok: true });
}

async function tarifa(ctx: Ctx, b: Cuerpo) {
  const actividadId = texto(b, 'activitatId', { max: 100 });
  const frecuencia = uno(b, 'frequencia', ['Mensuau', 'Annau'] as const);
  const importe = b.import === null ? null : entero(b, 'import', { min: 0, max: 9_999_999 });
  const c = await Carga.abrir(ctx);
  if (!c.estado().actividades.some(a => a.id === actividadId)) throw noTrobat('Activitat non trobada.');
  await c.tarifas();
  const u = ctx.usuario!;
  const { r } = await ejecutar(c, s => guardarTarifa(s, actividadId, frecuencia, importe, actorDe(u, true)), { actor: quien(u), entidad: ['temporada', c.temporada.id] });
  return json({ ok: true, aviso: r.aviso ?? null });
}

/** POST /api/admin/temporades {nom, inici, fi, config}: temporada nueva, preparada (Arxivada) hasta activarla. */
async function crearTemporada(ctx: Ctx, b: Cuerpo) {
  const nom = texto(b, 'nom', { max: 60 });
  const inici = fecha(b, 'inici');
  const fi = fecha(b, 'fi');
  if (fi <= inici) throw regla('Era data de fin a d’èster posterior ara d’inici.');
  const cfg = config(b.config);
  const ids = new Set((await filas(ctx.db, `SELECT id FROM activitats`)).map(r => String(r.id)));
  if (!cfg.packIncluye.length || cfg.packIncluye.some(id => !ids.has(id))) throw regla('Eth pack a d’incloure activitats existentes.');
  const id = ctx.uuid();
  const u = ctx.usuario!;
  await ctx.db.batch([
    ctx.db.prepare(`INSERT INTO temporades (id, nom, inici, fi, estat, config) VALUES (?, ?, ?, ?, 'Arxivada', ?)`).bind(id, nom, inici, fi, JSON.stringify(cfg)),
    anotacion(ctx.db, quien(u), 'Temporada creada', `${nom} · ${inici}→${fi}`, ['temporada', id]),
  ]);
  return json({ ok: true, id }, 201);
}

/** POST /api/admin/temporades/:id/activar: la activa pasa a Arxivada y esta a Activa (un solo lote; índice único). */
async function activarTemporada(ctx: Ctx) {
  const r = await fila(ctx.db, `SELECT * FROM temporades WHERE id = ?`, ctx.params.id);
  if (!r) throw noTrobat('Temporada non trobada.');
  const t = aTemporada(r);
  const actual = await temporadaActiva(ctx.db).catch(() => null);
  if (actual?.id === t.id) return json({ ok: true });
  const u = ctx.usuario!;
  await ctx.db.batch([
    ctx.db.prepare(`UPDATE temporades SET estat = 'Arxivada' WHERE estat = 'Activa'`),
    ctx.db.prepare(`UPDATE temporades SET estat = 'Activa' WHERE id = ?`).bind(t.id),
    ctx.db.prepare(`DELETE FROM parametres WHERE clau = 'sessions:generades_fins'`),
    anotacion(ctx.db, quien(u), 'Temporada activada', `${t.nombre}${actual ? ` (abans: ${actual.nombre})` : ''}`, ['temporada', t.id]),
  ]);
  return json({ ok: true });
}

/* ---------- Informes, CSV, registro ---------- */

async function informes(ctx: Ctx) {
  const mes = validarMes(ctx.url.searchParams.get('mes') ?? mesDe(ctx.ahora.fecha));
  const c = await Carga.abrir(ctx);
  const ses = await c.sesionesRango(`${mes}-01`, finDeMes(mes));
  await c.asistencias(ses.map(x => x.id));
  await c.liquidacionesMeses([mes]);
  await c.finanzasTemporada();
  const s = c.estado();
  return json({ mes, ...informeMes(s, mes), cobros: resumenCobros(s), ...nombres(s), ...instantanea(c, ctx.usuario!) });
}

/**
 * GET /api/admin/assistencia?mes=: sesiones del mes con su asistencia, el alumnado que aparece y las
 * inscripciones de la temporada que cubren el mes (para el tamaño de cada lista).
 */
async function asistenciaMes(ctx: Ctx) {
  const mes = validarMes(ctx.url.searchParams.get('mes') ?? mesDe(ctx.ahora.fecha));
  const c = await Carga.abrir(ctx);
  const ses = await c.sesionesRango(`${mes}-01`, finDeMes(mes));
  await c.asistencias(ses.map(x => x.id));
  await c.pruebasDeSesiones(ses.map(x => x.id));
  const ins = await filas(ctx.db, `SELECT alumne_id FROM inscripcions WHERE temporada_id = ? AND estat <> 'Anullada' AND inici <= ? AND fi >= ?`,
    c.temporada.id, finDeMes(mes), `${mes}-01`);
  await c.familias([...new Set(ins.map(r => String(r.alumne_id)))]);
  const s = c.estado();
  await c.alumnosIds([...s.asistencias.map(a => a.alumnoId), ...s.pruebas.map(p => p.alumnoId)]);
  return json({ mes, ...instantanea(c, ctx.usuario!) });
}

/** GET /api/admin/exportar/crubaments.csv (separador «;», BOM; protegido contra fórmulas). Queda en el registro. */
async function csv(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  await c.finanzasTemporada();
  const u = ctx.usuario!;
  await anotacion(ctx.db, quien(u), 'Exportacion CSV', `Crubaments · ${c.temporada.nombre}`, ['temporada', c.temporada.id]).run();
  return new Response(csvCrubaments(c.estado()), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="crubaments-${c.temporada.id}.csv"`, 'Cache-Control': 'no-store' },
  });
}

/** GET /api/admin/registre?abans=<id>&entitat=&entitatId=&q=: solo lectura, de 50 en 50 (más reciente primero). */
async function registre(ctx: Ctx) {
  const sp = ctx.url.searchParams;
  const w: string[] = [];
  const p: (string | number)[] = [];
  const abans = Number(sp.get('abans'));
  if (Number.isInteger(abans) && abans > 0) { w.push('id < ?'); p.push(abans); }
  if (sp.get('entitat')) { w.push('entitat = ?'); p.push(sp.get('entitat')!.slice(0, 40)); }
  if (sp.get('entitatId')) { w.push('entitat_id = ?'); p.push(sp.get('entitatId')!.slice(0, 120)); }
  const q = (sp.get('q') ?? '').trim().slice(0, 60);
  if (q) { const l = `%${q.replace(/[\\%_]/g, x => `\\${x}`)}%`; w.push(`(accio LIKE ? ESCAPE '\\' OR detall LIKE ? ESCAPE '\\' OR actor_nom LIKE ? ESCAPE '\\')`); p.push(l, l, l); }
  const rs = await filas(ctx.db, `SELECT id, at, actor_id, actor_nom, accio, entitat, entitat_id, detall FROM registre ${w.length ? `WHERE ${w.join(' AND ')}` : ''} ORDER BY id DESC LIMIT 51`, ...p);
  const mas = rs.length > 50;
  const entradas = rs.slice(0, 50);
  return json({ entrades: entradas, seguent: mas ? entradas.at(-1)!.id : null });
}

export const RUTAS_CONFIG: Ruta[] = [
  { m: 'GET', p: '/api/admin/activitats', a: 'admin', f: actividades },
  { m: 'POST', p: '/api/admin/activitats', a: 'admin', f: guardarActividadRuta },
  { m: 'POST', p: '/api/admin/activitats/:id/horari', a: 'admin', f: horarioRuta },
  { m: 'POST', p: '/api/admin/assignacions', a: 'admin', f: asignar },
  { m: 'POST', p: '/api/admin/assignacions/:id/finalizar', a: 'admin', f: finalizar },
  { m: 'POST', p: '/api/admin/substitucions', a: 'admin', f: substitucion },
  { m: 'POST', p: '/api/admin/substitucions/:id/eliminar', a: 'admin', f: eliminarSubstitucion },
  { m: 'POST', p: '/api/admin/non-lectius', a: 'admin', f: noLectivo },
  { m: 'GET', p: '/api/admin/temporada', a: 'admin', f: temporada },
  { m: 'POST', p: '/api/admin/temporada/config', a: 'admin', f: guardarConfig },
  { m: 'POST', p: '/api/admin/tarifes', a: 'admin', f: tarifa },
  { m: 'POST', p: '/api/admin/temporades', a: 'admin', f: crearTemporada },
  { m: 'POST', p: '/api/admin/temporades/:id/activar', a: 'admin', f: activarTemporada },
  { m: 'GET', p: '/api/admin/informes', a: 'admin', f: informes },
  { m: 'GET', p: '/api/admin/assistencia', a: 'admin', f: asistenciaMes },
  { m: 'GET', p: '/api/admin/exportar/crubaments.csv', a: 'admin', f: csv },
  { m: 'GET', p: '/api/admin/registre', a: 'admin', f: registre },
];
