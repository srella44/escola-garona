import type { Etapa, Nivel } from './etapas';

/*
 * Modelo de datos de Scenaris (apps de evaluación y de elección). Las reglas trabajan sobre
 * `EstadoEscenaris`: la demo lo tiene entero en memoria; el servidor carga en él SOLO las filas
 * que necesita cada operación (consultas filtradas) y escribe lo que la regla cambia.
 * Las reglas son puras: sin reloj (el instante lo pasa quien llama), sin red y sin navegador.
 */

/** Rol de una cuenta del profesorado. «Tutor» no es un rol: sale de la clase (`Clase.tutorId`). */
export type RolDocente = 'mestre' | 'direccio' | 'admin';

export interface Docente {
  id: string; nombre: string; rol: RolDocente;
  /** Solo al actuar: excepción de la dirección confirmada en la interfaz (poderes.ts). Nunca se guarda. */
  excepcion?: Excepcion;
}

export interface Clase { id: string; nombre: string; nivel: Nivel; grupo: string; tutorId: string | null }

export interface Alumno {
  /** `nombre`: nombre completo para mostrar (nombre de pila + apellidos). */
  id: string; nombre: string; claseId: string;
  /** Usuario del correo escolar (la parte antes de @). Solo lo ve la dirección (y el servidor). */
  usuario?: string;
  /** Partes del nombre (consola de la dirección). Sin ellas, `nombre` es el nombre de pila. */
  nombrePila?: string; apellidos?: string;
}

/**
 * Icono de un escenario (clave de una lista cerrada; la interfaz lo dibuja con su juego de iconos).
 * Junto con el color identifica el escenario en toda la app: elecciones, rúbrica, informes y web del alumnado.
 */
export const ICONOS_ESCENARIO = [
  'robot', 'laboratori', 'ort', 'teatre', 'codina', 'art', 'radio', 'libre', 'musica', 'esport', 'mon', 'camera', 'construccion', 'estela',
] as const;
export type IconoEscenario = (typeof ICONOS_ESCENARIO)[number];

export interface Escenario {
  id: string; nombre: string; color: string;
  /** Icono (ICONOS_ESCENARIO). `emoji` queda como alternativa de texto para lo que no dibuja iconos. */
  icono: IconoEscenario; emoji: string;
  descripcion: string; espacio: string; activo: boolean;
  /** Responsables (1 o 2 docentes) por etapa. Etapa sin entrada = no disponible en esa etapa. */
  responsables: Partial<Record<Etapa, string[]>>;
  /** Versión de la carátula (cartel) subida; null o ausente = ilustración generada con color e icono. */
  caratula?: string | null;
}

/** 1.º y 3.º: rúbrica; 2.º: texto cualitativo compartido. */
export type ModoTrimestre = 'rubrica' | 'escrita';
export interface Trimestre {
  id: string; nombre: string; numero: 1 | 2 | 3; cerrado: boolean; modo: ModoTrimestre;
  /** Cuándo y quién lo barró (si está barrado y se sabe). */
  cerradoAt?: string; cerradoPor?: string;
}

/** Excepción de la dirección confirmada en la interfaz (motivo si la regla lo pide). */
export interface Excepcion { motivo?: string }

export type EstadoTurno = 'Pròxim' | 'Dubèrt' | 'Acabat';
export const ESTADOS_TURNO: readonly EstadoTurno[] = ['Pròxim', 'Dubèrt', 'Acabat'];

export interface TurnoEleccion {
  id: string; trimestreId: string; numero: number; nombre: string;
  /** Web del alumnado abierta para este turno (= estado «Dubèrt»; solo la administración la abre). */
  abierto: boolean;
  /**
   * Estado del turno: «Pròxim» (aún no abierto: no se elige), «Dubèrt» (se elige: alumnado y tutores) o «Acabat»
   * (pasado: se consulta, no se asigna). Sin él, se deduce de `abierto` (datos antiguos). Ver `estadoTurno`.
   */
  estado?: EstadoTurno;
  /** Vacío = todos los niveles. */
  niveles: Nivel[];
  /** Vacío = todo el catálogo activo de la etapa. */
  escenarios: string[];
}

export type TipoPlazaEleccion = 'normal' | 'cuarta' | 'administracion';
export interface Eleccion {
  id: string; alumnoId: string;
  /** Clase del alumno cuando eligió: el cupo se cuenta por esta clase. */
  claseId: string;
  trimestreId: string; turno: number;
  escenarioId: string | null;
  origen: 'Alumne' | 'Mèstre';
  estado: 'Enregistrada' | 'Enlaçada' | 'ABSENT';
  plaza: TipoPlazaEleccion;
  motivo?: string;
  autorId?: string | null;
  /** Titular al que sustituía quien registró la elección (baja temporal), si fue el caso. */
  sustituyeA?: string | null;
  /** Instante de la elección (trazabilidad: «triat per er alumne a les 10:42»). */
  at?: string;
}

/** Escenario hecho en un curso anterior (para «JA REALIZAT»). */
export interface Historico { alumnoId: string; escenarioId: string; curso: string }

/**
 * Plaza que ocupa la elección de un alumno de baja: la base la cuenta en el cupo (ver `soloAlumnadoActivo`).
 * No es tarea ni sale en ninguna lista (el alumno no está en `alumnos`), solo en el recuento de plazas.
 */
export interface PlazaBaja { eleccionId: string; alumnoId: string; claseId: string; escenarioId: string; trimestreId: string; turno: number }

export interface Indicador {
  id: string; codigo: string; texto: string; bloque: string; bloqueTitulo: string; area: string; areaTitulo: string;
  /** Descriptor de cada nivel (1..4), si la rúbrica los tiene: la pantalla de evaluar los enseña al mantener una nota. */
  descriptores?: [string, string, string, string];
}
export interface Rubrica { id: string; etapa: Etapa; version: number; nombre: string; activa: boolean; indicadores: Indicador[] }

export type EstadoParticipacion = 'Pendent' | 'En cors' | 'Acabada' | 'ABSENT';
/** 1..4 o 'NO' («Non avalorat»). */
export type Nota = number | 'NO';
export interface Participacion {
  id: string; eleccionId: string; alumnoId: string; trimestreId: string; turno: number; escenarioId: string;
  /** Versión de rúbrica (trimestres 1 y 3); null en el 2.º o si la etapa aún no tiene. */
  rubricaId: string | null;
  responsables: string[]; estado: EstadoParticipacion;
  /** Estado antes de marcar «ABSENT» (abséncia), para poder deshacer. */
  estadoAnterior?: EstadoParticipacion;
  /** indicadorId → nota */
  notas: Record<string, Nota>;
  /** Último docente que puso notas o cerró la evaluación (autoría). */
  autorId?: string | null;
  /** Si ese docente lo hizo sustituyendo a un responsable de baja: el titular. */
  sustituyeA?: string | null;
}

/** Ajuste final de una media (indicador `item:`, bloque `block:` o área `area:`). */
export interface Ajuste {
  alumnoId: string; trimestreId: string; objetivo: string; valor: number; motivo: string;
  autor: string; calculada: number | null;
}

export interface Registro { at: string; quien: string; accion: string; detalle: string }

/** 2.º trimestre: una versión guardada del documento compartido. */
export interface VersionTexto {
  id: string; alumnoId: string; trimestreId: string; turno: number;
  autorId: string; texto: string; at: string;
  /** Revisión del documento que crea este guardado (1, 2, 3…). Única por alumno y trimestre. */
  revision: number;
  /** Si el autor escribía sustituyendo a un responsable de baja: el titular. */
  sustituyeA?: string | null;
}

export type EstadoInforme = 'Pendent' | 'En cors' | 'Entà revisar' | 'Validat' | 'Barrat';
/** El informe de un alumno en un trimestre (en el 2.º, con el documento compartido). */
export interface DocumentoTexto {
  alumnoId: string; trimestreId: string;
  texto: string; revision: number; estado: EstadoInforme;
  /** Versión unificada para las familias (la edita el tutor antes de validar). */
  textoFamilias: string | null;
  validadoPor?: string;
}

/** Media de bloque y área (decisión de la dirección; por defecto «medias»). */
export type ModoMedia = 'celdas' | 'medias';

export interface Configuracion {
  modoMedia: ModoMedia;
  /** Forma con que se ven las carátulas de los escenarios (por defecto «adhesiu»). */
  formaCaratula?: FormaCaratula;
}

/** Formas de la carátula de un escenario: pegatina orgánica, polaroid con cinta o ventana en arco. */
export const FORMAS_CARATULA = ['adhesiu', 'polaroid', 'arc'] as const;
export type FormaCaratula = (typeof FORMAS_CARATULA)[number];

/**
 * Baja temporal de un docente (enfermedad…) con su sustituto. Mientras dura, el sustituto tiene todas las
 * asignaciones del titular (tutorías y responsabilidades de escenario) y el titular solo consulta.
 * Fechas «AAAA-MM-DD» (día del centro, Europe/Madrid). Vigente si `inicio ≤ D`, `D ≤ finPrevista` (si la hay)
 * y `D < fin` (si se ha acabado a mano: el día de `fin` el titular ya vuelve).
 */
export interface Sustitucion {
  id: string; titularId: string; sustitutoId: string;
  inicio: string; finPrevista: string | null; fin: string | null;
}

export interface EstadoEscenaris {
  curso: { id: string; nombre: string };
  /**
   * Día de hoy en el centro («AAAA-MM-DD»): con él se deciden las sustituciones vigentes. Lo pone quien carga
   * el estado (el servidor, con la hora de la petición; la demo, con el reloj). Sin él, ninguna baja está vigente.
   */
  hoy?: string;
  /** Bajas temporales del profesorado del curso (con su historial). */
  sustituciones?: Sustitucion[];
  /**
   * Alumnado activo matriculado en cada clase (id → número), para todo el profesorado aunque no vea a todos los
   * alumnos (pestaña «Classes»). Lo pone el servidor; sin él, se cuenta `alumnos`.
   */
  alumnosPorClase?: Record<string, number>;
  /** Claves de los avisos de la campana que este docente ha borrado (servidor, por docente). */
  avisosDescartados?: string[];
  trimestres: Trimestre[];
  clases: Clase[];
  alumnos: Alumno[];
  /** Alumnado dado de baja (matriculado en el curso, inactivo). Solo lo carga la dirección. */
  bajas?: Alumno[];
  /** Plazas que siguen ocupando elecciones de alumnado de baja (ver `soloAlumnadoActivo`). */
  plazasBajas?: PlazaBaja[];
  docentes: Docente[];
  escenarios: Escenario[];
  rubricas: Rubrica[];
  turnos: TurnoEleccion[];
  elecciones: Eleccion[];
  historico: Historico[];
  participaciones: Participacion[];
  versiones: VersionTexto[];
  documentos: DocumentoTexto[];
  ajustes: Ajuste[];
  config: Configuracion;
  /** Entradas nuevas primero. En el servidor llega vacío: lo nuevo se inserta en `registre`. */
  registro: Registro[];
}

/** Resultado de una regla que cambia el estado. */
export type Resultado<X = object> = ({ ok: true; estado: EstadoEscenaris } & X) | { ok: false; mensaje: string };
