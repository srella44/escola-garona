import {
  ACTIVIDADES, ADMIN_ID, AHORA_DEMO, ALUMNOS, ASIGNACIONES, MONITORES, NO_LECTIVOS, PACK_ID, TARIFAS, TEMPORADA,
  type EstadoAsistencia, type EstadoDemo, type Frecuencia,
} from './datos';
import {
  anadirAjuste, anadirPrueba, archivarAlumno, baixaInscripcion, cambiarEstadoLiquidacion, cambiarSocio, corregirHora, generarSesiones,
  guardarLista, guardarSubstitucionTemporal, inscribir, marcarSesion, monitoresDelMes, plantilla, registrarClaseExtra,
  registrarCobro, saldoConcepto, sesionEmpezada, type Actor, type Resultado,
} from './logica';

/*
 * Estado inicial de la demo construido con las MISMAS reglas que usa la interfaz
 * (si una regla rechaza un paso, la semilla falla y los tests lo detectan).
 */

/** Credenciales de la demo (ficticias): PIN de todos y código de primer acceso de Quim Rius. */
export const PIN_DEMO = '2580';
export const CODIGO_DEMO = '482913';

export const ADMIN: Actor = { id: ADMIN_ID, nombre: 'Administracion AEE (demo)', admin: true };
/** En la demo, la consola actúa en nombre de la persona administradora que ha entrado (para el registro de cambios). */
export function fijarAdministrador(id: string, nombre: string) { Object.assign(ADMIN, { id, nombre }); }
const comoMonitor = (id: string): Actor => ({ id, nombre: MONITORES.find(m => m.id === id)!.nombre, admin: false });

export function estadoVacio(): EstadoDemo {
  return {
    temporada: TEMPORADA, actividades: ACTIVIDADES, monitores: MONITORES, asignaciones: ASIGNACIONES, substituciones: [],
    noLectivos: NO_LECTIVOS, sesiones: [], liquidaciones: [], ajustes: [], alumnos: ALUMNOS, tarifas: TARIFAS,
    socios: [], inscripciones: [], conceptos: [], cobros: [], asistencias: [], registro: [], secuencia: 100,
    credenciales: MONITORES.map(m => ({ monitorId: m.id, pin: m.id === 'm-quim' ? null : PIN_DEMO, codigoActivacion: m.id === 'm-quim' ? CODIGO_DEMO : null, intentos: 0, bloqueado: false })),
    pruebas: [],
  };
}

/** Pseudoaleatorio determinista (misma demo en cada carga). */
const azar = (t: string) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 100;

export function estadoInicial(): EstadoDemo {
  let s = estadoVacio();
  const paso = (r: Resultado) => {
    if (!r.ok) throw new Error(`Semilla: ${r.mensaje}`);
    s = r.estado;
  };

  // Monitores y sesiones de octubre (mes ya liquidado).
  paso(guardarSubstitucionTemporal(s, { actividadId: 'a-escacs', plaza: 1, substitutoId: 'm-pau', desde: '2026-11-16', hasta: '2026-12-04', dias: [], tarifaHora: null, observaciones: 'Baisha temporau deth titular (demo)' }, ADMIN));
  s = generarSesiones(s, { fecha: '2026-10-31', hora: '23:59' });
  paso(marcarSesion(s, 'a-teatre|2026-10-21|p1', 'anullada', ADMIN));
  paso(anadirAjuste(s, { monitorId: 'm-aina', mes: '2026-10', motivo: 'Material de psicomotricitat', importe: 1500 }, ADMIN));
  for (const m of monitoresDelMes(s, '2026-10')) {
    paso(cambiarEstadoLiquidacion(s, m, '2026-10', 'Enviada', ADMIN, { hoy: '2026-11-02' }));
    paso(cambiarEstadoLiquidacion(s, m, '2026-10', 'Revisada', ADMIN));
    if (['m-aina', 'm-jep', 'm-nuri'].includes(m)) paso(cambiarEstadoLiquidacion(s, m, '2026-10', 'Pagada', ADMIN, { fechaPago: '2026-11-05' }));
  }

  // Noviembre hasta hoy.
  s = generarSesiones(s, AHORA_DEMO);
  paso(marcarSesion(s, 'a-multiesport|2026-11-10|p1', 'substitut', comoMonitor('m-marta'), 'm-nuri'));
  paso(corregirHora(s, 'a-escacs|2026-11-05|p1', '16:45', '17:45', comoMonitor('m-jep')));
  paso(registrarClaseExtra(s, { actividadId: 'a-robotica', fecha: '2026-11-24', inicio: '17:30', fin: '19:00', tipo: 'Recuperacion', monitorId: 'm-pau', detalle: 'Recuperacion deth dia non lectiu deth 20' }, comoMonitor('m-pau'), AHORA_DEMO));
  paso(cambiarEstadoLiquidacion(s, 'm-jep', '2026-11', 'Enviada', ADMIN, { hoy: '2026-11-25' }));

  // Familias: socios, inscripciones, cobros.
  const socios = ['al-01', 'al-02', 'al-03', 'al-04', 'al-05', 'al-06', 'al-07', 'al-08', 'al-09', 'al-10', 'al-11', 'al-13', 'al-15', 'al-16', 'al-17', 'al-19', 'al-20', 'al-22', 'al-24', 'al-26', 'al-29'];
  for (const id of socios) paso(cambiarSocio(s, id, true, id === 'al-03' ? { exento: true, motivo: 'Ajuda sociau (demo)' } : {}, ADMIN));

  const ins: [string, string, Frecuencia, { exento?: boolean; motivo?: string; fin?: string }?][] = [
    ['al-01', PACK_ID, 'Pack'], ['al-02', PACK_ID, 'Pack'],
    ['al-10', 'a-psico-dl', 'Mensuau'], ['al-11', 'a-psico-dl', 'Mensuau'], ['al-12', 'a-psico-dl', 'Mensuau'],
    ['al-03', 'a-psico-dl', 'Mensuau', { exento: true, motivo: 'Ajuda sociau (demo)' }],
    ['al-19', 'a-psico-dj', 'Annau'], ['al-20', 'a-psico-dj', 'Annau'], ['al-21', 'a-psico-dj', 'Mensuau'],
    ['al-29', 'a-psico-dl', 'Mensuau', { fin: '2026-10-31' }],
    ['al-06', 'a-escacs', 'Mensuau'], ['al-07', 'a-escacs', 'Annau'], ['al-08', 'a-escacs', 'Mensuau'],
    ['al-15', 'a-escacs', 'Mensuau'], ['al-16', 'a-escacs', 'Annau'], ['al-24', 'a-escacs', 'Mensuau'],
    ['al-04', 'a-teatre', 'Mensuau'], ['al-05', 'a-teatre', 'Annau'], ['al-13', 'a-teatre', 'Mensuau'],
    ['al-14', 'a-teatre', 'Mensuau'], ['al-22', 'a-teatre', 'Mensuau'],
    ['al-08', 'a-robotica', 'Mensuau'], ['al-09', 'a-robotica', 'Mensuau'], ['al-17', 'a-robotica', 'Mensuau'],
    ['al-18', 'a-robotica', 'Mensuau'], ['al-26', 'a-robotica', 'Mensuau'],
    ['al-04', 'a-multiesport', 'Mensuau'], ['al-13', 'a-multiesport', 'Mensuau'], ['al-23', 'a-multiesport', 'Mensuau'],
    ['al-07', 'a-multiesport', 'Mensuau'], ['al-25', 'a-multiesport', 'Annau'],
  ];
  for (const [alumnoId, actividadId, frecuencia, op] of ins) {
    paso(inscribir(s, { alumnoId, actividadId, frecuencia, inicio: '2026-10-01', fin: op?.fin, exento: !!op?.exento, motivo: op?.motivo ?? '' }, ADMIN));
  }
  const insBaixa = s.inscripciones.find(i => i.alumnoId === 'al-14' && i.actividadId === 'a-teatre')!;

  let n = 0;
  for (const c of [...s.conceptos]) {
    const sal = saldoConcepto(s, c);
    if (c.anulado || c.exento || sal.pendiente === 0) continue;
    const r = azar(c.clave);
    const vencido = c.periodo === 'annual' || c.periodo <= '2026-11';
    if (!vencido || r < 20) continue;
    const parcial = c.periodo === 'annual' && r < 55;
    const importe = parcial ? Math.round(sal.pendiente / 2) : sal.pendiente;
    const fecha = c.periodo === 'annual' || c.periodo === '2026-10' ? '2026-10-06' : '2026-11-05';
    paso(registrarCobro(s, { requestId: `semilla-${++n}`, conceptoId: c.id, importe, fecha, metodo: r % 3 === 0 ? 'Efectiu' : 'Transferéncia' }, ADMIN));
  }
  paso(baixaInscripcion(s, insBaixa.id, '2026-11-15', 'Cambi d’orari familiar (demo)', ADMIN));
  paso(archivarAlumno(s, 'al-29', true, ADMIN));
  paso(archivarAlumno(s, 'al-30', true, ADMIN));

  // Listas de noviembre ya pasadas (la última de cada actividad queda pendiente para la demo).
  const ultimas = new Map<string, string>();
  for (const ses of s.sesiones) if (ses.fecha < AHORA_DEMO.fecha && ses.tipo !== 'Cancelada') ultimas.set(ses.actividadId, ses.id);
  for (const ses of s.sesiones) {
    if (ses.fecha < '2026-11-01' || ses.tipo === 'Cancelada' || ses.aprobacion || !sesionEmpezada(ses, AHORA_DEMO) || ses.fecha === AHORA_DEMO.fecha) continue;
    if ([...ultimas.values()].includes(ses.id)) continue;
    const cambios: Record<string, EstadoAsistencia> = {};
    for (const p of plantilla(s, ses)) cambios[p.alumno.id] = azar(ses.id + p.alumno.id) < 12 ? 'ABSENT' : 'PRESENT';
    if (Object.keys(cambios).length) paso(guardarLista(s, ses.id, cambios, ADMIN, AHORA_DEMO));
  }

  // Un alumno a prueba pendiente de revisar (aparece en «Avisi»).
  paso(anadirPrueba(s, 'a-psico-dl|2026-11-23|p1', 'al-28', comoMonitor('m-aina'), AHORA_DEMO));

  // Registro: solo los hitos interesantes, con horas fijas.
  const hitos = new Set(['Substitucion temporau sauvada', 'Classa anullada', 'Pagament Pagada', 'Pagament Revisada', 'Pagament Enviada', 'Substitucion marcada',
    'Classa extra registrada', 'Registre corregit', 'Alumne a pròva', 'Baisha d’inscripcion', 'Alumne archivat', 'Ajustament apondut']);
  const registro = s.registro.filter(r => hitos.has(r.accion) && !(r.accion === 'Pagament Enviada' && r.detalle.includes('octobre')));
  s = { ...s, registro: registro.map((r, i) => ({ ...r, at: new Date(Date.UTC(2026, 10, 26, 16, 0) - i * 47 * 60000).toISOString() })) };
  return s;
}
