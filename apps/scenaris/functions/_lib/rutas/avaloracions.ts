import {
  alternarAbsencia, barrarTorn, cerrarParticipacion, esNotaValida, guardarTexto, MAX_TEXTO, ponerNotas, reabrirParticipacion, reabrirTorn,
  type Nota,
} from '@garona/reglas-escenarios';
import { Carga } from '../carga';
import { quien, type Ruta } from '../comun';
import { ejecutar } from '../guardar';
import { booleano, entero, invalid, json, texto, type Cuerpo } from '../http';
import { docenteDe, type Ctx } from '../tipos';

/*
 * Evaluación: notas de la rúbrica (cada toque de la pantalla rápida es una petición pequeña), cierre,
 * abséncia, reapertura (dirección) y el texto compartido del 2.º trimestre (versiones con revisión
 * única: dos guardados a la vez sobre la misma revisión → 409 con el texto actual, nunca se pisa).
 */

async function cargar(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  await c.paraParticipacion(ctx.params.id);
  return c;
}

/** POST /api/avaloracions/:id/notes {canvis: {indicadorId: 1..4 | 'NO' | null}} */
async function notes(ctx: Ctx, b: Cuerpo) {
  const canvis = b.canvis;
  if (!canvis || typeof canvis !== 'object' || Array.isArray(canvis)) throw invalid('«canvis» non valid.');
  const entradas = Object.entries(canvis as Record<string, unknown>);
  if (!entradas.length || entradas.length > 60 || entradas.some(([k, v]) => k.length > 80 || (v !== null && !esNotaValida(v)))) throw invalid('«canvis» non valid.');
  const c = await cargar(ctx);
  const u = ctx.usuario!;
  await ejecutar(ctx, c.s, ponerNotas(c.s, docenteDe(u), ctx.params.id, Object.fromEntries(entradas) as Record<string, Nota | null>), quien(u));
  return json({ ok: true });
}

const accion = (f: (c: Carga, ctx: Ctx) => { ok: true; estado: Carga['s'] } | { ok: false; mensaje: string }) => async (ctx: Ctx) => {
  const c = await cargar(ctx);
  const r = await ejecutar(ctx, c.s, f(c, ctx), quien(ctx.usuario!));
  return json({ ok: true, ...('marcada' in r ? { marcada: r.marcada } : {}) });
};

/** POST /api/avaloracions/:id/text {texte, revisio, barrar?}: guarda (y opcionalmente cierra el turno) en un solo lote. */
async function text(ctx: Ctx, b: Cuerpo) {
  const texte = texto(b, 'texte', { max: MAX_TEXTO });
  const revisio = entero(b, 'revisio', { min: 0, max: 100000 });
  const barrar = booleano(b, 'barrar', false);
  const c = await cargar(ctx);
  const u = ctx.usuario!;
  const yo = docenteDe(u);
  const r = guardarTexto(c.s, yo, ctx.params.id, texte, revisio, ctx.instante);
  if (!r.ok && r.conflicto) return json({ error: 'conflicte_text', missatge: r.mensaje, conflicte: r.conflicto }, 409);
  const final = r.ok && barrar ? barrarTorn(r.estado, yo, ctx.params.id, ctx.instante) : r;
  await ejecutar(ctx, c.s, final, quien(u));
  return json({ ok: true, revisio: r.ok ? r.revision : revisio });
}

export const RUTAS_AVALORACIONS: Ruta[] = [
  { m: 'POST', p: '/api/avaloracions/:id/notes', a: 'docent', f: notes, max: 5000 },
  { m: 'POST', p: '/api/avaloracions/:id/barrar', a: 'docent', f: accion((c, ctx) => cerrarParticipacion(c.s, docenteDe(ctx.usuario!), ctx.params.id, ctx.instante)) },
  { m: 'POST', p: '/api/avaloracions/:id/absencia', a: 'docent', f: accion((c, ctx) => alternarAbsencia(c.s, docenteDe(ctx.usuario!), ctx.params.id, ctx.instante)) },
  { m: 'POST', p: '/api/avaloracions/:id/reobrir', a: 'direccio', f: accion((c, ctx) => reabrirParticipacion(c.s, docenteDe(ctx.usuario!), ctx.params.id, ctx.instante)) },
  { m: 'POST', p: '/api/avaloracions/:id/text', a: 'docent', f: text, max: MAX_TEXTO + 2000 },
  { m: 'POST', p: '/api/avaloracions/:id/barrar-torn', a: 'docent', f: accion((c, ctx) => barrarTorn(c.s, docenteDe(ctx.usuario!), ctx.params.id, ctx.instante)) },
  { m: 'POST', p: '/api/avaloracions/:id/reobrir-torn', a: 'docent', f: accion((c, ctx) => reabrirTorn(c.s, docenteDe(ctx.usuario!), ctx.params.id, ctx.instante)) },
];
