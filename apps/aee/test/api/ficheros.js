// Lectura de ficheros del repositorio para las pruebas (en JS para no depender de los tipos de Node, como d1-sqlite.js).
import { readFileSync } from 'node:fs';

/** Texto de un fichero, con la ruta relativa a apps/aee (p. ej. 'wrangler.toml', '../../migrations/aee/0006_seguretat.sql'). */
export const leerFichero = ruta => readFileSync(new URL(`../../${ruta}`, import.meta.url), 'utf8');
