import {
  anadirPrueba, BUSQUEDA_PRUEBA, buscarParaPrueba, estadoLista, guardarLista, normalizar, plantilla, puedePasarLista, retirarPrueba, type EstadoAsistencia, type Sesion,
} from '@garona/reglas-aee';
import { Carga, filas } from '../carga';
import { ejecutar, quien, type Ruta } from '../comun';
import { generarPendientes } from '../generacion';
import { anotacion } from '../guardar';
import { instantanea } from '../instantanea';
import { conflicte, invalid, json, noTrobat, prohibit, texto, type Cuerpo } from '../http';
import { actorDe, type Ctx } from '../tipos';

/*
 * Pasar lista. La administración abre cualquier sesión; un monitor, solo las que imparte
 * (también como sustituto, temporal o puntual). Concurrencia: la lista tiene versión
 * (último cambio de su asistencia); guardar con una versión vieja → 409 sin escribir nada.
 */

async function cargar(ctx: Ctx): Promise<[Carga, Sesion]> {
  const u = ctx.usuario!;
  const c = await Carga.abrir(ctx);
  const [ses] = await c.sesionesIds([ctx.params.id]);
  if (!ses) throw noTrobat('Session non trobada.');
  if (!u.admin && ses.monitorId !== u.id) throw prohibit('Aguesta session non la hès tu.');
  await c.plantillaDe(ses.id);
  await c.versionDeLista(ses.id);
  return [c, ses];
}

function respuesta(ctx: Ctx, c: Carga, ses: Sesion, versio: string) {
  const s = c.estado();
  const actual = s.sesiones.find(x => x.id === ses.id) ?? ses;
  return {
    sesion: actual, actividad: s.actividades.find(a => a.id === ses.actividadId)?.nombre ?? '—',
    monitor: s.monitores.find(m => m.id === ses.monitorId)?.nombre ?? '—',
    acceso: puedePasarLista(s, actual, actorDe(ctx.usuario!), ctx.ahora), estado: estadoLista(s, actual, ctx.ahora),
    alumnes: plantilla(s, actual).map(p => ({ id: p.alumno.id, nombre: p.alumno.nombre, clase: p.alumno.clase, nivel: p.alumno.nivel, estado: p.estado, prueba: p.prueba })),
    versio, ...instantanea(c, ctx.usuario!),
  };
}

/** GET /api/lista/:id */
async function ver(ctx: Ctx) {
  await generarPendientes(ctx);
  const [c, ses] = await cargar(ctx);
  return json(respuesta(ctx, c, ses, c.versionLista.get(ses.id) ?? ''));
}

const ESTADOS: EstadoAsistencia[] = ['Pendent', 'PRESENT', 'ABSENT'];

/** POST /api/lista/:id {versio, canvis: {alumneId: 'PRESENT'|'ABSENT'|'Pendent'}} */
async function sauvar(ctx: Ctx, b: Cuerpo) {
  const versio = texto(b, 'versio', { max: 40, opcional: true });
  const canvis = b.canvis;
  if (!canvis || typeof canvis !== 'object' || Array.isArray(canvis)) throw invalid('«canvis» non valid.');
  const entradas = Object.entries(canvis as Record<string, unknown>);
  if (entradas.length > 300 || entradas.some(([k, v]) => k.length > 100 || !ESTADOS.includes(v as EstadoAsistencia))) throw invalid('«canvis» non valid.');
  const [c, ses] = await cargar(ctx);
  if ((c.versionLista.get(ses.id) ?? '') !== versio) throw conflicte('Era lista a cambiat dempús que l’ues dubèrt: torna-la a cargar.');
  const u = ctx.usuario!;
  await ejecutar(c, s => guardarLista(s, ses.id, canvis as Record<string, EstadoAsistencia>, actorDe(u), ctx.ahora), {
    actor: quien(u), entidad: ['sessio', ses.id],
    guardas: [ctx.db.prepare(`SELECT json(CASE WHEN coalesce(max(modificat), '') = ? THEN '1' ELSE 'conflicte' END) FROM assistencia WHERE sessio_id = ?`).bind(versio, ses.id)],
  });
  const [c2, ses2] = await cargar(ctx);
  return json({ ok: true, aviso: 'Lista sauvada.', ...respuesta(ctx, c2, ses2, c2.versionLista.get(ses2.id) ?? '') });
}

/**
 * GET /api/lista/:id/cerca?q=: alumnado para «a pròva» (B8): mínimo 3 letras, activos, máx. 10, solo nombre
 * y grupo. Cada búsqueda queda en el registro (quién, qué sesión, qué texto y cuántos resultados).
 */
async function cerca(ctx: Ctx) {
  const q = normalizar(ctx.url.searchParams.get('q') ?? '').slice(0, 60);
  if (q.length < BUSQUEDA_PRUEBA.minLetras) return json({ alumnes: [] });
  const [c, ses] = await cargar(ctx);
  const patron = `%${q.replace(/[\\%_]/g, x => `\\${x}`)}%`;
  const candidatos = await filas(ctx.db, `SELECT * FROM alumnes WHERE estat = 'Actiu' AND archivat = 0 AND clau_nom LIKE ? ESCAPE '\\' ORDER BY nom LIMIT 50`, patron);
  await c.alumnosIds(candidatos.map(r => String(r.id)));
  const s = c.estado();
  const alumnes = buscarParaPrueba(s, ses, q).map(a => ({ id: a.id, nombre: a.nombre, clase: a.clase }));
  const u = ctx.usuario!;
  await anotacion(ctx.db, quien(u), 'Cèrca d’alumne a pròva', `«${q}» · ${alumnes.length} resultat(s)`, ['sessio', ses.id]).run();
  return json({ alumnes });
}

const prova = (retirar: boolean) => async (ctx: Ctx, b: Cuerpo) => {
  const alumneId = texto(b, 'alumneId', { max: 100 });
  const [c, ses] = await cargar(ctx);
  await c.alumnosIds([alumneId]);
  const u = ctx.usuario!;
  const { r } = await ejecutar(c, s => (retirar ? retirarPrueba : anadirPrueba)(s, ses.id, alumneId, actorDe(u), ctx.ahora), {
    actor: quien(u), entidad: ['sessio', ses.id],
  });
  const [c2, ses2] = await cargar(ctx);
  return json({ ok: true, aviso: r.aviso ?? null, ...respuesta(ctx, c2, ses2, c2.versionLista.get(ses2.id) ?? '') });
};

export const RUTAS_LISTA: Ruta[] = [
  { m: 'GET', p: '/api/lista/:id', a: 'usuario', f: ver },
  { m: 'POST', p: '/api/lista/:id', a: 'usuario', f: sauvar },
  { m: 'GET', p: '/api/lista/:id/cerca', a: 'usuario', f: cerca },
  { m: 'POST', p: '/api/lista/:id/prova', a: 'usuario', f: prova(false) },
  { m: 'POST', p: '/api/lista/:id/prova/retirar', a: 'usuario', f: prova(true) },
];
