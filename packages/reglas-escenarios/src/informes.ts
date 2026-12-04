import { anotar, claseDe, esDireccion, escenario, esTutorDe, fallo, firma, indicadoresDe, media, nombreAlumno, r2, trimestre } from './base';
import { esResponsable } from './efectivo';
import { abierta, agrupar } from './evaluacion';
import { documentoDe, recalcularInforme } from './textos';
import { anotarPoder, comprobarPoder, poderInforme } from './poderes';
import type { Ajuste, Docente, EstadoEscenaris, Indicador, ModoMedia, Nota, Participacion, Resultado } from './tipos';

/*
 * Informe trimestral de rúbrica: columnas = escenarios del trimestre, filas = indicadores; media por
 * indicador, bloque y área. Solo cuentan las participaciones «Acabada»; «Non avalorat», vacíos y
 * «ABSENT» no cuentan como cero. Ajustes finales con motivo pedagógico obligatorio.
 */

export const MODO_MEDIA_POR_DEFECTO: ModoMedia = 'medias';
export const EXPLICACION_MEDIA: Record<ModoMedia, string> = {
  medias: 'Prumèr se hè era mèdia de cada indicador; dempús, era mèdia d’aguestes mèdies. Toti es indicadors pesen parièr.',
  celdas: 'Cada nòta compte parièr: un indicador observat en mès scenaris pese mès ena mèdia deth blòc.',
};

export interface FilaInforme { ind: Indicador; celdas: { estado: Participacion['estado']; v: Nota | undefined }[]; media: number | null; n: number }
export interface Agregado { codigo: string; titulo: string; media: number | null }
export interface Informe { partes: Participacion[]; indicadores: Indicador[]; filas: FilaInforme[]; bloques: Agregado[]; areas: Agregado[] }

/**
 * Indicadores del informe: los de todas las versiones de rúbrica usadas en el trimestre (si la rúbrica
 * cambia a mitad, no desaparece nada; un mismo código en dos versiones se junta por código).
 */
function indicadoresInforme(s: EstadoEscenaris, partes: readonly Participacion[]): Indicador[] {
  const vistos = new Map<string, Indicador>();
  for (const p of partes) for (const i of indicadoresDe(s, p)) if (!vistos.has(i.codigo)) vistos.set(i.codigo, i);
  return [...vistos.values()];
}

export function informe(s: EstadoEscenaris, alumnoId: string, trimestreId: string, modo: ModoMedia = s.config.modoMedia): Informe {
  const partes = s.participaciones.filter(p => p.alumnoId === alumnoId && p.trimestreId === trimestreId).sort((a, b) => a.turno - b.turno);
  const acabadas = partes.filter(p => p.estado === 'Acabada');
  const inds = indicadoresInforme(s, partes);
  const valor = (p: Participacion, ind: Indicador) => {
    const propio = indicadoresDe(s, p).find(i => i.codigo === ind.codigo);
    const v = propio ? p.notas[propio.id] : undefined;
    return typeof v === 'number' ? v : null;
  };
  const filas = inds.map(ind => {
    const vals = acabadas.map(p => valor(p, ind)).filter((v): v is number => v !== null);
    const celdas = partes.map(p => {
      const propio = indicadoresDe(s, p).find(i => i.codigo === ind.codigo);
      return { estado: p.estado, v: propio ? p.notas[propio.id] : undefined };
    });
    return { ind, celdas, media: media(vals), n: vals.length };
  });
  const agrupar = (clave: 'bloque' | 'area') => [...new Set(inds.map(i => i[clave]))].map(codigo => {
    const fs = filas.filter(f => f.ind[clave] === codigo);
    const m = modo === 'celdas'
      ? media(fs.flatMap(f => acabadas.map(p => valor(p, f.ind)).filter((v): v is number => v !== null)))
      : media(fs.map(f => f.media).filter((v): v is number => v !== null));
    return { codigo, titulo: clave === 'bloque' ? fs[0].ind.bloqueTitulo : fs[0].ind.areaTitulo, media: m };
  });
  return { partes, indicadores: inds, filas, bloques: agrupar('bloque'), areas: agrupar('area') };
}

/** Media calculada de un objetivo (`item:<código>`, `block:<bloque>`, `area:<área>`). */
export function mediaObjetivo(inf: Informe, objetivo: string): number | null | undefined {
  const [tipo, codigo] = [objetivo.slice(0, objetivo.indexOf(':')), objetivo.slice(objetivo.indexOf(':') + 1)];
  if (tipo === 'item') return inf.filas.find(f => f.ind.codigo === codigo)?.media;
  if (tipo === 'block') return inf.bloques.find(b => b.codigo === codigo)?.media;
  if (tipo === 'area') return inf.areas.find(a => a.codigo === codigo)?.media;
  return undefined;
}

export const ajusteDe = (s: EstadoEscenaris, alumnoId: string, trimestreId: string, objetivo: string) =>
  s.ajustes.find(a => a.alumnoId === alumnoId && a.trimestreId === trimestreId && a.objetivo === objetivo);

/** Un ajuste queda «pendiente de revisar» si la media calculada ha cambiado desde que se hizo. */
export function ajustePendiente(s: EstadoEscenaris, a: Ajuste): boolean {
  const m = mediaObjetivo(informe(s, a.alumnoId, a.trimestreId), a.objetivo);
  return (m ?? null) !== a.calculada;
}

/**
 * Ajuste final (tutor o dirección): 1–4 con dos decimales y motivo pedagógico obligatorio. Guarda la
 * media calculada en ese momento. Un informe validado solo lo cambia la dirección y vuelve a «Entà revisar».
 */
export function ajustar(s: EstadoEscenaris, yo: Docente, alumnoId: string, trimestreId: string, objetivo: string, valor: number, motivo: string, instante: string): Resultado {
  const cl = claseDe(s, alumnoId);
  if (!cl || (!esTutorDe(s, yo, cl.id) && !esDireccion(yo))) return fallo('Sonque eth tutor o era direccion pòden ajustar es nòtes.');
  const tri = trimestre(s, trimestreId);
  if (!tri || tri.modo !== 'rubrica') return fallo('Sonque es trimèstres damb rubrica an ajustaments.');
  if (tri.cerrado) return fallo('Eth trimèstre ei barrat.');
  if (!Number.isFinite(valor) || valor < 1 || valor > 4) return fallo('Era nòta finau a d’èster entre 1 e 4.');
  if (!motivo.trim()) return fallo('Cau indicar eth motiu pedagogic.');
  if (motivo.length > 1000) return fallo('Eth motiu ei massa long.');
  const inf = informe(s, alumnoId, trimestreId);
  const calculada = mediaObjetivo(inf, objetivo);
  if (calculada === undefined) return fallo('Objectiu non valid.');
  const doc = documentoDe(s, alumnoId, trimestreId);
  if (doc.estado === 'Validat' && !esDireccion(yo)) return fallo('Er informe ja ei validat: sonque era direccion lo pòt cambiar.');
  // Fuera de su tutoría, la dirección confirma la excepción (el motivo pedagógico ya es obligatorio).
  const poder = poderInforme(s, yo, alumnoId, 'revisar');
  const errPoder = comprobarPoder(yo, poder);
  if (errPoder) return fallo(errPoder);
  const nuevo: Ajuste = { alumnoId, trimestreId, objetivo, valor: r2(valor), motivo: motivo.trim(), autor: firma(s, yo, [cl.tutorId]).nombre, calculada };
  let estado: EstadoEscenaris = { ...s, ajustes: [...s.ajustes.filter(a => !(a.alumnoId === alumnoId && a.trimestreId === trimestreId && a.objetivo === objetivo)), nuevo] };
  if (doc.estado === 'Validat') {
    estado = { ...estado, documentos: estado.documentos.map(d => (d.alumnoId === alumnoId && d.trimestreId === trimestreId ? { ...d, estado: 'En cors' as const, validadoPor: undefined } : d)) };
    estado = recalcularInforme(estado, alumnoId, trimestreId);
  }
  const fmt = (n: number | null) => (n === null ? '—' : n.toFixed(2).replace('.', ','));
  return { ok: true, estado: anotar(anotarPoder(estado, yo, poder, `${nombreAlumno(s, alumnoId)} · ajustament ${objetivo}`, instante), nuevo.autor, 'Ajustament finau', `${nombreAlumno(s, alumnoId)} · ${objetivo}: ${fmt(calculada)} → ${fmt(nuevo.valor)} · ${nuevo.motivo}`, instante) };
}

/** La dirección cambia la regla de la media de bloque y área (queda en el registro). */
export function fijarModoMedia(s: EstadoEscenaris, yo: Docente, modo: ModoMedia, instante: string): Resultado {
  if (!esDireccion(yo)) return fallo('Sonque era direccion pòt cambiar era règla dera mèdia.');
  if (modo !== 'celdas' && modo !== 'medias') return fallo('Règla non valida.');
  return { ok: true, estado: anotar({ ...s, config: { ...s.config, modoMedia: modo } }, yo.nombre, 'Règla dera mèdia', modo === 'medias' ? 'Mèdia des mèdies' : 'Totes es cèlules', instante) };
}

/** Cierre de trimestre («Barrat»): bloquea elecciones, notas, textos y ajustes; cierra la web del alumnado. */
export function cerrarTrimestre(s: EstadoEscenaris, yo: Docente, trimestreId: string, cerrar: boolean, instante: string): Resultado {
  if (!esDireccion(yo)) return fallo('Sonque era direccion pòt barrar o dubrir un trimèstre.');
  const tri = trimestre(s, trimestreId);
  if (!tri) return fallo('Trimèstre non trobat.');
  return {
    ok: true,
    estado: anotar({
      ...s,
      trimestres: s.trimestres.map(t => (t.id === trimestreId
        ? { ...t, cerrado: cerrar, cerradoAt: cerrar ? instante : undefined, cerradoPor: cerrar ? yo.nombre : undefined } : t)),
      // Barrar el trimestre da sus turnos por «Acabat» (se consultan; ya no se elige en ellos).
      turnos: cerrar ? s.turnos.map(t => (t.trimestreId === trimestreId ? { ...t, abierto: false, estado: 'Acabat' as const } : t)) : s.turnos,
    }, yo.nombre, cerrar ? 'Trimèstre barrat' : 'Trimèstre tornat a dubrir', tri.nombre, instante),
  };
}

/** Lo que falta antes de barrar un trimestre, con recuentos (la consola lo enseña en la confirmación). */
export interface PendientesCierre {
  /** Evaluaciones de rúbrica sin acabar, por escenario · turno · etapa. */
  evaluaciones: { escenarioId: string; turno: number; etapa: string | null; n: number }[];
  /** Textos compartidos (2.º trimestre) sin barrar, por escenario · turno · etapa. */
  textos: { escenarioId: string; turno: number; etapa: string | null; n: number }[];
  /** Informes sin validar, por clase. */
  informes: { claseId: string; n: number }[];
}

export function pendientesCierre(s: EstadoEscenaris, trimestreId: string): PendientesCierre {
  const tri = trimestre(s, trimestreId);
  const deTri = s.participaciones.filter(p => p.trimestreId === trimestreId);
  const grupos = agrupar(s, deTri.filter(abierta)).map(g => ({ escenarioId: g.escenarioId, turno: g.turno, etapa: g.etapa, n: g.parts.length }));
  const porClase = new Map<string, number>();
  for (const alumnoId of new Set(deTri.filter(p => p.estado !== 'ABSENT').map(p => p.alumnoId))) {
    if (documentoDe(s, alumnoId, trimestreId).estado === 'Validat') continue;
    const cl = claseDe(s, alumnoId);
    if (cl) porClase.set(cl.id, (porClase.get(cl.id) ?? 0) + 1);
  }
  const orden = (id: string) => s.clases.findIndex(c => c.id === id);
  return {
    evaluaciones: tri?.modo === 'escrita' ? [] : grupos,
    textos: tri?.modo === 'escrita' ? grupos : [],
    informes: [...porClase].map(([claseId, n]) => ({ claseId, n })).sort((a, b) => orden(a.claseId) - orden(b.claseId)),
  };
}

/* ---------- Avisos (campana) ---------- */

export interface Aviso { id: string; tipo: 'evaluacion' | 'informe'; titulo: string; detalle: string; alumnoId: string; trimestreId: string; partId?: string }

export function avisosDe(s: EstadoEscenaris, yo: Docente): Aviso[] {
  const out: Aviso[] = [];
  const tri = (id: string) => trimestre(s, id)?.nombre ?? '';
  if (!esDireccion(yo)) {
    for (const p of s.participaciones.filter(p => p.estado === 'Pendent' && esResponsable(s, yo.id, p))) {
      out.push({ id: `p-${p.id}`, tipo: 'evaluacion', titulo: `Avaloracion pendenta · ${nombreAlumno(s, p.alumnoId)}`,
        detalle: `${escenario(s, p.escenarioId)?.nombre} · ${tri(p.trimestreId)} · Torn ${p.turno}`, alumnoId: p.alumnoId, trimestreId: p.trimestreId, partId: p.id });
    }
  }
  for (const d of s.documentos.filter(d => d.estado === 'Entà revisar')) {
    const cl = claseDe(s, d.alumnoId);
    if (!cl || !(esDireccion(yo) || esTutorDe(s, yo, cl.id))) continue;
    out.push({ id: `d-${d.alumnoId}-${d.trimestreId}`, tipo: 'informe', titulo: `Informe entà revisar · ${nombreAlumno(s, d.alumnoId)}`,
      detalle: `${cl.nombre} · ${tri(d.trimestreId)} · toti es torns barradi`, alumnoId: d.alumnoId, trimestreId: d.trimestreId });
  }
  return out;
}

/** Resumen de avance de evaluaciones (consola). */
export function avance(parts: readonly Participacion[]) {
  const validas = parts.filter(p => p.estado !== 'ABSENT');
  return { acabadas: validas.filter(p => p.estado === 'Acabada').length, abiertas: validas.filter(abierta).length, total: validas.length };
}
