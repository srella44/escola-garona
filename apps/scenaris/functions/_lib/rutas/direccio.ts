import {
  alternarTurnoAlumnado, cerrarTrimestre, crearTurno, enlazarPendientes, escenario, fijarEnlace, fijarModoMedia, nombreAlumno, trimestre,
} from '@garona/reglas-escenarios';
import { Carga } from '../carga';
import { quien, type Ruta } from '../comun';
import { ejecutar } from '../guardar';
import { booleano, json, texto, uno, type Cuerpo } from '../http';
import { docenteDe, type Ctx } from '../tipos';

/*
 * Dirección: web del alumnado (abrir y cerrar cada turno; solo la dirección), turnos nuevos, enlace
 * elección → evaluación (y la lista de pendientes con su causa), regla de la media y cierre de trimestre.
 */

const yo = (ctx: Ctx) => docenteDe(ctx.usuario!);

/** POST /api/direccio/torns/:id/alumnat {obert} */
async function webAlumnat(ctx: Ctx, b: Cuerpo) {
  const obert = booleano(b, 'obert');
  const c = await Carga.abrir(ctx);
  await ejecutar(ctx, c.s, alternarTurnoAlumnado(c.s, yo(ctx), ctx.params.id, obert, ctx.instante), quien(ctx.usuario!));
  return json({ ok: true });
}

/** POST /api/direccio/torns {trimestreId} */
async function nouTorn(ctx: Ctx, b: Cuerpo) {
  const c = await Carga.abrir(ctx);
  const r = await ejecutar(ctx, c.s, crearTurno(c.s, yo(ctx), texto(b, 'trimestreId', { max: 80 }), ctx.uuid(), ctx.instante), quien(ctx.usuario!));
  return json({ ok: true, torn: r.turno });
}

/** Todo lo que necesita el enlace: elecciones pendientes del curso y lo de esos alumnos en esos trimestres. */
async function cargarPendientes(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  const curso = c.s.curso.id;
  await c.elecciones(`e.estat = 'Enregistrada' AND t.curs_id = ?`, curso);
  const pend = c.s.elecciones;
  await c.participaciones(`p.trimestre_id IN (SELECT id FROM trimestres WHERE curs_id = ?) AND p.alumne_id IN (SELECT alumne_id FROM eleccions WHERE estat = 'Enregistrada')`, curso);
  await c.textos([...new Set(pend.map(e => e.alumnoId))]);
  return c;
}

/** GET /api/direccio/enlac: elecciones pendientes de enlace con su causa («Comprovar enlaç»). */
async function verEnlace(ctx: Ctx) {
  const c = await cargarPendientes(ctx);
  const { pendientes } = enlazarPendientes(c.s);
  return json({
    actiu: c.s.config.enlace,
    pendents: pendientes.map(p => ({
      alumne: nombreAlumno(c.s, p.eleccion.alumnoId), escenari: escenario(c.s, p.eleccion.escenarioId)?.nombre ?? '—',
      trimestre: trimestre(c.s, p.eleccion.trimestreId)?.nombre ?? '', torn: p.eleccion.turno, motiu: p.motivo,
    })),
  });
}

/** POST /api/direccio/enlac {actiu}: al activarlo, crea las evaluaciones que se puedan. */
async function enlace(ctx: Ctx, b: Cuerpo) {
  const actiu = booleano(b, 'actiu');
  const c = await cargarPendientes(ctx);
  const r = await ejecutar(ctx, c.s, fijarEnlace(c.s, yo(ctx), actiu, ctx.instante), quien(ctx.usuario!));
  return json({ ok: true, pendents: r.pendientes });
}

/** POST /api/direccio/mitjana {mode} */
async function mitjana(ctx: Ctx, b: Cuerpo) {
  const c = await Carga.abrir(ctx);
  await ejecutar(ctx, c.s, fijarModoMedia(c.s, yo(ctx), uno(b, 'mode', ['medias', 'celdas'] as const), ctx.instante), quien(ctx.usuario!));
  return json({ ok: true });
}

/** POST /api/direccio/trimestres/:id {barrat} */
async function trimestreBarrat(ctx: Ctx, b: Cuerpo) {
  const c = await Carga.abrir(ctx);
  await ejecutar(ctx, c.s, cerrarTrimestre(c.s, yo(ctx), ctx.params.id, booleano(b, 'barrat'), ctx.instante), quien(ctx.usuario!));
  return json({ ok: true });
}

export const RUTAS_DIRECCIO: Ruta[] = [
  { m: 'POST', p: '/api/direccio/torns/:id/alumnat', a: 'direccio', f: webAlumnat, max: 200 },
  { m: 'POST', p: '/api/direccio/torns', a: 'direccio', f: nouTorn, max: 500 },
  { m: 'GET', p: '/api/direccio/enlac', a: 'direccio', f: verEnlace },
  { m: 'POST', p: '/api/direccio/enlac', a: 'direccio', f: enlace, max: 200 },
  { m: 'POST', p: '/api/direccio/mitjana', a: 'direccio', f: mitjana, max: 200 },
  { m: 'POST', p: '/api/direccio/trimestres/:id', a: 'direccio', f: trimestreBarrat, max: 200 },
];
