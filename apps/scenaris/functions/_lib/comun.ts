import type { Excepcion } from '@garona/reglas-escenarios';
import { booleano, texto, type Cuerpo } from './http';
import type { Ctx, Env, Usuario } from './tipos';

export type Manejador = (ctx: Ctx, b: Cuerpo) => Promise<Response> | Response;
/**
 * Quién puede llamar: cualquiera, un docente con sesión, la dirección (rol direccio o admin), la
 * administración (cuentas), un alumno con sesión de la web de elección o cualquiera de los dos (`sesion`:
 * las carátulas, que se ven en las dos webs).
 */
export type Acceso = 'publico' | 'docent' | 'direccio' | 'admin' | 'alumne' | 'sesion';
export interface Ruta {
  m: 'GET' | 'POST'; p: string; a: Acceso; f: Manejador;
  /** Ruta que solo existe con cierta configuración (si devuelve false, 404 como cualquier adreça inexistente). */
  activa?: (env: Env) => boolean;
  /** Tamaño máximo del cuerpo JSON en caracteres (por defecto 100 000). */
  max?: number;
}

export const quien = (u: Usuario) => ({ id: u.id, nombre: u.nombre });

/**
 * Dirección y administración: excepción confirmada en la interfaz («excepcio: true»), con su motivo cuando la regla
 * lo pide («motiuExcepcio»). Sin ella, lo que un docente no podría hacer se rechaza (reglas del paquete).
 */
export const excepcio = (b: Cuerpo): Excepcion | undefined =>
  (booleano(b, 'excepcio', false) ? { motivo: texto(b, 'motiuExcepcio', { max: 500, opcional: true }) || undefined } : undefined);
