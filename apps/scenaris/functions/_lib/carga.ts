import {
  ETAPAS, fechaLocal, soloAlumnadoActivo, FORMAS_CARATULA, ICONOS_ESCENARIO, MODO_MEDIA_POR_DEFECTO, NIVELES, type Alumno, type Ajuste, type Clase, type Docente, type DocumentoTexto, type Eleccion, type Escenario,
  type EstadoEscenaris, type Etapa, type FormaCaratula, type IconoEscenario, type Indicador, type Nivel, type Nota, type Participacion, type Rubrica, type RolDocente, type Sustitucion, type Trimestre,
  type TurnoEleccion, type VersionTexto,
} from '@garona/reglas-escenarios';
import { filas, filasEn, str, type R } from './db';
import { ErrorApi } from './http';
import type { Ctx } from './tipos';

/*
 * Carga por partes del estado que necesita cada petición (ADR 0009). El catálogo del curso actual
 * (trimestres, clases, alumnado matriculado, profesorado activo, escenarios, rúbricas, turnos y
 * configuración) es pequeño y se lee siempre, en un solo lote. Lo demás (elecciones, evaluaciones con
 * sus notas, textos, informes, ajustes, histórico) se lee filtrado por alumno, clase, trimestre o turno.
 */

/**
 * Condición SQL de «alumno activo» (`alumnes.actiu = 1`) sobre una columna con el id del alumno: la usan las
 * consultas que cuentan sin pasar por el estado (alumnos por clase, ¿hay elecciones por enlazar?). Es la misma
 * definición que `s.alumnos` (+ `soloAlumnadoActivo`) en el estado.
 */
export const alumneActiu = (col: string) => `${col} IN (SELECT id FROM alumnes WHERE actiu = 1)`;

const PLAZA: Record<string, Eleccion['plaza']> = { normal: 'normal', quarta: 'cuarta', direccio: 'administracion' };
export const PLAZA_BD: Record<Eleccion['plaza'], string> = { normal: 'normal', cuarta: 'quarta', administracion: 'direccio' };
const lista = (v: unknown): string[] => {
  try {
    const x = JSON.parse(String(v ?? '[]')) as unknown;
    return Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string') : [];
  } catch {
    return [];
  }
};
/** Icono guardado; uno que esta versión no conoce se ve como la estrella genérica. */
const icono = (v: unknown): IconoEscenario => ((ICONOS_ESCENARIO as readonly string[]).includes(String(v)) ? String(v) as IconoEscenario : 'estela');
/** Descriptores de nivel (JSON de 4 textos) o nada. */
const descriptores = (v: unknown): Pick<Indicador, 'descriptores'> => {
  const d = v === null || v === undefined ? [] : lista(v);
  return d.length === 4 ? { descriptores: d as [string, string, string, string] } : {};
};
export const notaDeBd = (v: unknown): Nota => (Number(v) === 0 ? 'NO' : Number(v));
export const notaABd = (v: Nota) => (v === 'NO' ? 0 : v);

/** Alumno: nombre completo para mostrar y, si los apellidos van aparte (altas de la consola), sus partes. */
const aAlumno = (r: R, usuarios: boolean): Alumno => {
  const nom = String(r.nom);
  const cognoms = String(r.cognoms ?? '').trim();
  return {
    id: String(r.id), nombre: cognoms ? `${nom} ${cognoms}` : nom, claseId: String(r.classe_id),
    ...(cognoms ? { nombrePila: nom, apellidos: cognoms } : {}), ...(usuarios && r.usuari ? { usuario: String(r.usuari) } : {}),
  };
};

const aEleccion = (r: R): Eleccion => ({
  id: String(r.id), alumnoId: String(r.alumne_id), claseId: String(r.classe_id), trimestreId: String(r.trimestre_id), turno: Number(r.torn),
  escenarioId: str(r.escenari_id), origen: r.origen === 'Alumne' ? 'Alumne' : 'Mèstre', estado: String(r.estat) as Eleccion['estado'],
  plaza: PLAZA[String(r.placa)] ?? 'normal', ...(r.motiu ? { motivo: String(r.motiu) } : {}), autorId: str(r.autor_id), at: String(r.creat),
  ...(r.substitucio_de ? { sustituyeA: String(r.substitucio_de) } : {}),
});
const aParticipacion = (r: R): Participacion => ({
  id: String(r.id), eleccionId: String(r.eleccio_id), alumnoId: String(r.alumne_id), trimestreId: String(r.trimestre_id), turno: Number(r.torn),
  escenarioId: String(r.escenari_id), rubricaId: str(r.rubrica_id), responsables: lista(r.responsables),
  estado: String(r.estat) as Participacion['estado'], ...(r.estat_anterior ? { estadoAnterior: String(r.estat_anterior) as Participacion['estado'] } : {}), notas: {},
  ...(r.avaluat_per ? { autorId: String(r.avaluat_per), sustituyeA: str(r.substitucio_de) } : {}),
});
const aDocumento = (r: R): DocumentoTexto => ({
  alumnoId: String(r.alumne_id), trimestreId: String(r.trimestre_id), texto: String(r.texte), revision: Number(r.revisio),
  estado: String(r.estat) as DocumentoTexto['estado'], textoFamilias: str(r.texte_families), ...(r.validat_per ? { validadoPor: String(r.validat_per) } : {}),
});
const aVersion = (r: R): VersionTexto => ({
  id: String(r.id), alumnoId: String(r.alumne_id), trimestreId: String(r.trimestre_id), turno: Number(r.torn), autorId: String(r.autor_id),
  texto: String(r.texte), revision: Number(r.revisio), at: String(r.at), ...(r.substitucio_de ? { sustituyeA: String(r.substitucio_de) } : {}),
});
const aSustitucion = (r: R): Sustitucion => ({
  id: String(r.id), titularId: String(r.titular_id), sustitutoId: String(r.substitut_id), inicio: String(r.inici), finPrevista: str(r.fi_prevista), fin: str(r.fi),
});
const aAjuste = (r: R): Ajuste => ({
  alumnoId: String(r.alumne_id), trimestreId: String(r.trimestre_id), objetivo: String(r.objectiu), valor: Number(r.valor), motivo: String(r.motiu),
  autor: String(r.autor), calculada: r.calculada === null || r.calculada === undefined ? null : Number(r.calculada),
});

export class Carga {
  readonly ctx: Ctx;
  s: EstadoEscenaris;
  private constructor(ctx: Ctx, s: EstadoEscenaris) {
    this.ctx = ctx;
    this.s = s;
  }

  /**
   * Catálogo del curso actual. `usuarios`: incluir el usuario escolar del alumnado (solo dirección);
   * `bajas`: también el alumnado de baja del curso (consola de la dirección).
   */
  static async abrir(ctx: Ctx, op: { usuarios?: boolean; bajas?: boolean } = {}): Promise<Carga> {
    const db = ctx.db;
    const curso = await db.prepare(`SELECT id, nom FROM cursos WHERE estat = 'Actiu'`).first<R>();
    if (!curso) throw new ErrorApi(409, 'sense_curs', 'Non i a cap cors actiu.');
    const c = String(curso.id);
    const [tri, cla, alu, doc, esc, eta, rub, ind, tor, cfg, sub] = await db.batch([
      db.prepare(`SELECT * FROM trimestres WHERE curs_id = ? ORDER BY numero`).bind(c),
      db.prepare(`SELECT * FROM classes WHERE curs_id = ?`).bind(c),
      db.prepare(`SELECT a.id, a.nom, a.cognoms, a.usuari, a.actiu, m.classe_id FROM alumnes a JOIN matricules m ON m.alumne_id = a.id
        WHERE m.curs_id = ? AND (a.actiu = 1 OR ? = 1) ORDER BY m.classe_id, m.ordre, a.nom`).bind(c, op.bajas ? 1 : 0),
      db.prepare(`SELECT id, nom, rol FROM docents WHERE actiu = 1 ORDER BY nom`),
      db.prepare(`SELECT e.*, k.versio AS caratula FROM escenaris e LEFT JOIN caratules k ON k.escenari_id = e.id ORDER BY e.nom`),
      db.prepare(`SELECT * FROM escenaris_etapa`),
      db.prepare(`SELECT * FROM rubriques`),
      db.prepare(`SELECT i.* FROM indicadors i JOIN rubriques r ON r.id = i.rubrica_id WHERE r.activa = 1
        OR r.id IN (SELECT DISTINCT p.rubrica_id FROM participacions p JOIN trimestres t ON t.id = p.trimestre_id WHERE t.curs_id = ? AND p.rubrica_id IS NOT NULL)
        ORDER BY i.rubrica_id, i.ordre`).bind(c),
      db.prepare(`SELECT t.* FROM torns t JOIN trimestres tr ON tr.id = t.trimestre_id WHERE tr.curs_id = ? ORDER BY tr.numero, t.numero`).bind(c),
      db.prepare(`SELECT clau, valor FROM configuracio`),
      // Bajas temporales del curso (pocas filas; con su historial): deciden quién es tutor o responsable hoy.
      db.prepare(`SELECT * FROM substitucions WHERE curs_id = ? ORDER BY inici`).bind(c),
    ]);
    const res = (x: D1Result) => x.results as R[];
    const trimestres: Trimestre[] = res(tri).map(r => ({
      id: String(r.id), nombre: String(r.nom), numero: Number(r.numero) as 1 | 2 | 3, cerrado: r.estat === 'Barrat', modo: r.mode === 'escrita' ? 'escrita' : 'rubrica',
      ...(r.estat === 'Barrat' && r.barrat_at ? { cerradoAt: String(r.barrat_at), cerradoPor: str(r.barrat_per) ?? undefined } : {}),
    }));
    const clases: Clase[] = res(cla).map(r => ({ id: String(r.id), nombre: String(r.nom), nivel: String(r.nivell) as Nivel, grupo: String(r.grup), tutorId: str(r.tutor_id) }))
      .sort((a, b) => NIVELES.indexOf(a.nivel) - NIVELES.indexOf(b.nivel) || a.grupo.localeCompare(b.grupo));
    const orden = new Map(clases.map((x, i) => [x.id, i]));
    const todos = res(alu).map(r => ({ activo: Number(r.actiu) === 1, a: aAlumno(r, !!op.usuarios) }))
      .sort((a, b) => (orden.get(a.a.claseId) ?? 0) - (orden.get(b.a.claseId) ?? 0));
    const alumnos = todos.filter(x => x.activo).map(x => x.a);
    const docentes: Docente[] = res(doc).map(r => ({ id: String(r.id), nombre: String(r.nom), rol: String(r.rol) as RolDocente }));
    const etapas = res(eta);
    const escenarios: Escenario[] = res(esc).map(r => {
      const responsables: Partial<Record<Etapa, string[]>> = {};
      for (const e of etapas.filter(x => x.escenari_id === r.id)) {
        const et = String(e.etapa) as Etapa;
        if (ETAPAS.includes(et)) responsables[et] = lista(e.responsables);
      }
      return {
        id: String(r.id), nombre: String(r.nom), color: String(r.color), icono: icono(r.icona), emoji: String(r.emoji), descripcion: String(r.descripcio), espacio: String(r.espai),
        activo: Number(r.actiu) === 1, responsables, caratula: str(r.caratula),
      };
    });
    const inds = res(ind);
    const rubricas: Rubrica[] = res(rub).filter(r => inds.some(i => i.rubrica_id === r.id) || Number(r.activa) === 1).map(r => ({
      id: String(r.id), etapa: String(r.etapa) as Etapa, version: Number(r.versio), nombre: String(r.nom), activa: Number(r.activa) === 1,
      indicadores: inds.filter(i => i.rubrica_id === r.id).map((i): Indicador => ({
        id: String(i.id), codigo: String(i.codi), texto: String(i.texte), bloque: String(i.bloc), bloqueTitulo: String(i.bloc_titol),
        area: String(i.area), areaTitulo: String(i.area_titol), ...descriptores(i.descriptors),
      })),
    }));
    const turnos: TurnoEleccion[] = res(tor).map(r => ({
      id: String(r.id), trimestreId: String(r.trimestre_id), numero: Number(r.numero), nombre: String(r.nom), abierto: Number(r.obert_alumnat) === 1,
      estado: Number(r.obert_alumnat) === 1 ? 'Dubèrt' : r.estat === 'Acabat' ? 'Acabat' : 'Pròxim',
      niveles: lista(r.nivells).filter((n): n is Nivel => (NIVELES as readonly string[]).includes(n)), escenarios: lista(r.escenaris),
    }));
    const conf = Object.fromEntries(res(cfg).map(r => [String(r.clau), String(r.valor)]));
    return new Carga(ctx, {
      curso: { id: c, nombre: String(curso.nom) }, hoy: fechaLocal(ctx.instante), sustituciones: res(sub).map(aSustitucion), trimestres, clases, alumnos, ...(op.bajas ? { bajas: todos.filter(x => !x.activo).map(x => x.a) } : {}),
      docentes, escenarios, rubricas, turnos,
      elecciones: [], historico: [], participaciones: [], versiones: [], documentos: [], ajustes: [],
      config: {
        modoMedia: conf.mode_mitjana === 'celdas' ? 'celdas' : MODO_MEDIA_POR_DEFECTO,
        formaCaratula: (FORMAS_CARATULA as readonly string[]).includes(conf.forma_caratula) ? conf.forma_caratula as FormaCaratula : 'adhesiu',
      },
      registro: [],
    });
  }

  /**
   * Tras cada lectura: fuera todo lo del alumnado de baja (también sus plazas: la base, desde 0009, solo cuenta el activo).
   * La misma regla que aplica la demo (`soloAlumnadoActivo`): recuentos y listas salen de las mismas filas.
   */
  private activos() {
    this.s = soloAlumnadoActivo(this.s);
    return this;
  }

  private get trimestresCurso() { return new Set(this.s.trimestres.map(t => t.id)); }

  /**
   * Elecciones con un filtro SQL sobre `eleccions e`. Las de trimestres de otros cursos van al histórico
   * (solo alumno, escenario y curso: «JA REALIZAT»).
   */
  async elecciones(donde: string, ...p: (string | number)[]) {
    const rs = await filas(this.ctx.db, `SELECT e.*, c.nom AS curs FROM eleccions e JOIN trimestres t ON t.id = e.trimestre_id JOIN cursos c ON c.id = t.curs_id WHERE ${donde}`, ...p);
    const actual = this.trimestresCurso;
    for (const r of rs) {
      if (actual.has(String(r.trimestre_id))) {
        if (!this.s.elecciones.some(e => e.id === r.id)) this.s.elecciones.push(aEleccion(r));
      } else if (r.escenari_id && !this.s.historico.some(h => h.alumnoId === r.alumne_id && h.escenarioId === r.escenari_id)) {
        this.s.historico.push({ alumnoId: String(r.alumne_id), escenarioId: String(r.escenari_id), curso: String(r.curs) });
      }
    }
    return this.activos();
  }

  /** Evaluaciones (con sus notas) con un filtro SQL sobre `participacions p`. */
  async participaciones(donde: string, ...p: (string | number)[]) {
    const rs = await filas(this.ctx.db, `SELECT p.* FROM participacions p WHERE ${donde}`, ...p);
    const nuevas = rs.map(aParticipacion).filter(x => !this.s.participaciones.some(y => y.id === x.id));
    if (nuevas.length) {
      const notas = await filasEn(this.ctx.db, `SELECT participacio_id, indicador_id, valor FROM notes WHERE participacio_id IN (?#)`, nuevas.map(x => x.id));
      const por = new Map(nuevas.map(x => [x.id, x]));
      for (const n of notas) {
        const x = por.get(String(n.participacio_id));
        if (x) x.notas[String(n.indicador_id)] = notaDeBd(n.valor);
      }
      this.s.participaciones.push(...nuevas);
    }
    return this.activos();
  }

  /** Informes, versiones del texto y ajustes de unos alumnos en el curso actual. */
  async textos(alumnoIds: readonly string[]) {
    if (!alumnoIds.length) return this;
    const tris = [...this.trimestresCurso];
    const enCurso = `trimestre_id IN (${tris.map(() => '?').join(',')})`;
    const [docs, vers, ajs] = await Promise.all([
      filasEn(this.ctx.db, `SELECT * FROM informes WHERE ${enCurso} AND alumne_id IN (?#)`, alumnoIds, ...tris),
      filasEn(this.ctx.db, `SELECT * FROM versions_text WHERE ${enCurso} AND alumne_id IN (?#) ORDER BY revisio`, alumnoIds, ...tris),
      filasEn(this.ctx.db, `SELECT * FROM ajustos WHERE ${enCurso} AND alumne_id IN (?#)`, alumnoIds, ...tris),
    ]);
    const k = (x: { alumnoId: string; trimestreId: string }) => `${x.alumnoId}|${x.trimestreId}`;
    for (const d of docs.map(aDocumento)) if (!this.s.documentos.some(x => k(x) === k(d))) this.s.documentos.push(d);
    for (const v of vers.map(aVersion)) if (!this.s.versiones.some(x => x.id === v.id)) this.s.versiones.push(v);
    for (const a of ajs.map(aAjuste)) if (!this.s.ajustes.some(x => k(x) === k(a) && x.objetivo === a.objetivo)) this.s.ajustes.push(a);
    return this.activos();
  }

  /** Lo necesario para decidir una elección: plazas del nivel en ese turno y todo el historial del alumno. */
  async paraEleccion(alumnoId: string, trimestreId: string, turno: number) {
    const a = this.s.alumnos.find(x => x.id === alumnoId);
    if (!a) throw new ErrorApi(404, 'no_trobat', 'Alumne non trobat.');
    const nivel = this.s.clases.find(c => c.id === a.claseId)!.nivel;
    await this.elecciones(`e.trimestre_id = ? AND e.torn = ? AND e.classe_id IN (SELECT id FROM classes WHERE curs_id = ? AND nivell = ?)`, trimestreId, turno, this.s.curso.id, nivel);
    await this.elecciones(`e.alumne_id = ?`, alumnoId);
    await this.participaciones(`p.alumne_id = ? AND p.trimestre_id = ?`, alumnoId, trimestreId);
    await this.textos([alumnoId]);
    return this;
  }

  /** Una evaluación y todo lo de su alumno en ese trimestre (informe, textos, otras evaluaciones). */
  async paraParticipacion(id: string) {
    const r = await filas(this.ctx.db, `SELECT alumne_id, trimestre_id FROM participacions WHERE id = ?`, id);
    if (!r.length) throw new ErrorApi(404, 'no_trobat', 'Avaloracion non trobada.');
    await this.paraAlumno(String(r[0].alumne_id), String(r[0].trimestre_id));
    return this.s.participaciones.find(p => p.id === id)!;
  }

  async paraAlumno(alumnoId: string, trimestreId: string) {
    if (!this.s.alumnos.some(a => a.id === alumnoId)) throw new ErrorApi(404, 'no_trobat', 'Alumne non trobat.');
    await this.participaciones(`p.alumne_id = ? AND p.trimestre_id = ?`, alumnoId, trimestreId);
    await this.elecciones(`e.alumne_id = ? AND e.trimestre_id = ?`, alumnoId, trimestreId);
    await this.textos([alumnoId]);
    return this;
  }

  /** Versión de cada fila de participación leída (para guardas de concurrencia). */
  async modificadas(ids: readonly string[]) {
    return new Map((await filasEn(this.ctx.db, `SELECT id, modificat FROM participacions WHERE id IN (?#)`, ids)).map(r => [String(r.id), String(r.modificat)]));
  }
}
