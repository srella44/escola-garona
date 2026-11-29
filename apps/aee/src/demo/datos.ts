/*
 * Datos FICTICIOS para la demo de la AEE. Ningún nombre, IBAN ni actividad
 * corresponde a una persona o entidad real. Importes en céntimos enteros,
 * duraciones en minutos enteros, fechas ISO `YYYY-MM-DD`, meses `YYYY-MM`.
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
  /** €/hora (tipo «activitat») o € por clase (tipo «fix»), en céntimos. null = pendiente. */
  tarifa: number | null;
}

export type Rol = 'Monitor' | 'Administrador AEE' | 'Administrador AEE + Monitor';
export interface Monitor {
  id: string; nombre: string; usuario: string; rol: Rol; activo: boolean;
  /** céntimos por hora; null = «Tarifa pendenta». */
  tarifaHora: number | null;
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
}
export type Metodo = 'Efectiu' | 'Transferéncia' | 'D’auti';
export interface Cobro { id: string; clave: string; conceptoId: string; alumnoId: string; fecha: string; metodo: Metodo; importe: number; anulado: boolean; motivo: string }
export type EstadoAsistencia = 'Pendent' | 'PRESENT' | 'ABSENT';
export interface Asistencia { clave: string; sesionId: string; alumnoId: string; estado: EstadoAsistencia }
export interface Registro { at: string; quien: string; accion: string; detalle: string }

/**
 * Acceso por usuario + PIN. En la demo el PIN se guarda en claro; la app real
 * guarda un hash (PBKDF2) y el código de activación también hasheado y caducable.
 */
export interface Credencial { monitorId: string; pin: string | null; codigoActivacion: string | null; intentos: number; bloqueado: boolean }

/** Alumno «a pròva» en una sesión: no crea inscripción ni cuota; avisa a la administración. */
export type EstadoPrueba = 'Pendent' | 'Revisat' | 'Inscrit' | 'Descartat' | 'Anullada';
export interface Prueba { id: string; sesionId: string; actividadId: string; alumnoId: string; fecha: string; monitorId: string; estado: EstadoPrueba }

export interface EstadoDemo {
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
  pruebas: Prueba[];
  /** Contador para ids deterministas. */
  secuencia: number;
}

/** Reloj de la demo: un dijaus a mitad de tarde (las clases de 16:30 y 17:30 ya han empezado). */
export const AHORA_DEMO = { fecha: '2026-11-26', hora: '17:40' };

export const PACK_ID = 'pack';
export const ADMIN_ID = 'm-admin';

export const MESES = ['gèr', 'hereuèr', 'març', 'abriu', 'mai', 'junh', 'junhsèga', 'agost', 'seteme', 'octobre', 'noveme', 'deseme'];
export const DIAS = ['', 'Deluns', 'Dimars', 'Dimèrcles', 'Dijaus', 'Divendres', 'Dissabte', 'Dimenge'];
export const DIAS_CORTOS = ['', 'Dl', 'Dm', 'Dc', 'Dj', 'Dv', 'Ds', 'Dg'];
export const TIPO_TARIFA_TXT: Record<TipoTarifa, string> = {
  monitor: 'Tarifa deth monitor',
  activitat: 'Tarifa per ora dera activitat',
  fix: 'Impòrt fix per classa',
};

export const TEMPORADA: Temporada = {
  id: 't-2627', nombre: 'Curs 2026/27', inicio: '2026-09-14', fin: '2027-06-22',
  config: {
    cuotaSocio: 3000,
    precioPack: 18000,
    etiquetaPack: 'Pack de psicomotricitat (dus dies)',
    packIncluye: ['a-psico-dl', 'a-psico-dj'],
    anualEsperado: 10000,
    mensualSugerido: 1250,
    mensualSugeridoTarde: 1500,
    anualSugerido: 10000,
  },
};

const T0 = TEMPORADA.inicio;

export const ACTIVIDADES: Actividad[] = [
  { id: 'a-psico-dl', nombre: 'Psicomotricitat · deluns', grupo: 'Infantila I3–I5', franja: 'Infantila', estado: 'Activa', inicio: '2026-10-01', fin: '2027-05-31',
    horarios: [{ desde: T0, dias: [1], inicio: '16:30', fin: '17:30' }], tipoTarifa: 'monitor', tarifa: null },
  { id: 'a-psico-dj', nombre: 'Psicomotricitat · dijaus', grupo: 'Infantila I3–I5', franja: 'Infantila', estado: 'Activa', inicio: '2026-10-01', fin: '2027-05-31',
    horarios: [{ desde: T0, dias: [4], inicio: '16:30', fin: '17:30' }], tipoTarifa: 'monitor', tarifa: null },
  { id: 'a-escacs', nombre: 'Escacs', grupo: 'Primària 3au–6au', franja: 'Primària', estado: 'Activa', inicio: '2026-10-01', fin: '2027-05-31',
    horarios: [{ desde: T0, dias: [2, 4], inicio: '16:30', fin: '17:30' }], tipoTarifa: 'activitat', tarifa: 2000 },
  { id: 'a-teatre', nombre: 'Teatre', grupo: 'Primària 1èr–3au', franja: 'Primària', estado: 'Activa', inicio: '2026-10-01', fin: '2027-05-31',
    horarios: [
      { desde: T0, dias: [3], inicio: '16:30', fin: '17:30' },
      { desde: '2026-11-02', dias: [3], inicio: '16:45', fin: '17:45' },
    ], tipoTarifa: 'fix', tarifa: 2500 },
  { id: 'a-robotica', nombre: 'Robòtica', grupo: 'Primària 4au–6au', franja: 'Tarde', estado: 'Activa', inicio: '2026-10-01', fin: '2027-05-31',
    horarios: [{ desde: T0, dias: [1, 4], inicio: '17:30', fin: '19:00' }], tipoTarifa: 'monitor', tarifa: null },
  { id: 'a-multiesport', nombre: 'Multiesport', grupo: 'Primària 1èr–6au', franja: 'Primària', estado: 'Activa', inicio: '2026-10-01', fin: '2027-05-31',
    horarios: [{ desde: T0, dias: [2, 5], inicio: '16:30', fin: '17:30' }], tipoTarifa: 'monitor', tarifa: null },
  { id: 'a-ceramica', nombre: 'Ceramica (pròva pilòt)', grupo: 'Primària 5au–6au', franja: 'Tarde', estado: 'Inactiva', inicio: null, fin: null,
    horarios: [{ desde: T0, dias: [5], inicio: '17:30', fin: '18:30' }], tipoTarifa: 'monitor', tarifa: null },
];

export const MONITORES: Monitor[] = [
  { id: ADMIN_ID, nombre: 'Administracion AEE (demo)', usuario: 'admin.demo', rol: 'Administrador AEE', activo: true, tarifaHora: null, iban: '' },
  { id: 'm-aina', nombre: 'Aina Portet', usuario: 'aina.portet', rol: 'Monitor', activo: true, tarifaHora: 1500, iban: 'ES0000000000000000000001' },
  { id: 'm-jep', nombre: 'Jèp Calvet', usuario: 'jep.calvet', rol: 'Monitor', activo: true, tarifaHora: 1600, iban: 'ES0000000000000000000002' },
  { id: 'm-pau', nombre: 'Pau Arjò', usuario: 'pau.arjo', rol: 'Administrador AEE + Monitor', activo: true, tarifaHora: 1700, iban: 'ES0000000000000000000003' },
  { id: 'm-marta', nombre: 'Marta Sòla', usuario: 'marta.sola', rol: 'Monitor', activo: true, tarifaHora: 1600, iban: 'ES0000000000000000000004' },
  { id: 'm-nuri', nombre: 'Nuri Bonet', usuario: 'nuri.bonet', rol: 'Monitor', activo: true, tarifaHora: 1500, iban: 'ES0000000000000000000005' },
  { id: 'm-quim', nombre: 'Quim Rius', usuario: 'quim.rius', rol: 'Monitor', activo: true, tarifaHora: null, iban: '' },
];

export const ASIGNACIONES: Asignacion[] = [
  { id: 'as-1', actividadId: 'a-psico-dl', monitorId: 'm-aina', plaza: 1, desde: T0, hasta: null },
  { id: 'as-2', actividadId: 'a-psico-dj', monitorId: 'm-aina', plaza: 1, desde: T0, hasta: null },
  { id: 'as-3', actividadId: 'a-escacs', monitorId: 'm-jep', plaza: 1, desde: T0, hasta: null },
  { id: 'as-4', actividadId: 'a-teatre', monitorId: 'm-pau', plaza: 1, desde: T0, hasta: null },
  { id: 'as-5', actividadId: 'a-robotica', monitorId: 'm-marta', plaza: 1, desde: T0, hasta: null },
  { id: 'as-6', actividadId: 'a-robotica', monitorId: 'm-pau', plaza: 2, desde: T0, hasta: null },
  { id: 'as-7', actividadId: 'a-multiesport', monitorId: 'm-nuri', plaza: 1, desde: T0, hasta: '2026-10-31' },
  { id: 'as-8', actividadId: 'a-multiesport', monitorId: 'm-marta', plaza: 1, desde: '2026-11-01', hasta: null },
];

export const NO_LECTIVOS: NoLectivo[] = [
  { fecha: '2026-10-12', motivo: 'Hèsta' },
  { fecha: '2026-11-20', motivo: 'Jornada non lectiva (demo)' },
];

const NOMBRES = ['Arnau', 'Bruna', 'Cèlia', 'Dàlia', 'Èric', 'Fèlix', 'Gal·la', 'Iu', 'Jana', 'Lluc', 'Mar', 'Nil', 'Oriana', 'Pèire', 'Quèta', 'Roc', 'Sira', 'Tèo', 'Úrsula', 'Vèra', 'Xavi', 'Zoè', 'Àlex', 'Biel', 'Carla', 'Dídac', 'Emma', 'Fèrran', 'Greta', 'Hug'];
const APELLIDOS = ['Exemple', 'Ficticí', 'Demostra', 'Provatèra', 'Inventat', 'Simulat'];
const CLASES: [string, string][] = [['I3 A', 'I3'], ['I4 A', 'I4'], ['I5 A', 'I5'], ['1èr A', '1èr'], ['2au A', '2au'], ['3au A', '3au'], ['4au A', '4au'], ['5au A', '5au'], ['6au A', '6au']];

export const ALUMNOS: Alumno[] = NOMBRES.map((n, i) => {
  const [clase, nivel] = CLASES[i % CLASES.length];
  return { id: `al-${String(i + 1).padStart(2, '0')}`, nombre: `${n} ${APELLIDOS[i % APELLIDOS.length]}`, clase, nivel, estado: 'Actiu', archivado: false };
});

export const TARIFAS: Tarifa[] = [
  ...['a-psico-dl', 'a-psico-dj', 'a-escacs', 'a-teatre', 'a-multiesport'].flatMap(a => [
    { clave: `${TEMPORADA.id}|${a}|Mensuau`, temporadaId: TEMPORADA.id, actividadId: a, frecuencia: 'Mensuau' as const, importe: 1250 },
    { clave: `${TEMPORADA.id}|${a}|Annau`, temporadaId: TEMPORADA.id, actividadId: a, frecuencia: 'Annau' as const, importe: 10000 },
  ]),
  { clave: `${TEMPORADA.id}|a-robotica|Mensuau`, temporadaId: TEMPORADA.id, actividadId: 'a-robotica', frecuencia: 'Mensuau', importe: 1500 },
];
