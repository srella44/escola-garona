import type { Docente, RolDocente } from '@garona/reglas-escenarios';

/** Enlaces y secretos del proyecto de Pages (wrangler.toml y `wrangler pages secret put`). */
export interface Env {
  ESCOLA: D1Database;
  /** Secreto («pebre») que se mezcla con el PIN y el código antes de PBKDF2: sin él, una copia de D1 no basta para probar PIN. */
  PIN_PEBRE: string;
  /** Secreto del HMAC de las IP y de los usuarios en los contadores de intentos (nunca en claro). */
  IP_CLAU: string;
  /** Secreto de un solo uso para `POST /api/acceso/arrencada` (primeras cuentas de administración). Sin él, la ruta no existe. */
  ARRENCADA_CLAU?: string;
  /** Estáticos del despliegue (Pages): de aquí se lee /version.json, la versión desplegada (ADR 0011). */
  ASSETS?: Fetcher;
  /** Orígenes permitidos además del de la propia petición (separados por comas), p. ej. el de `wrangler pages dev`. */
  ORIGENS?: string;
  /** Docentes (ids, separados por comas) que pueden usar el enlace con Tutoria (ADR 0022). Sin la variable, nadie. */
  TUTORIA_ENLLAC?: string;
}

/** Docente de la petición (sesión válida). */
export interface Usuario {
  id: string;
  nombre: string;
  usuario: string;
  rol: RolDocente;
  sesionAuthId: string;
}

/** Alumno de la petición (sesión de la web del alumnado). */
export interface AlumnoSesion { id: string; sesionId: string }

/** Dependencias inyectables (las pruebas fijan el reloj, los ids y el azar). */
export interface Opciones {
  reloj?: () => Date;
  uuid?: () => string;
  azar?: () => number;
}

export interface Ctx {
  req: Request;
  env: Env;
  db: D1Database;
  url: URL;
  /** Instante ISO UTC de la petición. */
  instante: string;
  uuid: () => string;
  azar: () => number;
  usuario: Usuario | null;
  alumno: AlumnoSesion | null;
  params: Record<string, string>;
}

export const docenteDe = (u: Usuario): Docente => ({ id: u.id, nombre: u.nombre, rol: u.rol });
