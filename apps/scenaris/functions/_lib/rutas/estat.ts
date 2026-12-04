import { ciclosDe, clasesTutor, esDireccion, etapaDe, recortarACiclos, sustituidosPor, type Etapa, type Registro } from '@garona/reglas-escenarios';
import { perfil } from '../acceso';
import { repararEnlaces } from './direccio';
import { Carga } from '../carga';
import { filas } from '../db';
import { invalid, json, type Cuerpo } from '../http';
import type { Ruta } from '../comun';
import { docenteDe, type Ctx } from '../tipos';

/*
 * GET /api/estat: el estado que ve el docente, con la misma forma que la demo (la interfaz calcula con
 * las mismas reglas del paquete). Filtrado en el servidor:
 * - todos: catálogo del curso, elecciones del curso (cupos y registro de elecciones) y el histórico de
 *   escenarios del alumnado actual (solo alumno y escenario, para «JA REALIZAT»);
 * - dirección: todas las evaluaciones, textos, informes y ajustes del curso; usuarios escolares; registro;
 * - resto del profesorado: solo el alumnado de su tutoría y el que pasa por sus escenarios (sus
 *   evaluaciones con notas, textos e informes); sin usuarios escolares ni registro. Con una baja temporal
 *   vigente (ADR 0013), el sustituto ve también lo del titular, y el titular sigue viendo lo suyo (consulta).
 *   Y todo recortado a SUS CICLOS (`ciclosDe`: responsable de un escenario del ciclo, o sustituto de quien lo es,
 *   o tutor de una clase del ciclo): alumnado, elecciones, evaluaciones, textos y responsables de otros ciclos
 *   no se envían.
 */
async function estat(ctx: Ctx) {
  const u = ctx.usuario!;
  const dir = esDireccion(u);
  await repararEnlaces(ctx);
  const c = await Carga.abrir(ctx, { usuarios: dir, bajas: dir });
  const curso = c.s.curso.id;
  const enCurso = `(SELECT id FROM trimestres WHERE curs_id = ?)`;
  let ciclos: readonly Etapa[] = [];
  await c.elecciones(`t.curs_id = ?`, curso);
  await c.elecciones(`t.curs_id <> ? AND e.escenari_id IS NOT NULL AND e.alumne_id IN (SELECT alumne_id FROM matricules WHERE curs_id = ?)`, curso, curso);
  if (dir) {
    await c.participaciones(`p.trimestre_id IN ${enCurso}`, curso);
    await c.textos(c.s.alumnos.map(a => a.id));
  } else {
    // Yo y las personas a las que hoy sustituyo.
    const ids = [u.id, ...sustituidosPor(c.s, u.id)];
    const lista = ids.map(() => '?').join(', ');
    await c.participaciones(`p.trimestre_id IN ${enCurso} AND p.alumne_id IN (
      SELECT m.alumne_id FROM matricules m JOIN classes cl ON cl.id = m.classe_id WHERE m.curs_id = ? AND cl.tutor_id IN (${lista})
      UNION SELECT p2.alumne_id FROM participacions p2, json_each(p2.responsables) j WHERE j.value IN (${lista}) AND p2.trimestre_id IN ${enCurso})`,
    curso, curso, ...ids, ...ids, curso);
    ciclos = ciclosDe(c.s, docenteDe(u));
    const tutor = new Set([...clasesTutor(c.s, u), ...c.s.clases.filter(x => x.tutorId === u.id)].map(x => x.id));
    const enCiclo = new Set(c.s.clases.filter(x => ciclos.includes(etapaDe(x.nivel))).map(x => x.id));
    const visibles = new Set([...c.s.participaciones.map(p => p.alumnoId), ...c.s.alumnos.filter(a => tutor.has(a.claseId)).map(a => a.id)]
      .filter(id => enCiclo.has(c.s.alumnos.find(a => a.id === id)?.claseId ?? '')));
    await c.textos([...visibles]);
  }
  const registro: Registro[] = dir
    ? (await filas(ctx.db, `SELECT at, actor_nom, accio, detall FROM registre ORDER BY id DESC LIMIT 300`))
      .map(r => ({ at: String(r.at), quien: String(r.actor_nom), accion: String(r.accio), detalle: String(r.detall) }))
    : [];
  // Cuántos alumnos tiene cada clase (solo números: también para quien no ve a esos alumnos).
  const deCiclo = (claseId: string) => dir || ciclos.includes(etapaDe(c.s.clases.find(x => x.id === claseId)?.nivel ?? 'I3'))
    && c.s.clases.some(x => x.id === claseId);
  const alumnosPorClase = Object.fromEntries((await filas(ctx.db, `SELECT m.classe_id, count(*) AS n FROM matricules m JOIN alumnes a ON a.id = m.alumne_id
    WHERE m.curs_id = ? AND a.actiu = 1 GROUP BY m.classe_id`, curso)).filter(r => deCiclo(String(r.classe_id))).map(r => [String(r.classe_id), Number(r.n)]));
  const avisosDescartados = (await filas(ctx.db, `SELECT clau FROM avisos_descartats WHERE docent_id = ?`, u.id)).map(r => String(r.clau));
  return json({ usuari: perfil(u.id, u.nombre, u.usuario, u.rol), estado: { ...(dir ? c.s : recortarACiclos(c.s, ciclos)), registro, alumnosPorClase, avisosDescartados }, ara: ctx.instante, docente: docenteDe(u) });
}

/**
 * POST /api/avisos/descartar {claus: string[]}: avisos de la campana que este docente borra (uno o «Esborrar totes»).
 * Por docente y en el servidor (cualquier dispositivo). La clave cambia con la situación, así que no vuelve
 * mientras la situación sea la misma. Se purgan las de más de 180 días.
 */
async function descartar(ctx: Ctx, b: Cuerpo) {
  const claus = b.claus;
  if (!Array.isArray(claus) || !claus.length || claus.length > 200 || claus.some(k => typeof k !== 'string' || !k || k.length > 300)) throw invalid('«claus» non valides.');
  const u = ctx.usuario!;
  const lim = new Date(Date.parse(ctx.instante) - 180 * 86_400_000).toISOString();
  await ctx.db.batch([
    ...[...new Set(claus as string[])].map(k => ctx.db.prepare(`INSERT OR IGNORE INTO avisos_descartats (docent_id, clau, at) VALUES (?, ?, ?)`).bind(u.id, k, ctx.instante)),
    ctx.db.prepare(`DELETE FROM avisos_descartats WHERE docent_id = ? AND at < ?`).bind(u.id, lim),
  ]);
  return json({ ok: true });
}

export const RUTAS_ESTAT: Ruta[] = [
  { m: 'GET', p: '/api/estat', a: 'docent', f: estat },
  { m: 'POST', p: '/api/avisos/descartar', a: 'docent', f: descartar, max: 70_000 },
];
