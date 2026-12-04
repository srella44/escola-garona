import {
  ajustarConcepto, anularConcepto, compararClases, deudasVencidas, anularCobros, archivarAlumno, baixaInscripcion, cambiarSocio, claveAlumno, cobrarConceptos, conceptosPendientes,
  crearAlumno, deudaVencida, editarAlumno, editarInscripcion, eliminarAlumno, eliminarInscripcion, esSocio, estadoPagoAlumno, inscribir, normalizar,
  registrarCobro, resumenCobros, saldarConcepto, saldoConcepto,
} from '@garona/reglas-aee';
import { instantanea } from '../instantanea';
import { Carga, fila, filas, filasEn, temporadasPasadas } from '../carga';
import { ejecutar, nombres, quien, type Ruta } from '../comun';
import { aAlumno } from '../filas';
import { booleano, entero, enteroONulo, fecha, invalid, json, lista, noTrobat, regla, texto, uno, type Cuerpo } from '../http';
import { actorDe, type Ctx } from '../tipos';
import { datosInscripcion } from './admin-inici';

/* «Familhes»: alumnado, inscripciones, socios, cargos y cobros (temporada activa). */

/**
 * La lista se enseña agrupada por clase en el orden de la escuela (I3 A… 6au C): una página cabe la
 * escuela entera (~460 alumnos) para no partir grupos. Sigue paginada (y con el total) por si acaso.
 */
const POR_PAGINA = 1000;

/**
 * GET /api/admin/familhes?q=&classe=&arxivats=1&deute=1&socis=1&pagina=0: lista paginada (nunca trunca en
 * silencio: devuelve el total). Con los totales de la temporada (cobrado, previsto, deuda vencida) y los
 * contadores de los filtros, calculados con las reglas sobre los cargos de la temporada activa.
 */
async function listar(ctx: Ctx) {
  const sp = ctx.url.searchParams;
  // `temporada`: una temporada anterior, solo lectura (el alumnado que tuvo algo en ella, también archivado).
  const temporadaId = sp.get('temporada') || null;
  const c = await Carga.abrir(ctx, { temporadaId });
  const w: string[] = [];
  const p: (string | number)[] = [];
  if (temporadaId) {
    w.push(`id IN (SELECT alumne_id FROM conceptes WHERE temporada_id = ? UNION SELECT alumne_id FROM inscripcions WHERE temporada_id = ? AND estat <> 'Anullada'
      UNION SELECT alumne_id FROM socis WHERE temporada_id = ?)`);
    p.push(c.temporada.id, c.temporada.id, c.temporada.id);
  } else {
    w.push('archivat = ?');
    p.push(sp.get('arxivats') === '1' ? 1 : 0);
  }
  const q = normalizar(sp.get('q') ?? '').slice(0, 60);
  if (q) { w.push(`clau_nom LIKE ? ESCAPE '\\'`); p.push(`%${q.replace(/[\\%_]/g, x => `\\${x}`)}%`); }
  const classe = sp.get('classe');
  if (classe) { w.push('classe = ?'); p.push(classe.slice(0, 40)); }
  if (sp.get('deute') === '1') {
    w.push(`id IN (SELECT alumne_id FROM conceptes WHERE temporada_id = ? AND anullat = 0 AND exempt = 0 AND saldat = 0)`);
    p.push(c.temporada.id);
  }
  if (sp.get('socis') === '1') {
    w.push(`id IN (SELECT alumne_id FROM socis WHERE temporada_id = ? AND soci = 1)`);
    p.push(c.temporada.id);
  }
  const pagina = Math.max(0, Number(sp.get('pagina') ?? 0) || 0);
  // Orden de la escuela (regla `compararClases`, no el alfabético de SQL): primero solo id, clase y nombre
  // de los que cumplen el filtro; después, las filas completas de la página.
  const claves = (await filas(ctx.db, `SELECT id, classe, nom FROM alumnes WHERE ${w.join(' AND ')}`, ...p))
    .map(r => ({ id: String(r.id), classe: String(r.classe ?? ''), nom: String(r.nom ?? '') }))
    .sort((a, b) => compararClases(a.classe, b.classe) || a.nom.localeCompare(b.nom));
  const total = claves.length;
  const idsPagina = claves.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA).map(x => x.id);
  const porId = new Map((await filasEn(ctx.db, `SELECT * FROM alumnes WHERE id IN (?#)`, idsPagina)).map(r => [String(r.id), aAlumno(r)]));
  const alumnos = idsPagina.map(id => porId.get(id)).filter((a): a is NonNullable<typeof a> => !!a);
  await c.finanzasTemporada();
  await c.familias(alumnos.map(a => a.id));
  const s = c.estado();
  const activos = s.alumnos.filter(a => !a.archivado || temporadaId);
  // Toda la temporada en una pasada (con ~460 familias, `deudaVencida` por alumno es cuadrático).
  const deudas = deudasVencidas(s, ctx.ahora);
  const deudaDe = (id: string) => deudas.get(id) ?? 0;
  const cuentas = {
    deute: activos.filter(a => deudaDe(a.id) > 0).length,
    socis: Number((await fila(ctx.db, `SELECT count(*) AS n FROM socis x JOIN alumnes a ON a.id = x.alumne_id WHERE x.temporada_id = ? AND x.soci = 1 AND a.archivat = 0`, c.temporada.id))?.n ?? 0),
    archivadi: Number((await fila(ctx.db, `SELECT count(*) AS n FROM alumnes WHERE archivat = 1`))?.n ?? 0),
  };
  const vencido = activos.reduce((t, a) => t + deudaDe(a.id), 0);
  // Cada fila mira solo los datos de su alumno (índices por alumno): las reglas son las mismas, sin
  // recorrer los cargos y pagos de toda la temporada por cada familia.
  const de = <T extends { alumnoId: string }>(xs: T[]) => {
    const m = new Map<string, T[]>();
    for (const x of xs) { const l = m.get(x.alumnoId); if (l) l.push(x); else m.set(x.alumnoId, [x]); }
    return (id: string) => m.get(id) ?? [];
  };
  const [cDe, kDe, sDe, iDe] = [de(s.conceptos), de(s.cobros), de(s.socios), de(s.inscripciones)];
  let filasOut = alumnos.map(a => {
    const sa = { ...s, conceptos: cDe(a.id), cobros: kDe(a.id), socios: sDe(a.id), inscripciones: iDe(a.id) };
    return {
      ...a, socio: esSocio(sa, a.id), actividades: sa.inscripciones.filter(i => i.estado === 'Actiu').length,
      estadoPago: estadoPagoAlumno(sa, a.id), deuda: deudaDe(a.id),
    };
  });
  if (sp.get('deute') === '1') filasOut = filasOut.filter(f => f.deuda > 0);
  const grops = (await filas(ctx.db, `SELECT DISTINCT classe FROM alumnes WHERE archivat = 0`)).map(r => String(r.classe)).sort(compararClases);
  return json({
    total, pagina, porPagina: POR_PAGINA, mas: (pagina + 1) * POR_PAGINA < total, alumnes: filasOut, ids: alumnos.map(a => a.id),
    resumen: resumenCobros(s), vencido, cuentas, grops, temporades: await temporadasPasadas(ctx.db), soloLectura: !!temporadaId, ...instantanea(c, ctx.usuario!),
  });
}

/** GET /api/admin/familhes/:id: ficha con socio, inscripciones, cargos con saldo, pagos, asistencia y pruebas. */
async function ficha(ctx: Ctx) {
  const id = ctx.params.id;
  const temporadaId = ctx.url.searchParams.get('temporada') || null;
  const c = await Carga.abrir(ctx, { temporadaId });
  await c.alumnosIds([id]);
  if (!c.estado().alumnos.some(a => a.id === id)) throw noTrobat('Alumne non trobat.');
  await c.familias([id]);
  await c.tarifas();
  await c.pruebasDeAlumno(id);
  // Historial de asistencia de la temporada (solo sus listas y esas sesiones).
  await c.asistenciasDeAlumno(id, c.temporada.inicio, c.temporada.fin);
  const baixes = await filas(ctx.db, `SELECT id FROM inscripcions WHERE alumne_id = ? AND temporada_id = ? AND estat = 'Anullada'`, id, c.temporada.id);
  const asist = await filas(ctx.db, `SELECT a.estat, count(*) AS n FROM assistencia a JOIN sessions s ON s.id = a.sessio_id
    WHERE a.alumne_id = ? AND s.data BETWEEN ? AND ? GROUP BY a.estat`, id, c.temporada.inicio, c.temporada.fin);
  const historia = await historiaEnBase(ctx, id);
  const s = c.estado();
  return json({
    alumno: s.alumnos.find(a => a.id === id), socio: s.socios.find(x => x.alumnoId === id) ?? null,
    inscripciones: s.inscripciones, anuladas: baixes.length,
    conceptos: s.conceptos.map(k => ({ ...k, ...saldoConcepto(s, k) })),
    pendientes: conceptosPendientes(s, id, ctx.ahora).map(x => ({ id: x.c.id, etiqueta: x.c.etiqueta, pendiente: x.pendiente })),
    cobros: s.cobros, resumen: resumenCobros(s, id), deuda: deudaVencida(s, id, ctx.ahora),
    asistencia: Object.fromEntries(asist.map(r => [String(r.estat), Number(r.n)])),
    pruebas: s.pruebas, historia, soloLectura: !!temporadaId, ...nombres(s), ...instantanea(c, ctx.usuario!),
  });
}

/** Historia del alumno en TODA la base (todas las temporadas): con historia solo se puede archivar. */
async function historiaEnBase(ctx: Ctx, id: string) {
  const n = async (sql: string) => Number((await fila(ctx.db, sql, id))?.n ?? 0);
  return {
    inscripciones: await n(`SELECT count(*) AS n FROM inscripcions WHERE alumne_id = ?`),
    conceptos: await n(`SELECT count(*) AS n FROM conceptes WHERE alumne_id = ?`),
    cobros: await n(`SELECT count(*) AS n FROM cobraments WHERE alumne_id = ?`),
    asistencias: await n(`SELECT count(*) AS n FROM assistencia WHERE alumne_id = ?`),
    socio: await n(`SELECT count(*) AS n FROM socis WHERE alumne_id = ?`),
    pruebas: await n(`SELECT count(*) AS n FROM proves WHERE alumne_id = ?`),
  };
}

/** POST /api/admin/alumnes/:id/eliminar: solo sin historia (si no, archivar). */
async function eliminarAlumnoRuta(ctx: Ctx) {
  const id = ctx.params.id;
  const c = await Carga.abrir(ctx);
  await c.alumnosIds([id]);
  if (!c.estado().alumnos.some(a => a.id === id)) throw noTrobat('Alumne non trobat.');
  const h = await historiaEnBase(ctx, id);
  if (Object.values(h).some(x => x > 0)) throw regla('Aguest alumne a istoriau (inscripcions, crubaments, assisténcia o sòci). Sonque se pòt archivar.');
  const u = ctx.usuario!;
  await ejecutar(c, s => eliminarAlumno(s, id, actorDe(u, true)), { actor: quien(u), entidad: ['alumne', id] });
  return json({ ok: true });
}

/**
 * POST /api/admin/cobraments {concepte, import, data, metode, peticio}: pago (también parcial) de un cargo.
 * Idempotente por `peticio` como «crubar».
 */
async function cobroParcial(ctx: Ctx, b: Cuerpo) {
  const d = {
    conceptoId: texto(b, 'concepte', { max: 100 }), importe: entero(b, 'import', { min: 1, max: 9_999_999 }), fecha: fecha(b, 'data'),
    metodo: uno(b, 'metode', ['Efectiu', 'Transferéncia', 'D’auti'] as const), requestId: texto(b, 'peticio', { max: 80 }),
  };
  if (d.requestId.length < 8) throw invalid('«peticio» non valida.');
  const c = await Carga.abrir(ctx);
  const [k] = await c.conceptosIds([d.conceptoId]);
  if (!k) throw noTrobat('Crubament non trobat.');
  soloTemporadaActiva(c, [k]);
  // Pagos de la temporada con la misma clave (idempotencia en la regla).
  const previo = await fila(ctx.db, `SELECT concepte_id FROM cobraments WHERE clau = ?`, `${c.temporada.id}|${d.requestId}`);
  if (previo && String(previo.concepte_id) !== d.conceptoId) throw regla('Peticion repetida damb donades diferentes.');
  const u = ctx.usuario!;
  const { r } = await ejecutar(c, s => registrarCobro(s, d, actorDe(u, true)), { actor: quien(u), entidad: ['alumne', k.alumnoId] });
  return json({ ok: true, aviso: r.aviso ?? null });
}

/** POST /api/admin/alumnes {nom, classe, nivell, peticio?}: idempotente por `peticio`. */
async function crear(ctx: Ctx, b: Cuerpo) {
  const d = { nombre: texto(b, 'nom', { max: 120 }), clase: texto(b, 'classe', { max: 40 }), nivel: texto(b, 'nivell', { opcional: true, max: 20 }) };
  const peticio = texto(b, 'peticio', { opcional: true, max: 80 });
  if (peticio) {
    const prev = await fila(ctx.db, `SELECT * FROM alumnes WHERE clau_peticio = ?`, peticio);
    if (prev) return json({ ok: true, aviso: 'Alumne ja creat.', alumno: aAlumno(prev) });
  }
  const c = await Carga.abrir(ctx);
  await c.alumnosPorClave(claveAlumno(d.nombre, d.clase));
  const u = ctx.usuario!;
  const { estado } = await ejecutar(c, s => crearAlumno(s, d, actorDe(u, true)), { actor: quien(u), entidad: ['alumne', null], clauPeticio: peticio || undefined });
  return json({ ok: true, alumno: estado.alumnos.at(-1) }, 201);
}

/**
 * POST /api/admin/alumnes/:id {nom, classe, nivell, estat}: corregir la ficha. Unicidad nombre + grupo
 * en la regla y en D1 (`clau_nom` única); el antes y el después quedan en el registro (entidad alumne).
 */
async function editar(ctx: Ctx, b: Cuerpo) {
  const id = ctx.params.id;
  const d = {
    nombre: texto(b, 'nom', { max: 120 }), clase: texto(b, 'classe', { max: 40 }), nivel: texto(b, 'nivell', { opcional: true, max: 20 }),
    estado: uno(b, 'estat', ['Actiu', 'Baixa'] as const),
  };
  const c = await Carga.abrir(ctx);
  await c.alumnosIds([id]);
  if (!c.estado().alumnos.some(a => a.id === id)) throw noTrobat('Alumne non trobat.');
  await c.alumnosPorClave(claveAlumno(d.nombre, d.clase));
  const u = ctx.usuario!;
  const { r, estado } = await ejecutar(c, s => editarAlumno(s, id, d, actorDe(u, true)), { actor: quien(u), entidad: ['alumne', id] });
  return json({ ok: true, aviso: r.aviso ?? null, alumno: estado.alumnos.find(a => a.id === id) });
}

async function archivar(ctx: Ctx, b: Cuerpo) {
  const arch = booleano(b, 'archivar');
  const c = await Carga.abrir(ctx);
  await c.alumnosIds([ctx.params.id]);
  const u = ctx.usuario!;
  await ejecutar(c, s => archivarAlumno(s, ctx.params.id, arch, actorDe(u, true)), { actor: quien(u), entidad: ['alumne', ctx.params.id] });
  return json({ ok: true });
}

/**
 * GET /api/admin/inscripcions: inscripciones vivas de la temporada activa con sus cargos y pagos, las
 * tarifas y el alumnado no archivado (para el alta). Todo filtrado por la temporada activa.
 */
async function listarInscripciones(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  const ids = (await filas(ctx.db, `SELECT alumne_id AS id FROM inscripcions WHERE temporada_id = ? AND estat <> 'Anullada'
    UNION SELECT id FROM alumnes WHERE archivat = 0`, c.temporada.id)).map(r => String(r.id));
  await c.familias(ids);
  await c.tarifas();
  return json(instantanea(c, ctx.usuario!));
}

/** POST /api/admin/inscripcions {alumneId, activitatId|'pack', frequencia?, inici, fi?, import?, exempt, motiu, peticio?} */
async function inscribirRuta(ctx: Ctx, b: Cuerpo) {
  const alumneId = texto(b, 'alumneId', { max: 100 });
  const d = datosInscripcion(b, alumneId);
  const peticio = texto(b, 'peticio', { opcional: true, max: 80 });
  if (peticio) {
    const prev = await fila(ctx.db, `SELECT id FROM inscripcions WHERE clau_peticio = ?`, peticio);
    if (prev) return json({ ok: true, aviso: 'Inscripcion ja creada.', id: String(prev.id) });
  }
  const c = await Carga.abrir(ctx);
  await c.familias([alumneId]);
  await c.tarifas();
  const u = ctx.usuario!;
  const { r, estado } = await ejecutar(c, s => inscribir(s, d, actorDe(u, true)), { actor: quien(u), entidad: ['alumne', alumneId], clauPeticio: peticio || undefined });
  return json({ ok: true, aviso: r.aviso ?? null, id: estado.inscripciones.at(-1)!.id }, 201);
}

async function cargarInscripcion(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  const ins = await c.inscripcionId(ctx.params.id);
  if (!ins) throw noTrobat('Inscripcion non trobada.');
  return { c, ins };
}
async function baixa(ctx: Ctx, b: Cuerpo) {
  const data = fecha(b, 'data');
  const motiu = texto(b, 'motiu', { max: 300 });
  const { c, ins } = await cargarInscripcion(ctx);
  const u = ctx.usuario!;
  const { r } = await ejecutar(c, s => baixaInscripcion(s, ins.id, data, motiu, actorDe(u, true)), { actor: quien(u), entidad: ['alumne', ins.alumnoId] });
  return json({ ok: true, aviso: r.aviso ?? null });
}
/**
 * POST /api/admin/inscripcions/:id/editar {inici, fi, frequencia, import?, exempt, motiu}: fechas, periodicidad,
 * tarifa o exención. Los cargos con pagos nunca se tocan; los sin pagar se regeneran (regla `editarInscripcion`).
 */
async function editarIns(ctx: Ctx, b: Cuerpo) {
  const d = {
    inicio: fecha(b, 'inici'), fin: fecha(b, 'fi'), frecuencia: uno(b, 'frequencia', ['Mensuau', 'Annau', 'Pack'] as const),
    importe: enteroONulo(b, 'import', 9_999_999) ?? undefined, exento: booleano(b, 'exempt', false), motivo: texto(b, 'motiu', { opcional: true, max: 300 }),
  };
  const { c, ins } = await cargarInscripcion(ctx);
  // Las demás inscripciones del alumno (solapes y pack) y las tarifas de la temporada.
  await c.familias([ins.alumnoId]);
  await c.tarifas();
  const u = ctx.usuario!;
  const { r } = await ejecutar(c, s => editarInscripcion(s, ins.id, d, actorDe(u, true), ctx.ahora), { actor: quien(u), entidad: ['alumne', ins.alumnoId] });
  return json({ ok: true, aviso: r.aviso ?? null });
}

/** Eliminar = en D1 la inscripción pasa a 'Anullada' y sus cargos quedan anulados (nunca se borran). */
async function eliminar(ctx: Ctx) {
  const { c, ins } = await cargarInscripcion(ctx);
  const u = ctx.usuario!;
  await ejecutar(c, s => eliminarInscripcion(s, ins.id, actorDe(u, true)), { actor: quien(u), entidad: ['alumne', ins.alumnoId] });
  return json({ ok: true });
}

/** POST /api/admin/socis/:alumneId {soci, import?, exempt?, motiu?} */
async function socio(ctx: Ctx, b: Cuerpo) {
  const id = ctx.params.alumneId;
  const soci = booleano(b, 'soci');
  const op = { importe: enteroONulo(b, 'import', 9_999_999) ?? undefined, exento: booleano(b, 'exempt', false), motivo: texto(b, 'motiu', { opcional: true, max: 300 }) };
  const c = await Carga.abrir(ctx);
  await c.familias([id]);
  const u = ctx.usuario!;
  const { r } = await ejecutar(c, s => cambiarSocio(s, id, soci, op, actorDe(u, true)), { actor: quien(u), entidad: ['alumne', id] });
  return json({ ok: true, aviso: r.aviso ?? null });
}

/**
 * POST /api/admin/crubar {conceptes, data, metode, peticio}: cobra el pendiente completo de esos cargos.
 * Idempotente: `peticio` la genera el cliente al abrir el formulario; repetirla no cobra dos veces
 * (regla + `cobraments.clau` única).
 */
async function crubar(ctx: Ctx, b: Cuerpo) {
  const ids = lista(b, 'conceptes', 100);
  const d = { conceptoIds: ids, fecha: fecha(b, 'data'), metodo: uno(b, 'metode', ['Efectiu', 'Transferéncia', 'D’auti'] as const), requestId: texto(b, 'peticio', { max: 80 }) };
  if (d.requestId.length < 8) throw invalid('«peticio» non valida.');
  const c = await Carga.abrir(ctx);
  const cs = await c.conceptosIds(ids);
  if (cs.length !== ids.length) throw noTrobat('Crubament non trobat.');
  soloTemporadaActiva(c, cs);
  const u = ctx.usuario!;
  const { r } = await ejecutar(c, s => cobrarConceptos(s, d, actorDe(u, true)), { actor: quien(u), entidad: ['alumne', cs[0].alumnoId] });
  return json({ ok: true, aviso: r.aviso ?? null, cobraments: r.cobroIds });
}

/** POST /api/admin/cobraments/anullar {ids, motiu} */
async function anularCobrosRuta(ctx: Ctx, b: Cuerpo) {
  const ids = lista(b, 'ids', 100);
  const motiu = texto(b, 'motiu', { max: 300 });
  const c = await Carga.abrir(ctx);
  const cb = await c.cobrosIds(ids);
  if (cb.length !== ids.length) throw noTrobat('Pagament non trobat.');
  soloTemporadaActiva(c, c.estado().conceptos.filter(k => cb.some(x => x.conceptoId === k.id)));
  const u = ctx.usuario!;
  await ejecutar(c, s => anularCobros(s, ids, motiu, actorDe(u, true)), { actor: quien(u), entidad: ['alumne', cb[0].alumnoId] });
  return json({ ok: true, aviso: `${ids.length} pagament(s) anullat(s).` });
}

async function concepto(ctx: Ctx, b: Cuerpo, anular: boolean) {
  const motiu = texto(b, 'motiu', { max: 300 });
  const c = await Carga.abrir(ctx);
  const [k] = await c.conceptosIds([ctx.params.id]);
  if (!k) throw noTrobat('Crubament non trobat.');
  soloTemporadaActiva(c, [k]);
  const u = ctx.usuario!;
  const act = actorDe(u, true);
  const { r } = await ejecutar(c, s => (anular ? anularConcepto(s, k.id, motiu, act)
    : ajustarConcepto(s, k.id, { importe: b.exempt === true ? 0 : entero(b, 'import', { min: 0, max: 9_999_999 }), exento: booleano(b, 'exempt', false) }, motiu, act)),
  { actor: quien(u), entidad: ['alumne', k.alumnoId] });
  return json({ ok: true, aviso: r.aviso ?? null });
}

/**
 * Cargos y pagos de temporadas pasadas: solo lectura (M5). Las fichas de temporadas anteriores enseñan
 * sus cargos, pero cobrar, ajustar, anular o deshacer pagos solo vale en la temporada activa.
 */
function soloTemporadaActiva(c: Carga, cs: { temporadaId: string }[]) {
  if (cs.some(k => k.temporadaId !== c.temporada.id)) throw regla('Aguest crubament ei d’ua temporada passada: sonque de lectura.');
}

/** POST /api/admin/conceptes/:id/saldar {saldat, motiu}: «Deishar saldat» (o tornar-lo a dubrir) con motivo; los pagos no se tocan. */
async function saldar(ctx: Ctx, b: Cuerpo) {
  const saldat = booleano(b, 'saldat');
  const motiu = texto(b, 'motiu', { max: 300 });
  const c = await Carga.abrir(ctx);
  const [k] = await c.conceptosIds([ctx.params.id]);
  if (!k || k.temporadaId !== c.temporada.id) throw noTrobat('Crubament non trobat.');
  const u = ctx.usuario!;
  const { r } = await ejecutar(c, s => saldarConcepto(s, k.id, saldat, motiu, actorDe(u, true)), { actor: quien(u), entidad: ['alumne', k.alumnoId] });
  return json({ ok: true, aviso: r.aviso ?? null });
}

export const RUTAS_FAMILIAS: Ruta[] = [
  { m: 'POST', p: '/api/admin/conceptes/:id/saldar', a: 'admin', f: saldar },
  { m: 'GET', p: '/api/admin/familhes', a: 'admin', f: listar },
  { m: 'GET', p: '/api/admin/familhes/:id', a: 'admin', f: ficha },
  { m: 'POST', p: '/api/admin/alumnes', a: 'admin', f: crear },
  { m: 'POST', p: '/api/admin/alumnes/:id', a: 'admin', f: editar },
  { m: 'POST', p: '/api/admin/alumnes/:id/archivar', a: 'admin', f: archivar },
  { m: 'POST', p: '/api/admin/alumnes/:id/eliminar', a: 'admin', f: eliminarAlumnoRuta },
  { m: 'POST', p: '/api/admin/cobraments', a: 'admin', f: cobroParcial },
  { m: 'GET', p: '/api/admin/inscripcions', a: 'admin', f: listarInscripciones },
  { m: 'POST', p: '/api/admin/inscripcions', a: 'admin', f: inscribirRuta },
  { m: 'POST', p: '/api/admin/inscripcions/:id/baixa', a: 'admin', f: baixa },
  { m: 'POST', p: '/api/admin/inscripcions/:id/eliminar', a: 'admin', f: eliminar },
  { m: 'POST', p: '/api/admin/inscripcions/:id/editar', a: 'admin', f: editarIns },
  { m: 'POST', p: '/api/admin/socis/:alumneId', a: 'admin', f: socio },
  { m: 'POST', p: '/api/admin/crubar', a: 'admin', f: crubar },
  { m: 'POST', p: '/api/admin/cobraments/anullar', a: 'admin', f: anularCobrosRuta },
  { m: 'POST', p: '/api/admin/conceptes/:id/ajustar', a: 'admin', f: (ctx, b) => concepto(ctx, b, false) },
  { m: 'POST', p: '/api/admin/conceptes/:id/anullar', a: 'admin', f: (ctx, b) => concepto(ctx, b, true) },
];
