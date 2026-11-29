import {
  activarCuenta, anadirAjuste, anadirNoLectivo, anadirPrueba, anularCobros, anularConcepto, ajustarConcepto, archivarAlumno, asignarMonitor,
  avanzarLiquidaciones, baixaInscripcion, buscarParaPrueba, cambiarEstadoLiquidacion, cambiarHorario, cambiarPin, cambiarSocio, cobrarConceptos,
  corregirHora, corregirLiquidacionPagada, crearAlumno, csvCrubaments, eliminarAjuste, eliminarAlumno, eliminarInscripcion, eliminarSubstitucionTemporal,
  esAdminRol, esMonitorQueImparte, finalizarAsignacion, generarCodigoActivacion, generarSesiones, guardarActividad, guardarConfigTemporada, guardarLista,
  guardarMonitor, guardarObservaciones, guardarSubstitucionTemporal, guardarTarifa, iniciarSesion, inscribir, marcarSesion, monitor, normalizar,
  registrarClaseExtra, registrarCobro, resolverClaseExtra, retirarPrueba, revelarIban, revisarPrueba, sellarRegistro, validarSubstituciones,
  type Actor, type EstadoAee, type Monitor, type Resultado,
} from '@garona/reglas-aee';
import { AHORA_DEMO, CODIGO_DEMO, PIN_DEMO, estadoInicial } from '@garona/reglas-aee/semilla';
import { ErrorFuente, type Accion, type Fuente, type Instantanea, type Perfil, type ResultadoAccion } from './tipos';

/*
 * Fuente «demo»: el estado ficticio vive en memoria (se pierde al recargar). Cada acción pasa
 * por la regla del paquete, como en el servidor; si la regla rechaza, el mismo error 422.
 */

const perfilDe = (m: Monitor): Perfil => ({ id: m.id, nombre: m.nombre, usuario: m.usuario, rol: m.rol, admin: esAdminRol(m.rol), imparte: esMonitorQueImparte(m) });
const regla = (m: string) => new ErrorFuente(422, m, 'regla');
const instante = () => new Date().toISOString();

function descargar(nombre: string, texto: string) {
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = nombre; a.click();
  URL.revokeObjectURL(url);
}

export function crearFuenteDemo(): Fuente {
  let estado = estadoInicial();
  let yo: Perfil | null = null;
  const oyentes = new Set<() => void>();
  // Las reglas no leen el reloj: el registro se sella aquí, al guardar (en el servidor, al insertar).
  const guardar = (s: EstadoAee) => { estado = sellarRegistro(s, instante()); oyentes.forEach(f => f()); };
  const aplicar = (r: Resultado | { ok: true; estado: EstadoAee; aviso?: string } | { ok: false; mensaje: string }, datos: Record<string, unknown> = {}): ResultadoAccion => {
    if (!r.ok) throw regla(r.mensaje);
    // Como el trabajo diario del servidor: las sesiones que falten se generan al guardar.
    guardar(generarSesiones(r.estado, AHORA_DEMO));
    return { aviso: r.aviso ?? null, datos };
  };
  const actor = (admin: boolean): Actor => {
    if (!yo) throw new ErrorFuente(401, 'Cau tornar a entrar.');
    return { id: yo.id, nombre: yo.nombre, admin: admin && yo.admin };
  };
  const instantaneaDemo = (): Instantanea => ({ estado, ahora: AHORA_DEMO, versiones: {}, extra: {} });

  function hacer(a: Accion): ResultadoAccion {
    const s = estado;
    const adm = () => actor(true);
    switch (a.t) {
      case 'lista': return aplicar(guardarLista(s, a.id, a.canvis, actor(true), AHORA_DEMO));
      case 'prova': return aplicar((a.retirar ? retirarPrueba : anadirPrueba)(s, a.id, a.alumneId, actor(true), AHORA_DEMO));
      case 'marcar': {
        const act = actor(a.admin);
        const r = marcarSesion(s, a.id, a.accio, act, a.substitutId);
        if (!r.ok || a.inici === undefined || a.fi === undefined || a.accio === 'anullada') return aplicar(r);
        const x = r.estado.sesiones.find(y => y.id === a.id)!;
        return aplicar(x.inicio === a.inici && x.fin === a.fi ? r : corregirHora(r.estado, a.id, a.inici, a.fi, act));
      }
      case 'hora': return aplicar(corregirHora(s, a.id, a.inici, a.fi, actor(a.admin)));
      case 'extra': return aplicar(registrarClaseExtra(s, a.datos, actor(a.admin), AHORA_DEMO));
      case 'validar': return aplicar(validarSubstituciones(s, a.ids, adm()));
      case 'resolverExtras': {
        let r: Resultado = { ok: true, estado: s };
        for (const id of a.ids) if (r.ok) r = resolverClaseExtra(r.estado, id, a.aprovar, adm());
        return aplicar(r);
      }
      case 'revisarPrueba': return aplicar(revisarPrueba(s, a.id, a.decisio, adm(), a.inscripcio));
      case 'noLectivo': return aplicar(anadirNoLectivo(s, a.fecha, a.motivo, adm()));
      case 'crearAlumno': {
        const r = crearAlumno(s, { nombre: a.nombre, clase: a.clase, nivel: a.nivel }, adm());
        return aplicar(r, r.ok ? { alumno: r.estado.alumnos.at(-1) } : {});
      }
      case 'archivar': return aplicar(archivarAlumno(s, a.id, a.archivar, adm()));
      case 'eliminarAlumno': return aplicar(eliminarAlumno(s, a.id, adm()));
      case 'inscribir': return aplicar(inscribir(s, a.datos, adm()));
      case 'baixa': return aplicar(baixaInscripcion(s, a.id, a.fecha, a.motivo, adm()));
      case 'eliminarInscripcion': return aplicar(eliminarInscripcion(s, a.id, adm()));
      case 'socio': return aplicar(cambiarSocio(s, a.alumnoId, a.socio, { importe: a.importe, exento: a.exento, motivo: a.motivo }, adm()));
      case 'crubar': {
        const r = cobrarConceptos(s, { conceptoIds: a.conceptos, fecha: a.fecha, metodo: a.metodo, requestId: a.peticio }, adm());
        return aplicar(r, r.ok ? { cobraments: r.cobroIds } : {});
      }
      case 'cobro': return aplicar(registrarCobro(s, { requestId: a.peticio, conceptoId: a.conceptoId, importe: a.importe, fecha: a.fecha, metodo: a.metodo }, adm()));
      case 'anularCobros': return aplicar(anularCobros(s, a.ids, a.motivo, adm()));
      case 'ajustarConcepto': return aplicar(ajustarConcepto(s, a.id, { importe: a.importe, exento: a.exento }, a.motivo, adm()));
      case 'anularConcepto': return aplicar(anularConcepto(s, a.id, a.motivo, adm()));
      case 'guardarMonitor': return aplicar(guardarMonitor(s, a.datos, adm()));
      case 'codigo': {
        const codi = String(100000 + Math.floor(Math.random() * 900000));
        return aplicar(generarCodigoActivacion(s, a.monitorId, codi, adm(), instante()), { codi });
      }
      case 'avanzarLiq': return aplicar(avanzarLiquidaciones(s, a.mes, a.ids, a.destino, adm(), { fechaPago: a.fechaPago, hoy: AHORA_DEMO.fecha }));
      case 'estadoLiq': return aplicar(cambiarEstadoLiquidacion(s, a.monitorId, a.mes, a.destino, adm(), { fechaPago: a.fechaPago, motivo: a.motivo, hoy: AHORA_DEMO.fecha }));
      case 'corregirLiq': return aplicar(corregirLiquidacionPagada(s, a.monitorId, a.mes, a.motivo, adm(), AHORA_DEMO.fecha));
      case 'observaciones': return aplicar(guardarObservaciones(s, a.monitorId, a.mes, a.texto, adm()));
      case 'ajuste': return aplicar(anadirAjuste(s, { monitorId: a.monitorId, mes: a.mes, motivo: a.motivo, importe: a.importe }, adm()));
      case 'eliminarAjuste': return aplicar(eliminarAjuste(s, a.id, adm()));
      case 'guardarActividad': return aplicar(guardarActividad(s, a.datos, adm()));
      case 'horario': return aplicar(cambiarHorario(s, a.id, { desde: a.desde, dias: a.dias, inicio: a.inicio, fin: a.fin }, adm()));
      case 'asignar': return aplicar(asignarMonitor(s, a.datos, adm()));
      case 'finalizarAsignacion': return aplicar(finalizarAsignacion(s, a.id, a.fins, adm()));
      case 'substitucion': return aplicar(guardarSubstitucionTemporal(s, a.datos, adm()));
      case 'eliminarSubstitucion': return aplicar(eliminarSubstitucionTemporal(s, a.id, adm()));
      case 'configTemporada': return aplicar(guardarConfigTemporada(s, a.config, adm()));
      case 'tarifas': {
        let r: Resultado = { ok: true, estado: s, aviso: 'Sense cambis.' };
        for (const c of a.cambios) if (r.ok) r = guardarTarifa(r.estado, a.actividadId, c.frecuencia, c.importe, adm());
        return aplicar(r);
      }
    }
  }

  return {
    modo: 'demo',
    jo: async () => yo,
    async entrar(usuari, pin) {
      const r = iniciarSesion(estado, usuari, pin, instante());
      guardar(r.estado);
      if (!r.ok) throw new ErrorFuente(401, r.mensaje, 'acces');
      yo = perfilDe(monitor(estado, r.monitorId)!);
      return yo;
    },
    async activar(usuari, codi, pin, pin2) {
      const r = activarCuenta(estado, usuari, codi, pin, pin2, instante());
      guardar(r.estado);
      if (!r.ok) throw new ErrorFuente(401, r.mensaje, 'acces');
      yo = perfilDe(monitor(estado, r.monitorId)!);
      return yo;
    },
    async sortir() { yo = null; },
    async cambiarPin(actual, pin, pin2) {
      if (!yo) throw new ErrorFuente(401, 'Cau tornar a entrar.');
      const r = cambiarPin(estado, yo.id, actual, pin, pin2, instante());
      guardar(r.estado);
      if (!r.ok) throw regla(r.mensaje);
    },
    leer: async () => instantaneaDemo(),
    leerYa: () => instantaneaDemo(),
    suscribir(f) { oyentes.add(f); return () => { oyentes.delete(f); }; },
    hacer: async a => hacer(a),
    async buscarPrueba(sesionId, q) {
      const ses = estado.sesiones.find(x => x.id === sesionId);
      return ses ? buscarParaPrueba(estado, ses, q).map(a => ({ id: a.id, nombre: a.nombre, clase: a.clase })) : [];
    },
    async revelarIban(monitorId) {
      aplicar(revelarIban(estado, monitorId, actor(true)));
      return monitor(estado, monitorId)?.iban ?? '';
    },
    async registro({ q }) {
      const n = normalizar(q ?? '');
      return {
        entradas: estado.registro.filter(r => !n || normalizar(`${r.accion} ${r.detalle} ${r.quien}`).includes(n))
          .map((r, i) => ({ id: String(i), at: r.at, quien: r.quien, accion: r.accion, detalle: r.detalle })),
        seguent: null,
      };
    },
    async exportarCsv(ids) { descargar('crubaments-aee-demo.csv', csvCrubaments(estado, ids)); },
    reiniciar() { guardar(estadoInicial()); },
    demo: { pin: PIN_DEMO, usuario: 'quim.rius', codigo: CODIGO_DEMO, ahora: AHORA_DEMO, usuarios: ['pau.arjo', 'marta.sola', 'admin.demo'] },
  };
}
