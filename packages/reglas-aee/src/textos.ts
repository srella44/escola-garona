import type { Alumno, Franja, TipoSesion, TipoTarifa } from './tipos';

/** Id del pack (inscripción que cubre varias actividades; composición en la configuración de la temporada). */
export const PACK_ID = 'pack';
/** Id de actividad de la cuota de socio en los cargos. */
export const SOCIO_ID = 'member';

export const MESES = ['gèr', 'hereuèr', 'març', 'abriu', 'mai', 'junh', 'junhsèga', 'agost', 'seteme', 'octobre', 'noveme', 'deseme'];
export const DIAS = ['', 'Deluns', 'Dimars', 'Dimèrcles', 'Dijaus', 'Diuendres', 'Dissabte', 'Dimenge'];
export const DIAS_CORTOS = ['', 'Dl', 'Dm', 'Dc', 'Dj', 'Dv', 'Ds', 'Dg'];
/*
 * Rótulos para la interfaz de valores guardados (claves de D1 con CHECK, comparados en el código):
 * el valor no cambia, solo lo que se enseña.
 */
export const FRANJA_TXT: Record<Franja, string> = { Infantila: 'Infantila', 'Primària': 'Primària', Tarde: 'Dempús de dinar' };
export const TIPO_SESION_TXT: Record<TipoSesion, string> = { 'Ordinària': 'Ordinària', 'Extraordinària': 'Extraordinària', Recuperacion: 'Recuperacion', Cancelada: 'Anullada' };
export const ESTADO_ALTA_TXT: Record<Alumno['estado'], string> = { Actiu: 'Actiu', Baixa: 'Baisha' };
export const TIPO_TARIFA_TXT: Record<TipoTarifa, string> = {
  monitor: 'Tarifa deth monitor',
  activitat: 'Tarifa per ora dera activitat',
  fix: 'Impòrt fix per classa',
};
