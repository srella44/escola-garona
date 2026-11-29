import { activar, entrar, jo, sortir } from '../acceso';
import type { Ruta } from '../comun';

export const RUTAS_ACCESO: Ruta[] = [
  { m: 'POST', p: '/api/acceso/entrar', a: 'publico', f: entrar },
  { m: 'POST', p: '/api/acceso/activar', a: 'publico', f: activar },
  { m: 'POST', p: '/api/acceso/sortir', a: 'publico', f: ctx => sortir(ctx) },
  { m: 'GET', p: '/api/acceso/jo', a: 'usuario', f: jo },
];
