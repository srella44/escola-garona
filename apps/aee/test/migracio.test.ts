import { describe, expect, it } from 'vitest';
import { claveSesion, PACK_ID } from '@garona/reglas-aee';
import { cargar, GUARDA_BASE_VACIA, informe, mapear, normalizarTabla, probar, registrador, type FilaZite } from '../scripts/migrar-zite';
import { crearD1 } from './api/d1-sqlite';

/*
 * Migración Zite → D1 con un volcado FICTICIO con la forma de Zite (nombres de campo visibles,
 * dinero de monitores en euros, horas en «Ores», familias en céntimos). Nunca datos reales.
 */

const T = 'zt-temporada';
const [ACT_A, ACT_B, ACT_PSICO, ACT_SIN] = ['za-escacs', 'za-teatre', 'za-psico', 'za-ceramica'];
const [M_ANA, M_BIEL, M_PROVA, M_ADMIN] = ['zm-ana', 'zm-biel', 'zm-prova', 'zm-admin'];
const [AL_1, AL_2, AL_PROVA] = ['zs-1', 'zs-2', 'zs-prova'];
const IBAN_FICTICIO = 'ES9121000418450200051332';

const sesion = (id: string, act: string, data: string, mon: string, o: Partial<FilaZite> = {}): FilaZite => ({
  id, Clau: `${act}|${data}|${o['Hora Inici'] ?? '16:30'}`, 'Monitor Id': mon, Data: `${data}T00:00:00.000Z`, Mes: data.slice(0, 7), 'Activitat Id': act,
  Ores: 1, 'Preu Hora': 15, Import: 15, Detall: '', 'Hora Inici': '16:30', 'Hora Fi': '17:30', Tipus: 'Ordinària', 'Tipus Tarifa': 'Tarifa del monitor',
  Modificat: '2026-10-01T00:00:00.000Z', 'Modificat Per': 'Automatic', Substitucio: false, 'Responsable Id': null, Validacio: null, Automatica: true,
  'Substitucio Temporal Id': null, ...o,
});

function volcado(): Record<string, unknown> {
  return {
    Temporades: [{ id: T, Nom: 'Curs de pròva', 'Data Inici': '2026-09-14T00:00:00+00:00', 'Data Fi': '2027-06-22T00:00:00+00:00', Estat: 'Activa' }],
    Activitats: [
      { id: ACT_A, Nom: 'Escacs', Grup: 'Primària', Franja: 'Primària', Dies: '2', 'Hora Inici': '16:30', 'Hora Fi': '17:30', Ores: 1, 'Tipus Tarifa': 'Tarifa del monitor', Tarifa: null, Estat: 'Activa', Descripcio: 'Jòc', 'Prètz Public': '12,5 €/mes' },
      { id: ACT_B, Nom: 'Teatre', Grup: '1èr–3au', Franja: 'Primària', Dies: '3', 'Hora Inici': '16:45', 'Hora Fi': '17:45', Ores: 1, 'Tipus Tarifa': 'Import fix per classe', Tarifa: 25.5, Estat: 'Activa' },
      { id: ACT_PSICO, Nom: 'Psico', Grup: 'I4', Franja: 'Infantila', Dies: '1', 'Hora Inici': '16:30', 'Hora Fi': '17:30', Ores: 1, 'Tipus Tarifa': 'Tarifa del monitor', Tarifa: null, Estat: 'Activa' },
      { id: ACT_SIN, Nom: 'Ceramica', Grup: '', Franja: 'Tarde', Dies: '', 'Hora Inici': '', 'Hora Fi': '', Ores: 0, 'Tipus Tarifa': 'Tarifa del monitor', Tarifa: null, Estat: 'Inactiva' },
    ],
    // Formato compacto por columnas (como algunos volcados).
    Monitors: {
      columns: ['id', 'Nom', 'Usuari', 'Rol', 'Actiu', 'Arxivat', 'Preu Hora', 'Iban', 'Activitats Assignades'],
      rows: [
        [M_ANA, 'Ana Portet', 'ana.portet', 'Monitor', true, false, 15, IBAN_FICTICIO, [ACT_A]],
        [M_BIEL, 'Biel Ficticí', 'biel.ficti', 'Monitor', true, false, 16.5, '', `${ACT_B},${ACT_PSICO}`],
        [M_PROVA, 'Test', 'test', 'Monitor', true, false, 18, '', []],
        [M_ADMIN, 'Admin Simulat', 'admin.simulat', 'Administrador AEE + Monitor', true, false, null, '', []],
      ],
    },
    Registres: [
      // ACT_A: Biel fue titular en septiembre; ahora es de Ana (asignación histórica).
      sesion('zr-1', ACT_A, '2026-09-15', M_BIEL, { 'Preu Hora': 16.5, Import: 16.5 }),
      sesion('zr-2', ACT_A, '2026-10-06', M_ANA),
      // Duplicado por la clave antigua con hora (B-02): misma clase a las 16:30 y a las 16:45.
      sesion('zr-3', ACT_A, '2026-10-13', M_ANA),
      sesion('zr-3b', ACT_A, '2026-10-13', M_ANA, { 'Hora Inici': '16:45', 'Hora Fi': '17:45', Modificat: '2026-10-14T00:00:00.000Z' }),
      // Sustitución puntual pendiente de validar: la imparte Biel.
      sesion('zr-4', ACT_A, '2026-10-20', M_BIEL, { Substitucio: true, 'Responsable Id': M_ANA, Validacio: 'Pendenta', 'Modificat Per': 'Ana Portet' }),
      sesion('zr-5', ACT_B, '2026-10-07', M_BIEL, { 'Hora Inici': '16:45', 'Hora Fi': '17:45', Import: 25.5, 'Tipus Tarifa': 'Import fix per classe' }),
      sesion('zr-6', ACT_A, '2026-10-27', M_ANA, { Tipus: 'Cancelada', Ores: 0, Import: 0 }),
      // Del monitor de prueba: no se migra.
      sesion('zr-7', ACT_PSICO, '2026-10-05', M_PROVA),
    ],
    Liquidacions: [
      {
        id: 'zl-1', Clau: `${M_BIEL}|2026-09`, 'Monitor Id': M_BIEL, Mes: '2026-09', Estat: 'Pagada', 'Data Enviament': '2026-10-01', 'Data Pagament': '2026-10-05',
        'Total Tancat': 26.5, 'Ores Tancades': 1, 'Sessions Tancades': 1, Observacions: 'Pagat per transferéncia',
        'Detall Tancat': JSON.stringify({ lines: [{ activitatId: ACT_A, activitatNom: 'Escacs', sessions: 1, ores: 1, import: 16.5, pendents: 0 }], ajustos: 10, importSessions: 16.5 }),
      },
    ],
    Ajustos: [{ id: 'zj-1', Motiu: 'Material', 'Monitor Id': M_BIEL, Mes: '2026-09', Import: 10 }],
    'Dies Non Lectius': [{ id: 'zd-1', Data: '2026-12-08', Motiu: 'Hèsta' }],
    'Substitucions Temporals': [],
    'AEPI Parametres': [{ id: 'zp-1', Clau: `aee:quota:${T}`, Valor: '2500' }, { id: 'zp-2', Clau: 'portada.email', Valor: 'exemple@exemple.test' }],
    'AEE Avisos': [{ id: 'zv-1', 'Títol': 'Avís', Contengut: 'Tèxte', Tipus: 'Avís', Ordre: 1, Visible: true }],
    'AEE Students': [
      { id: AL_1, 'Full Name': 'Nil Inventat', 'Class Name': '3au A', Level: '3au', Status: 'Actiu' },
      { id: AL_2, 'Full Name': 'Mar Demostra', 'Class Name': '2au A', Level: '2au', Status: 'Actiu' },
      { id: AL_PROVA, 'Full Name': 'Prueba 7', 'Class Name': 'I3 A', Level: 'I3', Status: 'Actiu' },
    ],
    'AEE Student Archives': [{ id: 'zx-1', 'Student ID': AL_2, Archived: true }],
    'AEE Socis': [{ id: 'zso-1', 'Student Id': AL_1, 'Season Id': T, Member: true, 'Amount Cents': 2500, Exempt: false }],
    'AEE Tarifes': {
      columns: ['id', 'Season Id', 'Activity Id', 'Frequency', 'Includes', 'Label', 'Amount Cents'],
      rows: [
        ['zt-1', T, ACT_A, 'Mensuau', '', 'Escacs', 1250], ['zt-2', T, ACT_A, 'Annau', '', 'Escacs', 10000],
        ['zt-3', T, ACT_B, 'Mensuau', '', 'Teatre', 1250], ['zt-4', T, ACT_PSICO, 'Mensuau', '', 'Psico', 1250],
        ['zt-5', T, 'pack:psicomotricitat', 'Pack', ACT_PSICO, 'Pack de psico', 35000],
      ],
    },
    'AEE Inscripcions': [
      { id: 'zi-1', 'Student Id': AL_1, 'Season Id': T, 'Activity Id': ACT_A, 'Start Date': '2026-10-01', 'End Date': '2026-12-31', Status: 'Actiu', Frequency: 'Mensuau', 'Covered By': '', 'Amount Cents': 1250, Exempt: false },
      { id: 'zi-p', 'Student Id': AL_PROVA, 'Season Id': T, 'Activity Id': ACT_B, 'Start Date': '2026-10-01', 'End Date': '2026-10-31', Status: 'Actiu', Frequency: 'Mensuau', 'Covered By': '', 'Amount Cents': 1250, Exempt: false },
    ],
    'AEE Conceptes': [
      ...['2026-10', '2026-11', '2026-12'].map((p, i) => ({ id: `zc-${i}`, 'Student Id': AL_1, 'Season Id': T, 'Activity Id': ACT_A, 'Registration Id': 'zi-1', Period: p, Label: 'Escacs', Reason: '', 'Original Cents': 1250, 'Amount Cents': 1250, Exempt: false, Settled: false, Void: false })),
      { id: 'zc-q', 'Student Id': AL_1, 'Season Id': T, 'Activity Id': 'member', 'Registration Id': '', Period: 'annual', Label: 'Quòta annau de sòci', Reason: '', 'Original Cents': 2500, 'Amount Cents': 2500, Exempt: false, Settled: false, Void: false },
      // Cargo anulado de una inscripción borrada en Zite: sin efecto, no se migra.
      { id: 'zc-h', 'Student Id': AL_1, 'Season Id': T, 'Activity Id': ACT_B, 'Registration Id': 'zi-borrada', Period: '2026-10', Label: 'Teatre', Reason: 'bb', 'Original Cents': 1250, 'Amount Cents': 1250, Exempt: false, Settled: false, Void: true },
      { id: 'zc-p', 'Student Id': AL_PROVA, 'Season Id': T, 'Activity Id': ACT_B, 'Registration Id': 'zi-p', Period: '2026-10', Label: 'Teatre', Reason: '', 'Original Cents': 1250, 'Amount Cents': 1250, Exempt: false, Settled: false, Void: false },
    ],
    'AEE Cobraments': [
      { id: 'zk-1', Key: `${T}|req-1`, 'Student Id': AL_1, 'Season Id': T, 'Concept Id': 'zc-0', Date: '2026-10-03', Method: 'Efectiu', 'Amount Cents': 1250, Void: false, Reason: '' },
      { id: 'zk-2', Key: `${T}|req-2`, 'Student Id': AL_1, 'Season Id': T, 'Concept Id': 'zc-q', Date: '2026-10-03', Method: 'Transferéncia', 'Amount Cents': 1000, Void: false, Reason: '' },
      // Pago de un alumno borrado en Zite (historia huérfana).
      { id: 'zk-3', Key: `${T}|req-3`, 'Student Id': 'zs-borrat', 'Season Id': T, 'Concept Id': 'zc-x', Date: '2026-10-03', Method: 'Efectiu', 'Amount Cents': 3000, Void: true, Reason: 'jk' },
    ],
    'AEE Assistencia': [
      { id: 'zas-1', 'Student Id': AL_1, 'Session Id': 'zr-3b', 'Season Id': T, Status: 'PRESENT' },
      { id: 'zas-2', 'Student Id': AL_1, 'Session Id': 'zr-2', 'Season Id': T, Status: 'ABSENT' },
    ],
    'AEE Proves': [{ id: 'zpr-1', 'Student Id': AL_2, 'Session Id': 'zr-2', 'Season Id': T, 'Activity Id': ACT_A, 'Monitor Id': M_ANA, 'Review State': 'Pendent' }],
    'AEPI Historial': [{ id: 'zh-1', Accio: 'Monitor creat' }],
  };
}

let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const env = (db: D1Database) => ({ AEE: db, IBAN_CLAU: '', PIN_PEBRE: '', IP_CLAU: '' });

describe('migración desde Zite', () => {
  it('normaliza el volcado por columnas y convierte euros, horas y claves', () => {
    expect(normalizarTabla({ columns: ['a', 'b'], rows: [[1, 2]] })).toEqual([{ a: 1, b: 2 }]);
    const m = mapear(volcado(), { uuid });
    const s = m.estado;
    const id = (t: string, z: string) => m.mapa[t][z];
    expect(s.temporada).toMatchObject({ inicio: '2026-09-14', fin: '2027-06-22' });
    expect(s.temporada.config).toMatchObject({ cuotaSocio: 2500, precioPack: 35000, etiquetaPack: 'Pack de psico', packIncluye: [id('Activitats', ACT_PSICO)] });
    expect(s.actividades.find(a => a.id === id('Activitats', ACT_B))).toMatchObject({ tipoTarifa: 'fix', tarifa: 2550, horarios: [{ desde: '2026-09-14', dias: [3], inicio: '16:45', fin: '17:45' }] });
    expect(s.actividades.find(a => a.id === id('Activitats', ACT_SIN))!.horarios).toEqual([]);
    expect(s.monitores.find(x => x.id === id('Monitors', M_BIEL))).toMatchObject({ tarifaHora: 1650, iban: '' });
    // El IBAN nunca va al estado (ni al SQL): aparte, para cifrarlo con la clave de producción.
    expect(m.ibanes).toEqual({ [id('Monitors', M_ANA)]: IBAN_FICTICIO });
    expect(s.tarifas).toHaveLength(4);
    const ses = s.sesiones.find(x => x.id === id('Registres', 'zr-5'))!;
    expect(ses).toMatchObject({ minutos: 60, plaza: 1, clave: claveSesion(id('Activitats', ACT_B), '2026-10-07', 1) });
    expect(m.parametres.map(([k]) => k)).toEqual(['zite.portada.email', 'zite.portada.avisos', 'zite.activitats.portada']);
    expect(s.alumnos.find(a => a.id === id('AEE Students', AL_2))!.archivado).toBe(true);
    expect(s.cobros.find(c => c.id === id('AEE Cobraments', 'zk-1'))!.clave).toBe(`${s.temporada.id}|req-1`);
    expect(s.conceptos.find(c => c.id === id('AEE Conceptes', 'zc-q'))).toMatchObject({ actividadId: 'member', inscripcionId: null, clave: `${s.temporada.id}|${id('AEE Students', AL_1)}|member` });
    expect(s.inscripciones.every(i => i.actividadId !== PACK_ID)).toBe(true);
  });

  it('propone no migrar lo que parece prueba, en cascada, y respeta las decisiones', () => {
    const m = mapear(volcado(), { uuid });
    const fuera = (t: string) => m.excluidos.filter(e => e.tabla === t).map(e => e.id).sort();
    expect(fuera('Monitors')).toEqual([M_PROVA]);
    expect(fuera('AEE Students')).toEqual([AL_PROVA]);
    expect(fuera('Registres')).toEqual(['zr-3', 'zr-7']); // zr-3: duplicado B-02 (se queda zr-3b, la tocada después)
    expect(fuera('AEE Inscripcions')).toEqual(['zi-p']);
    expect(fuera('AEE Conceptes')).toEqual(['zc-h', 'zc-p']);
    expect(fuera('AEE Cobraments')).toEqual(['zk-3']);
    expect(m.estado.monitores.map(x => x.usuario)).not.toContain('test');
    // La asistencia de la sesión duplicada pasa a la que se conserva (una por alumno y sesión).
    expect(m.estado.asistencias.filter(a => a.sesionId === m.mapa.Registres['zr-3b'])).toHaveLength(1);
    // Con la decisión «migrar», el alumno vuelve (y lo que cuelga de él).
    const m2 = mapear(volcado(), { uuid, decisiones: { migrar: { 'AEE Students': [AL_PROVA] }, noMigrar: { 'AEE Tarifes': ['zt-4'] } } });
    expect(m2.estado.alumnos).toHaveLength(3);
    expect(m2.estado.inscripciones).toHaveLength(2);
    expect(m2.estado.tarifas).toHaveLength(3);
  });

  it('asignaciones con vigencia, sustituciones pendientes, liquidación pagada congelada y hallazgos', () => {
    const m = mapear(volcado(), { uuid });
    const s = m.estado;
    const id = (t: string, z: string) => m.mapa[t][z];
    const asigA = s.asignaciones.filter(a => a.actividadId === id('Activitats', ACT_A)).sort((a, b) => a.desde.localeCompare(b.desde));
    expect(asigA.map(a => [a.monitorId, a.desde, a.hasta])).toEqual([[id('Monitors', M_BIEL), '2026-09-14', '2026-10-05'], [id('Monitors', M_ANA), '2026-10-06', null]]);
    expect(s.sesiones.find(x => x.id === id('Registres', 'zr-4'))).toMatchObject({ substitucion: true, validacion: 'Pendenta', titularId: id('Monitors', M_ANA), monitorId: id('Monitors', M_BIEL), manual: true });
    const liq = s.liquidaciones[0];
    expect(liq).toMatchObject({ estado: 'Pagada', fechaPago: '2026-10-05', instantanea: { total: 2650, ajustes: 1000, importeSesiones: 1650, minutos: 60, sesiones: 1 } });
    expect(liq.instantanea!.lineas[0].actividadId).toBe(id('Activitats', ACT_A));
    const textos = m.hallazgos.map(h => h.texto).join('\n');
    expect(textos).toMatch(/Admin Simulat no tiene tarifa/);
    expect(textos).toMatch(/sustitución pendiente de validar/);
    expect(m.hallazgos.some(h => h.nivel === 'prueba')).toBe(false);
    expect(m.administradores.map(a => a.usuario)).toEqual(['admin.simulat']);
  });

  it('un cargo vivo sin inscripción bloquea la carga', () => {
    const v = volcado();
    (v['AEE Conceptes'] as FilaZite[]).push({ id: 'zc-viu', 'Student Id': AL_1, 'Season Id': T, 'Activity Id': ACT_B, 'Registration Id': 'zi-no', Period: '2026-11', Label: 'Teatre', 'Amount Cents': 1250, Void: false });
    const m = mapear(v, { uuid });
    expect(m.hallazgos.filter(h => h.nivel === 'bloqueo').map(h => h.ziteId)).toEqual(['zc-viu']);
    expect(m.estado.conceptos.some(c => c.id === m.mapa['AEE Conceptes']?.['zc-viu'])).toBe(false);
  });

  it('el SQL se carga en una D1 vacía con los triggers, reproduce la misma base y la prueba en seco funciona', async () => {
    const m = mapear(volcado(), { uuid });
    const { db, sentencias } = registrador(crearD1());
    await cargar(env(db), m, { instante: '2026-11-29T10:00:00.000Z', uuid });
    const sql = [GUARDA_BASE_VACIA, ...sentencias].join('\n');
    expect(sql).not.toContain(IBAN_FICTICIO);
    const d1 = crearD1();
    d1.db.exec(sql);
    const cuenta = (t: string) => Number(d1.db.prepare(`SELECT count(*) AS n FROM ${t}`).all()[0].n);
    expect([cuenta('sessions'), cuenta('monitors'), cuenta('alumnes'), cuenta('conceptes'), cuenta('cobraments'), cuenta('assignacions')]).toEqual([
      m.estado.sesiones.length, 3, 2, 4, 2, m.estado.asignaciones.length,
    ]);
    expect(cuenta('credencials')).toBe(0);
    expect(d1.db.prepare(`SELECT estat, instantania IS NOT NULL AS c FROM liquidacions`).all()).toEqual([{ estat: 'Pagada', c: 1 }]);
    // Mes cerrado: la base rechaza tocar sus sesiones.
    expect(() => d1.db.exec(`DELETE FROM sessions WHERE data = '2026-09-15'`)).toThrow(/mes barrat/);
    // Cargar dos veces: la guarda aborta.
    expect(() => d1.db.exec(GUARDA_BASE_VACIA)).toThrow();

    const p = await probar(env(d1 as unknown as D1Database), { hoy: '2026-11-29', hasta: '2026-12-31', meses: ['2026-10', '2026-12'], uuid });
    expect(p.generacion.fechasNuevas).not.toContain('2026-12-08'); // día no lectivo
    expect(p.generacion.nuevasPorMes['2026-12']).toBeGreaterThan(0);
    const oct = p.liquidaciones['2026-10'];
    expect(oct.find(r => r.monitor === 'Ana Portet')).toMatchObject({ sesiones: 2, total: 3000, pendientes: 0 });
    expect(oct.find(r => r.monitor === 'Biel Ficticí')).toMatchObject({ pendientes: 1 });
    expect(p.familias).toMatchObject({ previsto: 1250 * 3 + 2500, cobrado: 2250 });
    const md = informe(m, p, { fecha: '2026-11-29', volcado: '(ficticio)' });
    expect(md).toContain('ES•• ••••');
    expect(md).not.toContain(IBAN_FICTICIO);
  });
});
