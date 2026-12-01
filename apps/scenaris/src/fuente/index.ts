import { crearFuenteApi } from './api';
import { crearFuenteDemo } from './demo';
import type { Fuente } from './tipos';

/**
 * Fuente según el build: `vite build --mode demo` → datos ficticios en memoria (un solo HTML);
 * build normal → la API. `import.meta.env.MODE` es una constante: el build descarta la otra rama
 * (la semilla ficticia no entra en el build de producción).
 */
export const fuente: Fuente = import.meta.env.MODE === 'demo' ? crearFuenteDemo() : crearFuenteApi();
export const esDemo = import.meta.env.MODE === 'demo';
