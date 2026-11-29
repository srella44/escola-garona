import type { Actor } from '@garona/reglas-aee';
import { ADMIN as ADMIN_SEMILLA } from '@garona/reglas-aee/semilla';

/*
 * La semilla ficticia vive en `@garona/reglas-aee/semilla` (la comparten la demo y
 * las pruebas del paquete). Aquí solo queda lo propio de la demo: la consola
 * actúa en nombre de la persona administradora que ha entrado.
 */
export { AHORA_DEMO, CODIGO_DEMO, PIN_DEMO, estadoInicial } from '@garona/reglas-aee/semilla';

export const ADMIN: Actor = { ...ADMIN_SEMILLA };
/** En la demo, la consola actúa en nombre de la persona administradora que ha entrado (para el registro de cambios). */
export function fijarAdministrador(id: string, nombre: string) { Object.assign(ADMIN, { id, nombre }); }
