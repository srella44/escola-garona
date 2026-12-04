import { alumno, anotar, bien, fallo, nombreActividad, SOLO_ADMIN } from './base';
import { euros } from './formato';
import { pagadoConcepto, tarifaDe } from './familias';
import { PACK_ID, SOCIO_ID } from './textos';
import type { Actor, Concepto, EstadoAee, Resultado } from './tipos';

/*
 * «Aplicar eth prètz nau as inscripcions existentes»: el importe de una inscripción y sus cargos se
 * fijan al crearla; cuando la administración cambia después una tarifa familiar (o el precio del
 * pack, o la cuota de socio), esto lleva el precio nuevo a lo ya creado, con una previsión antes.
 *
 * Solo se tocan los cargos que siguen el precio estándar y nadie ha tocado: vivos, sin pagos (vivos),
 * no saldados, no exentos y con `importe === original`. Pasan a `original = importe = precio nuevo`,
 * como si la inscripción se hubiera creado hoy. Los demás se enseñan como excluidos (con el motivo)
 * para arreglarlos uno a uno. Se compara con el precio NUEVO, no con el anterior: aplicarlo dos veces
 * no cambia nada (idempotente) y sirve también para tarifas cambiadas antes de existir esta función.
 */

/** Qué precio se aplica: una tarifa familiar (actividad + periodicidad), el pack o la cuota de socio. */
export type ObjetivoPrecio =
  | { tipo: 'tarifa'; actividadId: string; frecuencia: 'Mensuau' | 'Annau' }
  | { tipo: 'pack' }
  | { tipo: 'quota' };

export type MotivoExclusion = 'pagat' | 'parciau' | 'saldat' | 'exempt' | 'adaptat';
export const MOTIVO_EXCLUSION_TXT: Record<MotivoExclusion, string> = {
  pagat: 'Ja pagat', parciau: 'Pagament parciau', saldat: 'Saldat', exempt: 'Exempt', adaptat: 'Tarifa adaptada a man',
};

export interface CargoNuevoPrecio { conceptoId: string; alumnoId: string; alumno: string; etiqueta: string; antes: number; despues: number }
export interface ExclusionNuevoPrecio { conceptoId: string; alumnoId: string; alumno: string; etiqueta: string; importe: number; pagado: number; motivo: MotivoExclusion }
export interface PlanNuevoPrecio {
  objetivo: ObjetivoPrecio;
  /** «Escacs · per cors», «Pack…», «Quòta de sòci». */
  nombre: string;
  precio: number;
  /** Inscripciones (o socios) con algún cargo que cambia. */
  inscripciones: number;
  cargos: CargoNuevoPrecio[];
  /** Suma de (después − antes) de los cargos que cambian (céntimos, con signo). */
  diferencia: number;
  excluidos: ExclusionNuevoPrecio[];
  /** Cargos que ya tienen el precio nuevo. */
  alDia: number;
}

export const claveObjetivo = (o: ObjetivoPrecio) => (o.tipo === 'tarifa' ? `${o.actividadId}|${o.frecuencia}` : o.tipo);

export function nombreObjetivo(s: EstadoAee, o: ObjetivoPrecio): string {
  if (o.tipo === 'quota') return nombreActividad(s, SOCIO_ID);
  if (o.tipo === 'pack') return nombreActividad(s, PACK_ID);
  return `${nombreActividad(s, o.actividadId)} · ${o.frecuencia === 'Mensuau' ? 'per mes' : 'per cors'}`;
}

/** Precio vigente del objetivo en la temporada; null si esa tarifa ya no existe. */
export function precioObjetivo(s: EstadoAee, o: ObjetivoPrecio): number | null {
  if (o.tipo === 'quota') return s.temporada.config.cuotaSocio;
  if (o.tipo === 'pack') return s.temporada.config.precioPack;
  return tarifaDe(s, o.actividadId, o.frecuencia);
}

/** Todos los objetivos de la temporada: cada tarifa familiar, el pack y la cuota. */
export function objetivosTemporada(s: EstadoAee): ObjetivoPrecio[] {
  const tarifas = s.tarifas
    .filter(t => t.temporadaId === s.temporada.id && t.frecuencia !== 'Pack')
    .map(t => ({ tipo: 'tarifa' as const, actividadId: t.actividadId, frecuencia: t.frecuencia as 'Mensuau' | 'Annau' }));
  return [...tarifas, { tipo: 'pack' }, { tipo: 'quota' }];
}

const neto = (c: Concepto) => (c.exento ? 0 : c.importe);

/** Grupos (inscripción o socio) del objetivo con sus cargos vivos. */
function gruposDe(s: EstadoAee, o: ObjetivoPrecio): { id: string; conceptos: Concepto[] }[] {
  const t = s.temporada.id;
  if (o.tipo === 'quota') {
    return s.socios
      .filter(x => x.temporadaId === t && x.socio)
      .map(x => ({ id: x.clave, conceptos: s.conceptos.filter(c => c.clave === x.clave && c.actividadId === SOCIO_ID && !c.anulado) }));
  }
  const actividadId = o.tipo === 'pack' ? PACK_ID : o.actividadId;
  const frecuencia = o.tipo === 'pack' ? 'Pack' : o.frecuencia;
  return s.inscripciones
    .filter(i => i.temporadaId === t && i.estado === 'Actiu' && i.actividadId === actividadId && i.frecuencia === frecuencia)
    .map(i => ({ id: i.id, conceptos: s.conceptos.filter(c => c.inscripcionId === i.id && c.temporadaId === t && !c.anulado) }));
}

function planDe(s: EstadoAee, o: ObjetivoPrecio): PlanNuevoPrecio | string {
  const precio = precioObjetivo(s, o);
  const nombre = nombreObjetivo(s, o);
  if (o.tipo === 'tarifa' && !s.actividades.some(a => a.id === o.actividadId)) return 'Activitat non trobada.';
  if (precio === null) return `${nombre}: tarifa non configurada.`;
  const plan: PlanNuevoPrecio = { objetivo: o, nombre, precio, inscripciones: 0, cargos: [], diferencia: 0, excluidos: [], alDia: 0 };
  for (const g of gruposDe(s, o)) {
    let cambia = false;
    for (const c of g.conceptos) {
      const al = alumno(s, c.alumnoId)?.nombre ?? '—';
      if (!c.exento && c.importe === precio) { plan.alDia += 1; continue; }
      const pagado = pagadoConcepto(s, c.id);
      const motivo: MotivoExclusion | null = c.exento ? 'exempt' : pagado > 0 ? (pagado >= c.importe ? 'pagat' : 'parciau')
        : c.saldat ? 'saldat' : c.importe !== c.original ? 'adaptat' : null;
      if (motivo) {
        plan.excluidos.push({ conceptoId: c.id, alumnoId: c.alumnoId, alumno: al, etiqueta: c.etiqueta, importe: neto(c), pagado, motivo });
        continue;
      }
      cambia = true;
      plan.cargos.push({ conceptoId: c.id, alumnoId: c.alumnoId, alumno: al, etiqueta: c.etiqueta, antes: c.importe, despues: precio });
      plan.diferencia += precio - c.importe;
    }
    if (cambia) plan.inscripciones += 1;
  }
  const orden = (a: { alumno: string; etiqueta: string }, b: { alumno: string; etiqueta: string }) => a.alumno.localeCompare(b.alumno) || a.etiqueta.localeCompare(b.etiqueta);
  plan.cargos.sort(orden);
  plan.excluidos.sort(orden);
  return plan;
}

function validarObjetivos(objetivos: ObjetivoPrecio[]): string | null {
  if (!objetivos.length) return 'Cap prètz entà aplicar.';
  const vistos = new Set<string>();
  for (const o of objetivos) {
    const k = claveObjetivo(o);
    if (vistos.has(k)) return 'Prètz repetit.';
    vistos.add(k);
  }
  return null;
}

/** Qué cambiaría (sin guardar): la interfaz lo enseña antes de «Aplicar». */
export function preverNuevoPrecio(s: EstadoAee, objetivos: ObjetivoPrecio[]): { ok: true; planes: PlanNuevoPrecio[] } | { ok: false; mensaje: string } {
  const e = validarObjetivos(objetivos);
  if (e) return { ok: false, mensaje: e };
  const planes: PlanNuevoPrecio[] = [];
  for (const o of objetivos) {
    const p = planDe(s, o);
    if (typeof p === 'string') return { ok: false, mensaje: p };
    planes.push(p);
  }
  return { ok: true, planes };
}

const conSigno = (c: number) => (c > 0 ? `+${euros(c)}` : euros(c));

/**
 * Aplica el precio nuevo a los cargos de la previsión, todo de una vez: cada cargo pasa a
 * `original = importe = precio`; la inscripción (o el socio) también, si tenía el precio estándar
 * anterior y no está exenta. Una entrada de registro por objetivo que cambia.
 */
export function aplicarNuevoPrecio(s: EstadoAee, objetivos: ObjetivoPrecio[], actor: Actor): Resultado & { planes?: PlanNuevoPrecio[] } {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const r = preverNuevoPrecio(s, objetivos);
  if (!r.ok) return r;
  const nuevos = new Map<string, number>();
  for (const p of r.planes) for (const c of p.cargos) nuevos.set(c.conceptoId, p.precio);
  if (!nuevos.size) return { ...bien(s, 'Sense cambis: cap crubament entà actualizar.'), planes: r.planes };

  const anteriores = new Map(s.conceptos.filter(c => nuevos.has(c.id)).map(c => [c.id, c]));
  const conceptos = s.conceptos.map(c => (nuevos.has(c.id) ? { ...c, original: nuevos.get(c.id)!, importe: nuevos.get(c.id)! } : c));
  // Inscripciones y socios: el precio nuevo si estaban al precio estándar que tenían sus cargos actualizados.
  const porInscripcion = new Map<string, { antes: number; despues: number }>();
  const porSocio = new Map<string, { antes: number; despues: number }>();
  for (const [id, despues] of nuevos) {
    const c = anteriores.get(id)!;
    if (c.inscripcionId) porInscripcion.set(c.inscripcionId, { antes: c.importe, despues });
    else porSocio.set(c.clave, { antes: c.importe, despues });
  }
  const inscripciones = s.inscripciones.map(i => {
    const x = porInscripcion.get(i.id);
    return x && !i.exento && i.importe === x.antes ? { ...i, importe: x.despues } : i;
  });
  const socios = s.socios.map(so => {
    const x = porSocio.get(so.clave);
    return x && !so.exento && so.importe === x.antes ? { ...so, importe: x.despues } : so;
  });

  let estado: EstadoAee = { ...s, conceptos, inscripciones, socios };
  let cargos = 0;
  for (const p of r.planes) {
    if (!p.cargos.length) continue;
    cargos += p.cargos.length;
    estado = anotar(estado, actor.nombre, 'Prètz nau aplicat',
      `${p.nombre} · ${euros(p.precio)} · ${p.inscripciones} inscripcion(s), ${p.cargos.length} crubament(s) · diferéncia ${conSigno(p.diferencia)}${p.excluidos.length ? ` · ${p.excluidos.length} exclús(i)` : ''}`);
  }
  const excluidos = r.planes.reduce((t, p) => t + p.excluidos.length, 0);
  return {
    ...bien(estado, `Prètz nau aplicat a ${cargos} crubament(s).${excluidos ? ` ${excluidos} exclús(i): revisa-les un per un.` : ''}`),
    planes: r.planes,
  };
}
