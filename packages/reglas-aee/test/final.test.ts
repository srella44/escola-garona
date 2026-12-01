import { describe, expect, it } from 'vitest';
import {
  anadirPrueba, conflictosPack, cobrarConceptos, descartarTemporadaPreparada, documentoAnualGeneral, documentoAnualMonitor, duplicarActividad,
  eliminarMonitor, ENTIDAD_AEE_DEFECTO, guardarActividad, guardarEntidad, guardarMonitor, guardarTarifasTemporada, historiaMonitor, inscribir,
  nifValido, nombreCopia, PACK_ID, registrarCobro, resumenesMes, revisarPrueba, saldarConcepto, saldoConcepto, deudaVencida, tareasAdmin,
  tarifaDe, textoHistoriaMonitor, validarEntidad, anularCobro, generarSesiones,
  type EstadoAee, type Resultado,
} from '../src/index';
import { ADMIN, AHORA_DEMO, estadoInicial } from '../src/semilla';

/* Funciones que faltaban respecto a Zite (2026-11-30): todas puras, con el registro y solo administración. */

const ok = (r: Resultado): EstadoAee => {
  if (!r.ok) throw new Error(r.mensaje);
  return r.estado;
};
const err = (r: Resultado) => {
  expect(r.ok).toBe(false);
  return r.ok ? '' : r.mensaje;
};
const mon = { id: 'm-aina', nombre: 'Aina Portet', admin: false };

describe('«Deishar saldat»', () => {
  const s0 = estadoInicial();
  // Un cargo con un pago parcial: queda pendiente una parte.
  const c = s0.conceptos.find(x => !x.anulado && !x.exento && x.importe > 500 && saldoConcepto(s0, x).pagado === 0 && x.periodo !== 'annual' && x.periodo <= '2026-11')!;
  const s1 = ok(registrarCobro(s0, { requestId: 'saldat-1', conceptoId: c.id, importe: 500, fecha: '2026-11-26', metodo: 'Efectiu' }, ADMIN));

  it('cierra lo pendiente con motivo sin tocar los pagos; queda en el registro y es reversible con motivo', () => {
    const r = saldarConcepto(s1, c.id, true, 'Familia en situacion dificila (ficticia)', ADMIN);
    const s2 = ok(r);
    const k = s2.conceptos.find(x => x.id === c.id)!;
    expect(k).toMatchObject({ saldat: true, motivoSaldat: 'Familia en situacion dificila (ficticia)', importe: c.importe });
    expect(saldoConcepto(s2, k)).toMatchObject({ pagado: 500, pendiente: 0, estado: 'Saldat' });
    expect(s2.cobros).toEqual(s1.cobros);
    expect(s2.registro[0].accion).toBe('Crubament saldat');
    expect(s2.registro[0].detalle).toContain('motiu: Familia');
    expect(r.ok && r.aviso).toMatch(/Es pagaments se consèrven/);
    // Ya no cuenta como deuda ni se puede cobrar.
    expect(deudaVencida(s2, c.alumnoId, AHORA_DEMO)).toBe(deudaVencida(s1, c.alumnoId, AHORA_DEMO) - (c.importe - 500));
    err(registrarCobro(s2, { requestId: 'saldat-2', conceptoId: c.id, importe: 100, fecha: '2026-11-26', metodo: 'Efectiu' }, ADMIN));
    // Reversible, también con motivo.
    err(saldarConcepto(s2, c.id, false, '', ADMIN));
    const s3 = ok(saldarConcepto(s2, c.id, false, 'Era familia pagarà (ficticia)', ADMIN));
    expect(s3.conceptos.find(x => x.id === c.id)).toMatchObject({ saldat: false, motivoSaldat: '' });
    expect(saldoConcepto(s3, s3.conceptos.find(x => x.id === c.id)!).pendiente).toBe(c.importe - 500);
    expect(s3.registro[0].accion).toBe('Crubament tornat a dubrir');
  });

  it('rechaza: sin motivo, ya pagado, exento, anulado, ya saldado y si no es la administración', () => {
    expect(err(saldarConcepto(s1, c.id, true, ' ', ADMIN))).toMatch(/motiu/);
    expect(err(saldarConcepto(s1, c.id, true, 'Motiu ficticiu', mon))).toMatch(/administracion/);
    expect(err(saldarConcepto(s1, c.id, false, 'Motiu ficticiu', ADMIN))).toMatch(/non ei saldat/);
    const pagado = ok(registrarCobro(s0, { requestId: 'saldat-3', conceptoId: c.id, importe: c.importe, fecha: '2026-11-26', metodo: 'Efectiu' }, ADMIN));
    expect(err(saldarConcepto(pagado, c.id, true, 'Motiu ficticiu', ADMIN))).toMatch(/ja ei pagat/);
    const exento = s0.conceptos.find(x => x.exento && !x.anulado)!;
    expect(err(saldarConcepto(s0, exento.id, true, 'Motiu ficticiu', ADMIN))).toMatch(/exempt/);
    const s2 = ok(saldarConcepto(s1, c.id, true, 'Motiu ficticiu', ADMIN));
    expect(err(saldarConcepto(s2, c.id, true, 'Motiu ficticiu', ADMIN))).toMatch(/ja ei saldat/);
  });

  it('anular un pago de un cargo saldado lo vuelve a abrir (como antes)', () => {
    const s2 = ok(saldarConcepto(s1, c.id, true, 'Motiu ficticiu', ADMIN));
    const cobro = s2.cobros.find(x => x.conceptoId === c.id)!;
    const s3 = ok(anularCobro(s2, cobro.id, 'Error (ficticiu)', ADMIN));
    expect(s3.conceptos.find(x => x.id === c.id)).toMatchObject({ saldat: false, motivoSaldat: '' });
  });
});

describe('alumnos a prueba: «Revisat»', () => {
  let s = estadoInicial();
  const id = 'a-escacs|2026-11-26|p1';
  s = ok(anadirPrueba(s, id, 'al-27', { id: 'm-pau', nombre: 'Pau Arjo', admin: false }, AHORA_DEMO));
  const pr = s.pruebas.find(p => p.alumnoId === 'al-27' && p.sesionId === id)!;

  it('Pendent → Revisat: sale como revisada en «Inici» (ya no como tarea nueva) y se puede inscribir o descartar después', () => {
    expect(tareasAdmin(s, AHORA_DEMO).pruebas.some(p => p.id === pr.id)).toBe(true);
    const s1 = ok(revisarPrueba(s, pr.id, 'Revisat', ADMIN));
    const t = tareasAdmin(s1, AHORA_DEMO);
    expect(t.pruebas.some(p => p.id === pr.id)).toBe(false);
    expect(t.pruebasRevisadas.map(p => p.id)).toContain(pr.id);
    expect(s1.registro[0]).toMatchObject({ accion: 'Pròva: Revisat' });
    expect(s1.registro[0].detalle).toContain('Pendent → revisada');
    expect(err(revisarPrueba(s1, pr.id, 'Revisat', ADMIN))).toMatch(/ja ei revisada/);
    // Inscrit desde Revisat: crea la inscripción y la enlaza.
    const s2 = ok(revisarPrueba(s1, pr.id, 'Inscrit', ADMIN, { alumnoId: 'al-27', actividadId: 'a-escacs', frecuencia: 'Mensuau', inicio: '2026-12-01', exento: false, motivo: '' }));
    const p2 = s2.pruebas.find(p => p.id === pr.id)!;
    expect(p2.estado).toBe('Inscrit');
    expect(s2.inscripciones.find(i => i.id === p2.inscripcionId)).toMatchObject({ alumnoId: 'al-27', actividadId: 'a-escacs' });
    expect(err(revisarPrueba(s2, pr.id, 'Descartat', ADMIN))).toMatch(/ja non se pòt cambiar/);
    // Descartar desde Revisat.
    expect(ok(revisarPrueba(s1, pr.id, 'Descartat', ADMIN)).pruebas.find(p => p.id === pr.id)!.estado).toBe('Descartat');
  });

  it('una descartada no vuelve a «Revisat»; la inscripción debe ser del alumno de la prueba; solo administración', () => {
    const d = ok(revisarPrueba(s, pr.id, 'Descartat', ADMIN));
    expect(err(revisarPrueba(d, pr.id, 'Revisat', ADMIN))).toMatch(/pendenta/);
    expect(err(revisarPrueba(s, pr.id, 'Inscrit', ADMIN, { alumnoId: 'al-26', actividadId: 'a-escacs', frecuencia: 'Mensuau', inicio: '2026-12-01', exento: false, motivo: '' }))).toMatch(/der alumne dera pròva/);
    expect(err(revisarPrueba(s, pr.id, 'Revisat', mon))).toMatch(/administracion/);
  });
});

describe('tarifas de la temporada en un solo guardado (pack incluido)', () => {
  const s = estadoInicial();
  const c = s.temporada.config;

  it('guarda la configuración del pack (precio, nombre, actividades) y las tarifas que cambian, todo junto', () => {
    const r = guardarTarifasTemporada(s, { ...c, precioPack: 19000, etiquetaPack: 'Pack psico (ficticiu)', packIncluye: ['a-psico-dl'] }, [
      { actividadId: 'a-escacs', frecuencia: 'Mensuau', importe: 2100 },
      { actividadId: 'a-teatre', frecuencia: 'Annau', importe: null },
      { actividadId: 'a-robotica', frecuencia: 'Mensuau', importe: tarifaDe(s, 'a-robotica', 'Mensuau') },
    ], ADMIN);
    const s1 = ok(r);
    expect(s1.temporada.config).toMatchObject({ precioPack: 19000, etiquetaPack: 'Pack psico (ficticiu)', packIncluye: ['a-psico-dl'] });
    expect(tarifaDe(s1, 'a-escacs', 'Mensuau')).toBe(2100);
    expect(tarifaDe(s1, 'a-teatre', 'Annau')).toBeNull();
    expect(tarifaDe(s1, PACK_ID, 'Pack')).toBe(19000);
    expect(r.ok && r.aviso).toMatch(/2 tarifas/);
    expect(s1.registro.map(x => x.accion)).toEqual(expect.arrayContaining(['Configuracion dera temporada', 'Tarifa familhau sauvada', 'Tarifa familhau eliminada']));
    // Sin cambios: el mismo estado.
    const r2 = guardarTarifasTemporada(s, c, [], ADMIN);
    expect(r2.ok && r2.estado).toBe(s);
  });

  it('añadir al pack una actividad en la que alguien con el pack está inscrito aparte se rechaza diciendo quién', () => {
    const s1 = ok(inscribir(s, { alumnoId: 'al-01', actividadId: 'a-escacs', frecuencia: 'Mensuau', inicio: '2026-12-01', exento: false, motivo: '' }, ADMIN));
    const nuevo = { ...c, packIncluye: [...c.packIncluye, 'a-escacs'] };
    expect(conflictosPack(s1, nuevo.packIncluye).map(x => [x.alumnoId, x.actividadId])).toEqual([['al-01', 'a-escacs']]);
    expect(err(guardarTarifasTemporada(s1, nuevo, [], ADMIN))).toMatch(/Da de baisha/);
    // Sin esa inscripción, sí.
    expect(ok(guardarTarifasTemporada(s, nuevo, [], ADMIN)).temporada.config.packIncluye).toContain('a-escacs');
    // Quitar una actividad del pack no tiene conflictos.
    expect(conflictosPack(s1, ['a-psico-dl'])).toEqual([]);
  });

  it('valida: pack vacío, actividades archivadas o inexistentes, importes, repetidas y solo administración', () => {
    expect(err(guardarTarifasTemporada(s, { ...c, packIncluye: [] }, [], ADMIN))).toMatch(/pack/);
    expect(err(guardarTarifasTemporada(s, { ...c, packIncluye: ['no-hi-es'] }, [], ADMIN))).toMatch(/pack/);
    expect(err(guardarTarifasTemporada(s, { ...c, etiquetaPack: ' ' }, [], ADMIN))).toMatch(/nòm/);
    expect(err(guardarTarifasTemporada(s, c, [{ actividadId: 'a-escacs', frecuencia: 'Mensuau', importe: 0 }], ADMIN))).toMatch(/impòrt/);
    expect(err(guardarTarifasTemporada(s, c, [{ actividadId: 'a-escacs', frecuencia: 'Mensuau', importe: 100 }, { actividadId: 'a-escacs', frecuencia: 'Mensuau', importe: 200 }], ADMIN))).toMatch(/repetida/);
    expect(err(guardarTarifasTemporada(s, c, [], mon))).toMatch(/administracion/);
  });
});

describe('eliminar un monitor', () => {
  const s = estadoInicial();
  it('sin historia se elimina (con su acceso); con historia solo se desactiva y se explica por qué', () => {
    const s1 = ok(guardarMonitor(s, { nombre: 'Monitor Provisional (ficticiu)', usuario: 'provisional.demo', rol: 'Monitor', activo: true, tarifaHora: null, iban: '' }, ADMIN));
    const nuevo = s1.monitores.at(-1)!;
    expect(historiaMonitor(s1, nuevo.id)).toEqual({ asignaciones: 0, sesiones: 0, substituciones: 0, liquidaciones: 0, ajustes: 0, pruebas: 0 });
    const s2 = ok(eliminarMonitor(s1, nuevo.id, ADMIN));
    expect(s2.monitores.some(m => m.id === nuevo.id)).toBe(false);
    expect(s2.registro[0]).toMatchObject({ accion: 'Monitor eliminat' });
    const h = historiaMonitor(s, 'm-aina');
    expect(h.sesiones).toBeGreaterThan(0);
    const e = err(eliminarMonitor(s, 'm-aina', ADMIN));
    expect(e).toMatch(/^Aina Portet a istoriau \(\d+ sessions, \d+ assignaci/);
    expect(e).toMatch(/sonque desactivar/);
    // Lo que solo sabe el servidor (pagos o listas registrados por esa persona) también cuenta.
    expect(err(eliminarMonitor(s1, nuevo.id, ADMIN, { ...historiaMonitor(s1, nuevo.id), otros: 2 }))).toMatch(/2 autes dades/);
    expect(textoHistoriaMonitor({ asignaciones: 1, sesiones: 0, substituciones: 0, liquidaciones: 0, ajustes: 0, pruebas: 1 })).toBe('1 assignacion, 1 alumne a pròva');
  });
  it('nadie se elimina a sí mismo; solo administración', () => {
    expect(err(eliminarMonitor(s, ADMIN.id, ADMIN, { asignaciones: 0, sesiones: 0, substituciones: 0, liquidaciones: 0, ajustes: 0, pruebas: 0 }))).toMatch(/a tu madeish/);
    expect(err(eliminarMonitor(s, 'm-quim', mon))).toMatch(/administracion/);
    expect(ok(eliminarMonitor(s, 'm-quim', ADMIN)).credenciales.some(c => c.monitorId === 'm-quim')).toBe(false);
  });
});

describe('actividades: descripción y «Duplicar»', () => {
  const s = estadoInicial();
  it('la descripción se guarda limpia (con límite) y sin el campo se conserva', () => {
    const a = s.actividades.find(x => x.id === 'a-escacs')!;
    const base = { id: a.id, nombre: a.nombre, grupo: a.grupo, franja: a.franja, estado: a.estado, tipoTarifa: a.tipoTarifa, tarifa: a.tarifa, inicio: a.inicio, fin: a.fin };
    const s1 = ok(guardarActividad(s, { ...base, descripcion: '  Jòcs d’escacs.\r\n\r\n\r\nNivèu iniciacion (ficticia).  ' }, ADMIN));
    expect(s1.actividades.find(x => x.id === a.id)!.descripcion).toBe('Jòcs d’escacs.\n\nNivèu iniciacion (ficticia).');
    expect(s1.registro[0].detalle).toContain('descripcion cambiada');
    expect(ok(guardarActividad(s1, base, ADMIN)).actividades.find(x => x.id === a.id)!.descripcion).toBe('Jòcs d’escacs.\n\nNivèu iniciacion (ficticia).');
    expect(err(guardarActividad(s, { ...base, descripcion: 'x'.repeat(2001) }, ADMIN))).toMatch(/massa longa/);
  });
  it('duplicar copia datos y horario vigente, sin monitores (no genera sesiones hasta asignar)', () => {
    const s0 = ok(guardarActividad(s, { ...s.actividades.find(x => x.id === 'a-escacs')!, descripcion: 'Descripcion ficticia' }, ADMIN));
    expect(nombreCopia(s0, 'Escacs')).toBe('Escacs (còpia)');
    const s1 = ok(duplicarActividad(s0, 'a-escacs', nombreCopia(s0, 'Escacs'), ADMIN, AHORA_DEMO.fecha));
    const orig = s1.actividades.find(x => x.id === 'a-escacs')!;
    const copia = s1.actividades.at(-1)!;
    expect(copia).toMatchObject({ nombre: 'Escacs (còpia)', grupo: orig.grupo, franja: orig.franja, tipoTarifa: orig.tipoTarifa, tarifa: orig.tarifa, descripcion: 'Descripcion ficticia', estado: 'Activa' });
    expect(copia.id).not.toBe(orig.id);
    expect(copia.horarios).toHaveLength(1);
    expect(copia.horarios[0]).toMatchObject({ desde: s.temporada.inicio, dias: orig.horarios.at(-1)!.dias, inicio: orig.horarios.at(-1)!.inicio });
    expect(s1.asignaciones.some(x => x.actividadId === copia.id)).toBe(false);
    expect(generarSesiones(s1, AHORA_DEMO).sesiones.some(x => x.actividadId === copia.id)).toBe(false);
    expect(s1.registro[0]).toMatchObject({ accion: 'Activitat duplicada', detalle: 'Escacs → Escacs (còpia) (orari copiat, sense monitors)' });
    expect(tareasAdmin(s1, AHORA_DEMO).configuracion).toContain('Escacs (còpia): sense monitor assignat.');
    expect(nombreCopia(s1, 'Escacs (còpia)')).toBe('Escacs (còpia 2)');
    expect(err(duplicarActividad(s1, 'a-escacs', 'escacs (CÒPIA)', ADMIN))).toMatch(/Ja i a/);
    expect(err(duplicarActividad(s1, 'no-hi-es', 'X', ADMIN))).toMatch(/non trobada/);
    expect(err(duplicarActividad(s1, 'a-escacs', 'X', mon))).toMatch(/administracion/);
  });
});

describe('«Nau cors»: descartar la temporada preparada', () => {
  const s = estadoInicial();
  const prep = { id: 't-2027', nombre: 'Cors 2027/28', inicio: '2027-10-04', fin: '2028-06-02' };
  it('deja una entrada en el registro con lo que se conserva; no toca la activa', () => {
    const r = descartarTemporadaPreparada(s, prep, ADMIN, { nonLectius: 3, documento: 'calendari.pdf' });
    const s1 = ok(r);
    expect(s1.temporada).toBe(s.temporada);
    expect(s1.registro[0]).toMatchObject({ accion: 'Temporada preparada descartada' });
    expect(s1.registro[0].detalle).toContain('3 dia(s) non lectiu(s) conservat(s)');
    expect(r.ok && r.aviso).toMatch(/non a cambiat/);
  });
  it('ni la activa ni una que no sea posterior; solo administración', () => {
    expect(err(descartarTemporadaPreparada(s, s.temporada, ADMIN, { nonLectius: 0, documento: null }))).toMatch(/activa/);
    expect(err(descartarTemporadaPreparada(s, { ...prep, inicio: s.temporada.fin }, ADMIN, { nonLectius: 0, documento: null }))).toMatch(/preparada/);
    expect(err(descartarTemporadaPreparada(s, prep, mon, { nonLectius: 0, documento: null }))).toMatch(/administracion/);
  });
});

describe('identidad de la AEE en los documentos', () => {
  const s = estadoInicial();
  it('NIF: CIF de asociación, DNI y NIE con su control (ficticios)', () => {
    expect(nifValido('G12345674')).toBe(true);
    expect(nifValido('g-1234567-4')).toBe(true);
    expect(nifValido('G12345675')).toBe(false);
    expect(nifValido('00000000T')).toBe(true);
    expect(nifValido('00000000A')).toBe(false);
    expect(nifValido('X0000000T')).toBe(true);
    expect(nifValido('Q1234567D')).toBe(true);
    expect(nifValido('Q12345674')).toBe(false);
  });
  it('guardar: normaliza, valida y deja el antes y el después en el registro', () => {
    const r = guardarEntidad(s, ENTIDAD_AEE_DEFECTO, { nombre: '  Associacion  AEE Ficticia ', nif: 'g 1234567 4', direccion: 'Carrèr Inventat, 1\n25530 Vielha (ficticia)' }, ADMIN);
    expect(r.ok).toBe(true);
    expect(r.entidad).toEqual({ nombre: 'Associacion AEE Ficticia', nif: 'G12345674', direccion: 'Carrèr Inventat, 1, 25530 Vielha (ficticia)' });
    const s1 = ok(r);
    expect(s1.registro[0].accion).toBe('Identitat dera AEE');
    expect(s1.registro[0].detalle).toContain('NIF: — → G12345674');
    expect(err(guardarEntidad(s, ENTIDAD_AEE_DEFECTO, { nombre: 'AE', nif: '', direccion: '' }, ADMIN))).toMatch(/Nòm/);
    expect(err(guardarEntidad(s, ENTIDAD_AEE_DEFECTO, { nombre: 'AEE', nif: 'G12345675', direccion: '' }, ADMIN))).toMatch(/NIF/);
    expect(err(guardarEntidad(s, ENTIDAD_AEE_DEFECTO, { nombre: 'AEE', nif: '', direccion: 'x'.repeat(201) }, ADMIN))).toMatch(/Adreça/);
    expect(err(guardarEntidad(s, ENTIDAD_AEE_DEFECTO, { nombre: 'AEE Ficticia', nif: '', direccion: '' }, mon))).toMatch(/administracion/);
    const igual = guardarEntidad(s, ENTIDAD_AEE_DEFECTO, ENTIDAD_AEE_DEFECTO, ADMIN);
    expect(igual.ok && igual.estado).toBe(s);
    expect(validarEntidad({ nombre: 'AEE', nif: '', direccion: undefined }).ok).toBe(true);
  });
});

describe('resúmenes anuales', () => {
  const s = estadoInicial();
  const op = { entidad: ENTIDAD_AEE_DEFECTO, pie: 'Generat (proves)', hasta: AHORA_DEMO.fecha };
  it('por monitor: una fila por mes con estado, total de la temporada = suma de los meses', () => {
    const d = documentoAnualMonitor(s, 'm-aina', op);
    expect(d.titulo).toBe('Resum anuau · Cors 2026/27');
    expect(d.subtitulo).toBe('Aina Portet');
    const meses = d.tablas[0].filas.map(f => f[0]);
    expect(meses).toEqual(['octobre 2026', 'noveme 2026']);
    expect(d.tablas[0].filas[0][4]).toBe('Pagada');
    const oct = resumenesMes(s, '2026-10').find(r => r.monitorId === 'm-aina')!;
    const nov = resumenesMes(s, '2026-11').find(r => r.monitorId === 'm-aina')!;
    expect(d.total.v).toBe(documentoAnualGeneral(s, op).tablas[0].filas.find(f => f[0] === 'Aina Portet')![3]);
    expect(d.tablas[0].pie![3]).toBe(d.total.v);
    expect(oct.total + nov.total).toBeGreaterThan(0);
    expect(d.datos).toContainEqual(['IBAN', 'ES00 •••• •••• 0001']);
    expect(d.notas.some(n => /provisionaus en noveme 2026/.test(n))).toBe(true);
    expect(d.fichero).toBe('resum-anuau-cors-2026-27-aina-portet');
    expect(documentoAnualMonitor(s, 'm-aina', { ...op, iban: 'ES0000000000000000000001' }).datos).toContainEqual(['IBAN', 'ES00 0000 0000 0000 0000 0001']);
  });
  it('general: una fila por monitor y por mes; total = suma de todas las liquidaciones de la temporada', () => {
    const d = documentoAnualGeneral(s, op);
    const total = ['2026-10', '2026-11'].flatMap(m => resumenesMes(s, m)).reduce((t, r) => t + r.total, 0);
    expect(d.total.v).toBe(d.tablas[0].pie![3]);
    expect(d.tablas[1].filas.map(f => f[0])).toEqual(['octobre 2026', 'noveme 2026']);
    expect(d.tablas[1].pie![4]).toBe(d.total.v);
    expect(d.total.v.replace(/\D/g, '')).toBe(String(total));
    expect(d.conIban).toBe(false);
    // Hasta octubre: solo un mes.
    expect(documentoAnualGeneral(s, { ...op, hasta: '2026-10-31' }).tablas[1].filas).toHaveLength(1);
  });
  it('cobrar sigue igual con cargos saldados (regresión del estado «Saldat»)', () => {
    const k = s.conceptos.find(x => !x.anulado && !x.exento && saldoConcepto(s, x).pendiente > 0)!;
    const s1 = ok(saldarConcepto(s, k.id, true, 'Motiu ficticiu', ADMIN));
    const otros = s1.conceptos.filter(x => x.alumnoId === k.alumnoId && x.id !== k.id && !x.anulado && saldoConcepto(s1, x).pendiente > 0).map(x => x.id);
    if (otros.length) expect(cobrarConceptos(s1, { conceptoIds: otros, fecha: '2026-11-26', metodo: 'Efectiu', requestId: 'r-saldat' }, ADMIN).ok).toBe(true);
    expect(cobrarConceptos(s1, { conceptoIds: [k.id], fecha: '2026-11-26', metodo: 'Efectiu', requestId: 'r-saldat-2' }, ADMIN).ok).toBe(false);
  });
});
