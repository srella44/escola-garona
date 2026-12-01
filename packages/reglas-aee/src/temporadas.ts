import { actividad, anotar, bien, fallo, monitor, nombreActividad, nombreMonitor, SOLO_ADMIN } from './base';
import { tarifaDe } from './familias';
import { esFecha, sumarDias } from './formato';
import type { Actor, Asignacion, ConfigTemporada, EstadoAee, Resultado, Tarifa, Temporada } from './tipos';

/*
 * «Nau cors»: preparar la temporada siguiente sin tocar la activa y activarla de una vez.
 * La temporada preparada (en D1: `temporades` en estado Arxivada + `preparacio_temporada` con el
 * plan) tiene fechas DESPUÉS de la activa, así que su calendario (días no lectivos, documento) no
 * afecta a nada de la activa. El plan dice qué actividades siguen (con sus tarifas familiares, que
 * se copian de la temporada actual y se pueden cambiar) y qué asignaciones de monitores continúan.
 * Nada se aplica hasta «Activar»: entonces, en un solo lote, las actividades que no siguen pasan a
 * Inactiva, las asignaciones que no siguen acaban el último día de la temporada que se cierra, se
 * crean las tarifas de la nueva y la nueva pasa a ser la activa.
 */

export interface PlanActividadTemporada {
  actividadId: string;
  mantener: boolean;
  /** Tarifas familiares de la nueva temporada (céntimos; null = sin esa periodicidad). */
  tarifas: { Mensuau: number | null; Annau: number | null };
  /** Asignaciones (ids) que continúan en la nueva temporada. */
  asignaciones: string[];
}
export interface PlanTemporada { config: ConfigTemporada; actividades: PlanActividadTemporada[] }
export interface DatosNuevaTemporada { nombre: string; inicio: string; fin: string }

const fechaReal = (f: string) => esFecha(f) && sumarDias(f, 0) === f;

/** Nombre del curso siguiente («Cors 2026/27» → «Cors 2027/28»). */
export function nombreCursoSiguiente(nombre: string, inicio: string): string {
  const m = /(\d{4})\s*[/-]\s*(\d{2,4})/.exec(nombre);
  const a = m ? Number(m[1]) + 1 : Number(inicio.slice(0, 4)) + 1;
  return `Cors ${a}/${String(a + 1).slice(2)}`;
}

/** Propuesta de fechas: el mismo día de la semana un año después (≈ 364 días). */
export function fechasPropuestas(t: Temporada): { inicio: string; fin: string } {
  return { inicio: sumarDias(t.inicio, 364), fin: sumarDias(t.fin, 364) };
}

export function validarNuevaTemporada(s: EstadoAee, d: DatosNuevaTemporada): string | null {
  const nombre = d.nombre.trim();
  if (nombre.length < 3 || nombre.length > 60) return 'Nòm dera temporada non valid (3–60 caractèrs).';
  if (!fechaReal(d.inicio) || !fechaReal(d.fin)) return 'Dates non valides.';
  if (d.fin <= d.inicio) return 'Era data de fin a d’èster posterior ara d’inici.';
  if (sumarDias(d.inicio, 400) < d.fin) return 'Ua temporada non pòt durar mès d’un an.';
  // Sin solaparse con la activa: así nada de lo que se prepara toca sus sesiones.
  if (d.inicio <= s.temporada.fin) return `Era temporada naua a de començar dempús dera activa (${s.temporada.fin}).`;
  if (nombre === s.temporada.nombre) return 'Era temporada naua a d’auer un aute nòm.';
  return null;
}

/** Asignaciones de una actividad que tiene sentido continuar: las de esta temporada, la última de cada plaza. */
export function candidatasAsignacion(s: EstadoAee, actividadId: string): Asignacion[] {
  const deTemporada = s.asignaciones
    .filter(x => x.actividadId === actividadId && (x.hasta === null || x.hasta >= s.temporada.inicio))
    .sort((a, b) => b.desde.localeCompare(a.desde));
  const porPlaza = new Map<number, Asignacion>();
  for (const x of deTemporada) if (!porPlaza.has(x.plaza)) porPlaza.set(x.plaza, x);
  return [...porPlaza.values()].sort((a, b) => a.plaza - b.plaza);
}

/** Plan inicial: siguen las actividades activas, con las tarifas de ahora y los monitores que no tienen fecha de fin. */
export function planTemporadaInicial(s: EstadoAee): PlanTemporada {
  return {
    config: { ...s.temporada.config, packIncluye: [...s.temporada.config.packIncluye] },
    actividades: s.actividades.filter(a => a.estado !== 'Arxivada').sort((a, b) => a.nombre.localeCompare(b.nombre)).map(a => ({
      actividadId: a.id,
      mantener: a.estado === 'Activa',
      tarifas: { Mensuau: tarifaDe(s, a.id, 'Mensuau'), Annau: tarifaDe(s, a.id, 'Annau') },
      asignaciones: a.estado === 'Activa' ? candidatasAsignacion(s, a.id).filter(x => x.hasta === null && monitor(s, x.monitorId)?.activo).map(x => x.id) : [],
    })),
  };
}

const importeValido = (n: unknown) => n === null || (typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 9_999_999);

export function validarPlanTemporada(s: EstadoAee, p: PlanTemporada): string | null {
  const c = p.config;
  const nums = [c.cuotaSocio, c.precioPack, c.anualEsperado, c.mensualSugerido, c.mensualSugeridoTarde, c.anualSugerido];
  if (nums.some(n => !Number.isInteger(n) || n < 0 || n > 9_999_999)) return 'Impòrts dera configuracion non valids.';
  if (!c.etiquetaPack.trim() || c.etiquetaPack.length > 120) return 'Cau un nòm entath pack.';
  const vistas = new Set<string>();
  for (const a of p.actividades) {
    const act = actividad(s, a.actividadId);
    if (!act || act.estado === 'Arxivada') return `Activitat non valida: ${a.actividadId}.`;
    if (vistas.has(a.actividadId)) return `Activitat repetida: ${act.nombre}.`;
    vistas.add(a.actividadId);
    if (!importeValido(a.tarifas.Mensuau) || !importeValido(a.tarifas.Annau)) return `${act.nombre}: tarifa non valida.`;
    const candidatas = new Set(candidatasAsignacion(s, a.actividadId).map(x => x.id));
    if (a.asignaciones.some(id => !candidatas.has(id))) return `${act.nombre}: assignacion non valida.`;
    if (!a.mantener && a.asignaciones.length) return `${act.nombre}: non contunhe, non pòt auer monitors.`;
  }
  const siguen = new Set(p.actividades.filter(a => a.mantener).map(a => a.actividadId));
  if (!siguen.size) return 'Cau que contunhe aumens ua activitat.';
  if (!c.packIncluye.length || c.packIncluye.some(id => !siguen.has(id))) return 'Eth pack a d’includir activitats que contunhen.';
  return null;
}

export interface ResumenPlanTemporada {
  siguen: string[]; acaban: string[]; tarifas: number; asignacionesSiguen: number; asignacionesNuevas: number; asignacionesAcaban: number; avisos: string[];
}

/** Lo que pasará al activar (para revisarlo antes): cuántas actividades siguen, tarifas, monitores. */
export function resumenPlanTemporada(s: EstadoAee, p: PlanTemporada, nueva: Pick<Temporada, 'inicio'>): ResumenPlanTemporada {
  const siguen = p.actividades.filter(a => a.mantener);
  const avisos: string[] = [];
  for (const a of siguen) {
    const n = nombreActividad(s, a.actividadId);
    if (a.tarifas.Mensuau === null && a.tarifas.Annau === null) avisos.push(`${n}: sense tarifa familhau.`);
    if (!a.asignaciones.length) avisos.push(`${n}: sense monitor.`);
  }
  const ids = new Set(siguen.flatMap(a => a.asignaciones));
  const continuan = s.asignaciones.filter(x => x.hasta === null || x.hasta >= nueva.inicio);
  return {
    siguen: siguen.map(a => a.actividadId),
    acaban: s.actividades.filter(a => a.estado === 'Activa' && !siguen.some(x => x.actividadId === a.id)).map(a => a.id),
    tarifas: siguen.reduce((t, a) => t + (a.tarifas.Mensuau !== null ? 1 : 0) + (a.tarifas.Annau !== null ? 1 : 0), 0),
    asignacionesSiguen: continuan.filter(x => ids.has(x.id)).length,
    asignacionesNuevas: s.asignaciones.filter(x => ids.has(x.id) && x.hasta !== null && x.hasta < nueva.inicio).length,
    asignacionesAcaban: continuan.filter(x => !ids.has(x.id)).length,
    avisos,
  };
}

/**
 * Activa la temporada preparada con su plan. Devuelve el estado con la temporada nueva como
 * activa (y su configuración), las actividades y asignaciones ajustadas y las tarifas nuevas.
 * Lo económico de la temporada que se cierra (inscripciones, cargos, pagos) no se toca: queda
 * con su temporada.
 */
export function activarTemporadaPreparada(s: EstadoAee, nueva: Temporada, p: PlanTemporada, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (nueva.id === s.temporada.id) return fallo('Aguesta temporada ja ei era activa.');
  const e = validarNuevaTemporada(s, nueva) ?? validarPlanTemporada(s, p);
  if (e) return fallo(e);
  const vieja = s.temporada;
  const plan = new Map(p.actividades.map(a => [a.actividadId, a]));
  const siguenAsig = new Set(p.actividades.filter(a => a.mantener).flatMap(a => a.asignaciones));
  const actividades = s.actividades.map(a => {
    const x = plan.get(a.id);
    if (x?.mantener) {
      const fueraDeFechas = !!a.fin && a.fin < nueva.inicio;
      return { ...a, estado: 'Activa' as const, inicio: fueraDeFechas ? null : a.inicio, fin: fueraDeFechas ? null : a.fin };
    }
    return a.estado === 'Activa' ? { ...a, estado: 'Inactiva' as const } : a;
  });
  // Asignaciones que llegarían a la nueva temporada sin estar en el plan: acaban con la vieja (o desaparecen si aún no habían empezado).
  const asignaciones: Asignacion[] = [];
  let acaban = 0;
  for (const x of s.asignaciones) {
    const llega = x.hasta === null || x.hasta >= nueva.inicio;
    if (!llega || siguenAsig.has(x.id)) { asignaciones.push(x); continue; }
    acaban += 1;
    if (x.desde <= vieja.fin) asignaciones.push({ ...x, hasta: vieja.fin });
  }
  // Las del plan que ya habían acabado vuelven desde el inicio de la nueva (misma plaza y monitor).
  // Las nuevas, al final: en D1 se insertan después de cerrar las que acaban (sin solapes intermedios).
  let nuevas = 0;
  const avisos: string[] = [];
  for (const x of s.asignaciones.filter(y => siguenAsig.has(y.id) && y.hasta !== null && y.hasta < nueva.inicio)) {
    const m = monitor(s, x.monitorId);
    const choca = asignaciones.some(y => y.actividadId === x.actividadId && (y.plaza === x.plaza || y.monitorId === x.monitorId) && (y.hasta === null || y.hasta >= nueva.inicio));
    if (!m?.activo || choca) { avisos.push(`${nombreActividad(s, x.actividadId)}: ${nombreMonitor(s, x.monitorId)} non s’a podut tornar a assignar.`); continue; }
    asignaciones.push({ id: s.generarId ? s.generarId('as') : `as-${x.id}-${nueva.id}`, actividadId: x.actividadId, monitorId: x.monitorId, plaza: x.plaza, desde: nueva.inicio, hasta: null });
    nuevas += 1;
  }
  const tarifas: Tarifa[] = [...s.tarifas.filter(t => t.temporadaId !== nueva.id)];
  for (const a of p.actividades.filter(x => x.mantener)) {
    for (const f of ['Mensuau', 'Annau'] as const) {
      const importe = a.tarifas[f];
      if (importe !== null) tarifas.push({ clave: `${nueva.id}|${a.actividadId}|${f}`, temporadaId: nueva.id, actividadId: a.actividadId, frecuencia: f, importe });
    }
  }
  const temporada: Temporada = { ...nueva, nombre: nueva.nombre.trim(), config: { ...p.config, packIncluye: [...p.config.packIncluye] } };
  const siguen = p.actividades.filter(a => a.mantener).length;
  const detalle = `${temporada.nombre} (abans: ${vieja.nombre}) · ${siguen} activitat(s) · ${tarifas.length - s.tarifas.filter(t => t.temporadaId !== nueva.id).length} tarifa(s) · `
    + `${siguenAsig.size} assignacion(s) que contunhen (${nuevas} naua(s)) · ${acaban} acabada(s)`;
  return bien(anotar({ ...s, temporada, actividades, asignaciones, tarifas }, actor.nombre, 'Temporada activada', detalle),
    [`${temporada.nombre} ei era temporada activa.`, ...avisos].join(' '));
}

/** Lo que se conserva al descartar una temporada preparada (lo dice la hoja antes de confirmar). */
export interface ConservaDescarte { nonLectius: number; documento: string | null }

/**
 * «Descartar» la temporada preparada en «Nau cors» (antes de activarla): se tira el plan y la
 * temporada deja de existir para la app (en D1 queda marcada como descartada: los documentos nunca
 * se borran). La temporada activa no cambia en nada. Los días no lectivos marcados en sus fechas
 * (posteriores a la activa) se conservan: sirven si se vuelve a preparar.
 */
export function descartarTemporadaPreparada(s: EstadoAee, preparada: Pick<Temporada, 'id' | 'nombre' | 'inicio' | 'fin'>, actor: Actor, conserva: ConservaDescarte): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (preparada.id === s.temporada.id) return fallo('Era temporada activa non se pòt descartar.');
  if (preparada.inicio <= s.temporada.fin) return fallo('Sonque se pòt descartar ua temporada preparada (dempús dera activa).');
  const extra = [
    conserva.nonLectius ? `${conserva.nonLectius} dia(s) non lectiu(s) conservat(s)` : '',
    conserva.documento ? `calendari «${conserva.documento}» conservat` : '',
  ].filter(Boolean).join(' · ');
  return bien(anotar(s, actor.nombre, 'Temporada preparada descartada', `${preparada.nombre} · ${preparada.inicio}→${preparada.fin}${extra ? ` · ${extra}` : ''} (activa: ${s.temporada.nombre})`),
    `${preparada.nombre} descartada. Era temporada activa non a cambiat.`);
}
