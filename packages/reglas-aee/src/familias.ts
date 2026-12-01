import { actividad, alumno, anotar, bien, fallo, nombreActividad, sig, SOLO_ADMIN } from './base';
import { esFecha, euros, mesDe, mesesEntre, mesTxt, minF } from './formato';
import { PACK_ID, SOCIO_ID } from './textos';
import type { Actor, Ahora, Cobro, Concepto, ConfigTemporada, EstadoAee, Frecuencia, Inscripcion, Metodo, Resultado } from './tipos';

/* ---------- Tarifas familiares y configuración por temporada ---------- */

export function tarifaDe(s: EstadoAee, actividadId: string, frecuencia: Frecuencia): number | null {
  if (actividadId === PACK_ID) return frecuencia === 'Pack' ? s.temporada.config.precioPack : null;
  return s.tarifas.find(t => t.temporadaId === s.temporada.id && t.actividadId === actividadId && t.frecuencia === frecuencia)?.importe ?? null;
}
export function frecuenciasDisponibles(s: EstadoAee, actividadId: string): Frecuencia[] {
  if (actividadId === PACK_ID) return ['Pack'];
  return (['Mensuau', 'Annau'] as Frecuencia[]).filter(f => tarifaDe(s, actividadId, f) !== null);
}
export function guardarTarifa(s: EstadoAee, actividadId: string, frecuencia: 'Mensuau' | 'Annau', importe: number | null, actor: Actor): Resultado {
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
export function guardarConfigTemporada(s: EstadoAee, c: ConfigTemporada, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const nums = [c.cuotaSocio, c.precioPack, c.anualEsperado, c.mensualSugerido, c.mensualSugeridoTarde, c.anualSugerido];
  if (nums.some(n => !Number.isInteger(n) || n < 0)) return fallo('Impòrts non valids.');
  if (!c.packIncluye.length || c.packIncluye.some(id => !actividad(s, id))) return fallo('Eth pack a d’includir activitats qu’existissen.');
  return bien(anotar({ ...s, temporada: { ...s.temporada, config: c } }, actor.nombre, 'Configuracion dera temporada',
    `${s.temporada.nombre} · quòta ${euros(c.cuotaSocio)} · pack ${euros(c.precioPack)}`));
}
/** «Revisar tarifes» con las reglas de la temporada, sin precios fijos en el código. */
export function revisarTarifas(s: EstadoAee): string[] {
  const c = s.temporada.config;
  const problemas: string[] = [];
  for (const a of s.actividades.filter(x => x.estado === 'Activa')) {
    if (tarifaDe(s, a.id, 'Mensuau') === null) problemas.push(`${a.nombre}: manque era tarifa mensuau.`);
    const anual = tarifaDe(s, a.id, 'Annau');
    if (a.franja !== 'Tarde') {
      if (anual === null) problemas.push(`${a.nombre}: manque era tarifa per cors.`);
      else if (anual !== c.anualEsperado) problemas.push(`${a.nombre}: tarifa per cors ${euros(anual)} (era temporada preve ${euros(c.anualEsperado)}).`);
    }
  }
  for (const id of c.packIncluye) {
    const a = actividad(s, id);
    if (!a || a.estado !== 'Activa') problemas.push(`Pack: includís ua activitat non activa (${a?.nombre ?? id}).`);
  }
  return problemas;
}

/* ---------- Inscripciones y cargos ---------- */

export function planCargos(inicio: string, fin: string, frecuencia: Frecuencia): string[] {
  return frecuencia === 'Mensuau' ? mesesEntre(inicio, fin) : ['annual'];
}
export const claveConcepto = (temporadaId: string, alumnoId: string, actividadId: string, inscripcionId: string, periodo: string) =>
  `${temporadaId}|${alumnoId}|${actividadId}|${inscripcionId}|${periodo}`;

export function pagadoConcepto(s: EstadoAee, conceptoId: string) {
  return s.cobros.filter(c => c.conceptoId === conceptoId && !c.anulado).reduce((t, c) => t + c.importe, 0);
}
export type EstadoCobro = 'Exempt' | 'Pagat' | 'Saldat' | 'Pagament parciau' | 'Pendent' | 'Anullat';
export function saldoConcepto(s: EstadoAee, c: Concepto) {
  const pagado = pagadoConcepto(s, c.id);
  const esperado = c.anulado || c.exento ? 0 : c.importe;
  const pendiente = c.anulado || c.exento || c.saldat ? 0 : Math.max(0, esperado - pagado);
  // «Saldat»: la administración lo da por cerrado sin cobrar todo (con motivo); los pagos que haya se conservan.
  const estado: EstadoCobro = c.anulado ? 'Anullat' : c.exento ? 'Exempt' : c.saldat && pagado < esperado ? 'Saldat'
    : pendiente === 0 ? 'Pagat' : pagado > 0 ? 'Pagament parciau' : 'Pendent';
  return { pagado, esperado, pendiente, estado };
}

/**
 * «Deishar saldat»: un cargo con algo pendiente se da por cerrado (deja de contar como deuda) con
 * un motivo; los pagos NUNCA se borran ni se tocan. Reversible («Tornar a dubrir»), también con
 * motivo. Las dos cosas quedan en el registro.
 */
export function saldarConcepto(s: EstadoAee, conceptoId: string, saldar: boolean, motivo: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const c = s.conceptos.find(x => x.id === conceptoId);
  if (!c || c.anulado) return fallo('Crubament non valid o anullat.');
  const m = motivo.trim().replace(/\s+/g, ' ');
  if (m.length < 3) return fallo(saldar ? 'Cau indicar eth motiu entà deishar-lo saldat.' : 'Cau indicar eth motiu entà tornar-lo a dubrir.');
  if (m.length > 300) return fallo('Motiu massa long (màxim 300 caractèrs).');
  const pagado = pagadoConcepto(s, c.id);
  const al = alumno(s, c.alumnoId)?.nombre ?? '';
  if (saldar) {
    if (c.saldat) return fallo('Aguest crubament ja ei saldat.');
    if (c.exento) return fallo('Eth crubament ei exempt: non i a arren per saldar.');
    const pendiente = Math.max(0, c.importe - pagado);
    if (!pendiente) return fallo('Aguest crubament ja ei pagat.');
    return bien(anotar({ ...s, conceptos: s.conceptos.map(x => (x.id === c.id ? { ...x, saldat: true, motivoSaldat: m } : x)) }, actor.nombre, 'Crubament saldat',
      `${al} · ${c.etiqueta} · pagat ${euros(pagado)} de ${euros(c.importe)} · se dèishe de crubar ${euros(pendiente)} · motiu: ${m}`),
    `Saldat: se dèishen de crubar ${euros(pendiente)}. Es pagaments se consèrven.`);
  }
  if (!c.saldat) return fallo('Aguest crubament non ei saldat.');
  return bien(anotar({ ...s, conceptos: s.conceptos.map(x => (x.id === c.id ? { ...x, saldat: false, motivoSaldat: '' } : x)) }, actor.nombre, 'Crubament tornat a dubrir',
    `${al} · ${c.etiqueta} · torne a auer un deute de ${euros(Math.max(0, c.importe - pagado))} · motiu: ${m}`), 'Crubament tornat a dubrir.');
}

/* ---------- Tarifas de la temporada en un solo guardado ---------- */

/** Cambio de una tarifa familiar (null = quitar esa periodicidad). */
export interface CambioTarifa { actividadId: string; frecuencia: 'Mensuau' | 'Annau'; importe: number | null }
export interface ConflictoPack { alumnoId: string; alumno: string; actividadId: string; actividad: string }

/**
 * Alumnado con el pack activo Y una inscripción individual activa (fechas solapadas) en una
 * actividad que pasaría a estar en el pack: pagaría dos veces la misma clase. Solo se miran las
 * actividades que se AÑADEN al pack (las que ya estaban las controla la inscripción).
 */
export function conflictosPack(s: EstadoAee, packIncluye: string[]): ConflictoPack[] {
  const antes = new Set(s.temporada.config.packIncluye);
  const nuevas = packIncluye.filter(id => !antes.has(id));
  if (!nuevas.length) return [];
  const t = s.temporada.id;
  const packs = s.inscripciones.filter(i => i.temporadaId === t && i.actividadId === PACK_ID && i.estado === 'Actiu');
  const out: ConflictoPack[] = [];
  for (const i of s.inscripciones) {
    if (i.temporadaId !== t || i.estado !== 'Actiu' || !nuevas.includes(i.actividadId)) continue;
    if (packs.some(p => p.alumnoId === i.alumnoId && p.inicio <= i.fin && i.inicio <= p.fin)) {
      out.push({ alumnoId: i.alumnoId, alumno: alumno(s, i.alumnoId)?.nombre ?? i.alumnoId, actividadId: i.actividadId, actividad: nombreActividad(s, i.actividadId) });
    }
  }
  return out.sort((a, b) => a.alumno.localeCompare(b.alumno));
}

/**
 * Hoja «Tarifes dera temporada» con UN solo guardado: configuración (cuota, pack con su precio,
 * nombre y actividades incluidas, precio por curso esperado) y las tarifas familiares que cambian,
 * todo o nada. Añadir al pack una actividad en la que alguien con el pack ya está inscrito aparte
 * se rechaza (diciendo quién). Una entrada de registro por cambio.
 */
export function guardarTarifasTemporada(s: EstadoAee, config: ConfigTemporada, cambios: CambioTarifa[], actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const c = { ...config, etiquetaPack: config.etiquetaPack.trim(), packIncluye: [...new Set(config.packIncluye)] };
  if (!c.etiquetaPack || c.etiquetaPack.length > 120) return fallo('Cau un nòm entath pack (màxim 120 caractèrs).');
  if (c.packIncluye.some(id => actividad(s, id)?.estado === 'Arxivada')) return fallo('Eth pack non pòt includir activitats archivades.');
  const conflictos = conflictosPack(s, c.packIncluye);
  if (conflictos.length) {
    const quien = conflictos.slice(0, 3).map(x => `${x.alumno} (${x.actividad})`).join(', ');
    return fallo(`I a alumnes damb eth pack e ua inscripcion a part en ua activitat que vòs apondre ath pack: ${quien}${conflictos.length > 3 ? ` e ${conflictos.length - 3} mès` : ''}. Da de baisha aquera inscripcion abans.`);
  }
  const vistos = new Set<string>();
  let estado = s;
  const igualConfig = JSON.stringify(c) === JSON.stringify(s.temporada.config);
  if (!igualConfig) {
    const r = guardarConfigTemporada(estado, c, actor);
    if (!r.ok) return r;
    estado = r.estado;
  }
  let n = 0;
  for (const x of cambios) {
    const k = `${x.actividadId}|${x.frecuencia}`;
    if (vistos.has(k)) return fallo('Tarifa repetida.');
    vistos.add(k);
    if (!actividad(s, x.actividadId)) return fallo('Activitat non trobada.');
    if (x.importe !== null && (!Number.isInteger(x.importe) || x.importe <= 0 || x.importe > 9_999_999)) return fallo(`${nombreActividad(s, x.actividadId)}: impòrt non valid.`);
    if (tarifaDe(estado, x.actividadId, x.frecuencia) === x.importe) continue;
    const r = guardarTarifa(estado, x.actividadId, x.frecuencia, x.importe, actor);
    if (!r.ok) return r;
    estado = r.estado;
    n += 1;
  }
  if (igualConfig && !n) return bien(s, 'Sense cambis.');
  return bien(estado, `Tarifes sauvades${n ? ` (${n} tarifa${n === 1 ? '' : 's'})` : ''}. S’apliquen as inscripcions naues.`);
}

/** Crea o actualiza un cargo por clave (deduplicación). Nunca cambia el importe de un cargo con pagos. */
function upsertConcepto(s: EstadoAee, c: Omit<Concepto, 'id'>): { estado: EstadoAee } | { error: string } {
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
export function inscribir(s: EstadoAee, d: DatosInscripcion, actor: Actor): Resultado {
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
  if (!esFecha(d.inicio) || !esFecha(fin) || d.inicio < t.inicio || fin > t.fin) return fallo('Es dates an d’èster dins dera temporada.');
  if (fin < d.inicio) return fallo('Era baisha a d’èster posterior ara alta.');
  const solapa = (x: Inscripcion) => x.inicio <= fin && d.inicio <= x.fin;
  if (s.inscripciones.some(x => x.alumnoId === al.id && x.actividadId === d.actividadId && x.temporadaId === t.id && solapa(x))) {
    return fallo('Ja i a ua inscripcion d’aguest alumne ena activitat en aqueres dates.');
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
  let estado: EstadoAee = { ...s1, inscripciones: [...s1.inscripciones, ins] };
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

export function baixaInscripcion(s: EstadoAee, id: string, fecha: string, motivo: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const ins = s.inscripciones.find(x => x.id === id);
  if (!ins) return fallo('Inscripcion non trobada.');
  if (ins.estado === 'Baixa') return fallo('Ja ei de baisha.');
  if (!esFecha(fecha) || fecha < ins.inicio || fecha > ins.fin) return fallo('Era data de baisha a d’èster entre era alta e era fin dera inscripcion.');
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
    `${anulados} crubament(s) mensuau(s) anullat(s).`,
    pagadosPosteriores ? `Atencion: ${pagadosPosteriores} mes(i) posteriors ja pagadi (revisa se cau tornar es impòrts).` : '',
    anual ? 'Eth crubament per cors non se tòque: revisa-lo se cau.' : '',
  ].filter(Boolean).join(' ');
  return bien(anotar({ ...s, conceptos, inscripciones: s.inscripciones.map(x => (x.id === id ? { ...x, estado: 'Baixa' as const, fin: fecha } : x)) },
    actor.nombre, 'Baisha d’inscripcion', `${alumno(s, ins.alumnoId)?.nombre} · ${nombreActividad(s, ins.actividadId)} · ${fecha} · ${motivo.trim()}`), avisos);
}

export function eliminarInscripcion(s: EstadoAee, id: string, actor: Actor): Resultado {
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
export function cambiarSocio(s: EstadoAee, alumnoId: string, socio: boolean, op: { importe?: number; exento?: boolean; motivo?: string }, actor: Actor): Resultado {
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
    clave, temporadaId: t.id, alumnoId, actividadId: SOCIO_ID, inscripcionId: null, periodo: 'annual', etiqueta: `Quòta de sòci · ${t.nombre}`,
    original: cuota, importe, exento, saldat: false, anulado: false, motivo,
  });
  if ('error' in r) return fallo(r.error);
  return bien(anotar(r.estado, actor.nombre, 'Alta de sòci', `${al.nombre} · ${exento ? 'exempt' : euros(importe)}`));
}

export interface DatosCobro { requestId: string; conceptoId: string; importe: number; fecha: string; metodo: Metodo }
/** Pago idempotente por requestId (doble clic o reintento no duplican). */
export function registrarCobro(s: EstadoAee, d: DatosCobro, actor: Actor): Resultado {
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
export function anularCobro(s: EstadoAee, cobroId: string, motivo: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const c = s.cobros.find(x => x.id === cobroId);
  if (!c || c.anulado) return fallo('Pagament non valid.');
  if (!motivo.trim()) return fallo('Cau indicar eth motiu dera anullacion.');
  return bien(anotar({
    ...s, cobros: s.cobros.map(x => (x.id === cobroId ? { ...x, anulado: true, motivo: motivo.trim() } : x)),
    conceptos: s.conceptos.map(x => (x.id === c.conceptoId ? { ...x, saldat: false, motivoSaldat: '' } : x)),
  }, actor.nombre, 'Pagament anullat', `${alumno(s, c.alumnoId)?.nombre} · ${euros(c.importe)} · ${motivo.trim()}`));
}
/** Tarifa adaptada o exención de un cargo concreto. */
export function ajustarConcepto(s: EstadoAee, conceptoId: string, d: { importe: number; exento: boolean }, motivo: string, actor: Actor): Resultado {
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
export function anularConcepto(s: EstadoAee, conceptoId: string, motivo: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const c = s.conceptos.find(x => x.id === conceptoId);
  if (!c || c.anulado) return fallo('Crubament non valid.');
  if (pagadoConcepto(s, c.id) > 0) return fallo('Eth crubament a pagaments: anulla-les abans.');
  if (!motivo.trim()) return fallo('Cau indicar eth motiu.');
  return bien(anotar({ ...s, conceptos: s.conceptos.map(x => (x.id === c.id ? { ...x, anulado: true, motivo: motivo.trim() } : x)) },
    actor.nombre, 'Crubament anullat', `${alumno(s, c.alumnoId)?.nombre} · ${c.etiqueta}`));
}

export function resumenCobros(s: EstadoAee, alumnoId?: string) {
  let previsto = 0; let cobrado = 0; let pendiente = 0;
  for (const c of s.conceptos) {
    if (c.temporadaId !== s.temporada.id || (alumnoId && c.alumnoId !== alumnoId)) continue;
    const r = saldoConcepto(s, c);
    previsto += r.esperado; pendiente += r.pendiente;
    if (!c.anulado) cobrado += r.pagado;
  }
  return { previsto, cobrado, pendiente };
}
export function estadoPagoAlumno(s: EstadoAee, alumnoId: string): EstadoCobro | null {
  const cs = s.conceptos.filter(c => c.alumnoId === alumnoId && !c.anulado && c.temporadaId === s.temporada.id);
  if (!cs.length) return null;
  const est = cs.map(c => saldoConcepto(s, c));
  if (est.every(e => e.estado === 'Exempt')) return 'Exempt';
  if (est.every(e => e.pendiente === 0)) return 'Pagat';
  return est.some(e => e.pagado > 0) ? 'Pagament parciau' : 'Pendent';
}
export const esSocio = (s: EstadoAee, alumnoId: string) => s.socios.some(x => x.alumnoId === alumnoId && x.temporadaId === s.temporada.id && x.socio);

/* ---------- Modificar una inscripción ---------- */

export interface DatosEdicionInscripcion { inicio: string; fin: string; frecuencia: Frecuencia; importe?: number; exento: boolean; motivo: string }
/** Un cargo afectado por la modificación (importes en céntimos; null = no existe). */
export interface CambioCargo { conceptoId: string | null; periodo: string; etiqueta: string; antes: number | null; despues: number | null; pagado: number }
export interface PlanEdicionInscripcion {
  crear: CambioCargo[];
  actualizar: CambioCargo[];
  anular: CambioCargo[];
  /** Con pagos: nunca se tocan (se avisa si ya no cuadran con la inscripción nueva). */
  pagadosIntactos: CambioCargo[];
  /** Meses ya pasados sin pagar: conservan su importe (solo cambian los del mes actual en adelante). */
  pasadosIntactos: CambioCargo[];
  sinCambio: number;
  avisos: string[];
}

const etiquetaCargo = (nombre: string, periodo: string) => (periodo === 'annual' ? `${nombre} · cors` : `${nombre} · ${mesTxt(periodo)}`);
const importeNeto = (c: Pick<Concepto, 'importe' | 'exento'>) => (c.exento ? 0 : c.importe);

function calcularEdicion(s: EstadoAee, id: string, d: DatosEdicionInscripcion, mesHoy: string):
{ ok: false; mensaje: string } | { ok: true; estado: EstadoAee; plan: PlanEdicionInscripcion; cambiosIns: string[] } {
  const t = s.temporada;
  const ins = s.inscripciones.find(x => x.id === id);
  if (!ins || ins.temporadaId !== t.id) return { ok: false, mensaje: 'Inscripcion non trobada.' };
  if (ins.estado !== 'Actiu') return { ok: false, mensaje: 'Sonque se pòden modificar inscripcions actives.' };
  const esPack = ins.actividadId === PACK_ID;
  const a = esPack ? null : actividad(s, ins.actividadId);
  const propios = s.conceptos.filter(c => c.inscripcionId === id);
  const disponibles = frecuenciasDisponibles(s, ins.actividadId);
  if (!disponibles.includes(d.frecuencia) && d.frecuencia !== ins.frecuencia) return { ok: false, mensaje: 'Tarifa non configurada entad aguesta activitat e periodicitat.' };
  // Si la tarifa de la temporada desapareció, la de la propia inscripción sigue valiendo para su periodicidad.
  const estandar = tarifaDe(s, ins.actividadId, d.frecuencia) ?? (d.frecuencia === ins.frecuencia ? propios.find(c => !c.anulado)?.original ?? ins.importe : null);
  if (estandar === null) return { ok: false, mensaje: 'Tarifa non configurada entad aguesta activitat e periodicitat.' };
  const importe = d.exento ? 0 : d.importe ?? estandar;
  const motivo = d.motivo.trim();
  if (!Number.isInteger(importe) || importe < 0 || importe > 9_999_999) return { ok: false, mensaje: 'Impòrt non valid.' };
  if ((d.exento || importe !== estandar) && !motivo) return { ok: false, mensaje: 'Cau un motiu entara exempcion o era tarifa adaptada.' };
  // Una fecha que no cambia vale aunque la temporada se haya movido después (p. ej. al ajustar sus fechas con el calendario).
  const fuera = (f: string, antes: string) => f !== antes && (f < t.inicio || f > t.fin);
  if (!esFecha(d.inicio) || !esFecha(d.fin) || fuera(d.inicio, ins.inicio) || fuera(d.fin, ins.fin)) return { ok: false, mensaje: 'Es dates an d’èster dins dera temporada.' };
  if (d.fin < d.inicio) return { ok: false, mensaje: 'Era baisha a d’èster posterior ara alta.' };
  const solapa = (x: Inscripcion) => x.id !== id && x.temporadaId === t.id && x.inicio <= d.fin && d.inicio <= x.fin;
  if (s.inscripciones.some(x => x.alumnoId === ins.alumnoId && x.actividadId === ins.actividadId && solapa(x))) {
    return { ok: false, mensaje: 'Ja i a ua auta inscripcion d’aguest alumne ena activitat en aqueres dates.' };
  }
  const incluidas = t.config.packIncluye;
  if (!esPack && incluidas.includes(ins.actividadId) && s.inscripciones.some(x => x.alumnoId === ins.alumnoId && x.actividadId === PACK_ID && x.estado === 'Actiu' && solapa(x))) {
    return { ok: false, mensaje: 'Aguesta activitat ja ei cubèrta peth pack der alumne en aqueres dates.' };
  }
  if (esPack && s.inscripciones.some(x => x.alumnoId === ins.alumnoId && incluidas.includes(x.actividadId) && x.estado === 'Actiu' && solapa(x))) {
    return { ok: false, mensaje: 'Er alumne a inscripcions individuaus en activitats deth pack en aqueres dates.' };
  }

  const nombre = esPack ? t.config.etiquetaPack : a?.nombre ?? nombreActividad(s, ins.actividadId);
  const periodos = planCargos(d.inicio, d.fin, d.frecuencia);
  const plan: PlanEdicionInscripcion = { crear: [], actualizar: [], anular: [], pagadosIntactos: [], pasadosIntactos: [], sinCambio: 0, avisos: [] };
  const vivos = new Map<string, Concepto>();
  let conceptos = s.conceptos;
  const reemplazar = (c: Concepto) => { conceptos = conceptos.map(x => (x.id === c.id ? c : x)); };
  for (const c of propios) {
    if (c.anulado) continue;
    const pagado = pagadoConcepto(s, c.id);
    const enPlan = periodos.includes(c.periodo);
    const fila: CambioCargo = { conceptoId: c.id, periodo: c.periodo, etiqueta: c.etiqueta, antes: importeNeto(c), despues: importeNeto(c), pagado };
    if (enPlan) vivos.set(c.periodo, c);
    if (pagado > 0) {
      if (!enPlan || importeNeto(c) !== importe) plan.pagadosIntactos.push(fila);
      else plan.sinCambio += 1;
      continue;
    }
    if (!enPlan) {
      plan.anular.push({ ...fila, despues: null });
      reemplazar({ ...c, anulado: true, motivo: 'Inscripcion modificada' });
      continue;
    }
    const iguales = c.importe === importe && c.exento === d.exento && c.original === estandar && c.motivo === motivo;
    if (iguales) { plan.sinCambio += 1; continue; }
    if (c.periodo !== 'annual' && c.periodo < mesHoy) {
      if (importeNeto(c) !== importe) plan.pasadosIntactos.push(fila);
      else plan.sinCambio += 1;
      continue;
    }
    plan.actualizar.push({ ...fila, despues: importe });
    reemplazar({ ...c, importe, exento: d.exento, original: estandar, motivo });
  }
  let estado: EstadoAee = { ...s, conceptos };
  for (const periodo of periodos) {
    if (vivos.has(periodo)) continue;
    const clave = claveConcepto(t.id, ins.alumnoId, ins.actividadId, id, periodo);
    const r = upsertConcepto(estado, {
      clave, temporadaId: t.id, alumnoId: ins.alumnoId, actividadId: ins.actividadId, inscripcionId: id, periodo,
      etiqueta: etiquetaCargo(nombre, periodo), original: estandar, importe, exento: d.exento, saldat: false, anulado: false, motivo,
    });
    if ('error' in r) return { ok: false, mensaje: r.error };
    estado = r.estado;
    plan.crear.push({ conceptoId: null, periodo, etiqueta: etiquetaCargo(nombre, periodo), antes: null, despues: importe, pagado: 0 });
  }
  if (plan.pagadosIntactos.length) plan.avisos.push(`${plan.pagadosIntactos.length} crubament(s) damb pagaments non se tòquen: revisa-les se cau tornar o crubar era diferéncia.`);
  if (plan.pasadosIntactos.length) plan.avisos.push(`${plan.pasadosIntactos.length} mes(i) passat(s) sense pagar consèrven er impòrt anterior (adapta-les un per un se cau).`);

  const nueva: Inscripcion = { ...ins, inicio: d.inicio, fin: d.fin, frecuencia: d.frecuencia, importe, exento: d.exento, motivo };
  const cambiosIns = [
    ins.inicio !== nueva.inicio ? `alta ${ins.inicio}→${nueva.inicio}` : '',
    ins.fin !== nueva.fin ? `baisha ${ins.fin}→${nueva.fin}` : '',
    ins.frecuencia !== nueva.frecuencia ? `${ins.frecuencia}→${nueva.frecuencia}` : '',
    ins.importe !== nueva.importe || ins.exento !== nueva.exento ? `${ins.exento ? 'exempta' : euros(ins.importe)}→${nueva.exento ? 'exempta' : euros(nueva.importe)}` : '',
    ins.motivo !== nueva.motivo ? `motiu: ${nueva.motivo || '—'}` : '',
  ].filter(Boolean);
  estado = { ...estado, inscripciones: estado.inscripciones.map(x => (x.id === id ? nueva : x)) };
  return { ok: true, estado, plan, cambiosIns };
}

/** Qué cambiaría en los cargos (sin guardar): la interfaz lo enseña antes de «Sauvar». */
export function preverEdicionInscripcion(s: EstadoAee, id: string, d: DatosEdicionInscripcion, ahora: Ahora):
{ ok: true; plan: PlanEdicionInscripcion } | { ok: false; mensaje: string } {
  const r = calcularEdicion(s, id, d, mesDe(ahora.fecha));
  return r.ok ? { ok: true, plan: r.plan } : r;
}

/**
 * Modifica fechas, periodicidad, tarifa o exención de una inscripción activa con las reglas de
 * cargos de siempre: los cargos con pagos NUNCA se tocan; los que quedan fuera de las fechas nuevas
 * y no tienen pagos se anulan; los que faltan se crean; los sin pagar del mes actual en adelante
 * (y el «per cors») toman el importe nuevo. Los meses pasados sin pagar conservan su importe.
 */
export function editarInscripcion(s: EstadoAee, id: string, d: DatosEdicionInscripcion, actor: Actor, ahora: Ahora): Resultado & { plan?: PlanEdicionInscripcion } {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const r = calcularEdicion(s, id, d, mesDe(ahora.fecha));
  if (!r.ok) return r;
  const p = r.plan;
  const toca = p.crear.length + p.actualizar.length + p.anular.length;
  if (!r.cambiosIns.length && !toca) return { ...bien(s, 'Sense cambis.'), plan: p };
  const ins = s.inscripciones.find(x => x.id === id)!;
  const resumen = `${p.crear.length} crubament(s) nau(s), ${p.actualizar.length} actualizat(s), ${p.anular.length} anullat(s)`;
  return {
    ...bien(anotar(r.estado, actor.nombre, 'Inscripcion modificada',
      `${alumno(s, ins.alumnoId)?.nombre} · ${nombreActividad(s, ins.actividadId)} · ${[...r.cambiosIns, resumen].join(' · ')}`),
    [`Inscripcion modificada: ${resumen}.`, ...p.avisos].join(' ')),
    plan: p,
  };
}
