import type { Ahora, Credencial, EstadoAee, Inscripcion } from '@garona/reglas-aee';
import type { Carga } from './carga';
import type { Usuario } from './tipos';

/*
 * «Instantánea» de una pantalla: el estado PARCIAL que el servidor ha cargado para responder
 * (siempre con consultas filtradas) en la misma forma que usan las reglas. La interfaz pinta
 * con las mismas funciones del paquete que la demo, sin descargar tablas enteras.
 *
 * - Nunca lleva credenciales reales, hashes, IBAN cifrado ni registro.
 * - A quien no es de la administración, LISTA BLANCA por rol (M2): solo lo que piden sus pantallas
 *   («Ara», «Eth mèn mes», pasar lista):
 *   · monitores: de los demás, solo nombre y rol (sin usuario, tarifa ni máscara del IBAN); de sí mismo, su tarifa;
 *   · inscripciones: solo {id, temporada, alumno, actividad, inicio, fin, estado} (sin importe, exención,
 *     motivo ni frecuencia);
 *   · sustituciones temporales: solo aquellas en que es titular o sustituto; tarifa y observaciones solo
 *     si es el sustituto (es su pago); asignaciones: las suyas y las de las plazas que cubre;
 *   · actividades: la tarifa solo de las que imparte, cubre o tiene asignadas;
 *   · sesiones, asistencia y pruebas: solo de sus sesiones; liquidaciones y ajustes: solo los suyos;
 *   · nada de cargos, pagos, socios ni tarifas familiares.
 * - `versions`: `versio` de cada sesión (`s:<id>`) y liquidación (`l:<monitor>|<mes>`) cargadas,
 *   que la interfaz devuelve al editar (conflicto → 409 en lugar de pisar el cambio de otro).
 */
export interface Instantanea {
  estat: Omit<EstadoAee, 'generarId'>;
  versions: Record<string, number>;
  /** Hora de negocio del servidor (Europe/Madrid): la interfaz no usa el reloj del dispositivo. */
  ahora: Ahora;
}

/** Campos de una inscripción que ve un monitor (la lista de su clase). */
const CAMPOS_INSCRIPCION_MONITOR = ['id', 'temporadaId', 'alumnoId', 'actividadId', 'inicio', 'fin', 'estado'] as const;

/**
 * Estado que puede ver `u` (la administración, todo lo cargado; los demás, la lista blanca de arriba).
 * Las rutas de monitor calculan con ESTE estado lo que devuelven aparte de la instantánea.
 */
export function estadoVisible(s: EstadoAee, u: Usuario): EstadoAee {
  if (u.admin) return s;
  const subs = s.substituciones
    .filter(t => t.titularId === u.id || t.substitutoId === u.id)
    .map(t => (t.substitutoId === u.id ? t : { ...t, tarifaHora: null, observaciones: '' }));
  const plazas = new Set(subs.map(t => `${t.actividadId}|${t.plaza}`));
  const asignaciones = s.asignaciones.filter(a => a.monitorId === u.id || plazas.has(`${a.actividadId}|${a.plaza}`));
  const sesiones = s.sesiones.filter(x => x.monitorId === u.id || x.titularId === u.id);
  const ids = new Set(sesiones.map(x => x.id));
  const suyas = new Set([...asignaciones.filter(a => a.monitorId === u.id).map(a => a.actividadId), ...subs.map(t => t.actividadId),
    ...sesiones.filter(x => x.monitorId === u.id).map(x => x.actividadId)]);
  return {
    ...s,
    monitores: s.monitores.map(m => (m.id === u.id ? { ...m, iban: '' } : { ...m, usuario: '', iban: '', tarifaHora: null })),
    actividades: s.actividades.map(a => (suyas.has(a.id) ? a : { ...a, tarifa: null })),
    asignaciones, substituciones: subs, sesiones,
    asistencias: s.asistencias.filter(a => ids.has(a.sesionId)),
    pruebas: s.pruebas.filter(p => ids.has(p.sesionId)),
    liquidaciones: s.liquidaciones.filter(l => l.monitorId === u.id),
    ajustes: s.ajustes.filter(a => a.monitorId === u.id),
    inscripciones: s.inscripciones.map(i => Object.fromEntries(CAMPOS_INSCRIPCION_MONITOR.map(k => [k, i[k]])) as unknown as Inscripcion),
    conceptos: [], cobros: [], socios: [], tarifas: [],
    registro: [], credenciales: [], intentosUsuarios: undefined,
  };
}

export function instantanea(c: Carga, u: Usuario, op: { credenciales?: Credencial[] } = {}): Instantanea {
  const { generarId: _g, intentosUsuarios: _i, ...resto } = estadoVisible(c.estado(), u);
  const sesiones = new Set(resto.sesiones.map(x => x.id));
  const visible = (k: string) => u.admin || (k.startsWith('l:') ? k.startsWith(`l:${u.id}|`) : sesiones.has(k.slice(2)));
  return {
    estat: { ...resto, registro: [], credenciales: u.admin ? op.credenciales ?? [] : [], secuencia: 0 },
    versions: Object.fromEntries([...c.versiones].filter(([k]) => visible(k))),
    ahora: c.ctx.ahora,
  };
}
