import { esResponsable, sustitutoDe, sustituyeEn, tutorEfectivo } from './efectivo';
import { etapaDe, type Etapa } from './etapas';
import type {
  Alumno, Clase, Docente, Escenario, EstadoEscenaris, Indicador, Participacion, Registro, Rubrica, Trimestre,
} from './tipos';

/* Búsquedas y permisos comunes. Todas reciben el estado: nada global. */

export const alumno = (s: EstadoEscenaris, id: string): Alumno | undefined => s.alumnos.find(a => a.id === id);
export const clase = (s: EstadoEscenaris, id: string | null | undefined): Clase | undefined => s.clases.find(c => c.id === id);
export const claseDe = (s: EstadoEscenaris, alumnoId: string): Clase | undefined => clase(s, alumno(s, alumnoId)?.claseId);
export const escenario = (s: EstadoEscenaris, id: string | null | undefined): Escenario | undefined => s.escenarios.find(e => e.id === id);
export const trimestre = (s: EstadoEscenaris, id: string): Trimestre | undefined => s.trimestres.find(t => t.id === id);
export const docente = (s: EstadoEscenaris, id: string | null | undefined): Docente | undefined => s.docentes.find(d => d.id === id);
export const nombreAlumno = (s: EstadoEscenaris, id: string) => alumno(s, id)?.nombre ?? '—';
/** Nombre de pila e inicial del primer apellido («Arnau S.»): lo que ve el propio alumno en su web. */
export function nombreCorto(a: Pick<Alumno, 'nombre' | 'nombrePila' | 'apellidos'>): string {
  if (a.nombrePila === undefined) return a.nombre;
  const ini = (a.apellidos ?? '').trim()[0];
  return ini ? `${a.nombrePila} ${ini.toUpperCase()}.` : a.nombrePila;
}
export const alumnosDeClase = (s: EstadoEscenaris, claseId: string) => s.alumnos.filter(a => a.claseId === claseId);
export const etapaDeAlumno = (s: EstadoEscenaris, alumnoId: string): Etapa | undefined => {
  const c = claseDe(s, alumnoId);
  return c ? etapaDe(c.nivel) : undefined;
};

/** Dirección y administración deciden lo mismo en las reglas; la administración además gestiona cuentas. */
export const esDireccion = (d: Pick<Docente, 'rol'>) => d.rol === 'direccio' || d.rol === 'admin';
/** Solo la administración (no la dirección): abrir y cerrar la web del alumnado. */
export const esAdministracion = (d: Pick<Docente, 'rol'>) => d.rol === 'admin';
/**
 * Tutor de la clase HOY: el tutor guardado o, si está de baja, su sustituto (ADR 0013). El titular de baja
 * no lo es mientras dura la baja (solo consulta).
 */
export const esTutorDe = (s: EstadoEscenaris, d: Pick<Docente, 'id'>, claseId: string) => tutorEfectivo(s, clase(s, claseId)) === d.id;
export const clasesTutor = (s: EstadoEscenaris, d: Pick<Docente, 'id'>) => s.clases.filter(c => tutorEfectivo(s, c) === d.id);
/** Puede registrar elecciones de esa clase: su tutor (efectivo) o la dirección. */
export const puedeAsignar = (s: EstadoEscenaris, d: Docente, claseId?: string) =>
  esDireccion(d) || (claseId ? esTutorDe(s, d, claseId) : clasesTutor(s, d).length > 0);
/** Solo los responsables efectivos de la participación (o la dirección) evalúan. */
export const puedeEvaluar = (s: EstadoEscenaris, d: Docente, p: Pick<Participacion, 'responsables'>) => esDireccion(d) || esResponsable(s, d.id, p);

/**
 * Nombre con que firma `yo` una acción sobre algo de esos titulares: «Mèstra Nora (substitucion de Mèstra Aura)»
 * si lo hace sustituyendo a uno de baja; si no, su nombre. También da el id del titular (o null).
 */
export function firma(s: EstadoEscenaris, yo: Pick<Docente, 'id' | 'nombre'>, titulares: readonly (string | null | undefined)[]): { nombre: string; sustituyeA: string | null } {
  const t = sustituyeEn(s, yo.id, titulares);
  return { nombre: t ? `${yo.nombre} (substitucion de ${docente(s, t)?.nombre ?? '—'})` : yo.nombre, sustituyeA: t };
}
/** «Mèstra Nora (substitucion de Mèstra Aura)» para un autor guardado. */
export const nombreAutor = (s: EstadoEscenaris, autorId: string | null | undefined, sustituyeA?: string | null) =>
  autorId ? `${docente(s, autorId)?.nombre ?? '—'}${sustituyeA ? ` (substitucion de ${docente(s, sustituyeA)?.nombre ?? '—'})` : ''}` : '';
/** Responsables de un escenario en una etapa (lista vacía = sin configurar). */
export const responsablesDe = (e: Escenario | undefined, etapa: Etapa | undefined) => (e && etapa ? e.responsables[etapa] ?? [] : []);
/** El escenario existe en esa etapa (tiene entrada de responsables). */
export const disponibleEnEtapa = (e: Escenario, etapa: Etapa) => e.activo && e.responsables[etapa] !== undefined;

export const rubrica = (s: EstadoEscenaris, id: string | null | undefined): Rubrica | undefined => s.rubricas.find(r => r.id === id);
/** Indicadores de la versión de rúbrica de la participación (vacío si no tiene). */
export const indicadoresDe = (s: EstadoEscenaris, p: Pick<Participacion, 'rubricaId'>): Indicador[] => rubrica(s, p.rubricaId)?.indicadores ?? [];

/**
 * Rúbrica activa para una etapa y trimestre: la de la etapa; en el 1.er trimestre, si Cicle superior
 * no tiene, la de Cicle iniciau (compatibilidad); en el 3.º, no. Infantil puede no tener.
 */
export function rubricaPara(s: EstadoEscenaris, etapa: Etapa, numeroTrimestre: number): Rubrica | undefined {
  const activa = (e: Etapa) => s.rubricas.filter(r => r.etapa === e && r.activa && r.indicadores.length).sort((a, b) => b.version - a.version)[0];
  return activa(etapa) ?? (etapa === 'Cicle superior' && numeroTrimestre === 1 ? activa('Cicle iniciau') : undefined);
}

export function anotar(s: EstadoEscenaris, quien: string, accion: string, detalle: string, at = ''): EstadoEscenaris {
  const r: Registro = { at, quien, accion, detalle };
  return { ...s, registro: [r, ...s.registro] };
}

/** «1 alumne», «2 alumnes»: el número con la forma singular o plural (aranés). */
export const pl = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`;

export const r2 = (n: number) => Math.round(n * 100) / 100;
export const media = (v: readonly number[]) => (v.length ? r2(v.reduce((a, b) => a + b, 0) / v.length) : null);
export const fallo = (mensaje: string) => ({ ok: false as const, mensaje });

export function contarEstados(parts: readonly Pick<Participacion, 'estado'>[]) {
  const c: Record<Participacion['estado'], number> = { Pendent: 0, 'En cors': 0, Acabada: 0, ABSENT: 0 };
  for (const p of parts) c[p.estado]++;
  return c;
}

/** Texto corto de un trimestre: «1èr trim.» */
export const trimCorto = (t: Pick<Trimestre, 'numero'> | undefined) => (t ? `${t.numero}${t.numero === 1 ? 'èr' : 'au'} trim.` : '');

/** «Mèstra Aura e Mèstre Dàrius» */
/** «A», «A e B», «A, B e C». */
export const listaY = (n: readonly string[]) => (n.length > 1 ? `${n.slice(0, -1).join(', ')} e ${n.at(-1)}` : n[0] ?? '');

export function nombresDocentes(s: EstadoEscenaris, ids: readonly string[]) {
  return listaY(ids.map(id => docente(s, id)?.nombre ?? '—'));
}

/** Como `nombresDocentes`, pero con quien lo hace hoy: «Mèstra Elna (substitucion de Mèstra Aura)». */
export function nombresHoy(s: EstadoEscenaris, ids: readonly string[]) {
  const n = ids.map(id => {
    const x = sustitutoDe(s, id);
    return x ? `${docente(s, x)?.nombre ?? '—'} (substitucion de ${docente(s, id)?.nombre ?? '—'})` : docente(s, id)?.nombre ?? '—';
  });
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} e ${n.at(-1)}` : n[0] ?? '';
}
