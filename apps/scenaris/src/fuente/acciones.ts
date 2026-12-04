import {
  ajustar, alternarAbsencia, alternarTurnoAlumnado, barrarTorn, cerrarParticipacion, cerrarTrimestre, crearTurno, fijarEstadoTurno, fijarModoMedia,
  guardarTexto, marcarNoRealizado, ponerNotas, reabrirInforme, reabrirParticipacion, reabrirTorn, registrarEleccion, revisarInforme, suprimirEleccion,
  acabarSustitucion, crearSustitucion, alternarBajaAlumno, eliminarAlumnos, asignarResponsables, asignarTutor, fijarFormaCaratula, guardarAlumno, guardarEscenario,
  type Docente, type EstadoEscenaris,
} from '@garona/reglas-escenarios';
import type { Accion, ResultadoAccion } from './tipos';

/**
 * Una acción con las reglas del paquete. La demo la usa como resultado; con la API, la interfaz la
 * aplica primero en local (respuesta inmediata y el mismo mensaje de error sin ir al servidor) y el
 * servidor, que vuelve a decidir con sus datos, tiene la última palabra.
 */
export function aplicar(s: EstadoEscenaris, a: Accion, yoBase: Docente, instante: string, idNuevo = () => `nou-${Date.now()}`): ResultadoAccion {
  // La excepción confirmada en la interfaz viaja con quien actúa (las reglas la miran en `yo.excepcion`).
  const yo: Docente = a.excepcion ? { ...yoBase, excepcion: a.excepcion } : yoBase;
  switch (a.t) {
    case 'elegir': return registrarEleccion(s, { alumnoId: a.alumnoId, escenarioId: a.escenarioId, trimestreId: a.trimestreId, turno: a.turno, plazaExcepcional: a.excepcional, motivo: a.motivo, excepcion: a.excepcion }, yo, instante);
    case 'absent': return marcarNoRealizado(s, yo, a.alumnoId, a.trimestreId, a.turno, instante, a.excepcion);
    case 'suprimir': return suprimirEleccion(s, yo, a.alumnoId, a.trimestreId, a.turno, instante, a.excepcion);
    case 'notas': return ponerNotas(s, yo, a.partId, a.cambios);
    case 'barrar': return cerrarParticipacion(s, yo, a.partId, instante);
    case 'absencia': {
      const r = alternarAbsencia(s, yo, a.partId, instante);
      return r.ok ? { ok: true, estado: r.estado, extra: { marcada: r.marcada } } : r;
    }
    case 'reabrir': return reabrirParticipacion(s, yo, a.partId, instante);
    case 'texto': {
      const r = guardarTexto(s, yo, a.partId, a.texto, a.revision, instante);
      if (!r.ok) return r;
      if (!a.barrar) return { ok: true, estado: r.estado, extra: { revision: r.revision } };
      const b = barrarTorn(r.estado, yo, a.partId, instante);
      return b.ok ? { ok: true, estado: b.estado, extra: { revision: r.revision } } : b;
    }
    case 'barrarTorn': return barrarTorn(s, yo, a.partId, instante);
    case 'reabrirTorn': return reabrirTorn(s, yo, a.partId, instante);
    case 'revisar': return revisarInforme(s, yo, a.alumnoId, a.trimestreId, a.textoFamilias, a.validar, instante);
    case 'reabrirInforme': return reabrirInforme(s, yo, a.alumnoId, a.trimestreId, instante);
    case 'ajuste': return ajustar(s, yo, a.alumnoId, a.trimestreId, a.objetivo, a.valor, a.motivo, instante);
    case 'webTurno': return alternarTurnoAlumnado(s, yo, a.turnoId, a.abierto, instante);
    case 'estadoTurno': return fijarEstadoTurno(s, yo, a.turnoId, a.estado, instante);
    case 'nuevoTurno': return crearTurno(s, yo, a.trimestreId, idNuevo(), instante);
    case 'modoMedia': return fijarModoMedia(s, yo, a.modo, instante);
    case 'trimestre': return cerrarTrimestre(s, yo, a.trimestreId, a.cerrado, instante);
    case 'alumno': {
      const r = guardarAlumno(s, yo, a.id, a.datos, idNuevo(), instante);
      return r.ok ? { ok: true, estado: r.estado, extra: { id: r.alumno.id } } : r;
    }
    case 'bajaAlumno': return alternarBajaAlumno(s, yo, a.id, a.activo, instante);
    case 'eliminarAlumnos': {
      const r = eliminarAlumnos(s, yo, a.ids, instante);
      return r.ok ? { ok: true, estado: r.estado, extra: { eliminats: r.eliminados.length } } : r;
    }
    case 'tutor': return asignarTutor(s, yo, a.claseId, a.docenteId, instante);
    case 'responsables': {
      const r = asignarResponsables(s, yo, a.escenarioId, a.etapa, a.docentes, instante, { abiertas: a.abiertas });
      return r.ok ? { ok: true, estado: r.estado, extra: { actualizades: r.actualizadas } } : r;
    }
    case 'escenario': {
      const r = guardarEscenario(s, yo, a.id, a.datos, idNuevo(), instante, { abiertas: a.abiertas });
      return r.ok ? { ok: true, estado: r.estado, extra: { id: r.escenario.id, actualizades: r.actualizadas } } : r;
    }
    case 'formaCaratula': return fijarFormaCaratula(s, yo, a.forma, instante);
    case 'baja': return crearSustitucion(s, yo, { titularId: a.titularId, sustitutoId: a.sustitutoId, inicio: a.inicio, finPrevista: a.finPrevista }, idNuevo(), instante);
    case 'finBaja': return acabarSustitucion(s, yo, a.id, instante);
  }
}
