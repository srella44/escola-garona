import { describe, expect, it } from 'vitest';
import {
  anadirAjuste, anadirNoLectivo, anularCobro, archivarAlumno, asignarMonitor, baixaInscripcion, cambiarEstadoLiquidacion, cambiarHorario,
  cambiarSocio, corregirHora, corregirLiquidacionPagada, crearAlumno, eliminarAlumno, enmascararIban, generarSesiones, guardarConfigTemporada,
  guardarLista, guardarMonitor, guardarSubstitucionTemporal, inscribir, marcarSesion, pagoSesion, plantilla, puedePasarLista,
  registrarClaseExtra, registrarCobro, resolverClaseExtra, resumenLiquidacion, revelarIban, revisarTarifas, saldoConcepto,
  validarSubstitucion, type Actor, type Resultado,
  activarCuenta, anadirPrueba, celdaCsv, csvCrubaments, generarCodigoActivacion, iniciarSesion, retirarPrueba, revisarPrueba, sesionesPrevistas,
  actividadesParaLista, PACK_ID, type EstadoAee,
} from '../src/index';
import { ADMIN, AHORA_DEMO, CODIGO_DEMO, INSTANTE_DEMO, PIN_DEMO, estadoInicial, estadoVacio } from '../src/semilla';

const ok = (r: Resultado): EstadoAee => {
  if (!r.ok) throw new Error(r.mensaje);
  return r.estado;
};
const err = (r: Resultado) => {
  expect(r.ok).toBe(false);
  return r.ok ? '' : r.mensaje;
};
const mon = (id: string): Actor => ({ id, nombre: id, admin: false });
const sesion = (s: EstadoAee, id: string) => s.sesiones.find(x => x.id === id)!;
/** Suma de lo que se paga en un mes a todos los monitores. */
const pagadoMes = (s: EstadoAee, mes: string) =>
  s.sesiones.filter(x => x.fecha.startsWith(mes)).map(x => pagoSesion(s, x)).filter(p => p.estado === 'pagable').reduce((t, p) => t + (p.importe ?? 0), 0);

describe('semilla y generación de sesiones', () => {
  const s = estadoInicial();
  it('la semilla cumple las reglas y no trae datos reales', () => {
    expect(s.sesiones.length).toBeGreaterThan(50);
    expect(new Set(s.sesiones.map(x => x.clave)).size).toBe(s.sesiones.length);
    for (const m of s.monitores) if (m.iban) expect(m.iban).toMatch(/^ES0{20}\d{2}$/);
  });
  it('generar es idempotente', () => {
    expect(generarSesiones(s, AHORA_DEMO)).toBe(s);
  });
  it('con ventana (`desde`) solo revisa esas fechas y el resultado coincide con la temporada entera', () => {
    const vacio = estadoInicial();
    const sinNov = { ...vacio, sesiones: vacio.sesiones.filter(x => x.fecha < '2026-11-01' || x.plaza === null) };
    const ventana = generarSesiones(sinNov, AHORA_DEMO, '2026-11-01');
    const nuevas = ventana.sesiones.filter(x => !sinNov.sesiones.includes(x));
    expect(nuevas.length).toBeGreaterThan(0);
    expect(nuevas.every(x => x.fecha >= '2026-11-01')).toBe(true);
    const todas = generarSesiones(sinNov, AHORA_DEMO);
    expect(todas.sesiones.map(x => x.clave).sort()).toEqual(ventana.sesiones.map(x => x.clave).sort());
  });
  it('con `generarId` las reglas usan ese generador (uuid en el servidor) y no tocan el contador', () => {
    let n = 0;
    const s0 = { ...estadoInicial(), generarId: (p: string) => `uuid-${p}-${++n}` };
    const s1 = ok(crearAlumno(s0, { nombre: 'Alumne Nau Exemple', clase: '3au A', nivel: '3au' }, ADMIN));
    expect(s1.alumnos.at(-1)!.id).toBe('uuid-al-1');
    expect(s1.secuencia).toBe(s0.secuencia);
    const s2 = ok(inscribir(s1, { alumnoId: 'uuid-al-1', actividadId: 'a-escacs', frecuencia: 'Mensuau', inicio: '2026-11-01', fin: '2026-12-31', exento: false, motivo: '' }, ADMIN));
    const ins = s2.inscripciones.at(-1)!;
    expect(ins.id).toMatch(/^uuid-i-/);
    expect(s2.conceptos.filter(c => c.inscripcionId === ins.id).every(c => c.id.startsWith('uuid-c-') && c.clave.includes(ins.id))).toBe(true);
  });
  it('nunca genera sesiones futuras ni en días no lectivos', () => {
    expect(s.sesiones.every(x => x.fecha <= AHORA_DEMO.fecha)).toBe(true);
    expect(s.sesiones.some(x => x.fecha === '2026-10-12' || x.fecha === '2026-11-20')).toBe(false);
  });
  it('un día no lectivo añadido después anula las sesiones intactas de meses abiertos', () => {
    const r = anadirNoLectivo(s, '2026-11-24', 'Vaga (demo)', ADMIN);
    const s2 = ok(r);
    const delDia = s2.sesiones.filter(x => x.fecha === '2026-11-24' && x.automatica);
    expect(delDia.length).toBeGreaterThan(0);
    expect(delDia.every(x => x.tipo === 'Cancelada' && pagoSesion(s2, x).importe === 0)).toBe(true);
    expect(generarSesiones(s2, AHORA_DEMO).sesiones.length).toBe(s2.sesiones.length);
  });
});

describe('clave de sesión estable (B-02/B-03)', () => {
  it('cambiar la hora de la actividad no duplica ni paga dos veces', () => {
    const s = estadoInicial();
    const antes = s.sesiones.filter(x => x.actividadId === 'a-psico-dl');
    const s2 = generarSesiones(ok(cambiarHorario(s, 'a-psico-dl', { desde: s.temporada.inicio, dias: [1], inicio: '17:00', fin: '18:00' }, ADMIN)), AHORA_DEMO);
    const despues = s2.sesiones.filter(x => x.actividadId === 'a-psico-dl');
    expect(despues.length).toBe(antes.length);
    expect(despues.filter(x => x.fecha.startsWith('2026-11')).every(x => x.inicio === '17:00')).toBe(true);
    // Octubre está liquidado (Revisada/Pagada): no se toca.
    expect(despues.filter(x => x.fecha.startsWith('2026-10')).every(x => x.inicio === '16:30')).toBe(true);
    expect(pagadoMes(s2, '2026-11')).toBe(pagadoMes(s, '2026-11'));
  });
  it('corregir la hora real de una sesión mantiene la clave y no reaparece la original', () => {
    const s = estadoInicial();
    const id = 'a-psico-dl|2026-11-23|p1';
    const s2 = generarSesiones(ok(corregirHora(s, id, '16:40', '17:40', ADMIN)), AHORA_DEMO);
    expect(s2.sesiones.length).toBe(s.sesiones.length);
    expect(sesion(s2, id).inicio).toBe('16:40');
    // Un cambio de horario posterior ya no pisa la sesión corregida a mano.
    const s3 = generarSesiones(ok(cambiarHorario(s2, 'a-psico-dl', { desde: '2026-11-01', dias: [1], inicio: '17:00', fin: '18:00' }, ADMIN)), AHORA_DEMO);
    expect(sesion(s3, id).inicio).toBe('16:40');
  });
});

describe('varios monitores por actividad, con vigencia', () => {
  const s = estadoInicial();
  it('cada plaza genera su sesión y cada monitor cobra la suya', () => {
    const rob = s.sesiones.filter(x => x.actividadId === 'a-robotica' && x.fecha === '2026-11-23');
    expect(rob.map(x => x.monitorId).sort()).toEqual(['m-marta', 'm-pau']);
    expect(rob.every(x => pagoSesion(s, x).estado === 'pagable')).toBe(true);
  });
  it('el cambio de monitor por fechas reparte las sesiones por vigencia', () => {
    const multi = s.sesiones.filter(x => x.actividadId === 'a-multiesport');
    expect(multi.filter(x => x.fecha <= '2026-10-31').every(x => x.titularId === 'm-nuri')).toBe(true);
    expect(multi.filter(x => x.fecha >= '2026-11-01').every(x => x.titularId === 'm-marta')).toBe(true);
  });
  it('no se pueden solapar dos monitores en la misma plaza', () => {
    err(asignarMonitor(s, { actividadId: 'a-robotica', monitorId: 'm-aina', plaza: 1, desde: '2026-12-01', hasta: null }, ADMIN));
    ok(asignarMonitor(s, { actividadId: 'a-robotica', monitorId: 'm-aina', plaza: 3, desde: '2026-12-01', hasta: null }, ADMIN));
  });
});

describe('una sesión se paga una vez, a quien la impartió', () => {
  it('sustitución temporal: cobra el sustituto, el titular la cede', () => {
    const s = estadoInicial();
    const x = sesion(s, 'a-escacs|2026-11-17|p1');
    expect(x.monitorId).toBe('m-pau');
    expect(pagoSesion(s, x)).toMatchObject({ estado: 'pagable', monitorId: 'm-pau', importe: 2000 });
    expect(resumenLiquidacion(s, 'm-jep', '2026-11').cedidas).toBeGreaterThan(0);
    expect(s.sesiones.filter(y => y.actividadId === 'a-escacs' && y.fecha === '2026-11-17')).toHaveLength(1);
  });
  it('una sustitución temporal nueva reasigna sesiones pasadas intactas de meses abiertos', () => {
    const s = estadoInicial();
    const s2 = generarSesiones(ok(guardarSubstitucionTemporal(s, { actividadId: 'a-psico-dl', plaza: 1, substitutoId: 'm-nuri', desde: '2026-11-01', hasta: '2026-11-15', dias: [], tarifaHora: 1800, observaciones: '' }, ADMIN)), AHORA_DEMO);
    const x = sesion(s2, 'a-psico-dl|2026-11-09|p1');
    expect(pagoSesion(s2, x)).toMatchObject({ estado: 'pagable', monitorId: 'm-nuri', importe: 1800 });
    expect(pagadoMes(s2, '2026-11') - pagadoMes(s, '2026-11')).toBe(2 * (1800 - 1500));
  });
  it('sustitución puntual marcada por el monitor: no cobra nadie hasta validar; luego el sustituto', () => {
    const s = estadoInicial();
    const id = 'a-multiesport|2026-11-10|p1';
    expect(pagoSesion(s, sesion(s, id)).estado).toBe('pendent-validacion');
    expect(resumenLiquidacion(s, 'm-nuri', '2026-11').pendientes).toBe(1);
    err(cambiarEstadoLiquidacion(ok(cambiarEstadoLiquidacion(s, 'm-nuri', '2026-11', 'Enviada', ADMIN)), 'm-nuri', '2026-11', 'Revisada', ADMIN));
    const s2 = ok(validarSubstitucion(s, id, ADMIN));
    expect(pagoSesion(s2, sesion(s2, id))).toMatchObject({ estado: 'pagable', monitorId: 'm-nuri' });
    expect(resumenLiquidacion(s2, 'm-marta', '2026-11').lineas.find(l => l.actividadId === 'a-multiesport')!.sesiones)
      .toBe(resumenLiquidacion(s, 'm-marta', '2026-11').lineas.find(l => l.actividadId === 'a-multiesport')!.sesiones);
  });
  it('clase anulada no la cobra nadie', () => {
    const s = ok(marcarSesion(estadoInicial(), 'a-teatre|2026-11-25|p1', 'anullada', ADMIN));
    expect(pagoSesion(s, sesion(s, 'a-teatre|2026-11-25|p1'))).toMatchObject({ estado: 'anullada', monitorId: null, importe: 0 });
  });
  it('el sustituto no puede ser un administrador puro ni el titular', () => {
    const s = estadoInicial();
    err(marcarSesion(s, 'a-teatre|2026-11-25|p1', 'substitut', ADMIN, 'm-admin'));
    err(marcarSesion(s, 'a-teatre|2026-11-25|p1', 'substitut', ADMIN, 'm-pau'));
  });
  it('un monitor no toca sesiones ajenas ni de un mes ya enviado', () => {
    const s = estadoInicial();
    err(marcarSesion(s, 'a-teatre|2026-11-25|p1', 'anullada', mon('m-aina')));
    err(marcarSesion(s, 'a-escacs|2026-11-03|p1', 'anullada', mon('m-jep')));
  });
});

describe('clases extra', () => {
  it('las de un monitor necesitan aprobación antes de pagarse', () => {
    let s = estadoInicial();
    const pend = s.sesiones.find(x => x.aprobacion === 'Pendenta')!;
    expect(pagoSesion(s, pend).estado).toBe('pendent-aprovacion');
    const antes = resumenLiquidacion(s, 'm-pau', '2026-11').total;
    s = ok(resolverClaseExtra(s, pend.id, true, ADMIN));
    expect(resumenLiquidacion(s, 'm-pau', '2026-11').total - antes).toBe(Math.round(1700 * 1.5));
  });
  it('refusada no se paga; la de la administración queda aprobada; no se admiten futuras ni actividades ajenas', () => {
    let s = estadoInicial();
    const pend = s.sesiones.find(x => x.aprobacion === 'Pendenta')!;
    s = ok(resolverClaseExtra(s, pend.id, false, ADMIN));
    expect(pagoSesion(s, sesion(s, pend.id)).estado).toBe('refusada');
    const base = { actividadId: 'a-teatre', fecha: '2026-11-23', inicio: '16:30', fin: '17:30', tipo: 'Extraordinària' as const, monitorId: 'm-pau', detalle: '' };
    const s2 = ok(registrarClaseExtra(s, base, ADMIN, AHORA_DEMO));
    expect(s2.sesiones.at(-1)!.aprobacion).toBe('Aprovada');
    err(registrarClaseExtra(s, { ...base, fecha: '2026-11-30' }, mon('m-pau'), AHORA_DEMO));
    err(registrarClaseExtra(s, { ...base, actividadId: 'a-psico-dl' }, mon('m-pau'), AHORA_DEMO));
    err(registrarClaseExtra(s2, base, ADMIN, AHORA_DEMO));
  });
});

describe('máquina de estados de la liquidación', () => {
  const s0 = estadoInicial();
  it('no se salta pasos', () => {
    err(cambiarEstadoLiquidacion(s0, 'm-aina', '2026-11', 'Revisada', ADMIN));
    err(cambiarEstadoLiquidacion(s0, 'm-aina', '2026-11', 'Pagada', ADMIN, { fechaPago: '2026-11-30' }));
    err(cambiarEstadoLiquidacion(s0, 'm-aina', '2026-11', 'Enviada', mon('m-aina')));
  });
  it('Revisada congela los importes y bloquea ajustes y cambios de sesiones', () => {
    let s = ok(cambiarEstadoLiquidacion(s0, 'm-aina', '2026-11', 'Enviada', ADMIN));
    s = ok(cambiarEstadoLiquidacion(s, 'm-aina', '2026-11', 'Revisada', ADMIN));
    const total = resumenLiquidacion(s, 'm-aina', '2026-11').total;
    s = ok(guardarMonitor(s, { id: 'm-aina', nombre: 'Aina Portet', usuario: 'aina.portet', rol: 'Monitor', activo: true, tarifaHora: 9900, iban: '' }, ADMIN));
    expect(resumenLiquidacion(s, 'm-aina', '2026-11').total).toBe(total);
    err(anadirAjuste(s, { monitorId: 'm-aina', mes: '2026-11', motivo: 'x', importe: 100 }, ADMIN));
    err(marcarSesion(s, 'a-psico-dl|2026-11-23|p1', 'anullada', ADMIN));
    expect(generarSesiones(s, AHORA_DEMO)).toBe(s);
  });
  it('Pagada exige fecha y no se reabre salvo corrección explícita con motivo, que queda registrada', () => {
    let s = ok(cambiarEstadoLiquidacion(s0, 'm-marta', '2026-10', 'Pagada', ADMIN, { fechaPago: '2026-11-28' }));
    err(cambiarEstadoLiquidacion(s0, 'm-marta', '2026-10', 'Pagada', ADMIN));
    err(cambiarEstadoLiquidacion(s, 'm-marta', '2026-10', 'Borrador', ADMIN));
    err(cambiarEstadoLiquidacion(s, 'm-marta', '2026-10', 'Enviada', ADMIN, { motivo: 'x' }));
    err(corregirLiquidacionPagada(s, 'm-marta', '2026-10', '', ADMIN, '2026-11-29'));
    s = ok(corregirLiquidacionPagada(s, 'm-marta', '2026-10', 'Error en ua ora (demo)', ADMIN, '2026-11-29'));
    const r = resumenLiquidacion(s, 'm-marta', '2026-10');
    expect(r.estado).toBe('Revisada');
    expect(r.congelado).toBe(true);
    expect(r.liq!.correcciones).toHaveLength(1);
    expect(s.registro[0].accion).toBe('Correccion de pagament');
  });
  it('reabrir Revisada → Enviada exige motivo y vuelve al cálculo en vivo', () => {
    err(cambiarEstadoLiquidacion(s0, 'm-pau', '2026-10', 'Enviada', ADMIN));
    const s = ok(cambiarEstadoLiquidacion(s0, 'm-pau', '2026-10', 'Enviada', ADMIN, { motivo: 'Revisar teatre' }));
    expect(resumenLiquidacion(s, 'm-pau', '2026-10').congelado).toBe(false);
  });
});

describe('precios por temporada y socios', () => {
  it('la cuota y el pack salen de la configuración de la temporada', () => {
    let s = estadoInicial();
    s = ok(guardarConfigTemporada(s, { ...s.temporada.config, cuotaSocio: 4200, precioPack: 21000 }, ADMIN));
    s = ok(cambiarSocio(s, 'al-12', true, {}, ADMIN));
    expect(s.conceptos.find(c => c.clave.endsWith('|al-12|member'))!.importe).toBe(4200);
    s = ok(inscribir(s, { alumnoId: 'al-28', actividadId: PACK_ID, inicio: '2026-12-01', exento: false, motivo: '' }, ADMIN));
    expect(s.conceptos.at(-1)!.importe).toBe(21000);
  });
  it('«Revisar tarifes» usa el precio esperado de la temporada', () => {
    const s = estadoInicial();
    expect(revisarTarifas(s)).toEqual([]);
    const s2 = ok(guardarConfigTemporada(s, { ...s.temporada.config, anualEsperado: 12000 }, ADMIN));
    expect(revisarTarifas(s2).length).toBe(5);
  });
  it('dejar de ser socio anula la cuota pendiente; con pagos se rechaza', () => {
    let s = estadoInicial();
    s = ok(cambiarSocio(s, 'al-27', true, {}, ADMIN));
    s = ok(cambiarSocio(s, 'al-27', false, {}, ADMIN));
    const c = s.conceptos.find(x => x.clave.endsWith('|al-27|member'))!;
    expect(c.anulado).toBe(true);
    expect(saldoConcepto(s, c).pendiente).toBe(0);
    s = ok(cambiarSocio(s, 'al-27', true, {}, ADMIN));
    expect(s.conceptos.filter(x => x.clave.endsWith('|al-27|member'))).toHaveLength(1);
    s = ok(registrarCobro(s, { requestId: 't1', conceptoId: c.id, importe: 1000, fecha: '2026-11-26', metodo: 'Efectiu' }, ADMIN));
    err(cambiarSocio(s, 'al-27', false, {}, ADMIN));
  });
  it('cuota adaptada o exenta exige motivo', () => {
    const s = estadoInicial();
    err(cambiarSocio(s, 'al-27', true, { exento: true }, ADMIN));
    err(cambiarSocio(s, 'al-27', true, { importe: 1500 }, ADMIN));
    ok(cambiarSocio(s, 'al-27', true, { importe: 1500, motivo: 'Dus germans' }, ADMIN));
  });
});

describe('inscripciones, cargos y pagos', () => {
  it('mensual genera un cargo por mes; anual uno; la clave incluye la inscripción', () => {
    let s = estadoInicial();
    s = ok(inscribir(s, { alumnoId: 'al-27', actividadId: 'a-escacs', frecuencia: 'Mensuau', inicio: '2026-12-01', exento: false, motivo: '' }, ADMIN));
    const ins = s.inscripciones.at(-1)!;
    const cs = s.conceptos.filter(c => c.inscripcionId === ins.id);
    expect(cs.map(c => c.periodo)).toEqual(['2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05']);
    expect(cs.every(c => c.clave.includes(`|${ins.id}|`) && c.importe === 1250)).toBe(true);
    // Reinscripción anual tras baja en la misma temporada: cargo nuevo, no reutiliza el anterior (B-13).
    s = ok(inscribir(s, { alumnoId: 'al-23', actividadId: 'a-teatre', frecuencia: 'Annau', inicio: '2026-12-01', fin: '2027-01-31', exento: false, motivo: '' }, ADMIN));
    const a1 = s.inscripciones.at(-1)!;
    s = ok(baixaInscripcion(s, a1.id, '2027-01-15', 'Prova', ADMIN));
    s = ok(inscribir(s, { alumnoId: 'al-23', actividadId: 'a-teatre', frecuencia: 'Annau', inicio: '2027-02-01', exento: false, motivo: '' }, ADMIN));
    expect(s.conceptos.filter(c => c.alumnoId === 'al-23' && c.actividadId === 'a-teatre' && c.periodo === 'annual' && !c.anulado)).toHaveLength(2);
  });
  it('sin solapes, sin archivados y motivo obligatorio en exención', () => {
    const s = estadoInicial();
    err(inscribir(s, { alumnoId: 'al-10', actividadId: 'a-psico-dl', frecuencia: 'Mensuau', inicio: '2026-12-01', exento: false, motivo: '' }, ADMIN));
    err(inscribir(s, { alumnoId: 'al-30', actividadId: 'a-escacs', frecuencia: 'Mensuau', inicio: '2026-12-01', exento: false, motivo: '' }, ADMIN));
    err(inscribir(s, { alumnoId: 'al-27', actividadId: 'a-escacs', frecuencia: 'Mensuau', inicio: '2026-12-01', exento: true, motivo: '' }, ADMIN));
    err(inscribir(s, { alumnoId: 'al-01', actividadId: 'a-psico-dj', frecuencia: 'Mensuau', inicio: '2026-12-01', exento: false, motivo: '' }, ADMIN));
    const s2 = ok(inscribir(s, { alumnoId: 'al-27', actividadId: 'a-escacs', frecuencia: 'Mensuau', inicio: '2026-12-01', exento: true, motivo: 'Ajuda (demo)' }, ADMIN));
    expect(s2.conceptos.at(-1)).toMatchObject({ importe: 0, exento: true, original: 1250 });
  });
  it('pagos: ≤ pendiente, idempotentes por petición y anulables con motivo', () => {
    let s = estadoInicial();
    s = ok(inscribir(s, { alumnoId: 'al-27', actividadId: 'a-escacs', frecuencia: 'Mensuau', inicio: '2026-12-01', exento: false, motivo: '' }, ADMIN));
    const c = s.conceptos.at(-1)!;
    err(registrarCobro(s, { requestId: 'r1', conceptoId: c.id, importe: 1251, fecha: '2026-11-26', metodo: 'Efectiu' }, ADMIN));
    s = ok(registrarCobro(s, { requestId: 'r1', conceptoId: c.id, importe: 1250, fecha: '2026-11-26', metodo: 'Efectiu' }, ADMIN));
    const n = s.cobros.length;
    s = ok(registrarCobro(s, { requestId: 'r1', conceptoId: c.id, importe: 1250, fecha: '2026-11-26', metodo: 'Efectiu' }, ADMIN));
    expect(s.cobros.length).toBe(n);
    expect(saldoConcepto(s, c).estado).toBe('Pagat');
    err(anularCobro(s, s.cobros.at(-1)!.id, '', ADMIN));
    s = ok(anularCobro(s, s.cobros.at(-1)!.id, 'Error', ADMIN));
    expect(saldoConcepto(s, c).estado).toBe('Pendent');
  });
  it('la baja anula los meses posteriores sin pagos y avisa de los pagados', () => {
    let s = estadoInicial();
    s = ok(inscribir(s, { alumnoId: 'al-27', actividadId: 'a-escacs', frecuencia: 'Mensuau', inicio: '2026-12-01', exento: false, motivo: '' }, ADMIN));
    const ins = s.inscripciones.at(-1)!;
    const marzo = s.conceptos.find(c => c.inscripcionId === ins.id && c.periodo === '2027-03')!;
    s = ok(registrarCobro(s, { requestId: 'r2', conceptoId: marzo.id, importe: 1250, fecha: '2026-11-26', metodo: 'Efectiu' }, ADMIN));
    const r = baixaInscripcion(s, ins.id, '2027-01-20', 'Cambi', ADMIN);
    expect(r.ok && r.aviso).toMatch(/ja pagadi/);
    s = ok(r);
    const vivos = s.conceptos.filter(c => c.inscripcionId === ins.id && !c.anulado).map(c => c.periodo);
    expect(vivos).toEqual(['2026-12', '2027-01', '2027-03']);
  });
});

describe('censo propio: archivar frente a eliminar', () => {
  it('con historia solo se archiva; sin historia se elimina', () => {
    let s = estadoInicial();
    err(eliminarAlumno(s, 'al-29', ADMIN));
    s = ok(eliminarAlumno(s, 'al-30', ADMIN));
    expect(s.alumnos.some(a => a.id === 'al-30')).toBe(false);
    err(crearAlumno(s, { nombre: 'arnau exemple', clase: 'I3 A', nivel: 'I3' }, ADMIN));
    s = ok(archivarAlumno(s, 'al-27', true, ADMIN));
    err(inscribir(s, { alumnoId: 'al-27', actividadId: 'a-escacs', frecuencia: 'Mensuau', inicio: '2026-12-01', exento: false, motivo: '' }, ADMIN));
  });
});

describe('pase de lista', () => {
  const s = estadoInicial();
  it('el sustituto (temporal o puntual) pasa lista; el titular que la cede no', () => {
    const hoy = sesion(s, 'a-escacs|2026-11-26|p1');
    expect(puedePasarLista(s, hoy, mon('m-pau'), AHORA_DEMO).ok).toBe(true);
    expect(puedePasarLista(s, hoy, mon('m-jep'), AHORA_DEMO).ok).toBe(false);
    const puntual = sesion(s, 'a-multiesport|2026-11-10|p1');
    expect(puedePasarLista(s, puntual, mon('m-nuri'), AHORA_DEMO).ok).toBe(true);
  });
  it('no se abre antes de la hora de inicio', () => {
    const rob = sesion(s, 'a-robotica|2026-11-26|p1');
    expect(puedePasarLista(s, rob, mon('m-marta'), { fecha: AHORA_DEMO.fecha, hora: '17:00' }).ok).toBe(false);
    expect(puedePasarLista(s, rob, mon('m-marta'), AHORA_DEMO).ok).toBe(true);
  });
  it('guarda solo alumnos de la plantilla y solo lo cambiado', () => {
    const id = 'a-escacs|2026-11-26|p1';
    const roster = plantilla(s, sesion(s, id));
    expect(roster.length).toBeGreaterThan(3);
    expect(roster.every(r => r.estado === 'Pendent')).toBe(true);
    err(guardarLista(s, id, { 'al-01': 'PRESENT' }, mon('m-pau'), AHORA_DEMO));
    const s2 = ok(guardarLista(s, id, { [roster[0].alumno.id]: 'PRESENT', [roster[1].alumno.id]: 'ABSENT' }, mon('m-pau'), AHORA_DEMO));
    const despues = plantilla(s2, sesion(s2, id));
    expect(despues.filter(r => r.estado !== 'Pendent')).toHaveLength(2);
    expect(s2.asistencias.length - s.asistencias.length).toBe(2);
  });
  it('el pack da acceso a la lista de las actividades incluidas', () => {
    const r = plantilla(s, sesion(s, 'a-psico-dj|2026-11-26|p1')).map(x => x.alumno.id);
    expect(r).toContain('al-01');
  });
});

describe('IBAN', () => {
  it('se muestra enmascarado y revelarlo queda registrado', () => {
    const s = estadoInicial();
    expect(enmascararIban('ES0000000000000000000004')).toBe('ES00 •••• •••• 0004');
    const s2 = ok(revelarIban(s, 'm-marta', ADMIN));
    expect(s2.registro[0]).toMatchObject({ accion: 'IBAN consultat', detalle: 'Marta Sòla' });
    err(revelarIban(s, 'm-marta', mon('m-marta')));
  });
});

describe('estado vacío', () => {
  it('sin asignaciones no se genera nada', () => {
    const s = { ...estadoVacio(), asignaciones: [] };
    expect(generarSesiones(s, AHORA_DEMO).sesiones).toHaveLength(0);
  });
});

describe('acceso sin lista pública de usuarios', () => {
  const s = estadoInicial();
  it('mismo error para usuario inexistente, sin activar o PIN erróneo', () => {
    const a = iniciarSesion(s, 'nadie.demo', PIN_DEMO, INSTANTE_DEMO);
    const b = iniciarSesion(s, 'quim.rius', PIN_DEMO, INSTANTE_DEMO);
    const c = iniciarSesion(s, 'pau.arjo', '0000', INSTANTE_DEMO);
    expect(!a.ok && !b.ok && !c.ok).toBe(true);
    if (!a.ok && !b.ok && !c.ok) expect(new Set([a.mensaje, b.mensaje, c.mensaje]).size).toBe(1);
    const ok1 = iniciarSesion(s, ' Pau.Arjo ', PIN_DEMO, INSTANTE_DEMO);
    expect(ok1.ok && ok1.monitorId).toBe('m-pau');
  });
  it('bloquea tras 5 fallos, también con el PIN correcto', () => {
    let e = s;
    for (let i = 0; i < 5; i++) e = iniciarSesion(e, 'pau.arjo', '1111', INSTANTE_DEMO).estado;
    expect(iniciarSesion(e, 'pau.arjo', PIN_DEMO, INSTANTE_DEMO).ok).toBe(false);
  });
  it('primer acceso con código de un solo uso y PIN no trivial', () => {
    expect(activarCuenta(s, 'quim.rius', '000000', '2468', '2468', INSTANTE_DEMO).ok).toBe(false);
    expect(activarCuenta(s, 'quim.rius', CODIGO_DEMO, '1234', '1234', INSTANTE_DEMO).ok).toBe(false);
    expect(activarCuenta(s, 'quim.rius', CODIGO_DEMO, '2468', '2469', INSTANTE_DEMO).ok).toBe(false);
    const r = activarCuenta(s, 'quim.rius', CODIGO_DEMO, '2468', '2468', INSTANTE_DEMO);
    if (!r.ok) throw new Error(r.mensaje);
    expect(iniciarSesion(r.estado, 'quim.rius', '2468', INSTANTE_DEMO).ok).toBe(true);
    expect(activarCuenta(r.estado, 'quim.rius', CODIGO_DEMO, '1357', '1357', INSTANTE_DEMO).ok).toBe(false);
  });
  it('un código nuevo de la administración anula el PIN anterior', () => {
    const e = ok(generarCodigoActivacion(s, 'm-marta', '135790', ADMIN, INSTANTE_DEMO));
    expect(iniciarSesion(e, 'marta.sola', PIN_DEMO, INSTANTE_DEMO).ok).toBe(false);
    expect(activarCuenta(e, 'marta.sola', '135790', '8642', '8642', INSTANTE_DEMO).ok).toBe(true);
    err(generarCodigoActivacion(s, 'm-marta', '135790', mon('m-pau'), INSTANTE_DEMO));
  });
});

describe('alumnos a prueba', () => {
  it('entran en la lista sin inscripción ni cuota, y avisan a la administración', () => {
    let s = estadoInicial();
    const id = 'a-escacs|2026-11-26|p1';
    const conceptos = s.conceptos.length;
    err(anadirPrueba(s, id, 'al-27', mon('m-jep'), AHORA_DEMO));
    err(anadirPrueba(s, 'a-robotica|2026-11-26|p1', 'al-27', mon('m-marta'), { fecha: AHORA_DEMO.fecha, hora: '17:00' }));
    err(anadirPrueba(s, id, 'al-30', mon('m-pau'), AHORA_DEMO));
    s = ok(anadirPrueba(s, id, 'al-27', mon('m-pau'), AHORA_DEMO));
    expect(s.conceptos.length).toBe(conceptos);
    expect(plantilla(s, s.sesiones.find(x => x.id === id)!).find(x => x.alumno.id === 'al-27')!.prueba).toBe(true);
    s = ok(guardarLista(s, id, { 'al-27': 'PRESENT' }, mon('m-pau'), AHORA_DEMO));
    const pr = s.pruebas.find(p => p.alumnoId === 'al-27')!;
    expect(pr.estado).toBe('Pendent');
    const s2 = ok(revisarPrueba(s, pr.id, 'Inscrit', ADMIN, { alumnoId: 'al-27', actividadId: 'a-escacs', frecuencia: 'Mensuau', inicio: '2026-12-01', exento: false, motivo: '' }));
    expect(s2.inscripciones.some(i => i.alumnoId === 'al-27' && i.actividadId === 'a-escacs')).toBe(true);
    err(revisarPrueba(s2, pr.id, 'Descartat', ADMIN));
    const s3 = ok(retirarPrueba(s, id, 'al-27', mon('m-pau'), AHORA_DEMO));
    expect(plantilla(s3, s3.sesiones.find(x => x.id === id)!).some(x => x.alumno.id === 'al-27')).toBe(false);
  });
});

describe('calendario y pase de lista', () => {
  const s = estadoInicial();
  it('las previstas son futuras, no duplican las generadas y respetan días no lectivos', () => {
    const p = sesionesPrevistas(s, '2026-11-01', '2026-12-31', AHORA_DEMO);
    expect(p.every(x => x.fecha > AHORA_DEMO.fecha)).toBe(true);
    expect(p.some(x => x.actividadId === 'a-escacs' && x.fecha === '2026-12-01' && x.monitorId === 'm-pau')).toBe(true);
    expect(p.some(x => x.actividadId === 'a-escacs' && x.fecha === '2026-12-08' && x.monitorId === 'm-jep')).toBe(true);
    const s2 = ok(anadirNoLectivo(s, '2026-12-01', 'Hèsta (demo)', ADMIN));
    expect(sesionesPrevistas(s2, '2026-12-01', '2026-12-01', AHORA_DEMO)).toHaveLength(0);
  });
  it('el monitor ve sus actividades y las que cubre como sustituto', () => {
    const ids = actividadesParaLista(s, mon('m-pau'), AHORA_DEMO).map(a => a.id).sort();
    expect(ids).toEqual(['a-escacs', 'a-robotica', 'a-teatre']);
    expect(actividadesParaLista(s, mon('m-nuri'), AHORA_DEMO).map(a => a.id)).toContain('a-multiesport');
  });
});

describe('CSV', () => {
  it('protege contra fórmulas, usa «;», CRLF y BOM', () => {
    expect(celdaCsv('=SUMA(A1)')).toBe("'=SUMA(A1)");
    expect(celdaCsv('a;b')).toBe('"a;b"');
    const csv = csvCrubaments(estadoInicial());
    expect(csv.startsWith('\uFEFFAlumne;')).toBe(true);
    expect(csv.includes('\r\n')).toBe(true);
  });
});
