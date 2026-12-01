import { enmascararIban, PACK_ID, SOCIO_ID, claveAlumno } from '@garona/reglas-aee';
import type {
  Actividad, Ajuste, Alumno, Asignacion, Asistencia, Cobro, Concepto, EstadoAee, Horario, Inscripcion, Liquidacion, Monitor, NoLectivo, Prueba,
  Sesion, Socio, SubstitucionTemporal, Tarifa,
} from '@garona/reglas-aee';
import type { Carga } from './carga';
import { cifrarIban } from './cripto';
import { bit, type Fila } from './filas';
import { conflicte } from './http';

/*
 * Guardar = comparar el estado antes y después de una regla y escribir SOLO las filas
 * que cambian, todo en un único `db.batch` (D1 lo ejecuta como una transacción: o todo
 * o nada). Las entradas nuevas del registro de cambios (`at` vacío) se insertan en
 * `registre` con el actor; el instante lo pone la base.
 *
 * - Ids nuevos: uuid (las reglas reciben `generarId`); las sesiones generadas, cuyo id
 *   en las reglas es la clave, reciben un uuid al insertarse.
 * - Inscripción eliminada por una regla → `estat = 'Anullada'` (nunca se borra).
 * - Pack ⇄ `pack = 1`; cuota de socio ⇄ `tipus = 'quota'`.
 * - El servidor solo crea liquidaciones en Borrador o Enviada (la carga desde Zite es la excepción: modo «migracio»).
 * - Concurrencia: cada sesión o liquidación modificada lleva una guarda con su `versio`
 *   leída; si otro la cambió entre medias, el lote entero se anula (409).
 */

type Modo = 'normal' | 'generacio' | 'migracio';
interface Ctx { modo: Modo; uuid: () => string; instante: string; ibanes: Map<string, { cifrat: string; mascara: string }>; actorId: string | null; versiones: Map<string, number> }
type Borrado = 'borrar' | 'prohibido' | ((x: never) => Fila);

interface Desc<T> {
  tabla: string;
  lista: (s: EstadoAee) => T[];
  clave: (x: T) => string;
  fila: (x: T, c: Ctx) => Fila;
  donde: (x: T) => Fila;
  /** Valor de la columna id al insertar (si la tabla la tiene y el dominio no la trae). */
  idNuevo?: (x: T, c: Ctx) => string;
  borrar: Borrado;
  /** Clave en `Carga.versiones` (sesiones y liquidaciones): guarda optimista y versio + 1. */
  version?: (x: T) => string;
  alInsertar?: (x: T, c: Ctx) => void;
  insertarSiNoExiste?: boolean;
  extraUpdate?: string;
  /** Columnas que se pueden actualizar (por defecto todas las de `fila`). */
  actualizables?: string[];
}

const d = <T>(x: Desc<T>) => x as unknown as Desc<unknown>;
type HorarioDe = Horario & { actividadId: string };

const DESCS: Desc<unknown>[] = [
  d<Monitor>({
    // Solo la regla `eliminarMonitor` (sin ninguna historia) lo quita; la ruta borra antes su acceso.
    tabla: 'monitors', lista: s => s.monitores, clave: x => x.id, donde: x => ({ id: x.id }), borrar: 'borrar', idNuevo: x => x.id,
    fila: (x, c) => ({
      nom: x.nombre, usuari: x.usuario, rol: x.rol, actiu: bit(x.activo), tarifa_hora: x.tarifaHora,
      // IBAN nuevo o cambiado: cifrado, máscara, instante del cambio y aviso pendiente para el monitor (M3).
      ...(c.ibanes.has(x.id) ? { iban_cifrat: c.ibanes.get(x.id)!.cifrat, iban_mascara: c.ibanes.get(x.id)!.mascara, ...(c.modo === 'migracio' ? {} : { iban_canviat: c.instante, iban_avis: 1 }) } : {}),
    }),
  }),
  d<Actividad>({
    tabla: 'activitats', lista: s => s.actividades, clave: x => x.id, donde: x => ({ id: x.id }), borrar: 'prohibido', idNuevo: x => x.id,
    fila: x => ({ nom: x.nombre, grup: x.grupo, franja: x.franja, estat: x.estado, inici: x.inicio, fi: x.fin, tipus_tarifa: x.tipoTarifa, tarifa: x.tarifa, descripcio: x.descripcion ?? '' }),
  }),
  d<HorarioDe>({
    tabla: 'horaris', lista: s => s.actividades.flatMap(a => a.horarios.map(h => ({ ...h, actividadId: a.id }))), clave: x => `${x.actividadId}|${x.desde}`,
    donde: x => ({ activitat_id: x.actividadId, desde: x.desde }), borrar: 'borrar', idNuevo: (_x, c) => c.uuid(),
    fila: x => ({ activitat_id: x.actividadId, desde: x.desde, dies: JSON.stringify(x.dias), inici: x.inicio, fi: x.fin }),
  }),
  d<Asignacion>({
    tabla: 'assignacions', lista: s => s.asignaciones, clave: x => x.id, donde: x => ({ id: x.id }), borrar: 'borrar', idNuevo: x => x.id,
    fila: x => ({ activitat_id: x.actividadId, monitor_id: x.monitorId, placa: x.plaza, desde: x.desde, fins: x.hasta }),
  }),
  d<SubstitucionTemporal>({
    tabla: 'substitucions_temporals', lista: s => s.substituciones, clave: x => x.id, donde: x => ({ id: x.id }), borrar: 'borrar', idNuevo: x => x.id,
    fila: x => ({
      activitat_id: x.actividadId, placa: x.plaza, titular_id: x.titularId, substitut_id: x.substitutoId, desde: x.desde, fins: x.hasta,
      dies: JSON.stringify(x.dias), tarifa_hora: x.tarifaHora, observacions: x.observaciones,
    }),
  }),
  d<NoLectivo>({
    tabla: 'dies_non_lectius', lista: s => s.noLectivos, clave: x => x.fecha, donde: x => ({ data: x.fecha }), borrar: 'borrar',
    fila: x => ({ data: x.fecha, motiu: x.motivo }),
  }),
  d<Liquidacion>({
    tabla: 'liquidacions', lista: s => s.liquidaciones, clave: x => x.clave, donde: x => ({ monitor_id: x.monitorId, mes: x.mes }), borrar: 'prohibido',
    idNuevo: (_x, c) => c.uuid(), version: x => `l:${x.clave}`,
    alInsertar: (x, c) => {
      if (c.modo !== 'migracio' && !['Borrador', 'Enviada'].includes(x.estado)) throw conflicte('Ua liquidacion naua sonque pòt començar en estat «Borrolhon» o «Enviada».');
    },
    fila: x => ({
      monitor_id: x.monitorId, mes: x.mes, estat: x.estado, data_enviament: x.fechaEnvio, data_pagament: x.fechaPago,
      instantania: x.instantanea ? JSON.stringify(x.instantanea) : null, observacions: x.observaciones, correccions: JSON.stringify(x.correcciones),
    }),
  }),
  d<Ajuste>({
    tabla: 'ajustos', lista: s => s.ajustes, clave: x => x.id, donde: x => ({ id: x.id }), borrar: 'borrar', idNuevo: x => x.id,
    fila: (x, c) => ({ monitor_id: x.monitorId, mes: x.mes, motiu: x.motivo, import: x.importe, actor_id: c.actorId }),
  }),
  d<Sesion>({
    tabla: 'sessions', lista: s => s.sesiones, clave: x => x.id, donde: x => ({ id: x.id }), borrar: 'borrar', version: x => `s:${x.id}`,
    // Las generadas llevan la clave como id en las reglas: en D1, uuid.
    idNuevo: (x, c) => (x.id === x.clave && c.modo !== 'migracio' ? c.uuid() : x.id),
    insertarSiNoExiste: true, extraUpdate: `modificat = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
    fila: x => ({
      clau: x.clave, activitat_id: x.actividadId, data: x.fecha, placa: x.plaza, inici: x.inicio, fi: x.fin, minuts: x.minutos, titular_id: x.titularId,
      monitor_id: x.monitorId, tipus: x.tipo, substitucio: bit(x.substitucion), validacio: x.validacion, aprovacio: x.aprobacion,
      automatica: bit(x.automatica), manual: bit(x.manual), substitucio_temporal_id: x.susTemporalId, detall: x.detalle,
    }),
  }),
  d<Alumno>({
    tabla: 'alumnes', lista: s => s.alumnos, clave: x => x.id, donde: x => ({ id: x.id }), borrar: 'borrar', idNuevo: x => x.id,
    fila: x => ({ nom: x.nombre, classe: x.clase, nivell: x.nivel, estat: x.estado, archivat: bit(x.archivado), clau_nom: claveAlumno(x.nombre, x.clase) }),
  }),
  d<Socio>({
    tabla: 'socis', lista: s => s.socios, clave: x => x.clave, donde: x => ({ temporada_id: x.temporadaId, alumne_id: x.alumnoId }), borrar: 'prohibido',
    idNuevo: (_x, c) => c.uuid(),
    fila: x => ({ temporada_id: x.temporadaId, alumne_id: x.alumnoId, soci: bit(x.socio), import: x.importe, exempt: bit(x.exento), motiu: x.motivo }),
  }),
  d<Tarifa>({
    tabla: 'tarifes', lista: s => s.tarifas, clave: x => x.clave, donde: x => ({ temporada_id: x.temporadaId, activitat_id: x.actividadId, frequencia: x.frecuencia }),
    borrar: 'borrar', idNuevo: (_x, c) => c.uuid(),
    fila: x => ({ temporada_id: x.temporadaId, activitat_id: x.actividadId, frequencia: x.frecuencia, import: x.importe }),
  }),
  d<Inscripcion>({
    tabla: 'inscripcions', lista: s => s.inscripciones, clave: x => x.id, donde: x => ({ id: x.id }), idNuevo: x => x.id,
    borrar: (() => ({ estat: 'Anullada' })) as Borrado,
    fila: x => ({
      temporada_id: x.temporadaId, alumne_id: x.alumnoId, activitat_id: x.actividadId === PACK_ID ? null : x.actividadId, pack: bit(x.actividadId === PACK_ID),
      inici: x.inicio, fi: x.fin, estat: x.estado, frequencia: x.frecuencia, import: x.importe, exempt: bit(x.exento), motiu: x.motivo,
    }),
  }),
  d<Concepto>({
    tabla: 'conceptes', lista: s => s.conceptos, clave: x => x.id, donde: x => ({ id: x.id }), borrar: 'prohibido', idNuevo: x => x.id,
    fila: x => ({
      clau: x.clave, temporada_id: x.temporadaId, alumne_id: x.alumnoId,
      tipus: x.actividadId === SOCIO_ID ? 'quota' : x.actividadId === PACK_ID ? 'pack' : 'activitat',
      activitat_id: x.actividadId === SOCIO_ID || x.actividadId === PACK_ID ? null : x.actividadId, inscripcio_id: x.inscripcionId,
      periode: x.periodo, etiqueta: x.etiqueta, original: x.original, import: x.importe, exempt: bit(x.exento), saldat: bit(x.saldat), anullat: bit(x.anulado), motiu: x.motivo,
      saldat_motiu: x.motivoSaldat ?? '',
    }),
  }),
  d<Cobro>({
    tabla: 'cobraments', lista: s => s.cobros, clave: x => x.id, donde: x => ({ id: x.id }), borrar: 'prohibido', idNuevo: x => x.id,
    // Un pago solo se puede anular (trigger): al actualizar solo cambian anullat y motiu.
    actualizables: ['anullat', 'motiu'],
    fila: (x, c) => ({ clau: x.clave, concepte_id: x.conceptoId, alumne_id: x.alumnoId, data: x.fecha, metode: x.metodo, import: x.importe, anullat: bit(x.anulado), motiu: x.motivo, actor_id: c.actorId }),
  }),
  d<Asistencia>({
    tabla: 'assistencia', lista: s => s.asistencias, clave: x => x.clave, donde: x => ({ sessio_id: x.sesionId, alumne_id: x.alumnoId }), borrar: 'borrar',
    idNuevo: (_x, c) => c.uuid(), extraUpdate: `modificat = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
    fila: (x, c) => ({ sessio_id: x.sesionId, alumne_id: x.alumnoId, estat: x.estado, monitor_id: c.actorId }),
  }),
  d<Prueba>({
    tabla: 'proves', lista: s => s.pruebas, clave: x => x.id, donde: x => ({ id: x.id }), borrar: 'prohibido', idNuevo: x => x.id,
    fila: x => ({ sessio_id: x.sesionId, activitat_id: x.actividadId, alumne_id: x.alumnoId, data: x.fecha, monitor_id: x.monitorId, estat: x.estado, inscripcio_id: x.inscripcionId ?? null }),
  }),
];

const igual = (a: Fila, b: Fila) => JSON.stringify(a) === JSON.stringify(b);

export interface OpcionesGuardar {
  actor: { id: string | null; nombre: string };
  /** Entidad para las entradas de `registre` (p. ej. 'sessio', id). */
  entidad?: [string, string | null];
  modo?: Modo;
  /** Sentencias que van en el mismo lote, después de los cambios (revocar sesiones, parámetros…). */
  extra?: D1PreparedStatement[];
  /** Como `extra`, pero construidas con el estado que devuelve la regla (p. ej. el id de una fila nueva). */
  despues?: (estado: EstadoAee) => D1PreparedStatement[];
  /** Guardas al principio del lote (p. ej. versión de la lista). */
  guardas?: D1PreparedStatement[];
  /**
   * Idempotencia de altas: `clau_peticio` de la inscripción o el alumno nuevos (una sola alta), o
   * una por id de fila nueva (importación: `<peticio>:<fila>`).
   */
  clauPeticio?: string | Map<string, string>;
  /** Si la regla no anotó nada, entrada de registro por defecto. */
  accion?: string;
  detalle?: string;
}

export interface ResultadoGuardar { cambios: number; nuevasSesiones: string[] }

/** Guarda de versión: si la fila cambió desde que se leyó, `json('conflicte')` falla y el lote entero se anula. */
export const guardaVersion = (db: D1Database, tabla: 'sessions' | 'liquidacions', donde: Fila, versio: number) => {
  const w = Object.keys(donde).map(k => `${k} = ?`).join(' AND ');
  return db.prepare(`SELECT json(CASE WHEN versio = ? THEN '1' ELSE 'conflicte' END) FROM ${tabla} WHERE ${w}`).bind(versio, ...Object.values(donde));
};

export async function guardar(carga: Carga, antes: EstadoAee, despues: EstadoAee, op: OpcionesGuardar): Promise<ResultadoGuardar> {
  const db = carga.db;
  const modo = op.modo ?? 'normal';
  const ibanes = new Map<string, { cifrat: string; mascara: string }>();
  const previos = new Map(antes.monitores.map(m => [m.id, m.iban]));
  for (const m of despues.monitores) {
    if (m.iban && m.iban !== previos.get(m.id) && /^ES\d{22}$/.test(m.iban)) {
      ibanes.set(m.id, { cifrat: await cifrarIban(m.iban, carga.ctx.env.IBAN_CLAU, m.id), mascara: enmascararIban(m.iban) });
    }
  }
  const c: Ctx = { modo, uuid: carga.ctx.uuid, instante: carga.ctx.instante, ibanes, actorId: op.actor.id, versiones: carga.versiones };
  const cAntes: Ctx = { ...c, ibanes: new Map() };
  const guardas: D1PreparedStatement[] = [...(op.guardas ?? [])];
  const altas: D1PreparedStatement[] = [];
  const bajas: D1PreparedStatement[] = [];
  const nuevasSesiones: string[] = [];

  if (JSON.stringify(antes.temporada) !== JSON.stringify(despues.temporada)) {
    altas.push(db.prepare(`UPDATE temporades SET nom = ?, inici = ?, fi = ?, config = ? WHERE id = ?`)
      .bind(despues.temporada.nombre, despues.temporada.inicio, despues.temporada.fin, JSON.stringify(despues.temporada.config), despues.temporada.id));
  }

  // En una migración las liquidaciones ya cerradas van al final: si no, los triggers de mes cerrado rechazarían sus sesiones y ajustes.
  const descs = modo === 'migracio' ? [...DESCS.filter(x => x.tabla !== 'liquidacions'), ...DESCS.filter(x => x.tabla === 'liquidacions')] : DESCS;
  for (const desc of descs) {
    const previas = new Map(desc.lista(antes).map(x => [desc.clave(x), x]));
    const nuevas = new Map(desc.lista(despues).map(x => [desc.clave(x), x]));
    for (const [k, x] of nuevas) {
      const p = previas.get(k);
      const f = desc.fila(x, c);
      if (!p) {
        desc.alInsertar?.(x, c);
        const id = desc.idNuevo?.(x, c);
        if (desc.tabla === 'sessions' && id) nuevasSesiones.push(id);
        const cols: Fila = { ...(id !== undefined ? { id } : {}), ...f };
        if (desc.tabla === 'inscripcions' || desc.tabla === 'alumnes') {
          const cp = typeof op.clauPeticio === 'string' ? op.clauPeticio : op.clauPeticio?.get(String(id));
          if (cp) cols.clau_peticio = cp;
        }
        const ks = Object.keys(cols);
        altas.push(db.prepare(`INSERT INTO ${desc.tabla} (${ks.join(', ')}) VALUES (${ks.map(() => '?').join(', ')})${desc.insertarSiNoExiste ? ' ON CONFLICT DO NOTHING' : ''}`)
          .bind(...Object.values(cols)));
        continue;
      }
      // La fila anterior, sin los IBAN nuevos (si no, un cambio SOLO de IBAN parecería «sin cambios»).
      if (igual(desc.fila(p, cAntes), f)) continue;
      if (desc.actualizables) for (const k2 of Object.keys(f)) if (!desc.actualizables.includes(k2)) delete f[k2];
      const w = desc.donde(x);
      const ver = desc.version ? carga.versiones.get(desc.version(x)) : undefined;
      const sets = [...Object.keys(f).map(k2 => `${k2} = ?`), ...(desc.version ? ['versio = versio + 1'] : []), ...(desc.extraUpdate ? [desc.extraUpdate] : [])];
      let where = Object.keys(w).map(k2 => `${k2} = ?`).join(' AND ');
      const params = [...Object.values(f), ...Object.values(w)];
      if (desc.version && ver !== undefined) {
        if (modo === 'generacio') {
          // El generador nunca pisa una sesión que alguien tocó entre medias: si cambió, se salta.
          where += ' AND versio = ? AND manual = 0';
          params.push(ver);
        } else if (modo === 'normal') {
          guardas.push(guardaVersion(db, desc.tabla as 'sessions' | 'liquidacions', w, ver));
        }
      }
      altas.push(db.prepare(`UPDATE ${desc.tabla} SET ${sets.join(', ')} WHERE ${where}`).bind(...params));
    }
    for (const [k, x] of previas) {
      if (nuevas.has(k)) continue;
      if (desc.borrar === 'prohibido') throw new Error(`guardar: ${desc.tabla} non se pòt eliminar (${k})`);
      const w = desc.donde(x);
      const where = Object.keys(w).map(k2 => `${k2} = ?`).join(' AND ');
      if (desc.borrar === 'borrar') {
        bajas.unshift(db.prepare(`DELETE FROM ${desc.tabla} WHERE ${where}`).bind(...Object.values(w)));
      } else {
        const set = (desc.borrar as (y: unknown) => Fila)(x);
        altas.push(db.prepare(`UPDATE ${desc.tabla} SET ${Object.keys(set).map(k2 => `${k2} = ?`).join(', ')} WHERE ${where}`).bind(...Object.values(set), ...Object.values(w)));
      }
    }
  }

  const cambios = altas.length + bajas.length + (op.extra?.length ?? 0);
  if (!cambios) return { cambios: 0, nuevasSesiones };

  const entradas = despues.registro.filter(r => !r.at);
  const [entitat, entitatId] = op.entidad ?? [null, null];
  // Toda escritura deja rastro: si la regla no anotó nada, una entrada genérica con el actor.
  const registro = (entradas.length ? entradas.reverse() : [{ quien: op.actor.nombre, accion: op.accion ?? 'Cambi', detalle: op.detalle ?? '' }]).map(r =>
    db.prepare(`INSERT INTO registre (actor_id, actor_nom, accio, entitat, entitat_id, detall) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(op.actor.id, r.quien || op.actor.nombre, r.accion, entitat, entitatId, r.detalle));

  await db.batch([...guardas, ...altas, ...bajas, ...(op.extra ?? []), ...registro]);
  return { cambios, nuevasSesiones };
}

/** Entrada de registro sola (lecturas sensibles como «IBAN consultat» o exportaciones). */
export function anotacion(db: D1Database, actor: { id: string | null; nombre: string }, accio: string, detall: string, entidad: [string, string | null] = [null as unknown as string, null]) {
  return db.prepare(`INSERT INTO registre (actor_id, actor_nom, accio, entitat, entitat_id, detall) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(actor.id, actor.nombre, accio, entidad[0], entidad[1], detall);
}
