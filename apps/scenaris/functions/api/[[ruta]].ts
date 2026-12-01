// API de Scenaris: todas las rutas /api/* pasan por el enrutador de functions/_lib/app.ts.
import { manejar } from '../_lib/app';
import type { Env } from '../_lib/tipos';

export const onRequest: PagesFunction<Env> = ({ request, env }) => manejar(request, env);
