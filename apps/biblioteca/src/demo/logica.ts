import {
  CURSOS, UBICACIONES,
  type Auditoria, type Biblioteca, type BibliotecaId, type Ciclo, type Ejemplar, type EstadoDemo, type EstadoEjemplar,
  type Incidencia, type Lector, type Lengua, type Prestamo, type Quiosco, type Titulo,
} from './datos';

/*
 * Reglas de las Bibliotèques. En la app real corren en el servidor, dentro de una transacción,
 * con índices únicos (p. ej. UNIQUE (ejemplar) WHERE estado = 'activo'). En la demo corren en el
 * navegador sobre datos ficticios en memoria. Todas son puras: reciben el estado y devuelven uno nuevo.
 */

export type Resultado<T = object> = ({ ok: true; estado: EstadoDemo } & T) | { ok: false; codigo: CodigoError; mensaje: string };

export type CodigoError =
  | 'QUIOSC_NON_AUTORIZAT' | 'CARNET_DESCONEGUT' | 'CARNET_INACTIU' | 'PRESTECS_VENCUDI' | 'EXEMPLAR_DESCONEGUT'
  | 'AUTA_BIBLIOTECA' | 'INCIDENCIA_DUBERTA' | 'NON_DISPONIBLE' | 'SENSE_PERMIS' | 'JA_PRESTAT' | 'LIMIT'
  | 'PRESTEC_DESCONEGUT' | 'MAXIM_PRORROGUES' | 'VENCUT' | 'NON_PRESTAT' | 'ESTELES' | 'NON_LEGIT'
  | 'INCIDENCIA_RESOLVUDA' | 'NON_INACTIU' | 'INVENTARI_BARRAT';

const error = (codigo: CodigoError, mensaje: string) => ({ ok: false as const, codigo, mensaje });

/* ---------------- Fechas (AAAA-MM-DD, sin horas) ---------------- */

const aFecha = (f: string) => new Date(`${f}T00:00:00Z`);
export function sumarDias(f: string, dias: number) {
  const d = aFecha(f);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
export const diasEntre = (desde: string, hasta: string) => Math.round((aFecha(hasta).getTime() - aFecha(desde).getTime()) / 86_400_000);
export const fechaCorta = (f: string) => { const [a, m, d] = f.slice(0, 10).split('-'); return `${d}/${m}/${a}`; };
const MESES = ['gèr', 'heruèr', 'març', 'abriu', 'mai', 'junh', 'junhsèga', 'agost', 'seteme', 'octobre', 'noveme', 'deseme'];
/** «7 de deseme» (sin año si es el de `hoy`). */
export const fechaLarga = (f: string, hoy?: string) => {
  const [a, m, d] = f.slice(0, 10).split('-').map(Number);
  return `${d} de ${MESES[m - 1]}${hoy && hoy.startsWith(String(a)) ? '' : ` ${a}`}`;
};

/* ---------------- Consultas ---------------- */

export const normalizarCodigo = (c: string) => c.trim().toUpperCase().replace(/\s+/g, '');
export const normalizarIsbn = (c: string) => c.toUpperCase().replace(/[^0-9X]/g, '');

export const biblioteca = (s: EstadoDemo, id: BibliotecaId) => s.bibliotecas.find(b => b.id === id)!;
export const titulo = (s: EstadoDemo, id: string) => s.titulos.find(t => t.id === id)!;
export const ejemplar = (s: EstadoDemo, id: string) => s.ejemplares.find(e => e.id === id)!;
export const lector = (s: EstadoDemo, id: string) => s.lectores.find(l => l.id === id)!;
export const ubicacion = (id: string) => UBICACIONES.find(u => u.id === id)!;
export const curso = (id: string | null) => CURSOS.find(c => c.id === id);
export const tituloDeEjemplar = (s: EstadoDemo, ejemplarId: string) => titulo(s, ejemplar(s, ejemplarId).tituloId);

export const buscarLector = (s: EstadoDemo, carnet: string) => s.lectores.find(l => l.carnet === normalizarCodigo(carnet));
export const buscarEjemplar = (s: EstadoDemo, codigo: string) => s.ejemplares.find(e => e.codigo === normalizarCodigo(codigo));

/**
 * Lectura del quiosco: primero el código del ejemplar; si no, se acepta un ISBN como alternativa
 * y se devuelven los ejemplares candidatos de ESTA biblioteca para que la persona elija el físico.
 * Préstamo: disponibles sin incidencia abierta. Retorno: con préstamo activo.
 */
export type Lectura =
  | { tipo: 'ejemplar'; ejemplar: Ejemplar }
  | { tipo: 'isbn'; candidatos: Ejemplar[] }
  | { tipo: 'nada' };
export function leerCodigoQuiosco(s: EstadoDemo, bibliotecaId: BibliotecaId, leido: string, para: 'prestec' | 'retorn'): Lectura {
  const e = buscarEjemplar(s, leido);
  if (e) return { tipo: 'ejemplar', ejemplar: e };
  const isbn = normalizarIsbn(leido);
  if (!/^(\d{9}[\dX]|\d{13})$/.test(isbn)) return { tipo: 'nada' };
  const titulos = new Set(s.titulos.filter(t => t.isbn && normalizarIsbn(t.isbn) === isbn).map(t => t.id));
  if (!titulos.size) return { tipo: 'nada' };
  const candidatos = s.ejemplares.filter(x => x.bibliotecaId === bibliotecaId && titulos.has(x.tituloId)
    && (para === 'prestec'
      ? x.estado === 'disponible' && !incidenciasAbiertas(s, x.id).length && !prestamoActivoDe(s, x.id)
      : !!prestamoActivoDe(s, x.id)));
  return { tipo: 'isbn', candidatos };
}

export const activos = (s: EstadoDemo, lectorId: string) => s.prestamos.filter(p => p.lectorId === lectorId && p.estado === 'activo');
/** Vencidos en CUALQUIER biblioteca (el bloqueo es global). Vencido = fecha de vencimiento anterior a hoy. */
export const vencidos = (s: EstadoDemo, lectorId: string, hoy: string) => activos(s, lectorId).filter(p => p.vence < hoy);
export const prestamoActivoDe = (s: EstadoDemo, ejemplarId: string) => s.prestamos.find(p => p.ejemplarId === ejemplarId && p.estado === 'activo');
export const incidenciasAbiertas = (s: EstadoDemo, ejemplarId: string) => s.incidencias.filter(i => i.ejemplarId === ejemplarId && !i.resuelta);

/** Nombre público reducido que muestra el quiosco (los lectores ficticios ya son «Inicial. Apellido»). */
export const nombrePublico = (l: Lector) => l.nombre;

export function textoUbicacion(id: string, conBiblioteca = true) {
  const u = ubicacion(id);
  const bib = u.bibliotecaId === '4au' ? 'Bibliotèca de 4au' : 'Bibliotèca generau';
  return `${conBiblioteca ? `${bib} · ` : ''}${u.espacio} · ${u.zona} · Estantatgèra ${u.estanteria} · Balda ${u.balda}`;
}

export function anotar(s: EstadoDemo, actor: string, accion: string, detalle: string, bibliotecaId: BibliotecaId | null, at = new Date().toISOString()): EstadoDemo {
  const fila: Auditoria = { at, actor, accion, detalle, bibliotecaId };
  return { ...s, auditoria: [fila, ...s.auditoria] };
}

const conEjemplar = (s: EstadoDemo, id: string, estado: EstadoEjemplar): EstadoDemo =>
  ({ ...s, ejemplares: s.ejemplares.map(e => e.id === id ? { ...e, estado } : e) });

let contadorRef = 0;
/** Referencia tipo PR-XXXXXXXX. Determinista dentro de una sesión de la demo. */
export function nuevaReferencia(prefijo: string, s: EstadoDemo) {
  contadorRef += 1;
  const n = (s.prestamos.length * 7919 + s.auditoria.length * 104729 + contadorRef * 15485863) >>> 0;
  return `${prefijo}-${n.toString(16).toUpperCase().padStart(8, '0').slice(-8)}`;
}

/* ---------------- Origen de la operación: quiosco autorizado o mostrador de la consola ---------------- */

/**
 * Toda operación de préstamo sale de un quiosco autorizado (dispositivo con token) o del mostrador
 * de la consola (persona con permiso de préstamos en esa biblioteca). Las reglas son las mismas;
 * solo cambian la biblioteca y el actor que queda en la auditoría.
 */
export type Origen = { quioscoId: string } | { consola: string; bibliotecaId: BibliotecaId };
interface OrigenResuelto { b: Biblioteca; actor: string; quioscoId: string }

function quioscoValido(s: EstadoDemo, quioscoId: string): Quiosco | null {
  const q = s.quioscos.find(x => x.id === quioscoId);
  return q && q.autorizado ? q : null;
}

function resolverOrigen(s: EstadoDemo, o: Origen): OrigenResuelto | null {
  if ('quioscoId' in o) {
    const q = quioscoValido(s, o.quioscoId);
    return q ? { b: biblioteca(s, q.bibliotecaId), actor: q.nombre, quioscoId: q.id } : null;
  }
  return { b: biblioteca(s, o.bibliotecaId), actor: o.consola, quioscoId: 'consola' };
}
const SIN_QUIOSC = () => error('QUIOSC_NON_AUTORIZAT', 'Aguest dispositiu non ei autorizat coma quiòsc. Avisa ath responsable dera bibliotèca.');

/* ---------------- Permisos por perfil y curso ---------------- */

/**
 * Docentes y administradores pueden prestar en las dos bibliotecas.
 * Alumnado: en «Bibliotèca de 4au» solo el curso 4au (siempre, arreglando B3);
 * en la generau solo si la biblioteca admite alumnado y su curso tiene permiso.
 */
export function puedePrestarEn(b: Biblioteca, l: Lector) {
  if (l.tipo !== 'alumno') return true;
  const c = curso(l.cursoId);
  if (!c) return false;
  if (b.id === '4au') return c.codigo === '4au';
  return b.permiteAlumnado && b.permisosCurso[c.id] === true;
}

/** Comprobaciones del EJEMPLAR para prestarlo en `b` (las del lector van aparte). null = se puede. */
export function motivoNoPrestable(s: EstadoDemo, b: Biblioteca, e: Ejemplar): { codigo: CodigoError; mensaje: string } | null {
  if (incidenciasAbiertas(s, e.id).length) return { codigo: 'INCIDENCIA_DUBERTA', mensaje: 'Aguest exemplar a ua incidéncia dubèrta e non se pòt prestar.' };
  // Un préstamo activo por ejemplar: en la app real lo garantiza un índice único parcial.
  if (prestamoActivoDe(s, e.id)) return { codigo: 'JA_PRESTAT', mensaje: 'Aguest exemplar ja ei prestat.' };
  if (e.estado !== 'disponible') return { codigo: 'NON_DISPONIBLE', mensaje: e.estado === 'pendienteColocar'
    ? 'Aguest exemplar encara non s’a tornat a plaçar ena prestatgèra.' : 'Aguest exemplar non ei disponible.' };
  if (e.bibliotecaId !== b.id) return { codigo: 'AUTA_BIBLIOTECA', mensaje: `Aguest exemplar ei dera ${biblioteca(s, e.bibliotecaId).nombre}. Prèste-lo en sòn quiòsc.` };
  return null;
}

/* ---------------- Identificación ---------------- */

export type Identificacion =
  | { ok: true; lector: Lector; activosAqui: Prestamo[]; activosTotal: number; vencidos: Prestamo[]; puedePrestar: boolean; motivo: string | null }
  | { ok: false; codigo: CodigoError; mensaje: string };

export function identificarEn(s: EstadoDemo, o: Origen, carnet: string, hoy: string): Identificacion {
  const r = resolverOrigen(s, o);
  if (!r) return SIN_QUIOSC();
  const l = buscarLector(s, carnet);
  if (!l) return error('CARNET_DESCONEGUT', 'Non coneishem aguest carnet.');
  if (!l.activo) return error('CARNET_INACTIU', 'Carnet inactiu o non autorizat entà prèstes.');
  const { b } = r;
  const tots = activos(s, l.id);
  const venc = vencidos(s, l.id, hoy);
  let motivo: string | null = null;
  if (!l.puedePrestar) motivo = 'Carnet inactiu o non autorizat entà prèstes.';
  else if (venc.length) motivo = 'Non pòs manlevar cap libre nau enquia regularizar toti es prèstes vençudi.';
  else if (!puedePrestarEn(b, l)) motivo = 'Eth tòn cors o perfil non a permís entà prestar ena bibliotèca assignada.';
  else if (tots.length >= Math.max(1, b.maxActivos)) motivo = `As arribat ath limit de ${b.maxActivos} libres prestadi (comptant es dues bibliotèques).`;
  return { ok: true, lector: l, activosAqui: tots.filter(p => p.bibliotecaId === b.id), activosTotal: tots.length, vencidos: venc, puedePrestar: !motivo, motivo };
}
export const identificar = (s: EstadoDemo, quioscoId: string, carnet: string, hoy: string) => identificarEn(s, { quioscoId }, carnet, hoy);

/* ---------------- «Escaneja quinsevolh causa»: qué hacer con lo que se lee ---------------- */

/**
 * Decide la acción a partir de lo leído, sin elegir modo antes:
 * carnet → identificar; ejemplar prestado → devolver (sin carnet); ejemplar disponible → prestar
 * (si ya hay carnet) o pedir el carnet; ISBN → lo mismo con los ejemplares candidatos de esta biblioteca.
 * El servidor vuelve a validar todo al ejecutar la acción: esto solo orienta la interfaz.
 */
export type Decision =
  | { tipo: 'carnet'; carnet: string }
  | { tipo: 'tornar'; ejemplar: Ejemplar }
  /** El lector de la sesión acaba de prestar este ejemplar hoy (p. ej. doble lectura del escáner): no se devuelve solo. */
  | { tipo: 'jaTieu'; ejemplar: Ejemplar; prestamo: Prestamo }
  | { tipo: 'prestar'; ejemplar: Ejemplar }
  | { tipo: 'pedirCarnet'; ejemplar: Ejemplar }
  | { tipo: 'triar'; candidatos: Ejemplar[]; para: 'prestec' | 'retorn' }
  | { tipo: 'error'; mensaje: string };

export function decidirLectura(s: EstadoDemo, bibliotecaId: BibliotecaId, leido: string, carnetSesion: string | null, hoy: string): Decision {
  const l = buscarLector(s, leido);
  if (l) return { tipo: 'carnet', carnet: l.carnet };
  const sesion = carnetSesion ? buscarLector(s, carnetSesion) ?? null : null;
  const b = biblioteca(s, bibliotecaId);
  const e = buscarEjemplar(s, leido);
  if (e) {
    const pr = prestamoActivoDe(s, e.id);
    if (pr) {
      if (sesion && pr.lectorId === sesion.id && pr.fecha === hoy && pr.prorrogas === 0) return { tipo: 'jaTieu', ejemplar: e, prestamo: pr };
      return { tipo: 'tornar', ejemplar: e };
    }
    const motivo = motivoNoPrestable(s, b, e);
    if (motivo) return { tipo: 'error', mensaje: motivo.mensaje };
    return sesion ? { tipo: 'prestar', ejemplar: e } : { tipo: 'pedirCarnet', ejemplar: e };
  }
  const isbn = normalizarIsbn(leido);
  if (!/^(\d{9}[\dX]|\d{13})$/.test(isbn)) return { tipo: 'error', mensaje: 'Non coneishem aguest còdi. Escaneja eth carnet o era etiqueta deth libre.' };
  const titulos = new Set(s.titulos.filter(t => t.isbn && normalizarIsbn(t.isbn) === isbn).map(t => t.id));
  if (!titulos.size) return { tipo: 'error', mensaje: 'Aguest ISBN non ei en catalòg. Escaneja era etiqueta deth libre.' };
  const aqui = s.ejemplares.filter(x => x.bibliotecaId === bibliotecaId && titulos.has(x.tituloId));
  const prestados = aqui.filter(x => prestamoActivoDe(s, x.id));
  const mios = sesion ? prestados.filter(x => prestamoActivoDe(s, x.id)!.lectorId === sesion.id) : [];
  const prestables = aqui.filter(x => !motivoNoPrestable(s, b, x));
  const uno = (x: Ejemplar) => decidirLectura(s, bibliotecaId, x.codigo, carnetSesion, hoy);
  const elegir = (lista: Ejemplar[], para: 'prestec' | 'retorn'): Decision => lista.length === 1 ? uno(lista[0]) : { tipo: 'triar', candidatos: lista, para };
  if (mios.length) return elegir(mios, 'retorn');
  if (sesion && prestables.length) return elegir(prestables, 'prestec');
  if (prestados.length) return elegir(prestados, 'retorn');
  if (prestables.length) return elegir(prestables, 'prestec');
  return { tipo: 'error', mensaje: 'Non i a cap exemplar disponible d’aguest libre en aguesta bibliotèca.' };
}

/* ---------------- Préstamo ---------------- */

export interface PeticionPrestamo { quioscoId: string; carnet: string; codigoEjemplar: string; hoy: string }

/**
 * Préstamo por CÓDIGO DE EJEMPLAR (mejora 6): cada ejemplar tiene su etiqueta, así que
 * los libros sin ISBN también se prestan y no hay que elegir entre ejemplares.
 * Orden de comprobaciones como en la app actual (spec 4.2).
 */
export function prestarEn(s: EstadoDemo, o: Origen, p: { carnet: string; codigoEjemplar: string; hoy: string }): Resultado<{ prestamo: Prestamo }> {
  const r = resolverOrigen(s, o);
  if (!r) return SIN_QUIOSC();
  const { b } = r;
  const l = buscarLector(s, p.carnet);
  if (!l) return error('CARNET_DESCONEGUT', 'Non coneishem aguest carnet.');
  if (!l.activo || !l.puedePrestar) return error('CARNET_INACTIU', 'Carnet inactiu o non autorizat entà prèstes.');
  const venc = vencidos(s, l.id, p.hoy);
  if (venc.length) {
    return error('PRESTECS_VENCUDI', `Prèst vençut: ${venc.map(v => tituloDeEjemplar(s, v.ejemplarId).titulo).join(', ')}. Non pòs manlevar cap libre nau enquia regularizar-lo.`);
  }
  const e = buscarEjemplar(s, p.codigoEjemplar);
  if (!e) return error('EXEMPLAR_DESCONEGUT', 'Non trobam cap exemplar damb aguest còdi.');
  const motivo = motivoNoPrestable(s, b, e);
  if (motivo) return error(motivo.codigo, motivo.mensaje);
  if (!puedePrestarEn(b, l)) return error('SENSE_PERMIS', 'Eth tòn cors o perfil non a permís entà prestar ena bibliotèca assignada.');
  const n = activos(s, l.id).length; // en las dos bibliotecas
  if (n >= Math.max(1, b.maxActivos)) return error('LIMIT', `As arribat ath limit de ${b.maxActivos} libres prestadi (comptant es dues bibliotèques).`);

  const prestamo: Prestamo = {
    id: nuevaReferencia('PR', s), lectorId: l.id, ejemplarId: e.id, bibliotecaId: b.id, quioscoId: r.quioscoId,
    fecha: p.hoy, vence: sumarDias(p.hoy, Math.max(1, b.duracionDias)), devuelto: null, estado: 'activo', prorrogas: 0,
  };
  let estado = conEjemplar({ ...s, prestamos: [...s.prestamos, prestamo] }, e.id, 'prestado');
  estado = anotar(estado, r.actor, 'Prèstec creat', `${prestamo.id} · ${e.codigo}`, b.id);
  return { ok: true, estado, prestamo };
}
export const prestar = (s: EstadoDemo, p: PeticionPrestamo) => prestarEn(s, { quioscoId: p.quioscoId }, p);

/**
 * «Desfer»: anula un préstamo recién hecho (mismo día, mismo lector, mismo quiosco o mostrador,
 * sin prórrogas). Deshacer en lugar de confirmar: el préstamo se registra al escanear y se puede
 * deshacer al momento. El préstamo queda como «anulado» en el registro, no se borra.
 */
export function anularPrestamoEn(s: EstadoDemo, o: Origen, p: { carnet: string; prestamoId: string; hoy: string }): Resultado {
  const r = resolverOrigen(s, o);
  if (!r) return SIN_QUIOSC();
  const l = buscarLector(s, p.carnet);
  const pr = s.prestamos.find(x => x.id === p.prestamoId);
  if (!l || !pr || pr.lectorId !== l.id || pr.estado !== 'activo' || pr.fecha !== p.hoy || pr.prorrogas > 0 || pr.quioscoId !== r.quioscoId) {
    return error('PRESTEC_DESCONEGUT', 'Aguest prèstec ja non se pòt desfer.');
  }
  const e = ejemplar(s, pr.ejemplarId);
  let estado = conEjemplar({ ...s, prestamos: s.prestamos.map(x => x.id === pr.id ? { ...x, estado: 'anulado' as const } : x) }, e.id, 'disponible');
  estado = anotar(estado, r.actor, 'Prèstec anullat', `${pr.id} · ${e.codigo}`, pr.bibliotecaId);
  return { ok: true, estado };
}

/* ---------------- Prórroga ---------------- */

export function renovarEn(s: EstadoDemo, o: Origen, p: { carnet: string; prestamoId: string; hoy: string }): Resultado<{ prestamo: Prestamo }> {
  const r = resolverOrigen(s, o);
  if (!r) return SIN_QUIOSC();
  const l = buscarLector(s, p.carnet);
  if (!l) return error('CARNET_DESCONEGUT', 'Non coneishem aguest carnet.');
  if (!l.activo) return error('CARNET_INACTIU', 'Carnet inactiu.');
  const pr = s.prestamos.find(x => x.id === p.prestamoId);
  if (!pr || pr.lectorId !== l.id || pr.estado !== 'activo') return error('PRESTEC_DESCONEGUT', 'Non trobam aguest prèstec actiu.');
  if (pr.bibliotecaId !== r.b.id) return error('AUTA_BIBLIOTECA', 'Ges-te ath quiòsc dera bibliotèca que a prestat eth libre.');
  const b = biblioteca(s, pr.bibliotecaId);
  const motivo = motivoNoProrroga(b, pr, p.hoy);
  if (motivo) return error(motivo.codigo, motivo.mensaje);
  const nuevo: Prestamo = { ...pr, vence: sumarDias(pr.vence, Math.max(1, b.diasProrroga)), prorrogas: pr.prorrogas + 1 };
  let estado: EstadoDemo = { ...s, prestamos: s.prestamos.map(x => x.id === pr.id ? nuevo : x) };
  estado = anotar(estado, r.actor, 'Prèstec prorrogat', `${pr.id} · nau vençiment ${fechaCorta(nuevo.vence)}`, b.id);
  return { ok: true, estado, prestamo: nuevo };
}
export const renovar = (s: EstadoDemo, p: { quioscoId: string; carnet: string; prestamoId: string; hoy: string }) => renovarEn(s, { quioscoId: p.quioscoId }, p);

/** Por qué no se puede prorrogar (para explicarlo junto al botón en vez de solo deshabilitarlo). */
export function motivoNoProrroga(b: Biblioteca, pr: Prestamo, hoy: string): { codigo: CodigoError; mensaje: string } | null {
  if (pr.prorrogas >= b.maxProrrogas) return { codigo: 'MAXIM_PRORROGUES', mensaje: `Ja as prorrogat aguest libre ${b.maxProrrogas === 1 ? 'ua vegada' : `${b.maxProrrogas} vegades`}.` };
  if (pr.vence < hoy) return { codigo: 'VENCUT', mensaje: 'Un prèstec vençut non se pòt prorrogar. Torna eth libre.' };
  return null;
}

/* ---------------- Devolución ---------------- */

/**
 * Estado del ejemplar al volver. Arregla B2: solo cuentan las incidencias ABIERTAS;
 * una incidencia antigua resuelta no vuelve a retirar el ejemplar.
 */
export function estadoTrasDevolucion(s: EstadoDemo, e: Ejemplar): EstadoEjemplar {
  const abiertas = incidenciasAbiertas(s, e.id);
  if (abiertas.length) return abiertas.some(i => i.tipo === 'perdido') ? 'perdido' : 'deteriorado';
  return biblioteca(s, e.bibliotecaId).modoRetorno === 'punto' ? 'pendienteColocar' : 'disponible';
}

/** Devolución SIN carnet: basta con el ejemplar en la mano en el quiosco de su biblioteca. */
export function devolverEn(s: EstadoDemo, o: Origen, p: { codigoEjemplar: string; hoy: string }):
  Resultado<{ prestamo: Prestamo; ejemplar: Ejemplar; destino: string }> {
  const r = resolverOrigen(s, o);
  if (!r) return SIN_QUIOSC();
  const e = buscarEjemplar(s, p.codigoEjemplar);
  if (!e) return error('EXEMPLAR_DESCONEGUT', 'Non trobam cap exemplar damb aguest còdi.');
  const pr = prestamoActivoDe(s, e.id);
  if (!pr) return error('NON_PRESTAT', 'Aguest exemplar non a cap prèstec actiu.');
  if (e.bibliotecaId !== r.b.id) return error('AUTA_BIBLIOTECA', 'Torna aguest libre en sòn quiòsc de bibliotèca.');
  const nuevoEstado = estadoTrasDevolucion(s, e);
  const prestamo: Prestamo = { ...pr, estado: 'devuelto', devuelto: p.hoy };
  let estado = conEjemplar({ ...s, prestamos: s.prestamos.map(x => x.id === pr.id ? prestamo : x) }, e.id, nuevoEstado);
  estado = anotar(estado, r.actor, 'Retorn enregistrat', `${pr.id} · ${e.codigo}`, e.bibliotecaId);
  const b = biblioteca(s, e.bibliotecaId);
  const destino = nuevoEstado === 'perdido' || nuevoEstado === 'deteriorado'
    ? 'Retorn enregistrat; exemplar dehòra de circulacion. Da-lo ath responsable.'
    : nuevoEstado === 'pendienteColocar' ? `Deisha-lo en: ${b.puntoRetorno}` : `Deisha-lo en: ${textoUbicacion(e.ubicacionId)}`;
  return { ok: true, estado, prestamo, ejemplar: { ...e, estado: nuevoEstado }, destino };
}
export const devolver = (s: EstadoDemo, p: { quioscoId: string; codigoEjemplar: string; hoy: string }) => devolverEn(s, { quioscoId: p.quioscoId }, p);

/* ---------------- Valoración ---------------- */

export function valorar(s: EstadoDemo, p: { quioscoId: string; carnet: string; tituloId: string; estrellas: number }): Resultado {
  const q = quioscoValido(s, p.quioscoId);
  if (!q) return SIN_QUIOSC();
  if (!Number.isInteger(p.estrellas) || p.estrellas < 1 || p.estrellas > 5) return error('ESTELES', 'Tria de 1 a 5 estèles.');
  const l = buscarLector(s, p.carnet);
  if (!l || !l.activo) return error('CARNET_DESCONEGUT', 'Non coneishem aguest carnet.');
  const leido = s.prestamos.some(x => x.lectorId === l.id && x.estado === 'devuelto' && x.bibliotecaId === q.bibliotecaId
    && ejemplar(s, x.ejemplarId).tituloId === p.tituloId);
  if (!leido) return error('NON_LEGIT', 'Sonque pòs valorar libres que as tornat en aguesta bibliotèca.');
  const resto = s.valoraciones.filter(v => !(v.lectorId === l.id && v.tituloId === p.tituloId && v.bibliotecaId === q.bibliotecaId));
  return { ok: true, estado: { ...s, valoraciones: [...resto, { lectorId: l.id, tituloId: p.tituloId, bibliotecaId: q.bibliotecaId, estrellas: p.estrellas }] } };
}

/* ---------------- Catálogo público ---------------- */

/**
 * Arregla la publicación de IA sin revisión (5.3.4, mejora 13):
 * solo se publica una sinopsis con revisión «Verificada».
 */
export const sinopsisPublica = (t: Titulo) => (t.sinopsis?.revision === 'Verificada' ? t.sinopsis.texto : null);

export function valoracionMedia(s: EstadoDemo, tituloId: string) {
  const vs = s.valoraciones.filter(v => v.tituloId === tituloId);
  return { media: vs.length ? vs.reduce((a, v) => a + v.estrellas, 0) / vs.length : 0, n: vs.length };
}

/** Estado visible de un ejemplar en el catálogo (Inactiu no se muestra). */
export function estadoPublico(s: EstadoDemo, e: Ejemplar): 'Disponible' | 'Prestat' | 'Non disponible' {
  if (prestamoActivoDe(s, e.id)) return 'Prestat';
  if (incidenciasAbiertas(s, e.id).length || e.estado !== 'disponible') return 'Non disponible';
  return 'Disponible';
}

export function disponibilidad(s: EstadoDemo, tituloId: string) {
  const ejs = s.ejemplares.filter(e => e.tituloId === tituloId && e.estado !== 'inactivo');
  return (['4au', 'generau'] as BibliotecaId[]).map(bid => {
    const deBib = ejs.filter(e => e.bibliotecaId === bid);
    const lugares = [...new Set(deBib.map(e => e.ubicacionId))].map(uid => {
      const aqui = deBib.filter(e => e.ubicacionId === uid);
      return { ubicacionId: uid, total: aqui.length, disponibles: aqui.filter(e => estadoPublico(s, e) === 'Disponible').length };
    });
    return { bibliotecaId: bid, total: deBib.length, disponibles: deBib.filter(e => estadoPublico(s, e) === 'Disponible').length, lugares };
  }).filter(d => d.total > 0);
}

/** Primera fecha en que vuelve un ejemplar prestado del título (para «Prestat · torne eth …»). */
export function properaTornada(s: EstadoDemo, tituloId: string, bibliotecaId?: BibliotecaId): string | null {
  const fechas = s.prestamos
    .filter(p => p.estado === 'activo' && (!bibliotecaId || p.bibliotecaId === bibliotecaId) && ejemplar(s, p.ejemplarId).tituloId === tituloId)
    .map(p => p.vence).sort();
  return fechas[0] ?? null;
}

export const DIAS_NAUETAT = 30;
export const esNovedad = (t: Titulo, hoy: string) => diasEntre(t.altaEn, hoy) <= DIAS_NAUETAT;

export interface FiltrosCatalogo {
  texto: string; tematica: string; lengua: Lengua | ''; ciclo: Ciclo | ''; biblioteca: BibliotecaId | '';
  pestana: 'totes' | 'nauetats' | 'disponibles';
  orden: 'alfabetic' | 'valoracions' | 'nauetats';
}
export const FILTROS_VACIOS: FiltrosCatalogo = { texto: '', tematica: '', lengua: '', ciclo: '', biblioteca: '', pestana: 'totes', orden: 'alfabetic' };

const sinAcentos = (x: string) => x.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Arregla B17: «Nauetats» filtra (altas de los últimos 30 días), no solo ordena. */
export function catalogo(s: EstadoDemo, f: FiltrosCatalogo, hoy: string) {
  const q = sinAcentos(f.texto.trim());
  const qIsbn = normalizarIsbn(f.texto);
  const lista = s.titulos.filter(t => {
    const disp = disponibilidad(s, t.id);
    if (f.biblioteca && !disp.some(d => d.bibliotecaId === f.biblioteca)) return false;
    if (f.tematica && !t.tematicas.includes(f.tematica)) return false;
    if (f.lengua && !t.lenguas.includes(f.lengua)) return false;
    if (f.ciclo && !t.ciclos.includes(f.ciclo)) return false;
    if (f.pestana === 'nauetats' && !esNovedad(t, hoy)) return false;
    if (f.pestana === 'disponibles' && !disp.some(d => (!f.biblioteca || d.bibliotecaId === f.biblioteca) && d.disponibles > 0)) return false;
    if (q) {
      const pajar = sinAcentos([t.titulo, t.autor, t.editorial, ...t.tematicas, sinopsisPublica(t) ?? ''].join(' '));
      const porIsbn = qIsbn.length >= 4 && !!t.isbn && t.isbn.includes(qIsbn);
      if (!pajar.includes(q) && !porIsbn) return false;
    }
    return true;
  });
  const alfa = (a: Titulo, b: Titulo) => a.titulo.localeCompare(b.titulo, 'oc');
  const orden = f.pestana === 'nauetats' && f.orden === 'alfabetic' ? 'nauetats' : f.orden;
  return lista.sort((a, b) => {
    if (orden === 'nauetats') return b.altaEn.localeCompare(a.altaEn) || alfa(a, b);
    if (orden === 'valoracions') {
      const va = valoracionMedia(s, a.id), vb = valoracionMedia(s, b.id);
      return Number(vb.n > 0) - Number(va.n > 0) || vb.media - va.media || vb.n - va.n || alfa(a, b);
    }
    return alfa(a, b);
  });
}

export const tematicasUsadas = (s: EstadoDemo) => [...new Set(s.titulos.flatMap(t => t.tematicas))].sort((a, b) => a.localeCompare(b, 'oc'));

/* ---------------- Consola: ejemplares, sinopsis ---------------- */

export function marcarColocado(s: EstadoDemo, actor: string, ejemplarId: string): Resultado {
  const e = ejemplar(s, ejemplarId);
  if (e.estado !== 'pendienteColocar') return error('NON_DISPONIBLE', 'Aguest exemplar non ei pendent de plaçar.');
  return { ok: true, estado: anotar(conEjemplar(s, e.id, 'disponible'), actor, 'Exemplar plaçat', e.codigo, e.bibliotecaId) };
}

/** Mejora 10: un ejemplar Inactiu se puede reactivar explícitamente (antes no había ninguna vía). */
export function reactivarEjemplar(s: EstadoDemo, actor: string, ejemplarId: string, hoy: string): Resultado {
  const e = ejemplar(s, ejemplarId);
  if (e.estado !== 'inactivo') return error('NON_INACTIU', 'Sonque se pòden reactivar exemplars inactius.');
  if (incidenciasAbiertas(s, e.id).length) return error('INCIDENCIA_DUBERTA', 'Resolv abans era incidéncia dubèrta.');
  let estado = conEjemplar(s, e.id, 'disponible');
  const ultima = [...s.incidencias].reverse().find(i => i.ejemplarId === e.id);
  if (ultima) {
    estado = { ...estado, incidencias: estado.incidencias.map(i => i.id === ultima.id
      ? { ...i, vuelveCirculacion: true, eventos: [...i.eventos, { fecha: hoy, accion: 'Reactivat' as const, notas: 'Exemplar tornat a circulacion.', por: actor }] } : i) };
  }
  return { ok: true, estado: anotar(estado, actor, 'Exemplar reactivat', e.codigo, e.bibliotecaId) };
}

export function verificarSinopsis(s: EstadoDemo, actor: string, tituloId: string, texto?: string): Resultado {
  const t = titulo(s, tituloId);
  if (!t.sinopsis && !texto) return error('NON_DISPONIBLE', 'Aguest títol non a sinòpsi.');
  const sinopsis = { origen: t.sinopsis?.origen ?? 'Manual', texto: texto ?? t.sinopsis!.texto, revision: 'Verificada' as const };
  const estado = { ...s, titulos: s.titulos.map(x => x.id === tituloId ? { ...x, sinopsis } : x) };
  return { ok: true, estado: anotar(estado, actor, 'Sinòpsi verificada', t.titulo, null) };
}

/* ---------------- Incidencias ---------------- */

export function crearIncidencia(s: EstadoDemo, actor: string, p: { ejemplarId: string; tipo: 'perdido' | 'deteriorado'; notas: string; hoy: string }): Resultado<{ incidencia: Incidencia }> {
  const e = ejemplar(s, p.ejemplarId);
  const pr = prestamoActivoDe(s, e.id);
  const incidencia: Incidencia = {
    id: `inc-${s.incidencias.length + 1}-${e.id}`, ejemplarId: e.id, tipo: p.tipo, fecha: p.hoy, notas: p.notas,
    prestamoId: pr?.id ?? null, resuelta: false, vuelveCirculacion: false,
    eventos: [{ fecha: p.hoy, accion: 'Reportada', notas: p.notas, por: actor }],
  };
  let estado: EstadoDemo = { ...s, incidencias: [...s.incidencias, incidencia] };
  // Con préstamo activo el ejemplar sigue «prestado»: el préstamo no se cierra solo.
  if (!pr) {
    const abiertas = [...incidenciasAbiertas(s, e.id), incidencia];
    estado = conEjemplar(estado, e.id, abiertas.some(i => i.tipo === 'perdido') ? 'perdido' : 'deteriorado');
  }
  estado = anotar(estado, actor, 'Incidéncia creada', `${e.codigo} · ${p.tipo === 'perdido' ? 'perdut' : 'deteriorat'}`, e.bibliotecaId);
  return { ok: true, estado, incidencia };
}

/**
 * Resolución. «Encara dehòra» deja la incidencia abierta. Recuperat/Reparat la cierra y:
 * - con préstamo activo → sigue prestado; - con otras abiertas → perdido/deteriorado;
 * - si vuelve a circulación → disponible; si no → inactivo (reactivable después).
 */
export function resolverIncidencia(s: EstadoDemo, actor: string, p: {
  incidenciaId: string; accion: 'Recuperat' | 'Reparat' | 'Encara dehòra de circulacion'; vuelveCirculacion: boolean; notas: string; hoy: string;
}): Resultado {
  const inc = s.incidencias.find(i => i.id === p.incidenciaId)!;
  if (inc.resuelta) return error('INCIDENCIA_RESOLVUDA', 'Aguesta incidéncia ja ei resolvuda.');
  const evento = { fecha: p.hoy, accion: p.accion, notas: p.notas, por: actor };
  if (p.accion === 'Encara dehòra de circulacion') {
    const estado = { ...s, incidencias: s.incidencias.map(i => i.id === inc.id ? { ...i, eventos: [...i.eventos, evento] } : i) };
    return { ok: true, estado: anotar(estado, actor, 'Incidéncia actualizada', `${ejemplar(s, inc.ejemplarId).codigo} · encara dehòra`, ejemplar(s, inc.ejemplarId).bibliotecaId) };
  }
  let estado: EstadoDemo = { ...s, incidencias: s.incidencias.map(i => i.id === inc.id
    ? { ...i, resuelta: true, vuelveCirculacion: p.vuelveCirculacion, eventos: [...i.eventos, evento] } : i) };
  const e = ejemplar(s, inc.ejemplarId);
  const otras = incidenciasAbiertas(estado, e.id);
  const nuevo: EstadoEjemplar = prestamoActivoDe(s, e.id) ? 'prestado'
    : otras.length ? (otras.some(i => i.tipo === 'perdido') ? 'perdido' : 'deteriorado')
      : p.vuelveCirculacion ? 'disponible' : 'inactivo';
  estado = conEjemplar(estado, e.id, nuevo);
  return { ok: true, estado: anotar(estado, actor, 'Incidéncia resolvuda', `${e.codigo} · ${p.accion}${p.vuelveCirculacion ? ' · torna a circulacion' : ''}`, e.bibliotecaId) };
}

/* ---------------- Inventario ---------------- */

export function registrarLectura(s: EstadoDemo, actor: string, sesionId: string, codigo: string): Resultado<{ hallazgo: string }> {
  const ses = s.inventarios.find(i => i.id === sesionId)!;
  if (ses.estado !== 'iniciada') return error('INVENTARI_BARRAT', 'Era session d’inventari ja ei barrada.');
  const e = buscarEjemplar(s, codigo);
  if (!e || e.bibliotecaId !== ses.bibliotecaId) return error('EXEMPLAR_DESCONEGUT', 'Aguest còdi non ei d’un exemplar d’aguesta bibliotèca.');
  const hallazgo = prestamoActivoDe(s, e.id) ? 'En prèstec' as const
    : ses.ubicacionId && e.ubicacionId !== ses.ubicacionId ? 'Ubicacion diferenta' as const : 'Localizat' as const;
  // Una lectura por ejemplar y sesión (la última manda), sin filas duplicadas.
  const lecturas = [...ses.lecturas.filter(l => l.ejemplarId !== e.id), { ejemplarId: e.id, hallazgo }];
  const estado = { ...s, inventarios: s.inventarios.map(i => i.id === ses.id ? { ...i, lecturas } : i) };
  return { ok: true, estado: anotar(estado, actor, 'Lectura d’inventari', `${e.codigo} · ${hallazgo}`, e.bibliotecaId), hallazgo };
}

export function resumenInventario(s: EstadoDemo, sesionId: string) {
  const ses = s.inventarios.find(i => i.id === sesionId)!;
  const esperados = s.ejemplares.filter(e => e.bibliotecaId === ses.bibliotecaId && e.estado !== 'inactivo'
    && (!ses.ubicacionId || e.ubicacionId === ses.ubicacionId));
  const leidos = new Set(ses.lecturas.map(l => l.ejemplarId));
  const enPrestamo = esperados.filter(e => prestamoActivoDe(s, e.id));
  const noLocalizados = esperados.filter(e => !leidos.has(e.id) && !prestamoActivoDe(s, e.id));
  const comprobados = esperados.filter(e => leidos.has(e.id)).length;
  return {
    esperados: esperados.length, comprobados,
    enPrestamo: enPrestamo.length, noLocalizados, pendientes: esperados.length - comprobados,
    ubicacionIncorrecta: ses.lecturas.filter(l => l.hallazgo === 'Ubicacion diferenta').length,
    incidencias: esperados.filter(e => incidenciasAbiertas(s, e.id).length).length,
  };
}

/* ---------------- Consola: préstamos ---------------- */

export type FiltroEstadoPrestamo = 'toti' | 'actius' | 'vencudi' | 'tornadi' | 'anullats';
export function listaPrestamos(s: EstadoDemo, f: { estado: FiltroEstadoPrestamo; biblioteca: BibliotecaId | ''; texto: string }, hoy: string) {
  const q = sinAcentos(f.texto.trim());
  return s.prestamos.filter(p => {
    if (f.biblioteca && p.bibliotecaId !== f.biblioteca) return false;
    if (f.estado === 'actius' && p.estado !== 'activo') return false;
    if (f.estado === 'tornadi' && p.estado !== 'devuelto') return false;
    if (f.estado === 'anullats' && p.estado !== 'anulado') return false;
    if (f.estado === 'vencudi' && !(p.estado === 'activo' && p.vence < hoy)) return false;
    if (q) {
      const t = tituloDeEjemplar(s, p.ejemplarId);
      const l = lector(s, p.lectorId);
      if (!sinAcentos([l.nombre, l.carnet, l.grupo, t.titulo, t.autor, ejemplar(s, p.ejemplarId).codigo, p.id].join(' ')).includes(q)) return false;
    }
    return true;
  }).sort((a, b) => Number(b.estado === 'activo') - Number(a.estado === 'activo') || a.vence.localeCompare(b.vence));
}

/** Préstamos vencidos para reclamar, agrupados por grupo (el tutor los reclama en clase). */
export function vencidosPorGrupo(s: EstadoDemo, hoy: string, bibliotecaId?: BibliotecaId) {
  const filas = s.prestamos
    .filter(p => p.estado === 'activo' && p.vence < hoy && (!bibliotecaId || p.bibliotecaId === bibliotecaId))
    .map(p => ({ prestamo: p, lector: lector(s, p.lectorId), titulo: tituloDeEjemplar(s, p.ejemplarId), dias: diasEntre(p.vence, hoy) }))
    .sort((a, b) => a.lector.grupo.localeCompare(b.lector.grupo, 'oc') || b.dias - a.dias);
  const grupos = new Map<string, typeof filas>();
  for (const f of filas) grupos.set(f.lector.grupo, [...(grupos.get(f.lector.grupo) ?? []), f]);
  return [...grupos.entries()].map(([grupo, lista]) => ({ grupo, lista }));
}

export const ETIQUETA_ESTADO: Record<EstadoEjemplar, string> = {
  disponible: 'Disponible', prestado: 'Prestat', pendienteColocar: 'Pendent de plaçar',
  inactivo: 'Inactiu', perdido: 'Perdut', deteriorado: 'Deteriorat',
};
export const TONO_ESTADO: Record<EstadoEjemplar, 'ok' | 'avis' | 'error' | 'neutro' | 'petroli'> = {
  disponible: 'ok', prestado: 'petroli', pendienteColocar: 'avis', inactivo: 'neutro', perdido: 'error', deteriorado: 'error',
};

export function iniciarInventario(s: EstadoDemo, actor: string, bibliotecaId: BibliotecaId, ahora: string): EstadoDemo {
  const ses = { id: `inv-${s.inventarios.length + 1}`, bibliotecaId, ubicacionId: null, inicio: ahora, estado: 'iniciada' as const, lecturas: [] };
  return anotar({ ...s, inventarios: [...s.inventarios, ses] }, actor, 'Inventari començat', `${biblioteca(s, bibliotecaId).nombre} · totes es ubicacions`, bibliotecaId);
}

/** Cerrar no marca nada como perdido: las ausencias se revisan a mano. */
export function cerrarInventario(s: EstadoDemo, actor: string, sesionId: string): EstadoDemo {
  const ses = s.inventarios.find(i => i.id === sesionId)!;
  return anotar({ ...s, inventarios: s.inventarios.map(i => i.id === sesionId ? { ...i, estado: 'cerrada' as const } : i) },
    actor, 'Inventari barrat', biblioteca(s, ses.bibliotecaId).nombre, ses.bibliotecaId);
}

/* ---------------- Quioscos y normas ---------------- */

export function autorizarQuiosco(s: EstadoDemo, actor: string, quioscoId: string, autorizado: boolean): EstadoDemo {
  const q = s.quioscos.find(x => x.id === quioscoId)!;
  return anotar({ ...s, quioscos: s.quioscos.map(x => x.id === quioscoId ? { ...x, autorizado } : x) },
    actor, autorizado ? 'Quiòsc autorizat' : 'Quiòsc revocat', `${q.nombre} · ${q.hardware}`, q.bibliotecaId);
}

export function cambiarPermisoCurso(s: EstadoDemo, actor: string, cursoId: string, puede: boolean): EstadoDemo {
  return anotar({ ...s, bibliotecas: s.bibliotecas.map(b => b.id === 'generau' ? { ...b, permisosCurso: { ...b.permisosCurso, [cursoId]: puede } } : b) },
    actor, 'Permís de cors', `${curso(cursoId)?.nombre} · Bibliotèca generau · ${puede ? 'pòt prestar' : 'non pòt prestar'}`, 'generau');
}
