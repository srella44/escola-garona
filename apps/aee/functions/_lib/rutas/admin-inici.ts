import {
  mesDe, resolverClaseExtra, revisarPrueba, tareasAdmin, validarSubstituciones, type DatosInscripcion, type EstadoAee, type Frecuencia, type Resultado,
} from '@garona/reglas-aee';
import { Carga, fila, filas } from '../carga';
import { ejecutar, nombres, quien, type Ruta } from '../comun';
import { generarPendientes } from '../generacion';
import { instantanea } from '../instantanea';
import { booleano, enteroONulo, fecha, invalid, json, lista, noTrobat, texto, uno, type Cuerpo } from '../http';
import { finDeMes } from '../tiempo';
import { actorDe, type Ctx } from '../tipos';

/* Inicio de la administración: lo que hay que resolver ahora, con acciones en bloque. */

/** Meses con liquidaciones que piden acción: pasados no pagados del todo, o con algo enviado o revisado. */
async function mesesPorLiquidar(ctx: Ctx, c: Carga): Promise<string[]> {
  const actual = mesDe(ctx.ahora.fecha);
  const desde = mesDe(c.temporada.inicio);
  const rs = await filas(ctx.db, `
    SELECT DISTINCT substr(s.data, 1, 7) AS mes FROM sessions s
     WHERE s.data >= ? AND substr(s.data, 1, 7) < ? AND s.tipus <> 'Cancelada'
       AND NOT EXISTS (SELECT 1 FROM liquidacions l WHERE l.monitor_id = s.monitor_id AND l.mes = substr(s.data, 1, 7) AND l.estat = 'Pagada')
    UNION SELECT mes FROM liquidacions WHERE mes >= ? AND estat IN ('Enviada', 'Revisada')
    UNION SELECT a.mes FROM ajustos a WHERE a.mes >= ? AND a.mes < ?
       AND NOT EXISTS (SELECT 1 FROM liquidacions l WHERE l.monitor_id = a.monitor_id AND l.mes = a.mes AND l.estat = 'Pagada')`,
  c.temporada.inicio, actual, desde, desde, actual);
  return rs.map(r => String(r.mes)).sort();
}

/** GET /api/admin/inici */
async function inici(ctx: Ctx) {
  await generarPendientes(ctx);
  const hoy = ctx.ahora.fecha;
  const c = await Carga.abrir(ctx);
  await c.sesionesPorResolver();
  const deHoy = await c.sesionesRango(hoy, hoy);
  await c.asistencias(deHoy.map(x => x.id));
  const pruebas = await c.pruebasPendientes();
  await c.alumnosIds(pruebas.map(p => p.alumnoId));
  await c.asignacionesVigentesDesde(hoy);
  await c.tarifas();
  const meses = await mesesPorLiquidar(ctx, c);
  for (const m of meses) await c.sesionesRango(`${m}-01`, finDeMes(m));
  // Mes en curso hasta hoy: el resumen del pie («enquia ara»).
  await c.sesionesRango(`${mesDe(hoy)}-01`, hoy);
  await c.liquidacionesMeses([...meses, mesDe(hoy)]);
  await c.finanzasTemporada();
  await c.totalesLista();
  const s = c.estado();
  const t = tareasAdmin(s, ctx.ahora);
  const alumno = (id: string) => s.alumnos.find(a => a.id === id);
  // Cambio de curso: la temporada activa aún no tiene el calendario de la escuela.
  const calendariPendent = !(await fila(ctx.db, `SELECT 1 AS x FROM documents WHERE temporada_id = ? AND tipus = 'calendari' AND actual = 1`, c.temporada.id));
  // Cifras del inicio (alumnado inscrito hoy): la misma cuenta que `cifrasInscripcion`, con COUNT y sin cargar la tabla.
  const n = await fila(ctx.db, `SELECT COUNT(*) AS inscripcions, COUNT(DISTINCT alumne_id) AS alumnes FROM inscripcions
     WHERE temporada_id = ? AND estat = 'Actiu' AND inici <= ? AND fi >= ?`, c.temporada.id, hoy, hoy);
  return json({
    calendariPendent,
    cifras: { alumnes: Number(n?.alumnes ?? 0), inscripcions: Number(n?.inscripcions ?? 0) },
    substituciones: t.substituciones, extras: t.extras, listasHoy: t.listasHoy, configuracion: t.configuracion, liquidaciones: t.liquidaciones,
    pruebas: t.pruebas.map(p => ({ ...p, alumno: alumno(p.alumnoId)?.nombre ?? '—' })),
    pruebasRevisadas: t.pruebasRevisadas.map(p => ({ ...p, alumno: alumno(p.alumnoId)?.nombre ?? '—' })),
    familias: t.familias.map(f => ({ id: f.alumno.id, nombre: f.alumno.nombre, clase: f.alumno.clase, pendiente: f.pendiente })),
    ...nombres(s), ...instantanea(c, ctx.usuario!),
  });
}

/** POST /api/admin/substitucions/validar {ids}: validar en bloque (todas o ninguna). */
async function validar(ctx: Ctx, b: Cuerpo) {
  const ids = lista(b, 'ids');
  const c = await Carga.abrir(ctx);
  const ses = await c.sesionesIds(ids);
  if (ses.length !== ids.length) throw noTrobat('Session non trobada.');
  await c.liquidacionesMeses([...new Set(ses.map(x => mesDe(x.fecha)))]);
  const u = ctx.usuario!;
  const { r } = await ejecutar(c, s => validarSubstituciones(s, ids, actorDe(u, true)), { actor: quien(u), entidad: ['sessio', ids.length === 1 ? ids[0] : null] });
  return json({ ok: true, aviso: r.aviso ?? null, validades: ids.length });
}

/** POST /api/admin/extres/resoldre {ids, aprovar} */
async function resolverExtras(ctx: Ctx, b: Cuerpo) {
  const ids = lista(b, 'ids');
  const aprovar = booleano(b, 'aprovar');
  const c = await Carga.abrir(ctx);
  const ses = await c.sesionesIds(ids);
  if (ses.length !== ids.length) throw noTrobat('Session non trobada.');
  await c.liquidacionesMeses([...new Set(ses.map(x => mesDe(x.fecha)))]);
  const u = ctx.usuario!;
  await ejecutar(c, s0 => {
    let s: EstadoAee = s0;
    for (const id of ids) {
      const r: Resultado = resolverClaseExtra(s, id, aprovar, actorDe(u, true));
      if (!r.ok) return r;
      s = r.estado;
    }
    return { ok: true as const, estado: s };
  }, { actor: quien(u), entidad: ['sessio', ids.length === 1 ? ids[0] : null] });
  return json({ ok: true, aviso: `${ids.length} classa(es) extra ${aprovar ? 'aprovada(es)' : 'refusada(es)'}.` });
}

/** GET /api/admin/proves: pruebas por responder (pendientes y revisadas). */
async function proves(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  const ps = await c.pruebasPendientes();
  await c.alumnosIds(ps.map(p => p.alumnoId));
  const s = c.estado();
  return json({ proves: ps.map(p => ({ ...p, alumno: s.alumnos.find(a => a.id === p.alumnoId) ?? null })), ...nombres(s) });
}

export function datosInscripcion(b: Cuerpo, alumnoId: string): DatosInscripcion {
  const frecuencia = b.frequencia === undefined ? undefined : uno(b, 'frequencia', ['Mensuau', 'Annau', 'Pack'] as const) as Frecuencia;
  const fin = texto(b, 'fi', { opcional: true, max: 10 }) || undefined;
  const importe = enteroONulo(b, 'import', 9_999_999) ?? undefined;
  return {
    alumnoId, actividadId: texto(b, 'activitatId', { max: 100 }), frecuencia, inicio: fecha(b, 'inici'), fin, importe,
    exento: booleano(b, 'exempt', false), motivo: texto(b, 'motiu', { opcional: true, max: 300 }),
  };
}

/** POST /api/admin/proves/:id {decisio: Revisat|Descartat|Inscrit, inscripcio?} */
async function revisar(ctx: Ctx, b: Cuerpo) {
  const decisio = uno(b, 'decisio', ['Revisat', 'Descartat', 'Inscrit'] as const);
  const c = await Carga.abrir(ctx);
  const [p] = await c.pruebasIds([ctx.params.id]);
  if (!p) throw noTrobat('Pròva non trobada.');
  let ins: DatosInscripcion | undefined;
  if (decisio === 'Inscrit') {
    const d = b.inscripcio;
    if (!d || typeof d !== 'object' || Array.isArray(d)) throw invalid('Manquen es donades dera inscripcion.');
    ins = datosInscripcion(d as Cuerpo, p.alumnoId);
    await c.familias([p.alumnoId]);
    await c.tarifas();
  } else {
    await c.alumnosIds([p.alumnoId]);
  }
  const u = ctx.usuario!;
  const { r } = await ejecutar(c, s => revisarPrueba(s, p.id, decisio, actorDe(u, true), ins), { actor: quien(u), entidad: ['prova', p.id] });
  return json({ ok: true, aviso: r.aviso ?? null });
}

export const RUTAS_ADMIN_INICI: Ruta[] = [
  { m: 'GET', p: '/api/admin/inici', a: 'admin', f: inici },
  { m: 'POST', p: '/api/admin/substitucions/validar', a: 'admin', f: validar },
  { m: 'POST', p: '/api/admin/extres/resoldre', a: 'admin', f: resolverExtras },
  { m: 'GET', p: '/api/admin/proves', a: 'admin', f: proves },
  { m: 'POST', p: '/api/admin/proves/:id', a: 'admin', f: revisar },
];
