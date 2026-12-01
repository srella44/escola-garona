import { claveAlumno, importarAlumnos, MAX_FILAS_IMPORTACION, preverImportacion, type FilaImportacion } from '@garona/reglas-aee';
import { Carga, fila } from '../carga';
import { ejecutar, quien, type Ruta } from '../comun';
import { invalid, json, RE_FECHA, texto, type Cuerpo } from '../http';
import { actorDe, type Ctx } from '../tipos';

/*
 * Importación de alumnado (y sus inscripciones, si se pide). El navegador lee el fichero y manda
 * las filas ya mapeadas; aquí se vuelve a validar todo con las reglas: vista previa (duplicados con
 * la base por `clau_nom`) y alta en UNA petición (un lote: todo o nada), idempotente por `peticio`
 * (cada fila nueva lleva `clau_peticio` = `imp:<peticio>:<fila>`).
 */

function filasDe(b: Cuerpo): FilaImportacion[] {
  const v = b.files;
  if (!Array.isArray(v) || !v.length || v.length > MAX_FILAS_IMPORTACION) throw invalid(`«files» non valides (1–${MAX_FILAS_IMPORTACION}).`);
  return v.map(x => {
    if (!x || typeof x !== 'object' || Array.isArray(x)) throw invalid('«files» non valides.');
    const c = x as Cuerpo;
    return { nombre: texto(c, 'nom', { opcional: true, max: 200 }), clase: texto(c, 'classe', { opcional: true, max: 200 }), nivel: texto(c, 'nivell', { opcional: true, max: 40 }), actividad: texto(c, 'activitat', { opcional: true, max: 200 }) };
  });
}
function desde(b: Cuerpo): string | null {
  const v = b.inscriureDes;
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string' || !RE_FECHA.test(v)) throw invalid('«inscriureDes» a d’èster ua data (AAAA-MM-DD).');
  return v;
}

/** Estado con lo necesario: alumnos con esas claves y, si se inscribe, tarifas y lo económico de los que ya existen. */
async function cargar(ctx: Ctx, filas: FilaImportacion[], inscribirDesde: string | null) {
  const c = await Carga.abrir(ctx);
  await c.alumnosPorClaves([...new Set(filas.filter(f => f.nombre && f.clase).map(f => claveAlumno(f.nombre, f.clase)))]);
  if (inscribirDesde) {
    await c.tarifas();
    await c.familias(c.estado().alumnos.map(a => a.id));
  }
  return c;
}

/** POST /api/admin/importacio/previsualitzar {files, inscriureDes?}: qué pasará con cada fila (sin guardar). */
async function previsualitzar(ctx: Ctx, b: Cuerpo) {
  const filas = filasDe(b);
  const inscribirDesde = desde(b);
  const c = await cargar(ctx, filas, inscribirDesde);
  return json({ files: preverImportacion(c.estado(), filas, { inscribirDesde }) });
}

/** POST /api/admin/importacio {peticio, files, inscriureDes?}: alta de todo en un lote (repetir la petición no duplica nada). */
async function importar(ctx: Ctx, b: Cuerpo) {
  const peticio = texto(b, 'peticio', { max: 80 });
  if (peticio.length < 8 || /[:%_]/.test(peticio)) throw invalid('«peticio» non valida.');
  const prefijo = `imp:${peticio}:`;
  const ya = await fila(ctx.db, `SELECT (SELECT count(*) FROM alumnes WHERE clau_peticio LIKE ?) + (SELECT count(*) FROM inscripcions WHERE clau_peticio LIKE ?) AS n`, `${prefijo}%`, `${prefijo}%`);
  if (Number(ya?.n ?? 0) > 0) return json({ ok: true, aviso: 'Importacion ja hèta.', repetida: true });
  const filas = filasDe(b);
  const inscribirDesde = desde(b);
  const c = await cargar(ctx, filas, inscribirDesde);
  const u = ctx.usuario!;
  const claves = new Map<string, string>();
  const { r } = await ejecutar(c, s => {
    const res = importarAlumnos(s, filas, { inscribirDesde }, actorDe(u, true));
    if (res.ok) {
      for (const x of res.creados ?? []) {
        if (!s.alumnos.some(a => a.id === x.alumnoId)) claves.set(x.alumnoId, `${prefijo}${x.n}`);
        if (x.inscripcionId) claves.set(x.inscripcionId, `${prefijo}${x.n}`);
      }
    }
    return res;
  }, { actor: quien(u), entidad: ['alumne', null], clauPeticio: claves });
  return json({ ok: true, aviso: r.aviso ?? null, creats: (r as { creados?: unknown[] }).creados?.length ?? 0 }, 201);
}

export const RUTAS_IMPORTACIO: Ruta[] = [
  { m: 'POST', p: '/api/admin/importacio/previsualitzar', a: 'admin', f: previsualitzar, max: 200_000 },
  { m: 'POST', p: '/api/admin/importacio', a: 'admin', f: importar, max: 200_000 },
];
