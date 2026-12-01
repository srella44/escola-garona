import type { Cuerpo } from './http';
import type { Ctx, Env, Usuario } from './tipos';

export type Manejador = (ctx: Ctx, b: Cuerpo) => Promise<Response> | Response;
/**
 * Quién puede llamar: cualquiera, un docente con sesión, la dirección (rol direccio o admin), la
 * administración (cuentas) o un alumno con sesión de la web de elección.
 */
export type Acceso = 'publico' | 'docent' | 'direccio' | 'admin' | 'alumne';
export interface Ruta {
  m: 'GET' | 'POST'; p: string; a: Acceso; f: Manejador;
  /** Ruta que solo existe con cierta configuración (si devuelve false, 404 como cualquier adreça inexistente). */
  activa?: (env: Env) => boolean;
  /** Tamaño máximo del cuerpo JSON en caracteres (por defecto 100 000). */
  max?: number;
}

export const quien = (u: Usuario) => ({ id: u.id, nombre: u.nombre });
