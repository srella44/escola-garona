import {
  DIAS, MESES, PACK_ID,
  type Actividad, type Ajuste, type Alumno, type Asignacion, type Asistencia, type Cobro, type Concepto,
  type ConfigTemporada, type EstadoAsistencia, type EstadoDemo, type EstadoLiq, type Frecuencia, type Franja,
  type Horario, type Inscripcion, type Instantanea, type LineaLiq, type Liquidacion, type Metodo, type Monitor,
  type Rol, type Sesion, type SubstitucionTemporal, type TipoTarifa,
} from './datos';

/*
 * Reglas de negocio de la AEE. En la app real esto corre en el servidor, dentro
 * de una transacción y con restricciones UNIQUE; en la demo corre en el navegador
 * sobre datos ficticios en memoria. Todas las funciones son puras: reciben el
 * estado y devuelven uno nuevo (o un error en aranés para la interfaz).
 * Importes en céntimos enteros; duraciones en minutos enteros.
 */

export type Resultado = { ok: true; estado: EstadoDemo; aviso?: string } | { ok: false; mensaje: string };
export interface Actor { id: string; nombre: string; admin: boolean }
export interface Ahora { fecha: string; hora: string }

const bien = (estado: EstadoDemo, aviso?: string): Resultado => ({ ok: true, estado, aviso });
const fallo = (mensaje: string): Resultado => ({ ok: false, mensaje });
const SOLO_ADMIN = 'Sonque era administracion dera AEE pòt hèr aquerò.';

/* ---------- Fechas, dinero y textos ---------- */

const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
export const esFecha = (f: string) => RE_FECHA.test(f) && !Number.isNaN(Date.parse(f + 'T00:00:00Z'));
export const esHora = (h: string) => RE_HORA.test(h);

/** 1 = deluns … 7 = dimenge (siempre 1..7, nunca getDay() crudo). */
export function diaSemana(fecha: string): number {
  const d = new Date(fecha + 'T00:00:00Z').getUTCDay();
  return d === 0 ? 7 : d;
}
export function sumarDias(fecha: string, n: number): string {
  const d = new Date(fecha + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function minutosEntre(inicio: string, fin: string): number {
  const m = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  return m(fin) - m(inicio);
}
export const mesDe = (fecha: string) => fecha.slice(0, 7);
export function mesesEntre(inicio: string, fin: string): string[] {
  const out: string[] = [];
  let [y, m] = [Number(inicio.slice(0, 4)), Number(inicio.slice(5, 7))];
  const fin7 = fin.slice(0, 7);
  for (;;) {
    const mes = `${y}-${String(m).padStart(2, '0')}`;
    if (mes > fin7) break;
    out.push(mes);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out;
}
export const maxF = (...f: string[]) => f.reduce((a, b) => (a > b ? a : b));
export const minF = (...f: string[]) => f.reduce((a, b) => (a < b ? a : b));

export function euros(c: number | null | undefined): string {
  if (c === null || c === undefined) return '—';
  const s = Math.abs(c);
  const ent = Math.floor(s / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${c < 0 ? '−' : ''}${ent},${String(s % 100).padStart(2, '0')} €`;
}
/** «12,50» → 1250. Devuelve null si no es un importe válido. */
export function aCentimos(txt: string): number | null {
  const t = txt.trim().replace(/\s|€/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}
export const centimosATexto = (c: number | null) => (c === null ? '' : (c / 100).toFixed(2).replace('.', ','));
export function horasTxt(min: number): string {
  const h = min / 60;
  return `${Number.isInteger(h) ? h : h.toFixed(2).replace(/0$/, '').replace('.', ',')} h`;
}
export function fechaTxt(f: string): string {
  return `${DIAS[diaSemana(f)]} ${Number(f.slice(8, 10))} de ${MESES[Number(f.slice(5, 7)) - 1]}`;
}
export const mesTxt = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;
export const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export function enmascararIban(iban: string): string {
  if (!iban) return 'Sense IBAN';
  return `${iban.slice(0, 4)} •••• •••• ${iban.slice(-4)}`;
}
export const formatearIban = (iban: string) => iban.replace(/(.{4})/g, '$1 ').trim();

export function anotar(s: EstadoDemo, quien: string, accion: string, detalle: string): EstadoDemo {
  return { ...s, registro: [{ at: new Date().toISOString(), quien, accion, detalle }, ...s.registro] };
}
function sig(s: EstadoDemo, prefijo: string): [EstadoDemo, string] {
  const n = s.secuencia + 1;
  return [{ ...s, secuencia: n }, `${prefijo}-${n}`];
}

/* ---------- Búsquedas ---------- */

export const actividad = (s: EstadoDemo, id: string): Actividad | undefined => s.actividades.find(a => a.id === id);
export const monitor = (s: EstadoDemo, id: string): Monitor | undefined => s.monitores.find(m => m.id === id);
export const alumno = (s: EstadoDemo, id: string): Alumno | undefined => s.alumnos.find(a => a.id === id);
export const nombreMonitor = (s: EstadoDemo, id: string | null) => (id ? monitor(s, id)?.nombre ?? '—' : '—');
export function nombreActividad(s: EstadoDemo, id: string) {
  if (id === PACK_ID) return s.temporada.config.etiquetaPack;
  if (id === 'member') return 'Quòta de sòci';
  return actividad(s, id)?.nombre ?? '—';
}
export const esMonitorQueImparte = (m: Monitor) => m.rol !== 'Administrador AEE';
export const esAdminRol = (r: Rol) => r !== 'Monitor';

/* ---------- Horario, asignaciones y sustituciones ---------- */

export function horarioVigente(a: Actividad, fecha: string): Horario | null {
  const h = [...a.horarios].sort((x, y) => x.desde.localeCompare(y.desde)).filter(x => x.desde <= fecha);
  return h.length ? h[h.length - 1] : null;
}
const vigente = (desde: string, hasta: string | null, fecha: string) => desde <= fecha && (hasta === null || fecha <= hasta);

export function asignacionesVigentes(s: EstadoDemo, actividadId: string, fecha: string): Asignacion[] {
  return s.asignaciones
    .filter(x => x.actividadId === actividadId && vigente(x.desde, x.hasta, fecha))
    .sort((a, b) => a.plaza - b.plaza);
}
export function monitoresDeActividad(s: EstadoDemo, actividadId: string, fecha: string): string[] {
  return asignacionesVigentes(s, actividadId, fecha).map(a => a.monitorId);
}
export function susTemporalPara(s: EstadoDemo, actividadId: string, plaza: number, fecha: string): SubstitucionTemporal | undefined {
  const d = diaSemana(fecha);
  return s.substituciones.find(t => t.actividadId === actividadId && t.plaza === plaza &&
    t.desde <= fecha && fecha <= t.hasta && (t.dias.length === 0 || t.dias.includes(d)));
}
export const esNoLectivo = (s: EstadoDemo, fecha: string) => s.noLectivos.some(n => n.fecha === fecha);

/* ---------- Liquidaciones: estado del mes ---------- */

export const claveLiq = (monitorId: string, mes: string) => `${monitorId}|${mes}`;
export function estadoLiq(s: EstadoDemo, monitorId: string, mes: string): EstadoLiq {
  return s.liquidaciones.find(l => l.clave === claveLiq(monitorId, mes))?.estado ?? 'Borrador';
}
/** Cerrado = importes congelados (Revisada o Pagada). Nadie toca sesiones de ese monitor y mes. */
export const mesCerrado = (s: EstadoDemo, monitorId: string, mes: string) => ['Revisada', 'Pagada'].includes(estadoLiq(s, monitorId, mes));
/** Para el monitor, el mes se bloquea en cuanto la liquidación sale de Borrador. */
export const mesEnviado = (s: EstadoDemo, monitorId: string, mes: string) => estadoLiq(s, monitorId, mes) !== 'Borrador';

/* ---------- Generación de sesiones (idempotente, clave estable) ---------- */

export const claveSesion = (actividadId: string, fecha: string, plaza: number) => `${actividadId}|${fecha}|p${plaza}`;

/**
 * Crea las sesiones que falten hasta `ahora.fecha` y resincroniza las automáticas
 * que nadie ha tocado (horario, titular y sustitución temporal) en meses abiertos.
 * La clave es actividad|fecha|plaza: cambiar la hora de la actividad actualiza la
 * sesión existente en vez de crear otra (B-02/B-03).
 */
/** Clases programadas de una actividad en un día (una por plaza vigente), sin mirar si ya existen. */
export function planDia(s: EstadoDemo, a: Actividad, f: string) {
  const t = s.temporada;
  if (a.estado !== 'Activa' || f < maxF(t.inicio, a.inicio ?? t.inicio) || f > minF(t.fin, a.fin ?? t.fin)) return [];
  const h = horarioVigente(a, f);
  if (!h || !h.dias.includes(diaSemana(f)) || esNoLectivo(s, f)) return [];
  return asignacionesVigentes(s, a.id, f).map(asig => {
    const st = susTemporalPara(s, a.id, asig.plaza, f);
    return {
      clave: claveSesion(a.id, f, asig.plaza), actividadId: a.id, fecha: f, plaza: asig.plaza,
      titularId: asig.monitorId, monitorId: st ? st.substitutoId : asig.monitorId, substitucion: !!st,
      validacion: st ? 'Validada' as const : null, susTemporalId: st?.id ?? null,
      inicio: h.inicio, fin: h.fin, minutos: minutosEntre(h.inicio, h.fin),
    };
  });
}
export type SesionPrevista = ReturnType<typeof planDia>[number];

export function generarSesiones(s: EstadoDemo, ahora: Ahora): EstadoDemo {
  const t = s.temporada;
  const porClave = new Map(s.sesiones.map(x => [x.clave, x]));
  const nuevas: Sesion[] = [];
  const cambiadas = new Map<string, Sesion>();
  for (const a of s.actividades) {
    if (a.estado !== 'Activa') continue;
    const hasta = minF(t.fin, ahora.fecha);
    for (let f = maxF(t.inicio, a.inicio ?? t.inicio); f <= hasta; f = sumarDias(f, 1)) {
      const mes = mesDe(f);
      for (const p of planDia(s, a, f)) {
        const { clave, actividadId: _a, fecha: _f, plaza: _p, ...esperado } = p;
        const prev = porClave.get(clave);
        if (!prev) {
          if (mesCerrado(s, p.titularId, mes) || mesCerrado(s, p.monitorId, mes)) continue;
          nuevas.push({ id: clave, ...p, tipo: 'Ordinària', aprobacion: null, automatica: true, manual: false, detalle: '' });
          continue;
        }
        if (!prev.automatica || prev.manual || prev.tipo === 'Cancelada') continue;
        if ([prev.monitorId, prev.titularId, p.monitorId, p.titularId].some(m => mesCerrado(s, m, mes))) continue;
        const difiere = (Object.keys(esperado) as (keyof typeof esperado)[]).some(k => prev[k] !== esperado[k]);
        if (difiere) cambiadas.set(prev.id, { ...prev, ...esperado });
      }
    }
  }
  if (!nuevas.length && !cambiadas.size) return s;
  const sesiones = [...s.sesiones.map(x => cambiadas.get(x.id) ?? x), ...nuevas]
    .sort((x, y) => x.fecha.localeCompare(y.fecha) || x.inicio.localeCompare(y.inicio) || x.clave.localeCompare(y.clave));
  return { ...s, sesiones };
}

/**
 * Clases previstas (aún no generadas) entre dos fechas: el calendario y la
 * «Pròxima session programada» las calculan con las mismas reglas que el generador.
 */
export function sesionesPrevistas(s: EstadoDemo, desde: string, hasta: string, ahora: Ahora): SesionPrevista[] {
  const out: SesionPrevista[] = [];
  const existentes = new Set(s.sesiones.map(x => x.clave));
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) {
    for (const a of s.actividades) {
      for (const p of planDia(s, a, f)) {
        if (existentes.has(p.clave)) continue;
        if (f < ahora.fecha) continue;
        out.push(p);
      }
    }
  }
  return out.sort((x, y) => x.fecha.localeCompare(y.fecha) || x.inicio.localeCompare(y.inicio));
}

/** Actividades visibles para pasar lista: las asignadas, las que cubre como sustituto (temporal o puntual), o todas si es admin. */
export function actividadesParaLista(s: EstadoDemo, actor: Actor, ahora: Ahora): Actividad[] {
  if (actor.admin) return s.actividades.filter(a => a.estado === 'Activa');
  const ids = new Set<string>();
  for (const x of s.asignaciones) if (x.monitorId === actor.id && (x.hasta === null || x.hasta >= s.temporada.inicio)) ids.add(x.actividadId);
  for (const t of s.substituciones) if (t.substitutoId === actor.id && t.hasta >= mesDe(ahora.fecha) + '-01') ids.add(t.actividadId);
  for (const x of s.sesiones) if (x.monitorId === actor.id && mesDe(x.fecha) === mesDe(ahora.fecha)) ids.add(x.actividadId);
  return s.actividades.filter(a => ids.has(a.id) && a.estado !== 'Arxivada');
}

/** Sesiones de una actividad que el actor puede ver para pasar lista (admin: todas). */
export function sesionesParaLista(s: EstadoDemo, actividadId: string, actor: Actor) {
  return s.sesiones.filter(x => x.actividadId === actividadId && x.tipo !== 'Cancelada' && x.aprobacion !== 'Refusada' && (actor.admin || x.monitorId === actor.id))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.inicio.localeCompare(b.inicio));
}

/* ---------- Acceso: usuario + PIN, primer acceso con código de un solo uso ---------- */

const ERROR_ACCESO = 'Usuari o PIN incorrècte.';
export const MAX_INTENTOS = 5;
export function pinDebil(pin: string): string | null {
  if (!/^\d{4}$/.test(pin)) return 'Eth PIN a d’auer 4 chifres.';
  if (/^(\d)\1{3}$/.test(pin) || ['1234', '4321', '0123', '9876'].includes(pin)) return 'Eth PIN ei massa aisit de devinar.';
  return null;
}
function monitorPorUsuario(s: EstadoDemo, usuario: string) {
  const u = usuario.trim().toLowerCase();
  return s.monitores.find(m => m.usuario === u && m.activo);
}
/**
 * Mismo mensaje para usuario inexistente, inactivo, sin PIN o PIN erróneo (sin
 * enumeración). Tras MAX_INTENTOS fallos la cuenta queda bloqueada hasta que la
 * administración genere un código nuevo.
 */
export function iniciarSesion(s: EstadoDemo, usuario: string, pin: string): { ok: true; estado: EstadoDemo; monitorId: string } | { ok: false; estado: EstadoDemo; mensaje: string } {
  const m = monitorPorUsuario(s, usuario);
  const c = m && s.credenciales.find(x => x.monitorId === m.id);
  if (!m || !c || !c.pin) return { ok: false, estado: s, mensaje: ERROR_ACCESO };
  if (c.bloqueado) return { ok: false, estado: s, mensaje: 'Massa intents. Demana un còdi d’accès naut ara administracion.' };
  const actualizar = (n: Partial<typeof c>) => ({ ...s, credenciales: s.credenciales.map(x => (x.monitorId === m.id ? { ...x, ...n } : x)) });
  if (c.pin !== pin) {
    const intentos = c.intentos + 1;
    return { ok: false, estado: actualizar({ intentos, bloqueado: intentos >= MAX_INTENTOS }), mensaje: ERROR_ACCESO };
  }
  return { ok: true, estado: anotar(actualizar({ intentos: 0 }), m.nombre, 'Accès', m.usuario), monitorId: m.id };
}
/** Primer acceso o reinicio: código de un solo uso generado por la administración + PIN nuevo (dos veces). */
export function activarCuenta(s: EstadoDemo, usuario: string, codigo: string, pin: string, pin2: string): { ok: true; estado: EstadoDemo; monitorId: string } | { ok: false; mensaje: string } {
  const m = monitorPorUsuario(s, usuario);
  const c = m && s.credenciales.find(x => x.monitorId === m.id);
  if (!m || !c || !c.codigoActivacion || c.codigoActivacion !== codigo.trim()) return { ok: false, mensaje: 'Usuari o còdi d’activacion incorrèctes.' };
  const debil = pinDebil(pin);
  if (debil) return { ok: false, mensaje: debil };
  if (pin !== pin2) return { ok: false, mensaje: 'Es dus PIN non coincidissen.' };
  const estado = { ...s, credenciales: s.credenciales.map(x => (x.monitorId === m.id ? { ...x, pin, codigoActivacion: null, intentos: 0, bloqueado: false } : x)) };
  return { ok: true, estado: anotar(estado, m.nombre, 'Prumèr accès', m.usuario), monitorId: m.id };
}
/** La administración genera un código de un solo uso; el PIN anterior deja de valer. */
export function generarCodigoActivacion(s: EstadoDemo, monitorId: string, codigo: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!/^\d{6}$/.test(codigo)) return fallo('Còdi non valid.');
  const m = monitor(s, monitorId);
  if (!m) return fallo('Monitor non trobat.');
  return bien(anotar({ ...s, credenciales: [...s.credenciales.filter(x => x.monitorId !== monitorId), { monitorId, pin: null, codigoActivacion: codigo, intentos: 0, bloqueado: false }] },
    actor.nombre, 'Còdi d’accès generat', m.nombre));
}
export const accesoPendiente = (s: EstadoDemo, monitorId: string) => !s.credenciales.find(x => x.monitorId === monitorId)?.pin;

/* ---------- Precio y quién cobra ---------- */

export function importeSesion(s: EstadoDemo, ses: Sesion): number | null {
  if (ses.tipo === 'Cancelada') return 0;
  const st = ses.susTemporalId ? s.substituciones.find(t => t.id === ses.susTemporalId) : undefined;
  if (st && st.tarifaHora !== null && ses.monitorId === st.substitutoId) return Math.round(st.tarifaHora * ses.minutos / 60);
  const a = actividad(s, ses.actividadId);
  if (!a) return null;
  if (a.tipoTarifa === 'fix') return a.tarifa;
  if (a.tipoTarifa === 'activitat') return a.tarifa === null ? null : Math.round(a.tarifa * ses.minutos / 60);
  const m = monitor(s, ses.monitorId);
  return m?.tarifaHora == null ? null : Math.round(m.tarifaHora * ses.minutos / 60);
}

export type EstadoPago = 'pagable' | 'anullada' | 'pendent-validacion' | 'pendent-aprovacion' | 'refusada';
export const ESTADO_PAGO_TXT: Record<EstadoPago, string> = {
  pagable: 'Se paga', anullada: 'Anullada · non se paga', 'pendent-validacion': 'Substitucion pendenta de validar',
  'pendent-aprovacion': 'Classa extra pendenta d’aprovar', refusada: 'Classa extra refusada',
};

/** Una sesión se paga una sola vez, a quien la impartió de verdad, y solo cuando está validada/aprobada. */
export function pagoSesion(s: EstadoDemo, ses: Sesion): { estado: EstadoPago; monitorId: string | null; importe: number | null } {
  if (ses.tipo === 'Cancelada') return { estado: 'anullada', monitorId: null, importe: 0 };
  if (ses.aprobacion === 'Refusada') return { estado: 'refusada', monitorId: null, importe: 0 };
  if (ses.aprobacion === 'Pendenta') return { estado: 'pendent-aprovacion', monitorId: null, importe: null };
  if (ses.substitucion && ses.validacion !== 'Validada') return { estado: 'pendent-validacion', monitorId: null, importe: null };
  return { estado: 'pagable', monitorId: ses.monitorId, importe: importeSesion(s, ses) };
}

/* ---------- Liquidación mensual ---------- */

export interface ResumenLiq {
  monitorId: string; mes: string; estado: EstadoLiq; liq: Liquidacion | null;
  lineas: LineaLiq[]; sesiones: number; minutos: number; importeSesiones: number; ajustes: number; total: number;
  sinTarifa: number; pendientes: number; cedidas: number; congelado: boolean;
}

function calcularVivo(s: EstadoDemo, monitorId: string, mes: string) {
  const lineas = new Map<string, LineaLiq>();
  let sinTarifa = 0;
  for (const ses of s.sesiones) {
    if (mesDe(ses.fecha) !== mes) continue;
    const p = pagoSesion(s, ses);
    if (p.estado !== 'pagable' || p.monitorId !== monitorId) continue;
    if (p.importe === null) sinTarifa += 1;
    const l = lineas.get(ses.actividadId) ?? { actividadId: ses.actividadId, sesiones: 0, minutos: 0, importe: 0 };
    l.sesiones += 1; l.minutos += ses.minutos; l.importe += p.importe ?? 0;
    lineas.set(ses.actividadId, l);
  }
  const ls = [...lineas.values()];
  const ajustes = s.ajustes.filter(a => a.monitorId === monitorId && a.mes === mes).reduce((t, a) => t + a.importe, 0);
  const importeSesiones = ls.reduce((t, l) => t + l.importe, 0);
  const inst: Instantanea = {
    lineas: ls, sesiones: ls.reduce((t, l) => t + l.sesiones, 0), minutos: ls.reduce((t, l) => t + l.minutos, 0),
    importeSesiones, ajustes, total: importeSesiones + ajustes,
  };
  return { inst, sinTarifa };
}

export function resumenLiquidacion(s: EstadoDemo, monitorId: string, mes: string): ResumenLiq {
  const liq = s.liquidaciones.find(l => l.clave === claveLiq(monitorId, mes)) ?? null;
  const delMes = s.sesiones.filter(x => mesDe(x.fecha) === mes);
  const pendientes = delMes.filter(x => x.monitorId === monitorId && ['pendent-validacion', 'pendent-aprovacion'].includes(pagoSesion(s, x).estado)).length;
  const cedidas = delMes.filter(x => x.titularId === monitorId && x.monitorId !== monitorId && x.tipo !== 'Cancelada').length;
  const base = { monitorId, mes, estado: liq?.estado ?? 'Borrador' as EstadoLiq, liq, pendientes, cedidas };
  if (liq?.instantanea) return { ...base, ...liq.instantanea, sinTarifa: 0, congelado: true };
  const { inst, sinTarifa } = calcularVivo(s, monitorId, mes);
  return { ...base, ...inst, sinTarifa, congelado: false };
}

export function monitoresDelMes(s: EstadoDemo, mes: string): string[] {
  const ids = new Set<string>();
  for (const x of s.sesiones) if (mesDe(x.fecha) === mes) { ids.add(x.monitorId); ids.add(x.titularId); }
  for (const a of s.ajustes) if (a.mes === mes) ids.add(a.monitorId);
  for (const l of s.liquidaciones) if (l.mes === mes) ids.add(l.monitorId);
  return s.monitores.filter(m => ids.has(m.id)).map(m => m.id);
}

export const SIGUIENTE_ESTADO: Record<EstadoLiq, EstadoLiq | null> = { Borrador: 'Enviada', Enviada: 'Revisada', Revisada: 'Pagada', Pagada: null };

/**
 * Máquina de estados estricta: Borrador → Enviada → Revisada → Pagada.
 * Revisada congela los importes. Única vuelta atrás: Revisada → Enviada, con motivo.
 * Pagada solo se toca con `corregirLiquidacionPagada`.
 */
export function cambiarEstadoLiquidacion(
  s: EstadoDemo, monitorId: string, mes: string, destino: EstadoLiq, actor: Actor,
  op: { fechaPago?: string; motivo?: string; hoy?: string } = {},
): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const r = resumenLiquidacion(s, monitorId, mes);
  const desde = r.estado;
  const reabrir = desde === 'Revisada' && destino === 'Enviada';
  if (SIGUIENTE_ESTADO[desde] !== destino && !reabrir) {
    return fallo(desde === 'Pagada'
      ? 'Ua liquidacion pagada non se pòt dubrir. Utilize «Correccion de pagament» damb motiu.'
      : `Transicion non permetuda: ${desde} → ${destino}.`);
  }
  const prev: Liquidacion = r.liq ?? { clave: claveLiq(monitorId, mes), monitorId, mes, estado: 'Borrador', fechaEnvio: null, fechaPago: null, instantanea: null, observaciones: '', correcciones: [] };
  let liq: Liquidacion = { ...prev, estado: destino };
  if (destino === 'Enviada' && !reabrir) liq.fechaEnvio = prev.fechaEnvio ?? op.hoy ?? null;
  if (destino === 'Revisada') {
    if (r.pendientes) return fallo(`I a ${r.pendientes} session(s) pendentes de validar o d’aprovar. Resolv-les abans de barrar.`);
    if (r.sinTarifa) return fallo(`I a ${r.sinTarifa} session(s) sense tarifa. Fixa era tarifa abans de barrar.`);
    const { inst } = calcularVivo(s, monitorId, mes);
    liq = { ...liq, instantanea: inst };
  }
  if (destino === 'Pagada') {
    if (!op.fechaPago || !esFecha(op.fechaPago)) return fallo('Cau indicar era data de pagament.');
    liq.fechaPago = op.fechaPago;
  }
  if (reabrir) {
    if (!op.motivo?.trim()) return fallo('Cau indicar eth motiu dera reobertura.');
    liq = { ...liq, instantanea: null };
  }
  const total = liq.instantanea?.total ?? r.total;
  const otras = s.liquidaciones.filter(l => l.clave !== liq.clave);
  return bien(anotar({ ...s, liquidaciones: [...otras, liq] }, actor.nombre, reabrir ? 'Liquidacion reobèrta' : `Pagament ${destino}`,
    `${nombreMonitor(s, monitorId)} · ${mesTxt(mes)} · ${euros(total)}${reabrir ? ` · motiu: ${op.motivo}` : ''}`));
}

/** Corrección explícita de una liquidación pagada: vuelve a Revisada, guarda el pago anterior y queda en el registro. */
export function corregirLiquidacionPagada(s: EstadoDemo, monitorId: string, mes: string, motivo: string, actor: Actor, hoy: string): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const liq = s.liquidaciones.find(l => l.clave === claveLiq(monitorId, mes));
  if (!liq || liq.estado !== 'Pagada') return fallo('Sonque se pòt corregir ua liquidacion pagada.');
  if (motivo.trim().length < 5) return fallo('Cau un motiu clar entara correccion (minim 5 caractèrs).');
  const nueva: Liquidacion = {
    ...liq, estado: 'Revisada', fechaPago: null,
    correcciones: [...liq.correcciones, { fecha: hoy, motivo: motivo.trim(), totalAnterior: liq.instantanea?.total ?? 0, fechaPagoAnterior: liq.fechaPago, por: actor.nombre }],
  };
  return bien(anotar({ ...s, liquidaciones: s.liquidaciones.map(l => (l.clave === liq.clave ? nueva : l)) }, actor.nombre,
    'Correccion de pagament', `${nombreMonitor(s, monitorId)} · ${mesTxt(mes)} · ${euros(liq.instantanea?.total ?? 0)} · motiu: ${motivo.trim()}`));
}

export function guardarObservaciones(s: EstadoDemo, monitorId: string, mes: string, texto: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const clave = claveLiq(monitorId, mes);
  const prev = s.liquidaciones.find(l => l.clave === clave) ?? { clave, monitorId, mes, estado: 'Borrador' as const, fechaEnvio: null, fechaPago: null, instantanea: null, observaciones: '', correcciones: [] };
  return bien({ ...s, liquidaciones: [...s.liquidaciones.filter(l => l.clave !== clave), { ...prev, observaciones: texto }] });
}

export function anadirAjuste(s: EstadoDemo, a: Omit<Ajuste, 'id'>, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!a.motivo.trim()) return fallo('Cau indicar eth motiu der ajustament.');
  if (!Number.isInteger(a.importe) || a.importe === 0) return fallo('Er impòrt a d’èster diferent de 0.');
  if (mesCerrado(s, a.monitorId, a.mes)) return fallo('Eth mes ja ei barrat entad aguest monitor.');
  const [s2, id] = sig(s, 'aj');
  return bien(anotar({ ...s2, ajustes: [...s2.ajustes, { ...a, id, motivo: a.motivo.trim() }] }, actor.nombre, 'Ajustament apondut',
    `${nombreMonitor(s, a.monitorId)} · ${mesTxt(a.mes)} · ${euros(a.importe)} · ${a.motivo.trim()}`));
}
export function eliminarAjuste(s: EstadoDemo, id: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const a = s.ajustes.find(x => x.id === id);
  if (!a) return fallo('Ajustament non trobat.');
  if (mesCerrado(s, a.monitorId, a.mes)) return fallo('Eth mes ja ei barrat entad aguest monitor.');
  return bien(anotar({ ...s, ajustes: s.ajustes.filter(x => x.id !== id) }, actor.nombre, 'Ajustament eliminat', `${nombreMonitor(s, a.monitorId)} · ${euros(a.importe)}`));
}

/* ---------- Sesiones: marcar, validar, clases extra ---------- */

function puedeTocarSesion(s: EstadoDemo, ses: Sesion, actor: Actor, nuevoMonitor?: string): string | null {
  const mes = mesDe(ses.fecha);
  const implicados = [ses.titularId, ses.monitorId, ...(nuevoMonitor ? [nuevoMonitor] : [])];
  if (actor.admin) return implicados.some(m => mesCerrado(s, m, mes)) ? 'Eth mes ja ei barrat (Revisada o Pagada).' : null;
  if (ses.titularId !== actor.id && ses.monitorId !== actor.id) return 'Aguesta session non ei tua.';
  return implicados.some(m => mesEnviado(s, m, mes)) ? 'Era liquidacion d’aguest mes ja s’a enviat: parla damb era administracion.' : null;
}

export function candidatosSubstitucion(s: EstadoDemo, excluir: string): Monitor[] {
  return s.monitores.filter(m => m.activo && esMonitorQueImparte(m) && m.id !== excluir);
}

export type AccionSesion = 'normal' | 'substitut' | 'anullada';
export function marcarSesion(s: EstadoDemo, sesionId: string, accion: AccionSesion, actor: Actor, substitutoId?: string): Resultado {
  const ses = s.sesiones.find(x => x.id === sesionId);
  if (!ses) return fallo('Session non trobada.');
  if (ses.plaza === null) return fallo('Es classes extra s’aproven o se refusen; non se marquen.');
  let cambio: Partial<Sesion>;
  if (accion === 'normal') {
    const st = susTemporalPara(s, ses.actividadId, ses.plaza, ses.fecha);
    cambio = { tipo: 'Ordinària', monitorId: st?.substitutoId ?? ses.titularId, substitucion: !!st, validacion: st ? 'Validada' : null, susTemporalId: st?.id ?? null };
  } else if (accion === 'substitut') {
    const sub = substitutoId ? monitor(s, substitutoId) : undefined;
    if (!sub || !candidatosSubstitucion(s, ses.titularId).some(m => m.id === sub.id)) return fallo('Tria un companh actiu (diferent deth titular) coma substitut.');
    cambio = { tipo: 'Ordinària', monitorId: sub.id, substitucion: true, validacion: actor.admin ? 'Validada' : 'Pendenta', susTemporalId: null };
  } else {
    cambio = { tipo: 'Cancelada', monitorId: ses.titularId, substitucion: false, validacion: null, susTemporalId: null };
  }
  const err = puedeTocarSesion(s, ses, actor, cambio.monitorId);
  if (err) return fallo(err);
  const nueva = { ...ses, ...cambio, manual: true };
  const accionTxt = accion === 'normal' ? 'Classa normau' : accion === 'substitut' ? 'Substitucion marcada' : 'Classa anullada';
  return bien(anotar({ ...s, sesiones: s.sesiones.map(x => (x.id === ses.id ? nueva : x)) }, actor.nombre, accionTxt,
    `${nombreActividad(s, ses.actividadId)} · ${ses.fecha}${accion === 'substitut' ? ` · ${nombreMonitor(s, nueva.monitorId)}${nueva.validacion === 'Pendenta' ? ' (pendenta de validar)' : ''}` : ''}`));
}

export function validarSubstitucion(s: EstadoDemo, sesionId: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const ses = s.sesiones.find(x => x.id === sesionId);
  if (!ses || !ses.substitucion || ses.validacion !== 'Pendenta') return fallo('Non i a cap substitucion pendenta en aguesta session.');
  const err = puedeTocarSesion(s, ses, actor);
  if (err) return fallo(err);
  return bien(anotar({ ...s, sesiones: s.sesiones.map(x => (x.id === sesionId ? { ...x, validacion: 'Validada' as const } : x)) }, actor.nombre,
    'Substitucion validada', `${nombreActividad(s, ses.actividadId)} · ${ses.fecha} · ${nombreMonitor(s, ses.monitorId)}`));
}

/** Corrige la hora real de una sesión: la clave NO cambia, así que nunca se duplica ni se paga dos veces. */
export function corregirHora(s: EstadoDemo, sesionId: string, inicio: string, fin: string, actor: Actor): Resultado {
  const ses = s.sesiones.find(x => x.id === sesionId);
  if (!ses) return fallo('Session non trobada.');
  if (!esHora(inicio) || !esHora(fin) || minutosEntre(inicio, fin) <= 0) return fallo('Era ora de fin a d’èster posterior ara d’inici.');
  if (minutosEntre(inicio, fin) > 12 * 60) return fallo('Ua session non pòt passar de 12 ores.');
  const err = puedeTocarSesion(s, ses, actor);
  if (err) return fallo(err);
  return bien(anotar({ ...s, sesiones: s.sesiones.map(x => (x.id === sesionId ? { ...x, inicio, fin, minutos: minutosEntre(inicio, fin), manual: true } : x)) },
    actor.nombre, 'Registre corregit', `${nombreActividad(s, ses.actividadId)} · ${ses.fecha} · ${ses.inicio}→${inicio}`),
    'Ora corregida. Era session manten era madeisha clau: non se duplique.');
}

export interface ClaseExtra { actividadId: string; fecha: string; inicio: string; fin: string; tipo: 'Extraordinària' | 'Recuperacion'; monitorId: string; detalle: string }
export function registrarClaseExtra(s: EstadoDemo, c: ClaseExtra, actor: Actor, ahora: Ahora): Resultado {
  const monitorId = actor.admin ? c.monitorId : actor.id;
  const a = actividad(s, c.actividadId);
  if (!a) return fallo('Tria ua activitat.');
  if (!esFecha(c.fecha) || c.fecha < s.temporada.inicio || c.fecha > s.temporada.fin) return fallo('Era data a d’èster dins dera temporada.');
  if (c.fecha > ahora.fecha) return fallo('Non se pòden registrar classes futures.');
  if (!esHora(c.inicio) || !esHora(c.fin) || minutosEntre(c.inicio, c.fin) <= 0) return fallo('Era ora de fin a d’èster posterior ara d’inici.');
  const min = minutosEntre(c.inicio, c.fin);
  if (min > 12 * 60) return fallo('Ua session non pòt passar de 12 ores.');
  const m = monitor(s, monitorId);
  if (!m || !m.activo || !esMonitorQueImparte(m)) return fallo('Monitor non valid.');
  if (!actor.admin && !s.asignaciones.some(x => x.actividadId === a.id && x.monitorId === monitorId && vigente(x.desde, x.hasta, c.fecha))) {
    return fallo('Sonque pòs registrar classes extra des tues activitats.');
  }
  const mes = mesDe(c.fecha);
  if (actor.admin ? mesCerrado(s, monitorId, mes) : mesEnviado(s, monitorId, mes)) return fallo('Eth mes d’aguesta data ja ei barrat entà tu.');
  const solapa = s.sesiones.some(x => x.actividadId === a.id && x.fecha === c.fecha && x.monitorId === monitorId && x.tipo !== 'Cancelada' &&
    x.aprobacion !== 'Refusada' && x.inicio < c.fin && c.inicio < x.fin);
  if (solapa) return fallo('Aguesta classa ja ei registrada (se solape damb ua auta session deth madeish dia).');
  const [s2, id] = sig(s, 'x');
  const ses: Sesion = {
    id, clave: `${a.id}|${c.fecha}|${id}`, actividadId: a.id, fecha: c.fecha, plaza: null, inicio: c.inicio, fin: c.fin, minutos: min,
    titularId: monitorId, monitorId, tipo: c.tipo, substitucion: false, validacion: null,
    aprobacion: actor.admin ? 'Aprovada' : 'Pendenta', automatica: false, manual: true, susTemporalId: null, detalle: c.detalle.trim(),
  };
  return bien(anotar({ ...s2, sesiones: [...s2.sesiones, ses] }, actor.nombre, 'Classa extra registrada',
    `${a.nombre} · ${c.fecha} · ${m.nombre}${actor.admin ? '' : ' (pendenta d’aprovar)'}`),
  actor.admin ? 'Classa extra registrada e aprovada.' : 'Classa extra registrada. Se pagarà quan l’aprove era administracion.');
}

export function resolverClaseExtra(s: EstadoDemo, sesionId: string, aprobar: boolean, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const ses = s.sesiones.find(x => x.id === sesionId);
  if (!ses || ses.aprobacion !== 'Pendenta') return fallo('Aguesta classa non ei pendenta d’aprovar.');
  if (mesCerrado(s, ses.monitorId, mesDe(ses.fecha))) return fallo('Eth mes ja ei barrat.');
  const aprobacion = aprobar ? 'Aprovada' as const : 'Refusada' as const;
  return bien(anotar({ ...s, sesiones: s.sesiones.map(x => (x.id === sesionId ? { ...x, aprobacion } : x)) }, actor.nombre,
    aprobar ? 'Classa extra aprovada' : 'Classa extra refusada', `${nombreActividad(s, ses.actividadId)} · ${ses.fecha} · ${nombreMonitor(s, ses.monitorId)}`));
}

/** Sesiones de un monitor en un mes: las que imparte, las que cubre y las que ha cedido. */
export function sesionesDeMonitor(s: EstadoDemo, monitorId: string, mes: string) {
  return s.sesiones
    .filter(x => mesDe(x.fecha) === mes && (x.monitorId === monitorId || x.titularId === monitorId))
    .map(x => ({ ses: x, papel: x.monitorId !== monitorId ? 'cedida' as const : x.substitucion ? 'substitucion' as const : 'propia' as const, pago: pagoSesion(s, x) }))
    .sort((a, b) => b.ses.fecha.localeCompare(a.ses.fecha) || a.ses.inicio.localeCompare(b.ses.inicio));
}

/* ---------- Actividades, monitores, sustituciones temporales ---------- */

export interface DatosActividad { id?: string; nombre: string; grupo: string; franja: Franja; estado: Actividad['estado']; tipoTarifa: TipoTarifa; tarifa: number | null; inicio: string | null; fin: string | null; horario?: Horario }
export function guardarActividad(s: EstadoDemo, d: DatosActividad, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!d.nombre.trim()) return fallo('Cau un nòm entara activitat.');
  if (d.tarifa !== null && (!Number.isInteger(d.tarifa) || d.tarifa < 0 || d.tarifa > 99999)) return fallo('Tarifa non valida (0–999,99 €).');
  if (d.inicio && d.fin && d.fin < d.inicio) return fallo('Era data de fin a d’èster posterior ara d’inici.');
  if (d.id) {
    const prev = actividad(s, d.id);
    if (!prev) return fallo('Activitat non trobada.');
    const nueva: Actividad = { ...prev, nombre: d.nombre.trim(), grupo: d.grupo.trim(), franja: d.franja, estado: d.estado, tipoTarifa: d.tipoTarifa, tarifa: d.tarifa, inicio: d.inicio, fin: d.fin };
    return bien(anotar({ ...s, actividades: s.actividades.map(a => (a.id === d.id ? nueva : a)) }, actor.nombre, 'Activitat modificada', nueva.nombre));
  }
  const h = d.horario;
  if (!h) return fallo('Cau un orari.');
  const eh = validarHorario(h);
  if (eh) return fallo(eh);
  const [s2, id] = sig(s, 'a');
  const nueva: Actividad = { id, nombre: d.nombre.trim(), grupo: d.grupo.trim(), franja: d.franja, estado: d.estado, tipoTarifa: d.tipoTarifa, tarifa: d.tarifa, inicio: d.inicio, fin: d.fin, horarios: [{ ...h, desde: s.temporada.inicio }] };
  return bien(anotar({ ...s2, actividades: [...s2.actividades, nueva] }, actor.nombre, 'Activitat creada', nueva.nombre));
}

function validarHorario(h: Horario): string | null {
  if (!h.dias.length || h.dias.some(d => !Number.isInteger(d) || d < 1 || d > 5)) return 'Tria es dies (deluns a divendres).';
  if (!esHora(h.inicio) || !esHora(h.fin) || minutosEntre(h.inicio, h.fin) <= 0) return 'Era ora de fin a d’èster posterior ara d’inici.';
  if (!esFecha(h.desde)) return 'Data d’efècte non valida.';
  return null;
}

/** Nuevo horario con fecha de efecto. Las sesiones intactas de meses abiertos se actualizan sin duplicarse. */
export function cambiarHorario(s: EstadoDemo, actividadId: string, h: Horario, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const a = actividad(s, actividadId);
  if (!a) return fallo('Activitat non trobada.');
  const e = validarHorario(h);
  if (e) return fallo(e);
  if (h.desde < s.temporada.inicio || h.desde > s.temporada.fin) return fallo('Era data d’efècte a d’èster dins dera temporada.');
  const horarios = [...a.horarios.filter(x => x.desde !== h.desde), { ...h, dias: [...h.dias].sort() }].sort((x, y) => x.desde.localeCompare(y.desde));
  return bien(anotar({ ...s, actividades: s.actividades.map(x => (x.id === a.id ? { ...x, horarios } : x)) }, actor.nombre, 'Orari cambiat',
    `${a.nombre} · a partir de ${h.desde} · ${h.dias.map(d => DIAS[d].slice(0, 2)).join(',')} ${h.inicio}–${h.fin}`));
}

export function asignarMonitor(s: EstadoDemo, d: Omit<Asignacion, 'id'>, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const m = monitor(s, d.monitorId);
  if (!m || !m.activo || !esMonitorQueImparte(m)) return fallo('Tria un monitor actiu que hè classes.');
  if (!esFecha(d.desde) || (d.hasta !== null && (!esFecha(d.hasta) || d.hasta < d.desde))) return fallo('Datas de vigéncia non valides.');
  if (!Number.isInteger(d.plaza) || d.plaza < 1 || d.plaza > 4) return fallo('Plaça non valida (1–4).');
  const solapa = (x: Asignacion) => x.desde <= (d.hasta ?? '9999') && d.desde <= (x.hasta ?? '9999');
  if (s.asignaciones.some(x => x.actividadId === d.actividadId && x.plaza === d.plaza && solapa(x))) return fallo('Aguesta plaça ja a un monitor en aqueres datas. Fin era assignacion anteriora abans.');
  if (s.asignaciones.some(x => x.actividadId === d.actividadId && x.monitorId === d.monitorId && solapa(x))) return fallo('Aguest monitor ja ei assignat ara activitat en aqueres datas.');
  const [s2, id] = sig(s, 'as');
  return bien(anotar({ ...s2, asignaciones: [...s2.asignaciones, { ...d, id }] }, actor.nombre, 'Monitor assignat',
    `${nombreActividad(s, d.actividadId)} · plaça ${d.plaza} · ${m.nombre} · ${d.desde}${d.hasta ? `→${d.hasta}` : ''}`));
}
export function finalizarAsignacion(s: EstadoDemo, id: string, hasta: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const a = s.asignaciones.find(x => x.id === id);
  if (!a) return fallo('Assignacion non trobada.');
  if (!esFecha(hasta) || hasta < a.desde) return fallo('Era data de fin a d’èster posterior ar inici.');
  return bien(anotar({ ...s, asignaciones: s.asignaciones.map(x => (x.id === id ? { ...x, hasta } : x)) }, actor.nombre, 'Assignacion finalizada',
    `${nombreActividad(s, a.actividadId)} · ${nombreMonitor(s, a.monitorId)} · enquia ${hasta}`));
}

export function guardarSubstitucionTemporal(s: EstadoDemo, d: Omit<SubstitucionTemporal, 'id' | 'titularId'>, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!esFecha(d.desde) || !esFecha(d.hasta) || d.hasta < d.desde) return fallo('Era data de fin a d’èster igual o posterior ara d’inici.');
  const titular = asignacionesVigentes(s, d.actividadId, d.desde).find(x => x.plaza === d.plaza);
  if (!titular) return fallo('Aguesta plaça non a monitor titular ena data d’inici.');
  const sub = monitor(s, d.substitutoId);
  if (!sub || !candidatosSubstitucion(s, titular.monitorId).some(m => m.id === sub.id)) return fallo('Tria un substitut actiu e diferent deth titular.');
  if (d.tarifaHora !== null && (!Number.isInteger(d.tarifaHora) || d.tarifaHora < 0 || d.tarifaHora > 99999)) return fallo('Tarifa non valida (0–999,99 €/h).');
  const dias = d.dias.length ? d.dias : [1, 2, 3, 4, 5, 6, 7];
  const solapa = s.substituciones.some(t => t.actividadId === d.actividadId && t.plaza === d.plaza && t.desde <= d.hasta && d.desde <= t.hasta &&
    (t.dias.length === 0 || t.dias.some(x => dias.includes(x))));
  if (solapa) return fallo('Se solape damb ua auta substitucion temporau dera madeisha plaça.');
  const [s2, id] = sig(s, 'st');
  return bien(anotar({ ...s2, substituciones: [...s2.substituciones, { ...d, id, titularId: titular.monitorId }] }, actor.nombre,
    'Substitucion temporau sauvada', `${nombreActividad(s, d.actividadId)} · ${nombreMonitor(s, titular.monitorId)} → ${sub.nombre} · ${d.desde}→${d.hasta}`));
}
export function eliminarSubstitucionTemporal(s: EstadoDemo, id: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const t = s.substituciones.find(x => x.id === id);
  if (!t) return fallo('Substitucion non trobada.');
  return bien(anotar({ ...s, substituciones: s.substituciones.filter(x => x.id !== id) }, actor.nombre, 'Substitucion temporau eliminada',
    `${nombreActividad(s, t.actividadId)} · ${nombreMonitor(s, t.substitutoId)}`), 'Es sessions intactes de mesi dubèrts tornen ath titular.');
}

/** Retroactivo en meses abiertos: las sesiones automáticas intactas de ese día quedan anuladas. */
export function anadirNoLectivo(s: EstadoDemo, fecha: string, motivo: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!esFecha(fecha) || diaSemana(fecha) > 5) return fallo('Tria un dia laborable.');
  if (esNoLectivo(s, fecha)) return fallo('Aguest dia ja ei non lectiu.');
  let anuladas = 0;
  const sesiones = s.sesiones.map(x => {
    if (x.fecha !== fecha || !x.automatica || x.manual || x.tipo === 'Cancelada') return x;
    if ([x.monitorId, x.titularId].some(m => mesCerrado(s, m, mesDe(fecha)))) return x;
    anuladas += 1;
    return { ...x, tipo: 'Cancelada' as const, monitorId: x.titularId, substitucion: false, validacion: null, susTemporalId: null, detalle: `Dia non lectiu: ${motivo || 'Non lectiu'}` };
  });
  return bien(anotar({ ...s, sesiones, noLectivos: [...s.noLectivos, { fecha, motivo: motivo.trim() || 'Non lectiu' }].sort((a, b) => a.fecha.localeCompare(b.fecha)) },
    actor.nombre, 'Dia non lectiu apondut', `${fecha} · ${anuladas} session(s) anullada(s)`), anuladas ? `${anuladas} session(s) ja generades an quedat anullades.` : undefined);
}

export interface DatosMonitor { id?: string; nombre: string; usuario: string; rol: Rol; activo: boolean; tarifaHora: number | null; iban: string }
export function guardarMonitor(s: EstadoDemo, d: DatosMonitor, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!d.nombre.trim()) return fallo('Cau un nòm.');
  const usuario = d.usuario.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(usuario)) return fallo('Usuari non valid (3–40: letres, chifres, . _ -).');
  if (s.monitores.some(m => m.usuario === usuario && m.id !== d.id)) return fallo('Aguest usuari ja existís.');
  if (d.tarifaHora !== null && (!Number.isInteger(d.tarifaHora) || d.tarifaHora < 0 || d.tarifaHora > 99999)) return fallo('Tarifa non valida (0–999,99 €/h).');
  const iban = d.iban.replace(/\s/g, '').toUpperCase();
  // La demo solo valida la forma (ES + 22 chifres) para aceptar IBAN ficticios ES00…; la app real valida también el módulo 97.
  if (iban && !/^ES\d{22}$/.test(iban)) return fallo('IBAN non valid (ES + 22 chifres).');
  if (d.id) {
    const prev = monitor(s, d.id);
    if (!prev) return fallo('Monitor non trobat.');
    if (d.id === actor.id && (!d.activo || !esAdminRol(d.rol))) return fallo('Non te pòs desactivar ne treir-te eth ròtle d’administracion.');
    const nuevo: Monitor = { ...prev, nombre: d.nombre.trim(), usuario, rol: d.rol, activo: d.activo, tarifaHora: d.tarifaHora, iban: iban || prev.iban };
    return bien(anotar({ ...s, monitores: s.monitores.map(m => (m.id === d.id ? nuevo : m)) }, actor.nombre, 'Monitor modificat',
      `${nuevo.nombre}${prev.tarifaHora !== nuevo.tarifaHora ? ` · tarifa ${euros(prev.tarifaHora)}→${euros(nuevo.tarifaHora)}` : ''}${iban ? ' · IBAN cambiat' : ''}`));
  }
  const [s2, id] = sig(s, 'm');
  const nuevo: Monitor = { id, nombre: d.nombre.trim(), usuario, rol: d.rol, activo: d.activo, tarifaHora: d.tarifaHora, iban };
  return bien(anotar({ ...s2, monitores: [...s2.monitores, nuevo] }, actor.nombre, 'Monitor creat', nuevo.nombre));
}

export function revelarIban(s: EstadoDemo, monitorId: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const m = monitor(s, monitorId);
  if (!m?.iban) return fallo('Aguest monitor non a IBAN.');
  return bien(anotar(s, actor.nombre, 'IBAN consultat', m.nombre));
}

/* ---------- Censo propio ---------- */

export function historiaAlumno(s: EstadoDemo, alumnoId: string) {
  return {
    inscripciones: s.inscripciones.filter(x => x.alumnoId === alumnoId).length,
    conceptos: s.conceptos.filter(x => x.alumnoId === alumnoId).length,
    cobros: s.cobros.filter(x => x.alumnoId === alumnoId).length,
    asistencias: s.asistencias.filter(x => x.alumnoId === alumnoId).length,
    socio: s.socios.filter(x => x.alumnoId === alumnoId).length,
  };
}
export const tieneHistoria = (s: EstadoDemo, alumnoId: string) => Object.values(historiaAlumno(s, alumnoId)).some(n => n > 0);

export function crearAlumno(s: EstadoDemo, d: { nombre: string; clase: string; nivel: string }, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!d.nombre.trim() || !d.clase.trim()) return fallo('Nòm e grop son obligatòris.');
  if (s.alumnos.some(a => normalizar(a.nombre) === normalizar(d.nombre) && normalizar(a.clase) === normalizar(d.clase))) {
    return fallo('Ja i a un alumne damb aguest nòm en aguest grop. Triga er alumne que correspon.');
  }
  const [s2, id] = sig(s, 'al');
  return bien(anotar({ ...s2, alumnos: [...s2.alumnos, { id, nombre: d.nombre.trim(), clase: d.clase.trim(), nivel: d.nivel, estado: 'Actiu', archivado: false }] },
    actor.nombre, 'Alumne creat', `${d.nombre.trim()} · ${d.clase.trim()}`));
}
export function archivarAlumno(s: EstadoDemo, alumnoId: string, archivar: boolean, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const a = alumno(s, alumnoId);
  if (!a) return fallo('Alumne non trobat.');
  return bien(anotar({ ...s, alumnos: s.alumnos.map(x => (x.id === alumnoId ? { ...x, archivado: archivar } : x)) }, actor.nombre,
    archivar ? 'Alumne archivat' : 'Alumne restablit', a.nombre));
}
/** Borrado físico solo sin historia; con historia solo se archiva (no se dejan registros huérfanos, B-19). */
export function eliminarAlumno(s: EstadoDemo, alumnoId: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const a = alumno(s, alumnoId);
  if (!a) return fallo('Alumne non trobat.');
  if (tieneHistoria(s, alumnoId)) return fallo('Aguest alumne a istoria (inscripcions, crubaments, assisténcia o sòci). Sonque se pòt archivar.');
  return bien(anotar({ ...s, alumnos: s.alumnos.filter(x => x.id !== alumnoId) }, actor.nombre, 'Alumne eliminat', a.nombre));
}

/* ---------- Tarifas familiares y configuración por temporada ---------- */

export function tarifaDe(s: EstadoDemo, actividadId: string, frecuencia: Frecuencia): number | null {
  if (actividadId === PACK_ID) return frecuencia === 'Pack' ? s.temporada.config.precioPack : null;
  return s.tarifas.find(t => t.temporadaId === s.temporada.id && t.actividadId === actividadId && t.frecuencia === frecuencia)?.importe ?? null;
}
export function frecuenciasDisponibles(s: EstadoDemo, actividadId: string): Frecuencia[] {
  if (actividadId === PACK_ID) return ['Pack'];
  return (['Mensuau', 'Annau'] as Frecuencia[]).filter(f => tarifaDe(s, actividadId, f) !== null);
}
export function guardarTarifa(s: EstadoDemo, actividadId: string, frecuencia: 'Mensuau' | 'Annau', importe: number | null, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const clave = `${s.temporada.id}|${actividadId}|${frecuencia}`;
  if (importe === null) {
    return bien(anotar({ ...s, tarifas: s.tarifas.filter(t => t.clave !== clave) }, actor.nombre, 'Tarifa familhau eliminada', `${nombreActividad(s, actividadId)} · ${frecuencia}`));
  }
  if (!Number.isInteger(importe) || importe <= 0) return fallo('Er impòrt a d’èster major que 0.');
  const t = { clave, temporadaId: s.temporada.id, actividadId, frecuencia, importe };
  return bien(anotar({ ...s, tarifas: [...s.tarifas.filter(x => x.clave !== clave), t] }, actor.nombre, 'Tarifa familhau sauvada',
    `${nombreActividad(s, actividadId)} · ${frecuencia} · ${euros(importe)}`), 'Es cambis s’apliquen as inscripcions naues.');
}
export function guardarConfigTemporada(s: EstadoDemo, c: ConfigTemporada, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const nums = [c.cuotaSocio, c.precioPack, c.anualEsperado, c.mensualSugerido, c.mensualSugeridoTarde, c.anualSugerido];
  if (nums.some(n => !Number.isInteger(n) || n < 0)) return fallo('Impòrts non valids.');
  if (!c.packIncluye.length || c.packIncluye.some(id => !actividad(s, id))) return fallo('Eth pack a d’incloure activitats existentes.');
  return bien(anotar({ ...s, temporada: { ...s.temporada, config: c } }, actor.nombre, 'Configuracion dera temporada',
    `${s.temporada.nombre} · quòta ${euros(c.cuotaSocio)} · pack ${euros(c.precioPack)}`));
}
/** «Revisar tarifes» con las reglas de la temporada, sin precios fijos en el código. */
export function revisarTarifas(s: EstadoDemo): string[] {
  const c = s.temporada.config;
  const problemas: string[] = [];
  for (const a of s.actividades.filter(x => x.estado === 'Activa')) {
    if (tarifaDe(s, a.id, 'Mensuau') === null) problemas.push(`${a.nombre}: manca era tarifa mensuau.`);
    const anual = tarifaDe(s, a.id, 'Annau');
    if (a.franja !== 'Tarde') {
      if (anual === null) problemas.push(`${a.nombre}: manca era tarifa per cors.`);
      else if (anual !== c.anualEsperado) problemas.push(`${a.nombre}: tarifa per cors ${euros(anual)} (era temporada preve ${euros(c.anualEsperado)}).`);
    }
  }
  for (const id of c.packIncluye) {
    const a = actividad(s, id);
    if (!a || a.estado !== 'Activa') problemas.push(`Pack: inclou ua activitat non activa (${a?.nombre ?? id}).`);
  }
  return problemas;
}

/* ---------- Inscripciones y cargos ---------- */

export function planCargos(inicio: string, fin: string, frecuencia: Frecuencia): string[] {
  return frecuencia === 'Mensuau' ? mesesEntre(inicio, fin) : ['annual'];
}
export const claveConcepto = (temporadaId: string, alumnoId: string, actividadId: string, inscripcionId: string, periodo: string) =>
  `${temporadaId}|${alumnoId}|${actividadId}|${inscripcionId}|${periodo}`;

export function pagadoConcepto(s: EstadoDemo, conceptoId: string) {
  return s.cobros.filter(c => c.conceptoId === conceptoId && !c.anulado).reduce((t, c) => t + c.importe, 0);
}
export type EstadoCobro = 'Exempt' | 'Pagat' | 'Pagament parciau' | 'Pendent' | 'Anullat';
export function saldoConcepto(s: EstadoDemo, c: Concepto) {
  const pagado = pagadoConcepto(s, c.id);
  const esperado = c.anulado || c.exento ? 0 : c.importe;
  const pendiente = c.anulado || c.exento || c.saldat ? 0 : Math.max(0, esperado - pagado);
  const estado: EstadoCobro = c.anulado ? 'Anullat' : c.exento ? 'Exempt' : pendiente === 0 ? 'Pagat' : pagado > 0 ? 'Pagament parciau' : 'Pendent';
  return { pagado, esperado, pendiente, estado };
}

/** Crea o actualiza un cargo por clave (deduplicación). Nunca cambia el importe de un cargo con pagos. */
function upsertConcepto(s: EstadoDemo, c: Omit<Concepto, 'id'>): { estado: EstadoDemo } | { error: string } {
  const prev = s.conceptos.find(x => x.clave === c.clave);
  if (!prev) {
    const [s2, id] = sig(s, 'c');
    return { estado: { ...s2, conceptos: [...s2.conceptos, { ...c, id }] } };
  }
  const pagado = pagadoConcepto(s, prev.id);
  if (pagado > 0 && (prev.importe !== c.importe || prev.exento !== c.exento)) return { error: `I a pagaments enregistradi en «${prev.etiqueta}»: non se pòt cambiar er impòrt.` };
  return { estado: { ...s, conceptos: s.conceptos.map(x => (x.id === prev.id ? { ...prev, ...c, id: prev.id, anulado: false, saldat: prev.saldat && !prev.anulado } : x)) } };
}

export interface DatosInscripcion { alumnoId: string; actividadId: string; frecuencia?: Frecuencia; inicio: string; fin?: string; importe?: number; exento: boolean; motivo: string }
export function inscribir(s: EstadoDemo, d: DatosInscripcion, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const t = s.temporada;
  const al = alumno(s, d.alumnoId);
  if (!al) return fallo('Alumne non trobat.');
  if (al.archivado) return fallo('Er alumne ei archivat en AEE: restablís-lo abans d’inscriuer-lo.');
  if (!al.clase) return fallo('Er alumne a d’auer grop.');
  const esPack = d.actividadId === PACK_ID;
  const a = esPack ? null : actividad(s, d.actividadId);
  if (!esPack && (!a || a.estado === 'Arxivada')) return fallo('Activitat non valida.');
  const disponibles = frecuenciasDisponibles(s, d.actividadId);
  const frecuencia = d.frecuencia ?? (disponibles.length === 1 ? disponibles[0] : undefined);
  if (!frecuencia || !disponibles.includes(frecuencia)) return fallo('Tarifa non configurada entad aguesta activitat e periodicitat.');
  const estandar = tarifaDe(s, d.actividadId, frecuencia)!;
  const importe = d.exento ? 0 : d.importe ?? estandar;
  if (!Number.isInteger(importe) || importe < 0) return fallo('Impòrt non valid.');
  if ((d.exento || importe !== estandar) && !d.motivo.trim()) return fallo('Cau un motiu entara exempcion o era tarifa adaptada.');
  const fin = d.fin || minF(t.fin, a?.fin ?? t.fin);
  if (!esFecha(d.inicio) || !esFecha(fin) || d.inicio < t.inicio || fin > t.fin) return fallo('Es datas an d’èster dins dera temporada.');
  if (fin < d.inicio) return fallo('Era baisha a d’èster posterior ar alta.');
  const solapa = (x: Inscripcion) => x.inicio <= fin && d.inicio <= x.fin;
  if (s.inscripciones.some(x => x.alumnoId === al.id && x.actividadId === d.actividadId && x.temporadaId === t.id && solapa(x))) {
    return fallo('Ja i a ua inscripcion d’aguest alumne ena activitat en aqueres datas.');
  }
  const incluidas = t.config.packIncluye;
  if (!esPack && incluidas.includes(d.actividadId) && s.inscripciones.some(x => x.alumnoId === al.id && x.actividadId === PACK_ID && x.estado === 'Actiu' && solapa(x))) {
    return fallo('Aguesta activitat ja ei cubèrta peth pack der alumne.');
  }
  if (esPack && s.inscripciones.some(x => x.alumnoId === al.id && incluidas.includes(x.actividadId) && x.estado === 'Actiu' && solapa(x))) {
    return fallo('Er alumne ja a inscripcions individuaus en activitats deth pack: da-les de baisha abans.');
  }
  const [s1, id] = sig(s, 'i');
  const ins: Inscripcion = { id, temporadaId: t.id, alumnoId: al.id, actividadId: d.actividadId, inicio: d.inicio, fin, estado: 'Actiu', frecuencia, importe, exento: d.exento, motivo: d.motivo.trim() };
  let estado: EstadoDemo = { ...s1, inscripciones: [...s1.inscripciones, ins] };
  const etiqueta = nombreActividad(s, d.actividadId);
  for (const periodo of planCargos(d.inicio, fin, frecuencia)) {
    const r = upsertConcepto(estado, {
      clave: claveConcepto(t.id, al.id, d.actividadId, id, periodo), temporadaId: t.id, alumnoId: al.id, actividadId: d.actividadId,
      inscripcionId: id, periodo, etiqueta: periodo === 'annual' ? `${etiqueta} · cors` : `${etiqueta} · ${mesTxt(periodo)}`,
      original: estandar, importe, exento: d.exento, saldat: false, anulado: false, motivo: d.motivo.trim(),
    });
    if ('error' in r) return fallo(r.error);
    estado = r.estado;
  }
  const n = planCargos(d.inicio, fin, frecuencia).length;
  return bien(anotar(estado, actor.nombre, 'Inscripcion creada', `${al.nombre} · ${etiqueta} · ${frecuencia} · ${n} crubament(s)`),
    `Inscripcion creada: ${n} crubament(s) de ${euros(importe)}.`);
}

export function baixaInscripcion(s: EstadoDemo, id: string, fecha: string, motivo: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const ins = s.inscripciones.find(x => x.id === id);
  if (!ins) return fallo('Inscripcion non trobada.');
  if (ins.estado === 'Baixa') return fallo('Ja ei de baisha.');
  if (!esFecha(fecha) || fecha < ins.inicio || fecha > ins.fin) return fallo('Era data de baisha a d’èster entre er alta e era fin dera inscripcion.');
  if (!motivo.trim()) return fallo('Cau indicar eth motiu dera baisha.');
  const mes = mesDe(fecha);
  let pagadosPosteriores = 0;
  let anulados = 0;
  const conceptos = s.conceptos.map(c => {
    if (c.inscripcionId !== id || c.anulado || c.periodo === 'annual' || c.periodo <= mes) return c;
    if (pagadoConcepto(s, c.id) > 0) { pagadosPosteriores += 1; return c; }
    anulados += 1;
    return { ...c, anulado: true, motivo: `Baisha: ${motivo.trim()}` };
  });
  const anual = s.conceptos.some(c => c.inscripcionId === id && c.periodo === 'annual' && !c.anulado);
  const avisos = [
    `${anulados} crubament(s) mensuaus anullats.`,
    pagadosPosteriores ? `Atencion: ${pagadosPosteriores} mes(i) posteriors ja pagats (revisa se cau tornar-los).` : '',
    anual ? 'Eth crubament per cors non se tòque: revisa-lo se cau.' : '',
  ].filter(Boolean).join(' ');
  return bien(anotar({ ...s, conceptos, inscripciones: s.inscripciones.map(x => (x.id === id ? { ...x, estado: 'Baixa' as const, fin: fecha } : x)) },
    actor.nombre, 'Baisha d’inscripcion', `${alumno(s, ins.alumnoId)?.nombre} · ${nombreActividad(s, ins.actividadId)} · ${fecha} · ${motivo.trim()}`), avisos);
}

export function eliminarInscripcion(s: EstadoDemo, id: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const ins = s.inscripciones.find(x => x.id === id);
  if (!ins) return fallo('Inscripcion non trobada.');
  const suyos = s.conceptos.filter(c => c.inscripcionId === id);
  if (suyos.some(c => pagadoConcepto(s, c.id) > 0)) return fallo('Era inscripcion a pagaments: da-la de baisha o anulla es pagaments abans.');
  return bien(anotar({
    ...s, inscripciones: s.inscripciones.filter(x => x.id !== id),
    conceptos: s.conceptos.map(c => (c.inscripcionId === id ? { ...c, anulado: true, motivo: 'Inscripcion eliminada' } : c)),
  }, actor.nombre, 'Inscripcion eliminada', `${alumno(s, ins.alumnoId)?.nombre} · ${nombreActividad(s, ins.actividadId)}`));
}

/** Alta o baja como socio. Dejar de ser socio anula la cuota pendiente (B-12); con pagos, se rechaza. */
export function cambiarSocio(s: EstadoDemo, alumnoId: string, socio: boolean, op: { importe?: number; exento?: boolean; motivo?: string }, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const al = alumno(s, alumnoId);
  if (!al) return fallo('Alumne non trobat.');
  const t = s.temporada;
  const cuota = t.config.cuotaSocio;
  const clave = `${t.id}|${alumnoId}|member`;
  const motivo = op.motivo?.trim() ?? '';
  const concepto = s.conceptos.find(c => c.clave === clave);
  if (!socio) {
    if (concepto && !concepto.anulado && pagadoConcepto(s, concepto.id) > 0) return fallo('Era quòta a pagaments enregistradi: anulla-les abans de dar de baisha eth sòci.');
    const conceptos = s.conceptos.map(c => (c.clave === clave ? { ...c, anulado: true, motivo: 'Baisha de sòci' } : c));
    const socios = s.socios.map(x => (x.clave === clave ? { ...x, socio: false } : x));
    return bien(anotar({ ...s, conceptos, socios }, actor.nombre, 'Baisha de sòci', al.nombre), concepto && !concepto.anulado ? 'Quòta pendenta anullada.' : undefined);
  }
  const exento = !!op.exento;
  const importe = exento ? 0 : op.importe ?? cuota;
  if (!Number.isInteger(importe) || importe < 0) return fallo('Impòrt non valid.');
  if ((exento || importe !== cuota) && !motivo) return fallo('Cau un motiu entara exempcion o era quòta adaptada.');
  const fila = { clave, temporadaId: t.id, alumnoId, socio: true, importe, exento, motivo };
  const r = upsertConcepto({ ...s, socios: [...s.socios.filter(x => x.clave !== clave), fila] }, {
    clave, temporadaId: t.id, alumnoId, actividadId: 'member', inscripcionId: null, periodo: 'annual', etiqueta: `Quòta de sòci · ${t.nombre}`,
    original: cuota, importe, exento, saldat: false, anulado: false, motivo,
  });
  if ('error' in r) return fallo(r.error);
  return bien(anotar(r.estado, actor.nombre, 'Alta de sòci', `${al.nombre} · ${exento ? 'exempt' : euros(importe)}`));
}

export interface DatosCobro { requestId: string; conceptoId: string; importe: number; fecha: string; metodo: Metodo }
/** Pago idempotente por requestId (doble clic o reintento no duplican). */
export function registrarCobro(s: EstadoDemo, d: DatosCobro, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const clave = `${s.temporada.id}|${d.requestId}`;
  const previo = s.cobros.find(c => c.clave === clave);
  if (previo) {
    return previo.conceptoId === d.conceptoId && previo.importe === d.importe ? bien(s, 'Pagament ja enregistrat.') : fallo('Peticion repetida damb donades diferentes.');
  }
  const c = s.conceptos.find(x => x.id === d.conceptoId);
  if (!c || c.anulado) return fallo('Crubament non valid o anullat.');
  if (c.exento) return fallo('Eth crubament ei exempt.');
  const { pendiente } = saldoConcepto(s, c);
  if (!Number.isInteger(d.importe) || d.importe <= 0) return fallo('Er impòrt a d’èster major que 0.');
  if (d.importe > pendiente) return fallo(`Er impòrt supère eth pendent (${euros(pendiente)}).`);
  if (!esFecha(d.fecha)) return fallo('Data non valida.');
  if (!['Efectiu', 'Transferéncia', 'D’auti'].includes(d.metodo)) return fallo('Metòde non valid.');
  const [s2, id] = sig(s, 'cb');
  const cobro: Cobro = { id, clave, conceptoId: c.id, alumnoId: c.alumnoId, fecha: d.fecha, metodo: d.metodo, importe: d.importe, anulado: false, motivo: '' };
  return bien(anotar({ ...s2, cobros: [...s2.cobros, cobro] }, actor.nombre, 'Pagament enregistrat',
    `${alumno(s, c.alumnoId)?.nombre} · ${c.etiqueta} · ${euros(d.importe)} · ${d.metodo}`));
}
export function anularCobro(s: EstadoDemo, cobroId: string, motivo: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const c = s.cobros.find(x => x.id === cobroId);
  if (!c || c.anulado) return fallo('Pagament non valid.');
  if (!motivo.trim()) return fallo('Cau indicar eth motiu dera anullacion.');
  return bien(anotar({
    ...s, cobros: s.cobros.map(x => (x.id === cobroId ? { ...x, anulado: true, motivo: motivo.trim() } : x)),
    conceptos: s.conceptos.map(x => (x.id === c.conceptoId ? { ...x, saldat: false } : x)),
  }, actor.nombre, 'Pagament anullat', `${alumno(s, c.alumnoId)?.nombre} · ${euros(c.importe)} · ${motivo.trim()}`));
}
/** Tarifa adaptada o exención de un cargo concreto. */
export function ajustarConcepto(s: EstadoDemo, conceptoId: string, d: { importe: number; exento: boolean }, motivo: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const c = s.conceptos.find(x => x.id === conceptoId);
  if (!c || c.anulado) return fallo('Crubament non valid.');
  if (!motivo.trim()) return fallo('Cau indicar eth motiu.');
  const pagado = pagadoConcepto(s, c.id);
  const importe = d.exento ? 0 : d.importe;
  if (!Number.isInteger(importe) || importe < 0) return fallo('Impòrt non valid.');
  if (pagado > 0 && (d.exento || importe < pagado)) return fallo(`Ja s’an pagat ${euros(pagado)}: er impòrt non pòt èster inferior.`);
  return bien(anotar({ ...s, conceptos: s.conceptos.map(x => (x.id === c.id ? { ...x, importe, exento: d.exento, motivo: motivo.trim() } : x)) },
    actor.nombre, d.exento ? 'Crubament exempt' : 'Tarifa adaptada', `${alumno(s, c.alumnoId)?.nombre} · ${c.etiqueta} · ${euros(c.importe)}→${euros(importe)}`));
}
export function anularConcepto(s: EstadoDemo, conceptoId: string, motivo: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const c = s.conceptos.find(x => x.id === conceptoId);
  if (!c || c.anulado) return fallo('Crubament non valid.');
  if (pagadoConcepto(s, c.id) > 0) return fallo('Eth crubament a pagaments: anulla-les abans.');
  if (!motivo.trim()) return fallo('Cau indicar eth motiu.');
  return bien(anotar({ ...s, conceptos: s.conceptos.map(x => (x.id === c.id ? { ...x, anulado: true, motivo: motivo.trim() } : x)) },
    actor.nombre, 'Crubament anullat', `${alumno(s, c.alumnoId)?.nombre} · ${c.etiqueta}`));
}

export function resumenCobros(s: EstadoDemo, alumnoId?: string) {
  let previsto = 0; let cobrado = 0; let pendiente = 0;
  for (const c of s.conceptos) {
    if (c.temporadaId !== s.temporada.id || (alumnoId && c.alumnoId !== alumnoId)) continue;
    const r = saldoConcepto(s, c);
    previsto += r.esperado; pendiente += r.pendiente;
    if (!c.anulado) cobrado += r.pagado;
  }
  return { previsto, cobrado, pendiente };
}
export function estadoPagoAlumno(s: EstadoDemo, alumnoId: string): EstadoCobro | null {
  const cs = s.conceptos.filter(c => c.alumnoId === alumnoId && !c.anulado && c.temporadaId === s.temporada.id);
  if (!cs.length) return null;
  const est = cs.map(c => saldoConcepto(s, c));
  if (est.every(e => e.estado === 'Exempt')) return 'Exempt';
  if (est.every(e => e.pendiente === 0)) return 'Pagat';
  return est.some(e => e.pagado > 0) ? 'Pagament parciau' : 'Pendent';
}
export const esSocio = (s: EstadoDemo, alumnoId: string) => s.socios.some(x => x.alumnoId === alumnoId && x.temporadaId === s.temporada.id && x.socio);

/* ---------- Asistencia ---------- */

export const sesionEmpezada = (ses: Sesion, ahora: Ahora) => ses.fecha < ahora.fecha || (ses.fecha === ahora.fecha && ses.inicio <= ahora.hora);

/** Acceso por sesión: la administración o quien la imparte (también el sustituto puntual, B-07). */
export function puedePasarLista(_s: EstadoDemo, ses: Sesion, actor: Actor, ahora: Ahora): { ok: boolean; motivo: string } {
  if (!actor.admin && ses.monitorId !== actor.id) return { ok: false, motivo: 'Aguesta session non la hès tu.' };
  if (ses.tipo === 'Cancelada') return { ok: false, motivo: 'Classa anullada.' };
  if (!sesionEmpezada(ses, ahora)) return { ok: false, motivo: `Era lista se dubrís a ${ses.inicio}.` };
  return { ok: true, motivo: '' };
}

export function plantilla(s: EstadoDemo, ses: Sesion): { alumno: Alumno; estado: EstadoAsistencia; prueba: boolean }[] {
  const cubre = (i: Inscripcion) => i.inicio <= ses.fecha && ses.fecha <= i.fin &&
    (i.actividadId === ses.actividadId || (i.actividadId === PACK_ID && s.temporada.config.packIncluye.includes(ses.actividadId)));
  const ids = new Set(s.inscripciones.filter(cubre).map(i => i.alumnoId));
  const previas = s.asistencias.filter(a => a.sesionId === ses.id);
  for (const a of previas) ids.add(a.alumnoId);
  const pruebas = new Set(s.pruebas.filter(p => p.sesionId === ses.id && p.estado !== 'Anullada').map(p => p.alumnoId));
  for (const id of pruebas) ids.add(id);
  return [...ids]
    .map(id => alumno(s, id))
    .filter((a): a is Alumno => !!a && (!a.archivado || previas.some(p => p.alumnoId === a.id)))
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
    .map(a => ({ alumno: a, estado: previas.find(p => p.alumnoId === a.id)?.estado ?? 'Pendent', prueba: pruebas.has(a.id) }));
}

/** Busca alumnado para una prueba: mínimo 2 letras, solo activos y no archivados, máximo 8 resultados. */
export function buscarParaPrueba(s: EstadoDemo, ses: Sesion, texto: string): Alumno[] {
  if (normalizar(texto).length < 2) return [];
  const ya = new Set(plantilla(s, ses).map(p => p.alumno.id));
  return s.alumnos.filter(a => a.estado === 'Actiu' && !a.archivado && !ya.has(a.id) && normalizar(a.nombre).includes(normalizar(texto))).slice(0, 8);
}

export function anadirPrueba(s: EstadoDemo, sesionId: string, alumnoId: string, actor: Actor, ahora: Ahora): Resultado {
  const ses = s.sesiones.find(x => x.id === sesionId);
  if (!ses) return fallo('Session non trobada.');
  const p = puedePasarLista(s, ses, actor, ahora);
  if (!p.ok) return fallo(p.motivo);
  const al = alumno(s, alumnoId);
  if (!al || al.archivado || al.estado !== 'Actiu') return fallo('Alumne non valid.');
  if (plantilla(s, ses).some(x => x.alumno.id === alumnoId)) return fallo('Er alumne ja ei ena lista.');
  const [s2, id] = sig(s, 'pr');
  return bien(anotar({ ...s2, pruebas: [...s2.pruebas, { id, sesionId, actividadId: ses.actividadId, alumnoId, fecha: ses.fecha, monitorId: actor.id, estado: 'Pendent' }] },
    actor.nombre, 'Alumne a pròva', `${al.nombre} · ${nombreActividad(s, ses.actividadId)} · ${ses.fecha}`), 'Alumne a pròva apondut. Aguesta pròva non cree ua inscripcion ne ua quòta.');
}
export function retirarPrueba(s: EstadoDemo, sesionId: string, alumnoId: string, actor: Actor, ahora: Ahora): Resultado {
  const ses = s.sesiones.find(x => x.id === sesionId);
  const pr = s.pruebas.find(x => x.sesionId === sesionId && x.alumnoId === alumnoId && x.estado !== 'Anullada');
  if (!ses || !pr) return fallo('Pròva non trobada.');
  const p = puedePasarLista(s, ses, actor, ahora);
  if (!p.ok) return fallo(p.motivo);
  return bien(anotar({
    ...s, pruebas: s.pruebas.map(x => (x.id === pr.id ? { ...x, estado: 'Anullada' as const } : x)),
    asistencias: s.asistencias.filter(a => !(a.sesionId === sesionId && a.alumnoId === alumnoId)),
  }, actor.nombre, 'Pròva retirada', alumno(s, alumnoId)?.nombre ?? ''));
}
/** Revisión de una prueba por la administración. «Inscrit» crea la inscripción con las reglas normales. */
export function revisarPrueba(s: EstadoDemo, pruebaId: string, decision: 'Revisat' | 'Descartat' | 'Inscrit', actor: Actor, inscripcion?: DatosInscripcion): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const pr = s.pruebas.find(x => x.id === pruebaId);
  if (!pr || pr.estado === 'Anullada' || pr.estado === 'Inscrit') return fallo('Aguesta pròva ja non se pòt cambiar.');
  let estado = s;
  if (decision === 'Inscrit') {
    if (!inscripcion) return fallo('Manquen es donades dera inscripcion.');
    const r = inscribir(s, inscripcion, actor);
    if (!r.ok) return r;
    estado = r.estado;
  }
  return bien(anotar({ ...estado, pruebas: estado.pruebas.map(x => (x.id === pr.id ? { ...x, estado: decision } : x)) }, actor.nombre,
    `Pròva: ${decision}`, `${alumno(s, pr.alumnoId)?.nombre} · ${nombreActividad(s, pr.actividadId)}`));
}

export function guardarLista(s: EstadoDemo, sesionId: string, cambios: Record<string, EstadoAsistencia>, actor: Actor, ahora: Ahora): Resultado {
  const ses = s.sesiones.find(x => x.id === sesionId);
  if (!ses) return fallo('Session non trobada.');
  const p = puedePasarLista(s, ses, actor, ahora);
  if (!p.ok) return fallo(p.motivo);
  const validos = new Set(plantilla(s, ses).map(x => x.alumno.id));
  const ids = Object.keys(cambios);
  if (!ids.length) return fallo('Non i a cap cambi.');
  if (ids.some(id => !validos.has(id))) return fallo('I a alumnes que non son ena lista d’aguesta session.');
  const nuevas = new Map(s.asistencias.map(a => [a.clave, a]));
  for (const id of ids) {
    const clave = `${sesionId}|${id}`;
    nuevas.set(clave, { clave, sesionId, alumnoId: id, estado: cambios[id] } satisfies Asistencia);
  }
  return bien(anotar({ ...s, asistencias: [...nuevas.values()] }, actor.nombre, 'Lista de preséncies sauvada',
    `${nombreActividad(s, ses.actividadId)} · ${ses.fecha} · ${ids.length} cambi(s)`), 'Lista sauvada.');
}

export type EstadoLista = 'Anullada' | 'Futura' | 'Lista passada' | 'Lista pendenta';
export function estadoLista(s: EstadoDemo, ses: Sesion, ahora: Ahora): EstadoLista {
  if (ses.tipo === 'Cancelada') return 'Anullada';
  if (!sesionEmpezada(ses, ahora)) return 'Futura';
  return s.asistencias.some(a => a.sesionId === ses.id && a.estado !== 'Pendent') ? 'Lista passada' : 'Lista pendenta';
}

/* ---------- Informes ---------- */

export function informeMes(s: EstadoDemo, mes: string) {
  const porActividad = new Map<string, { sesiones: number; minutos: number; importe: number; anuladas: number; presentes: number; ausentes: number }>();
  for (const ses of s.sesiones.filter(x => mesDe(x.fecha) === mes)) {
    const f = porActividad.get(ses.actividadId) ?? { sesiones: 0, minutos: 0, importe: 0, anuladas: 0, presentes: 0, ausentes: 0 };
    const p = pagoSesion(s, ses);
    if (p.estado === 'anullada') f.anuladas += 1;
    else if (p.estado === 'pagable') { f.sesiones += 1; f.minutos += ses.minutos; f.importe += p.importe ?? 0; }
    for (const a of s.asistencias) if (a.sesionId === ses.id) { if (a.estado === 'PRESENT') f.presentes += 1; else if (a.estado === 'ABSENT') f.ausentes += 1; }
    porActividad.set(ses.actividadId, f);
  }
  const porMonitor = monitoresDelMes(s, mes).map(id => resumenLiquidacion(s, id, mes)).filter(r => r.sesiones || r.ajustes || r.pendientes);
  return { porActividad: [...porActividad].map(([actividadId, v]) => ({ actividadId, ...v })), porMonitor };
}

/* ---------- Exportación CSV ---------- */

/** Celda CSV segura: comillas y protección contra inyección de fórmulas (=, +, -, @, tab). */
export function celdaCsv(v: string | number): string {
  let t = String(v);
  if (/^[=+\-@\t\r]/.test(t) && typeof v === 'string') t = `'${t}`;
  return /[";\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}
/** CSV de cargos a familias: separador «;», CRLF y BOM para que Excel lo abra en UTF-8. */
export function csvCrubaments(s: EstadoDemo, alumnoIds?: string[]): string {
  const filas: (string | number)[][] = [['Alumne', 'Grop', 'Concèpte', 'Periòde', 'Impòrt', 'Pagat', 'Pendent', 'Estat']];
  for (const c of s.conceptos) {
    if (c.anulado || c.temporadaId !== s.temporada.id || (alumnoIds && !alumnoIds.includes(c.alumnoId))) continue;
    const a = alumno(s, c.alumnoId);
    const r = saldoConcepto(s, c);
    filas.push([a?.nombre ?? '—', a?.clase ?? '', c.etiqueta, c.periodo, centimosATexto(c.importe), centimosATexto(r.pagado), centimosATexto(r.pendiente), r.estado]);
  }
  return '﻿' + filas.map(f => f.map(celdaCsv).join(';')).join('\r\n');
}
