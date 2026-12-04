import { marcarNoRealizado, participacionDe, registrarEleccion, suprimirEleccion } from '@garona/reglas-escenarios';
import { Carga } from '../carga';
import { quien, type Ruta } from '../comun';
import { ejecutar } from '../guardar';
import { booleano, entero, json, texto, type Cuerpo } from '../http';
import { docenteDe, type Ctx } from '../tipos';

/*
 * Registro de elecciones por el profesorado (tutor de la clase o dirección): elegir (con 4.ª plaza o
 * plaza de dirección), turno no realizado y suprimir. Las reglas del paquete deciden; la base repite
 * cupos, unicidad y no repetición en la misma transacción (triggers e índices únicos).
 */

/** Guarda: la evaluación de ese turno sigue sin datos (si alguien empezó a evaluar entre medias → 409). */
export function guardaSinDatos(ctx: Ctx, alumnoId: string, trimestreId: string, turno: number): D1PreparedStatement {
  return ctx.db.prepare(`SELECT json(CASE WHEN EXISTS (SELECT 1 FROM participacions p WHERE p.alumne_id = ? AND p.trimestre_id = ? AND p.torn = ?
      AND (p.estat <> 'Pendent' OR EXISTS (SELECT 1 FROM notes n WHERE n.participacio_id = p.id)))
    OR EXISTS (SELECT 1 FROM versions_text v WHERE v.alumne_id = ? AND v.trimestre_id = ? AND v.torn = ?) THEN 'dades' ELSE '1' END)`)
    .bind(alumnoId, trimestreId, turno, alumnoId, trimestreId, turno);
}

const peticion = (b: Cuerpo) => ({
  alumnoId: texto(b, 'alumneId', { max: 80 }), trimestreId: texto(b, 'trimestreId', { max: 80 }), turno: entero(b, 'torn', { min: 1, max: 50 }),
});
/**
 * Dirección y administración: excepción confirmada en la interfaz («excepcio: true»), con su motivo cuando la regla
 * lo pide («motiuExcepcio»: turno no abierto). Sin ella, lo que un docente no podría hacer se rechaza.
 */
const excepcio = (b: Cuerpo) => (booleano(b, 'excepcio', false) ? { motivo: texto(b, 'motiuExcepcio', { max: 500, opcional: true }) || undefined } : undefined);

async function cargar(ctx: Ctx, p: ReturnType<typeof peticion>) {
  const c = await Carga.abrir(ctx);
  await c.paraEleccion(p.alumnoId, p.trimestreId, p.turno);
  const part = participacionDe(c.s, p.alumnoId, p.trimestreId, p.turno);
  return { c, guardas: part ? [guardaSinDatos(ctx, p.alumnoId, p.trimestreId, p.turno)] : [] };
}

/** POST /api/eleccions {alumneId, trimestreId, torn, escenariId, excepcional?, motiu?, excepcio?, motiuExcepcio?} */
async function elegir(ctx: Ctx, b: Cuerpo) {
  const p = peticion(b);
  const escenarioId = texto(b, 'escenariId', { max: 80 });
  const plazaExcepcional = booleano(b, 'excepcional', false);
  const motivo = texto(b, 'motiu', { max: 500, opcional: true });
  const { c, guardas } = await cargar(ctx, p);
  const u = ctx.usuario!;
  const r = await ejecutar(ctx, c.s, registrarEleccion(c.s, { ...p, escenarioId, plazaExcepcional, motivo, excepcion: excepcio(b) }, docenteDe(u), ctx.instante), quien(u), guardas);
  return json({ ok: true, tipo: r.tipo });
}

/** POST /api/eleccions/absent {alumneId, trimestreId, torn, excepcio?, motiuExcepcio?}: turno no realizado. */
async function absent(ctx: Ctx, b: Cuerpo) {
  const p = peticion(b);
  const { c, guardas } = await cargar(ctx, p);
  const u = ctx.usuario!;
  await ejecutar(ctx, c.s, marcarNoRealizado(c.s, docenteDe(u), p.alumnoId, p.trimestreId, p.turno, ctx.instante, excepcio(b)), quien(u), guardas);
  return json({ ok: true });
}

/** POST /api/eleccions/suprimir {alumneId, trimestreId, torn, excepcio?, motiuExcepcio?} */
async function suprimir(ctx: Ctx, b: Cuerpo) {
  const p = peticion(b);
  const { c, guardas } = await cargar(ctx, p);
  const u = ctx.usuario!;
  await ejecutar(ctx, c.s, suprimirEleccion(c.s, docenteDe(u), p.alumnoId, p.trimestreId, p.turno, ctx.instante, excepcio(b)), quien(u), guardas);
  return json({ ok: true });
}

export const RUTAS_ELECCIONS: Ruta[] = [
  { m: 'POST', p: '/api/eleccions', a: 'docent', f: elegir, max: 2000 },
  { m: 'POST', p: '/api/eleccions/absent', a: 'docent', f: absent, max: 1000 },
  { m: 'POST', p: '/api/eleccions/suprimir', a: 'docent', f: suprimir, max: 1000 },
];
