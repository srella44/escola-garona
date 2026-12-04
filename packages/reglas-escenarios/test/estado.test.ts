import { describe, expect, it } from 'vitest';
import {
  CUPO, abierta, agrupar, ajustar, ajustePendiente, alternarAbsencia, alternarTurnoAlumnado, atribuirAutoria, avisosDe, barrarTorn, cerrarParticipacion,
  cerrarTrimestre, crearTurno, diffPalabras, documentoDe, eleccionDe, enlazarPendientes, fijarModoMedia, guardarTexto, historial, informe,
  marcarNoRealizado, motivoPendiente, ocupadas, opcionesTurno, ordenTrabajo, participacionDe, pendientesCierre, planCambioCurso, plazasCurso, ponerNotas, reabrirInforme,
  reabrirParticipacion, reabrirTorn, registrarEleccion, rellenarBloque, resumenBloque, revisarInforme, siguienteIndicadorVacio, siguientePendiente,
  suprimirEleccion, trimestrePorDefecto, turnosAbiertosAlumno, versionesDe, indicadoresDe,
  type Docente, type EstadoEscenaris, type Resultado,
} from '../src';
import { ALUMNOS, HISTORICO, INDICADORES, INSTANTE_DEMO, estadoInicial } from '../src/semilla';

const T = INSTANTE_DEMO;
const s0 = estadoInicial();
const conTurnosAbiertos = (s: EstadoEscenaris): EstadoEscenaris => ({ ...s, turnos: s.turnos.map(t => ({ ...t, abierto: true })) });
const yo = (id: string) => s0.docentes.find(d => d.id === id)!;
const admin = yo('d-admin');
/** La dirección tras confirmar la excepción en la interfaz (evaluar fuera de sus grupos, reabrir con motivo). */
const adminExc = { ...admin, excepcion: { motivo: 'Prova' } };
const ok = <X extends object>(r: Resultado<X>): EstadoEscenaris & {} => {
  if (!r.ok) throw new Error(r.mensaje);
  return r.estado;
};
/** Otro docente guarda el documento (para probar el conflicto). */
function otroGuarda(s: EstadoEscenaris, partId: string): EstadoEscenaris {
  const p = s.participaciones.find(x => x.id === partId)!;
  const doc = documentoDe(s, p.alumnoId, p.trimestreId);
  const otro = s.participaciones.find(x => x.alumnoId === p.alumnoId && x.trimestreId === p.trimestreId && x.id !== p.id)!;
  const r = guardarTexto(s, yo(otro.responsables[0]), otro.id, `${doc.texto} Nòta d’un aute torn.`, doc.revision, T);
  if (!r.ok) throw new Error(r.mensaje);
  return r.estado;
}

describe('semilla ficticia respeta las reglas', () => {
  it('usuarios ficticios únicos con el formato inicial.apellidoAño', () => {
    expect(new Set(ALUMNOS.map(a => a.usuario)).size).toBe(ALUMNOS.length);
    for (const a of ALUMNOS) expect(a.usuario).toMatch(/^\p{Ll}\.\p{Ll}+20\d\d$/u);
  });
  it('ningún turno abierto al alumnado por defecto y toda elección enlazable con su evaluación', () => {
    expect(s0.turnos.some(t => t.abierto)).toBe(false);
    expect(enlazarPendientes(s0).estado.participaciones.length).toBe(s0.participaciones.length);
    expect(s0.config.modoMedia).toBe('medias');
  });
  it('nadie repite escenario', () => {
    const vistos = new Set(HISTORICO.map(h => `${h.alumnoId}|${h.escenarioId}`));
    for (const e of s0.elecciones.filter(e => e.escenarioId)) {
      const k = `${e.alumnoId}|${e.escenarioId}`;
      expect(vistos.has(k), k).toBe(false);
      vistos.add(k);
    }
  });
  it('máximo 3 por clase, escenario y turno salvo la 4.ª marcada', () => {
    const cuenta = new Map<string, Set<string>>();
    for (const p of plazasCurso(s0)) {
      const k = `${p.claseId}|${p.escenarioId}|${p.trimestreId}|${p.turno}`;
      cuenta.set(k, (cuenta.get(k) ?? new Set()).add(p.alumnoId));
    }
    expect([...cuenta].filter(([, v]) => v.size > CUPO).map(([k, v]) => `${k}:${v.size}`)).toEqual(['c-4b|e-radio|t1|3:4']);
    expect(s0.elecciones.filter(e => e.plaza === 'cuarta')).toHaveLength(1);
  });
  it('2.º trimestre: versiones de responsables y documento = última versión', () => {
    for (const v of s0.versiones) {
      const p = participacionDe(s0, v.alumnoId, v.trimestreId, v.turno)!;
      expect(p.responsables).toContain(v.autorId);
    }
    for (const d of s0.documentos.filter(d => d.trimestreId === 't2')) expect(d.texto).toBe(versionesDe(s0, d.alumnoId, d.trimestreId).at(-1)!.texto);
    expect(s0.documentos.filter(d => d.trimestreId === 't2' && d.estado === 'Entà revisar')).toHaveLength(3);
  });
});

describe('registrar elecciones', () => {
  // El profesorado solo registra con el turno abierto: aquí, todos abiertos (el cierre se prueba en roles.test.ts).
  const s0 = conTurnosAbiertos(estadoInicial());
  const tutor4a = yo('d-t4a');
  const tutor4b = yo('d-t4b');
  /** Alumnos de 4au A sin elección en el torn 3 del 1.er trimestre. */
  const libres = (s: EstadoEscenaris, claseId = 'c-4a') => s.alumnos.filter(a => a.claseId === claseId && !eleccionDe(s, a.id, 't1', 3));
  const elegir = (s: EstadoEscenaris, alumnoId: string, escenarioId: string, actor: Docente | { id: string; nombre: string; rol: 'alumne' }, extra = {}) =>
    registrarEleccion(s, { alumnoId, escenarioId, trimestreId: 't1', turno: 3, ...(actor === admin ? { excepcion: {} } : {}), ...extra }, actor, T);
  /** Escenario aún no hecho por el alumno. */
  const nuevoPara = (s: EstadoEscenaris, alumnoId: string, excluir: string[] = []) =>
    s.escenarios.find(e => !excluir.includes(e.id) && !historial(s).some(p => p.alumnoId === alumnoId && p.escenarioId === e.id))!.id;

  it('el tutor registra a su clase; un docente que no es tutor de la clase, no', () => {
    const a = libres(s0)[0];
    const esc = nuevoPara(s0, a.id, ['e-teatre']);
    expect(elegir(s0, a.id, esc, yo('d-m1')).ok).toBe(false);
    expect(elegir(s0, a.id, esc, tutor4b).ok).toBe(false);
    const s = ok(elegir(s0, a.id, esc, tutor4a));
    expect(eleccionDe(s, a.id, 't1', 3)).toMatchObject({ escenarioId: esc, origen: 'Mèstre', plaza: 'normal', estado: 'Enlaçada', claseId: 'c-4a', autorId: 'd-t4a' });
  });

  it('nadie repite: tampoco la dirección con plaza excepcional', () => {
    const a = 'a-c-4a-1';
    const hecho = eleccionDe(s0, a, 't1', 1)!.escenarioId!;
    for (const actor of [tutor4a, admin]) {
      const r = registrarEleccion(s0, { alumnoId: a, escenarioId: hecho, trimestreId: 't1', turno: 3, plazaExcepcional: true, motivo: 'x', excepcion: {} }, actor, T);
      expect(r).toMatchObject({ ok: false });
      if (!r.ok) expect(r.mensaje).toMatch(/JA REALIZAT/);
    }
  });

  /** 3.er trimestre, torn 1 (vacío): elige un escenario que al menos `n` alumnos de cada clase de 4au aún no han hecho. */
  const t3 = (s: EstadoEscenaris, alumnoId: string, escenarioId: string, actor: Docente, extra = {}) =>
    registrarEleccion(s, { alumnoId, escenarioId, trimestreId: 't3', turno: 1, ...(actor === admin ? { excepcion: {} } : {}), ...extra }, actor, T);
  const candidatos = (s: EstadoEscenaris, claseId: string, escenarioId: string) =>
    s.alumnos.filter(a => a.claseId === claseId && !historial(s).some(p => p.alumnoId === a.id && p.escenarioId === escenarioId));
  const escenarioCon = (s: EstadoEscenaris, n: number) =>
    s.escenarios.find(e => candidatos(s, 'c-4a', e.id).length >= n && candidatos(s, 'c-4b', e.id).length >= n)!.id;

  it('cupo 3 → 4.ª del tutor → 5.ª solo dirección con motivo («5/3»)', () => {
    const esc = escenarioCon(s0, 5);
    const [a1, a2, a3, a4, a5] = candidatos(s0, 'c-4a', esc);
    let s = s0;
    for (const a of [a1, a2, a3]) s = ok(t3(s, a.id, esc, tutor4a));
    expect(ocupadas(s, 'c-4a', esc, 't3', 1)).toBe(3);
    const r1 = t3(s, a4.id, esc, tutor4a);
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.mensaje).toMatch(/COMPLÈT/);
    const r2 = t3(s, a4.id, esc, tutor4a, { plazaExcepcional: true });
    expect(r2).toMatchObject({ ok: true, tipo: 'cuarta' });
    s = ok(r2);
    expect(s.registro[0].accion).toBe('4a plaça (tutor)');
    const r3 = t3(s, a5.id, esc, tutor4a, { plazaExcepcional: true });
    expect(r3.ok).toBe(false);
    if (!r3.ok) expect(r3.mensaje).toMatch(/Sonque era direccion/);
    expect(t3(s, a5.id, esc, admin, { plazaExcepcional: true }).ok).toBe(false);
    const r4 = t3(s, a5.id, esc, admin, { plazaExcepcional: true, motivo: 'Proyecto ficticio' });
    expect(r4).toMatchObject({ ok: true, tipo: 'administracion' });
    s = ok(r4);
    expect(ocupadas(s, 'c-4a', esc, 't3', 1)).toBe(5);
    expect(eleccionDe(s, a5.id, 't3', 1)).toMatchObject({ plaza: 'administracion', motivo: 'Proyecto ficticio' });
    expect(s.registro[0].detalle).toContain('Motiu: Proyecto ficticio');
    // Otras clases tienen su propio cupo.
    expect(ocupadas(s, 'c-4b', esc, 't3', 1)).toBe(0);
  });

  it('4.ª ocupada por otra clase del nivel: el tutor no; la dirección sí', () => {
    const esc = escenarioCon(s0, 4);
    let s = s0;
    const b = candidatos(s0, 'c-4b', esc);
    for (const a of b.slice(0, 3)) s = ok(t3(s, a.id, esc, tutor4b));
    s = ok(t3(s, b[3].id, esc, tutor4b, { plazaExcepcional: true }));
    const c = candidatos(s0, 'c-4a', esc);
    for (const a of c.slice(0, 3)) s = ok(t3(s, a.id, esc, tutor4a));
    const r = t3(s, c[3].id, esc, tutor4a, { plazaExcepcional: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.mensaje).toMatch(/4au B/);
    expect(t3(s, c[3].id, esc, admin, { plazaExcepcional: true, motivo: 'Excepcion ficticia' }).ok).toBe(true);
  });

  it('el alumno: solo con el turno abierto por la dirección, nunca plazas excepcionales ni corregir', () => {
    const s0 = estadoInicial();
    const a = libres(s0)[0];
    const alumno = { id: a.id, nombre: a.nombre, rol: 'alumne' as const };
    const esc = nuevoPara(s0, a.id, ['e-teatre']);
    expect(elegir(s0, a.id, esc, alumno).ok).toBe(false); // cerrado
    expect(alternarTurnoAlumnado(s0, tutor4a, 'r-3', true, T).ok).toBe(false); // el tutor no abre la web
    const abierta = ok(alternarTurnoAlumnado(s0, admin, 'r-3', true, T));
    expect(turnosAbiertosAlumno(abierta, a.id).map(t => t.id)).toEqual(['r-3']);
    expect(elegir(abierta, a.id, esc, { ...alumno, id: 'a-c-4a-9' }).ok).toBe(false); // en nombre de otro
    expect(elegir(abierta, a.id, 'e-teatre', alumno, { plazaExcepcional: true }).ok).toBe(false);
    const s = ok(elegir(abierta, a.id, esc, alumno));
    expect(eleccionDe(s, a.id, 't1', 3)).toMatchObject({ origen: 'Alumne', autorId: null, at: T });
    const otro = nuevoPara(s, a.id, ['e-teatre', esc]);
    const r = elegir(s, a.id, otro, alumno);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.mensaje).toMatch(/Ja as confirmat/);
    // El tutor sí corrige.
    expect(elegir(s, a.id, otro, tutor4a).ok).toBe(true);
    // Opciones del alumno: COMPLÈT y JA REALIZAT calculados por clase.
    const ops = opcionesTurno(abierta, a.id, abierta.turnos.find(t => t.id === 'r-3')!);
    expect(ops.find(o => o.escenarioId === 'e-teatre')).toMatchObject({ ocupadas: 3, lleno: true });
  });

  it('trimestre barrado: nadie registra', () => {
    const s = ok(cerrarTrimestre(s0, admin, 't1', true, T));
    const a = libres(s)[0];
    expect(elegir(s, a.id, nuevoPara(s, a.id), admin).ok).toBe(false);
    expect(cerrarTrimestre(s0, tutor4a, 't1', true, T).ok).toBe(false);
    // Fecha y autor del cierre (la interfaz los enseña); al dubrir se borran.
    expect(s.trimestres.find(t => t.id === 't1')).toMatchObject({ cerrado: true, cerradoAt: T, cerradoPor: admin.nombre });
    expect(ok(cerrarTrimestre(s, admin, 't1', false, T)).trimestres.find(t => t.id === 't1')?.cerradoAt).toBeUndefined();
  });

  it('pendientes antes de barrar: recuentos por grupo y por clase', () => {
    for (const tri of s0.trimestres) {
      const pc = pendientesCierre(s0, tri.id);
      const abiertas = s0.participaciones.filter(p => p.trimestreId === tri.id && abierta(p)).length;
      const lista = tri.modo === 'escrita' ? pc.textos : pc.evaluaciones;
      expect(lista.reduce((n, g) => n + g.n, 0)).toBe(abiertas);
      expect((tri.modo === 'escrita' ? pc.evaluaciones : pc.textos)).toEqual([]);
      const conPart = new Set(s0.participaciones.filter(p => p.trimestreId === tri.id && p.estado !== 'ABSENT').map(p => p.alumnoId));
      const sinValidar = [...conPart].filter(a => documentoDe(s0, a, tri.id).estado !== 'Validat').length;
      expect(pc.informes.reduce((n, c) => n + c.n, 0)).toBe(sinValidar);
    }
    expect(pendientesCierre(s0, 't1').evaluaciones.length).toBeGreaterThan(0);
  });

  it('ABSENT, suprimir y evaluación protegida', () => {
    const a = libres(s0)[0];
    const s = ok(marcarNoRealizado(s0, tutor4a, a.id, 't1', 3, T));
    expect(eleccionDe(s, a.id, 't1', 3)).toMatchObject({ estado: 'ABSENT', escenarioId: null });
    const s2 = ok(suprimirEleccion(s, tutor4a, a.id, 't1', 3, T));
    expect(eleccionDe(s2, a.id, 't1', 3)).toBeUndefined();
    // Con datos: protegida.
    expect(suprimirEleccion(s0, tutor4a, 'a-c-4a-1', 't1', 1, T).ok).toBe(false);
    expect(marcarNoRealizado(s0, tutor4a, 'a-c-4a-1', 't1', 1, T).ok).toBe(false);
    expect(registrarEleccion(s0, { alumnoId: 'a-c-4a-1', escenarioId: 'e-bib', trimestreId: 't1', turno: 1 }, tutor4a, T).ok).toBe(false);
  });

  it('enlace siempre activo: registrar crea la evaluación en el acto; sin rúbrica queda pendiente con motivo', () => {
    const s = s0;
    const e = s0.elecciones.find(x => x.estado === 'Enlaçada' && x.trimestreId === 't1')!;
    const p0 = participacionDe(s, e.alumnoId, e.trimestreId, e.turno)!;
    expect(p0).toMatchObject({ escenarioId: e.escenarioId, eleccionId: e.id });
    // Sin rúbrica activa → pendiente con motivo.
    const pend = { ...e, estado: 'Enregistrada' as const };
    const sinRubrica = { ...s0, rubricas: [], elecciones: s0.elecciones.map(x => (x.id === e.id ? pend : x)), participaciones: s0.participaciones.filter(x => x.id !== p0.id) };
    expect(motivoPendiente(sinRubrica, pend)).toMatch(/rubrica/);
    expect(enlazarPendientes(sinRubrica).pendientes.length).toBeGreaterThan(0);
    const a = libres(s)[0];
    const esc = nuevoPara(s, a.id, ['e-teatre']);
    const s2 = ok(elegir(s, a.id, esc, tutor4a));
    expect(participacionDe(s2, a.id, 't1', 3)).toMatchObject({ escenarioId: esc, estado: 'Pendent' });
    expect(eleccionDe(s2, a.id, 't1', 3)!.estado).toBe('Enlaçada');
    // Corregir mueve la evaluación intacta.
    const otro = nuevoPara(s2, a.id, ['e-teatre', esc]);
    const s3 = ok(elegir(s2, a.id, otro, tutor4a));
    expect(participacionDe(s3, a.id, 't1', 3)).toMatchObject({ escenarioId: otro, id: participacionDe(s2, a.id, 't1', 3)!.id });
  });

  it('turno nuevo: solo la dirección, número siguiente', () => {
    const r = crearTurno(s0, admin, 't3', 'r-nou', T);
    expect(r).toMatchObject({ ok: true, turno: { numero: 2, abierto: false } });
    expect(crearTurno(s0, tutor4a, 't3', 'r-nou', T).ok).toBe(false);
  });
});

describe('evaluación con rúbrica', () => {
  const m1 = yo('d-m1');
  const enCurso = (s: EstadoEscenaris) => s.participaciones.find(x => x.trimestreId === 't1' && x.estado === 'En cors' && x.responsables.includes('d-m1'))!;

  it('solo los responsables ponen notas, solo de su rúbrica, valores 1–4 o NO; desmarcar', () => {
    const p = enCurso(s0);
    expect(ponerNotas(s0, yo('d-m2'), p.id, { 'i-1': 3 }).ok).toBe(false);
    expect(ponerNotas(s0, m1, p.id, { 'i-99': 3 }).ok).toBe(false);
    expect(ponerNotas(s0, m1, p.id, { 'i-1': 5 }).ok).toBe(false);
    let s = ok(ponerNotas(s0, m1, p.id, { 'i-1': 4, 'i-2': 'NO' }));
    expect(s.participaciones.find(x => x.id === p.id)!.notas).toMatchObject({ 'i-1': 4, 'i-2': 'NO' });
    s = ok(ponerNotas(s, m1, p.id, { 'i-1': null }));
    expect(s.participaciones.find(x => x.id === p.id)!.notas['i-1']).toBeUndefined();
  });

  it('cerrar: al menos uno puntuado; vacíos → NO; acabada no se edita; solo la dirección reabre', () => {
    const p = enCurso(s0);
    const vacia = { ...s0, participaciones: s0.participaciones.map(x => (x.id === p.id ? { ...x, notas: { 'i-1': 'NO' as const } } : x)) };
    expect(cerrarParticipacion(vacia, m1, p.id, T).ok).toBe(false);
    const s = ok(cerrarParticipacion(s0, m1, p.id, T));
    const c = s.participaciones.find(x => x.id === p.id)!;
    expect(c.estado).toBe('Acabada');
    expect(Object.keys(c.notas)).toHaveLength(INDICADORES.length);
    expect(ponerNotas(s, m1, p.id, { 'i-1': 1 }).ok).toBe(false);
    expect(reabrirParticipacion(s, m1, p.id, T).ok).toBe(false);
    const r = ok(reabrirParticipacion(s, adminExc, p.id, T));
    expect(r.participaciones.find(x => x.id === p.id)!.estado).toBe('En cors');
    expect(r.registro[0].accion).toBe('Avaloracion tornada a dubrir');
  });

  it('abséncia: responsable, tutor o dirección; se deshace; no cuenta en medias', () => {
    const p = s0.participaciones.find(x => x.trimestreId === 't1' && !x.responsables.includes('d-m2') && x.alumnoId.startsWith('a-c-4a'))!;
    expect(alternarAbsencia(s0, yo('d-m2'), p.id, T).ok).toBe(false);
    const s1 = ok(alternarAbsencia(s0, yo('d-t4a'), p.id, T));
    expect(s1.participaciones.find(x => x.id === p.id)!.estado).toBe('ABSENT');
    const s2 = ok(alternarAbsencia(s1, adminExc, p.id, T));
    expect(s2.participaciones.find(x => x.id === p.id)!.estado).toBe(p.estado);
  });

  it('«Tot eth blòc» rellena solo los vacíos; siguiente vacío; resumen del bloque', () => {
    const notas = { 'i-1': 4, 'i-3': 'NO' as const, 'i-4': 1 };
    const cambios = rellenarBloque(INDICADORES, notas, 'A1', 2);
    expect(cambios).toEqual({ 'i-2': 2 });
    const r = { ...notas, ...cambios };
    expect(rellenarBloque(INDICADORES, r, 'A1', 3)).toEqual({});
    expect(resumenBloque(INDICADORES, r, 'A1')).toEqual({ hechos: 3, total: 3, media: 3 });
    expect(siguienteIndicadorVacio(INDICADORES, {})).toBe('i-1');
    expect(siguienteIndicadorVacio(INDICADORES, { 'i-1': 3, 'i-3': 2 }, 'i-1')).toBe('i-2');
    const casi = Object.fromEntries(INDICADORES.filter(i => i.id !== 'i-2').map(i => [i.id, 3]));
    expect(siguienteIndicadorVacio(INDICADORES, casi, 'i-14')).toBe('i-2');
    expect(siguienteIndicadorVacio(INDICADORES, { ...casi, 'i-2': 1 }, 'i-2')).toBeNull();
  });

  it('siguiente alumno pendiente: mío, mismo trimestre, primero el mismo escenario y turno', () => {
    const mias = s0.participaciones.filter(p => p.trimestreId === 't1' && p.responsables.includes(m1.id));
    const actual = mias.find(p => p.estado !== 'Acabada')!;
    const mismo = mias.find(p => p.id !== actual.id && p.escenarioId === actual.escenarioId && p.turno === actual.turno)!;
    const s = { ...s0, participaciones: s0.participaciones.map(p => (p.id === mismo.id ? { ...p, estado: 'Pendent' as const, notas: {} } : p)) };
    const sig = siguientePendiente(s, m1, actual)!;
    expect([sig.escenarioId, sig.turno, sig.trimestreId]).toEqual([actual.escenarioId, actual.turno, 't1']);
    const acabadas = { ...s, participaciones: s.participaciones.map(p => (p.responsables.includes(m1.id) && p.id !== actual.id ? { ...p, estado: 'Acabada' as const } : p)) };
    expect(siguientePendiente(acabadas, m1, actual)).toBeNull();
    const t2 = s.participaciones.find(p => p.trimestreId === 't2')!;
    expect(siguientePendiente(s, yo(t2.responsables[0]), t2)).toBeNull();
  });

  it('indicadores de la versión de rúbrica de la participación', () => {
    const p = enCurso(s0);
    expect(indicadoresDe(s0, p)).toHaveLength(15);
    expect(indicadoresDe(s0, { rubricaId: null })).toEqual([]);
  });
});

describe('informe, medias y ajustes', () => {
  /** Alumno con dos participaciones acabadas en el 1.er trimestre. */
  const conDos = s0.alumnos.find(a => s0.participaciones.filter(p => p.alumnoId === a.id && p.trimestreId === 't1' && p.estado === 'Acabada').length === 2)!;

  it('solo cuentan las acabadas; NO y ABSENT no cuentan como cero', () => {
    const s: EstadoEscenaris = {
      ...s0,
      participaciones: s0.participaciones.map(p => (p.alumnoId === conDos.id && p.trimestreId === 't1'
        ? { ...p, estado: 'Acabada' as const, notas: p.turno === 1 ? { 'i-1': 4, 'i-2': 2, 'i-3': 'NO' as const } : { 'i-1': 2 } } : p)),
    };
    const inf = informe(s, conDos.id, 't1', 'medias');
    expect(inf.filas.find(f => f.ind.id === 'i-1')!.media).toBe(3);
    expect(inf.filas.find(f => f.ind.id === 'i-2')!.media).toBe(2);
    expect(inf.filas.find(f => f.ind.id === 'i-3')!.media).toBeNull();
    // Bloque A1: media de medias (3, 2) = 2,5; todas las celdas (4, 2, 2) = 2,67.
    expect(inf.bloques.find(b => b.codigo === 'A1')!.media).toBe(2.5);
    expect(informe(s, conDos.id, 't1', 'celdas').bloques.find(b => b.codigo === 'A1')!.media).toBe(2.67);
    // Una ABSENT no cuenta.
    const p2 = s.participaciones.find(p => p.alumnoId === conDos.id && p.trimestreId === 't1' && p.turno === 2)!;
    const s2 = ok(alternarAbsencia(s, adminExc, p2.id, T));
    expect(informe(s2, conDos.id, 't1', 'medias').filas.find(f => f.ind.id === 'i-1')!.media).toBe(4);
  });

  it('la regla por defecto es «media de las medias» y la cambia solo la dirección', () => {
    expect(fijarModoMedia(s0, yo('d-t4a'), 'celdas', T).ok).toBe(false);
    const s = ok(fijarModoMedia(s0, admin, 'celdas', T));
    expect(s.config.modoMedia).toBe('celdas');
  });

  it('ajuste: tutor o dirección, 1–4, motivo obligatorio; pendiente de revisar si cambian las notas', () => {
    const tutor = yo(s0.clases.find(c => c.id === conDos.claseId)!.tutorId!);
    expect(ajustar(s0, yo('d-m2'), conDos.id, 't1', 'block:A1', 3, 'x', T).ok).toBe(false);
    expect(ajustar(s0, tutor, conDos.id, 't1', 'block:A1', 5, 'x', T).ok).toBe(false);
    expect(ajustar(s0, tutor, conDos.id, 't1', 'block:A1', 3, ' ', T).ok).toBe(false);
    expect(ajustar(s0, tutor, conDos.id, 't1', 'block:ZZ', 3, 'x', T).ok).toBe(false);
    const s = ok(ajustar(s0, tutor, conDos.id, 't1', 'block:A1', 3.456, 'Progrés observat', T));
    const a = s.ajustes[0];
    expect(a).toMatchObject({ valor: 3.46, motivo: 'Progrés observat', calculada: informe(s0, conDos.id, 't1').bloques.find(b => b.codigo === 'A1')!.media });
    expect(ajustePendiente(s, a)).toBe(false);
    const p = s.participaciones.find(x => x.alumnoId === conDos.id && x.trimestreId === 't1')!;
    const cambiado = { ...s, participaciones: s.participaciones.map(x => (x.id === p.id ? { ...x, notas: { ...x.notas, 'i-1': x.notas['i-1'] === 1 ? 4 : 1 } } : x)) };
    expect(ajustePendiente(cambiado, a)).toBe(true);
  });

  it('informe de rúbrica: el tutor valida cuando todo está acabado; un ajuste de la dirección lo devuelve a «Entà revisar»', () => {
    const d = s0.documentos.find(x => x.trimestreId === 't1' && x.estado === 'Entà revisar')!;
    const tutor = yo(s0.clases.find(c => c.id === s0.alumnos.find(a => a.id === d.alumnoId)!.claseId)!.tutorId!);
    const s = ok(revisarInforme(s0, tutor, d.alumnoId, 't1', null, true, T));
    expect(documentoDe(s, d.alumnoId, 't1')).toMatchObject({ estado: 'Validat', validadoPor: tutor.nombre });
    expect(ajustar(s, tutor, d.alumnoId, 't1', 'area:AA', 3, 'x', T).ok).toBe(false);
    const s2 = ok(ajustar(s, adminExc, d.alumnoId, 't1', 'area:AA', 3, 'Revision de direccion', T));
    expect(documentoDe(s2, d.alumnoId, 't1').estado).toBe('Entà revisar');
  });
});

describe('texto compartido del 2.º trimestre', () => {
  const libre = (s: EstadoEscenaris) => s.participaciones.find(p => p.trimestreId === 't2' && p.estado === 'Pendent' && documentoDe(s, p.alumnoId, 't2').revision === 0)!;

  it('diff por palabras y autoría por turno', () => {
    const ops = diffPalabras('era mainada ei contenta', 'era mainada ei fòrça contenta');
    expect(ops.filter(o => o.tipo === 'nuevo').map(o => o.token.trim()).filter(Boolean)).toEqual(['fòrça']);
    expect(diffPalabras('', '')).toEqual([]);
    const tramos = atribuirAutoria([{ texto: 'Arnau observe ben.', turno: 1 }, { texto: 'Arnau, en Òrt, observe ben.\n\nTanben coopère.', turno: 2 }]);
    expect(tramos.map(t => t.texto).join('')).toBe('Arnau, en Òrt, observe ben.\n\nTanben coopère.');
    expect(tramos[0]).toEqual({ texto: 'Arnau, en Òrt, ', turno: 2 });
    expect(atribuirAutoria([{ texto: 'a b c', turno: 1 }, { texto: 'a c', turno: 2 }]).map(t => t.texto).join('')).toBe('a c');
  });

  it('solo los responsables escriben; cada guardado es una versión', () => {
    let s = s0;
    const p = libre(s);
    const otro = s.docentes.find(d => d.rol === 'mestre' && !p.responsables.includes(d.id))!;
    expect(guardarTexto(s, otro, p.id, 'Hola', 0, T).ok).toBe(false);
    const autor = yo(p.responsables[0]);
    const r = guardarTexto(s, autor, p.id, 'Prumèr tèxte.', 0, T);
    if (!r.ok) throw new Error(r.mensaje);
    s = r.estado;
    const r2 = guardarTexto(s, autor, p.id, 'Prumèr tèxte, corregit.', 1, T);
    if (!r2.ok) throw new Error(r2.mensaje);
    s = r2.estado;
    expect(versionesDe(s, p.alumnoId, 't2').map(v => [v.revision, v.autorId, v.at])).toEqual([[1, autor.id, T], [2, autor.id, T]]);
    expect(documentoDe(s, p.alumnoId, 't2')).toMatchObject({ revision: 2, estado: 'En cors' });
    expect(guardarTexto(s, autor, p.id, 'x'.repeat(9000), 2, T).ok).toBe(false);
  });

  it('concurrencia optimista: no pisa un documento cambiado', () => {
    const p = s0.participaciones.find(x => x.trimestreId === 't2' && x.estado === 'Pendent' && s0.participaciones.some(y => y.alumnoId === x.alumnoId && y.trimestreId === 't2' && y.id !== x.id && y.estado === 'Pendent'))!;
    const s1 = otroGuarda(s0, p.id);
    const r = guardarTexto(s1, yo(p.responsables[0]), p.id, 'Eth mèn tèxte', documentoDe(s0, p.alumnoId, 't2').revision, T);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.conflicto).toEqual({ texto: documentoDe(s1, p.alumnoId, 't2').texto, revision: documentoDe(s1, p.alumnoId, 't2').revision });
  });

  it('cerrar mi turno exige que el documento sea mi última revisión (cada uno aporta)', () => {
    const a = 'a-c-4a-2';
    const t2 = participacionDe(s0, a, 't2', 2)!;
    const autor = yo(t2.responsables[0]);
    expect(documentoDe(s0, a, 't2').texto.length).toBeGreaterThan(0);
    expect(barrarTorn(s0, autor, t2.id, T).ok).toBe(false);
    const doc = documentoDe(s0, a, 't2');
    const r = guardarTexto(s0, autor, t2.id, doc.texto.replace(/\.$/, ', damb constància.'), doc.revision, T);
    if (!r.ok) throw new Error(r.mensaje);
    const s = ok(barrarTorn(r.estado, autor, t2.id, T));
    expect(new Set(versionesDe(s, a, 't2').map(v => v.turno))).toEqual(new Set([1, 2]));
    expect(documentoDe(s, a, 't2').estado).toBe('Entà revisar');
    // Tutor valida con el texto para las familias; reabrir turno ya no; solo la dirección reabre el informe.
    const tutor = yo('d-t4a');
    expect(revisarInforme(s, yo('d-m2'), a, 't2', 'x', true, T).ok).toBe(false);
    expect(revisarInforme(s, tutor, a, 't2', '  ', true, T).ok).toBe(false);
    const v = ok(revisarInforme(s, tutor, a, 't2', 'Tèxte unificat entàs families.', true, T));
    expect(documentoDe(v, a, 't2')).toMatchObject({ estado: 'Validat', textoFamilias: 'Tèxte unificat entàs families.' });
    expect(reabrirTorn(v, autor, t2.id, T).ok).toBe(false);
    expect(reabrirInforme(v, tutor, a, 't2', T).ok).toBe(false);
    expect(documentoDe(ok(reabrirInforme(v, adminExc, a, 't2', T)), a, 't2').estado).toBe('Entà revisar');
  });

  it('reabrir mi turno antes de validar; un turno ABSENT cuenta como hecho', () => {
    const a = 'a-c-4a-2';
    const t1 = participacionDe(s0, a, 't2', 1)!;
    const s = ok(reabrirTorn(s0, yo(t1.responsables[0]), t1.id, T));
    expect(participacionDe(s, a, 't2', 1)!.estado).toBe('En cors');
    const t2 = participacionDe(s0, a, 't2', 2)!;
    expect(documentoDe(ok(alternarAbsencia(s0, adminExc, t2.id, T)), a, 't2').estado).toBe('Entà revisar');
  });

  it('la rúbrica no se cierra en el trimestre de texto', () => {
    const p = libre(s0);
    expect(cerrarParticipacion(s0, yo(p.responsables[0]), p.id, T).ok).toBe(false);
  });
});

describe('pantallas: grupos, orden de trabajo y avisos', () => {
  it('agrupa por trimestre, ciclo, escenario y turno sin perder evaluaciones (ciclos nunca intercalados)', () => {
    const grupos = agrupar(s0, s0.participaciones);
    expect(grupos.reduce((n, g) => n + g.parts.length, 0)).toBe(s0.participaciones.length);
    const etapa = (e: string | null) => ['Infantila', 'Cicle iniciau', 'Cicle superior'].indexOf(e ?? '');
    const claves = grupos.map(g => `${g.trimestreId}|${etapa(g.etapa)}|${g.escenarioId}|${g.turno}`);
    const nombre = (id: string) => s0.escenarios.find(e => e.id === id)!.nombre;
    const ordenadas = [...grupos].sort((a, b) => a.trimestreId.localeCompare(b.trimestreId) || etapa(a.etapa) - etapa(b.etapa)
      || nombre(a.escenarioId).localeCompare(nombre(b.escenarioId)) || a.turno - b.turno).map(g => `${g.trimestreId}|${etapa(g.etapa)}|${g.escenarioId}|${g.turno}`);
    expect(claves).toEqual(ordenadas);
  });
  it('lo empezado antes que lo pendiente; lo acabado al final', () => {
    const orden = [...s0.participaciones].sort(ordenTrabajo(s0)).map(p => p.estado);
    expect(orden.lastIndexOf('En cors')).toBeLessThan(orden.indexOf('Pendent'));
    expect(orden.indexOf('Acabada')).toBeGreaterThan(orden.lastIndexOf('Pendent'));
  });
  it('la ficha se abre en el trimestre con trabajo mío pendiente', () => {
    const a = 'a-c-4a-5';
    const t2 = s0.participaciones.find(p => p.alumnoId === a && p.trimestreId === 't2' && abierta(p))!;
    expect(trimestrePorDefecto(s0, a, yo(t2.responsables[0]))).toBe('t2');
    expect(trimestrePorDefecto({ ...s0, participaciones: [] }, a, admin)).toBe('t1');
  });
  it('avisos: evaluaciones pendientes mías e informes por revisar de mi tutoría', () => {
    const tutor = yo('d-t4a');
    const av = avisosDe(s0, tutor);
    expect(av.some(x => x.tipo === 'informe')).toBe(true);
    expect(avisosDe(s0, admin).every(x => x.tipo === 'informe')).toBe(true);
  });
});

describe('cambio de curso', () => {
  const ids = (n: string, g: string) => `n-${n}-${g}`;
  it('promociona conservando la letra; I5→1èr y 3au→4au piden el grupo; 6au se archiva', () => {
    const clases = [
      { id: 'c5', nombre: 'I5 A', nivel: 'I5' as const, grupo: 'A', tutorId: null },
      { id: 'c3', nombre: '3au B', nivel: '3au' as const, grupo: 'B', tutorId: null },
      { id: 'c4', nombre: '4au A', nivel: '4au' as const, grupo: 'A', tutorId: 'd1' },
      { id: 'c6', nombre: '6au C', nivel: '6au' as const, grupo: 'C', tutorId: null },
    ];
    const alumnos = [
      { id: 'x1', nombre: 'Ficticio 1', claseId: 'c5' }, { id: 'x2', nombre: 'Ficticio 2', claseId: 'c3' }, { id: 'x3', nombre: 'Ficticio 3', claseId: 'c4' },
      { id: 'x4', nombre: 'Ficticio 4', claseId: 'c6' }, { id: 'x5', nombre: 'Ficticio 5', claseId: 'c4' }, { id: 'x6', nombre: 'Ficticio 6', claseId: 'c4' },
    ];
    const plan = planCambioCurso(clases, alumnos, [
      { alumnoId: 'x1', decision: 'promociona', grupo: 'c' }, { alumnoId: 'x2', decision: 'promociona' },
      { alumnoId: 'x3', decision: 'promociona' }, { alumnoId: 'x4', decision: 'promociona' }, { alumnoId: 'x5', decision: 'repite' },
    ], ids);
    expect(plan.matriculas).toEqual([
      { alumnoId: 'x1', claseId: 'n-1èr-C' }, { alumnoId: 'x3', claseId: 'n-5au-A' }, { alumnoId: 'x5', claseId: 'n-4au-A' },
    ]);
    expect(plan.archivados).toEqual(['x4']);
    expect(plan.errores.map(e => e.alumnoId)).toEqual(['x2', 'x6']);
    expect(plan.clases.filter(c => ['I3', 'I4', 'I5'].includes(c.nivel)).map(c => c.nombre)).toEqual(['I3 A', 'I3 B', 'I4 A', 'I4 B', 'I5 A', 'I5 B']);
    expect(plan.clases.find(c => c.id === 'n-4au-A')!.tutorId).toBe('d1');
  });
});
