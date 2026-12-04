import type {
  EstadoTurno, Excepcion, DatosAlumno as DatosAlumnoRegla, DatosEscenario, Docente, EntradaDocente, EntradaImportacion, EstadoEscenaris, Etapa, FilaPreviaDocente, FilaPrevista, FormaCaratula, ModoMedia, Nota,
  RolDocente, VistaAlumno,
} from '@garona/reglas-escenarios';

/*
 * Fuente de datos de la interfaz. Las mismas pantallas funcionan sobre:
 * - `demo`: el estado ficticio en memoria (build `vite build --mode demo`, un solo HTML);
 * - `api`: la API de Pages Functions + D1 (build normal).
 * Las pantallas leen el estado (filtrado por rol en la API) con la forma de las reglas y piden cambios
 * como acciones; la demo las resuelve con las reglas del paquete y la API, en el servidor con esas
 * mismas reglas (y la base de datos repite las duras).
 */

export interface EstatClauEnllac { pista: string; creada: string; darrerUs: string | null }

export interface Perfil { id: string; nombre: string; usuario: string; rol: RolDocente }

/** Cualquier acción puede llevar la excepción que la dirección ha confirmado en la interfaz (`excepcio` en la API). */
export type Accion = AccionBase & { excepcion?: Excepcion };

type AccionBase =
  | { t: 'elegir'; alumnoId: string; trimestreId: string; turno: number; escenarioId: string; excepcional?: boolean; motivo?: string; excepcion?: Excepcion }
  | { t: 'absent'; alumnoId: string; trimestreId: string; turno: number; excepcion?: Excepcion }
  | { t: 'suprimir'; alumnoId: string; trimestreId: string; turno: number; excepcion?: Excepcion }
  | { t: 'notas'; partId: string; cambios: Record<string, Nota | null> }
  | { t: 'barrar'; partId: string }
  | { t: 'absencia'; partId: string }
  | { t: 'reabrir'; partId: string }
  | { t: 'texto'; partId: string; texto: string; revision: number; barrar?: boolean }
  | { t: 'barrarTorn'; partId: string }
  | { t: 'reabrirTorn'; partId: string }
  | { t: 'revisar'; alumnoId: string; trimestreId: string; textoFamilias: string | null; validar: boolean }
  | { t: 'reabrirInforme'; alumnoId: string; trimestreId: string }
  | { t: 'ajuste'; alumnoId: string; trimestreId: string; objetivo: string; valor: number; motivo: string }
  | { t: 'webTurno'; turnoId: string; abierto: boolean }
  | { t: 'estadoTurno'; turnoId: string; estado: EstadoTurno }
  | { t: 'nuevoTurno'; trimestreId: string }
  | { t: 'modoMedia'; modo: ModoMedia }
  | { t: 'trimestre'; trimestreId: string; cerrado: boolean }
  /* Consola de la dirección */
  | { t: 'alumno'; id: string | null; datos: DatosAlumnoRegla }
  | { t: 'bajaAlumno'; id: string; activo: boolean }
  | { t: 'eliminarAlumnos'; ids: string[] }
  | { t: 'tutor'; claseId: string; docenteId: string | null }
  | { t: 'responsables'; escenarioId: string; etapa: Etapa; docentes: string[] | null; abiertas: boolean }
  | { t: 'escenario'; id: string | null; datos: DatosEscenario; abiertas: boolean }
  | { t: 'formaCaratula'; forma: FormaCaratula }
  /* Bajas temporales del profesorado (ADR 0013) */
  | { t: 'baja'; titularId: string; sustitutoId: string; inicio: string; finPrevista: string | null }
  | { t: 'finBaja'; id: string };

export type ResultadoAccion =
  | { ok: true; estado: EstadoEscenaris; extra?: Record<string, unknown> }
  | { ok: false; mensaje: string; conflicto?: { texto: string; revision: number } };

export interface CuentaDocente {
  id: string; nom: string; usuari: string; rol: RolDocente; actiu: boolean;
  acces: 'actiu' | 'codi' | 'sense'; intents: number; blocatFins: string | null;
}
export interface DocenteCreado { id: string; nom: string; usuari: string; rol: RolDocente }

export type DatosAlumno = VistaAlumno | { obert: false };

export interface ControlDemo {
  personas: Docente[];
  persona(): string;
  setPersona(id: string): void;
  reiniciar(): void;
  /** Otro docente guarda el texto compartido mientras lo editas (para ver el conflicto). */
  simularEdicion(partId: string): void;
  usuariosAlumnos: string[];
}

export interface Fuente {
  modo: 'demo' | 'api';
  /** Solo en la demo: persona, reinicio y simulaciones. */
  demo?: ControlDemo;
  /* Profesorado */
  sesion(): Promise<Perfil | null>;
  entrar(usuari: string, pin: string): Promise<Perfil>;
  activar(usuari: string, codi: string, pin: string, pin2: string): Promise<Perfil>;
  salir(): Promise<void>;
  cambiarPin(actual: string, pin: string, pin2: string): Promise<void>;
  /** Clave de enlace con Tutoria (ADR 0022): la activa (sin el secreto), crear una nueva (se ve una vez) y revocarla. */
  /** `undefined`: el enlace no está activado para este docente (no se enseña nada). */
  clauEnllac(): Promise<EstatClauEnllac | null | undefined>;
  crearClauEnllac(): Promise<{ clau: string; estat: EstatClauEnllac }>;
  revocarClauEnllac(): Promise<void>;
  estado(): Promise<{ estado: EstadoEscenaris; yo: Docente }>;
  /** Aplica la acción en el servidor (la demo, en memoria). `local` = el estado ya calculado aquí con la misma regla. */
  accion(a: Accion, local: EstadoEscenaris): Promise<ResultadoAccion>;
  /* Administración */
  docentes(): Promise<CuentaDocente[]>;
  altaDocente(nom: string, usuari: string, rol: RolDocente): Promise<void>;
  codigo(docenteId: string): Promise<{ codi: string; caduca: string }>;
  desbloquear(docenteId: string): Promise<void>;
  editarDocente(docenteId: string, nom: string, rol: RolDocente): Promise<void>;
  activarDocente(docenteId: string, actiu: boolean): Promise<void>;
  /** Baja temporal con un sustituto NUEVO (solo administración): cuenta, código de activación y baja en un paso. */
  bajaConSustitutoNuevo(d: { titularId: string; nom: string; usuari: string; inicio: string; finPrevista: string | null }): Promise<{ codi: string; caduca: string }>;
  /**
   * Importación del profesorado (solo administración): vista previa; con `importar`, crea las cuentas buenas (sin
   * código: la interfaz pide después uno por cuenta con `codigo`).
   */
  importarDocentes(filas: EntradaDocente[], importar: boolean): Promise<{ files: FilaPreviaDocente[]; creats: DocenteCreado[] }>;
  /** Importación de alumnado: vista previa (y, con `importar`, crea las filas buenas). */
  importarAlumnos(filas: EntradaImportacion[], importar: boolean): Promise<{ files: FilaPrevista[]; creats: number }>;
  /** Carátula ya reducida (WebP o JPEG) de un escenario; devuelve la versión nueva. */
  subirCaratula(escenarioId: string, imagen: Blob, dim: { amplada: number; nautada: number }): Promise<string>;
  quitarCaratula(escenarioId: string): Promise<void>;
  /** Dirección de la imagen de una carátula (versión en la URL: caché larga). */
  urlCaratula(escenarioId: string, version: string): string;
  /* Alumnado */
  webAlumnat(): Promise<{ obert: boolean; sessio: boolean }>;
  /** Borra avisos de la campana (por docente; en la app real, en el servidor). */
  descartarAvisos(claus: string[]): Promise<void>;
  entrarAlumno(usuari: string): Promise<void>;
  salirAlumno(): Promise<void>;
  vistaAlumno(): Promise<DatosAlumno>;
  triar(turnoId: string, escenarioId: string): Promise<void>;
}

export class ErrorFuente extends Error {
  readonly estado: number;
  readonly codigo: string;
  readonly datos: Record<string, unknown>;
  constructor(estado: number, missatge: string, codigo = '', datos: Record<string, unknown> = {}) {
    super(missatge);
    this.estado = estado;
    this.codigo = codigo;
    this.datos = datos;
  }
}

export const mensajeError = (e: unknown) => (e instanceof ErrorFuente ? e.message : 'Error inesperat. Torna-i a ensajar.');
