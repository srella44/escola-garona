import type { Actividad, Ahora, Alumno, Asignacion, Monitor, NoLectivo, Tarifa, Temporada } from '../tipos';

/*
 * Datos FICTICIOS para la demo y las pruebas de la AEE (y, más adelante, la D1
 * de desarrollo). Ningún nombre, IBAN ni actividad corresponde a una persona o
 * entidad real.
 */

/** Reloj de la demo: un dijaus a mitad de tarde (las clases de 16:30 y 17:30 ya han empezado). */
export const AHORA_DEMO: Ahora = { fecha: '2026-11-26', hora: '17:40' };
/** Mismo momento como instante UTC (Europe/Madrid en invierno = UTC+1). */
export const INSTANTE_DEMO = '2026-11-26T16:40:00.000Z';

export const ADMIN_ID = 'm-admin';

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
