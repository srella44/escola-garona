import type { Eleccion, EstadoEscenaris, Participacion } from '@garona/reglas-escenarios';
import { PLAZA_BD, notaABd } from './carga';
import { anotacion } from './db';
import { conflicte, regla } from './http';
import type { Ctx } from './tipos';

/*
 * Guardar = comparar el estado antes y después de una regla del paquete y escribir SOLO las filas que
 * cambian, en un único `db.batch` (D1 lo ejecuta como una transacción: todo o nada). La base repite las
 * reglas duras (índices únicos, triggers de cupo, trimestre barrado, evaluación acabada): si otra petición
 * se ha adelantado, el lote entero falla y la respuesta es 409 sin escribir nada.
 */

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function diff<T>(antes: EstadoEscenaris, despues: EstadoEscenaris, lista: (s: EstadoEscenaris) => T[], clave: (x: NoInfer<T>) => string) {
  const a = new Map(lista(antes).map(x => [clave(x), x]));
  const d = new Map(lista(despues).map(x => [clave(x), x]));
  const nuevos: T[] = [], cambiados: [T, T][] = [], borrados: T[] = [];
  for (const [k, x] of d) {
    const y = a.get(k);
    if (!y) nuevos.push(x);
    else if (!igual(x, y)) cambiados.push([y, x]);
  }
  for (const [k, y] of a) if (!d.has(k)) borrados.push(y);
  return { nuevos, cambiados, borrados };
}

const k2 = (x: { alumnoId: string; trimestreId: string }) => `${x.alumnoId}|${x.trimestreId}`;

/** Sentencias que llevan `antes` a `despues` (en el orden que piden las claves foráneas y los triggers). */
export function sentenciasCambios(ctx: Ctx, antes: EstadoEscenaris, despues: EstadoEscenaris, actor: { id: string | null; nombre: string }): D1PreparedStatement[] {
  const db = ctx.db;
  const t = ctx.instante;
  const out: D1PreparedStatement[] = [];
  const cierres: D1PreparedStatement[] = [];

  // Trimestres: reabrir primero; barrar al final (después de lo demás del lote).
  for (const [a, d] of diff(antes, despues, s => s.trimestres, x => x.id).cambiados) {
    if (a.cerrado === d.cerrado) continue;
    const st = db.prepare(`UPDATE trimestres SET estat = ? WHERE id = ?`).bind(d.cerrado ? 'Barrat' : 'Obèrt', d.id);
    if (d.cerrado) cierres.push(st); else out.push(st);
  }
  if (!igual(antes.config, despues.config)) {
    out.push(db.prepare(`INSERT INTO configuracio (clau, valor) VALUES ('enlac', ?), ('mode_mitjana', ?) ON CONFLICT (clau) DO UPDATE SET valor = excluded.valor`)
      .bind(despues.config.enlace ? '1' : '0', despues.config.modoMedia));
  }
  const turnos = diff(antes, despues, s => s.turnos, x => x.id);
  for (const x of turnos.nuevos) {
    out.push(db.prepare(`INSERT INTO torns (id, trimestre_id, numero, nom, obert_alumnat, nivells, escenaris) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(x.id, x.trimestreId, x.numero, x.nombre, x.abierto ? 1 : 0, JSON.stringify(x.niveles), JSON.stringify(x.escenarios)));
  }
  for (const [, x] of turnos.cambiados) {
    out.push(db.prepare(`UPDATE torns SET nom = ?, obert_alumnat = ?, nivells = ?, escenaris = ? WHERE id = ?`)
      .bind(x.nombre, x.abierto ? 1 : 0, JSON.stringify(x.niveles), JSON.stringify(x.escenarios), x.id));
  }
  if (turnos.borrados.length) throw regla('Es torns non s’esborren.');

  const parts = diff(antes, despues, s => s.participaciones, x => x.id);
  const elecs = diff(antes, despues, s => s.elecciones, x => x.id);
  for (const p of parts.borrados) out.push(db.prepare(`DELETE FROM participacions WHERE id = ?`).bind(p.id));
  for (const e of elecs.borrados) out.push(db.prepare(`DELETE FROM eleccions WHERE id = ?`).bind(e.id));
  const filaEleccion = (e: Eleccion) => [e.alumnoId, e.claseId, e.trimestreId, e.turno, e.escenarioId, e.origen, e.estado, PLAZA_BD[e.plaza], e.motivo ?? null, e.autorId ?? null] as const;
  for (const e of elecs.nuevos) {
    out.push(db.prepare(`INSERT INTO eleccions (id, alumne_id, classe_id, trimestre_id, torn, escenari_id, origen, estat, placa, motiu, autor_id, creat, modificat)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(e.id, ...filaEleccion(e), e.at ?? t, t));
  }
  for (const [, e] of elecs.cambiados) {
    out.push(db.prepare(`UPDATE eleccions SET alumne_id = ?, classe_id = ?, trimestre_id = ?, torn = ?, escenari_id = ?, origen = ?, estat = ?, placa = ?, motiu = ?, autor_id = ?,
      creat = ?, modificat = ? WHERE id = ?`).bind(...filaEleccion(e), e.at ?? t, t, e.id));
  }
  const filaPart = (p: Participacion) => [p.eleccionId, p.alumnoId, p.trimestreId, p.turno, p.escenarioId, p.rubricaId, JSON.stringify(p.responsables), p.estado, p.estadoAnterior ?? null] as const;
  for (const p of parts.nuevos) {
    out.push(db.prepare(`INSERT INTO participacions (id, eleccio_id, alumne_id, trimestre_id, torn, escenari_id, rubrica_id, responsables, estat, estat_anterior, modificat)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pendent', ?, ?)`).bind(p.id, ...filaPart(p).slice(0, 7), p.estadoAnterior ?? null, t));
  }
  // Notas antes de cambiar el estado (cerrar = rellenar con «Non avalorat» y después «Acabada»).
  const notas = (p: Participacion, prev: Participacion | undefined) => {
    for (const [ind, v] of Object.entries(p.notas)) {
      if (prev?.notas[ind] === v) continue;
      out.push(db.prepare(`INSERT INTO notes (participacio_id, indicador_id, valor) VALUES (?, ?, ?) ON CONFLICT (participacio_id, indicador_id) DO UPDATE SET valor = excluded.valor`)
        .bind(p.id, ind, notaABd(v)));
    }
    for (const ind of Object.keys(prev?.notas ?? {})) {
      if (!(ind in p.notas)) out.push(db.prepare(`DELETE FROM notes WHERE participacio_id = ? AND indicador_id = ?`).bind(p.id, ind));
    }
  };
  for (const p of parts.nuevos) notas(p, undefined);
  for (const [a, p] of parts.cambiados) notas(p, a);
  for (const p of parts.nuevos.filter(x => x.estado !== 'Pendent')) {
    out.push(db.prepare(`UPDATE participacions SET estat = ? WHERE id = ?`).bind(p.estado, p.id));
  }
  for (const [a, p] of parts.cambiados) {
    const { notas: _na, ...restoA } = a;
    const { notas: _np, ...restoP } = p;
    if (igual(restoA, restoP)) continue;
    out.push(db.prepare(`UPDATE participacions SET eleccio_id = ?, alumne_id = ?, trimestre_id = ?, torn = ?, escenari_id = ?, rubrica_id = ?, responsables = ?, estat = ?,
      estat_anterior = ?, modificat = ? WHERE id = ?`).bind(...filaPart(p), t, p.id));
  }

  const docs = diff(antes, despues, s => s.documentos, x => k2(x));
  // Versiones antes que el informe: la revisión única por alumno y trimestre hace de guarda (dos guardados a la vez → 409).
  for (const v of diff(antes, despues, s => s.versiones, x => x.id).nuevos) {
    out.push(db.prepare(`INSERT INTO versions_text (id, alumne_id, trimestre_id, torn, autor_id, texte, revisio, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(v.id, v.alumnoId, v.trimestreId, v.turno, v.autorId, v.texto, v.revision, v.at));
  }
  for (const d of [...docs.nuevos, ...docs.cambiados.map(([, x]) => x)]) {
    out.push(db.prepare(`INSERT INTO informes (alumne_id, trimestre_id, texte, revisio, estat, texte_families, validat_per, modificat) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (alumne_id, trimestre_id) DO UPDATE SET texte = excluded.texte, revisio = excluded.revisio, estat = excluded.estat,
      texte_families = excluded.texte_families, validat_per = excluded.validat_per, modificat = excluded.modificat`)
      .bind(d.alumnoId, d.trimestreId, d.texto, d.revision, d.estado, d.textoFamilias, d.validadoPor ?? null, t));
  }
  const ajs = diff(antes, despues, s => s.ajustes, x => `${k2(x)}|${x.objetivo}`);
  for (const a of [...ajs.nuevos, ...ajs.cambiados.map(([, x]) => x)]) {
    out.push(db.prepare(`INSERT INTO ajustos (alumne_id, trimestre_id, objectiu, valor, motiu, autor, calculada, modificat) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (alumne_id, trimestre_id, objectiu) DO UPDATE SET valor = excluded.valor, motiu = excluded.motiu, autor = excluded.autor,
      calculada = excluded.calculada, modificat = excluded.modificat`).bind(a.alumnoId, a.trimestreId, a.objetivo, a.valor, a.motivo, a.autor, a.calculada, t));
  }
  for (const a of ajs.borrados) out.push(db.prepare(`DELETE FROM ajustos WHERE alumne_id = ? AND trimestre_id = ? AND objectiu = ?`).bind(a.alumnoId, a.trimestreId, a.objetivo));

  // Registro: las entradas nuevas (la regla las pone delante).
  const nuevas = despues.registro.slice(0, Math.max(0, despues.registro.length - antes.registro.length));
  for (const r of [...nuevas].reverse()) out.push(anotacion(db, { id: actor.id, nombre: r.quien || actor.nombre }, r.accion, r.detalle));
  return [...out, ...cierres];
}

type ResultadoRegla = { ok: true; estado: EstadoEscenaris } | { ok: false; mensaje: string; conflicto?: unknown };

/**
 * Patrón de cada escritura: estado cargado → regla pura del paquete → si la regla rechaza, 422 (o 409 si
 * es un conflicto de concurrencia) con su mensaje → si no, guardar los cambios en un solo lote, con las
 * `guardas` (sentencias que fallan si algo cambió desde la lectura) delante.
 */
export async function ejecutar<T extends ResultadoRegla>(ctx: Ctx, antes: EstadoEscenaris, r: T, actor: { id: string | null; nombre: string }, guardas: D1PreparedStatement[] = []):
Promise<Extract<T, { ok: true }>> {
  if (!r.ok) throw r.conflicto ? conflicte(r.mensaje) : regla(r.mensaje);
  const st = sentenciasCambios(ctx, antes, r.estado, actor);
  if (st.length) await ctx.db.batch([...guardas, ...st]);
  return r as Extract<T, { ok: true }>;
}
