import type {
  Ahora, CambioNoLectivo, CambioTarifa, ConfigTemporada, EntidadAee, DatosActividad, DatosAlumno, DatosEdicionInscripcion, DatosInscripcion, DatosMonitor, DatosNuevaTemporada,
  EstadoAee, EstadoAsistencia, EstadoLiq, FilaImportacion, FilaPrevista, Metodo, ObjetivoPrecio, PlanNuevoPrecio, PlanTemporada, Rol,
} from '@garona/reglas-aee';

/*
 * Fuente de datos de la interfaz. Las mismas pantallas funcionan sobre:
 * - `demo`: el estado ficticio en memoria (build `vite build --mode demo`, un solo HTML);
 * - `api`: la API de Pages Functions + D1 (build normal).
 * Las pantallas leen una «instantánea» (estado parcial con la forma de las reglas) y piden
 * cambios como acciones; la demo las resuelve con las reglas del paquete y la API, en el servidor
 * con esas mismas reglas.
 */

export interface Perfil { id: string; nombre: string; usuario: string; rol: Rol; admin: boolean; imparte: boolean }

/** Pantallas (cada una = una lectura filtrada en la API). */
export type Pantalla =
  | { p: 'ara' }
  | { p: 'mes'; mes: string }
  | { p: 'lista'; id: string }
  | { p: 'inici' }
  | { p: 'familhes'; q?: string; filtro?: 'deute' | 'socis' | 'archivadi'; pagina?: number; temporadaId?: string }
  | { p: 'familha'; id: string; temporadaId?: string }
  | { p: 'inscripcions' }
  | { p: 'sessions'; desde: string; fins: string }
  | { p: 'liquidacions'; mes: string }
  | { p: 'monitors' }
  | { p: 'activitats' }
  | { p: 'temporada' }
  | { p: 'informes'; mes: string }
  | { p: 'assistencia'; desde: string; fins: string; actividadId?: string }
  | { p: 'nauCors' }
  | { p: 'calendari'; temporadaId?: string }
  /** Resúmenes anuales: la temporada activa hasta hoy (de un monitor o de todos). */
  | { p: 'anual'; monitorId?: string }
  | { p: 'entitat' };

export interface Instantanea {
  estado: EstadoAee;
  ahora: Ahora;
  /** `versio` de sesiones (`s:<id>`) y liquidaciones (`l:<monitor>|<mes>`) vistas (solo API). */
  versiones: Record<string, number>;
  /** Lo demás que devuelve la pantalla (p. ej. `versio` de la lista, totales, paginación). */
  extra: Record<string, unknown>;
}

export type Accion =
  | { t: 'lista'; id: string; canvis: Record<string, EstadoAsistencia>; versio: string }
  | { t: 'prova'; id: string; alumneId: string; retirar: boolean }
  | { t: 'marcar'; id: string; accio: 'normal' | 'substitut' | 'anullada'; substitutId?: string; inici?: string; fi?: string; versio?: number; admin: boolean }
  | { t: 'hora'; id: string; inici: string; fi: string; versio?: number; admin: boolean }
  | { t: 'extra'; admin: boolean; datos: { actividadId: string; fecha: string; inicio: string; fin: string; tipo: 'Extraordinària' | 'Recuperacion'; monitorId: string; detalle: string } }
  | { t: 'validar'; ids: string[] }
  | { t: 'resolverExtras'; ids: string[]; aprovar: boolean }
  | { t: 'revisarPrueba'; id: string; decisio: 'Revisat' | 'Descartat' | 'Inscrit'; inscripcio?: DatosInscripcion }
  | { t: 'noLectivo'; fecha: string; motivo: string }
  | { t: 'noLectivos'; cambios: CambioNoLectivo[] }
  | { t: 'quitarNoLectivo'; fecha: string }
  | { t: 'fechasTemporada'; id: string; inicio: string; fin: string }
  | { t: 'inicioUso'; fecha: string | null }
  | { t: 'crearAlumno'; nombre: string; clase: string; nivel: string; peticio: string }
  | { t: 'archivar'; id: string; archivar: boolean }
  | { t: 'eliminarAlumno'; id: string }
  | { t: 'inscribir'; datos: DatosInscripcion; peticio: string }
  | { t: 'baixa'; id: string; fecha: string; motivo: string }
  | { t: 'eliminarInscripcion'; id: string }
  | { t: 'socio'; alumnoId: string; socio: boolean; importe?: number; exento?: boolean; motivo?: string }
  | { t: 'crubar'; conceptos: string[]; fecha: string; metodo: Metodo; peticio: string }
  | { t: 'cobro'; conceptoId: string; importe: number; fecha: string; metodo: Metodo; peticio: string }
  | { t: 'anularCobros'; ids: string[]; motivo: string }
  | { t: 'ajustarConcepto'; id: string; importe: number; exento: boolean; motivo: string }
  | { t: 'anularConcepto'; id: string; motivo: string }
  /** `pin`: el PIN de quien guarda, obligatorio si se pone o cambia un IBAN (reautenticación, ADR 0008). */
  | { t: 'guardarMonitor'; datos: DatosMonitor; pin?: string }
  /** Quitar antes de tiempo el bloqueo temporal de una cuenta. */
  | { t: 'desbloquear'; monitorId: string }
  /** El monitor ha leído el aviso del cambio de su IBAN. */
  | { t: 'avisoIbanVisto' }
  | { t: 'codigo'; monitorId: string }
  | { t: 'avanzarLiq'; mes: string; ids: string[]; destino: EstadoLiq; fechaPago?: string }
  | { t: 'estadoLiq'; mes: string; monitorId: string; destino: EstadoLiq; fechaPago?: string; motivo?: string; versio?: number }
  | { t: 'corregirLiq'; mes: string; monitorId: string; motivo: string }
  | { t: 'observaciones'; mes: string; monitorId: string; texto: string }
  | { t: 'ajuste'; mes: string; monitorId: string; motivo: string; importe: number }
  | { t: 'eliminarAjuste'; id: string }
  | { t: 'guardarActividad'; datos: DatosActividad }
  | { t: 'horario'; id: string; desde: string; dias: number[]; inicio: string; fin: string }
  | { t: 'asignar'; datos: { actividadId: string; monitorId: string; plaza: number; desde: string; hasta: string | null } }
  | { t: 'finalizarAsignacion'; id: string; fins: string }
  | { t: 'substitucion'; datos: { actividadId: string; plaza: number; substitutoId: string; desde: string; hasta: string; dias: number[]; tarifaHora: number | null; observaciones: string } }
  | { t: 'eliminarSubstitucion'; id: string }
  | { t: 'configTemporada'; config: ConfigTemporada }
  | { t: 'editarAlumno'; id: string; datos: DatosAlumno }
  | { t: 'editarInscripcion'; id: string; datos: DatosEdicionInscripcion }
  | { t: 'importar'; filas: FilaImportacion[]; inscribirDesde: string | null; peticio: string }
  | { t: 'nauCorsCrear'; datos: DatosNuevaTemporada }
  | { t: 'nauCorsGuardar'; id: string; datos?: DatosNuevaTemporada; plan?: PlanTemporada }
  | { t: 'nauCorsActivar'; id: string }
  | { t: 'nauCorsDescartar'; id: string }
  | { t: 'saldar'; id: string; saldat: boolean; motivo: string }
  | { t: 'tarifasTemporada'; config: ConfigTemporada; cambios: CambioTarifa[] }
  /** «Aplicar eth prètz nau as inscripcions existentes». */
  | { t: 'nuevoPrecio'; objetivos: ObjetivoPrecio[] }
  | { t: 'eliminarMonitor'; id: string }
  | { t: 'duplicarActividad'; id: string; nombre: string }
  | { t: 'entidad'; datos: EntidadAee };

/** Exportaciones CSV (la API las sirve y las apunta en el registro; la demo las genera aquí). */
export type TipoExportacion = 'assistencia' | 'sessions' | 'activitats' | 'monitors' | 'liquidacions' | 'registre';

/** Calendario de la escuela (u otro documento) de una temporada, sin el contenido. */
export interface MetaDocumento { id: string; nom: string; mime: string; mida: number; actual: boolean; pujatAt: string; pujatPer: string }
export interface TemporadaResumen { id: string; nombre: string; inicio: string; fin: string; estado: string }
/** Lo que pasaría al guardar unos días no lectivos (lo calcula la regla, en el servidor o en la demo). */
export interface EfecteNoLectius { anadits: number; tirats: number; renomenats: number; anullades: number; restablides: number; senseTocar: number }

/** Respuesta de una acción: aviso de la regla (si lo hay) y datos propios (p. ej. ids de pagos, código). */
export interface ResultadoAccion { aviso: string | null; datos: Record<string, unknown> }

export interface EntradaRegistro { id: string; at: string; quien: string; accion: string; detalle: string }

/** Error con el formato de la API ({error, missatge}); `estado` 0 = sin conexión. */
export class ErrorFuente extends Error {
  readonly estado: number;
  readonly codigo: string;
  constructor(estado: number, missatge: string, codigo = '') {
    super(missatge);
    this.estado = estado;
    this.codigo = codigo;
  }
}

export interface Fuente {
  modo: 'demo' | 'api';
  /** Usuario de la sesión abierta (cookie en la API); null si hay que entrar. */
  jo(): Promise<Perfil | null>;
  entrar(usuari: string, pin: string): Promise<Perfil>;
  activar(usuari: string, codi: string, pin: string, pin2: string): Promise<Perfil>;
  sortir(): Promise<void>;
  cambiarPin(actual: string, pin: string, pin2: string): Promise<void>;
  leer(p: Pantalla): Promise<Instantanea>;
  /** Solo la demo: lectura inmediata (el estado ya está en memoria). */
  leerYa?: (p: Pantalla) => Instantanea;
  /** Solo la demo: avisa de cada cambio del estado en memoria. */
  suscribir?: (f: () => void) => () => void;
  hacer(a: Accion): Promise<ResultadoAccion>;
  buscarPrueba(sesionId: string, q: string): Promise<{ id: string; nombre: string; clase: string }[]>;
  revelarIban(monitorId: string): Promise<string>;
  registro(op: { q?: string; abans?: string }): Promise<{ entradas: EntradaRegistro[]; seguent: string | null }>;
  /** Calendario escolar de una temporada (PDF o imagen, validado también en el servidor). */
  subirCalendario(temporadaId: string, f: File): Promise<MetaDocumento>;
  /** Dirección para ver un documento (la API la sirve solo a la administración; la demo, en memoria). */
  urlDocumento(id: string): string;
  /** Contenido de un documento (para leer el PDF en el navegador). */
  bytesDocumento(id: string): Promise<ArrayBuffer>;
  /** Previsión de un cambio de días no lectivos, sin guardar. */
  preverNoLectivos(cambios: CambioNoLectivo[]): Promise<EfecteNoLectius>;
  /** Descarga el CSV de cobros (la demo, de los alumnos indicados; la API, de la temporada). */
  exportarCsv(alumnoIds?: string[]): Promise<void>;
  /** Descarga otra exportación CSV con sus filtros (p. ej. `desde`, `fins`, `activitat`, `alumne`, `q`). Queda en el registro. */
  exportar(tipo: TipoExportacion, filtros?: Record<string, string | undefined>): Promise<void>;
  /** El IBAN ya consultado se ha copiado: lo apunta en el registro. */
  ibanCopiado(monitorId: string): Promise<void>;
  /** IBAN completos para el documento «damb IBAN» del mes (solo administración; queda en el registro). */
  ibanesMes(mes: string, monitorIds?: string[]): Promise<Record<string, string>>;
  /** Vista previa de una importación (duplicados con la base, errores) sin guardar. */
  preverImportacion(filas: FilaImportacion[], inscribirDesde: string | null): Promise<FilaPrevista[]>;
  /** Qué cargos cambiarían (y cuáles quedan fuera) al aplicar los precios vigentes a lo ya inscrito, sin guardar. */
  preverNuevoPrecio(objetivos: ObjetivoPrecio[]): Promise<PlanNuevoPrecio[]>;
  /** Solo la demo. */
  reiniciar?: () => void;
  /** Solo la demo: datos de acceso ficticios y hora fija que enseña la pantalla de entrada. */
  demo?: { pin: string; usuario: string; codigo: string; ahora: Ahora; usuarios: string[] };
}

export const clavePantalla = (p: Pantalla) => JSON.stringify(p);
