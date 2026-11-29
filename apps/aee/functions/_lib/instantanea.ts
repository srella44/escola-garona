import type { Ahora, Credencial, EstadoAee } from '@garona/reglas-aee';
import type { Carga } from './carga';
import type { Usuario } from './tipos';

/*
 * «Instantánea» de una pantalla: el estado PARCIAL que el servidor ha cargado para responder
 * (siempre con consultas filtradas) en la misma forma que usan las reglas. La interfaz pinta
 * con las mismas funciones del paquete que la demo, sin descargar tablas enteras.
 *
 * - Nunca lleva credenciales reales, hashes, IBAN cifrado ni registro.
 * - A quien no es de la administración: de los demás monitores, solo nombre y rol (sin usuario,
 *   tarifa ni máscara del IBAN); de sí mismo, su tarifa (para calcular lo que cobra).
 * - `versions`: `versio` de cada sesión (`s:<id>`) y liquidación (`l:<monitor>|<mes>`) cargadas,
 *   que la interfaz devuelve al editar (conflicto → 409 en lugar de pisar el cambio de otro).
 */
export interface Instantanea {
  estat: Omit<EstadoAee, 'generarId'>;
  versions: Record<string, number>;
  /** Hora de negocio del servidor (Europe/Madrid): la interfaz no usa el reloj del dispositivo. */
  ahora: Ahora;
}

export function instantanea(c: Carga, u: Usuario, op: { credenciales?: Credencial[] } = {}): Instantanea {
  const s = c.estado();
  const monitores = u.admin ? s.monitores
    : s.monitores.map(m => (m.id === u.id ? { ...m, iban: '' } : { ...m, usuario: '', iban: '', tarifaHora: null }));
  const { generarId: _g, ...resto } = s;
  return {
    estat: { ...resto, monitores, registro: [], credenciales: u.admin ? op.credenciales ?? [] : [], secuencia: 0 },
    versions: Object.fromEntries(c.versiones),
    ahora: c.ctx.ahora,
  };
}
