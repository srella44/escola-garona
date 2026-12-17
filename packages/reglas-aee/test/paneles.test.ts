import { describe, expect, it } from 'vitest';
import {
  agendaMonitor, anularCobros, cifrasInscripcion, avanzarLiquidaciones, cobrarConceptos, conceptosPendientes, deudaVencida, familiasConDeuda,
  estadoLista, estadoPase, guardarLista, liquidacionesPorHacer, marcarSesion, mesMonitor, pagoSesion, plantilla, resumenLiquidacion, saldoConcepto, tareasAdmin,
  validarSubstituciones, type Actor, type EstadoAee, type Resultado,
} from '../src/index';
import { ADMIN, AHORA_DEMO, estadoInicial } from '../src/semilla';
const ok = (r: Resultado): EstadoAee => {
  if (!r.ok) throw new Error(r.mensaje);
  return r.estado;
};
const mon = (id: string): Actor => ({ id, nombre: id, admin: false });

describe('«Ara»: la clase de ahora sin elegir actividad', () => {
  const s = estadoInicial();
  it('en curso tiene prioridad; la acabada sin lista queda en el día', () => {
    const a = agendaMonitor(s, 'm-pau', AHORA_DEMO);
    expect(a.foco?.ses.id).toBe('a-robotica|2026-11-26|p2');
    expect(a.foco?.fase).toBe('en-curso');
    expect(a.hoy.map(x => x.fase)).toEqual(['lista-pendiente', 'en-curso']);
  });
  it('antes de empezar, la clase es «más tarde» y no se puede pasar lista', () => {
    const a = agendaMonitor(s, 'm-marta', { fecha: AHORA_DEMO.fecha, hora: '12:00' });
    expect(a.foco?.fase).toBe('mas-tarde');
  });
  it('pasar la lista la marca como hecha', () => {
    const id = 'a-psico-dj|2026-11-26|p1';
    expect(agendaMonitor(s, 'm-aina', AHORA_DEMO).foco?.fase).toBe('lista-pendiente');
    const cambios = Object.fromEntries(plantilla(s, s.sesiones.find(x => x.id === id)!).map(p => [p.alumno.id, 'PRESENT' as const]));
    const s2 = ok(guardarLista(s, id, cambios, mon('m-aina'), AHORA_DEMO));
    expect(agendaMonitor(s2, 'm-aina', AHORA_DEMO).foco?.fase).toBe('hecha');
  });
  it('un pase parcial sigue en curso, pendiente de administración y recuperable al día siguiente', () => {
    const ses = agendaMonitor(s, 'm-pau', AHORA_DEMO).foco!.ses;
    const filas = plantilla(s, ses);
    const monPau = mon('m-pau');
    const uno = filas[0].alumno.id;
    const parcial = ok(guardarLista(s, ses.id, { [uno]: 'ABSENT' }, monPau, AHORA_DEMO));
    expect(estadoLista(parcial, ses, AHORA_DEMO)).toBe('Lista passada'); // Criterio histórico de informes.
    expect(estadoPase(parcial, ses, AHORA_DEMO)).toBe('Lista parciau');
    expect(agendaMonitor(parcial, monPau.id, AHORA_DEMO).foco).toMatchObject({ ses: { id: ses.id }, fase: 'en-curso' });
    expect(tareasAdmin(parcial, AHORA_DEMO).listasHoy).toContainEqual(ses);
    const manana = { fecha: '2026-11-27', hora: '08:00' };
    expect(agendaMonitor(parcial, monPau.id, manana).listasPendientes).toContainEqual(ses);
    const resto = Object.fromEntries(filas.slice(1).map(f => [f.alumno.id, 'PRESENT' as const]));
    const completa = ok(guardarLista(parcial, ses.id, resto, monPau, AHORA_DEMO));
    expect(estadoPase(completa, ses, AHORA_DEMO)).toBe('Lista passada');
    expect(agendaMonitor(completa, monPau.id, manana).listasPendientes).not.toContainEqual(ses);
    expect(tareasAdmin(completa, AHORA_DEMO).listasHoy).not.toContainEqual(ses);
    const quitar = ok(guardarLista(completa, ses.id, { [uno]: 'Pendent' }, monPau, AHORA_DEMO));
    expect(estadoPase(quitar, ses, AHORA_DEMO)).toBe('Lista parciau');
    expect(estadoPase(quitar, { ...ses, tipo: 'Cancelada' }, AHORA_DEMO)).toBe('Anullada');
    expect(estadoPase(quitar, ses, { ...AHORA_DEMO, hora: '08:00' })).toBe('Futura');
  });
  it('lista las clases pasadas sin lista y las próximas, solo del monitor', () => {
    const a = agendaMonitor(s, 'm-marta', AHORA_DEMO);
    expect(a.listasPendientes.length).toBeGreaterThan(0);
    expect(a.listasPendientes.every(x => x.monitorId === 'm-marta' && x.fecha < AHORA_DEMO.fecha)).toBe(true);
    expect(a.proximas.length).toBeGreaterThan(0);
    expect(a.proximas.every(p => p.monitorId === 'm-marta' && p.fecha > AHORA_DEMO.fecha)).toBe(true);
  });
  it('el titular que cede la clase no la ve en «Ara»', () => {
    expect(agendaMonitor(s, 'm-jep', AHORA_DEMO).hoy).toHaveLength(0);
  });
});

describe('resumen del mes del monitor', () => {
  it('separa lo que se paga de lo que espera validación, con su importe estimado', () => {
    const s = estadoInicial();
    const m = mesMonitor(s, 'm-pau', '2026-11');
    expect(m.enEspera.map(x => x.ses.tipo)).toContain('Recuperacion');
    expect(m.estimadoEspera).toBeGreaterThan(0);
    expect(m.r.total).toBe(resumenLiquidacion(s, 'm-pau', '2026-11').total);
  });
});

describe('cobro en bloque («Crubar»)', () => {
  const s = estadoInicial();
  const [deudor] = familiasConDeuda(s, AHORA_DEMO);
  it('solo cuenta lo vencido: los meses futuros no son deuda', () => {
    const vencidos = conceptosPendientes(s, deudor.alumno.id, AHORA_DEMO);
    const todos = conceptosPendientes(s, deudor.alumno.id, AHORA_DEMO, true);
    expect(vencidos.every(x => x.c.periodo === 'annual' || x.c.periodo <= '2026-11')).toBe(true);
    expect(todos.length).toBeGreaterThanOrEqual(vencidos.length);
    expect(deudor.pendiente).toBe(vencidos.reduce((t, x) => t + x.pendiente, 0));
  });
  it('cobra todo lo vencido de una vez, es idempotente y se deshace anulando', () => {
    const ids = conceptosPendientes(s, deudor.alumno.id, AHORA_DEMO).map(x => x.c.id);
    const d = { conceptoIds: ids, fecha: AHORA_DEMO.fecha, metodo: 'Efectiu' as const, requestId: 'r-1' };
    const r = cobrarConceptos(s, d, ADMIN);
    if (!r.ok) throw new Error(r.mensaje);
    expect(deudaVencida(r.estado, deudor.alumno.id, AHORA_DEMO)).toBe(0);
    expect(r.cobroIds).toHaveLength(ids.length);
    const repetida = cobrarConceptos(r.estado, d, ADMIN);
    if (!repetida.ok) throw new Error(repetida.mensaje);
    expect(repetida.estado.cobros.length).toBe(r.estado.cobros.length);
    const deshecho = ok(anularCobros(r.estado, r.cobroIds, 'Desfèt', ADMIN));
    expect(deudaVencida(deshecho, deudor.alumno.id, AHORA_DEMO)).toBe(deudor.pendiente);
    expect(deshecho.registro.filter(x => x.accion === 'Pagament anullat')).toHaveLength(ids.length);
  });
  it('rechaza cargos exentos o sin pendiente', () => {
    const exento = s.conceptos.find(c => c.exento)!;
    expect(cobrarConceptos(s, { conceptoIds: [exento.id], fecha: AHORA_DEMO.fecha, metodo: 'Efectiu', requestId: 'r-2' }, ADMIN).ok).toBe(false);
    const pagado = s.conceptos.find(c => !c.exento && !c.anulado && saldoConcepto(s, c).pendiente === 0 && saldoConcepto(s, c).pagado > 0)!;
    expect(cobrarConceptos(s, { conceptoIds: [pagado.id], fecha: AHORA_DEMO.fecha, metodo: 'Efectiu', requestId: 'r-3' }, ADMIN).ok).toBe(false);
    expect(cobrarConceptos(s, { conceptoIds: [], fecha: AHORA_DEMO.fecha, metodo: 'Efectiu', requestId: 'r-4' }, ADMIN).ok).toBe(false);
  });
});

describe('tareas de la administración', () => {
  it('reúne validaciones, extras, pruebas, liquidaciones, deudas y configuración', () => {
    const t = tareasAdmin(estadoInicial(), AHORA_DEMO);
    expect(t.substituciones.map(x => x.id)).toContain('a-multiesport|2026-11-10|p1');
    expect(t.extras).toHaveLength(1);
    expect(t.pruebas).toHaveLength(1);
    expect(t.familias.length).toBeGreaterThan(0);
    expect(t.configuracion.some(x => x.includes('Quim Rius'))).toBe(true);
    const oct = t.liquidaciones.find(x => x.mes === '2026-10')!;
    expect(oct.porEstado.Revisada.sort()).toEqual(['m-marta', 'm-pau']);
    expect(t.liquidaciones.find(x => x.mes === '2026-11')?.porEstado.Enviada).toEqual(['m-jep']);
  });
  it('un mes pagado del todo deja de ser tarea', () => {
    const s = estadoInicial();
    const s2 = ok(avanzarLiquidaciones(s, '2026-10', ['m-marta', 'm-pau'], 'Pagada', ADMIN, { fechaPago: AHORA_DEMO.fecha }));
    expect(liquidacionesPorHacer(s2, AHORA_DEMO).some(x => x.mes === '2026-10')).toBe(false);
  });
});

describe('acciones en bloque respetan las reglas individuales', () => {
  it('validar varias sustituciones a la vez; un monitor no puede', () => {
    const s = ok(marcarSesion(estadoInicial(), 'a-multiesport|2026-11-13|p1', 'substitut', mon('m-marta'), 'm-nuri'));
    const ids = ['a-multiesport|2026-11-10|p1', 'a-multiesport|2026-11-13|p1'];
    expect(validarSubstituciones(s, ids, mon('m-marta')).ok).toBe(false);
    const s2 = ok(validarSubstituciones(s, ids, ADMIN));
    expect(ids.every(id => pagoSesion(s2, s2.sesiones.find(x => x.id === id)!).estado === 'pagable')).toBe(true);
  });
  it('avanzar el mes: no se salta pasos y salta (diciendo por qué) a quien tiene pendientes', () => {
    const s = estadoInicial();
    const ids = ['m-aina', 'm-marta', 'm-pau', 'm-nuri'];
    expect(avanzarLiquidaciones(s, '2026-11', ids, 'Revisada', ADMIN).ok).toBe(false);
    const s2 = ok(avanzarLiquidaciones(s, '2026-11', ids, 'Enviada', ADMIN, { hoy: AHORA_DEMO.fecha }));
    const r = avanzarLiquidaciones(s2, '2026-11', [...ids, 'm-jep'], 'Revisada', ADMIN);
    if (!r.ok) throw new Error(r.mensaje);
    // Pau tiene una clase extra por aprobar y Marta una sustitución sin validar (cede la sesión): Pau se salta.
    expect(r.saltadas?.map(x => x.monitorId)).toContain('m-pau');
    expect(resumenLiquidacion(r.estado, 'm-aina', '2026-11').estado).toBe('Revisada');
    expect(resumenLiquidacion(r.estado, 'm-pau', '2026-11').estado).toBe('Enviada');
  });
});

describe('cifras del inicio de la administración', () => {
  it('alumnado e inscripciones vigentes hoy (sin bajas, otras temporadas ni fuera de fechas)', () => {
    const s = estadoInicial();
    const c = cifrasInscripcion(s, AHORA_DEMO.fecha);
    expect(c.inscripcions).toBeGreaterThan(0);
    expect(c.alumnes).toBeGreaterThan(0);
    expect(c.alumnes).toBeLessThanOrEqual(c.inscripcions);
    const base = s.inscripciones.find(i => i.estado === 'Actiu' && i.temporadaId === s.temporada.id && i.inicio <= AHORA_DEMO.fecha && i.fin >= AHORA_DEMO.fecha)!;
    const otra = { ...s, inscripciones: [...s.inscripciones, { ...base, id: 'x1', alumnoId: 'a-nou' }, { ...base, id: 'x2', alumnoId: 'a-baixa', estado: 'Baixa' as const },
      { ...base, id: 'x3', alumnoId: 'a-vielha', temporadaId: 't-vielha' }, { ...base, id: 'x4', alumnoId: 'a-futur', inicio: '2099-01-01' }] };
    expect(cifrasInscripcion(otra, AHORA_DEMO.fecha)).toEqual({ alumnes: c.alumnes + 1, inscripcions: c.inscripcions + 1 });
  });
});
