/*
 * Datos FICTICIOS para la demo de las Bibliotèques.
 * Ningún nombre, título, autor ni ISBN corresponde a una persona o un libro reales.
 * Los ISBN son inventados (prefijo 978-84-99999) aunque tienen el dígito de control correcto.
 */

/** Fecha «de hoy» de la demo: fija para que la demo y los tests sean reproducibles. */
export const HOY = '2026-11-27';
/** Persona de la consola en la demo (responsable con todos los permisos). */
export const ACTOR = 'Responsable (demo)';

export type BibliotecaId = '4au' | 'generau';
export type TipoLector = 'alumno' | 'docente' | 'admin';
export type EstadoEjemplar = 'disponible' | 'prestado' | 'pendienteColocar' | 'inactivo' | 'perdido' | 'deteriorado';
export type RevisionSinopsis = 'Verificada' | 'Pendent de revision';
export type OrigenSinopsis = 'Manual' | 'API bibliografica' | 'IA · Originala';

export const LENGUAS = ['Aranés', 'Catalan', 'Castelhan', 'Francés', 'Anglés'] as const;
export const CICLOS = ['Educacion Infantila', 'Cicle Iniciau', 'Cicle Miei', 'Cicle Superior', 'Lectura juvenila'] as const;
export type Lengua = (typeof LENGUAS)[number];
export type Ciclo = (typeof CICLOS)[number];

export interface Biblioteca {
  id: BibliotecaId;
  nombre: string;
  /** Prefijo del código individual de cada ejemplar (mejora 6). */
  prefijo: string;
  duracionDias: number;
  maxActivos: number;
  maxProrrogas: number;
  diasProrroga: number;
  modoRetorno: 'estanteria' | 'punto';
  puntoRetorno: string;
  /** Solo generau: ¿el alumnado puede prestar? Depende además del permiso por curso. */
  permiteAlumnado: boolean;
  /** cursoId → puede prestar (solo se mira si permiteAlumnado). */
  permisosCurso: Record<string, boolean>;
}

/** Quiosco = dispositivo registrado con token (mejora 1). La demo no guarda el token, solo si está autorizado. */
export interface Quiosco {
  id: string; bibliotecaId: BibliotecaId; nombre: string; hardware: string;
  autorizado: boolean; ultimaConexion: string;
}

export interface Ubicacion {
  id: string; bibliotecaId: BibliotecaId; espacio: string; zona: string; estanteria: string; balda: string;
}

export interface Sinopsis { texto: string; origen: OrigenSinopsis; revision: RevisionSinopsis }

export interface Titulo {
  id: string; titulo: string; autor: string; editorial: string;
  /** null = libro sin ISBN (antiguo, donación…). Se presta igual con el código del ejemplar. */
  isbn: string | null;
  lenguas: Lengua[]; ciclos: Ciclo[]; edad: string; tematicas: string[];
  sinopsis: Sinopsis | null;
  /** Color del marcador de portada (no se cargan imágenes externas). */
  color: string;
  altaEn: string;
}

export interface Ejemplar {
  id: string; codigo: string; tituloId: string; bibliotecaId: BibliotecaId;
  ubicacionId: string; estado: EstadoEjemplar; fondo: string;
}

export interface Curso { id: string; codigo: string; nombre: string }

export interface Lector {
  id: string; nombre: string; carnet: string; tipo: TipoLector;
  cursoId: string | null; grupo: string; activo: boolean; puedePrestar: boolean;
}

export interface Prestamo {
  id: string; lectorId: string; ejemplarId: string; bibliotecaId: BibliotecaId; quioscoId: string;
  fecha: string; vence: string; devuelto: string | null;
  /** «anulado»: préstamo deshecho al momento desde el quiosco o la consola (Cancelled en la app actual). */
  estado: 'activo' | 'devuelto' | 'anulado'; prorrogas: number;
}

export interface Valoracion { lectorId: string; tituloId: string; bibliotecaId: BibliotecaId; estrellas: number }

export type AccionIncidencia = 'Reportada' | 'Recuperat' | 'Reparat' | 'Encara dehòra de circulacion' | 'Reactivat';
export interface EventoIncidencia { fecha: string; accion: AccionIncidencia; notas: string; por: string }
export interface Incidencia {
  id: string; ejemplarId: string; tipo: 'perdido' | 'deteriorado'; fecha: string; notas: string;
  prestamoId: string | null; resuelta: boolean; vuelveCirculacion: boolean; eventos: EventoIncidencia[];
}

export interface LecturaInventario { ejemplarId: string; hallazgo: 'Localizat' | 'Ubicacion diferenta' | 'En prèstec' }
export interface SesionInventario {
  id: string; bibliotecaId: BibliotecaId; ubicacionId: string | null; inicio: string;
  estado: 'iniciada' | 'cerrada'; lecturas: LecturaInventario[];
}

export interface Auditoria { at: string; actor: string; accion: string; detalle: string; bibliotecaId: BibliotecaId | null }

/* ---------------- Catálogo fijo ---------------- */

export const CURSOS: Curso[] = [
  { id: 'c-3au', codigo: '3au', nombre: '3au' },
  { id: 'c-4au', codigo: '4au', nombre: '4au' },
  { id: 'c-5au', codigo: '5au', nombre: '5au' },
  { id: 'c-6au', codigo: '6au', nombre: '6au' },
];

export const BIBLIOTECAS_INICIALES: Biblioteca[] = [
  {
    id: '4au', nombre: 'Bibliotèca de 4au', prefijo: '4AU', duracionDias: 21, maxActivos: 3, maxProrrogas: 1, diasProrroga: 7,
    modoRetorno: 'estanteria', puntoRetorno: '', permiteAlumnado: false, permisosCurso: {},
  },
  {
    id: 'generau', nombre: 'Bibliotèca generau', prefijo: 'GEN', duracionDias: 21, maxActivos: 3, maxProrrogas: 1, diasProrroga: 7,
    modoRetorno: 'punto', puntoRetorno: 'Carret de retorn, ath costat dera pòrta', permiteAlumnado: true,
    permisosCurso: { 'c-3au': false, 'c-4au': false, 'c-5au': true, 'c-6au': true },
  },
];

export const QUIOSCOS_INICIALES: Quiosco[] = [
  { id: 'q-4au', bibliotecaId: '4au', nombre: 'Quiòsc de 4au', hardware: 'Raspberry Pi 5', autorizado: true, ultimaConexion: `${HOY}T08:55` },
  { id: 'q-generau', bibliotecaId: 'generau', nombre: 'Quiòsc generau', hardware: 'Raspberry Pi 3', autorizado: true, ultimaConexion: `${HOY}T08:41` },
];

export const UBICACIONES: Ubicacion[] = [
  { id: 'u-4a-1', bibliotecaId: '4au', espacio: 'Aula de 4au B', zona: 'Racon de lectura', estanteria: 'A', balda: '1' },
  { id: 'u-4a-2', bibliotecaId: '4au', espacio: 'Aula de 4au B', zona: 'Racon de lectura', estanteria: 'A', balda: '2' },
  { id: 'u-4a-3', bibliotecaId: '4au', espacio: 'Aula de 4au B', zona: 'Armari', estanteria: 'B', balda: '1' },
  { id: 'u-ge-1', bibliotecaId: 'generau', espacio: 'Sala de lectura', zona: 'Narrativa', estanteria: '1', balda: '2' },
  { id: 'u-ge-2', bibliotecaId: 'generau', espacio: 'Sala de lectura', zona: 'Narrativa', estanteria: '2', balda: '1' },
  { id: 'u-ge-3', bibliotecaId: 'generau', espacio: 'Sala de lectura', zona: 'Coneishements', estanteria: '4', balda: '3' },
  { id: 'u-ge-4', bibliotecaId: 'generau', espacio: 'Sala petita', zona: 'Albums', estanteria: '1', balda: '1' },
];

const isbn = (n: number) => {
  const base = `9788499999${String(n).padStart(2, "0")}`;
  const suma = [...base].reduce((acc, d, i) => acc + Number(d) * (i % 2 ? 3 : 1), 0);
  return `${base}${(10 - (suma % 10)) % 10}`;
};

const V = (texto: string, origen: OrigenSinopsis = 'Manual'): Sinopsis => ({ texto, origen, revision: 'Verificada' });
const IA = (texto: string): Sinopsis => ({ texto, origen: 'IA · Originala', revision: 'Pendent de revision' });

export const TITULOS_INICIALES: Titulo[] = [
  { id: 't01', titulo: 'Eth gat que comptaue estèles', autor: 'R. Montanèr', editorial: 'Edicions deth Pònt', isbn: isbn(1),
    lenguas: ['Aranés'], ciclos: ['Cicle Iniciau', 'Cicle Miei'], edad: '7–9 ans', tematicas: ['Animaus', 'Astronomia'],
    sinopsis: V('Un gat curiós puge cada nuet ena teulada entà comptar es estèles. Quan ua desapareish, decidís anar-la a cercar damb era ajuda des sòns amics deth vilatge.'),
    color: '#174f5a', altaEn: '2026-11-20' },
  { id: 't02', titulo: 'Era lua dera val', autor: 'S. Arrèu', editorial: 'Edicions deth Pònt', isbn: isbn(2),
    lenguas: ['Aranés'], ciclos: ['Cicle Miei'], edad: '8–10 ans', tematicas: ['Natura', 'Aventures'],
    sinopsis: IA('Ua mainada e eth sòn pair seguissen eth camin dera lua tath fons dera val, a on es aigües parlen e es arbes guarden secrets ancians que cau descubrir abans dera prima.'),
    color: '#237479', altaEn: '2026-11-24' },
  { id: 't03', titulo: 'El drac de paper', autor: 'J. Fabra i Sol', editorial: 'Llibres del Cingle', isbn: isbn(3),
    lenguas: ['Catalan'], ciclos: ['Cicle Iniciau'], edad: '6–8 ans', tematicas: ['Fantasia'],
    sinopsis: V('Un drac fet amb fulls de diari cobra vida un dia de vent i ha d’aprendre a volar sense trencar-se.'),
    color: '#dd8a78', altaEn: '2026-05-12' },
  { id: 't04', titulo: 'La biblioteca de los relojes parados', autor: 'L. Ibarra', editorial: 'Ediciones Faro Norte', isbn: isbn(4),
    lenguas: ['Castelhan'], ciclos: ['Cicle Superior', 'Lectura juvenila'], edad: 'a compdar de 10 ans', tematicas: ['Misteri', 'Fantasia'],
    sinopsis: V('En una biblioteca donde todos los relojes marcan la misma hora, una lectora descubre que cada libro abre una puerta a un día distinto.', 'API bibliografica'),
    color: '#5b4a8a', altaEn: '2025-10-02' },
  { id: 't05', titulo: 'Le phare des mouettes', autor: 'C. Dumèr', editorial: 'Éditions Vent d’Ouest', isbn: isbn(5),
    lenguas: ['Francés'], ciclos: ['Cicle Miei', 'Cicle Superior'], edad: '9–11 ans', tematicas: ['Mar', 'Amistat'],
    sinopsis: null, color: '#2f6b9a', altaEn: '2026-02-14' },
  { id: 't06', titulo: 'The Lantern Fox', autor: 'E. Harlow', editorial: 'Pinecone Press', isbn: isbn(6),
    lenguas: ['Anglés'], ciclos: ['Cicle Miei'], edad: '8–10 ans', tematicas: ['Animaus', 'Aventures'],
    sinopsis: IA('Ua guilha que pòrte ua lantèrna guide es animaus perdudi deth bòsc enquia era sua casa, mès un dia era lum comence a apagar-se e cau trobar-ne era rason.'),
    color: '#b5642a', altaEn: '2026-11-18' },
  { id: 't07', titulo: 'Contes deth Pirenèu (edicion antica)', autor: 'Recuelh popular', editorial: 'Sense editoriau', isbn: null,
    lenguas: ['Aranés'], ciclos: ['Cicle Superior'], edad: '10–12 ans', tematicas: ['Tradicions'],
    sinopsis: V('Recuelh de condes populars dera montanha, recuelhudi de viva votz. Exemplar sense ISBN: se prèste damb eth còdi deth sòn exemplar.'),
    color: '#6d6a3a', altaEn: '2024-09-10' },
  { id: 't08', titulo: 'Matemàtiques de butxaca', autor: 'P. Roig', editorial: 'Llibres del Cingle', isbn: isbn(8),
    lenguas: ['Catalan'], ciclos: ['Cicle Superior'], edad: '10–12 ans', tematicas: ['Ciéncia'],
    sinopsis: V('Jocs i reptes per descobrir que les matemàtiques són a tot arreu: a la cuina, al pati i al mercat.'),
    color: '#3a7d44', altaEn: '2025-03-03' },
  { id: 't09', titulo: 'Era bruisha de Varradòs', autor: 'M. Sabatèr', editorial: 'Edicions deth Pònt', isbn: isbn(9),
    lenguas: ['Aranés'], ciclos: ['Cicle Miei', 'Cicle Superior'], edad: '9–12 ans', tematicas: ['Fantasia', 'Tradicions'],
    sinopsis: V('Ua bruisha que non sap hèr encantaments viu ath cant deth riu. Quan arriben es nhèus, era mainadèra deth vilatge descobrís qu’era sua magia ei d’ua auta sòrta.'),
    color: '#8a3b5c', altaEn: '2026-01-15' },
  { id: 't10', titulo: 'Planetas en la mochila', autor: 'A. Quintana', editorial: 'Ediciones Faro Norte', isbn: isbn(10),
    lenguas: ['Castelhan'], ciclos: ['Cicle Superior'], edad: '10–12 ans', tematicas: ['Astronomia', 'Ciéncia'],
    sinopsis: V('Un viaje por el sistema solar con experimentos sencillos para hacer en casa o en clase.', 'API bibliografica'),
    color: '#1f3b70', altaEn: '2026-11-25' },
  { id: 't11', titulo: 'Eth arrosinhòu e eth vent', autor: 'N. Castèth', editorial: 'Edicions deth Pònt', isbn: isbn(11),
    lenguas: ['Aranés'], ciclos: ['Educacion Infantila', 'Cicle Iniciau'], edad: '4–7 ans', tematicas: ['Animaus', 'Natura'],
    sinopsis: V('Un arrosinhòu petit vò cantar mès hòrt qu’eth vent. Un album entà léger en votz nauta.'),
    color: '#c2483c', altaEn: '2025-11-30' },
  { id: 't12', titulo: 'Detectius del pati', autor: 'G. Vall-llosera', editorial: 'Llibres del Cingle', isbn: isbn(12),
    lenguas: ['Catalan'], ciclos: ['Cicle Miei'], edad: '8–10 ans', tematicas: ['Misteri', 'Amistat'],
    sinopsis: IA('Tres amics resòlven eth misteri des pilòtes que desapareishen deth pati, damb un quasernet, ua lupa e fòrça paciéncia.'),
    color: '#2a6f6f', altaEn: '2026-11-10' },
  { id: 't13', titulo: 'Atlas de animales imposibles', autor: 'V. Orduña', editorial: 'Ediciones Faro Norte', isbn: isbn(13),
    lenguas: ['Castelhan'], ciclos: ['Cicle Iniciau', 'Cicle Miei'], edad: '6–10 ans', tematicas: ['Animaus', 'Ciéncia'],
    sinopsis: null, color: '#a3701c', altaEn: '2025-06-20' },
  { id: 't14', titulo: 'Quasèrn de viatge (fotocòpia relligada)', autor: 'Taller de 4au', editorial: 'Escòla', isbn: null,
    lenguas: ['Aranés', 'Catalan'], ciclos: ['Cicle Miei'], edad: '8–10 ans', tematicas: ['Tradicions'],
    sinopsis: null, color: '#536673', altaEn: '2026-11-05' },
];

export const LECTORES: Lector[] = [
  { id: 'l01', nombre: 'A. Sèrra', carnet: 'EG-000101', tipo: 'alumno', cursoId: 'c-4au', grupo: '4au B', activo: true, puedePrestar: true },
  { id: 'l02', nombre: 'B. Còsta', carnet: 'EG-000102', tipo: 'alumno', cursoId: 'c-4au', grupo: '4au B', activo: true, puedePrestar: true },
  { id: 'l03', nombre: 'C. Bonet', carnet: 'EG-000103', tipo: 'alumno', cursoId: 'c-5au', grupo: '5au A', activo: true, puedePrestar: true },
  { id: 'l04', nombre: 'D. Vidau', carnet: 'EG-000104', tipo: 'alumno', cursoId: 'c-6au', grupo: '6au A', activo: true, puedePrestar: true },
  { id: 'l05', nombre: 'E. Ròs', carnet: 'EG-000105', tipo: 'alumno', cursoId: 'c-3au', grupo: '3au A', activo: true, puedePrestar: true },
  { id: 'l06', nombre: 'F. Pujòl', carnet: 'EG-000106', tipo: 'alumno', cursoId: 'c-5au', grupo: '5au B', activo: false, puedePrestar: true },
  { id: 'l07', nombre: 'G. Lacasa', carnet: 'EG-000107', tipo: 'alumno', cursoId: 'c-6au', grupo: '6au B', activo: true, puedePrestar: true },
  { id: 'l08', nombre: 'H. Mir', carnet: 'EG-000108', tipo: 'alumno', cursoId: 'c-4au', grupo: '4au B', activo: true, puedePrestar: true },
  { id: 'l20', nombre: 'M. Arrèu', carnet: 'EG-000201', tipo: 'docente', cursoId: null, grupo: 'Mèstres', activo: true, puedePrestar: true },
  { id: 'l21', nombre: 'P. Gasset', carnet: 'EG-000202', tipo: 'docente', cursoId: null, grupo: 'Mèstres', activo: true, puedePrestar: true },
  { id: 'l30', nombre: 'Responsable (demo)', carnet: 'EG-000301', tipo: 'admin', cursoId: null, grupo: 'Administracion', activo: true, puedePrestar: true },
];

/* Ejemplares: código individual por biblioteca (4AU-000001, GEN-000001…). */
const E = (n: number, bib: BibliotecaId, tituloId: string, ubicacionId: string, estado: EstadoEjemplar = 'disponible', fondo = 'Fons dera escòla'): Ejemplar =>
  ({ id: `e-${bib}-${n}`, codigo: `${bib === '4au' ? '4AU' : 'GEN'}-${String(n).padStart(6, '0')}`, tituloId, bibliotecaId: bib, ubicacionId, estado, fondo });

export const EJEMPLARES_INICIALES: Ejemplar[] = [
  E(1, '4au', 't01', 'u-4a-1', 'prestado'),
  E(2, '4au', 't01', 'u-4a-1'),
  E(3, '4au', 't02', 'u-4a-1', 'prestado', 'Prèstec dera familha 7'),
  E(4, '4au', 't03', 'u-4a-2'),
  E(5, '4au', 't06', 'u-4a-2', 'prestado', 'Prèstec dera familha 7'),
  E(6, '4au', 't09', 'u-4a-2'),
  E(7, '4au', 't11', 'u-4a-3'),
  E(8, '4au', 't12', 'u-4a-3'),
  E(9, '4au', 't14', 'u-4a-3'),
  E(10, '4au', 't13', 'u-4a-3', 'inactivo'),
  E(11, '4au', 't01', 'u-4a-2', 'disponible', 'Prèstec dera familha 7'),
  E(1, 'generau', 't01', 'u-ge-1'),
  E(2, 'generau', 't02', 'u-ge-1'),
  E(3, 'generau', 't04', 'u-ge-1', 'prestado'),
  E(4, 'generau', 't04', 'u-ge-1'),
  E(5, 'generau', 't05', 'u-ge-2', 'prestado'),
  E(6, 'generau', 't07', 'u-ge-2'),
  E(7, 'generau', 't08', 'u-ge-3', 'prestado'),
  E(8, 'generau', 't09', 'u-ge-2', 'perdido'),
  E(9, 'generau', 't10', 'u-ge-3'),
  E(10, 'generau', 't10', 'u-ge-3', 'prestado'),
  E(11, 'generau', 't11', 'u-ge-4'),
  E(12, 'generau', 't13', 'u-ge-3', 'pendienteColocar'),
  E(13, 'generau', 't06', 'u-ge-2'),
  E(14, 'generau', 't12', 'u-ge-2', 'prestado'),
];

const P = (id: string, lectorId: string, ejemplarId: string, bibliotecaId: BibliotecaId, fecha: string, vence: string,
  devuelto: string | null = null, prorrogas = 0): Prestamo => ({
  id, lectorId, ejemplarId, bibliotecaId, quioscoId: bibliotecaId === '4au' ? 'q-4au' : 'q-generau',
  fecha, vence, devuelto, estado: devuelto ? 'devuelto' : 'activo', prorrogas,
});

export const PRESTAMOS_INICIALES: Prestamo[] = [
  // A. Sèrra (4au): un préstamo activo en plazo, sin prórrogas → puede prorrogar.
  P('PR-1A2B3C01', 'l01', 'e-4au-1', '4au', '2026-11-16', '2026-12-07'),
  // B. Còsta (4au): préstamo vencido → bloqueado en los dos quioscos.
  P('PR-1A2B3C02', 'l02', 'e-4au-3', '4au', '2026-10-27', '2026-11-17'),
  // M. Arrèu (docente): 1 en 4au + 2 en generau = 3 → límite alcanzado en cualquier quiosco.
  P('PR-1A2B3C03', 'l20', 'e-4au-5', '4au', '2026-11-20', '2026-12-11'),
  P('PR-1A2B3C04', 'l20', 'e-generau-3', 'generau', '2026-11-18', '2026-12-09'),
  P('PR-1A2B3C05', 'l20', 'e-generau-7', 'generau', '2026-11-23', '2026-12-14'),
  // G. Lacasa (6au): ya prorrogado una vez → no puede volver a prorrogar.
  P('PR-1A2B3C06', 'l07', 'e-generau-5', 'generau', '2026-10-30', '2026-11-27', null, 1),
  // C. Bonet (5au): préstamo activo con incidencia de deterioro abierta.
  P('PR-1A2B3C07', 'l03', 'e-generau-14', 'generau', '2026-11-12', '2026-12-03'),
  // P. Gasset (docente): vence mañana.
  P('PR-1A2B3C08', 'l21', 'e-generau-10', 'generau', '2026-11-07', '2026-11-28'),
  // Historial devuelto (para valoraciones y lecturas).
  P('PR-0F0E0D01', 'l01', 'e-4au-4', '4au', '2026-10-01', '2026-10-22', '2026-10-15'),
  P('PR-0F0E0D02', 'l08', 'e-4au-6', '4au', '2026-10-05', '2026-10-26', '2026-10-20'),
  P('PR-0F0E0D03', 'l03', 'e-generau-1', 'generau', '2026-09-20', '2026-10-11', '2026-10-09'),
  P('PR-0F0E0D04', 'l04', 'e-generau-4', 'generau', '2026-09-25', '2026-10-16', '2026-10-14'),
  P('PR-0F0E0D05', 'l04', 'e-generau-9', 'generau', '2026-10-20', '2026-11-10', '2026-11-06'),
  P('PR-0F0E0D06', 'l21', 'e-generau-6', 'generau', '2026-09-15', '2026-10-06', '2026-10-01'),
  P('PR-0F0E0D07', 'l08', 'e-4au-8', '4au', '2026-11-02', '2026-11-23', '2026-11-19'),
];

export const VALORACIONES_INICIALES: Valoracion[] = [
  { lectorId: 'l01', tituloId: 't03', bibliotecaId: '4au', estrellas: 4 },
  { lectorId: 'l08', tituloId: 't09', bibliotecaId: '4au', estrellas: 5 },
  { lectorId: 'l03', tituloId: 't01', bibliotecaId: 'generau', estrellas: 5 },
  { lectorId: 'l04', tituloId: 't04', bibliotecaId: 'generau', estrellas: 4 },
  { lectorId: 'l04', tituloId: 't10', bibliotecaId: 'generau', estrellas: 5 },
  { lectorId: 'l21', tituloId: 't07', bibliotecaId: 'generau', estrellas: 3 },
  { lectorId: 'l08', tituloId: 't12', bibliotecaId: '4au', estrellas: 4 },
];

export const INCIDENCIAS_INICIALES: Incidencia[] = [
  { id: 'inc-1', ejemplarId: 'e-generau-8', tipo: 'perdido', fecha: '2026-11-03', notas: 'Non apareish dempús der inventari de seteme.',
    prestamoId: null, resuelta: false, vuelveCirculacion: false,
    eventos: [{ fecha: '2026-11-03', accion: 'Reportada', notas: 'Non apareish dempús der inventari de seteme.', por: 'Responsable (demo)' }] },
  { id: 'inc-2', ejemplarId: 'e-4au-10', tipo: 'deteriorado', fecha: '2026-10-08', notas: 'Paginas arrincades.',
    prestamoId: null, resuelta: true, vuelveCirculacion: false,
    eventos: [
      { fecha: '2026-10-08', accion: 'Reportada', notas: 'Paginas arrincades.', por: 'Responsable (demo)' },
      { fecha: '2026-10-20', accion: 'Reparat', notas: 'Reparat de forma provisionau; se retire entà revisar.', por: 'Responsable (demo)' },
    ] },
  { id: 'inc-3', ejemplarId: 'e-generau-14', tipo: 'deteriorado', fecha: '2026-11-25', notas: 'Era familha avise qu’a queigut aigua sus era cubèrta.',
    prestamoId: 'PR-1A2B3C07', resuelta: false, vuelveCirculacion: false,
    eventos: [{ fecha: '2026-11-25', accion: 'Reportada', notas: 'Era familha avise qu’a queigut aigua sus era cubèrta.', por: 'Responsable (demo)' }] },
];

export function estadoInicial() {
  return {
    bibliotecas: BIBLIOTECAS_INICIALES.map(b => ({ ...b, permisosCurso: { ...b.permisosCurso } })),
    quioscos: QUIOSCOS_INICIALES.map(q => ({ ...q })),
    titulos: TITULOS_INICIALES.map(t => ({ ...t })),
    ejemplares: EJEMPLARES_INICIALES.map(e => ({ ...e })),
    lectores: LECTORES.map(l => ({ ...l })),
    prestamos: PRESTAMOS_INICIALES.map(p => ({ ...p })),
    valoraciones: VALORACIONES_INICIALES.map(v => ({ ...v })),
    incidencias: INCIDENCIAS_INICIALES.map(i => ({ ...i, eventos: [...i.eventos] })),
    inventarios: [
      { id: 'inv-1', bibliotecaId: 'generau', ubicacionId: null, inicio: `${HOY}T09:10`, estado: 'iniciada',
        lecturas: [
          { ejemplarId: 'e-generau-1', hallazgo: 'Localizat' }, { ejemplarId: 'e-generau-2', hallazgo: 'Localizat' },
          { ejemplarId: 'e-generau-4', hallazgo: 'Localizat' }, { ejemplarId: 'e-generau-13', hallazgo: 'Localizat' },
        ] },
    ] as SesionInventario[],
    auditoria: [
      { at: `${HOY}T09:10`, actor: 'Responsable (demo)', accion: 'Inventari començat', detalle: 'Bibliotèca generau · totes es ubicacions', bibliotecaId: 'generau' },
      { at: '2026-11-25T12:02', actor: 'Responsable (demo)', accion: 'Incidéncia creada', detalle: 'GEN-000014 · deteriorat', bibliotecaId: 'generau' },
      { at: '2026-11-23T10:31', actor: 'Quiòsc generau', accion: 'Prèstec creat', detalle: 'PR-1A2B3C05 · GEN-000007', bibliotecaId: 'generau' },
    ] as Auditoria[],
  };
}
export type EstadoDemo = ReturnType<typeof estadoInicial>;
