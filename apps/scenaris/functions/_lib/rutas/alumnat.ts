import { registrarEleccion, turnosAbiertosAlumno, vistaAlumno } from '@garona/reglas-escenarios';
import { entrarAlumno, MENSAJE_WEB_BARRADA, salirAlumno, webAlumnatOberta } from '../acceso';
import { Carga } from '../carga';
import type { Ruta } from '../comun';
import { ejecutar } from '../guardar';
import { ErrorApi, json, noTrobat, texto, type Cuerpo } from '../http';
import type { Ctx } from '../tipos';

/*
 * Web del alumnado (4au–6au). Solo existe mientras la dirección tiene un turno abierto: con la web
 * cerrada no se muestra ningún dato del alumno, ni con sesión. Datos mínimos (ADR 0004): nombre de
 * pila e inicial, clase, escenarios del turno con plazas de su clase y su propio recorrido.
 */

const barrada = () => new ErrorApi(403, 'web_barrada', MENSAJE_WEB_BARRADA);

async function cargar(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  const a = c.s.alumnos.find(x => x.id === ctx.alumno!.id);
  if (!a) throw noTrobat('Alumne non trobat.');
  const turnos = turnosAbiertosAlumno(c.s, a.id);
  for (const t of turnos) await c.paraEleccion(a.id, t.trimestreId, t.numero);
  await c.elecciones(`e.alumne_id = ?`, a.id);
  return { c, a, turnos };
}

/** GET /api/alumnat/jo */
async function jo(ctx: Ctx) {
  if (!await webAlumnatOberta(ctx)) return json({ obert: false });
  const { c, a } = await cargar(ctx);
  return json(vistaAlumno(c.s, a.id));
}

/** POST /api/alumnat/trigar {tornId, escenariId}: el alumno elige (sin plazas excepcionales ni correcciones). */
async function trigar(ctx: Ctx, b: Cuerpo) {
  const tornId = texto(b, 'tornId', { max: 80 });
  const escenarioId = texto(b, 'escenariId', { max: 80 });
  if (!await webAlumnatOberta(ctx)) throw barrada();
  const { c, a, turnos } = await cargar(ctx);
  const t = turnos.find(x => x.id === tornId);
  if (!t) throw new ErrorApi(422, 'regla', 'Aguest torn non ei dubèrt.');
  await ejecutar(ctx, c.s, registrarEleccion(c.s, { alumnoId: a.id, escenarioId, trimestreId: t.trimestreId, turno: t.numero },
    { id: a.id, nombre: a.nombre, rol: 'alumne' }, ctx.instante), { id: null, nombre: a.nombre });
  return json({ ok: true });
}

export const RUTAS_ALUMNAT: Ruta[] = [
  { m: 'GET', p: '/api/alumnat/web', a: 'publico', f: async ctx => json({ obert: await webAlumnatOberta(ctx), sessio: !!ctx.alumno }) },
  { m: 'POST', p: '/api/alumnat/entrar', a: 'publico', f: entrarAlumno, max: 300 },
  { m: 'POST', p: '/api/alumnat/sortir', a: 'publico', f: ctx => salirAlumno(ctx), max: 100 },
  { m: 'GET', p: '/api/alumnat/jo', a: 'alumne', f: jo },
  { m: 'POST', p: '/api/alumnat/trigar', a: 'alumne', f: trigar, max: 300 },
];
