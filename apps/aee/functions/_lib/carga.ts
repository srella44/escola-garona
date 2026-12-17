import { miembrosLista, type EstadoAee, type Temporada } from '@garona/reglas-aee';
import {
  aActividad, aAjuste, aAlumno, aAsignacion, aAsistencia, aCobro, aConcepto, aHorario, aInscripcion, aLiquidacion, aMonitor, aNoLectivo, aPrueba,
  aSesion, aSocio, aSubstitucion, aTarifa, aTemporada,
} from './filas';
import { ErrorApi } from './http';
import type { Ctx } from './tipos';

/*
 * Carga por partes del estado que necesita cada petición: nunca tablas enteras de datos
 * (sesiones, cargos, pagos, asistencia…) sino filtradas por temporada, mes, monitor,
 * actividad, fechas o ids. Las tablas de configuración (temporada activa, actividades
 * con sus horarios y monitores) son pequeñas y se cargan siempre, sin el IBAN cifrado.
 */

type R = Record<string, unknown>;
type Valor = string | number | null;
/** D1 admite hasta 100 parámetros por consulta. */
const TROZO = 90;

export async function filas(db: D1Database, sql: string, ...p: Valor[]): Promise<R[]> {
  return (await db.prepare(sql).bind(...p).all<R>()).results;
}
export async function fila(db: D1Database, sql: string, ...p: Valor[]): Promise<R | null> {
  return db.prepare(sql).bind(...p).first<R>();
}
/** `sql` con un `(?#)` que se sustituye por la lista de ids (en trozos). */
export async function filasEn(db: D1Database, sql: string, ids: string[], ...antes: Valor[]): Promise<R[]> {
  const out: R[] = [];
  const unicos = [...new Set(ids)];
  for (let i = 0; i < unicos.length; i += TROZO) {
    const t = unicos.slice(i, i + TROZO);
    out.push(...await filas(db, sql.replace('(?#)', `(${t.map(() => '?').join(',')})`), ...antes, ...t));
  }
  return out;
}

export async function temporadaActiva(db: D1Database): Promise<Temporada> {
  const r = await fila(db, `SELECT * FROM temporades WHERE estat = 'Activa'`);
  if (!r) throw new ErrorApi(409, 'sense_temporada', 'Non i a cap temporada activa.');
  return aTemporada(r);
}

/** Temporadas anteriores (cerradas): ni la activa, ni la preparada en «Nau cors», ni las descartadas. */
export async function temporadasPasadas(db: D1Database): Promise<{ id: string; nombre: string; inicio: string; fin: string }[]> {
  return (await filas(db, `SELECT id, nom, inici, fi FROM temporades
    WHERE estat = 'Arxivada' AND descartada = 0 AND id NOT IN (SELECT temporada_id FROM preparacio_temporada) ORDER BY inici DESC`))
    .map(r => ({ id: String(r.id), nombre: String(r.nom), inicio: String(r.inici), fin: String(r.fi) }));
}
export async function temporadaPasada(db: D1Database, id: string): Promise<Temporada> {
  const r = await fila(db, `SELECT * FROM temporades WHERE id = ? AND estat = 'Arxivada' AND descartada = 0 AND id NOT IN (SELECT temporada_id FROM preparacio_temporada)`, id);
  if (!r) throw new ErrorApi(404, 'no_trobat', 'Temporada non trobada.');
  return aTemporada(r);
}

type Colecciones = Omit<EstadoAee, 'temporada' | 'registro' | 'credenciales' | 'secuencia' | 'generarId' | 'intentosUsuarios'>;
type Clave = keyof Colecciones;
const CLAVE: { [K in Clave]: (x: Colecciones[K][number]) => string } = {
  actividades: x => x.id, monitores: x => x.id, asignaciones: x => x.id, substituciones: x => x.id, noLectivos: x => x.fecha,
  sesiones: x => x.id, liquidaciones: x => x.clave, ajustes: x => x.id, alumnos: x => x.id, tarifas: x => x.clave, socios: x => x.clave,
  inscripciones: x => x.id, conceptos: x => x.id, cobros: x => x.id, asistencias: x => x.clave, pruebas: x => x.id,
};

export class Carga {
  private readonly m = new Map<Clave, Map<string, unknown>>();
  /** versio de cada sesión y liquidación cargada (concurrencia optimista al guardar). */
  readonly versiones = new Map<string, number>();
  /** Último cambio de la lista de cada sesión cargada (max(assistencia.modificat)). */
  readonly versionLista = new Map<string, string>();

  readonly ctx: Ctx;
  temporada: Temporada;
  private constructor(ctx: Ctx, temporada: Temporada) {
    this.ctx = ctx;
    this.temporada = temporada;
  }

  get db() { return this.ctx.db; }

  /**
   * Con `temporadaId`, el estado se carga sobre una temporada ANTERIOR (solo lectura: «Familhes»
   * de temporadas pasadas); las preparadas y las descartadas no valen.
   */
  static async abrir(ctx: Ctx, op: { temporadaId?: string | null } = {}): Promise<Carga> {
    const c = new Carga(ctx, op.temporadaId ? await temporadaPasada(ctx.db, op.temporadaId) : await temporadaActiva(ctx.db));
    const horarios = await filas(ctx.db, `SELECT * FROM horaris ORDER BY activitat_id, desde`);
    for (const a of await filas(ctx.db, `SELECT * FROM activitats`)) {
      c.poner('actividades', [aActividad(a, horarios.filter(h => h.activitat_id === a.id).map(aHorario))]);
    }
    c.poner('monitores', (await filas(ctx.db, `SELECT id, nom, usuari, rol, actiu, tarifa_hora, iban_mascara FROM monitors`)).map(aMonitor));
    return c;
  }

  private poner<K extends Clave>(k: K, xs: Colecciones[K]) {
    const mapa = this.m.get(k) ?? new Map<string, unknown>();
    for (const x of xs) mapa.set((CLAVE[k] as (y: unknown) => string)(x), x);
    this.m.set(k, mapa);
  }
  private de<K extends Clave>(k: K): Colecciones[K] {
    return [...(this.m.get(k)?.values() ?? [])] as Colecciones[K];
  }

  /** Estado para las reglas con lo cargado hasta ahora. Los ids nuevos son uuid. */
  estado(): EstadoAee {
    return {
      temporada: this.temporada, actividades: this.de('actividades'), monitores: this.de('monitores'), asignaciones: this.de('asignaciones'),
      substituciones: this.de('substituciones'), noLectivos: this.de('noLectivos').sort((a, b) => a.fecha.localeCompare(b.fecha)),
      sesiones: this.de('sesiones').sort((x, y) => x.fecha.localeCompare(y.fecha) || x.inicio.localeCompare(y.inicio) || x.clave.localeCompare(y.clave)),
      liquidaciones: this.de('liquidaciones'), ajustes: this.de('ajustes'), alumnos: this.de('alumnos'), tarifas: this.de('tarifas'), socios: this.de('socios'),
      inscripciones: this.de('inscripciones'), conceptos: this.de('conceptos'), cobros: this.de('cobros'), asistencias: this.de('asistencias'),
      pruebas: this.de('pruebas'), registro: [], credenciales: [], secuencia: 0, generarId: () => this.ctx.uuid(),
    };
  }

  /* ---------- Calendario ---------- */

  /** Asignaciones y sustituciones temporales que se solapan con [desde, hasta] y días no lectivos del intervalo. */
  async calendario(desde: string, hasta: string) {
    this.poner('asignaciones', (await filas(this.db, `SELECT * FROM assignacions WHERE desde <= ? AND (fins IS NULL OR fins >= ?)`, hasta, desde)).map(aAsignacion));
    this.poner('substituciones', (await filas(this.db, `SELECT * FROM substitucions_temporals WHERE desde <= ? AND fins >= ?`, hasta, desde)).map(aSubstitucion));
    this.poner('noLectivos', (await filas(this.db, `SELECT * FROM dies_non_lectius WHERE data BETWEEN ? AND ?`, desde, hasta)).map(aNoLectivo));
    return this;
  }
  async asignacionesDeMonitor(monitorId: string) {
    this.poner('asignaciones', (await filas(this.db, `SELECT * FROM assignacions WHERE monitor_id = ? AND (fins IS NULL OR fins >= ?)`, monitorId, this.temporada.inicio)).map(aAsignacion));
    return this;
  }
  async asignacionesVigentesDesde(fecha: string) {
    this.poner('asignaciones', (await filas(this.db, `SELECT * FROM assignacions WHERE fins IS NULL OR fins >= ?`, fecha)).map(aAsignacion));
    return this;
  }
  async asignacionesDeActividad(actividadId: string) {
    this.poner('asignaciones', (await filas(this.db, `SELECT * FROM assignacions WHERE activitat_id = ?`, actividadId)).map(aAsignacion));
    return this;
  }
  async asignacionId(id: string) {
    const r = await fila(this.db, `SELECT * FROM assignacions WHERE id = ?`, id);
    if (r) this.poner('asignaciones', [aAsignacion(r)]);
    return r ? aAsignacion(r) : null;
  }
  async substitucionId(id: string) {
    const r = await fila(this.db, `SELECT * FROM substitucions_temporals WHERE id = ?`, id);
    if (r) this.poner('substituciones', [aSubstitucion(r)]);
    return r ? aSubstitucion(r) : null;
  }
  async substitucionesDesde(fecha: string) {
    this.poner('substituciones', (await filas(this.db, `SELECT * FROM substitucions_temporals WHERE fins >= ?`, fecha)).map(aSubstitucion));
    return this;
  }
  async noLectivosTemporada() {
    this.poner('noLectivos', (await filas(this.db, `SELECT * FROM dies_non_lectius WHERE data BETWEEN ? AND ?`, this.temporada.inicio, this.temporada.fin)).map(aNoLectivo));
    return this;
  }

  /* ---------- Sesiones ---------- */

  private async ponerSesiones(rs: R[]) {
    for (const r of rs) this.versiones.set(`s:${String(r.id)}`, Number(r.versio));
    const ses = rs.map(aSesion);
    this.poner('sesiones', ses);
    // Las sustituciones temporales que fijan el precio de una sesión (pagoSesion) se cargan con ella.
    const tenemos = new Set(this.de('substituciones').map(t => t.id));
    const faltan = ses.map(x => x.susTemporalId).filter((x): x is string => !!x && !tenemos.has(x));
    if (faltan.length) this.poner('substituciones', (await filasEn(this.db, `SELECT * FROM substitucions_temporals WHERE id IN (?#)`, faltan)).map(aSubstitucion));
    return ses;
  }
  async sesionesRango(desde: string, hasta: string, f: { monitorId?: string; deMonitor?: string; actividadId?: string } = {}) {
    let sql = `SELECT * FROM sessions WHERE data BETWEEN ? AND ?`;
    const p: Valor[] = [desde, hasta];
    if (f.monitorId) { sql += ` AND monitor_id = ?`; p.push(f.monitorId); }
    if (f.deMonitor) { sql += ` AND (monitor_id = ? OR titular_id = ?)`; p.push(f.deMonitor, f.deMonitor); }
    if (f.actividadId) { sql += ` AND activitat_id = ?`; p.push(f.actividadId); }
    return this.ponerSesiones(await filas(this.db, sql, ...p));
  }
  /** Sesiones de unas fechas sueltas (p. ej. los días no lectivos que cambian), sin cargar los días de en medio. */
  async sesionesFechas(fechas: string[]) {
    return this.ponerSesiones(await filasEn(this.db, `SELECT * FROM sessions WHERE data IN (?#)`, fechas));
  }
  async sesionesIds(ids: string[]) {
    return this.ponerSesiones(await filasEn(this.db, `SELECT * FROM sessions WHERE id IN (?#)`, ids));
  }
  /** Sustituciones por validar y clases extra por aprobar (índice parcial `sessions_per_resoldre`). */
  async sesionesPorResolver() {
    return this.ponerSesiones(await filas(this.db, `SELECT * FROM sessions WHERE validacio = 'Pendenta' OR aprovacio = 'Pendenta'`));
  }

  /* ---------- Liquidaciones ---------- */

  async liquidacionesMeses(meses: string[], monitorId?: string) {
    if (!meses.length) return this;
    const [w, p] = monitorId ? ['monitor_id = ? AND ', [monitorId]] : ['', []];
    const ls = await filasEn(this.db, `SELECT * FROM liquidacions WHERE ${w}mes IN (?#)`, meses, ...p);
    for (const l of ls) this.versiones.set(`l:${String(l.monitor_id)}|${String(l.mes)}`, Number(l.versio));
    this.poner('liquidaciones', ls.map(aLiquidacion));
    this.poner('ajustes', (await filasEn(this.db, `SELECT * FROM ajustos WHERE ${w}mes IN (?#)`, meses, ...p)).map(aAjuste));
    return this;
  }

  /* ---------- Asistencia y pruebas ---------- */

  async asistencias(sesionIds: string[]) {
    if (!sesionIds.length) return this;
    this.poner('asistencias', (await filasEn(this.db, `SELECT * FROM assistencia WHERE sessio_id IN (?#)`, sesionIds)).map(aAsistencia));
    return this;
  }
  /** Solo para agendas, después de asistencias(). Dos consultas por lote, sin nombres ni
   * una petición de plantilla por sesión. Únicamente los totales pasan a la instantánea. */
  async totalesLista() {
    const asistencias = this.de('asistencias');
    const ids = [...new Set(asistencias.filter(a => a.estado !== 'Pendent').map(a => a.sesionId))];
    if (!ids.length) return;
    const inscripciones = (await filasEn(this.db,
      `SELECT DISTINCT i.* FROM sessions s JOIN inscripcions i
        ON i.inici <= s.data AND i.fi >= s.data AND (i.activitat_id = s.activitat_id OR i.pack = 1)
       JOIN alumnes a ON a.id = i.alumne_id AND a.archivat = 0
       WHERE i.temporada_id = ? AND i.estat <> 'Anullada' AND s.id IN (?#)`, ids, this.temporada.id)).map(aInscripcion);
    const pruebas = (await filasEn(this.db,
      `SELECT p.* FROM proves p JOIN alumnes a ON a.id = p.alumne_id AND a.archivat = 0 WHERE p.sessio_id IN (?#)`, ids)).map(aPrueba);
    const datos = { temporada: this.temporada, inscripciones, pruebas, asistencias };
    const conMarcas = new Set(ids);
    this.poner('sesiones', this.de('sesiones').filter(s => conMarcas.has(s.id))
      .map(s => ({ ...s, totalLista: miembrosLista(datos, s).ids.size })));
  }
  async versionDeLista(sesionId: string): Promise<string> {
    const r = await fila(this.db, `SELECT coalesce(max(modificat), '') AS v FROM assistencia WHERE sessio_id = ?`, sesionId);
    const v = String(r?.v ?? '');
    this.versionLista.set(sesionId, v);
    return v;
  }
  async pruebasDeSesiones(sesionIds: string[]) {
    if (!sesionIds.length) return this;
    this.poner('pruebas', (await filasEn(this.db, `SELECT * FROM proves WHERE sessio_id IN (?#)`, sesionIds)).map(aPrueba));
    return this;
  }
  /** Pruebas por responder: pendientes y revisadas (esperan la respuesta de la familia). */
  async pruebasPendientes() {
    const ps = (await filas(this.db, `SELECT * FROM proves WHERE estat IN ('Pendent', 'Revisat') ORDER BY creat`)).map(aPrueba);
    this.poner('pruebas', ps);
    return ps;
  }
  async pruebasIds(ids: string[]) {
    const ps = (await filasEn(this.db, `SELECT * FROM proves WHERE id IN (?#)`, ids)).map(aPrueba);
    this.poner('pruebas', ps);
    return ps;
  }
  async pruebasDeAlumno(alumnoId: string) {
    this.poner('pruebas', (await filas(this.db, `SELECT * FROM proves WHERE alumne_id = ?`, alumnoId)).map(aPrueba));
    return this;
  }
  /** Alumnado de la lista de una sesión: inscripciones que cubren la fecha (actividad o pack) + asistencias + pruebas. */
  async plantillaDe(sesionId: string) {
    const ses = this.de('sesiones').find(x => x.id === sesionId);
    if (!ses) return this;
    this.poner('inscripciones', (await filas(this.db,
      `SELECT * FROM inscripcions WHERE temporada_id = ? AND estat <> 'Anullada' AND inici <= ? AND fi >= ? AND (activitat_id = ? OR pack = 1)`,
      this.temporada.id, ses.fecha, ses.fecha, ses.actividadId)).map(aInscripcion));
    await this.asistencias([sesionId]);
    await this.pruebasDeSesiones([sesionId]);
    const s = this.estado();
    await this.alumnosIds([...s.inscripciones.map(i => i.alumnoId), ...s.asistencias.map(a => a.alumnoId), ...s.pruebas.map(p => p.alumnoId)]);
    return this;
  }

  /* ---------- Alumnado y familias ---------- */

  async alumnosIds(ids: string[]) {
    const tenemos = new Set(this.de('alumnos').map(a => a.id));
    const faltan = ids.filter(id => !tenemos.has(id));
    if (faltan.length) this.poner('alumnos', (await filasEn(this.db, `SELECT * FROM alumnes WHERE id IN (?#)`, faltan)).map(aAlumno));
    return this;
  }
  async alumnosPorClave(clave: string) {
    this.poner('alumnos', (await filas(this.db, `SELECT * FROM alumnes WHERE clau_nom = ?`, clave)).map(aAlumno));
    return this;
  }
  /** Alumnos con estas claves de nombre + grupo (`alumnes.clau_nom`, única): duplicados de una importación. */
  async alumnosPorClaves(claves: string[]) {
    if (claves.length) this.poner('alumnos', (await filasEn(this.db, `SELECT * FROM alumnes WHERE clau_nom IN (?#)`, claves)).map(aAlumno));
    return this;
  }
  /** Asistencia de UN alumno en unas fechas, con sus sesiones (historial de la ficha). */
  async asistenciasDeAlumno(alumnoId: string, desde: string, hasta: string) {
    const rs = await filas(this.db, `SELECT a.* FROM assistencia a JOIN sessions s ON s.id = a.sessio_id WHERE a.alumne_id = ? AND s.data BETWEEN ? AND ?`, alumnoId, desde, hasta);
    this.poner('asistencias', rs.map(aAsistencia));
    await this.sesionesIds(rs.map(r => String(r.sessio_id)));
    return this;
  }
  /** Inscripciones vivas de la temporada que importan al cambiar el pack: las de pack y las de estas actividades. */
  async inscripcionesPack(actividadIds: string[]) {
    const t = this.temporada.id;
    const rs = actividadIds.length
      ? await filasEn(this.db, `SELECT * FROM inscripcions WHERE temporada_id = ? AND estat = 'Actiu' AND (pack = 1 OR activitat_id IN (?#))`, actividadIds, t)
      : await filas(this.db, `SELECT * FROM inscripcions WHERE temporada_id = ? AND estat = 'Actiu' AND pack = 1`, t);
    const ins = rs.map(aInscripcion);
    this.poner('inscripciones', ins);
    await this.alumnosIds(ins.map(i => i.alumnoId));
    return this;
  }
  async tarifas() {
    this.poner('tarifas', (await filas(this.db, `SELECT * FROM tarifes WHERE temporada_id = ?`, this.temporada.id)).map(aTarifa));
    return this;
  }
  /** Todo lo económico de unos alumnos en la temporada activa: socio, inscripciones vivas, cargos y pagos. */
  async familias(alumnoIds: string[]) {
    if (!alumnoIds.length) return this;
    const t = this.temporada.id;
    await this.alumnosIds(alumnoIds);
    this.poner('socios', (await filasEn(this.db, `SELECT * FROM socis WHERE temporada_id = ? AND alumne_id IN (?#)`, alumnoIds, t)).map(aSocio));
    this.poner('inscripciones', (await filasEn(this.db, `SELECT * FROM inscripcions WHERE temporada_id = ? AND estat <> 'Anullada' AND alumne_id IN (?#)`, alumnoIds, t)).map(aInscripcion));
    this.poner('conceptos', (await filasEn(this.db, `SELECT * FROM conceptes WHERE temporada_id = ? AND alumne_id IN (?#)`, alumnoIds, t)).map(aConcepto));
    this.poner('cobros', (await filasEn(this.db, `SELECT k.* FROM cobraments k JOIN conceptes c ON c.id = k.concepte_id WHERE c.temporada_id = ? AND k.alumne_id IN (?#)`, alumnoIds, t)).map(aCobro));
    return this;
  }
  /** Cargos y pagos de toda la temporada activa (listados de deuda, informes y CSV). */
  async finanzasTemporada() {
    const t = this.temporada.id;
    const cs = (await filas(this.db, `SELECT * FROM conceptes WHERE temporada_id = ?`, t)).map(aConcepto);
    this.poner('conceptos', cs);
    this.poner('cobros', (await filas(this.db, `SELECT k.* FROM cobraments k JOIN conceptes c ON c.id = k.concepte_id WHERE c.temporada_id = ?`, t)).map(aCobro));
    this.poner('socios', (await filas(this.db, `SELECT * FROM socis WHERE temporada_id = ?`, t)).map(aSocio));
    await this.alumnosIds(cs.map(c => c.alumnoId));
    return this;
  }
  async conceptosIds(ids: string[]) {
    const cs = (await filasEn(this.db, `SELECT * FROM conceptes WHERE id IN (?#)`, ids)).map(aConcepto);
    this.poner('conceptos', cs);
    this.poner('cobros', (await filasEn(this.db, `SELECT * FROM cobraments WHERE concepte_id IN (?#)`, ids)).map(aCobro));
    await this.alumnosIds(cs.map(c => c.alumnoId));
    return cs;
  }
  async cobrosIds(ids: string[]) {
    const cb = (await filasEn(this.db, `SELECT * FROM cobraments WHERE id IN (?#)`, ids)).map(aCobro);
    if (cb.length) await this.conceptosIds(cb.map(c => c.conceptoId));
    return cb;
  }
  /**
   * Lo que necesita «Aplicar eth prètz nau»: inscripciones activas de esas actividades (y las de
   * pack, si se pide) con sus cargos y pagos; con `cuota`, los socios de la temporada y sus cuotas.
   */
  async paraNuevoPrecio(actividadIds: string[], op: { pack: boolean; cuota: boolean }) {
    const t = this.temporada.id;
    const rs = [
      ...(actividadIds.length ? await filasEn(this.db, `SELECT * FROM inscripcions WHERE temporada_id = ? AND estat = 'Actiu' AND activitat_id IN (?#)`, actividadIds, t) : []),
      ...(op.pack ? await filas(this.db, `SELECT * FROM inscripcions WHERE temporada_id = ? AND estat = 'Actiu' AND pack = 1`, t) : []),
    ];
    const ins = rs.map(aInscripcion);
    this.poner('inscripciones', ins);
    const ids = (await filasEn(this.db, `SELECT id FROM conceptes WHERE inscripcio_id IN (?#)`, ins.map(i => i.id))).map(x => String(x.id));
    if (op.cuota) {
      this.poner('socios', (await filas(this.db, `SELECT * FROM socis WHERE temporada_id = ? AND soci = 1`, t)).map(aSocio));
      ids.push(...(await filas(this.db, `SELECT id FROM conceptes WHERE temporada_id = ? AND tipus = 'quota'`, t)).map(x => String(x.id)));
    }
    if (ids.length) await this.conceptosIds(ids);
    await this.alumnosIds(ins.map(i => i.alumnoId));
    return this;
  }
  async inscripcionId(id: string) {
    const r = await fila(this.db, `SELECT * FROM inscripcions WHERE id = ? AND estat <> 'Anullada'`, id);
    if (!r) return null;
    const ins = aInscripcion(r);
    this.poner('inscripciones', [ins]);
    const cs = (await filas(this.db, `SELECT id FROM conceptes WHERE inscripcio_id = ?`, id)).map(x => String(x.id));
    if (cs.length) await this.conceptosIds(cs);
    await this.alumnosIds([ins.alumnoId]);
    return ins;
  }
}
