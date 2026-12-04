import { ajustar, MAX_TEXTO, reabrirInforme, revisarInforme } from '@garona/reglas-escenarios';
import { Carga } from '../carga';
import { excepcio, quien, type Ruta } from '../comun';
import { ejecutar } from '../guardar';
import { booleano, invalid, json, texto, type Cuerpo } from '../http';
import { docenteDe, type Ctx } from '../tipos';

/* Informe trimestral: revisión y validación del tutor, reapertura (dirección) y ajustes finales. */

async function cargar(ctx: Ctx, b: Cuerpo) {
  const alumnoId = texto(b, 'alumneId', { max: 80 });
  const trimestreId = texto(b, 'trimestreId', { max: 80 });
  const c = await Carga.abrir(ctx);
  await c.paraAlumno(alumnoId, trimestreId);
  return { c, alumnoId, trimestreId, yo: { ...docenteDe(ctx.usuario!), excepcion: excepcio(b) } };
}

/** POST /api/informes/revisar {alumneId, trimestreId, texteFamilies?, validar} */
async function revisar(ctx: Ctx, b: Cuerpo) {
  const familias = typeof b.texteFamilies === 'string' ? texto(b, 'texteFamilies', { max: MAX_TEXTO }) : null;
  const validar = booleano(b, 'validar', false);
  const { c, alumnoId, trimestreId, yo } = await cargar(ctx, b);
  await ejecutar(ctx, c.s, revisarInforme(c.s, yo, alumnoId, trimestreId, familias, validar, ctx.instante), quien(ctx.usuario!));
  return json({ ok: true });
}

/** POST /api/informes/reobrir {alumneId, trimestreId} (dirección) */
async function reobrir(ctx: Ctx, b: Cuerpo) {
  const { c, alumnoId, trimestreId, yo } = await cargar(ctx, b);
  await ejecutar(ctx, c.s, reabrirInforme(c.s, yo, alumnoId, trimestreId, ctx.instante), quien(ctx.usuario!));
  return json({ ok: true });
}

/** POST /api/informes/ajust {alumneId, trimestreId, objectiu, valor, motiu} */
async function ajust(ctx: Ctx, b: Cuerpo) {
  const objetivo = texto(b, 'objectiu', { max: 80 });
  const valor = b.valor;
  if (typeof valor !== 'number' || !Number.isFinite(valor)) throw invalid('«valor» non valid.');
  const motivo = texto(b, 'motiu', { max: 1000 });
  const { c, alumnoId, trimestreId, yo } = await cargar(ctx, b);
  await ejecutar(ctx, c.s, ajustar(c.s, yo, alumnoId, trimestreId, objetivo, valor, motivo, ctx.instante), quien(ctx.usuario!));
  return json({ ok: true });
}

export const RUTAS_INFORMES: Ruta[] = [
  { m: 'POST', p: '/api/informes/revisar', a: 'docent', f: revisar, max: MAX_TEXTO + 2000 },
  { m: 'POST', p: '/api/informes/reobrir', a: 'direccio', f: reobrir, max: 1000 },
  { m: 'POST', p: '/api/informes/ajust', a: 'docent', f: ajust, max: 3000 },
];
