import { describe, expect, it } from 'vitest';
import {
  activarTemporadaPreparada, copiarIban, csvActividades, csvAsistencia, csvLiquidaciones, csvMonitores, csvRegistro, csvSesiones, documentoLiquidacion,
  documentoResumenMes, editarAlumno, editarInscripcion, filasConMapeo, historialAsistenciaAlumno, importarAlumnos, informeAsistencia, normalizarNivel,
  parsearCsv, planTemporadaInicial, preverEdicionInscripcion, preverImportacion, pruebasDeAlumno, registrarCobro, resumenPlanTemporada, revelarIbanesMes,
  sugerirMapeo, validarNuevaTemporada, validarPlanTemporada, ENTIDAD_AEE_DEFECTO, nombreCursoSiguiente, fechasPropuestas,
  type EstadoAee, type Resultado, type Temporada,
} from '../src/index';
import { ADMIN, AHORA_DEMO, estadoInicial } from '../src/semilla';

const ok = (r: Resultado): EstadoAee => {
  if (!r.ok) throw new Error(r.mensaje);
  return r.estado;
};
const err = (r: Resultado) => {
  expect(r.ok).toBe(false);
  return r.ok ? '' : r.mensaje;
};
const mon = { id: 'm-aina', nombre: 'Aina Portet', admin: false };

describe('ficha del alumno: editar', () => {
  const s = estadoInicial();
  it('cambia nombre, grupo, curso y estado y deja el antes y el después en el registro', () => {
    const s1 = ok(editarAlumno(s, 'al-01', { nombre: '  Arnau   Exemple Nau ', clase: '2au B', nivel: '2au', estado: 'Baixa' }, ADMIN));
    expect(s1.alumnos.find(a => a.id === 'al-01')).toMatchObject({ nombre: 'Arnau Exemple Nau', clase: '2au B', nivel: '2au', estado: 'Baixa' });
    expect(s1.registro[0].accion).toBe('Ficha d’alumne modificada');
    expect(s1.registro[0].detalle).toContain('grop: I3 A → 2au B');
    expect(s1.registro[0].detalle).toContain('estat: Actiu → Baisha');
  });
  it('unicidad por nombre + grupo (sin acentos ni mayúsculas); sin cambios no anota; solo administración', () => {
    const otro = s.alumnos.find(a => a.id === 'al-02')!;
    expect(err(editarAlumno(s, 'al-01', { nombre: otro.nombre.toUpperCase(), clase: otro.clase, nivel: otro.nivel, estado: 'Actiu' }, ADMIN))).toMatch(/Ja i a un aute alumne/);
    const a = s.alumnos.find(x => x.id === 'al-01')!;
    const r = editarAlumno(s, 'al-01', { nombre: a.nombre, clase: a.clase, nivel: a.nivel, estado: a.estado }, ADMIN);
    expect(r.ok && r.estado).toBe(s);
    expect(err(editarAlumno(s, 'al-01', { nombre: 'X', clase: '', nivel: '', estado: 'Actiu' }, ADMIN))).toMatch(/obligatòris/);
    expect(err(editarAlumno(s, 'al-01', { nombre: 'X Y', clase: '1èr A', nivel: '1èr', estado: 'Actiu' }, mon))).toMatch(/administracion/);
  });
});

describe('IBAN: copiar y resumen con IBAN', () => {
  const s = estadoInicial();
  it('copiar deja «IBAN copiat»; el resumen del mes, «IBAN consultat (resum…)»', () => {
    expect(ok(copiarIban(s, 'm-aina', ADMIN)).registro[0]).toMatchObject({ accion: 'IBAN copiat', detalle: 'Aina Portet' });
    expect(err(copiarIban(s, 'm-quim', ADMIN))).toMatch(/non a IBAN/);
    expect(err(copiarIban(s, 'm-aina', mon))).toMatch(/administracion/);
    const r = ok(revelarIbanesMes(s, '2026-10', ['m-aina', 'm-jep', 'm-quim'], ADMIN));
    expect(r.registro[0]).toMatchObject({ accion: 'IBAN consultat (resum de transferéncies)', detalle: 'octobre 2026 · 2 monitor(s)' });
    expect(err(revelarIbanesMes(s, '2026-10', ['m-aina'], mon))).toMatch(/administracion/);
  });
});

describe('documentos de pago', () => {
  const s = estadoInicial();
  it('hoja de liquidación: entidad, monitor, líneas, total; IBAN enmascarado salvo en la versión con IBAN', () => {
    const d = documentoLiquidacion(s, 'm-aina', '2026-10', { entidad: ENTIDAD_AEE_DEFECTO, pie: 'Generat' });
    expect(d.titulo).toBe('Liquidacion de octobre 2026');
    expect(d.subtitulo).toBe('Aina Portet');
    expect(d.temporada).toBe('Cors 2026/27');
    expect(d.datos).toContainEqual(['IBAN', 'ES00 •••• •••• 0001']);
    expect(d.datos).toContainEqual(['Estat', 'Pagada']);
    expect(d.tablas[0].filas.length).toBeGreaterThan(0);
    expect(d.tablas.some(t => t.titulo === 'Ajustaments')).toBe(true);
    expect(d.total.v).toMatch(/€$/);
    expect(d.conIban).toBe(false);
    const c = documentoLiquidacion(s, 'm-aina', '2026-10', { entidad: ENTIDAD_AEE_DEFECTO, pie: 'Generat', iban: 'ES0000000000000000000001' });
    expect(c.datos).toContainEqual(['IBAN', 'ES00 0000 0000 0000 0000 0001']);
    expect(c.fichero).toBe('liquidacion-2026-10-aina-portet-damb-iban');
  });
  it('resumen del mes: una fila por monitor, total y estado; IBAN completo solo con `ibanes`', () => {
    const d = documentoResumenMes(s, '2026-10', { entidad: ENTIDAD_AEE_DEFECTO, pie: '' });
    const filas = d.tablas[0].filas;
    expect(filas.length).toBeGreaterThan(2);
    expect(filas.every(f => !/ES00 0000/.test(f[4]))).toBe(true);
    const c = documentoResumenMes(s, '2026-10', { entidad: ENTIDAD_AEE_DEFECTO, pie: '', ibanes: { 'm-aina': 'ES0000000000000000000001' } });
    expect(c.tablas[0].filas.find(f => f[0] === 'Aina Portet')![4]).toBe('ES00 0000 0000 0000 0000 0001');
    expect(c.conIban).toBe(true);
  });
});

describe('modificar una inscripción', () => {
  const s = estadoInicial();
  const insDe = (st: EstadoAee, al: string, act: string) => st.inscripciones.find(i => i.alumnoId === al && i.actividadId === act)!;
  it('nueva tarifa: actualiza los cargos sin pagar desde el mes actual; nunca los pagados; meses pasados sin pagar conservan su importe', () => {
    const ins = insDe(s, 'al-10', 'a-psico-dl');
    const d = { inicio: ins.inicio, fin: ins.fin, frecuencia: ins.frecuencia, importe: 1000, exento: false, motivo: 'Tarifa adaptada (demo)' };
    const pre = preverEdicionInscripcion(s, ins.id, d, AHORA_DEMO);
    if (!pre.ok) throw new Error(pre.mensaje);
    expect(pre.plan.actualizar.every(c => c.periodo >= '2026-11' && c.despues === 1000)).toBe(true);
    expect(pre.plan.actualizar.length).toBeGreaterThan(3);
    const r = editarInscripcion(s, ins.id, d, ADMIN, AHORA_DEMO);
    const s1 = ok(r);
    const cs = s1.conceptos.filter(c => c.inscripcionId === ins.id && !c.anulado);
    for (const c of cs) {
      const antes = s.conceptos.find(x => x.id === c.id)!;
      const pagado = s.cobros.some(x => x.conceptoId === c.id && !x.anulado);
      if (pagado || c.periodo < '2026-11') expect(c.importe).toBe(antes.importe);
      else expect(c.importe).toBe(1000);
    }
    expect(s1.inscripciones.find(i => i.id === ins.id)).toMatchObject({ importe: 1000, motivo: 'Tarifa adaptada (demo)' });
    expect(s1.registro[0].accion).toBe('Inscripcion modificada');
    // Tarifa distinta sin motivo → rechazo.
    expect(err(editarInscripcion(s, ins.id, { ...d, motivo: '' }, ADMIN, AHORA_DEMO))).toMatch(/motiu/);
  });
  it('fechas: alta más tarde anula los meses sin pagar que quedan fuera; los pagados no se tocan (aviso)', () => {
    const ins = insDe(s, 'al-10', 'a-psico-dl');
    const octubre = s.conceptos.find(c => c.inscripcionId === ins.id && c.periodo === '2026-10')!;
    const pagadoOct = s.cobros.some(x => x.conceptoId === octubre.id && !x.anulado);
    const r = editarInscripcion(s, ins.id, { inicio: '2026-12-01', fin: '2027-03-31', frecuencia: 'Mensuau', importe: 1250, exento: false, motivo: '' }, ADMIN, AHORA_DEMO);
    const s1 = ok(r);
    const oct = s1.conceptos.find(c => c.id === octubre.id)!;
    expect(oct.anulado).toBe(!pagadoOct);
    const abril = s1.conceptos.find(c => c.inscripcionId === ins.id && c.periodo === '2027-04')!;
    expect(abril.anulado).toBe(true);
    expect(s1.conceptos.filter(c => c.inscripcionId === ins.id && !c.anulado && c.periodo >= '2026-12').map(c => c.periodo)).toEqual(['2026-12', '2027-01', '2027-02', '2027-03']);
  });
  it('periodicidad: de mensual a por curso crea el cargo «cors» y anula los meses sin pagar', () => {
    const ins = insDe(s, 'al-06', 'a-escacs');
    const s1 = ok(editarInscripcion(s, ins.id, { inicio: ins.inicio, fin: ins.fin, frecuencia: 'Annau', exento: false, motivo: '' }, ADMIN, AHORA_DEMO));
    const vivos = s1.conceptos.filter(c => c.inscripcionId === ins.id && !c.anulado);
    expect(vivos.some(c => c.periodo === 'annual' && c.importe === 10000)).toBe(true);
    expect(vivos.filter(c => c.periodo !== 'annual').every(c => s.cobros.some(x => x.conceptoId === c.id && !x.anulado))).toBe(true);
  });
  it('exenta: cargos futuros a 0; con un pago nuevo el cargo ya no cambia; solapes rechazados', () => {
    const ins = insDe(s, 'al-11', 'a-psico-dl');
    const dic = s.conceptos.find(c => c.inscripcionId === ins.id && c.periodo === '2026-12')!;
    const s0 = ok(registrarCobro(s, { requestId: 'req-test-1', conceptoId: dic.id, importe: 500, fecha: '2026-11-26', metodo: 'Efectiu' }, ADMIN));
    const s1 = ok(editarInscripcion(s0, ins.id, { inicio: ins.inicio, fin: ins.fin, frecuencia: 'Mensuau', exento: true, motivo: 'Ajuda (demo)' }, ADMIN, AHORA_DEMO));
    expect(s1.conceptos.find(c => c.id === dic.id)).toMatchObject({ importe: 1250, exento: false });
    expect(s1.conceptos.find(c => c.inscripcionId === ins.id && c.periodo === '2027-01')).toMatchObject({ exento: true, importe: 0 });
    // Otra inscripción del mismo alumno en la misma actividad en fechas que se solaparían.
    const sBaja = ok(editarInscripcion(s, ins.id, { inicio: ins.inicio, fin: '2026-12-31', frecuencia: 'Mensuau', importe: 1250, exento: false, motivo: '' }, ADMIN, AHORA_DEMO));
    expect(sBaja.inscripciones.find(i => i.id === ins.id)!.fin).toBe('2026-12-31');
    const baja = s.inscripciones.find(i => i.estado === 'Baixa')!;
    expect(err(editarInscripcion(s, baja.id, { inicio: baja.inicio, fin: baja.fin, frecuencia: baja.frecuencia, exento: false, motivo: '' }, ADMIN, AHORA_DEMO))).toMatch(/actives/);
    expect(err(editarInscripcion(s, ins.id, { inicio: '2026-01-01', fin: ins.fin, frecuencia: 'Mensuau', exento: false, motivo: '' }, ADMIN, AHORA_DEMO))).toMatch(/temporada/);
    // Si la temporada se mueve después de inscribir, las fechas que no cambian siguen valiendo.
    const movida = { ...s, temporada: { ...s.temporada, inicio: '2026-10-07' } };
    expect(editarInscripcion(movida, ins.id, { inicio: ins.inicio, fin: ins.fin, frecuencia: 'Mensuau', importe: 1100, exento: false, motivo: 'Adaptada' }, ADMIN, AHORA_DEMO).ok).toBe(true);
  });
});

describe('importación de alumnado', () => {
  const s = estadoInicial();
  it('CSV con «;» o «,», comillas y BOM; mapeo sugerido por la cabecera; cursos normalizados', () => {
    expect(parsearCsv('\uFEFFNom;Grup\r\n"Exemple, Ana";3au A\r\n')).toEqual([['Nom', 'Grup'], ['Exemple, Ana', '3au A']]);
    expect(parsearCsv('a,b\n"x ""y""",2')).toEqual([['a', 'b'], ['x "y"', '2']]);
    expect(sugerirMapeo(['Nom', 'Cognoms', 'Classe', 'Curs', 'Activitat'])).toEqual({ nombre: 0, apellidos: 1, clase: 2, nivel: 3, actividad: 4 });
    expect(['P4', 'i5', '1r', '3º', '6è', 'Primer'].map(normalizarNivel)).toEqual(['I4', 'I5', '1èr', '3au', '6au', '1èr']);
    const filas = filasConMapeo([['Nom', 'Cognoms', 'Classe'], ['Nina', 'Exemple', '3au B'], ['', '', '']], { nombre: 0, apellidos: 1, clase: 2 });
    expect(filas).toEqual([{ nombre: 'Nina Exemple', clase: '3au B', nivel: '3au', actividad: '' }]);
  });
  it('vista previa: duplicados (fichero y base), errores y actividad', () => {
    const existente = s.alumnos[0];
    const filas = [
      { nombre: 'Nina Provatèra', clase: '3au B', nivel: '3au', actividad: 'escacs' },
      { nombre: 'nina provatera', clase: '3AU b', nivel: '3au', actividad: '' },
      { nombre: existente.nombre, clase: existente.clase, nivel: existente.nivel, actividad: 'Escacs' },
      { nombre: 'Sense Grop', clase: '', nivel: '', actividad: '' },
      { nombre: 'Leo Inventat', clase: '4au A', nivel: '4au', actividad: 'Natacion' },
    ];
    const p = preverImportacion(s, filas, { inscribirDesde: '2026-12-01' });
    expect(p.map(x => x.estado)).toEqual(['crear', 'repetit', 'existent', 'error', 'error']);
    expect(p[0]).toMatchObject({ actividadId: 'a-escacs', inscribir: true });
    expect(p[2]).toMatchObject({ alumnoId: existente.id, inscribir: true });
    expect(p[4].mensaje).toMatch(/desconeishuda/);
    // Sin fecha de inscripción, la actividad se ignora.
    expect(preverImportacion(s, filas)[4].estado).toBe('crear');
  });
  it('importar: crea y, si se pide, inscribe con la tarifa estándar; un resumen en el registro; todo o nada', () => {
    const filas = [
      { nombre: 'Nina Provatèra', clase: '3au B', nivel: '3au', actividad: 'Escacs' },
      { nombre: 'Leo Inventat', clase: '4au A', nivel: '4au', actividad: '' },
    ];
    const r = importarAlumnos(s, filas, { inscribirDesde: '2026-12-01' }, ADMIN);
    const s1 = ok(r);
    expect(s1.alumnos.length).toBe(s.alumnos.length + 2);
    const nina = s1.alumnos.find(a => a.nombre === 'Nina Provatèra')!;
    const ins = s1.inscripciones.find(i => i.alumnoId === nina.id)!;
    expect(ins).toMatchObject({ actividadId: 'a-escacs', frecuencia: 'Mensuau', inicio: '2026-12-01', importe: 1250 });
    expect(s1.registro[0]).toMatchObject({ accion: 'Importacion d’alumnes' });
    expect(r.ok && r.creados?.length).toBe(2);
    expect(err(importarAlumnos(s, filas, {}, mon))).toMatch(/administracion/);
    expect(err(importarAlumnos(s, [{ nombre: s.alumnos[1].nombre, clase: s.alumnos[1].clase, nivel: '', actividad: '' }], {}, ADMIN))).toMatch(/Arren per importar/);
  });
});

describe('exportaciones CSV e informe de asistencia', () => {
  const s = estadoInicial();
  it('BOM, «;», sin fórmulas, monitores sin IBAN', () => {
    const csvs = [csvSesiones(s, '2026-11-01', '2026-11-30'), csvActividades(s, AHORA_DEMO.fecha), csvMonitores(s), csvLiquidaciones(s, ['2026-10', '2026-11']),
      csvAsistencia(s, { desde: '2026-11', hasta: '2026-11' }), csvRegistro([{ at: '2026-11-26T10:00:00.000Z', quien: 'Admin', accion: '=HYPERLINK("x")', detalle: '+1' }])];
    for (const c of csvs) {
      expect(c.startsWith('\uFEFF')).toBe(true);
      expect(c.split('\r\n').length).toBeGreaterThan(1);
      expect(c.split('\r\n')[0]).toContain(';');
    }
    expect(csvs[2]).not.toMatch(/ES\d{4}/);
    expect(csvs[2]).toContain('Aina Portet;aina.portet;Monitor;Òc;15,00;Òc');
    expect(csvs[5]).toContain(`"'=HYPERLINK(""x"")";'+1`);
    expect(csvs[4].split('\r\n')[1]).toMatch(/^2026-11-\d\d;/);
  });
  it('informe de asistencia con filtros por actividad, meses y alumno', () => {
    const todo = informeAsistencia(s, { desde: '2026-10', hasta: '2026-11' }, AHORA_DEMO);
    expect(todo.presentes).toBeGreaterThan(0);
    expect(todo.porMes.map(m => m.mes)).toEqual(['2026-10', '2026-11']);
    const escacs = informeAsistencia(s, { desde: '2026-11', hasta: '2026-11', actividadId: 'a-escacs' }, AHORA_DEMO);
    expect(escacs.porActividad.map(a => a.actividadId)).toEqual(['a-escacs']);
    const al = todo.porAlumno[0].alumnoId;
    const uno = informeAsistencia(s, { desde: '2026-10', hasta: '2026-11', alumnoId: al }, AHORA_DEMO);
    expect(uno.porAlumno.map(a => a.alumnoId)).toEqual([al]);
    expect(uno.presentes + uno.ausentes).toBe(todo.porAlumno[0].presentes + todo.porAlumno[0].ausentes);
  });
  it('historial del alumno: asistencia por actividad con las últimas sesiones; pruebas', () => {
    const al = informeAsistencia(s, { desde: '2026-11', hasta: '2026-11' }, AHORA_DEMO).porAlumno[0].alumnoId;
    const h = historialAsistenciaAlumno(s, al, 3);
    expect(h.length).toBeGreaterThan(0);
    expect(h[0].ultimas.length).toBeLessThanOrEqual(3);
    expect(h[0].ultimas[0].fecha >= (h[0].ultimas.at(-1)?.fecha ?? '')).toBe(true);
    expect(pruebasDeAlumno(s, 'al-28').map(p => p.actividadId)).toEqual(['a-psico-dl']);
  });
});

describe('«Nau cors»: preparar y activar la temporada siguiente', () => {
  const s = estadoInicial();
  const nueva: Temporada = { id: 't-2728', nombre: 'Cors 2027/28', inicio: '2027-09-13', fin: '2028-06-21', config: s.temporada.config };
  it('validaciones y propuesta', () => {
    expect(nombreCursoSiguiente('Cors 2026/27', '2026-09-14')).toBe('Cors 2027/28');
    expect(fechasPropuestas(s.temporada)).toEqual({ inicio: '2027-09-13', fin: '2028-06-20' });
    expect(validarNuevaTemporada(s, nueva)).toBeNull();
    expect(validarNuevaTemporada(s, { ...nueva, inicio: '2027-06-01' })).toMatch(/dempús dera activa/);
    expect(validarNuevaTemporada(s, { ...nueva, fin: '2027-09-01' })).toMatch(/posterior/);
    const p = planTemporadaInicial(s);
    expect(validarPlanTemporada(s, p)).toBeNull();
    expect(p.actividades.find(a => a.actividadId === 'a-ceramica')!.mantener).toBe(false);
    // Multiesport: la asignación que acabó en octubre no se propone; la vigente, sí.
    expect(p.actividades.find(a => a.actividadId === 'a-multiesport')!.asignaciones).toEqual(['as-8']);
    expect(validarPlanTemporada(s, { ...p, config: { ...p.config, packIncluye: ['a-ceramica'] } })).toMatch(/pack/);
  });
  it('activar: la nueva pasa a activa con su configuración y tarifas; lo que no sigue acaba; nada económico se toca', () => {
    const p = planTemporadaInicial(s);
    p.actividades = p.actividades.map(a => (a.actividadId === 'a-teatre' ? { ...a, mantener: false, asignaciones: [] } : a.actividadId === 'a-escacs' ? { ...a, tarifas: { Mensuau: 1400, Annau: null } } : a));
    p.config = { ...p.config, cuotaSocio: 3500 };
    const res = resumenPlanTemporada(s, p, nueva);
    expect(res.acaban).toEqual(['a-teatre']);
    expect(res.asignacionesAcaban).toBe(1);
    const s1 = ok(activarTemporadaPreparada(s, nueva, p, ADMIN));
    expect(s1.temporada).toMatchObject({ id: 't-2728', config: { cuotaSocio: 3500 } });
    expect(s1.actividades.find(a => a.id === 'a-teatre')!.estado).toBe('Inactiva');
    expect(s1.actividades.find(a => a.id === 'a-escacs')).toMatchObject({ estado: 'Activa', inicio: null, fin: null });
    expect(s1.asignaciones.find(a => a.id === 'as-4')!.hasta).toBe(s.temporada.fin);
    expect(s1.asignaciones.find(a => a.id === 'as-3')!.hasta).toBeNull();
    expect(s1.tarifas.filter(t => t.temporadaId === 't-2728' && t.actividadId === 'a-escacs')).toEqual([
      { clave: 't-2728|a-escacs|Mensuau', temporadaId: 't-2728', actividadId: 'a-escacs', frecuencia: 'Mensuau', importe: 1400 },
    ]);
    expect(s1.tarifas.filter(t => t.temporadaId === s.temporada.id)).toEqual(s.tarifas);
    expect(s1.conceptos).toBe(s.conceptos);
    expect(s1.inscripciones).toBe(s.inscripciones);
    expect(s1.registro[0].accion).toBe('Temporada activada');
    expect(err(activarTemporadaPreparada(s, nueva, p, mon))).toMatch(/administracion/);
    expect(err(activarTemporadaPreparada(s, { ...nueva, inicio: '2027-06-20', fin: '2028-06-01' }, p, ADMIN))).toMatch(/dempús/);
  });
  it('una asignación que ya acabó y se elige vuelve desde el inicio de la nueva', () => {
    const p = planTemporadaInicial(s);
    p.actividades = p.actividades.map(a => (a.actividadId === 'a-multiesport' ? { ...a, asignaciones: [] } : a));
    // as-7 (Nuri, acabó en octubre) no es candidata: la candidata de la plaza 1 es la última (as-8).
    expect(validarPlanTemporada(s, { ...p, actividades: p.actividades.map(a => (a.actividadId === 'a-multiesport' ? { ...a, asignaciones: ['as-7'] } : a)) })).toMatch(/assignacion non valida/);
    const s1 = ok(activarTemporadaPreparada(s, nueva, p, ADMIN));
    expect(s1.asignaciones.find(a => a.id === 'as-8')!.hasta).toBe(s.temporada.fin);
  });
});
