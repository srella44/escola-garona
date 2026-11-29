import { PACK_ID, SOCIO_ID } from './textos';
import type { Actividad, Alumno, EstadoAee, Monitor, Resultado, Rol } from './tipos';

/* Piezas comunes de las reglas: resultado, registro de cambios, ids y búsquedas. */

export const bien = (estado: EstadoAee, aviso?: string): Resultado => ({ ok: true, estado, aviso });
export const fallo = (mensaje: string): Resultado => ({ ok: false, mensaje });
export const SOLO_ADMIN = 'Sonque era administracion dera AEE pòt hèr aquerò.';

/** Añade una entrada al registro (más reciente primero). Sin sellar: ver `sellarRegistro`. */
export function anotar(s: EstadoAee, quien: string, accion: string, detalle: string): EstadoAee {
  return { ...s, registro: [{ at: '', quien, accion, detalle }, ...s.registro] };
}
/** Pone el instante a las entradas del registro aún sin sellar. Devuelve el mismo estado si no hay ninguna. */
export function sellarRegistro(s: EstadoAee, instante: string): EstadoAee {
  if (!s.registro.some(r => !r.at)) return s;
  return { ...s, registro: s.registro.map(r => (r.at ? r : { ...r, at: instante })) };
}
/**
 * Id nuevo. Con `s.generarId` (el servidor inyecta uuid) se usa ese generador y el
 * contador no cambia; sin él (demo y pruebas), id determinista a partir del contador.
 */
export function sig(s: EstadoAee, prefijo: string): [EstadoAee, string] {
  if (s.generarId) return [s, s.generarId(prefijo)];
  const n = s.secuencia + 1;
  return [{ ...s, secuencia: n }, `${prefijo}-${n}`];
}

export const actividad = (s: EstadoAee, id: string): Actividad | undefined => s.actividades.find(a => a.id === id);
export const monitor = (s: EstadoAee, id: string): Monitor | undefined => s.monitores.find(m => m.id === id);
export const alumno = (s: EstadoAee, id: string): Alumno | undefined => s.alumnos.find(a => a.id === id);
export const nombreMonitor = (s: EstadoAee, id: string | null) => (id ? monitor(s, id)?.nombre ?? '—' : '—');
export function nombreActividad(s: EstadoAee, id: string) {
  if (id === PACK_ID) return s.temporada.config.etiquetaPack;
  if (id === SOCIO_ID) return 'Quòta de sòci';
  return actividad(s, id)?.nombre ?? '—';
}
export const esMonitorQueImparte = (m: Monitor) => m.rol !== 'Administrador AEE';
export const esAdminRol = (r: Rol) => r !== 'Monitor';
