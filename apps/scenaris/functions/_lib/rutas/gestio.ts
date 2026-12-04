import {
  alternarBajaAlumno, anyoNacimiento, eliminarAlumnos, MAX_ELIMINAR_ALUMNOS, asignarResponsables, asignarTutor, candidatosUsuario, cambiarCaratula, claseDeTexto, ETAPAS, fijarFormaCaratula,
  FORMAS_CARATULA, guardarAlumno, guardarEscenario, ICONOS_ESCENARIO, importarAlumnos, MAX_CARATULA, MAX_FILAS_IMPORTACION, normalizarUsuarioAlumno,
  previaImportacion, validarCaratula, type EntradaImportacion, type Etapa, type IconoEscenario,
  acabarSustitucion, crearSustitucion, limpiarDocente, type EstadoEscenaris,
} from '@garona/reglas-escenarios';
import { emitirCodigo } from '../acceso';
import { Carga } from '../carga';
import { quien, type Ruta } from '../comun';
import { hex } from '../cripto';
import { anotacion, fila, filasEn } from '../db';
import { ejecutar } from '../guardar';
import { booleano, ErrorApi, invalid, json, noTrobat, prohibit, regla, texto, uno, type Cuerpo } from '../http';
import { sentenciasCambios } from '../guardar';
import { docenteDe, type Ctx } from '../tipos';

/*
 * Consola de la dirección (rol direccio o admin; ADR 0011): alumnado (alta, cambios, traslado de clase,
 * baja e importación con vista previa), tutorías, responsables por escenario y etapa, catálogo de
 * escenarios, carátulas y su forma. Cada ruta carga lo justo, ejecuta la regla del paquete y guarda la
 * diferencia en un lote con su entrada en el registro. La base repite lo duro (usuarios únicos, claves
 * foráneas, tamaño y tipo de la carátula, registro de solo añadir).
 */

const yo = (ctx: Ctx) => docenteDe(ctx.usuario!);
const abrir = (ctx: Ctx) => Carga.abrir(ctx, { usuarios: true, bajas: true });
const textoONulo = (b: Cuerpo, k: string) => (b[k] === null ? null : texto(b, k, { max: 80 }));

/** POST /api/direccio/alumnes {id?, nom, cognoms, classeId, usuari}: alta o cambio (también de clase). */
async function alumne(ctx: Ctx, b: Cuerpo) {
  const id = b.id === undefined || b.id === null ? null : texto(b, 'id', { max: 80 });
  const datos = {
    nombrePila: texto(b, 'nom', { max: 80 }), apellidos: texto(b, 'cognoms', { max: 140, opcional: true }),
    claseId: texto(b, 'classeId', { max: 80 }), usuario: texto(b, 'usuari', { max: 120 }),
  };
  const c = await abrir(ctx);
  const r = await ejecutar(ctx, c.s, guardarAlumno(c.s, yo(ctx), id, datos, ctx.uuid(), ctx.instante), quien(ctx.usuario!));
  return json({ ok: true, id: r.alumno.id });
}

/** POST /api/direccio/alumnes/:id/actiu {actiu}: baja (sale de las listas y de la web) o vuelta. */
async function actiuAlumne(ctx: Ctx, b: Cuerpo) {
  const c = await abrir(ctx);
  await ejecutar(ctx, c.s, alternarBajaAlumno(c.s, yo(ctx), ctx.params.id, booleano(b, 'actiu'), ctx.instante), quien(ctx.usuario!));
  return json({ ok: true });
}

/**
 * POST /api/direccio/alumnes/eliminar {ids: string[], confirmar: true}: elimina DEFINITIVAMENTE alumnos de baja con
 * todos sus datos, en un solo lote (D1: todo o nada). La regla del paquete decide (solo dirección, solo alumnos de
 * baja del curso); la base lo repite (migración 0008): marcar `esborrant` a un alumno activo falla, y
 * sin esa marca los triggers no dejan borrar sus versiones, evaluaciones con datos, elecciones de trimestres barrados
 * ni al alumno. Si alguien lo ha dado de alta mientras tanto, falla todo el lote (409). Queda en el registro.
 */
async function eliminarAlumnes(ctx: Ctx, b: Cuerpo) {
  const ids = b.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > MAX_ELIMINAR_ALUMNOS || ids.some(x => typeof x !== 'string' || !x || x.length > 80)) throw invalid('«ids» non valids.');
  if (b.confirmar !== true) throw invalid('Cau confirmar era eliminacion.');
  const c = await abrir(ctx);
  const r = eliminarAlumnos(c.s, yo(ctx), ids as string[], ctx.instante);
  if (!r.ok) throw regla(r.mensaje);
  const db = ctx.db;
  const st: D1PreparedStatement[] = [];
  for (const a of r.eliminados) {
    const id = a.id;
    st.push(
      // Primero la marca: si ya no está de baja, el trigger para todo el lote aquí mismo.
      db.prepare(`UPDATE alumnes SET esborrant = 1 WHERE id = ?`).bind(id),
      db.prepare(`DELETE FROM notes WHERE participacio_id IN (SELECT id FROM participacions WHERE alumne_id = ?)`).bind(id),
      db.prepare(`DELETE FROM participacions WHERE alumne_id = ?`).bind(id),
      db.prepare(`DELETE FROM eleccions WHERE alumne_id = ?`).bind(id),
      db.prepare(`DELETE FROM versions_text WHERE alumne_id = ?`).bind(id),
      db.prepare(`DELETE FROM informes WHERE alumne_id = ?`).bind(id),
      db.prepare(`DELETE FROM ajustos WHERE alumne_id = ?`).bind(id),
      db.prepare(`DELETE FROM sessions_alumne WHERE alumne_id = ?`).bind(id),
      db.prepare(`DELETE FROM matricules WHERE alumne_id = ?`).bind(id),
      db.prepare(`DELETE FROM alumnes WHERE id = ?`).bind(id),
    );
  }
  const u = ctx.usuario!;
  const nuevas = r.estado.registro.slice(0, r.estado.registro.length - c.s.registro.length).reverse();
  for (const [i, x] of nuevas.entries()) st.push(anotacion(db, quien(u), x.accion, x.detalle, ['alumne', r.eliminados[i]?.id ?? null]));
  await db.batch(st);
  return json({ ok: true, eliminats: r.eliminados.length });
}

/**
 * POST /api/direccio/alumnes/importar {files: [{nom, cognoms, classe, usuari}], importar}: vista previa con los
 * datos del servidor (los usuarios escolares de toda la base, también de bajas y cursos anteriores); con
 * `importar`, crea las filas buenas en un solo lote y devuelve la vista previa con la que ha importado.
 */
async function importar(ctx: Ctx, b: Cuerpo) {
  const crudas = b.files;
  if (!Array.isArray(crudas) || !crudas.length) throw invalid('Manquen es files.');
  if (crudas.length > MAX_FILAS_IMPORTACION) throw invalid(`Massa files (maxim ${MAX_FILAS_IMPORTACION}).`);
  const entradas: EntradaImportacion[] = crudas.map(f => {
    if (!f || typeof f !== 'object') throw invalid('Fila non valida.');
    const x = f as Cuerpo;
    return { nombre: texto(x, 'nom', { max: 140, opcional: true }), apellidos: texto(x, 'cognoms', { max: 140, opcional: true }),
      clase: texto(x, 'classe', { max: 40, opcional: true }), usuario: texto(x, 'usuari', { max: 120, opcional: true }) };
  });
  const c = await abrir(ctx);
  // Usuarios que podrían salir (los del fichero y los propuestos): ¿cuáles ya existen en la base?
  const candidatos = new Set<string>();
  for (const e of entradas) {
    if (e.usuario) candidatos.add(normalizarUsuarioAlumno(e.usuario));
    const cl = claseDeTexto(c.s.clases, e.clase);
    const partes = e.apellidos ? [e.nombre, e.apellidos] : [e.nombre.split(/\s+/)[0] ?? '', e.nombre.split(/\s+/).slice(1).join(' ')];
    if (cl) for (const u of candidatosUsuario(partes[0], partes[1], anyoNacimiento(cl.nivel, c.s.curso.nombre))) candidatos.add(u);
  }
  const ocupados = new Set((await filasEn(ctx.db, `SELECT usuari FROM alumnes WHERE usuari IN (?#)`, [...candidatos])).map(r => String(r.usuari)));
  const previa = previaImportacion(c.s, entradas, u => ocupados.has(u));
  if (!booleano(b, 'importar', false)) return json({ files: previa, creats: 0 });
  const r = await ejecutar(ctx, c.s, importarAlumnos(c.s, yo(ctx), previa, ctx.uuid, ctx.instante), quien(ctx.usuario!));
  return json({ files: previa, creats: r.creados.length });
}

/** POST /api/direccio/classes/:id/tutor {docentId | null} */
async function tutor(ctx: Ctx, b: Cuerpo) {
  const c = await Carga.abrir(ctx);
  await ejecutar(ctx, c.s, asignarTutor(c.s, yo(ctx), ctx.params.id, textoONulo(b, 'docentId'), ctx.instante), quien(ctx.usuario!));
  return json({ ok: true });
}

/** Lista de ids de docentes (o null = no disponible en la etapa). */
function docentsDe(v: unknown): string[] | null {
  if (v === null) return null;
  if (!Array.isArray(v) || v.length > 2 || v.some(x => typeof x !== 'string' || x.length > 80)) throw invalid('«docents» non valid.');
  return v as string[];
}
/** Con `obertes`, las evaluaciones abiertas del escenario en el curso (para pasarles los responsables nuevos). */
async function cargarAbiertas(c: Carga, escenarioId: string, obertes: boolean) {
  if (!obertes) return;
  await c.participaciones(`p.escenari_id = ? AND p.estat IN ('Pendent', 'En cors') AND p.trimestre_id IN (SELECT id FROM trimestres WHERE curs_id = ? AND estat = 'Obèrt')`,
    escenarioId, c.s.curso.id);
}

/**
 * Las elecciones del curso que esperan enlace en este escenario (y lo de esos alumnos): al
 * darle responsables, la regla las enlaza en el mismo lote.
 */
async function cargarEsperando(c: Carga, escenarioId: string) {
  const curso = c.s.curso.id;
  await c.elecciones(`e.estat = 'Enregistrada' AND e.escenari_id = ? AND t.curs_id = ?`, escenarioId, curso);
  const alumnos = [...new Set(c.s.elecciones.filter(e => e.estado === 'Enregistrada' && e.escenarioId === escenarioId).map(e => e.alumnoId))];
  if (!alumnos.length) return;
  await c.participaciones(`p.trimestre_id IN (SELECT id FROM trimestres WHERE curs_id = ?) AND p.alumne_id IN (SELECT alumne_id FROM eleccions WHERE estat = 'Enregistrada' AND escenari_id = ?)`,
    curso, escenarioId);
  await c.textos(alumnos);
}

/** POST /api/direccio/escenaris/:id/responsables {etapa, docents: [] | null, obertes} */
async function responsables(ctx: Ctx, b: Cuerpo) {
  const etapa = uno(b, 'etapa', ETAPAS);
  const docents = docentsDe(b.docents);
  const obertes = booleano(b, 'obertes', false);
  const c = await Carga.abrir(ctx);
  await cargarAbiertas(c, ctx.params.id, obertes);
  await cargarEsperando(c, ctx.params.id);
  const r = await ejecutar(ctx, c.s, asignarResponsables(c.s, yo(ctx), ctx.params.id, etapa, docents, ctx.instante, { abiertas: obertes }), quien(ctx.usuario!));
  return json({ ok: true, actualizades: r.actualizadas, enlacades: r.enlazadas });
}

/** POST /api/direccio/escenaris {id?, nom, descripcio, espai, color, icona, actiu, responsables: {etapa: ids}, obertes} */
async function escenari(ctx: Ctx, b: Cuerpo) {
  const id = b.id === undefined || b.id === null ? null : texto(b, 'id', { max: 80 });
  const resp = b.responsables;
  if (!resp || typeof resp !== 'object' || Array.isArray(resp)) throw invalid('«responsables» non valid.');
  const responsablesEtapa: Partial<Record<Etapa, string[]>> = {};
  for (const [k, v] of Object.entries(resp as Cuerpo)) {
    if (!(ETAPAS as readonly string[]).includes(k)) throw invalid('Etapa non valida.');
    const l = docentsDe(v);
    if (l) responsablesEtapa[k as Etapa] = l;
  }
  const datos = {
    nombre: texto(b, 'nom', { max: 80 }), descripcion: texto(b, 'descripcio', { max: 400, opcional: true }), espacio: texto(b, 'espai', { max: 120, opcional: true }),
    color: texto(b, 'color', { max: 7 }), icono: uno(b, 'icona', ICONOS_ESCENARIO) as IconoEscenario, activo: booleano(b, 'actiu'), responsables: responsablesEtapa,
  };
  const obertes = booleano(b, 'obertes', false);
  const c = await Carga.abrir(ctx);
  if (id) { await cargarAbiertas(c, id, obertes); await cargarEsperando(c, id); }
  const r = await ejecutar(ctx, c.s, guardarEscenario(c.s, yo(ctx), id, datos, ctx.uuid(), ctx.instante, { abiertas: obertes }), quien(ctx.usuario!));
  return json({ ok: true, id: r.escenario.id, actualizades: r.actualizadas, enlacades: r.enlazadas });
}

/** POST /api/direccio/caratules/forma {forma} */
async function forma(ctx: Ctx, b: Cuerpo) {
  const c = await Carga.abrir(ctx);
  await ejecutar(ctx, c.s, fijarFormaCaratula(c.s, yo(ctx), uno(b, 'forma', FORMAS_CARATULA), ctx.instante), quien(ctx.usuario!));
  return json({ ok: true });
}

/* ---------------------------------------------------------------- Bajas temporales (ADR 0013) */

/**
 * POST /api/direccio/baixes {titularId, substitutId | nouSubstitut: {nom, usuari}, inici, fiPrevista?}: baja temporal
 * con sustituto. Con `nouSubstitut` (solo la administración: es una cuenta nueva), en el mismo lote se crea la
 * cuenta (rol mestre), su código de activación y la baja; el código vuelve solo en esta respuesta.
 */
async function baixa(ctx: Ctx, b: Cuerpo) {
  const titularId = texto(b, 'titularId', { max: 80 });
  const inicio = texto(b, 'inici', { max: 10 });
  const finPrevista = b.fiPrevista === null || b.fiPrevista === undefined || b.fiPrevista === '' ? null : texto(b, 'fiPrevista', { max: 10 });
  const nou = b.nouSubstitut;
  const c = await Carga.abrir(ctx);
  const u = ctx.usuario!;
  if (nou === undefined || nou === null) {
    const r = await ejecutar(ctx, c.s, crearSustitucion(c.s, yo(ctx), { titularId, sustitutoId: texto(b, 'substitutId', { max: 80 }), inicio, finPrevista }, ctx.uuid(), ctx.instante), quien(u));
    return json({ ok: true, id: r.sustitucion.id }, 201);
  }
  if (u.rol !== 'admin') throw prohibit('Sonque era administracion crea compdes naus: tria un docent qu’existisque.');
  if (typeof nou !== 'object' || Array.isArray(nou)) throw invalid('«nouSubstitut» non valid.');
  const l = limpiarDocente({ nombre: texto(nou as Cuerpo, 'nom', { max: 80 }), usuario: texto(nou as Cuerpo, 'usuari', { max: 60 }), rol: 'mestre' });
  if (!l.ok) throw regla(l.mensaje);
  if (await fila(ctx.db, `SELECT 1 AS x FROM docents WHERE usuari = ?`, l.datos.usuario)) throw new ErrorApi(409, 'conflicte', 'Aguest usatgèr ja existís.');
  // La regla decide con la cuenta nueva ya en el estado (como un docente activo más).
  const docId = ctx.uuid();
  const conNuevo: EstadoEscenaris = { ...c.s, docentes: [...c.s.docentes, { id: docId, nombre: l.datos.nombre, rol: 'mestre' }] };
  const r = crearSustitucion(conNuevo, yo(ctx), { titularId, sustitutoId: docId, inicio, finPrevista }, ctx.uuid(), ctx.instante);
  if (!r.ok) throw regla(r.mensaje);
  const codigo = await emitirCodigo(ctx, docId, l.datos.nombre, quien(u), 'Còdi d’accès generat');
  await ctx.db.batch([
    ctx.db.prepare(`INSERT INTO docents (id, nom, usuari, rol) VALUES (?, ?, ?, 'mestre')`).bind(docId, l.datos.nombre, l.datos.usuario),
    anotacion(ctx.db, quien(u), 'Docent creat', `${l.datos.nombre} · ${l.datos.usuario} · mestre (substitut)`, ['docent', docId]),
    ...codigo.sentencias,
    ...sentenciasCambios(ctx, conNuevo, r.estado, quien(u)),
  ]);
  return json({ ok: true, id: r.sustitucion.id, substitutId: docId, codi: codigo.codi, caduca: codigo.caduca }, 201);
}

/** POST /api/direccio/baixes/:id/fi: «Fin dera baixa» (hoy; una programada se anula). */
async function fiBaixa(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  await ejecutar(ctx, c.s, acabarSustitucion(c.s, yo(ctx), ctx.params.id, ctx.instante), quien(ctx.usuario!));
  return json({ ok: true });
}

/* ---------------------------------------------------------------- Carátulas */

/** Base64 → bytes (el fichero viaja en JSON: así el POST conserva la protección CSRF de siempre). */
function deBase64(t: string): Uint8Array {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(t)) throw invalid('«contingut» non valid.');
  let bin: string;
  try { bin = atob(t); } catch { throw invalid('«contingut» non valid.'); }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
/** BLOB de D1 (ArrayBuffer, vista o lista de números, según el entorno) → bytes. */
function aBytes(v: unknown): Uint8Array {
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  if (Array.isArray(v)) return Uint8Array.from(v as number[]);
  throw new Error('caratules: contengut non legible');
}
const MAX_CUERPO_CARATULA = Math.ceil(MAX_CARATULA / 3) * 4 + 1_000;
const dimension = (b: Cuerpo, k: string) => (typeof b[k] === 'number' && Number.isInteger(b[k]) && (b[k] as number) >= 1 && (b[k] as number) <= 4000 ? b[k] as number : null);

/**
 * POST /api/direccio/escenaris/:id/caratula {mime, contingut (base64), amplada?, nautada?}: carátula nueva.
 * Tipo comprobado por los bytes, máximo 600 kB; en un lote: la fila (sustituye a la anterior) y el registro.
 */
async function subirCaratula(ctx: Ctx, b: Cuerpo) {
  const mime = texto(b, 'mime', { max: 40 });
  const bytes = deBase64(texto(b, 'contingut', { max: MAX_CUERPO_CARATULA }));
  const e = validarCaratula(bytes, mime);
  if (e) throw new ErrorApi(e.includes('massa gran') ? 413 : 422, e.includes('massa gran') ? 'massa_gran' : 'regla', e);
  const c = await Carga.abrir(ctx);
  const versio = hex(await crypto.subtle.digest('SHA-256', bytes)).slice(0, 32);
  const r = cambiarCaratula(c.s, yo(ctx), ctx.params.id, versio, ctx.instante);
  if (!r.ok) throw new ErrorApi(r.mensaje.includes('trobat') ? 404 : 422, 'regla', r.mensaje);
  const u = ctx.usuario!;
  const nombre = c.s.escenarios.find(x => x.id === ctx.params.id)!.nombre;
  await ctx.db.batch([
    ctx.db.prepare(`INSERT INTO caratules (escenari_id, mime, mida, contingut, versio, amplada, nautada, pujat_per, pujat_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (escenari_id) DO UPDATE SET mime = excluded.mime, mida = excluded.mida, contingut = excluded.contingut, versio = excluded.versio,
      amplada = excluded.amplada, nautada = excluded.nautada, pujat_per = excluded.pujat_per, pujat_at = excluded.pujat_at`)
      .bind(ctx.params.id, mime, bytes.length, bytes, versio, dimension(b, 'amplada'), dimension(b, 'nautada'), u.id, ctx.instante),
    anotacion(ctx.db, quien(u), 'Caratula pujada', `${nombre} · ${Math.ceil(bytes.length / 1024)} kB`, ['escenari', ctx.params.id]),
  ]);
  return json({ ok: true, versio }, 201);
}

/** POST /api/direccio/escenaris/:id/caratula/treir: vuelve a la ilustración generada. */
async function treirCaratula(ctx: Ctx) {
  const c = await Carga.abrir(ctx);
  const r = cambiarCaratula(c.s, yo(ctx), ctx.params.id, null, ctx.instante);
  if (!r.ok) throw new ErrorApi(404, 'no_trobat', r.mensaje);
  const u = ctx.usuario!;
  const nombre = c.s.escenarios.find(x => x.id === ctx.params.id)!.nombre;
  await ctx.db.batch([
    ctx.db.prepare(`DELETE FROM caratules WHERE escenari_id = ?`).bind(ctx.params.id),
    anotacion(ctx.db, quien(u), 'Caratula trèta', nombre, ['escenari', ctx.params.id]),
  ]);
  return json({ ok: true });
}

/**
 * GET /api/caratules/:id[?v=versio]: la imagen, para el profesorado o el alumnado con sesión. Con la versión
 * en la URL se guarda un año en el navegador (una carátula nueva cambia de URL); ETag = versión (304).
 * Nunca corre como página: CSP `sandbox`, nosniff y solo el propio sitio la puede cargar.
 */
async function caratula(ctx: Ctx) {
  const r = await fila(ctx.db, `SELECT mime, contingut, versio FROM caratules WHERE escenari_id = ?`, ctx.params.id);
  if (!r) throw noTrobat('Caratula non trobada.');
  const versio = String(r.versio);
  const etag = `"${versio}"`;
  const fija = ctx.url.searchParams.get('v') === versio;
  const cabeceras: Record<string, string> = {
    ETag: etag, 'Cache-Control': fija ? 'private, max-age=31536000, immutable' : 'private, no-cache',
    'Content-Security-Policy': "sandbox; default-src 'none'; frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin', 'Referrer-Policy': 'no-referrer',
  };
  const pide = ctx.req.headers.get('If-None-Match') ?? '';
  if (pide.split(',').map(x => x.trim().replace(/^W\//, '')).includes(etag)) return new Response(null, { status: 304, headers: cabeceras });
  const bytes = aBytes(r.contingut);
  return new Response(bytes, { headers: { ...cabeceras, 'Content-Type': String(r.mime), 'Content-Length': String(bytes.length) } });
}

export const RUTAS_GESTIO: Ruta[] = [
  { m: 'POST', p: '/api/direccio/alumnes', a: 'direccio', f: alumne, max: 1_000 },
  { m: 'POST', p: '/api/direccio/alumnes/importar', a: 'direccio', f: importar, max: 200_000 },
  { m: 'POST', p: '/api/direccio/alumnes/:id/actiu', a: 'direccio', f: actiuAlumne, max: 200 },
  { m: 'POST', p: '/api/direccio/alumnes/eliminar', a: 'direccio', f: eliminarAlumnes, max: 6_000 },
  { m: 'POST', p: '/api/direccio/classes/:id/tutor', a: 'direccio', f: tutor, max: 300 },
  { m: 'POST', p: '/api/direccio/escenaris', a: 'direccio', f: escenari, max: 3_000 },
  { m: 'POST', p: '/api/direccio/escenaris/:id/responsables', a: 'direccio', f: responsables, max: 500 },
  { m: 'POST', p: '/api/direccio/escenaris/:id/caratula', a: 'direccio', f: subirCaratula, max: MAX_CUERPO_CARATULA + 500 },
  { m: 'POST', p: '/api/direccio/escenaris/:id/caratula/treir', a: 'direccio', f: treirCaratula, max: 100 },
  { m: 'POST', p: '/api/direccio/caratules/forma', a: 'direccio', f: forma, max: 200 },
  { m: 'POST', p: '/api/direccio/baixes', a: 'direccio', f: baixa, max: 1_000 },
  { m: 'POST', p: '/api/direccio/baixes/:id/fi', a: 'direccio', f: fiBaixa, max: 100 },
  { m: 'GET', p: '/api/caratules/:id', a: 'sesion', f: caratula },
];
