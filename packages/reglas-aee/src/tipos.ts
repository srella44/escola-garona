/*
 * Tipos del dominio de la AEE. Importes en céntimos enteros, duraciones en
 * minutos enteros, fechas ISO `YYYY-MM-DD`, meses `YYYY-MM`, horas `HH:MM`
 * (hora de negocio: Europe/Madrid) e instantes ISO 8601 en UTC.
 */

export type Franja = 'Infantila' | 'Primària' | 'Tarde';
export type TipoTarifa = 'monitor' | 'activitat' | 'fix';
export type EstadoActividad = 'Activa' | 'Inactiva' | 'Arxivada';

/** Versión del horario de una actividad, vigente desde `desde` (incluido). */
export interface Horario { desde: string; dias: number[]; inicio: string; fin: string }

export interface Actividad {
  id: string; nombre: string; grupo: string; franja: Franja; estado: EstadoActividad;
  inicio: string | null; fin: string | null;
  horarios: Horario[];
  tipoTarifa: TipoTarifa;
  /** Descripción para la administración y las familias (opcional; estados antiguos no la traen). */
  descripcion?: string;
  /** €/hora (tipo «activitat») o € por clase (tipo «fix»), en céntimos. null = pendiente. */
  tarifa: number | null;
}

export type Rol = 'Monitor' | 'Administrador AEE' | 'Administrador AEE + Monitor';
export interface Monitor {
  id: string; nombre: string; usuario: string; rol: Rol; activo: boolean;
  /** céntimos por hora; null = «Tarifa pendenta». */
  tarifaHora: number | null;
  /** IBAN normalizado. En el servidor se guarda cifrado y solo se descifra al revelarlo. */
  iban: string;
}

/** Relación actividad–monitor con vigencia. `plaza` = puesto estable de la clase (1, 2…). */
export interface Asignacion { id: string; actividadId: string; monitorId: string; plaza: number; desde: string; hasta: string | null }

export interface SubstitucionTemporal {
  id: string; actividadId: string; plaza: number; titularId: string; substitutoId: string;
  desde: string; hasta: string; dias: number[]; tarifaHora: number | null; observaciones: string;
}

export type TipoSesion = 'Ordinària' | 'Extraordinària' | 'Recuperacion' | 'Cancelada';
export interface Sesion {
  id: string;
  /** Solo en consultas de agenda. Permite mostrar el avance sin enviar el alumnado de cada día. */
  totalLista?: number;
  /** Identidad estable: actividad|fecha|plaza (o |x<n> para clases extra). Nunca depende de la hora. */
  clave: string;
  actividadId: string; fecha: string; plaza: number | null;
  inicio: string; fin: string; minutos: number;
  /** Monitor habitual de la plaza ese día. */
  titularId: string;
  /** Quien la impartió (y cobra, si procede). */
  monitorId: string;
  tipo: TipoSesion;
  substitucion: boolean;
  validacion: 'Pendenta' | 'Validada' | null;
  /** Solo clases extra: las registradas por un monitor necesitan aprobación. */
  aprobacion: 'Pendenta' | 'Aprovada' | 'Refusada' | null;
  automatica: boolean;
  /** Tocada a mano: el generador ya no la reasigna ni le cambia la hora. */
  manual: boolean;
  susTemporalId: string | null;
  detalle: string;
}

export type EstadoLiq = 'Borrador' | 'Enviada' | 'Revisada' | 'Pagada';
export interface LineaLiq { actividadId: string; sesiones: number; minutos: number; importe: number }
export interface Instantanea { lineas: LineaLiq[]; sesiones: number; minutos: number; importeSesiones: number; ajustes: number; total: number }
export interface Correccion { fecha: string; motivo: string; totalAnterior: number; fechaPagoAnterior: string | null; por: string }
export interface Liquidacion {
  clave: string; monitorId: string; mes: string; estado: EstadoLiq;
  fechaEnvio: string | null; fechaPago: string | null;
  instantanea: Instantanea | null; observaciones: string; correcciones: Correccion[];
}
export interface Ajuste { id: string; monitorId: string; mes: string; motivo: string; importe: number }
export interface NoLectivo { fecha: string; motivo: string }

/** Reglas de precios por temporada (nada fijo en el código). */
export interface ConfigTemporada {
  cuotaSocio: number;
  precioPack: number;
  etiquetaPack: string;
  packIncluye: string[];
  /** Precio esperado por curso de las actividades que no son de tarde (para «Revisar tarifes»). */
  anualEsperado: number;
  mensualSugerido: number;
  mensualSugeridoTarde: number;
  anualSugerido: number;
}
export interface Temporada { id: string; nombre: string; inicio: string; fin: string; config: ConfigTemporada }

export interface Alumno { id: string; nombre: string; clase: string; nivel: string; estado: 'Actiu' | 'Baixa'; archivado: boolean }
export type Frecuencia = 'Mensuau' | 'Annau' | 'Pack';
export interface Tarifa { clave: string; temporadaId: string; actividadId: string; frecuencia: Frecuencia; importe: number }
export interface Socio { clave: string; temporadaId: string; alumnoId: string; socio: boolean; importe: number; exento: boolean; motivo: string }
export interface Inscripcion {
  id: string; temporadaId: string; alumnoId: string; actividadId: string;
  inicio: string; fin: string; estado: 'Actiu' | 'Baixa';
  frecuencia: Frecuencia; importe: number; exento: boolean; motivo: string;
}
export interface Concepto {
  id: string;
  /** temporada|alumno|actividad|inscripcion|periodo (la cuota: temporada|alumno|member). */
  clave: string;
  temporadaId: string; alumnoId: string; actividadId: string; inscripcionId: string | null;
  periodo: string; etiqueta: string; original: number; importe: number;
  exento: boolean; saldat: boolean; anulado: boolean; motivo: string;
  /** Motivo de «Deishar saldat» (vacío si no está saldado). */
  motivoSaldat?: string;
}
export type Metodo = 'Efectiu' | 'Transferéncia' | 'D’auti';
export interface Cobro { id: string; clave: string; conceptoId: string; alumnoId: string; fecha: string; metodo: Metodo; importe: number; anulado: boolean; motivo: string }
export type EstadoAsistencia = 'Pendent' | 'PRESENT' | 'ABSENT';
export interface Asistencia { clave: string; sesionId: string; alumnoId: string; estado: EstadoAsistencia }

/**
 * Entrada del registro de cambios (solo se añade). Las reglas no leen el reloj:
 * dejan `at` vacío y quien persiste el estado lo sella con su instante
 * (`sellarRegistro` en la demo; la columna `creat` en D1).
 */
export interface Registro { at: string; quien: string; accion: string; detalle: string }

/**
 * Credencial de acceso (usuario + PIN). Este paquete nunca calcula hashes:
 * `pin` y `codigoActivacion` son *verificadores* opacos. En la demo son el valor
 * en claro; en el servidor, el hash PBKDF2 calculado fuera del paquete (WebCrypto),
 * que se compara en tiempo constante.
 */
export interface Credencial {
  monitorId: string;
  /** Verificador del PIN; null = cuenta sin activar. */
  pin: string | null;
  /** Verificador del código de activación de un solo uso; null = sin código. */
  codigoActivacion: string | null;
  /** Instante ISO en que caduca el código; null = sin caducidad (solo datos de demo). */
  codigoCaduca: string | null;
  /** Fallos seguidos desde el último acceso correcto. */
  intentos: number;
  /** Bloqueo hasta que la administración genere un código nuevo. */
  bloqueado: boolean;
  /** Pausa temporal tras varios fallos (instante ISO); null = sin pausa. */
  bloqueadoHasta: string | null;
}

/** Alumno «a pròva» en una sesión: no crea inscripción ni cuota; avisa a la administración. */
export type EstadoPrueba = 'Pendent' | 'Revisat' | 'Inscrit' | 'Descartat' | 'Anullada';
export interface Prueba {
  id: string; sesionId: string; actividadId: string; alumnoId: string; fecha: string; monitorId: string; estado: EstadoPrueba;
  /** Inscripción creada al responder «Inscrit» (en D1, `proves.inscripcio_id`). */
  inscripcionId?: string | null;
}

/**
 * Estado sobre el que trabajan las reglas. La demo lo tiene entero en memoria;
 * el servidor carga solo las filas que una regla necesita (consultas filtradas).
 */
export interface EstadoAee {
  temporada: Temporada;
  actividades: Actividad[];
  monitores: Monitor[];
  asignaciones: Asignacion[];
  substituciones: SubstitucionTemporal[];
  noLectivos: NoLectivo[];
  sesiones: Sesion[];
  liquidaciones: Liquidacion[];
  ajustes: Ajuste[];
  alumnos: Alumno[];
  tarifas: Tarifa[];
  socios: Socio[];
  inscripciones: Inscripcion[];
  conceptos: Concepto[];
  cobros: Cobro[];
  asistencias: Asistencia[];
  registro: Registro[];
  credenciales: Credencial[];
  /**
   * Contadores de intentos de usuarios que no existen o no tienen credencial (clave: usuario
   * normalizado en la demo; en el servidor, HMAC del usuario). Así la pausa y el bloqueo dicen
   * lo mismo exista o no el usuario (ADR 0005). Opcional: estados antiguos no lo traen.
   */
  intentosUsuarios?: Record<string, Pick<Credencial, 'intentos' | 'bloqueado' | 'bloqueadoHasta'>>;
  pruebas: Prueba[];
  /** Contador para ids deterministas. */
  secuencia: number;
  /**
   * Generador de ids opcional. El servidor inyecta uno de uuid para que las reglas
   * creen filas con su id definitivo (las claves de cargos y clases extra lo contienen).
   */
  generarId?: (prefijo: string) => string;
}

export type Resultado = { ok: true; estado: EstadoAee; aviso?: string } | { ok: false; mensaje: string };
export interface Actor { id: string; nombre: string; admin: boolean }
/** Momento de negocio (Europe/Madrid), siempre pasado por quien llama: las reglas no leen el reloj. */
export interface Ahora { fecha: string; hora: string }
