import { limpiarDocente, motivoNoBaja, motivoNoCambioRol, type RolDocente } from '@garona/reglas-escenarios';
import { desbloquear, generarCodigo } from '../acceso';
import { Carga } from '../carga';
import { anotacion, fila, filas, str } from '../db';
import { booleano, json, noTrobat, regla, texto, uno, type Cuerpo } from '../http';
import type { Ruta } from '../comun';
import type { Ctx } from '../tipos';

/*
 * Administración de cuentas del profesorado (rol admin): lista con el estado del acceso, alta, cambio de
 * nombre y rol, baja y vuelta, código de activación (6 cifras, 72 h, un solo uso; también para «restablir
 * eth PIN») y desbloqueo antes de tiempo. Las comprobaciones (datos, última administración, tutorías y
 * responsables pendientes) son reglas del paquete.
 */

/** GET /api/admin/docents */
async function docents(ctx: Ctx) {
  const rs = await filas(ctx.db, `SELECT d.id, d.nom, d.usuari, d.rol, d.actiu, c.pin_hash IS NOT NULL AS pin, c.codi_caduca, c.intents, c.bloquejat_fins
    FROM docents d LEFT JOIN credencials c ON c.docent_id = d.id ORDER BY d.actiu DESC, d.nom`);
  return json({
    docents: rs.map(r => ({
      id: String(r.id), nom: String(r.nom), usuari: String(r.usuari), rol: String(r.rol), actiu: Number(r.actiu) === 1,
      acces: Number(r.pin) === 1 ? 'actiu' : r.codi_caduca && String(r.codi_caduca) > ctx.instante ? 'codi' : 'sense',
      intents: Number(r.intents ?? 0), blocatFins: str(r.bloquejat_fins) && String(r.bloquejat_fins) > ctx.instante ? String(r.bloquejat_fins) : null,
    })),
  });
}

/** POST /api/admin/docents {nom, usuari, rol}: alta (sin acceso hasta que se genere un código). */
async function alta(ctx: Ctx, b: Cuerpo) {
  const l = limpiarDocente({ nombre: texto(b, 'nom', { max: 80 }), usuario: texto(b, 'usuari', { max: 60 }), rol: uno(b, 'rol', ROLES) });
  if (!l.ok) throw regla(l.mensaje);
  const { nombre: nom, usuario: usuari, rol } = l.datos;
  const id = ctx.uuid();
  const u = ctx.usuario!;
  await ctx.db.batch([
    ctx.db.prepare(`INSERT INTO docents (id, nom, usuari, rol) VALUES (?, ?, ?, ?)`).bind(id, nom, usuari, rol),
    anotacion(ctx.db, { id: u.id, nombre: u.nombre }, 'Docent creat', `${nom} · ${usuari} · ${rol}`, ['docent', id]),
  ]);
  return json({ ok: true, id });
}

const ROLES = ['mestre', 'direccio', 'admin'] as const;
const admins = async (ctx: Ctx) => Number((await fila(ctx.db, `SELECT count(*) AS n FROM docents WHERE rol = 'admin' AND actiu = 1`))!.n);
async function docentDe(ctx: Ctx) {
  const d = await fila(ctx.db, `SELECT id, nom, usuari, rol, actiu FROM docents WHERE id = ?`, ctx.params.id);
  if (!d) throw noTrobat('Docent non trobat.');
  return { id: String(d.id), nom: String(d.nom), usuari: String(d.usuari), rol: String(d.rol) as RolDocente, actiu: Number(d.actiu) === 1 };
}

/** POST /api/admin/docents/:id {nom, rol}: cambio de nombre y rol (el usuario no cambia: es su acceso). */
async function editar(ctx: Ctx, b: Cuerpo) {
  const d = await docentDe(ctx);
  const l = limpiarDocente({ nombre: texto(b, 'nom', { max: 80 }), usuario: d.usuari, rol: uno(b, 'rol', ROLES) });
  if (!l.ok) throw regla(l.mensaje);
  const u = ctx.usuario!;
  const m = motivoNoCambioRol(u, d.id, d.rol, l.datos.rol, await admins(ctx));
  if (m) throw regla(m);
  const cambios = [d.nom !== l.datos.nombre && `${d.nom} → ${l.datos.nombre}`, d.rol !== l.datos.rol && `${d.rol} → ${l.datos.rol}`].filter(Boolean).join(' · ');
  if (!cambios) return json({ ok: true });
  await ctx.db.batch([
    // La guarda de la última administración, también en la sentencia (dos cambios a la vez no la dejan sin nadie).
    ctx.db.prepare(`UPDATE docents SET nom = ?, rol = ? WHERE id = ? AND (? = 'admin' OR rol <> 'admin' OR (SELECT count(*) FROM docents WHERE rol = 'admin' AND actiu = 1) > 1)`)
      .bind(l.datos.nombre, l.datos.rol, d.id, l.datos.rol),
    anotacion(ctx.db, { id: u.id, nombre: u.nombre }, 'Docent modificat', `${l.datos.nombre} · ${cambios}`, ['docent', d.id]),
  ]);
  return json({ ok: true });
}

/** POST /api/admin/docents/:id/actiu {actiu}: baja (cierra sus sesiones) o vuelta (sin acceso hasta un código nuevo). */
async function actiu(ctx: Ctx, b: Cuerpo) {
  const activo = booleano(b, 'actiu');
  const d = await docentDe(ctx);
  if (d.actiu === activo) return json({ ok: true });
  const u = ctx.usuario!;
  if (!activo) {
    const c = await Carga.abrir(ctx);
    const m = motivoNoBaja(c.s, u, d.id, await admins(ctx), d.rol === 'admin');
    if (m) throw regla(m);
  }
  await ctx.db.batch([
    ctx.db.prepare(`UPDATE docents SET actiu = ? WHERE id = ?`).bind(activo ? 1 : 0, d.id),
    ...(activo ? [] : [
      ctx.db.prepare(`UPDATE sessions_auth SET revocada = 1 WHERE docent_id = ? AND revocada = 0`).bind(d.id),
      ctx.db.prepare(`UPDATE credencials SET pin_hash = NULL, pin_salt = NULL, pin_iteracions = NULL, codi_activacio_hash = NULL, codi_activacio_salt = NULL, codi_caduca = NULL WHERE docent_id = ?`).bind(d.id),
    ]),
    anotacion(ctx.db, { id: u.id, nombre: u.nombre }, activo ? 'Docent tornat d’alta' : 'Docent de baixa', d.nom, ['docent', d.id]),
  ]);
  return json({ ok: true });
}

export const RUTAS_ADMIN: Ruta[] = [
  { m: 'GET', p: '/api/admin/docents', a: 'admin', f: docents },
  { m: 'POST', p: '/api/admin/docents', a: 'admin', f: alta, max: 500 },
  { m: 'POST', p: '/api/admin/docents/:id', a: 'admin', f: editar, max: 500 },
  { m: 'POST', p: '/api/admin/docents/:id/actiu', a: 'admin', f: actiu, max: 100 },
  { m: 'POST', p: '/api/admin/docents/:id/codi', a: 'admin', f: ctx => generarCodigo(ctx, ctx.params.id), max: 100 },
  { m: 'POST', p: '/api/admin/docents/:id/desblocar', a: 'admin', f: ctx => desbloquear(ctx, ctx.params.id), max: 100 },
];
