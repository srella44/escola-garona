/*
 * Migración Zite → D1 `aee` (fase 6 de docs/plan-aee.md). Genérico y SIN datos: recibe el
 * volcado de las tablas de Zite (un objeto por tabla, con los nombres de campo visibles en Zite)
 * y devuelve el estado de @garona/reglas-aee con ids nuevos (uuid), el mapa id Zite → id nuevo,
 * los hallazgos para el informe y, aparte, los IBAN (que NUNCA van al SQL: se cifran al cargar,
 * con la clave de producción, por la API; ver docs/despliegue-aee.md).
 *
 * El SQL se produce pasando el estado por la misma capa de guardado del servidor en modo
 * «migracio» (como scripts/sembrar.ts): los triggers y las claves únicas de D1 se cumplen igual.
 * Modo «migracio» = única excepción a «una liquidación nueva solo en Borrador o Enviada»: las
 * liquidaciones ya revisadas o pagadas en Zite se cargan con su instantánea congelada, y van al
 * final del lote para que los triggers de mes cerrado no rechacen sus sesiones.
 *
 * Unidades de Zite: en las tablas de monitores (Activitats.Tarifa, Monitors.Preu Hora,
 * Registres.Import, Ajustos.Import, Liquidacions.Total Tancat, Substitucions.Tarifa) el dinero va
 * en EUROS con decimales y la duración en HORAS («Ores»); en las tablas de familias (AEE *) en
 * CÉNTIMOS. Aquí todo pasa a céntimos y minutos enteros.
 *
 * Lo ejecuta scripts/migrar-zite-cli.js (lectura de ficheros) y lo prueba test/migracio.test.ts
 * con datos FICTICIOS.
 */
import {
  claveAlumno, claveConcepto, claveSesion, esFecha, esHora, familiasConDeuda, importeSesion, mesDe, mesTxt,
  minutosEntre, normalizar, PACK_ID, pagoSesion, planCargos, resumenCobros, resumenesMes, revisarTarifas, saldoConcepto, SOCIO_ID, sumarDias,
} from '@garona/reglas-aee';
import type {
  Actividad, Ahora, Ajuste, Alumno, Asignacion, Asistencia, Cobro, Concepto, ConfigTemporada, EstadoAee, Franja, Frecuencia, Horario, Inscripcion,
  Instantanea, Liquidacion, Metodo, Monitor, NoLectivo, Prueba, Rol, Sesion, Socio, SubstitucionTemporal, Tarifa, Temporada, TipoSesion, TipoTarifa,
} from '@garona/reglas-aee';
import { Carga, filas } from '../functions/_lib/carga';
import { generarPendientes } from '../functions/_lib/generacion';
import { guardar } from '../functions/_lib/guardar';
import { ahoraMadrid } from '../functions/_lib/tiempo';
import type { Ctx, Env } from '../functions/_lib/tipos';

/* ---------------------------------------------------------------- Entrada */

export type FilaZite = Record<string, unknown>;
export type Volcado = Record<string, FilaZite[]>;

/** Tablas de Zite que se leen (nombre visible en Zite = nombre del fichero del volcado). */
export const TABLAS = {
  temporades: 'Temporades', activitats: 'Activitats', monitors: 'Monitors', registres: 'Registres', liquidacions: 'Liquidacions', ajustos: 'Ajustos',
  noLectius: 'Dies Non Lectius', substitucions: 'Substitucions Temporals', parametres: 'AEPI Parametres', avisos: 'AEE Avisos', alumnes: 'AEE Students',
  arxius: 'AEE Student Archives', socis: 'AEE Socis', inscripcions: 'AEE Inscripcions', conceptes: 'AEE Conceptes', cobraments: 'AEE Cobraments',
  assistencia: 'AEE Assistencia', proves: 'AEE Proves', tarifes: 'AEE Tarifes', historial: 'AEPI Historial', sessionsAuth: 'AEPI Sessions',
} as const;

/** Acepta un array de objetos o `{columns, rows}` (volcado compacto por columnas). */
export function normalizarTabla(x: unknown): FilaZite[] {
  if (Array.isArray(x)) return x as FilaZite[];
  if (x && typeof x === 'object' && Array.isArray((x as { columns?: unknown }).columns) && Array.isArray((x as { rows?: unknown }).rows)) {
    const { columns, rows } = x as { columns: string[]; rows: unknown[][] };
    return rows.map(r => Object.fromEntries(columns.map((c, i) => [c, r[i]])));
  }
  return [];
}

/* ---------------------------------------------------------------- Salida */

export type Nivel = 'prueba' | 'inconsistencia' | 'aviso' | 'bloqueo';
export interface Hallazgo { nivel: Nivel; tabla: string; ziteId: string; texto: string; accion: string }
export interface Excluido { tabla: string; id: string; motivo: string; propuesto: boolean }
export interface Recuento { tabla: string; zite: number; migrados: number; destino: string }
/**
 * Decisiones del usuario sobre el informe. Excluidos = propuestas («no migrar») − `migrar` + `noMigrar`.
 * Claves: nombre de la tabla de Zite; valores: ids de Zite.
 */
export interface Decisiones { noMigrar?: Record<string, string[]>; migrar?: Record<string, string[]> }

export interface Migracion {
  estado: EstadoAee;
  /** tabla de Zite → id de Zite → id nuevo. */
  mapa: Record<string, Record<string, string>>;
  /** id nuevo de monitor → IBAN en claro. SECRETO: solo para el paso de carga de IBAN; nunca al SQL ni al informe. */
  ibanes: Record<string, string>;
  /** Filas para `parametres` (clave, valor). */
  parametres: [string, string][];
  hallazgos: Hallazgo[];
  excluidos: Excluido[];
  recuentos: Recuento[];
  /** Ids de Zite de los monitores con rol de administración (para identificar las cuentas a crear). */
  administradores: { ziteId: string; id: string; nombre: string; usuario: string; rol: Rol; teniaPin: boolean }[];
  /** Nombre por id de Zite (para el informe): alumnos, monitores y actividades. */
  nombres: Record<string, string>;
}

/* ---------------------------------------------------------------- Utilidades */

const txt = (v: unknown) => (v === null || v === undefined ? '' : String(v)).trim();
const dia = (v: unknown) => txt(v).slice(0, 10);
const bool = (v: unknown) => v === true || v === 'true' || v === 1 || v === '1';
const num = (v: unknown): number | null => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
/** Euros (con decimales) → céntimos. */
const cent = (v: unknown): number | null => { const n = num(v); return n === null ? null : Math.round(n * 100); };
/** Ya en céntimos. */
const entero = (v: unknown): number | null => { const n = num(v); return n === null ? null : Math.round(n); };
const lista = (v: unknown): string[] => (Array.isArray(v) ? v.map(txt) : txt(v).split(',').map(x => x.trim())).filter(Boolean);
const dias = (v: unknown) => [...new Set(lista(v).map(Number).filter(d => Number.isInteger(d) && d >= 1 && d <= 7))].sort();
const masFrecuente = (xs: number[], def: number) => {
  const c = new Map<number, number>();
  for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? def;
};

/** Nombres que suenan a prueba. Solo PROPONE: el usuario decide en el informe. */
const PRUEBA = /(^|[^\p{L}])(prueba|pruebas|proba|prova|pròva|test|tests|testing|demo|pepe|asdf|qwerty|xxx+|aaa+|fulanito|ejemplo|exemple)([^\p{L}]|$)/iu;
export const pareceDePrueba = (t: string) => !t.trim() || PRUEBA.test(normalizar(t)) || PRUEBA.test(t);
/** Motivo sin sentido (p. ej. «jk», «bb»): pista de que la operación fue una prueba. */
/** IBAN enmascarado para informes y consola: país + últimos 4 (ni dígitos de control ni entidad). */
export const mascaraIban = (iban: string) => (iban ? `${iban.slice(0, 2)}•• •••• ${iban.slice(-4)}` : '—');
const motivoRaro = (t: string) => !!t.trim() && /^[a-zñ]{1,3}$/i.test(t.trim());

const TIPO_TARIFA: Record<string, TipoTarifa> = {
  'Tarifa del monitor': 'monitor', "Tarifa per ora de l'activitat": 'activitat', 'Import fix per classe': 'fix',
};
const FRANJAS: Franja[] = ['Infantila', 'Primària', 'Tarde'];
const ROLES: Rol[] = ['Monitor', 'Administrador AEE', 'Administrador AEE + Monitor'];
const TIPOS: TipoSesion[] = ['Ordinària', 'Extraordinària', 'Recuperacion', 'Cancelada'];
const METODOS: Metodo[] = ['Efectiu', 'Transferéncia', 'D’auti'];
const NO_MANUAL = new Set(['', 'Automatic', 'Substitucion temporau', 'Fin de substitucion temporau']);

/* ---------------------------------------------------------------- Mapeo */

/**
 * `idPara(tabla, ziteId)`: id nuevo estable (el CLI lo deriva con SHA-256 del id de Zite, así el mapa y el
 * informe no cambian entre ejecuciones). Sin él, uuid aleatorio.
 */
export function mapear(entrada: Record<string, unknown>, op: { uuid: () => string; idPara?: (tabla: string, ziteId: string) => string; decisiones?: Decisiones }): Migracion {
  const V: Volcado = Object.fromEntries(Object.values(TABLAS).map(t => [t, normalizarTabla(entrada[t])]));
  const hallazgos: Hallazgo[] = [];
  const excluidos: Excluido[] = [];
  const mapa: Record<string, Record<string, string>> = {};
  const nombres: Record<string, string> = {};
  const nuevo = (tabla: string, ziteId: string) => ((mapa[tabla] ??= {})[ziteId] ??= op.idPara ? op.idPara(tabla, ziteId) : op.uuid());
  const id = (tabla: string, ziteId: string): string | undefined => mapa[tabla]?.[ziteId];
  const hallar = (nivel: Nivel, tabla: string, ziteId: string, texto: string, accion: string) => hallazgos.push({ nivel, tabla, ziteId, texto, accion });

  // Exclusiones: propuestas automáticas + decisiones del usuario.
  const propuestas = new Map<string, string>();
  const forzadas = new Set<string>();
  for (const [t, ids] of Object.entries(op.decisiones?.noMigrar ?? {})) for (const i of ids) forzadas.add(`${t}|${i}`);
  const permitidas = new Set<string>();
  for (const [t, ids] of Object.entries(op.decisiones?.migrar ?? {})) for (const i of ids) permitidas.add(`${t}|${i}`);
  const excluir = (tabla: string, ziteId: string, motivo: string) => {
    const k = `${tabla}|${ziteId}`;
    if (permitidas.has(k) || propuestas.has(k)) return;
    propuestas.set(k, motivo);
  };
  const fuera = (tabla: string, ziteId: string) => {
    const k = `${tabla}|${ziteId}`;
    return forzadas.has(k) || (propuestas.has(k) && !permitidas.has(k));
  };
  const anotarExclusiones = () => {
    for (const [k, motivo] of propuestas) {
      const [tabla, i] = [k.slice(0, k.indexOf('|')), k.slice(k.indexOf('|') + 1)];
      excluidos.push({ tabla, id: i, motivo, propuesto: true });
    }
    for (const k of forzadas) {
      if (propuestas.has(k)) continue;
      const [tabla, i] = [k.slice(0, k.indexOf('|')), k.slice(k.indexOf('|') + 1)];
      excluidos.push({ tabla, id: i, motivo: 'Decisión del usuario (decisiones.json).', propuesto: false });
    }
  };

  /* ---------- Temporada ---------- */
  const temporadasZ = V[TABLAS.temporades];
  const activas = temporadasZ.filter(t => txt(t.Estat) === 'Activa');
  if (activas.length !== 1) hallar('bloqueo', TABLAS.temporades, activas.map(t => txt(t.id)).join(','), `Hay ${activas.length} temporadas activas (se necesita exactamente 1).`, 'Dejar una sola temporada activa en Zite o elegirla en decisiones.');
  for (const t of temporadasZ.filter(x => txt(x.Estat) !== 'Activa')) hallar('aviso', TABLAS.temporades, txt(t.id), `Temporada archivada «${txt(t.Nom)}»: sus datos no se migran (la app nueva trabaja con la temporada activa).`, 'no migrar');
  const tz = activas[0] ?? temporadasZ[0] ?? { id: 'sin-temporada', Nom: 'Temporada', 'Data Inici': '2026-09-01', 'Data Fi': '2027-06-30' };
  const tzId = txt(tz.id);
  const tId = nuevo(TABLAS.temporades, tzId);
  const tInicio = dia(tz['Data Inici']);
  const tFin = dia(tz['Data Fi']);
  const enTemporada = (f: string) => f >= tInicio && f <= tFin;
  const deEstaTemporada = (f: FilaZite) => !txt(f['Season Id']) || txt(f['Season Id']) === tzId;

  /* ---------- Monitores ---------- */
  const monitoresZ = V[TABLAS.monitors];
  const usuarios = new Map<string, string>();
  for (const m of monitoresZ) {
    const zid = txt(m.id);
    nombres[zid] = txt(m.Nom);
    if (pareceDePrueba(txt(m.Nom)) || pareceDePrueba(txt(m.Usuari))) excluir(TABLAS.monitors, zid, `Nombre o usuario de prueba («${txt(m.Nom)}» / «${txt(m.Usuari)}»).`);
    const u = txt(m.Usuari).toLowerCase();
    if (usuarios.has(u)) excluir(TABLAS.monitors, zid, `Usuario repetido «${u}» (ya lo tiene otro monitor).`);
    usuarios.set(u, zid);
  }

  /* ---------- Alumnos (antes que nada que dependa de ellos) ---------- */
  const alumnosZ = V[TABLAS.alumnes];
  const archivados = new Set(V[TABLAS.arxius].filter(a => bool(a.Archived)).map(a => txt(a['Student ID'] ?? a['Student Id'])));
  const clavesAlumno = new Map<string, string>();
  for (const a of alumnosZ) {
    const zid = txt(a.id);
    const nom = txt(a['Full Name']);
    nombres[zid] = nom;
    if (!nom || !txt(a['Class Name'])) excluir(TABLAS.alumnes, zid, 'Sin nombre o sin grupo.');
    else if (pareceDePrueba(nom)) excluir(TABLAS.alumnes, zid, `Nombre de prueba («${nom}»).`);
    const k = claveAlumno(nom, txt(a['Class Name']));
    if (clavesAlumno.has(k)) excluir(TABLAS.alumnes, zid, `Duplicado de otro alumno con el mismo nombre y grupo (${clavesAlumno.get(k)}).`);
    else clavesAlumno.set(k, zid);
  }
  const alumnoExiste = new Set(alumnosZ.map(a => txt(a.id)));

  /* ---------- Actividades (nombres, para mensajes) ---------- */
  const actividadesZ = V[TABLAS.activitats];
  for (const a of actividadesZ) {
    nombres[txt(a.id)] = `${txt(a.Nom)}${txt(a.Grup) ? ` (${txt(a.Grup)})` : ''}`;
    if (pareceDePrueba(txt(a.Nom))) excluir(TABLAS.activitats, txt(a.id), `Nombre de prueba («${txt(a.Nom)}»).`);
  }
  const actividadExiste = new Set(actividadesZ.map(a => txt(a.id)));

  /* ---------- Cascadas: lo que cuelga de algo excluido o inexistente ---------- */
  const registresZ = V[TABLAS.registres];
  const sesionPorZid = new Map(registresZ.map(r => [txt(r.id), r]));
  const titularZ = (r: FilaZite) => (bool(r.Substitucio) && txt(r['Responsable Id']) ? txt(r['Responsable Id']) : txt(r['Monitor Id']));
  const monitorExiste = new Set(monitoresZ.map(m => txt(m.id)));
  for (const r of registresZ) {
    const zid = txt(r.id);
    const act = txt(r['Activitat Id']);
    if (!actividadExiste.has(act)) excluir(TABLAS.registres, zid, 'La actividad ya no existe en Zite.');
    else if (fuera(TABLAS.activitats, act)) excluir(TABLAS.registres, zid, `Actividad excluida (${nombres[act]}).`);
    for (const [rol, m] of [['titular', titularZ(r)], ['monitor', txt(r['Monitor Id'])]] as const) {
      if (!monitorExiste.has(m)) excluir(TABLAS.registres, zid, `El ${rol} de la sesión no existe en Zite.`);
      else if (fuera(TABLAS.monitors, m)) excluir(TABLAS.registres, zid, `El ${rol} de la sesión (${nombres[m]}) no se migra.`);
    }
  }
  const alumnoFuera = (al: string) => !alumnoExiste.has(al) || fuera(TABLAS.alumnes, al);
  const motivoAlumno = (al: string) => (!alumnoExiste.has(al) ? 'Alumno inexistente (borrado en Zite, historia huérfana B-19).' : `Alumno excluido (${nombres[al]}).`);
  for (const t of [TABLAS.socis, TABLAS.inscripcions, TABLAS.conceptes, TABLAS.cobraments, TABLAS.assistencia, TABLAS.proves]) {
    for (const f of V[t]) {
      const al = txt(f['Student Id']);
      if (alumnoFuera(al)) excluir(t, txt(f.id), motivoAlumno(al));
      if (!deEstaTemporada(f)) excluir(t, txt(f.id), 'De otra temporada (solo se migra la activa).');
    }
  }
  for (const t of [TABLAS.assistencia, TABLAS.proves]) {
    for (const f of V[t]) {
      const ses = txt(f['Session Id']);
      if (!sesionPorZid.has(ses)) excluir(t, txt(f.id), 'La sesión ya no existe en Zite.');
      else if (fuera(TABLAS.registres, ses)) excluir(t, txt(f.id), 'Su sesión no se migra.');
    }
  }
  for (const p of V[TABLAS.proves]) if (fuera(TABLAS.monitors, txt(p['Monitor Id']))) excluir(TABLAS.proves, txt(p.id), `Creada en una sesión de ${nombres[txt(p['Monitor Id'])]} (excluido).`);
  for (const t of [TABLAS.liquidacions, TABLAS.ajustos]) {
    for (const f of V[t]) if (!monitorExiste.has(txt(f['Monitor Id'])) || fuera(TABLAS.monitors, txt(f['Monitor Id']))) excluir(t, txt(f.id), 'Su monitor no se migra.');
  }
  for (const f of V[TABLAS.substitucions]) {
    for (const k of ['Habitual Id', 'Substitut Id', 'Activitat Id'] as const) {
      const v = txt(f[k]);
      const t = k === 'Activitat Id' ? TABLAS.activitats : TABLAS.monitors;
      if (!(k === 'Activitat Id' ? actividadExiste : monitorExiste).has(v) || fuera(t, v)) excluir(TABLAS.substitucions, txt(f.id), `${k} inexistente o excluido.`);
    }
  }
  for (const t of V[TABLAS.tarifes]) {
    const a = txt(t['Activity Id']);
    if (!a.startsWith('pack:') && txt(t.Frequency) !== 'Pack' && (!actividadExiste.has(a) || fuera(TABLAS.activitats, a))) excluir(TABLAS.tarifes, txt(t.id), 'Actividad inexistente o excluida.');
  }
  // Inscripciones → cargos → pagos.
  const inscripcionExiste = new Set(V[TABLAS.inscripcions].map(i => txt(i.id)));
  for (const i of V[TABLAS.inscripcions]) {
    const a = txt(i['Activity Id']);
    if (!a.startsWith('pack:') && (!actividadExiste.has(a) || fuera(TABLAS.activitats, a))) excluir(TABLAS.inscripcions, txt(i.id), 'Actividad inexistente o excluida.');
    if (txt(i['Covered By'])) excluir(TABLAS.inscripcions, txt(i.id), 'Inscripción hija de un pack (sin cargos propios): en la app nueva el pack cubre sus actividades por configuración.');
    if (txt(i.Status) === 'Anullada') excluir(TABLAS.inscripcions, txt(i.id), 'Inscripción anulada en Zite.');
  }
  const pagosVivos = (conceptoZ: string) => V[TABLAS.cobraments].filter(c => txt(c['Concept Id']) === conceptoZ && !bool(c.Void)).reduce((t, c) => t + (entero(c['Amount Cents']) ?? 0), 0);
  for (const c of V[TABLAS.conceptes]) {
    const zid = txt(c.id);
    const reg = txt(c['Registration Id']);
    const act = txt(c['Activity Id']);
    if (act !== 'member') {
      if (!reg || !inscripcionExiste.has(reg)) {
        if (bool(c.Void) && pagosVivos(zid) === 0) excluir(TABLAS.conceptes, zid, 'Cargo anulado de una inscripción que se borró en Zite (sin pagos): no tiene efecto económico.');
        else hallar('bloqueo', TABLAS.conceptes, zid, `Cargo «${txt(c.Label)} ${txt(c.Period)}» sin inscripción (la inscripción ${reg || '—'} no existe) y con importe vivo o pagos.`, 'Decidir: crear la inscripción en la app nueva o anular el cargo en Zite antes de migrar.');
      } else if (fuera(TABLAS.inscripcions, reg)) excluir(TABLAS.conceptes, zid, 'Su inscripción no se migra.');
      if (!act.startsWith('pack:') && (!actividadExiste.has(act) || fuera(TABLAS.activitats, act))) excluir(TABLAS.conceptes, zid, 'Actividad inexistente o excluida.');
    }
  }
  for (const c of V[TABLAS.cobraments]) {
    const k = txt(c['Concept Id']);
    if (!V[TABLAS.conceptes].some(x => txt(x.id) === k)) excluir(TABLAS.cobraments, txt(c.id), 'Su cargo no existe en Zite.');
    else if (fuera(TABLAS.conceptes, k)) excluir(TABLAS.cobraments, txt(c.id), 'Su cargo no se migra.');
  }

  /* ---------- Duplicados de sesión (clave antigua con hora, B-02) ---------- */
  const ordinaria = (r: FilaZite) => !['Extraordinària', 'Recuperacion'].includes(txt(r.Tipus));
  const reasignarSesion = new Map<string, string>();
  {
    const grupos = new Map<string, FilaZite[]>();
    for (const r of registresZ) {
      if (fuera(TABLAS.registres, txt(r.id)) || !ordinaria(r)) continue;
      const k = `${txt(r['Activitat Id'])}|${dia(r.Data)}|${titularZ(r)}`;
      grupos.set(k, [...(grupos.get(k) ?? []), r]);
    }
    const asistenciasDe = (zid: string) => V[TABLAS.assistencia].filter(a => txt(a['Session Id']) === zid).length;
    for (const g of grupos.values()) {
      if (g.length < 2) continue;
      const orden = [...g].sort((x, y) =>
        Number(txt(x.Tipus) === 'Cancelada') - Number(txt(y.Tipus) === 'Cancelada') || asistenciasDe(txt(y.id)) - asistenciasDe(txt(x.id)) ||
        Number(bool(x.Automatica)) - Number(bool(y.Automatica)) || txt(y.Modificat).localeCompare(txt(x.Modificat)));
      const [queda, ...resto] = orden;
      for (const r of resto) {
        excluir(TABLAS.registres, txt(r.id), `Sesión duplicada de la misma clase (${nombres[txt(r['Activitat Id'])]} ${dia(r.Data)} ${txt(r['Hora Inici'])}; se conserva ${txt(queda.id)} a las ${txt(queda['Hora Inici'])}). Duplicado por la clave antigua con hora (B-02): se habría pagado dos veces.`);
        reasignarSesion.set(txt(r.id), txt(queda.id));
      }
    }
  }

  // Descripción legible de cada fila (para el informe).
  const alumnoTxt = (al: string) => nombres[al] ?? 'alumno borrado en Zite';
  for (const r of registresZ) nombres[txt(r.id)] ??= `${nombres[txt(r['Activitat Id'])] ?? '—'} · ${dia(r.Data)} ${txt(r['Hora Inici'])}`;
  for (const t of [TABLAS.socis, TABLAS.inscripcions, TABLAS.conceptes, TABLAS.cobraments, TABLAS.assistencia, TABLAS.proves]) {
    for (const f of V[t]) {
      const extra = t === TABLAS.conceptes ? ` · ${txt(f.Label)} ${txt(f.Period)} · ${(entero(f['Amount Cents']) ?? 0) / 100} €${bool(f.Void) ? ' (anulado)' : ''}`
        : t === TABLAS.cobraments ? ` · ${(entero(f['Amount Cents']) ?? 0) / 100} € ${dia(f.Date)}${bool(f.Void) ? ' (anulado)' : ''}`
        : t === TABLAS.inscripcions ? ` · ${nombres[txt(f['Activity Id'])] ?? txt(f['Activity Id'])} ${dia(f['Start Date'])}→${dia(f['End Date'])}`
        : t === TABLAS.assistencia || t === TABLAS.proves ? ` · ${nombres[txt(f['Session Id'])] ?? dia(f.Date)}` : '';
      nombres[txt(f.id)] ??= `${alumnoTxt(txt(f['Student Id']))}${extra}`;
    }
  }

  anotarExclusiones();

  /* ---------- Monitores ---------- */
  const monitores: Monitor[] = [];
  const ibanes: Record<string, string> = {};
  const administradores: Migracion['administradores'] = [];
  for (const m of monitoresZ) {
    const zid = txt(m.id);
    if (fuera(TABLAS.monitors, zid)) continue;
    const mid = nuevo(TABLAS.monitors, zid);
    let rol = txt(m.Rol) as Rol;
    if (!ROLES.includes(rol)) {
      hallar('inconsistencia', TABLAS.monitors, zid, `Rol «${txt(m.Rol)}» no existe en la app nueva (B-01).`, 'Se migra como «Administrador AEE».');
      rol = 'Administrador AEE';
    }
    let usuario = txt(m.Usuari).toLowerCase();
    if (!/^[a-z0-9._-]{3,40}$/.test(usuario)) {
      const arreglado = normalizar(txt(m.Nom)).replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '').slice(0, 40);
      hallar('inconsistencia', TABLAS.monitors, zid, `Usuario «${usuario}» no válido.`, `Se migra como «${arreglado}».`);
      usuario = arreglado;
    }
    const tarifaHora = cent(m['Preu Hora']);
    if (tarifaHora !== null && (tarifaHora <= 0 || tarifaHora > 10000)) hallar('aviso', TABLAS.monitors, zid, `Tarifa por hora rara: ${tarifaHora / 100} €.`, 'Revisar.');
    const activo = bool(m.Actiu) && !bool(m.Arxivat);
    monitores.push({ id: mid, nombre: txt(m.Nom), usuario, rol, activo, tarifaHora, iban: '' });
    const iban = txt(m.Iban).replace(/\s/g, '').toUpperCase();
    if (iban) {
      if (/^ES\d{22}$/.test(iban)) ibanes[mid] = iban;
      else hallar('inconsistencia', TABLAS.monitors, zid, `IBAN con formato no válido (${mascaraIban(iban)}).`, 'No se carga: introducirlo a mano.');
    }
    if (rol !== 'Monitor') administradores.push({ ziteId: zid, id: mid, nombre: txt(m.Nom), usuario, rol, teniaPin: bool(m.te_pin) || !!txt(m['Pin Hash']) });
    if (tarifaHora === null && rol !== 'Administrador AEE') hallar('aviso', TABLAS.monitors, zid, `${txt(m.Nom)} no tiene tarifa por hora («Tarifa pendenta»): sus clases con «Tarifa del monitor» salen sin importe y su mes no se puede cerrar.`, 'Poner la tarifa en la app nueva antes de liquidar.');
  }

  /* ---------- Temporada (configuración de precios) ---------- */
  const tarifasZ = V[TABLAS.tarifes].filter(deEstaTemporada);
  const packZ = tarifasZ.find(t => txt(t['Activity Id']).startsWith('pack:') || txt(t.Frequency) === 'Pack');
  const franjaDe = new Map(actividadesZ.map(a => [txt(a.id), txt(a.Franja)]));
  const importesDe = (freq: string, tarde: boolean) => tarifasZ.filter(t => txt(t.Frequency) === freq && (franjaDe.get(txt(t['Activity Id'])) === 'Tarde') === tarde).map(t => entero(t['Amount Cents']) ?? 0);
  const cuota = V[TABLAS.parametres].find(p => txt(p.Clau) === `aee:quota:${tzId}`);
  const config: ConfigTemporada = {
    cuotaSocio: entero(cuota?.Valor) ?? 3000,
    precioPack: entero(packZ?.['Amount Cents']) ?? 0,
    etiquetaPack: txt(packZ?.Label) || 'Pack',
    packIncluye: [], // se rellena con los ids nuevos de las actividades
    anualEsperado: masFrecuente(importesDe('Annau', false), 10000),
    mensualSugerido: masFrecuente(importesDe('Mensuau', false), 1250),
    mensualSugeridoTarde: masFrecuente(importesDe('Mensuau', true), 1500),
    anualSugerido: masFrecuente(importesDe('Annau', false), 10000),
  };
  if (!cuota) hallar('aviso', TABLAS.parametres, '', 'No hay cuota de socio configurada para la temporada: se usa 30,00 €.', 'Revisar en la configuración.');
  const temporada: Temporada = { id: tId, nombre: txt(tz.Nom), inicio: tInicio, fin: tFin, config };

  /* ---------- Actividades y horarios ---------- */
  const actividades: Actividad[] = [];
  const sesionesVivas = registresZ.filter(r => !fuera(TABLAS.registres, txt(r.id)));
  for (const a of actividadesZ) {
    const zid = txt(a.id);
    if (fuera(TABLAS.activitats, zid)) continue;
    const aid = nuevo(TABLAS.activitats, zid);
    let franja = txt(a.Franja) as Franja;
    if (!FRANJAS.includes(franja)) { hallar('inconsistencia', TABLAS.activitats, zid, `Franja «${txt(a.Franja)}» desconocida.`, 'Se migra como «Primària».'); franja = 'Primària'; }
    const tipoTarifa = TIPO_TARIFA[txt(a['Tipus Tarifa'])] ?? 'monitor';
    if (!TIPO_TARIFA[txt(a['Tipus Tarifa'])] && txt(a['Tipus Tarifa'])) hallar('inconsistencia', TABLAS.activitats, zid, `Tipo de tarifa «${txt(a['Tipus Tarifa'])}» desconocido.`, 'Se migra como «Tarifa del monitor».');
    const tarifa = cent(a.Tarifa);
    if (tipoTarifa !== 'monitor' && tarifa === null) hallar('aviso', TABLAS.activitats, zid, `${nombres[zid]}: tarifa de actividad sin importe.`, 'Poner la tarifa antes de liquidar.');
    let estado = txt(a.Estat) as Actividad['estado'];
    if (!['Activa', 'Inactiva', 'Arxivada'].includes(estado)) estado = 'Inactiva';
    const ds = dias(a.Dies);
    const hi = txt(a['Hora Inici']);
    const hf = txt(a['Hora Fi']);
    const horarios: Horario[] = [];
    if (!ds.length || !esHora(hi) || !esHora(hf) || minutosEntre(hi, hf) <= 0) {
      hallar('aviso', TABLAS.activitats, zid, `${nombres[zid]}: sin días u horas válidos: no se generarán sesiones.`, 'Completar el horario en la app nueva.');
    } else {
      if (ds.some(d => d > 5)) hallar('aviso', TABLAS.activitats, zid, `${nombres[zid]}: tiene días de fin de semana (${ds.join(',')}).`, 'Revisar.');
      const ores = num(a.Ores);
      if (ores !== null && Math.round(ores * 60) !== minutosEntre(hi, hf)) hallar('inconsistencia', TABLAS.activitats, zid, `${nombres[zid]}: «Ores» = ${ores} no coincide con ${hi}–${hf} (B-21).`, 'La app nueva calcula la duración con el horario.');
      // Versiones del horario según las horas de las sesiones ordinarias (cambios de hora pasados, B-02).
      const ses = sesionesVivas.filter(r => txt(r['Activitat Id']) === zid && ordinaria(r) && txt(r.Tipus) !== 'Cancelada' && esHora(txt(r['Hora Inici'])) && esHora(txt(r['Hora Fi'])))
        .sort((x, y) => dia(x.Data).localeCompare(dia(y.Data)));
      const tramos: { desde: string; ini: string; fin: string; ultimo: string }[] = [];
      for (const r of ses) {
        const [ini, fin] = [txt(r['Hora Inici']), txt(r['Hora Fi'])];
        const ult = tramos.at(-1);
        if (ult && ult.ini === ini && ult.fin === fin) ult.ultimo = dia(r.Data);
        else tramos.push({ desde: dia(r.Data), ini, fin, ultimo: dia(r.Data) });
      }
      if (!tramos.length || tramos.at(-1)!.ini !== hi || tramos.at(-1)!.fin !== hf) tramos.push({ desde: tramos.length ? sumarDias(tramos.at(-1)!.ultimo, 1) : tInicio, ini: hi, fin: hf, ultimo: '' });
      tramos[0].desde = tInicio;
      for (const t of tramos) horarios.push({ desde: t.desde, dias: ds, inicio: t.ini, fin: t.fin });
      if (tramos.length > 1) hallar('aviso', TABLAS.activitats, zid, `${nombres[zid]}: la hora cambió durante la temporada (${tramos.map(t => `${t.ini}–${t.fin} desde ${t.desde}`).join('; ')}).`, 'Se migra como versiones del horario (los días se toman del horario actual).');
    }
    actividades.push({ id: aid, nombre: txt(a.Nom), grupo: txt(a.Grup), franja, estado, inicio: dia(a['Data Inici']) || null, fin: dia(a['Data Fin']) || null, horarios, tipoTarifa, tarifa });
  }
  if (packZ) {
    const incl = lista(packZ.Includes).map(z => id(TABLAS.activitats, z)).filter((x): x is string => !!x);
    config.packIncluye = incl;
    if (incl.length !== lista(packZ.Includes).length) hallar('inconsistencia', TABLAS.tarifes, txt(packZ.id), 'El pack incluye actividades que no existen o no se migran.', 'Revisar la composición del pack.');
    const infantilas = actividades.filter(a => a.franja === 'Infantila' && a.estado === 'Activa').map(a => a.id).sort();
    if (JSON.stringify([...incl].sort()) !== JSON.stringify(infantilas)) hallar('aviso', TABLAS.tarifes, txt(packZ.id), 'El pack no incluye exactamente todas las actividades activas de franja Infantila.', 'Revisar.');
  }

  /* ---------- Asignaciones (plaza estable con vigencia) ---------- */
  const asignaciones: Asignacion[] = [];
  const enlaces = new Map<string, string[]>();
  for (const m of monitoresZ) {
    if (fuera(TABLAS.monitors, txt(m.id))) continue;
    for (const a of lista(m['Activitats Assignades'] ?? m.activitats)) enlaces.set(a, [...(enlaces.get(a) ?? []), txt(m.id)]);
  }
  for (const a of actividadesZ) {
    const az = txt(a.id);
    const aid = id(TABLAS.activitats, az);
    if (!aid) continue;
    const enlazados = (enlaces.get(az) ?? []).sort((x, y) => nombres[x].localeCompare(nombres[y]));
    const ses = sesionesVivas.filter(r => txt(r['Activitat Id']) === az && ordinaria(r)).sort((x, y) => dia(x.Data).localeCompare(dia(y.Data)));
    const pon = (mz: string, plaza: number, desde: string, hasta: string | null) =>
      asignaciones.push({ id: op.idPara ? op.idPara('assignacions', `${az}|${mz}|${desde}`) : op.uuid(), actividadId: aid, monitorId: id(TABLAS.monitors, mz)!, plaza, desde, hasta });
    if (enlazados.length > 1) {
      hallar('aviso', TABLAS.activitats, az, `${nombres[az]}: ${enlazados.length} monitores asignados; en Zite solo cobraba el primero (B-05).`, 'Cada uno pasa a una plaza propia: se generará una sesión por plaza. Revisar si es lo que se quiere.');
      enlazados.forEach((mz, i) => pon(mz, i + 1, tInicio, null));
      const otros = [...new Set(ses.map(titularZ))].filter(mz => !enlazados.includes(mz));
      otros.forEach((mz, i) => {
        const suyas = ses.filter(r => titularZ(r) === mz);
        pon(mz, enlazados.length + i + 1, tInicio, dia(suyas.at(-1)!.Data));
      });
      continue;
    }
    const tramos: { m: string; desde: string; ultimo: string }[] = [];
    for (const r of ses) {
      const mz = titularZ(r);
      if (tramos.at(-1)?.m === mz) tramos.at(-1)!.ultimo = dia(r.Data);
      else tramos.push({ m: mz, desde: dia(r.Data), ultimo: dia(r.Data) });
    }
    const actual = enlazados[0];
    if (actual && tramos.at(-1)?.m !== actual) tramos.push({ m: actual, desde: tramos.length ? sumarDias(tramos.at(-1)!.ultimo, 1) : tInicio, ultimo: '' });
    if (!tramos.length) {
      if (a.Estat === 'Activa') hallar('aviso', TABLAS.activitats, az, `${nombres[az]}: activa y sin monitor asignado: no se generarán sesiones.`, 'Asignar monitor en la app nueva cuando empiece.');
      continue;
    }
    tramos[0].desde = tInicio;
    tramos.forEach((t, i) => {
      const hasta = i < tramos.length - 1 ? sumarDias(tramos[i + 1].desde, -1) : t.m === actual ? null : t.ultimo;
      pon(t.m, 1, t.desde, hasta);
      if (t.m !== actual) hallar('aviso', TABLAS.activitats, az, `${nombres[az]}: ${nombres[t.m]} fue titular hasta ${hasta} y ya no está asignado.`, `Se crea una asignación histórica ${t.desde} → ${hasta} para que sus sesiones conserven el titular.`);
    });
  }
  const plazaDe = (actZ: string, monZ: string, f: string) => {
    const aid = id(TABLAS.activitats, actZ);
    const mid = id(TABLAS.monitors, monZ);
    return asignaciones.find(x => x.actividadId === aid && x.monitorId === mid && x.desde <= f && (x.hasta === null || f <= x.hasta))?.plaza ?? null;
  };

  /* ---------- Sustituciones temporales, días no lectivos ---------- */
  const substituciones: SubstitucionTemporal[] = [];
  for (const t of V[TABLAS.substitucions]) {
    const zid = txt(t.id);
    if (fuera(TABLAS.substitucions, zid)) continue;
    const [desde, hasta] = [dia(t['Data Inici']), dia(t['Data Fin'])];
    if (!esFecha(desde) || !esFecha(hasta) || hasta < desde || txt(t['Habitual Id']) === txt(t['Substitut Id'])) {
      hallar('inconsistencia', TABLAS.substitucions, zid, 'Sustitución temporal con fechas no válidas o sustituto = titular.', 'no migrar');
      continue;
    }
    substituciones.push({
      id: nuevo(TABLAS.substitucions, zid), actividadId: id(TABLAS.activitats, txt(t['Activitat Id']))!, titularId: id(TABLAS.monitors, txt(t['Habitual Id']))!,
      plaza: plazaDe(txt(t['Activitat Id']), txt(t['Habitual Id']), desde) ?? 1, substitutoId: id(TABLAS.monitors, txt(t['Substitut Id']))!,
      desde, hasta, dias: dias(t.Dies), tarifaHora: cent(t.Tarifa), observaciones: txt(t.Observacions),
    });
  }
  const noLectivos: NoLectivo[] = [];
  for (const d of V[TABLAS.noLectius]) {
    const f = dia(d.Data);
    if (!esFecha(f) || noLectivos.some(x => x.fecha === f)) { hallar('inconsistencia', TABLAS.noLectius, txt(d.id), `Día no lectivo no válido o repetido (${f}).`, 'no migrar'); continue; }
    noLectivos.push({ fecha: f, motivo: txt(d.Motiu) || 'Non lectiu' });
  }

  if (!noLectivos.length) hallar('aviso', TABLAS.noLectius, '', 'No hay ningún día no lectivo en Zite: el generador creará (y se pagarán) clases en festivos y vacaciones (p. ej. Navidad).', 'Dar de alta los días no lectivos de la temporada ANTES de que la app genere diciembre.');

  /* ---------- Sesiones ---------- */
  const sesiones: Sesion[] = [];
  for (const r of registresZ) {
    const zid = txt(r.id);
    if (fuera(TABLAS.registres, zid)) continue;
    const actZ = txt(r['Activitat Id']);
    const aid = id(TABLAS.activitats, actZ)!;
    const fecha = dia(r.Data);
    let tipo = txt(r.Tipus) as TipoSesion;
    if (!TIPOS.includes(tipo)) { hallar('inconsistencia', TABLAS.registres, zid, `Tipo de sesión «${txt(r.Tipus)}» desconocido.`, 'Se migra como «Ordinària».'); tipo = 'Ordinària'; }
    if (!esFecha(fecha)) { hallar('bloqueo', TABLAS.registres, zid, 'Sesión sin fecha válida.', 'no migrar'); continue; }
    if (!enTemporada(fecha)) hallar('aviso', TABLAS.registres, zid, `Sesión fuera de la temporada (${fecha}).`, 'Se migra igualmente.');
    const sid = nuevo(TABLAS.registres, zid);
    const titular = id(TABLAS.monitors, titularZ(r))!;
    const monitorId = id(TABLAS.monitors, txt(r['Monitor Id']))!;
    const substitucion = bool(r.Substitucio) && titular !== monitorId;
    const extra = tipo === 'Extraordinària' || tipo === 'Recuperacion';
    const plaza = extra ? null : plazaDe(actZ, titularZ(r), fecha) ?? 1;
    const [inicio, fin] = [txt(r['Hora Inici']), txt(r['Hora Fi'])];
    if (!esHora(inicio) || !esHora(fin) || (tipo !== 'Cancelada' && minutosEntre(inicio, fin) <= 0)) {
      hallar('bloqueo', TABLAS.registres, zid, `Sesión con horas no válidas (${inicio}–${fin}).`, 'no migrar'); continue;
    }
    const ores = num(r.Ores);
    const minHorario = Math.max(0, minutosEntre(inicio, fin));
    let minutos = tipo === 'Cancelada' ? minHorario : ores === null ? minHorario : Math.round(ores * 60);
    if (minutos < 0 || minutos > 720) { hallar('inconsistencia', TABLAS.registres, zid, `Duración absurda (${ores} h).`, 'Se usa la duración del horario.'); minutos = minHorario; }
    if (tipo !== 'Cancelada' && minutos !== minHorario) hallar('aviso', TABLAS.registres, zid, `${nombres[actZ]} ${fecha}: «Ores» (${ores}) no coincide con ${inicio}–${fin}.`, 'Se respeta la duración pagada en Zite.');
    const stZ = txt(r['Substitucio Temporal Id']);
    const susTemporalId = substitucion && stZ ? id(TABLAS.substitucions, stZ) ?? null : null;
    sesiones.push({
      id: sid, clave: extra ? `${aid}|${fecha}|${sid}` : claveSesion(aid, fecha, plaza!), actividadId: aid, fecha, plaza, inicio, fin, minutos,
      titularId: titular, monitorId, tipo, substitucion, validacion: substitucion ? (txt(r.Validacio) === 'Validada' ? 'Validada' : 'Pendenta') : null,
      // En Zite las clases extra se pagaban sin aprobación (B-16): se migran aprobadas.
      aprobacion: extra ? 'Aprovada' : null, automatica: bool(r.Automatica), manual: !bool(r.Automatica) || !NO_MANUAL.has(txt(r['Modificat Per'])),
      susTemporalId, detalle: txt(r.Detall),
    });
    if (substitucion && txt(r.Validacio) !== 'Validada') hallar('aviso', TABLAS.registres, zid, `${nombres[actZ]} ${fecha}: sustitución pendiente de validar (la imparte ${nombres[txt(r['Monitor Id'])]}).`, 'Validar en la app nueva antes de cerrar el mes.');
  }
  const claves = new Set<string>();
  for (const x of sesiones) {
    if (claves.has(x.clave)) hallar('bloqueo', TABLAS.registres, x.id, `Clave de sesión repetida ${x.clave}.`, 'Resolver el duplicado en decisiones.json.');
    claves.add(x.clave);
  }

  /* ---------- Liquidaciones y ajustes ---------- */
  const liquidaciones: Liquidacion[] = [];
  for (const l of V[TABLAS.liquidacions]) {
    const zid = txt(l.id);
    if (fuera(TABLAS.liquidacions, zid)) continue;
    const monitorId = id(TABLAS.monitors, txt(l['Monitor Id']))!;
    const mes = txt(l.Mes);
    let estado = txt(l.Estat) as Liquidacion['estado'];
    if (!['Borrador', 'Enviada', 'Revisada', 'Pagada'].includes(estado)) estado = 'Borrador';
    let instantanea: Instantanea | null = null;
    let fechaPago = dia(l['Data Pagament']) || null;
    if (estado === 'Revisada' || estado === 'Pagada') {
      let detalle: { lines?: { activitatId: string; sessions: number; ores: number; import: number }[]; ajustos?: number; importSessions?: number } | null = null;
      try { detalle = txt(l['Detall Tancat']) ? JSON.parse(txt(l['Detall Tancat'])) : null; } catch { detalle = null; }
      if (detalle?.lines) {
        instantanea = {
          lineas: detalle.lines.map(x => ({ actividadId: id(TABLAS.activitats, x.activitatId) ?? x.activitatId, sesiones: x.sessions, minutos: Math.round(x.ores * 60), importe: cent(x.import) ?? 0 })),
          sesiones: entero(l['Sessions Tancades']) ?? 0, minutos: Math.round((num(l['Ores Tancades']) ?? 0) * 60),
          importeSesiones: cent(detalle.importSessions) ?? 0, ajustes: cent(detalle.ajustos) ?? 0, total: cent(l['Total Tancat']) ?? 0,
        };
        hallar('aviso', TABLAS.liquidacions, zid, `${nombres[txt(l['Monitor Id'])]} ${mes}: ${estado} en Zite; total congelado ${(instantanea.total / 100).toFixed(2)} €.`, 'Se carga con su instantánea congelada de Zite (no se recalcula); el mes queda cerrado.');
      } else {
        hallar('inconsistencia', TABLAS.liquidacions, zid, `${nombres[txt(l['Monitor Id'])]} ${mes}: ${estado} sin instantánea (B-10).`, 'Se congela al cargar con el cálculo de la app nueva (ver la prueba).');
      }
      if (estado === 'Pagada' && !fechaPago) {
        hallar('inconsistencia', TABLAS.liquidacions, zid, `${mes}: Pagada sin fecha de pago.`, 'Se carga como Revisada.');
        estado = 'Revisada';
        fechaPago = null;
      }
    }
    liquidaciones.push({
      clave: `${monitorId}|${mes}`, monitorId, mes, estado, fechaEnvio: dia(l['Data Enviament']) || null, fechaPago: estado === 'Pagada' ? fechaPago : null,
      instantanea, observaciones: txt(l.Observacions), correcciones: [],
    });
  }
  const ajustes: Ajuste[] = [];
  for (const a of V[TABLAS.ajustos]) {
    const zid = txt(a.id);
    if (fuera(TABLAS.ajustos, zid)) continue;
    const importe = cent(a.Import) ?? 0;
    if (!importe || !txt(a.Motiu)) { hallar('inconsistencia', TABLAS.ajustos, zid, 'Ajuste con importe 0 o sin motivo.', 'no migrar'); continue; }
    ajustes.push({ id: nuevo(TABLAS.ajustos, zid), monitorId: id(TABLAS.monitors, txt(a['Monitor Id']))!, mes: txt(a.Mes), motivo: txt(a.Motiu), importe });
  }

  /* ---------- Familias ---------- */
  const alumnos: Alumno[] = [];
  for (const a of alumnosZ) {
    const zid = txt(a.id);
    if (fuera(TABLAS.alumnes, zid)) continue;
    alumnos.push({
      id: nuevo(TABLAS.alumnes, zid), nombre: txt(a['Full Name']), clase: txt(a['Class Name']), nivel: txt(a.Level),
      estado: txt(a.Status) === 'Baixa' ? 'Baixa' : 'Actiu', archivado: archivados.has(zid) || txt(a.Status) === 'Archivat',
    });
  }
  const tarifas: Tarifa[] = [];
  for (const t of tarifasZ) {
    const zid = txt(t.id);
    if (t === packZ || fuera(TABLAS.tarifes, zid)) continue;
    const freq = txt(t.Frequency) as Frecuencia;
    const importe = entero(t['Amount Cents']) ?? 0;
    const aid = id(TABLAS.activitats, txt(t['Activity Id']))!;
    if (!['Mensuau', 'Annau'].includes(freq) || importe <= 0) { hallar('inconsistencia', TABLAS.tarifes, zid, `Tarifa no válida (${freq}, ${importe} c).`, 'no migrar'); continue; }
    if (importe > 100000) hallar('aviso', TABLAS.tarifes, zid, `Tarifa muy alta: ${importe / 100} €.`, 'Revisar.');
    const clave = `${tId}|${aid}|${freq}`;
    if (tarifas.some(x => x.clave === clave)) { hallar('inconsistencia', TABLAS.tarifes, zid, `Tarifa repetida para ${nombres[txt(t['Activity Id'])]} (${freq}).`, 'Se conserva la primera.'); continue; }
    tarifas.push({ clave, temporadaId: tId, actividadId: aid, frecuencia: freq, importe });
  }
  for (const a of actividades.filter(x => x.estado === 'Activa')) {
    if (!tarifas.some(t => t.actividadId === a.id)) hallar('aviso', TABLAS.tarifes, '', `${a.nombre} (${a.grupo}): sin tarifa familiar: no se podrá inscribir a nadie.`, 'Poner las tarifas en la app nueva.');
  }
  const socios: Socio[] = [];
  for (const x of V[TABLAS.socis]) {
    if (fuera(TABLAS.socis, txt(x.id))) continue;
    const al = id(TABLAS.alumnes, txt(x['Student Id']))!;
    socios.push({ clave: `${tId}|${al}|member`, temporadaId: tId, alumnoId: al, socio: bool(x.Member), importe: entero(x['Amount Cents']) ?? 0, exento: bool(x.Exempt), motivo: '' });
  }
  const inscripciones: Inscripcion[] = [];
  for (const i of V[TABLAS.inscripcions]) {
    const zid = txt(i.id);
    if (fuera(TABLAS.inscripcions, zid)) continue;
    const actZ = txt(i['Activity Id']);
    const esPack = actZ.startsWith('pack:');
    const inicio = dia(i['Start Date']);
    const fin = dia(i['End Date']) || tFin;
    const frecuencia = (esPack ? 'Pack' : txt(i.Frequency)) as Frecuencia;
    if (!esFecha(inicio) || !esFecha(fin) || fin < inicio) { hallar('bloqueo', TABLAS.inscripcions, zid, `Fechas no válidas (${inicio} → ${fin}).`, 'no migrar'); continue; }
    if (!enTemporada(inicio) || !enTemporada(fin)) hallar('aviso', TABLAS.inscripcions, zid, `Fechas fuera de la temporada (${inicio} → ${fin}).`, 'Se migra igualmente.');
    inscripciones.push({
      id: nuevo(TABLAS.inscripcions, zid), temporadaId: tId, alumnoId: id(TABLAS.alumnes, txt(i['Student Id']))!, actividadId: esPack ? PACK_ID : id(TABLAS.activitats, actZ)!,
      inicio, fin, estado: txt(i.Status) === 'Baixa' ? 'Baixa' : 'Actiu', frecuencia, importe: entero(i['Amount Cents']) ?? 0, exento: bool(i.Exempt), motivo: '',
    });
  }
  const conceptos: Concepto[] = [];
  for (const c of V[TABLAS.conceptes]) {
    const zid = txt(c.id);
    if (fuera(TABLAS.conceptes, zid) || hallazgos.some(h => h.nivel === 'bloqueo' && h.ziteId === zid)) continue;
    const actZ = txt(c['Activity Id']);
    const al = id(TABLAS.alumnes, txt(c['Student Id']))!;
    const quota = actZ === 'member';
    const actividadId = quota ? SOCIO_ID : actZ.startsWith('pack:') ? PACK_ID : id(TABLAS.activitats, actZ)!;
    const ins = quota ? null : id(TABLAS.inscripcions, txt(c['Registration Id']))!;
    const periodo = quota ? 'annual' : txt(c.Period);
    if (periodo !== 'annual' && !/^\d{4}-\d{2}$/.test(periodo)) { hallar('bloqueo', TABLAS.conceptes, zid, `Periodo no válido «${periodo}».`, 'no migrar'); continue; }
    const base = txt(c.Label) || (quota ? 'Quòta de sòci' : nombres[actZ] ?? '—');
    const etiqueta = quota ? `${base}` : periodo === 'annual' ? `${base} · cors` : `${base} · ${mesTxt(periodo)}`;
    const motivo = txt(c.Reason);
    if (motivoRaro(motivo)) hallar('prueba', TABLAS.conceptes, zid, `Motivo sin sentido «${motivo}» en «${etiqueta}» (${nombres[txt(c['Student Id'])]}).`, 'Indicio de prueba.');
    conceptos.push({
      id: nuevo(TABLAS.conceptes, zid), clave: quota ? `${tId}|${al}|member` : claveConcepto(tId, al, actividadId, ins!, periodo), temporadaId: tId, alumnoId: al,
      actividadId, inscripcionId: ins, periodo, etiqueta, original: entero(c['Original Cents']) ?? 0, importe: entero(c['Amount Cents']) ?? 0,
      exento: bool(c.Exempt), saldat: bool(c.Settled), anulado: bool(c.Void), motivo,
    });
  }
  const cobros: Cobro[] = [];
  for (const c of V[TABLAS.cobraments]) {
    const zid = txt(c.id);
    if (fuera(TABLAS.cobraments, zid)) continue;
    const conceptoId = id(TABLAS.conceptes, txt(c['Concept Id']));
    if (!conceptoId) continue;
    let metodo = txt(c.Method).replace("'", '’') as Metodo;
    if (!METODOS.includes(metodo)) { hallar('inconsistencia', TABLAS.cobraments, zid, `Método de pago «${txt(c.Method)}» desconocido.`, 'Se migra como «D’auti».'); metodo = 'D’auti'; }
    const importe = entero(c['Amount Cents']) ?? 0;
    if (importe <= 0) { hallar('inconsistencia', TABLAS.cobraments, zid, 'Pago con importe ≤ 0.', 'no migrar'); continue; }
    const anulado = bool(c.Void);
    const motivo = txt(c.Reason) || (anulado ? 'Anullat en Zite.' : '');
    if (anulado && motivoRaro(txt(c.Reason))) hallar('prueba', TABLAS.cobraments, zid, `Pago anulado con motivo «${txt(c.Reason)}».`, 'Indicio de prueba.');
    const key = txt(c.Key);
    cobros.push({
      id: nuevo(TABLAS.cobraments, zid), clave: `${tId}|${key.includes('|') ? key.slice(key.indexOf('|') + 1) : zid}`, conceptoId, alumnoId: id(TABLAS.alumnes, txt(c['Student Id']))!,
      fecha: dia(c.Date), metodo, importe, anulado, motivo,
    });
  }
  const asistencias: Asistencia[] = [];
  for (const x of V[TABLAS.assistencia]) {
    const zid = txt(x.id);
    if (fuera(TABLAS.assistencia, zid)) continue;
    const estadoA = txt(x.Status);
    if (estadoA === 'Anullada') continue;
    const sesZ = reasignarSesion.get(txt(x['Session Id'])) ?? txt(x['Session Id']);
    const sesionId = id(TABLAS.registres, sesZ);
    if (!sesionId) continue;
    const alumnoId = id(TABLAS.alumnes, txt(x['Student Id']))!;
    const clave = `${sesionId}|${alumnoId}`;
    if (asistencias.some(a => a.clave === clave)) continue;
    asistencias.push({ clave, sesionId, alumnoId, estado: (['PRESENT', 'ABSENT'].includes(estadoA) ? estadoA : 'Pendent') as Asistencia['estado'] });
  }
  const pruebas: Prueba[] = [];
  for (const p of V[TABLAS.proves]) {
    const zid = txt(p.id);
    if (fuera(TABLAS.proves, zid)) continue;
    const sesZ = reasignarSesion.get(txt(p['Session Id'])) ?? txt(p['Session Id']);
    const ses = sesiones.find(x => x.id === id(TABLAS.registres, sesZ));
    if (!ses) continue;
    let estado = txt(p['Review State']) as Prueba['estado'];
    if (estado === 'Inscrit') { hallar('aviso', TABLAS.proves, zid, 'Prueba «Inscrit»: la app nueva no guarda el enlace a la inscripción en la prueba migrada.', 'Se migra como «Revisat».'); estado = 'Revisat'; }
    if (!['Pendent', 'Revisat', 'Descartat', 'Anullada'].includes(estado)) estado = 'Pendent';
    pruebas.push({
      id: nuevo(TABLAS.proves, zid), sesionId: ses.id, actividadId: ses.actividadId, alumnoId: id(TABLAS.alumnes, txt(p['Student Id']))!, fecha: ses.fecha,
      monitorId: id(TABLAS.monitors, txt(p['Monitor Id'])) ?? ses.monitorId, estado,
    });
  }

  /* ---------- Parámetros y avisos de portada ---------- */
  const parametres: [string, string][] = [];
  for (const p of V[TABLAS.parametres]) {
    const k = txt(p.Clau);
    if (!k || k.startsWith('aee:quota:') || k.startsWith('sessions:')) continue;
    parametres.push([`zite.${k}`, txt(p.Valor)]);
  }
  const avisos = V[TABLAS.avisos].map(a => ({ titol: txt(a['Títol']), contengut: txt(a.Contengut), tipus: txt(a.Tipus), ordre: num(a.Ordre), visible: bool(a.Visible) }));
  if (avisos.length) parametres.push(['zite.portada.avisos', JSON.stringify(avisos)]);
  const extrasActividad = actividadesZ.filter(a => id(TABLAS.activitats, txt(a.id)) && (txt(a.Descripcio) || txt(a['Lòc']) || txt(a['Prètz Public'])))
    .map(a => ({ activitat: id(TABLAS.activitats, txt(a.id)), descripcio: txt(a.Descripcio), loc: txt(a['Lòc']), pretzPublic: txt(a['Prètz Public']), visible: bool(a['Visible ena Portada']) }));
  if (extrasActividad.length) parametres.push(['zite.activitats.portada', JSON.stringify(extrasActividad)]);

  const estado: EstadoAee = {
    temporada, actividades, monitores, asignaciones, substituciones, noLectivos, sesiones, liquidaciones, ajustes, alumnos, tarifas, socios, inscripciones,
    conceptos, cobros, asistencias, pruebas, registro: [], credenciales: [], secuencia: 0, generarId: () => op.uuid(),
  };

  /* ---------- Comprobaciones sobre el estado ---------- */
  comprobar(estado, V, mapa, nombres, hallar);

  // Liquidaciones cerradas sin instantánea (B-10): se congelan con el cálculo nuevo.
  for (const l of estado.liquidaciones) {
    if ((l.estado === 'Revisada' || l.estado === 'Pagada') && !l.instantanea) {
      const r = resumenesMes({ ...estado, liquidaciones: estado.liquidaciones.filter(x => x !== l) }, l.mes).find(x => x.monitorId === l.monitorId);
      l.instantanea = r ? { lineas: r.lineas, sesiones: r.sesiones, minutos: r.minutos, importeSesiones: r.importeSesiones, ajustes: r.ajustes, total: r.total }
        : { lineas: [], sesiones: 0, minutos: 0, importeSesiones: 0, ajustes: 0, total: 0 };
    }
  }

  const n = (t: string) => V[t].length;
  const recuentos: Recuento[] = [
    { tabla: TABLAS.temporades, zite: n(TABLAS.temporades), migrados: 1, destino: 'temporades (+ configuración de precios)' },
    { tabla: TABLAS.monitors, zite: n(TABLAS.monitors), migrados: monitores.length, destino: 'monitors (sin PIN ni IBAN)' },
    { tabla: TABLAS.activitats, zite: n(TABLAS.activitats), migrados: actividades.length, destino: 'activitats + horaris' },
    { tabla: `${TABLAS.monitors} → Activitats Assignades`, zite: [...enlaces.values()].flat().length, migrados: asignaciones.length, destino: 'assignacions (con vigencia)' },
    { tabla: TABLAS.registres, zite: n(TABLAS.registres), migrados: sesiones.length, destino: 'sessions' },
    { tabla: TABLAS.liquidacions, zite: n(TABLAS.liquidacions), migrados: liquidaciones.length, destino: 'liquidacions' },
    { tabla: TABLAS.ajustos, zite: n(TABLAS.ajustos), migrados: ajustes.length, destino: 'ajustos' },
    { tabla: TABLAS.substitucions, zite: n(TABLAS.substitucions), migrados: substituciones.length, destino: 'substitucions_temporals' },
    { tabla: TABLAS.noLectius, zite: n(TABLAS.noLectius), migrados: noLectivos.length, destino: 'dies_non_lectius' },
    { tabla: TABLAS.alumnes, zite: n(TABLAS.alumnes), migrados: alumnos.length, destino: 'alumnes' },
    { tabla: TABLAS.arxius, zite: n(TABLAS.arxius), migrados: alumnos.filter(a => a.archivado).length, destino: 'alumnes.archivat' },
    { tabla: TABLAS.socis, zite: n(TABLAS.socis), migrados: socios.length, destino: 'socis' },
    { tabla: TABLAS.tarifes, zite: n(TABLAS.tarifes), migrados: tarifas.length + (packZ ? 1 : 0), destino: 'tarifes (+ el pack en temporades.config)' },
    { tabla: TABLAS.inscripcions, zite: n(TABLAS.inscripcions), migrados: inscripciones.length, destino: 'inscripcions' },
    { tabla: TABLAS.conceptes, zite: n(TABLAS.conceptes), migrados: conceptos.length, destino: 'conceptes' },
    { tabla: TABLAS.cobraments, zite: n(TABLAS.cobraments), migrados: cobros.length, destino: 'cobraments' },
    { tabla: TABLAS.assistencia, zite: n(TABLAS.assistencia), migrados: asistencias.length, destino: 'assistencia' },
    { tabla: TABLAS.proves, zite: n(TABLAS.proves), migrados: pruebas.length, destino: 'proves' },
    { tabla: TABLAS.parametres, zite: n(TABLAS.parametres), migrados: parametres.filter(([k]) => !k.startsWith('zite.portada.avisos') && k !== 'zite.activitats.portada').length, destino: 'parametres (zite.*) + cuota en la temporada' },
    { tabla: TABLAS.avisos, zite: n(TABLAS.avisos), migrados: avisos.length, destino: 'parametres «zite.portada.avisos» (JSON)' },
    { tabla: TABLAS.historial, zite: n(TABLAS.historial), migrados: 0, destino: 'no se migra (ver informe)' },
    { tabla: TABLAS.sessionsAuth, zite: n(TABLAS.sessionsAuth), migrados: 0, destino: 'no se migra (sesiones de navegador)' },
  ];
  estado.registro = [{ at: '', quien: 'Migracion Zite', accion: 'Importacion de Zite', detalle: recuentos.filter(r => r.migrados).map(r => `${r.destino.split(' ')[0]}: ${r.migrados}`).join(' · ') }];

  return { estado, mapa, ibanes, parametres, hallazgos, excluidos, recuentos, administradores, nombres };
}

/** Comprobaciones de coherencia sobre el estado ya mapeado (no cambian nada; solo hallazgos). */
function comprobar(s: EstadoAee, V: Volcado, mapa: Migracion['mapa'], nombres: Record<string, string>, hallar: (n: Nivel, t: string, i: string, x: string, a: string) => void) {
  const zDe = (tabla: string, nuevo: string) => Object.entries(mapa[tabla] ?? {}).find(([, v]) => v === nuevo)?.[0] ?? nuevo;
  // Importe de cada sesión: Zite (congelado al guardar) frente a la app nueva (calculado con las tarifas).
  const regs = new Map(V[TABLAS.registres].map(r => [txt(r.id), r]));
  const sinTarifa = new Map<string, number>();
  for (const ses of s.sesiones) {
    const p = pagoSesion(s, ses);
    if (p.estado !== 'pagable') continue;
    const r = regs.get(zDe(TABLAS.registres, ses.id));
    const zImp = r ? cent(r.Import) : null;
    const nuevo = importeSesion(s, ses);
    if (nuevo === null) sinTarifa.set(ses.monitorId, (sinTarifa.get(ses.monitorId) ?? 0) + 1);
    else if (zImp !== null && zImp !== nuevo) hallar('inconsistencia', TABLAS.registres, zDe(TABLAS.registres, ses.id), `${ses.fecha}: importe en Zite ${(zImp / 100).toFixed(2)} € y en la app nueva ${(nuevo / 100).toFixed(2)} €.`, 'La app nueva recalcula con la tarifa vigente (en Zite el importe se congelaba al guardar).');
  }
  for (const [m, k] of sinTarifa) {
    hallar('aviso', TABLAS.registres, zDe(TABLAS.monitors, m), `${s.monitores.find(x => x.id === m)?.nombre}: ${k} sesiones sin importe (sin tarifa).`, 'Poner la tarifa por hora antes de liquidar esos meses.');
  }
  // Inscripciones vivas: cargos esperados frente a cargos de Zite.
  for (const i of s.inscripciones) {
    if (i.actividadId === PACK_ID && i.frecuencia !== 'Pack') continue;
    const esperados = planCargos(i.inicio, i.fin, i.frecuencia);
    const vivos = s.conceptos.filter(c => c.inscripcionId === i.id && !c.anulado).map(c => c.periodo);
    const faltan = i.estado === 'Actiu' ? esperados.filter(p => !vivos.includes(p)) : [];
    const sobran = vivos.filter(p => !esperados.includes(p));
    const al = s.alumnos.find(a => a.id === i.alumnoId)?.nombre;
    if (faltan.length) hallar('inconsistencia', TABLAS.inscripcions, zDe(TABLAS.inscripcions, i.id), `${al}: faltan cargos de ${faltan.join(', ')}.`, 'Revisar (no se crean solos).');
    if (sobran.length) hallar('inconsistencia', TABLAS.inscripcions, zDe(TABLAS.inscripcions, i.id), `${al}: cargos vivos fuera de las fechas de la inscripción (${sobran.join(', ')}; baja sin prorrateo, B-14).`, 'Revisar si hay que anularlos.');
    if (i.importe > 100000) hallar('aviso', TABLAS.inscripcions, zDe(TABLAS.inscripcions, i.id), `Importe muy alto (${i.importe / 100} €).`, 'Revisar.');
  }
  // Pagos que superan lo cargado.
  for (const c of s.conceptos) {
    const r = saldoConcepto(s, c);
    const tope = c.anulado || c.exento ? 0 : c.importe;
    if (r.pagado > tope) hallar('bloqueo', TABLAS.conceptes, zDe(TABLAS.conceptes, c.id), `«${c.etiqueta}»: pagado ${(r.pagado / 100).toFixed(2)} € > cargado ${(tope / 100).toFixed(2)} €.`, 'La base nueva lo rechaza: corregir antes de cargar.');
  }
  // Pagos anulados sobre cargos anulados: el trigger de la base no deja insertarlos (cuenta el importe aunque el pago esté anulado).
  for (const k of s.cobros.filter(x => x.anulado)) {
    const c = s.conceptos.find(x => x.id === k.conceptoId);
    if (c && (c.anulado || c.exento || k.importe > c.importe)) hallar('bloqueo', TABLAS.cobraments, zDe(TABLAS.cobraments, k.id), 'Pago anulado sobre un cargo anulado o exento: la base nueva no lo acepta tal cual.', 'Excluirlo en decisiones.json (no tiene efecto económico).');
  }
  // Socio con cuota pero sin cargo, o cargo de cuota sin socio (B-12).
  for (const so of s.socios) {
    const c = s.conceptos.find(x => x.alumnoId === so.alumnoId && x.actividadId === SOCIO_ID);
    const al = s.alumnos.find(a => a.id === so.alumnoId)?.nombre;
    if (so.socio && !c) hallar('inconsistencia', TABLAS.socis, zDe(TABLAS.alumnes, so.alumnoId), `${al}: socio sin cargo de cuota.`, 'Revisar.');
    if (!so.socio && c && !c.anulado) hallar('inconsistencia', TABLAS.socis, zDe(TABLAS.alumnes, so.alumnoId), `${al}: dado de baja como socio pero la cuota sigue viva (B-12).`, 'Anular la cuota en la app nueva si procede.');
  }
  // Asistencias a sesiones canceladas o fuera de inscripción.
  for (const a of s.asistencias) {
    const ses = s.sesiones.find(x => x.id === a.sesionId);
    const cubre = s.inscripciones.some(i => i.alumnoId === a.alumnoId && (i.actividadId === ses?.actividadId || i.actividadId === PACK_ID) && i.inicio <= (ses?.fecha ?? '') && (ses?.fecha ?? '') <= i.fin);
    const prueba = s.pruebas.some(p => p.sesionId === a.sesionId && p.alumnoId === a.alumnoId);
    if (ses && !cubre && !prueba) hallar('inconsistencia', TABLAS.assistencia, zDe(TABLAS.alumnes, a.alumnoId), `${nombres[zDe(TABLAS.alumnes, a.alumnoId)] ?? a.alumnoId} en ${ses.fecha}: asistencia sin inscripción ni prueba.`, 'Se migra (la app nueva lo permite como asistencia previa).');
  }
}

/* ---------------------------------------------------------------- SQL y prueba */

const LECTORA = /^\s*(SELECT|WITH|PRAGMA|VALUES)\b|\bRETURNING\b/i;
const literal = (v: unknown) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' || typeof v === 'bigint' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

/**
 * Envuelve una D1 para apuntar, en el orden en que se ejecutan, todas las sentencias que escriben
 * (con sus parámetros como literales): ese texto es el fichero que se carga después con
 * `wrangler d1 execute --file`.
 */
export function registrador(real: D1Database): { db: D1Database; sentencias: string[] } {
  const sentencias: string[] = [];
  const meta = new WeakMap<object, { sql: string; p: unknown[]; real: D1PreparedStatement }>();
  const anotar = (w: object) => {
    const m = meta.get(w)!;
    if (LECTORA.test(m.sql)) return;
    let i = 0;
    sentencias.push(`${m.sql.replace(/\?/g, () => literal(m.p[i++]))};`);
  };
  type Sentencia = { bind: (...q: unknown[]) => Sentencia; first: (c?: string) => Promise<unknown>; run: () => Promise<unknown>; all: () => Promise<unknown>; raw: () => Promise<unknown> };
  const envolver = (sql: string, st: D1PreparedStatement, p: unknown[]): Sentencia => {
    const w: Sentencia = {
      bind: (...q) => envolver(sql, st.bind(...q), q),
      first: c => { anotar(w); return c === undefined ? st.first() : st.first(c); },
      run: () => { anotar(w); return st.run(); },
      all: () => { anotar(w); return st.all(); },
      raw: () => { anotar(w); return st.raw(); },
    };
    meta.set(w, { sql, p, real: st });
    return w;
  };
  const db = {
    prepare: (sql: string) => envolver(sql, real.prepare(sql), []),
    batch: (xs: object[]) => { xs.forEach(anotar); return real.batch(xs.map(x => meta.get(x)!.real)); },
    exec: (sql: string) => { sentencias.push(sql.trim()); return real.exec(sql); },
  };
  return { db: db as unknown as D1Database, sentencias };
}

function contexto(env: Env, instante: string, ahora: Ahora | undefined, uuid: () => string): Ctx {
  const origen = 'https://migracio.invalid';
  return { req: new Request(origen), env, db: env.AEE, url: new URL(origen), instante, ahora: ahora ?? ahoraMadrid(new Date(instante)), uuid, azar: () => 1, usuario: null, params: {} };
}

/**
 * Carga la migración en una D1 vacía (con las migraciones aplicadas) por la capa de guardado en
 * modo «migracio». Con `registrador` se obtiene el SQL. Los IBAN no pasan por aquí (iban = '').
 */
export async function cargar(env: Env, m: Migracion, op: { instante: string; uuid: () => string }) {
  const db = env.AEE;
  const t = m.estado.temporada;
  await db.prepare(`INSERT INTO temporades (id, nom, inici, fi, estat, config) VALUES (?, ?, ?, ?, 'Activa', ?)`)
    .bind(t.id, t.nombre, t.inicio, t.fin, JSON.stringify(t.config)).run();
  const carga = await Carga.abrir(contexto(env, op.instante, undefined, op.uuid));
  await guardar(carga, carga.estado(), { ...m.estado, generarId: op.uuid }, { actor: { id: null, nombre: 'Migracion Zite' }, modo: 'migracio', accion: 'Importacion de Zite' });
  if (m.parametres.length) {
    await db.batch(m.parametres.map(([k, v]) => db.prepare(`INSERT INTO parametres (clau, valor) VALUES (?, ?)`).bind(k, v)));
  }
}

/** Primera sentencia del fichero de carga: aborta si la base de destino ya tiene datos de la AEE. */
export const GUARDA_BASE_VACIA = `SELECT json(CASE WHEN (SELECT count(*) FROM temporades) + (SELECT count(*) FROM monitors) + (SELECT count(*) FROM alumnes) = 0 THEN '1' ELSE 'base_no_vacia' END);`;

export interface ResultadoPrueba {
  tablas: Record<string, number>;
  generacion: { hasta: string; nuevasPorMes: Record<string, number>; fechasNuevas: string[]; cambiadas: number; nuevasAntesDeHoy: string[] };
  liquidaciones: Record<string, { monitor: string; estado: string; sesiones: number; minutos: number; importeSesiones: number; ajustes: number; total: number; sinTarifa: number; pendientes: number; congelado: boolean }[]>;
  familias: { previsto: number; cobrado: number; pendiente: number; conDeuda: { alumno: string; pendiente: number }[] };
  revisarTarifas: string[];
}

/** Prueba en seco sobre una D1 ya cargada: genera sesiones hasta `hasta`, calcula liquidaciones y saldos con las reglas. */
export async function probar(env: Env, op: { hoy: string; hasta: string; meses: string[]; uuid: () => string }): Promise<ResultadoPrueba> {
  const db = env.AEE;
  const tablas: Record<string, number> = {};
  for (const t of ['temporades', 'activitats', 'horaris', 'monitors', 'assignacions', 'sessions', 'liquidacions', 'ajustos', 'alumnes', 'socis', 'tarifes', 'inscripcions', 'conceptes', 'cobraments', 'assistencia', 'proves', 'parametres', 'registre', 'credencials']) {
    tablas[t] = Number((await filas(db, `SELECT count(*) AS n FROM ${t}`))[0].n);
  }
  const foto = async () => new Map((await filas(db, `SELECT id, clau, data, inici, fi, minuts, titular_id, monitor_id, tipus, substitucio, validacio FROM sessions`)).map(r => [String(r.id), JSON.stringify(r)]));
  const antes = await foto();
  const ctx = contexto(env, `${op.hasta}T22:00:00.000Z`, { fecha: op.hasta, hora: '23:59' }, op.uuid);
  await generarPendientes(ctx, { forzar: true });
  const despues = await foto();
  const nuevasPorMes: Record<string, number> = {};
  const nuevasAntesDeHoy: string[] = [];
  const fechasNuevas = new Set<string>();
  let cambiadas = 0;
  for (const [k, v] of despues) {
    if (!antes.has(k)) {
      const r = JSON.parse(v) as { data: string; clau: string };
      nuevasPorMes[mesDe(r.data)] = (nuevasPorMes[mesDe(r.data)] ?? 0) + 1;
      fechasNuevas.add(r.data);
      if (r.data < op.hoy) nuevasAntesDeHoy.push(`${r.data} ${r.clau}`);
    } else if (antes.get(k) !== v) cambiadas += 1;
  }
  const liquidaciones: ResultadoPrueba['liquidaciones'] = {};
  for (const mes of op.meses) {
    const c = await Carga.abrir(ctx);
    const [y, mm] = mes.split('-').map(Number);
    const fin = new Date(Date.UTC(y, mm, 0)).toISOString().slice(0, 10);
    await c.calendario(`${mes}-01`, fin);
    await c.sesionesRango(`${mes}-01`, fin);
    await c.liquidacionesMeses([mes]);
    const s = c.estado();
    liquidaciones[mes] = resumenesMes(s, mes).map(r => ({
      monitor: s.monitores.find(x => x.id === r.monitorId)?.nombre ?? r.monitorId, estado: r.estado, sesiones: r.sesiones, minutos: r.minutos,
      importeSesiones: r.importeSesiones, ajustes: r.ajustes, total: r.total, sinTarifa: r.sinTarifa, pendientes: r.pendientes, congelado: r.congelado,
    }));
  }
  const c = await Carga.abrir(ctx);
  await c.finanzasTemporada();
  await c.tarifas();
  const s = c.estado();
  const rc = resumenCobros(s);
  return {
    tablas,
    generacion: { hasta: op.hasta, nuevasPorMes, fechasNuevas: [...fechasNuevas].sort(), cambiadas, nuevasAntesDeHoy },
    liquidaciones,
    familias: { ...rc, conDeuda: familiasConDeuda(s, { fecha: op.hasta, hora: '23:59' }).map(x => ({ alumno: `${x.alumno.nombre} (${x.alumno.clase})`, pendiente: x.pendiente })) },
    revisarTarifas: revisarTarifas(s),
  };
}

/* ---------------------------------------------------------------- Informe (castellano) */

const eur = (c: number) => `${(c / 100).toFixed(2).replace('.', ',')} €`;
const horas = (m: number) => `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;

/** Informe en castellano para el usuario. Contiene nombres (son sus datos); los IBAN, solo enmascarados. */
export function informe(m: Migracion, p: ResultadoPrueba | null, extra: { fecha: string; volcado: string }): string {
  const L: string[] = [];
  const ibanes = Object.entries(m.ibanes);
  L.push('# Migración Zite → AEE nueva · informe previo', '');
  L.push(`Generado el ${extra.fecha} a partir del volcado \`${extra.volcado}\`. **Nada se ha cargado en producción.**`, '');
  L.push('## 1. Recuento por entidad', '', '| Zite | Filas en Zite | Se migran | Destino |', '|---|---:|---:|---|');
  for (const r of m.recuentos) L.push(`| ${r.tabla} | ${r.zite} | ${r.migrados} | ${r.destino} |`);
  L.push('');
  L.push('## 2. Registros que no se migran (propuesta: decide tú)', '');
  L.push('Por defecto **no se migran**. Para migrar alguno, pon su id en `migrar` de `decisiones.json` y vuelve a ejecutar; para excluir otro, en `noMigrar`.', '');
  if (!m.excluidos.length) L.push('Ninguno.', '');
  else {
    L.push('| Tabla | Id de Zite | Qué es | Motivo | Propuesta |', '|---|---|---|---|---|');
    for (const e of m.excluidos) L.push(`| ${e.tabla} | \`${e.id}\` | ${m.nombres[e.id] ?? ''} | ${e.motivo} | ${e.propuesto ? 'no migrar' : 'no migrar (tu decisión)'} |`);
    L.push('');
  }
  const grupo = (nivel: Nivel, titulo: string) => {
    const hs = m.hallazgos.filter(h => h.nivel === nivel);
    L.push(`## ${titulo} (${hs.length})`, '');
    if (!hs.length) { L.push('Ninguno.', ''); return; }
    L.push('| Tabla | Id de Zite | Hallazgo | Qué se hace |', '|---|---|---|---|');
    for (const h of hs) L.push(`| ${h.tabla} | ${h.ziteId ? `\`${h.ziteId}\`` : ''} | ${h.texto} | ${h.accion} |`);
    L.push('');
  };
  grupo('bloqueo', '3. Bloqueos (hay que resolverlos antes de cargar)');
  grupo('prueba', '4. Indicios de prueba en lo que sí se migra');
  grupo('inconsistencia', '5. Inconsistencias');
  grupo('aviso', '6. Avisos');
  L.push('## 7. Cuentas de administración', '');
  L.push('No se crea ninguna cuenta en la carga. Monitores de Zite con rol de administración (candidatos a las 2 cuentas):', '');
  L.push('| Nombre | Usuario | Rol | Tenía PIN en Zite | Id nuevo |', '|---|---|---|---|---|');
  for (const a of m.administradores) L.push(`| ${a.nombre} | ${a.usuario} | ${a.rol} | ${a.teniaPin ? 'sí' : 'no'} | \`${a.id}\` |`);
  L.push('');
  L.push('## 8. IBAN', '');
  if (!ibanes.length) L.push('Ningún monitor de los que se migran tiene IBAN en Zite: no hay nada que cifrar. Se introducen en la app nueva cuando toque.', '');
  else {
    L.push('No van en el SQL. Se cargan aparte, cifrados con la clave de producción (ver «Cómo cargar»):', '');
    for (const [id, iban] of ibanes) L.push(`- ${m.estado.monitores.find(x => x.id === id)?.nombre}: ${mascaraIban(iban)}`);
    L.push('');
  }
  if (p) {
    L.push('## 9. Prueba en seco (D1 en memoria con todas las migraciones)', '');
    L.push('Filas tras la carga: ' + Object.entries(p.tablas).map(([k, v]) => `${k} ${v}`).join(' · '), '');
    L.push(`**Generación de sesiones** hasta ${p.generacion.hasta} (como la haría la app el primer día, desde el inicio de la temporada):`, '');
    L.push('| Mes | Sesiones nuevas |', '|---|---:|');
    for (const [k, v] of Object.entries(p.generacion.nuevasPorMes).sort()) L.push(`| ${k} | ${v} |`);
    L.push('', `Días con sesiones nuevas: ${p.generacion.fechasNuevas.join(', ') || '—'}.`);
    L.push('', `Sesiones ya migradas que el generador ha modificado: ${p.generacion.cambiadas}. Sesiones nuevas en fechas pasadas (que Zite no tenía): ${p.generacion.nuevasAntesDeHoy.length}${p.generacion.nuevasAntesDeHoy.length ? ` (${p.generacion.nuevasAntesDeHoy.slice(0, 20).join('; ')})` : ''}.`, '');
    for (const [mes, rs] of Object.entries(p.liquidaciones)) {
      L.push(`**Liquidación ${mesTxt(mes)}** (calculada con las reglas nuevas):`, '');
      L.push('| Monitor | Estado | Sesiones | Horas | Importe sesiones | Ajustes | Total | Sin tarifa | Pendientes |', '|---|---|---:|---:|---:|---:|---:|---:|---:|');
      for (const r of rs) L.push(`| ${r.monitor} | ${r.estado}${r.congelado ? ' (congelada)' : ''} | ${r.sesiones} | ${horas(r.minutos)} | ${eur(r.importeSesiones)} | ${eur(r.ajustes)} | ${eur(r.total)} | ${r.sinTarifa} | ${r.pendientes} |`);
      L.push('');
    }
    L.push(`**Familias** (temporada): previsto ${eur(p.familias.previsto)}, cobrado ${eur(p.familias.cobrado)}, pendiente ${eur(p.familias.pendiente)}.`, '');
    if (p.familias.conDeuda.length) {
      L.push(`Con deuda vencida a ${p.generacion.hasta}:`, '');
      for (const f of p.familias.conDeuda) L.push(`- ${f.alumno}: ${eur(f.pendiente)}`);
      L.push('');
    }
    L.push('**«Revisar tarifes»**: ' + (p.revisarTarifas.length ? p.revisarTarifas.join(' · ') : 'sin problemas.'), '');
  }
  return L.join('\n');
}
