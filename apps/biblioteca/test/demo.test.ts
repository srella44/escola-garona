import { describe, expect, it } from 'vitest';
import { HOY, estadoInicial, type EstadoDemo } from '../src/demo/datos';
import { PATRONES, anchosCode128, valoresCode128B } from '../src/code128';
import {
  FILTROS_VACIOS, activos, anularPrestamoEn, catalogo, decidirLectura, devolverEn, identificarEn, prestarEn, properaTornada, renovarEn,
  vencidosPorGrupo, crearIncidencia, devolver, disponibilidad, ejemplar, identificar, prestamoActivoDe,
  leerCodigoQuiosco, prestar, reactivarEjemplar, registrarLectura, renovar, resolverIncidencia, resumenInventario, sinopsisPublica, sumarDias,
  valorar, verificarSinopsis,
} from '../src/demo/logica';

const Q4 = 'q-4au';
const QG = 'q-generau';
const ok = <T extends { ok: boolean }>(r: T) => { expect(r.ok, JSON.stringify(r)).toBe(true); return r as Extract<T, { ok: true }>; };
const ko = (r: { ok: boolean; codigo?: string }, codigo: string) => { expect(r.ok).toBe(false); expect(r.codigo).toBe(codigo); };

describe('datos de la demo coherentes', () => {
  const s = estadoInicial();
  it('códigos de ejemplar únicos', () => {
    const codigos = s.ejemplares.map(e => e.codigo);
    expect(new Set(codigos).size).toBe(codigos.length);
  });
  it('como mucho un préstamo activo por ejemplar y ejemplares prestados coherentes', () => {
    const activosPorEj = new Map<string, number>();
    for (const p of s.prestamos.filter(p => p.estado === 'activo')) activosPorEj.set(p.ejemplarId, (activosPorEj.get(p.ejemplarId) ?? 0) + 1);
    expect([...activosPorEj.values()].every(n => n === 1)).toBe(true);
    for (const e of s.ejemplares) expect(e.estado === 'prestado', e.codigo).toBe(activosPorEj.has(e.id));
  });
  it('ningún lector supera el límite de su biblioteca', () => {
    for (const l of s.lectores) expect(activos(s, l.id).length).toBeLessThanOrEqual(3);
  });
});

describe('préstamo', () => {
  it('presta por código de ejemplar, con vencimiento a 21 días y auditoría del quiosco', () => {
    const s = estadoInicial();
    const r = ok(prestar(s, { quioscoId: QG, carnet: 'eg-000104', codigoEjemplar: ' gen-000002 ', hoy: HOY }));
    expect(r.prestamo.vence).toBe(sumarDias(HOY, 21));
    expect(r.prestamo.id).toMatch(/^PR-[0-9A-F]{8}$/);
    expect(ejemplar(r.estado, 'e-generau-2').estado).toBe('prestado');
    expect(r.estado.auditoria[0]).toMatchObject({ actor: 'Quiòsc generau', accion: 'Prèstec creat' });
  });
  it('libros sin ISBN se prestan con el código del ejemplar', () => {
    const s = estadoInicial();
    ok(prestar(s, { quioscoId: QG, carnet: 'EG-000104', codigoEjemplar: 'GEN-000006', hoy: HOY }));
  });
  it('un préstamo vencido bloquea en cualquier quiosco', () => {
    const s = estadoInicial();
    // B. Còsta tiene un vencido en 4au; tampoco puede prestar en 4au ni identificarse como apto.
    ko(prestar(s, { quioscoId: Q4, carnet: 'EG-000102', codigoEjemplar: '4AU-000002', hoy: HOY }), 'PRESTECS_VENCUDI');
    // Un docente con vencido en 4au tampoco puede en generau.
    const s2: EstadoDemo = { ...s, prestamos: s.prestamos.map(p => p.id === 'PR-1A2B3C03' ? { ...p, vence: '2026-11-20' } : p) };
    ko(prestar(s2, { quioscoId: QG, carnet: 'EG-000201', codigoEjemplar: 'GEN-000002', hoy: HOY }), 'PRESTECS_VENCUDI');
    const id = identificar(s, QG, 'EG-000102', HOY);
    expect(id.ok && id.puedePrestar).toBe(false);
  });
  it('el día del vencimiento todavía no bloquea', () => {
    const s = estadoInicial();
    // G. Lacasa vence hoy: no está vencido.
    ok(prestar(s, { quioscoId: QG, carnet: 'EG-000107', codigoEjemplar: 'GEN-000002', hoy: HOY }));
  });
  it('el límite cuenta los préstamos de las dos bibliotecas', () => {
    const s = estadoInicial();
    // M. Arrèu: 1 en 4au + 2 en generau = 3.
    ko(prestar(s, { quioscoId: Q4, carnet: 'EG-000201', codigoEjemplar: '4AU-000002', hoy: HOY }), 'LIMIT');
    ko(prestar(s, { quioscoId: QG, carnet: 'EG-000201', codigoEjemplar: 'GEN-000002', hoy: HOY }), 'LIMIT');
    // Al devolver uno en generau, ya puede prestar en 4au.
    const d = ok(devolver(s, { quioscoId: QG, codigoEjemplar: 'GEN-000003', hoy: HOY }));
    ok(prestar(d.estado, { quioscoId: Q4, carnet: 'EG-000201', codigoEjemplar: '4AU-000002', hoy: HOY }));
  });
  it('permisos por curso: 4au solo para 4au; generau según permiso del curso', () => {
    const s = estadoInicial();
    ok(prestar(s, { quioscoId: Q4, carnet: 'EG-000108', codigoEjemplar: '4AU-000002', hoy: HOY })); // 4au en 4au
    ko(prestar(s, { quioscoId: Q4, carnet: 'EG-000104', codigoEjemplar: '4AU-000002', hoy: HOY }), 'SENSE_PERMIS'); // 6au en 4au
    ko(prestar(s, { quioscoId: QG, carnet: 'EG-000108', codigoEjemplar: 'GEN-000002', hoy: HOY }), 'SENSE_PERMIS'); // 4au sin permiso en generau
    ko(prestar(s, { quioscoId: QG, carnet: 'EG-000105', codigoEjemplar: 'GEN-000002', hoy: HOY }), 'SENSE_PERMIS'); // 3au
    ok(prestar(s, { quioscoId: QG, carnet: 'EG-000202', codigoEjemplar: 'GEN-000002', hoy: HOY })); // docente
    // Si se cierra el alumnado en generau, ni 6au puede.
    const cerrada: EstadoDemo = { ...s, bibliotecas: s.bibliotecas.map(b => b.id === 'generau' ? { ...b, permiteAlumnado: false } : b) };
    ko(prestar(cerrada, { quioscoId: QG, carnet: 'EG-000104', codigoEjemplar: 'GEN-000002', hoy: HOY }), 'SENSE_PERMIS');
    // B3 arreglado: activar alumnado en 4au sin permisos no quita el derecho al alumnado de 4au.
    const b3: EstadoDemo = { ...s, bibliotecas: s.bibliotecas.map(b => b.id === '4au' ? { ...b, permiteAlumnado: true } : b) };
    ok(prestar(b3, { quioscoId: Q4, carnet: 'EG-000108', codigoEjemplar: '4AU-000002', hoy: HOY }));
  });
  it('un préstamo activo por ejemplar, aunque el estado guardado diga disponible', () => {
    const s = estadoInicial();
    const r = ok(prestar(s, { quioscoId: QG, carnet: 'EG-000104', codigoEjemplar: 'GEN-000002', hoy: HOY }));
    ko(prestar(r.estado, { quioscoId: QG, carnet: 'EG-000202', codigoEjemplar: 'GEN-000002', hoy: HOY }), 'JA_PRESTAT');
    // Estado inconsistente (carrera B8): el ejemplar figura disponible pero tiene préstamo activo.
    const raro: EstadoDemo = { ...r.estado, ejemplares: r.estado.ejemplares.map(e => e.id === 'e-generau-2' ? { ...e, estado: 'disponible' } : e) };
    ko(prestar(raro, { quioscoId: QG, carnet: 'EG-000202', codigoEjemplar: 'GEN-000002', hoy: HOY }), 'JA_PRESTAT');
  });
  it('rechaza ejemplar de otra biblioteca, con incidencia, pendiente de colocar, carnet inactivo y quiosco no autorizado', () => {
    const s = estadoInicial();
    ko(prestar(s, { quioscoId: Q4, carnet: 'EG-000108', codigoEjemplar: 'GEN-000002', hoy: HOY }), 'AUTA_BIBLIOTECA');
    ko(prestar(s, { quioscoId: QG, carnet: 'EG-000104', codigoEjemplar: 'GEN-000008', hoy: HOY }), 'INCIDENCIA_DUBERTA');
    ko(prestar(s, { quioscoId: QG, carnet: 'EG-000104', codigoEjemplar: 'GEN-000012', hoy: HOY }), 'NON_DISPONIBLE');
    ko(prestar(s, { quioscoId: QG, carnet: 'EG-000106', codigoEjemplar: 'GEN-000002', hoy: HOY }), 'CARNET_INACTIU');
    const revocado: EstadoDemo = { ...s, quioscos: s.quioscos.map(q => ({ ...q, autorizado: false })) };
    ko(prestar(revocado, { quioscoId: QG, carnet: 'EG-000104', codigoEjemplar: 'GEN-000002', hoy: HOY }), 'QUIOSC_NON_AUTORIZAT');
    ko(devolver(revocado, { quioscoId: QG, codigoEjemplar: 'GEN-000003', hoy: HOY }), 'QUIOSC_NON_AUTORIZAT');
  });
});

describe('prórroga', () => {
  it('una sola prórroga, sumada al vencimiento anterior', () => {
    const s = estadoInicial();
    const r = ok(renovar(s, { quioscoId: Q4, carnet: 'EG-000101', prestamoId: 'PR-1A2B3C01', hoy: HOY }));
    expect(r.prestamo.vence).toBe(sumarDias('2026-12-07', 7));
    expect(r.prestamo.prorrogas).toBe(1);
    ko(renovar(r.estado, { quioscoId: Q4, carnet: 'EG-000101', prestamoId: 'PR-1A2B3C01', hoy: HOY }), 'MAXIM_PRORROGUES');
  });
  it('no se prorroga un vencido ni desde otro quiosco ni un préstamo ajeno', () => {
    const s = estadoInicial();
    ko(renovar(s, { quioscoId: Q4, carnet: 'EG-000102', prestamoId: 'PR-1A2B3C02', hoy: HOY }), 'VENCUT');
    ko(renovar(s, { quioscoId: QG, carnet: 'EG-000101', prestamoId: 'PR-1A2B3C01', hoy: HOY }), 'AUTA_BIBLIOTECA');
    ko(renovar(s, { quioscoId: Q4, carnet: 'EG-000108', prestamoId: 'PR-1A2B3C01', hoy: HOY }), 'PRESTEC_DESCONEGUT');
    // el mismo día del vencimiento sí (si le quedan prórrogas)
    ok(renovar(s, { quioscoId: QG, carnet: 'EG-000202', prestamoId: 'PR-1A2B3C08', hoy: '2026-11-28' }));
  });
});

describe('devolución e incidencias', () => {
  it('generau va al punto de retorno; 4au directo a la estantería', () => {
    const s = estadoInicial();
    const g = ok(devolver(s, { quioscoId: QG, codigoEjemplar: 'GEN-000003', hoy: HOY }));
    expect(g.ejemplar.estado).toBe('pendienteColocar');
    expect(prestamoActivoDe(g.estado, 'e-generau-3')).toBeUndefined();
    const c = ok(devolver(s, { quioscoId: Q4, codigoEjemplar: '4AU-000001', hoy: HOY }));
    expect(c.ejemplar.estado).toBe('disponible');
    ko(devolver(s, { quioscoId: Q4, codigoEjemplar: 'GEN-000003', hoy: HOY }), 'AUTA_BIBLIOTECA');
    ko(devolver(s, { quioscoId: Q4, codigoEjemplar: '4AU-000002', hoy: HOY }), 'NON_PRESTAT');
  });
  it('devolver con incidencia abierta deja el ejemplar fuera de circulación', () => {
    const s = estadoInicial();
    const r = ok(devolver(s, { quioscoId: QG, codigoEjemplar: 'GEN-000014', hoy: HOY }));
    expect(r.ejemplar.estado).toBe('deteriorado');
  });
  it('B2 arreglado: una incidencia antigua resuelta no retira el ejemplar en devoluciones posteriores', () => {
    let s = estadoInicial();
    // 4AU-000010 está inactivo por una incidencia resuelta «no circula». Se reactiva, se presta y se devuelve.
    s = ok(reactivarEjemplar(s, 'R', 'e-4au-10', HOY)).estado;
    expect(ejemplar(s, 'e-4au-10').estado).toBe('disponible');
    s = ok(prestar(s, { quioscoId: Q4, carnet: 'EG-000108', codigoEjemplar: '4AU-000010', hoy: HOY })).estado;
    const d = ok(devolver(s, { quioscoId: Q4, codigoEjemplar: '4AU-000010', hoy: HOY }));
    expect(d.ejemplar.estado).toBe('disponible');
  });
  it('resolver una incidencia puede devolver el ejemplar a circulación', () => {
    let s = estadoInicial();
    s = ok(resolverIncidencia(s, 'R', { incidenciaId: 'inc-1', accion: 'Encara dehòra de circulacion', vuelveCirculacion: false, notas: '', hoy: HOY })).estado;
    expect(s.incidencias.find(i => i.id === 'inc-1')!.resuelta).toBe(false);
    expect(ejemplar(s, 'e-generau-8').estado).toBe('perdido');
    s = ok(resolverIncidencia(s, 'R', { incidenciaId: 'inc-1', accion: 'Recuperat', vuelveCirculacion: true, notas: 'Trobat en un armari', hoy: HOY })).estado;
    expect(ejemplar(s, 'e-generau-8').estado).toBe('disponible');
    ko(resolverIncidencia(s, 'R', { incidenciaId: 'inc-1', accion: 'Reparat', vuelveCirculacion: true, notas: '', hoy: HOY }), 'INCIDENCIA_RESOLVUDA');
    ok(prestar(s, { quioscoId: QG, carnet: 'EG-000104', codigoEjemplar: 'GEN-000008', hoy: HOY }));
  });
  it('incidencia con préstamo activo no cierra el préstamo; sin él, retira el ejemplar', () => {
    let s = estadoInicial();
    s = ok(crearIncidencia(s, 'R', { ejemplarId: 'e-4au-1', tipo: 'perdido', notas: '', hoy: HOY })).estado;
    expect(ejemplar(s, 'e-4au-1').estado).toBe('prestado');
    expect(prestamoActivoDe(s, 'e-4au-1')).toBeDefined();
    s = ok(crearIncidencia(s, 'R', { ejemplarId: 'e-4au-2', tipo: 'deteriorado', notas: '', hoy: HOY })).estado;
    expect(ejemplar(s, 'e-4au-2').estado).toBe('deteriorado');
    // resuelta sin volver a circulación → inactivo
    const inc = s.incidencias.find(i => i.ejemplarId === 'e-4au-2')!;
    s = ok(resolverIncidencia(s, 'R', { incidenciaId: inc.id, accion: 'Reparat', vuelveCirculacion: false, notas: '', hoy: HOY })).estado;
    expect(ejemplar(s, 'e-4au-2').estado).toBe('inactivo');
  });
});

describe('valoraciones', () => {
  it('solo libros devueltos en esa biblioteca, una por persona y título (se sobrescribe)', () => {
    let s = estadoInicial();
    ko(valorar(s, { quioscoId: Q4, carnet: 'EG-000101', tituloId: 't01', estrellas: 5 }), 'NON_LEGIT');
    s = ok(valorar(s, { quioscoId: Q4, carnet: 'EG-000101', tituloId: 't03', estrellas: 2 })).estado;
    expect(s.valoraciones.filter(v => v.lectorId === 'l01' && v.tituloId === 't03')).toEqual([{ lectorId: 'l01', tituloId: 't03', bibliotecaId: '4au', estrellas: 2 }]);
    ko(valorar(s, { quioscoId: Q4, carnet: 'EG-000101', tituloId: 't03', estrellas: 6 }), 'ESTELES');
  });
});

describe('catálogo público', () => {
  it('las sinopsis de IA no se publican hasta revisarlas', () => {
    let s = estadoInicial();
    const t02 = s.titulos.find(t => t.id === 't02')!;
    expect(t02.sinopsis?.origen).toBe('IA · Originala');
    expect(sinopsisPublica(t02)).toBeNull();
    // y tampoco se encuentran buscando su texto
    expect(catalogo(s, { ...FILTROS_VACIOS, texto: 'arbes guarden' }, HOY)).toHaveLength(0);
    s = ok(verificarSinopsis(s, 'R', 't02')).estado;
    expect(sinopsisPublica(s.titulos.find(t => t.id === 't02')!)).toContain('lua');
  });
  it('«Nauetats» filtra las altas recientes y ordena de más nueva a más antigua', () => {
    const s = estadoInicial();
    const n = catalogo(s, { ...FILTROS_VACIOS, pestana: 'nauetats' }, HOY);
    expect(n.length).toBeGreaterThan(0);
    expect(n.length).toBeLessThan(s.titulos.length);
    expect(n[0].id).toBe('t10');
  });
  it('filtros por lengua, ciclo, temática, biblioteca, disponibles y búsqueda sin acentos', () => {
    const s = estadoInicial();
    expect(catalogo(s, { ...FILTROS_VACIOS, lengua: 'Francés' }, HOY).map(t => t.id)).toEqual(['t05']);
    expect(catalogo(s, { ...FILTROS_VACIOS, texto: 'estelés' }, HOY).map(t => t.id)).toContain('t01');
    expect(catalogo(s, { ...FILTROS_VACIOS, biblioteca: '4au', tematica: 'Misteri' }, HOY).map(t => t.id)).toEqual(['t12']);
    expect(catalogo(s, { ...FILTROS_VACIOS, ciclo: 'Educacion Infantila' }, HOY).map(t => t.id)).toEqual(['t11']);
    // t05 solo tiene un ejemplar y está prestado
    expect(catalogo(s, { ...FILTROS_VACIOS, pestana: 'disponibles' }, HOY).map(t => t.id)).not.toContain('t05');
  });
  it('orden por valoraciones: primero los valorados, por media', () => {
    const s = estadoInicial();
    const r = catalogo(s, { ...FILTROS_VACIOS, orden: 'valoracions' }, HOY);
    expect(r.slice(0, 3).map(t => t.id)).toEqual(['t09', 't01', 't10']) // 5★ empatados → alfabético;
  });
  it('disponibilidad por biblioteca y ubicación (inactivos no cuentan)', () => {
    const s = estadoInicial();
    const d = disponibilidad(s, 't01');
    expect(d.map(x => [x.bibliotecaId, x.total, x.disponibles])).toEqual([['4au', 3, 2], ['generau', 1, 1]]);
    expect(disponibilidad(s, 't13').map(x => [x.bibliotecaId, x.total])).toEqual([['generau', 1]]);
  });
});

describe('inventario', () => {
  it('registra lecturas sin duplicar y resume', () => {
    let s = estadoInicial();
    const antes = resumenInventario(s, 'inv-1');
    s = ok(registrarLectura(s, 'R', 'inv-1', 'GEN-000006')).estado;
    s = ok(registrarLectura(s, 'R', 'inv-1', 'gen-000006')).estado;
    const despues = resumenInventario(s, 'inv-1');
    expect(despues.comprobados).toBe(antes.comprobados + 1);
    expect(s.inventarios[0].lecturas.filter(l => l.ejemplarId === 'e-generau-6')).toHaveLength(1);
    ko(registrarLectura(s, 'R', 'inv-1', '4AU-000001'), 'EXEMPLAR_DESCONEGUT');
    expect(ok(registrarLectura(s, 'R', 'inv-1', 'GEN-000003')).hallazgo).toBe('En prèstec');
  });
});

describe('lectura en el quiosco', () => {
  it('código de ejemplar primero; ISBN como alternativa con candidatos de esta biblioteca', () => {
    const s = estadoInicial();
    const e = leerCodigoQuiosco(s, '4au', '4au-000002', 'prestec');
    expect(e.tipo === 'ejemplar' && e.ejemplar.id).toBe('e-4au-2');
    const isbnT01 = s.titulos.find(t => t.id === 't01')!.isbn!;
    const p = leerCodigoQuiosco(s, '4au', isbnT01.replace(/(\d{3})(\d+)/, '$1-$2'), 'prestec');
    expect(p.tipo === 'isbn' && p.candidatos.map(x => x.codigo)).toEqual(['4AU-000002', '4AU-000011']);
    const r = leerCodigoQuiosco(s, '4au', isbnT01, 'retorn');
    expect(r.tipo === 'isbn' && r.candidatos.map(x => x.codigo)).toEqual(['4AU-000001']);
    // t04 en generau: uno prestado y uno disponible
    const isbnT04 = s.titulos.find(t => t.id === 't04')!.isbn!;
    const g = leerCodigoQuiosco(s, 'generau', isbnT04, 'prestec');
    expect(g.tipo === 'isbn' && g.candidatos.map(x => x.codigo)).toEqual(['GEN-000004']);
    expect(leerCodigoQuiosco(s, '4au', 'hola', 'prestec').tipo).toBe('nada');
  });
});

describe('«escaneja quinsevolh causa»: decidir sin elegir modo', () => {
  const s = estadoInicial();
  const d = (leido: string, sesion: string | null = null, bib: 'generau' | '4au' = '4au') => decidirLectura(s, bib, leido, sesion, HOY);
  it('un carnet identifica, en cualquier formato', () => {
    expect(d(' eg-000101 ')).toEqual({ tipo: 'carnet', carnet: 'EG-000101' });
  });
  it('libro prestado → retorno sin carnet; libro disponible → pide carnet o presta si ya hay uno', () => {
    expect(d('4AU-000001').tipo).toBe('tornar');
    expect(d('4AU-000002').tipo).toBe('pedirCarnet');
    expect(d('4AU-000002', 'EG-000108').tipo).toBe('prestar');
    // con sesión, un libro prestado a otra persona también se devuelve (el retorno no exige carnet)
    expect(d('4AU-000001', 'EG-000108').tipo).toBe('tornar');
  });
  it('el libro que el lector acaba de prestar hoy no se devuelve por una doble lectura', () => {
    const r = ok(prestarEn(s, { quioscoId: Q4 }, { carnet: 'EG-000108', codigoEjemplar: '4AU-000002', hoy: HOY }));
    expect(decidirLectura(r.estado, '4au', '4AU-000002', 'EG-000108', HOY).tipo).toBe('jaTieu');
    expect(decidirLectura(r.estado, '4au', '4AU-000002', null, HOY).tipo).toBe('tornar');
  });
  it('ejemplar no prestable: error inmediato, antes de pedir el carnet', () => {
    expect(d('GEN-000012', null, 'generau')).toMatchObject({ tipo: 'error' }); // pendiente de colocar
    expect(d('GEN-000008', null, 'generau')).toMatchObject({ tipo: 'error' }); // incidencia abierta
    expect(d('GEN-000002', null, '4au')).toMatchObject({ tipo: 'error' }); // otra biblioteca
    expect(d('hola')).toMatchObject({ tipo: 'error' });
  });
  it('ISBN como alternativa: devuelve si hay uno prestado, elige si hay varios disponibles', () => {
    const isbnT01 = s.titulos.find(t => t.id === 't01')!.isbn!;
    // sin sesión: el prestado (4AU-000001) → retorno directo
    expect(d(isbnT01)).toMatchObject({ tipo: 'tornar', ejemplar: { codigo: '4AU-000001' } });
    // con sesión de otro lector: hay dos disponibles → elegir para préstamo
    const c = d(isbnT01, 'EG-000108');
    expect(c.tipo === 'triar' && c.para === 'prestec' && c.candidatos.map(x => x.codigo)).toEqual(['4AU-000002', '4AU-000011']);
    // con la sesión del lector que lo tiene: devolverlo
    expect(d(isbnT01, 'EG-000101')).toMatchObject({ tipo: 'tornar' });
    const isbnT04 = s.titulos.find(t => t.id === 't04')!.isbn!;
    expect(d(isbnT04, 'EG-000104', 'generau')).toMatchObject({ tipo: 'prestar', ejemplar: { codigo: 'GEN-000004' } });
    expect(d('9780000000002')).toMatchObject({ tipo: 'error' });
  });
});

describe('desfer un préstamo y mostrador de la consola', () => {
  it('el préstamo recién hecho se anula: el ejemplar vuelve a estar disponible y queda en el registro', () => {
    const s = estadoInicial();
    const r = ok(prestarEn(s, { quioscoId: QG }, { carnet: 'EG-000104', codigoEjemplar: 'GEN-000002', hoy: HOY }));
    const a = ok(anularPrestamoEn(r.estado, { quioscoId: QG }, { carnet: 'EG-000104', prestamoId: r.prestamo.id, hoy: HOY }));
    expect(ejemplar(a.estado, 'e-generau-2').estado).toBe('disponible');
    expect(a.estado.prestamos.find(p => p.id === r.prestamo.id)!.estado).toBe('anulado');
    expect(activos(a.estado, 'l04')).toHaveLength(0);
    expect(a.estado.auditoria[0].accion).toBe('Prèstec anullat');
    // no se puede deshacer dos veces, ni otro día, ni desde otro quiosco, ni con otro carnet
    ko(anularPrestamoEn(a.estado, { quioscoId: QG }, { carnet: 'EG-000104', prestamoId: r.prestamo.id, hoy: HOY }), 'PRESTEC_DESCONEGUT');
    ko(anularPrestamoEn(r.estado, { quioscoId: QG }, { carnet: 'EG-000104', prestamoId: r.prestamo.id, hoy: '2026-11-28' }), 'PRESTEC_DESCONEGUT');
    ko(anularPrestamoEn(r.estado, { quioscoId: Q4 }, { carnet: 'EG-000104', prestamoId: r.prestamo.id, hoy: HOY }), 'PRESTEC_DESCONEGUT');
    ko(anularPrestamoEn(r.estado, { quioscoId: QG }, { carnet: 'EG-000202', prestamoId: r.prestamo.id, hoy: HOY }), 'PRESTEC_DESCONEGUT');
  });
  it('la consola presta, prorroga y devuelve con las mismas reglas, y la auditoría guarda a la persona', () => {
    const s = estadoInicial();
    const mostrador = { consola: 'Responsable (demo)', bibliotecaId: 'generau' as const };
    ko(prestarEn(s, mostrador, { carnet: 'EG-000102', codigoEjemplar: 'GEN-000002', hoy: HOY }), 'PRESTECS_VENCUDI');
    ko(prestarEn(s, mostrador, { carnet: 'EG-000108', codigoEjemplar: 'GEN-000002', hoy: HOY }), 'SENSE_PERMIS');
    const r = ok(prestarEn(s, mostrador, { carnet: 'EG-000104', codigoEjemplar: 'GEN-000006', hoy: HOY }));
    expect(r.prestamo.quioscoId).toBe('consola');
    expect(r.estado.auditoria[0]).toMatchObject({ actor: 'Responsable (demo)', accion: 'Prèstec creat' });
    ok(renovarEn(r.estado, mostrador, { carnet: 'EG-000104', prestamoId: r.prestamo.id, hoy: HOY }));
    ok(devolverEn(r.estado, mostrador, { codigoEjemplar: 'GEN-000006', hoy: HOY }));
    // un quiosco revocado no puede, la consola sí
    const revocado: EstadoDemo = { ...s, quioscos: s.quioscos.map(q => ({ ...q, autorizado: false })) };
    ko(identificarEn(revocado, { quioscoId: QG }, 'EG-000104', HOY) as { ok: boolean; codigo?: string }, 'QUIOSC_NON_AUTORIZAT');
    expect(identificarEn(revocado, mostrador, 'EG-000104', HOY).ok).toBe(true);
  });
});

describe('catálogo y tareas de la consola', () => {
  it('próxima devolución de un título prestado', () => {
    const s = estadoInicial();
    expect(properaTornada(s, 't05')).toBe('2026-11-27');
    expect(properaTornada(s, 't04', 'generau')).toBe('2026-12-09');
    expect(properaTornada(s, 't03')).toBeNull();
  });
  it('vencidos agrupados por grupo para reclamarlos', () => {
    const s = estadoInicial();
    const g = vencidosPorGrupo(s, HOY);
    expect(g.map(x => x.grupo)).toEqual(['4au B']);
    expect(g[0].lista[0]).toMatchObject({ dias: 10, lector: { carnet: 'EG-000102' } });
    expect(vencidosPorGrupo(s, HOY, 'generau')).toEqual([]);
  });
});

describe('Code 128 de los carnets', () => {
  it('tabla de 107 patrones únicos con los módulos correctos', () => {
    expect(PATRONES).toHaveLength(107);
    expect(new Set(PATRONES).size).toBe(107);
    PATRONES.forEach((p, i) => expect([...p].reduce((a, c) => a + Number(c), 0), String(i)).toBe(i === 106 ? 13 : 11));
  });
  it('inicio B, datos, dígito de control y parada', () => {
    // «EG-000101»: E=37 G=39 -=13 0=16 1=17 → (104 + 37 + 78 + 39 + 64 + 80 + 96 + 119 + 128 + 153) % 103 = 898 % 103 = 74
    expect(valoresCode128B('EG-000101')).toEqual([104, 37, 39, 13, 16, 16, 16, 17, 16, 17, 74, 106]);
    const anchos = anchosCode128('EG-000101');
    expect(anchos.reduce((a, b) => a + b, 0)).toBe(11 * 11 + 13);
    expect(() => valoresCode128B('ñ')).toThrow();
  });
});
