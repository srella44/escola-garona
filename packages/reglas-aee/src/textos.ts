import type { TipoTarifa } from './tipos';

/** Id del pack (inscripción que cubre varias actividades; composición en la configuración de la temporada). */
export const PACK_ID = 'pack';
/** Id de actividad de la cuota de socio en los cargos. */
export const SOCIO_ID = 'member';

export const MESES = ['gèr', 'hereuèr', 'març', 'abriu', 'mai', 'junh', 'junhsèga', 'agost', 'seteme', 'octobre', 'noveme', 'deseme'];
export const DIAS = ['', 'Deluns', 'Dimars', 'Dimèrcles', 'Dijaus', 'Divendres', 'Dissabte', 'Dimenge'];
export const DIAS_CORTOS = ['', 'Dl', 'Dm', 'Dc', 'Dj', 'Dv', 'Ds', 'Dg'];
export const TIPO_TARIFA_TXT: Record<TipoTarifa, string> = {
  monitor: 'Tarifa deth monitor',
  activitat: 'Tarifa per ora dera activitat',
  fix: 'Impòrt fix per classa',
};
