import { PACK_ID, SOCIO_ID } from '@garona/reglas-aee';
import type {
  Actividad, Ajuste, Alumno, Asignacion, Asistencia, Cobro, Concepto, ConfigTemporada, Horario, Inscripcion, Liquidacion, Monitor, NoLectivo,
  Prueba, Sesion, Socio, SubstitucionTemporal, Tarifa, Temporada,
} from '@garona/reglas-aee';

/*
 * Filas de D1 ⇄ tipos de @garona/reglas-aee. Convenciones de la base: booleanos 0/1,
 * JSON en TEXT, pack = 1 con activitat_id NULL, cuota de socio = tipus 'quota'.
 */

export type Fila = Record<string, string | number | null>;
type R = Record<string, unknown>;

const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const sn = (v: unknown) => (v === null || v === undefined ? null : String(v));
const n = (v: unknown) => Number(v);
const nn = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const b = (v: unknown) => Number(v) === 1;
const j = <T>(v: unknown, def: T): T => (typeof v === 'string' && v ? JSON.parse(v) as T : def);
export const bit = (v: boolean) => (v ? 1 : 0);

export const aTemporada = (r: R): Temporada => ({ id: s(r.id), nombre: s(r.nom), inicio: s(r.inici), fin: s(r.fi), config: j<ConfigTemporada>(r.config, {} as ConfigTemporada) });
export const aHorario = (r: R): Horario => ({ desde: s(r.desde), dias: j<number[]>(r.dies, []), inicio: s(r.inici), fin: s(r.fi) });
export const aActividad = (r: R, horarios: Horario[]): Actividad => ({
  id: s(r.id), nombre: s(r.nom), grupo: s(r.grup), franja: s(r.franja) as Actividad['franja'], estado: s(r.estat) as Actividad['estado'],
  inicio: sn(r.inici), fin: sn(r.fi), horarios, tipoTarifa: s(r.tipus_tarifa) as Actividad['tipoTarifa'], tarifa: nn(r.tarifa), descripcion: s(r.descripcio),
});
/** El IBAN nunca se descifra al cargar: `iban` lleva la máscara (vacío = sin IBAN). Solo «revelar» descifra. */
export const aMonitor = (r: R): Monitor => ({
  id: s(r.id), nombre: s(r.nom), usuario: s(r.usuari), rol: s(r.rol) as Monitor['rol'], activo: b(r.actiu), tarifaHora: nn(r.tarifa_hora), iban: s(r.iban_mascara),
});
export const aAsignacion = (r: R): Asignacion => ({ id: s(r.id), actividadId: s(r.activitat_id), monitorId: s(r.monitor_id), plaza: n(r.placa), desde: s(r.desde), hasta: sn(r.fins) });
export const aSubstitucion = (r: R): SubstitucionTemporal => ({
  id: s(r.id), actividadId: s(r.activitat_id), plaza: n(r.placa), titularId: s(r.titular_id), substitutoId: s(r.substitut_id),
  desde: s(r.desde), hasta: s(r.fins), dias: j<number[]>(r.dies, []), tarifaHora: nn(r.tarifa_hora), observaciones: s(r.observacions),
});
export const aNoLectivo = (r: R): NoLectivo => ({ fecha: s(r.data), motivo: s(r.motiu) });
export const aSesion = (r: R): Sesion => ({
  id: s(r.id), clave: s(r.clau), actividadId: s(r.activitat_id), fecha: s(r.data), plaza: nn(r.placa), inicio: s(r.inici), fin: s(r.fi), minutos: n(r.minuts),
  titularId: s(r.titular_id), monitorId: s(r.monitor_id), tipo: s(r.tipus) as Sesion['tipo'], substitucion: b(r.substitucio),
  validacion: sn(r.validacio) as Sesion['validacion'], aprobacion: sn(r.aprovacio) as Sesion['aprobacion'], automatica: b(r.automatica), manual: b(r.manual),
  susTemporalId: sn(r.substitucio_temporal_id), detalle: s(r.detall),
});
export const aLiquidacion = (r: R): Liquidacion => ({
  clave: `${s(r.monitor_id)}|${s(r.mes)}`, monitorId: s(r.monitor_id), mes: s(r.mes), estado: s(r.estat) as Liquidacion['estado'],
  fechaEnvio: sn(r.data_enviament), fechaPago: sn(r.data_pagament), instantanea: j(r.instantania, null), observaciones: s(r.observacions), correcciones: j(r.correccions, []),
});
export const aAjuste = (r: R): Ajuste => ({ id: s(r.id), monitorId: s(r.monitor_id), mes: s(r.mes), motivo: s(r.motiu), importe: n(r.import) });
export const aAlumno = (r: R): Alumno => ({ id: s(r.id), nombre: s(r.nom), clase: s(r.classe), nivel: s(r.nivell), estado: s(r.estat) as Alumno['estado'], archivado: b(r.archivat) });
export const aSocio = (r: R): Socio => ({
  clave: `${s(r.temporada_id)}|${s(r.alumne_id)}|member`, temporadaId: s(r.temporada_id), alumnoId: s(r.alumne_id), socio: b(r.soci), importe: n(r.import), exento: b(r.exempt), motivo: s(r.motiu),
});
export const aTarifa = (r: R): Tarifa => ({
  clave: `${s(r.temporada_id)}|${s(r.activitat_id)}|${s(r.frequencia)}`, temporadaId: s(r.temporada_id), actividadId: s(r.activitat_id), frecuencia: s(r.frequencia) as Tarifa['frecuencia'], importe: n(r.import),
});
/** Las inscripciones 'Anullada' no se cargan: para las reglas no existen. */
export const aInscripcion = (r: R): Inscripcion => ({
  id: s(r.id), temporadaId: s(r.temporada_id), alumnoId: s(r.alumne_id), actividadId: b(r.pack) ? PACK_ID : s(r.activitat_id),
  inicio: s(r.inici), fin: s(r.fi), estado: s(r.estat) as Inscripcion['estado'], frecuencia: s(r.frequencia) as Inscripcion['frecuencia'],
  importe: n(r.import), exento: b(r.exempt), motivo: s(r.motiu),
});
export const aConcepto = (r: R): Concepto => ({
  id: s(r.id), clave: s(r.clau), temporadaId: s(r.temporada_id), alumnoId: s(r.alumne_id),
  actividadId: r.tipus === 'quota' ? SOCIO_ID : r.tipus === 'pack' ? PACK_ID : s(r.activitat_id),
  inscripcionId: sn(r.inscripcio_id), periodo: s(r.periode), etiqueta: s(r.etiqueta), original: n(r.original), importe: n(r.import),
  exento: b(r.exempt), saldat: b(r.saldat), anulado: b(r.anullat), motivo: s(r.motiu), motivoSaldat: s(r.saldat_motiu),
});
export const aCobro = (r: R): Cobro => ({
  id: s(r.id), clave: s(r.clau), conceptoId: s(r.concepte_id), alumnoId: s(r.alumne_id), fecha: s(r.data), metodo: s(r.metode) as Cobro['metodo'],
  importe: n(r.import), anulado: b(r.anullat), motivo: s(r.motiu),
});
export const aAsistencia = (r: R): Asistencia => ({ clave: `${s(r.sessio_id)}|${s(r.alumne_id)}`, sesionId: s(r.sessio_id), alumnoId: s(r.alumne_id), estado: s(r.estat) as Asistencia['estado'] });
export const aPrueba = (r: R): Prueba => ({
  id: s(r.id), sesionId: s(r.sessio_id), actividadId: s(r.activitat_id), alumnoId: s(r.alumne_id), fecha: s(r.data), monitorId: s(r.monitor_id), estado: s(r.estat) as Prueba['estado'],
  inscripcionId: sn(r.inscripcio_id),
});
