import type { Actor, Ahora, Rol } from '@garona/reglas-aee';

/** Enlaces y secretos del proyecto de Pages (wrangler.toml y `wrangler pages secret put`). */
export interface Env {
  AEE: D1Database;
  /** 32 bytes en base64: clave AES-GCM 256 de los IBAN. */
  IBAN_CLAU: string;
  /** Secreto («pebre») que se mezcla con el PIN y el código antes de PBKDF2: sin él, una copia de D1 no basta para probar PIN. */
  PIN_PEBRE: string;
  /** Secreto del HMAC de las IP (intents_ip no guarda la IP en claro). */
  IP_CLAU: string;
  /**
   * Secreto de un solo uso para `POST /api/acceso/arrencada` (primeras cuentas de administración).
   * Sin él (o con menos de 32 caracteres) la ruta no existe (404). Se borra justo después de usarla.
   */
  ARRENCADA_CLAU?: string;
  /** Estáticos del despliegue (Pages): de aquí se lee /version.json, la versión desplegada (ADR 0011). */
  ASSETS?: Fetcher;
  /** Orígenes permitidos además del de la propia petición (separados por comas), p. ej. el de `wrangler pages dev`. */
  ORIGENS?: string;
}

/** Usuario de la petición (sesión válida). */
export interface Usuario {
  id: string;
  nombre: string;
  usuario: string;
  rol: Rol;
  /** Rol de administración (Administrador AEE o Administrador AEE + Monitor). */
  admin: boolean;
  /** Imparte clases (Monitor o Administrador AEE + Monitor). */
  imparte: boolean;
  sesionAuthId: string;
}

/** Dependencias inyectables (las pruebas fijan el reloj y los ids). */
export interface Opciones {
  reloj?: () => Date;
  uuid?: () => string;
  /** Número aleatorio en [0, 1) (purgas oportunistas); las pruebas lo fijan. */
  azar?: () => number;
}

export interface Ctx {
  req: Request;
  env: Env;
  db: D1Database;
  url: URL;
  /** Instante ISO UTC de la petición. */
  instante: string;
  /** Hora de negocio (Europe/Madrid). */
  ahora: Ahora;
  uuid: () => string;
  azar: () => number;
  usuario: Usuario | null;
  params: Record<string, string>;
}

export const actorDe = (u: Usuario, admin = u.admin): Actor => ({ id: u.id, nombre: u.nombre, admin });
