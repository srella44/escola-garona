import type { EstadoAee, Resultado } from '@garona/reglas-aee';
import type { Carga } from './carga';
import { guardar, type OpcionesGuardar, type ResultadoGuardar } from './guardar';
import { regla, type Cuerpo } from './http';
import type { Ctx, Env, Usuario } from './tipos';

export type Manejador = (ctx: Ctx, b: Cuerpo) => Promise<Response> | Response;
/** Quién puede llamar: cualquiera, con sesión, quien imparte clases o la administración. */
export type Acceso = 'publico' | 'usuario' | 'monitor' | 'admin';
export interface Ruta {
  m: 'GET' | 'POST'; p: string; a: Acceso; f: Manejador;
  /** Ruta que solo existe con cierta configuración (si devuelve false, responde 404 como cualquier adreça inexistente). */
  activa?: (env: Env) => boolean;
  /** Tamaño máximo del cuerpo JSON en caracteres (por defecto 100 000). */
  max?: number;
}

export const quien = (u: Usuario) => ({ id: u.id, nombre: u.nombre });

type ResultadoRegla = Resultado | { ok: true; estado: EstadoAee; aviso?: string } | { ok: false; mensaje: string };

/**
 * Patrón de cada escritura: estado cargado → regla pura del paquete → si la regla
 * rechaza, 422 con su mensaje → si no, guardar los cambios en un solo lote.
 */
export async function ejecutar<T extends ResultadoRegla>(carga: Carga, fn: (s: EstadoAee) => T, op: OpcionesGuardar):
Promise<{ r: Extract<T, { ok: true }>; g: ResultadoGuardar; estado: EstadoAee }> {
  const antes = carga.estado();
  const r = fn(antes);
  if (!r.ok) throw regla(r.mensaje);
  const extra = op.despues ? [...(op.extra ?? []), ...op.despues(r.estado)] : op.extra;
  const g = await guardar(carga, antes, r.estado, { ...op, extra });
  return { r: r as Extract<T, { ok: true }>, g, estado: r.estado };
}

/** Nombres para pintar sin más consultas. */
export function nombres(s: EstadoAee) {
  return {
    activitats: Object.fromEntries(s.actividades.map(a => [a.id, a.nombre])),
    monitors: Object.fromEntries(s.monitores.map(m => [m.id, m.nombre])),
  };
}
