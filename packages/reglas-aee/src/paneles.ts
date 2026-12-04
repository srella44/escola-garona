import { estadoLista, sesionEmpezada } from './asistencia';
import { asignacionesVigentes } from './calendario';
import { anularCobro, registrarCobro, revisarTarifas, saldoConcepto } from './familias';
import { mesDe, mesesEntre, sumarDias } from './formato';
import { cambiarEstadoLiquidacion, monitoresDelMes, resumenLiquidacion, type ResumenLiq } from './liquidaciones';
import { validarSubstitucion } from './marcado';
import { importeSesion, pagoSesion } from './pagos';
import { sesionesPrevistas, type SesionPrevista } from './sesiones';
import type { Actor, Ahora, Cobro, Concepto, EstadoAee, EstadoLiq, Metodo, Prueba, Resultado, Sesion } from './tipos';

/*
 * Paneles «qué toca hacer ahora»: el inicio del monitor («Ara»), las tareas de la
 * administración y las acciones en bloque (cobrar lo vencido, validar, avanzar
 * liquidaciones). Solo componen reglas individuales: cada paso sigue pasando por
 * la regla de su módulo, así que ninguna acción en bloque se salta una validación.
 */

/* ---------- Monitor: «Ara» ---------- */

export type FaseClase = 'en-curso' | 'lista-pendiente' | 'mas-tarde' | 'hecha';
export interface ClaseHoy { ses: Sesion; fase: FaseClase }

const PRIORIDAD: Record<FaseClase, number> = { 'en-curso': 0, 'lista-pendiente': 1, 'mas-tarde': 2, hecha: 3 };
const viva = (x: Sesion) => x.tipo !== 'Cancelada' && x.aprobacion !== 'Refusada';

export function faseClase(s: EstadoAee, ses: Sesion, ahora: Ahora): FaseClase {
  if (!sesionEmpezada(ses, ahora)) return 'mas-tarde';
  if (estadoLista(s, ses, ahora) === 'Lista passada') return 'hecha';
  return ses.fecha === ahora.fecha && ses.fin > ahora.hora ? 'en-curso' : 'lista-pendiente';
}

/**
 * Lo que el monitor tiene hoy y lo que le queda pendiente:
 * - `foco`: la clase que importa ahora (en curso > acabada sin lista > la siguiente de hoy > hecha).
 * - `listasPendientes`: clases suyas de las dos últimas semanas sin lista (las más antiguas siguen en «Eth mèn mes»).
 * - `proximas`: clases previstas de los próximos días (mismas reglas que el generador).
 */
export function agendaMonitor(s: EstadoAee, monitorId: string, ahora: Ahora, dias = 7) {
  const hoy: ClaseHoy[] = s.sesiones
    .filter(x => x.fecha === ahora.fecha && x.monitorId === monitorId && viva(x))
    .sort((a, b) => a.inicio.localeCompare(b.inicio))
    .map(ses => ({ ses, fase: faseClase(s, ses, ahora) }));
  const foco = [...hoy].sort((a, b) => PRIORIDAD[a.fase] - PRIORIDAD[b.fase] || a.ses.inicio.localeCompare(b.ses.inicio))[0] ?? null;
  const desde = sumarDias(ahora.fecha, -14);
  const listasPendientes = s.sesiones
    .filter(x => x.monitorId === monitorId && viva(x) && x.fecha >= desde && x.fecha < ahora.fecha && estadoLista(s, x, ahora) === 'Lista pendenta')
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.inicio.localeCompare(b.inicio));
  const proximas: SesionPrevista[] = sesionesPrevistas(s, sumarDias(ahora.fecha, 1), sumarDias(ahora.fecha, dias), ahora)
    .filter(p => p.monitorId === monitorId);
  return { hoy, foco, listasPendientes, proximas };
}

/** Resumen del mes del monitor de un vistazo: lo que cobra, lo que espera validación y su importe estimado. */
export function mesMonitor(s: EstadoAee, monitorId: string, mes: string) {
  const r = resumenLiquidacion(s, monitorId, mes);
  const enEspera = s.sesiones
    .filter(x => mesDe(x.fecha) === mes && x.monitorId === monitorId)
    .filter(x => ['pendent-validacion', 'pendent-aprovacion'].includes(pagoSesion(s, x).estado))
    .map(ses => ({ ses, estimado: importeSesion(s, ses) }));
  const estimadoEspera = enEspera.reduce((t, x) => t + (x.estimado ?? 0), 0);
  return { r, enEspera, estimadoEspera };
}

/* ---------- Familias: deuda vencida y cobro en bloque ---------- */

/** Un cargo vence en su mes (mensual) o al inscribirse (cuota y cargos por curso). */
export const conceptoVencido = (c: Concepto, ahora: Ahora) => c.periodo === 'annual' || c.periodo <= mesDe(ahora.fecha);

export function conceptosPendientes(s: EstadoAee, alumnoId: string, ahora: Ahora, incluirFuturos = false) {
  return s.conceptos
    .filter(c => c.alumnoId === alumnoId && c.temporadaId === s.temporada.id && !c.anulado && (incluirFuturos || conceptoVencido(c, ahora)))
    .map(c => ({ c, pendiente: saldoConcepto(s, c).pendiente }))
    .filter(x => x.pendiente > 0)
    .sort((a, b) => (a.c.periodo === 'annual' ? '0' : a.c.periodo).localeCompare(b.c.periodo === 'annual' ? '0' : b.c.periodo) || a.c.etiqueta.localeCompare(b.c.etiqueta));
}

export const deudaVencida = (s: EstadoAee, alumnoId: string, ahora: Ahora) =>
  conceptosPendientes(s, alumnoId, ahora).reduce((t, x) => t + x.pendiente, 0);

/**
 * `deudaVencida` de todo el alumnado en UNA pasada por cargos y pagos (listas de cientos de familias:
 * llamar a `deudaVencida` por alumno recorre todos los pagos por cada cargo). Mismo resultado; quien no
 * debe nada no aparece en el mapa.
 */
export function deudasVencidas(s: EstadoAee, ahora: Ahora): Map<string, number> {
  const pagado = new Map<string, number>();
  for (const k of s.cobros) if (!k.anulado) pagado.set(k.conceptoId, (pagado.get(k.conceptoId) ?? 0) + k.importe);
  const out = new Map<string, number>();
  for (const c of s.conceptos) {
    if (c.temporadaId !== s.temporada.id || c.anulado || c.exento || c.saldat || !conceptoVencido(c, ahora)) continue;
    const pendiente = Math.max(0, c.importe - (pagado.get(c.id) ?? 0));
    if (pendiente > 0) out.set(c.alumnoId, (out.get(c.alumnoId) ?? 0) + pendiente);
  }
  return out;
}

/** Familias con deuda vencida, de mayor a menor. */
export function familiasConDeuda(s: EstadoAee, ahora: Ahora) {
  return s.alumnos
    .map(a => ({ alumno: a, pendiente: deudaVencida(s, a.id, ahora) }))
    .filter(x => x.pendiente > 0)
    .sort((a, b) => b.pendiente - a.pendiente || a.alumno.nombre.localeCompare(b.alumno.nombre));
}

export type ResultadoCobro = { ok: true; estado: EstadoAee; aviso?: string; cobroIds: string[] } | { ok: false; mensaje: string };

/**
 * Cobra de una vez el pendiente completo de varios cargos (botón «Crubar»).
 * Cada cobro pasa por `registrarCobro` (≤ pendiente, idempotente por petición):
 * repetir la misma petición no duplica nada. Todo o nada.
 */
export function cobrarConceptos(s: EstadoAee, d: { conceptoIds: string[]; fecha: string; metodo: Metodo; requestId: string }, actor: Actor): ResultadoCobro {
  if (!d.conceptoIds.length) return { ok: false, mensaje: 'Tria aumens un crubament.' };
  let estado = s;
  const cobroIds: string[] = [];
  let total = 0;
  for (const id of d.conceptoIds) {
    const c = estado.conceptos.find(x => x.id === id);
    if (!c) return { ok: false, mensaje: 'Crubament non trobat.' };
    const clave = `${s.temporada.id}|${d.requestId}|${id}`;
    const previo = estado.cobros.find(x => x.clave === clave);
    const importe = previo ? previo.importe : saldoConcepto(estado, c).pendiente;
    const r = registrarCobro(estado, { requestId: `${d.requestId}|${id}`, conceptoId: id, importe, fecha: d.fecha, metodo: d.metodo }, actor);
    if (!r.ok) return { ok: false, mensaje: `${c.etiqueta}: ${r.mensaje}` };
    estado = r.estado;
    const cobro = estado.cobros.find(x => x.clave === clave) as Cobro;
    cobroIds.push(cobro.id);
    total += cobro.importe;
  }
  return { ok: true, estado, cobroIds, aviso: `Crubat ${(total / 100).toFixed(2).replace('.', ',')} € (${cobroIds.length} crubament${cobroIds.length > 1 ? 's' : ''}).` };
}

/** Deshacer un cobro en bloque: anula cada pago con motivo (queda en el registro; nunca se borra). */
export function anularCobros(s: EstadoAee, ids: string[], motivo: string, actor: Actor): Resultado {
  let estado = s;
  for (const id of ids) {
    const r = anularCobro(estado, id, motivo, actor);
    if (!r.ok) return r;
    estado = r.estado;
  }
  return { ok: true, estado };
}

/* ---------- Administración: tareas pendientes ---------- */

export interface TareaMes { mes: string; porEstado: Record<EstadoLiq, string[]>; pendientesSesiones: number }

/** Meses con liquidaciones que piden una acción: meses pasados no pagados y meses con algo ya enviado. */
export function liquidacionesPorHacer(s: EstadoAee, ahora: Ahora): TareaMes[] {
  const actual = mesDe(ahora.fecha);
  const out: TareaMes[] = [];
  for (const mes of mesesEntre(s.temporada.inicio, ahora.fecha)) {
    const rs = resumenesMes(s, mes);
    const porEstado: Record<EstadoLiq, string[]> = { Borrador: [], Enviada: [], Revisada: [], Pagada: [] };
    for (const r of rs) porEstado[r.estado].push(r.monitorId);
    const accion = mes < actual ? rs.some(r => r.estado !== 'Pagada') : porEstado.Enviada.length + porEstado.Revisada.length > 0;
    if (accion) out.push({ mes, porEstado, pendientesSesiones: rs.reduce((t, r) => t + r.pendientes, 0) });
  }
  return out;
}

/** Liquidaciones con contenido de un mes (las vacías no se listan). */
export function resumenesMes(s: EstadoAee, mes: string): ResumenLiq[] {
  return monitoresDelMes(s, mes).map(id => resumenLiquidacion(s, id, mes)).filter(r => r.sesiones || r.ajustes || r.pendientes || r.liq);
}

export function tareasAdmin(s: EstadoAee, ahora: Ahora) {
  const substituciones = s.sesiones.filter(x => pagoSesion(s, x).estado === 'pendent-validacion');
  const extras = s.sesiones.filter(x => pagoSesion(s, x).estado === 'pendent-aprovacion');
  const pruebas: Prueba[] = s.pruebas.filter(p => p.estado === 'Pendent');
  // Revisadas: ya vistas, esperan la respuesta de la familia (se listan aparte, sin contar como tarea nueva).
  const pruebasRevisadas: Prueba[] = s.pruebas.filter(p => p.estado === 'Revisat').sort((a, b) => b.fecha.localeCompare(a.fecha));
  const listasHoy = s.sesiones.filter(x => x.fecha === ahora.fecha && viva(x) && estadoLista(s, x, ahora) === 'Lista pendenta');
  const configuracion: string[] = [];
  const sinTarifa = s.monitores.filter(m => m.activo && m.rol !== 'Administrador AEE' && m.tarifaHora === null);
  for (const m of sinTarifa) configuracion.push(`${m.nombre}: sense tarifa per ora.`);
  for (const a of s.actividades.filter(x => x.estado === 'Activa' && !asignacionesVigentes(s, x.id, ahora.fecha).length)) configuracion.push(`${a.nombre}: sense monitor assignat.`);
  configuracion.push(...revisarTarifas(s));
  return {
    substituciones, extras, pruebas, pruebasRevisadas, listasHoy, configuracion,
    liquidaciones: liquidacionesPorHacer(s, ahora),
    familias: familiasConDeuda(s, ahora),
  };
}

/* ---------- Acciones en bloque ---------- */

export function validarSubstituciones(s: EstadoAee, ids: string[], actor: Actor): Resultado {
  let estado = s;
  for (const id of ids) {
    const r = validarSubstitucion(estado, id, actor);
    if (!r.ok) return r;
    estado = r.estado;
  }
  return { ok: true, estado, aviso: `${ids.length} substitucion(s) validada(s): ara se paguen ath substitut.` };
}

/**
 * Avanza un paso la liquidación de varios monitores (Borrador→Enviada, Enviada→Revisada
 * o Revisada→Pagada). Cada una pasa por la máquina de estados estricta: las que no
 * cumplen (pendientes, sin tarifa…) se saltan y se dice por qué.
 */
export function avanzarLiquidaciones(
  s: EstadoAee, mes: string, monitorIds: string[], destino: EstadoLiq, actor: Actor, op: { fechaPago?: string; hoy?: string } = {},
): Resultado & { saltadas?: { monitorId: string; motivo: string }[] } {
  let estado = s;
  const saltadas: { monitorId: string; motivo: string }[] = [];
  let hechas = 0;
  for (const id of monitorIds) {
    const r = cambiarEstadoLiquidacion(estado, id, mes, destino, actor, op);
    if (r.ok) { estado = r.estado; hechas += 1; } else saltadas.push({ monitorId: id, motivo: r.mensaje });
  }
  if (!hechas) return { ok: false, mensaje: saltadas[0]?.motivo ?? 'Non i a cap liquidacion entà avançar.' };
  const nombre = (id: string) => s.monitores.find(m => m.id === id)?.nombre ?? id;
  return {
    ok: true, estado, saltadas,
    aviso: `${hechas} liquidacion(s) → ${destino}.${saltadas.length ? ` Sautades: ${saltadas.map(x => nombre(x.monitorId)).join(', ')}.` : ''}`,
  };
}

/* ---------- Cifras del inicio de la administración ---------- */

/**
 * Alumnado inscrito hoy en la temporada activa: inscripciones vigentes (estado «Actiu», inicio ≤ fecha ≤ fin) y
 * alumnos distintos con alguna. El servidor hace la misma cuenta con una consulta COUNT (sin cargar la tabla).
 */
export function cifrasInscripcion(s: Pick<EstadoAee, 'inscripciones' | 'temporada'>, fecha: string): { alumnes: number; inscripcions: number } {
  const vigentes = s.inscripciones.filter(i => i.temporadaId === s.temporada.id && i.estado === 'Actiu' && i.inicio <= fecha && i.fin >= fecha);
  return { alumnes: new Set(vigentes.map(i => i.alumnoId)).size, inscripcions: vigentes.length };
}
