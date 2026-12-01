import { normalizarUsuario } from '@garona/acceso';
import { desbloquear, generarCodigo } from '../acceso';
import { anotacion, filas, str } from '../db';
import { invalid, json, texto, uno, type Cuerpo } from '../http';
import type { Ruta } from '../comun';
import type { Ctx } from '../tipos';

/*
 * Administración de cuentas del profesorado (rol admin): lista con el estado del acceso, alta,
 * código de activación (6 cifras, 72 h, un solo uso) y desbloqueo antes de tiempo.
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
  const nom = texto(b, 'nom', { max: 80 }).trim();
  const usuari = normalizarUsuario(texto(b, 'usuari', { max: 60 }));
  const rol = uno(b, 'rol', ['mestre', 'direccio', 'admin'] as const);
  if (!nom) throw invalid('Manque eth nòm.');
  if (!/^[a-z0-9._-]{2,60}$/.test(usuari)) throw invalid('Usatgèr non valid (letres, chifres, punt, guion).');
  const id = ctx.uuid();
  const u = ctx.usuario!;
  await ctx.db.batch([
    ctx.db.prepare(`INSERT INTO docents (id, nom, usuari, rol) VALUES (?, ?, ?, ?)`).bind(id, nom, usuari, rol),
    anotacion(ctx.db, { id: u.id, nombre: u.nombre }, 'Docent creat', `${nom} · ${usuari} · ${rol}`, ['docent', id]),
  ]);
  return json({ ok: true, id });
}

export const RUTAS_ADMIN: Ruta[] = [
  { m: 'GET', p: '/api/admin/docents', a: 'admin', f: docents },
  { m: 'POST', p: '/api/admin/docents', a: 'admin', f: alta, max: 500 },
  { m: 'POST', p: '/api/admin/docents/:id/codi', a: 'admin', f: ctx => generarCodigo(ctx, ctx.params.id), max: 100 },
  { m: 'POST', p: '/api/admin/docents/:id/desblocar', a: 'admin', f: ctx => desbloquear(ctx, ctx.params.id), max: 100 },
];
