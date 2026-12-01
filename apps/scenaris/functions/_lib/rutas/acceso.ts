import { activar, arrencada, arrencadaActiva, cambiarPinRuta, entrar, jo, perfil, sortir } from '../acceso';
import { json } from '../http';
import type { Ruta } from '../comun';

export const RUTAS_ACCESO: Ruta[] = [
  { m: 'POST', p: '/api/acceso/entrar', a: 'publico', f: entrar },
  { m: 'POST', p: '/api/acceso/activar', a: 'publico', f: activar },
  { m: 'POST', p: '/api/acceso/sortir', a: 'publico', f: ctx => sortir(ctx) },
  { m: 'GET', p: '/api/acceso/jo', a: 'docent', f: jo },
  // Al abrir la app: ¿hay sesión? (200 con null en lugar de 401, sin error en la consola del navegador).
  { m: 'GET', p: '/api/acceso/sessio', a: 'publico', f: ctx => json({ usuari: ctx.usuario ? perfil(ctx.usuario.id, ctx.usuario.nombre, ctx.usuario.usuario, ctx.usuario.rol) : null }) },
  { m: 'POST', p: '/api/acceso/pin', a: 'docent', f: cambiarPinRuta },
  // Solo existe mientras el secreto ARRENCADA_CLAU está puesto (primeras cuentas de administración; docs/despliegue-scenaris.md).
  { m: 'POST', p: '/api/acceso/arrencada', a: 'publico', f: arrencada, activa: arrencadaActiva },
];
