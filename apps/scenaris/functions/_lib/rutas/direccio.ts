import {
  alternarTurnoAlumnado, anotar, ESTADOS_TURNO, fijarEstadoTurno, cerrarTrimestre, crearTurno, enlazarPendientes, fijarModoMedia,
} from '@garona/reglas-escenarios';
import { alumneActiu, Carga } from '../carga';
import { quien, type Ruta } from '../comun';
import { ejecutar } from '../guardar';
import { booleano, json, texto, uno, type Cuerpo } from '../http';
import { docenteDe, type Ctx } from '../tipos';

/*
 * Dirección: web del alumnado (abrir y cerrar cada turno; solo la administración), turnos nuevos, regla de
 * la media y cierre de trimestre. El enlace elección → evaluación ya no tiene interruptor (ver repararEnlaces).
 */

const yo = (ctx: Ctx) => docenteDe(ctx.usuario!);

/** POST /api/direccio/torns/:id/alumnat {obert} */
async function webAlumnat(ctx: Ctx, b: Cuerpo) {
  const obert = booleano(b, 'obert');
  const c = await Carga.abrir(ctx);
  await ejecutar(ctx, c.s, alternarTurnoAlumnado(c.s, yo(ctx), ctx.params.id, obert, ctx.instante), quien(ctx.usuario!));
  return json({ ok: true });
}

/** POST /api/direccio/torns/:id/estat {estat: «Pròxim» | «Dubèrt» | «Acabat»} (solo la administración) */
async function estatTorn(ctx: Ctx, b: Cuerpo) {
  const estat = uno(b, 'estat', ESTADOS_TURNO);
  const c = await Carga.abrir(ctx);
  await ejecutar(ctx, c.s, fijarEstadoTurno(c.s, yo(ctx), ctx.params.id, estat, ctx.instante), quien(ctx.usuario!));
  return json({ ok: true });
}

/** POST /api/direccio/torns {trimestreId} */
async function nouTorn(ctx: Ctx, b: Cuerpo) {
  const c = await Carga.abrir(ctx);
  const r = await ejecutar(ctx, c.s, crearTurno(c.s, yo(ctx), texto(b, 'trimestreId', { max: 80 }), ctx.uuid(), ctx.instante), quien(ctx.usuario!));
  return json({ ok: true, torn: r.turno });
}

/**
 * Enlace elección → evaluación, siempre activo y sin interruptor: cada elección crea su evaluación al guardarse
 * y, cuando aún no podía (escenario sin responsables, sin rúbrica…), esta reparación silenciosa la crea en cuanto
 * se puede. Corre al cargar el estado (GET /api/estat, tras cada escritura de la interfaz). Si no hay elecciones
 * pendientes, cuesta una consulta. Es idempotente: dos cargas a la vez no duplican nada (id determinista; la
 * segunda falla en la clave y se ignora).
 */
export async function repararEnlaces(ctx: Ctx): Promise<number> {
  const hay = await ctx.db.prepare(`SELECT 1 FROM eleccions WHERE estat = 'Enregistrada' AND escenari_id IS NOT NULL AND ${alumneActiu('alumne_id')} LIMIT 1`).first();
  if (!hay) return 0;
  try {
    const c = await Carga.abrir(ctx);
    const curso = c.s.curso.id;
    await c.elecciones(`e.estat = 'Enregistrada' AND t.curs_id = ?`, curso);
    const pend = c.s.elecciones; // solo del alumnado activo: a uno de baja no se le crea evaluación
    if (!pend.length) return 0;
    await c.participaciones(`p.trimestre_id IN (SELECT id FROM trimestres WHERE curs_id = ?) AND p.alumne_id IN (SELECT alumne_id FROM eleccions WHERE estat = 'Enregistrada')`, curso);
    await c.textos([...new Set(pend.map(e => e.alumnoId))]);
    const r = enlazarPendientes(c.s);
    const n = pend.length - r.pendientes.length;
    if (!n) return 0;
    const estado = anotar(r.estado, 'Scenaris', 'Enlaç automatic', `${n} ${n === 1 ? 'avaloracion creada' : 'avaloracions creades'}`, ctx.instante);
    await ejecutar(ctx, c.s, { ok: true, estado }, { id: null, nombre: 'Scenaris' });
    return n;
  } catch {
    return 0; // Otra carga lo ha hecho a la vez, o aún no se puede: se reintenta en la próxima.
  }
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
  { m: 'POST', p: '/api/direccio/torns/:id/alumnat', a: 'admin', f: webAlumnat, max: 200 },
  { m: 'POST', p: '/api/direccio/torns/:id/estat', a: 'admin', f: estatTorn, max: 200 },
  { m: 'POST', p: '/api/direccio/torns', a: 'direccio', f: nouTorn, max: 500 },
  { m: 'POST', p: '/api/direccio/mitjana', a: 'direccio', f: mitjana, max: 200 },
  { m: 'POST', p: '/api/direccio/trimestres/:id', a: 'direccio', f: trimestreBarrat, max: 200 },
];
