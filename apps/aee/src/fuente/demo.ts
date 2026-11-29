import {
  activarCuenta, anadirAjuste, anadirNoLectivo, aplicarNoLectivos, cambiarFechasTemporada, preverNoLectivos, quitarNoLectivo, validarDocumento, anadirPrueba, anularCobros, anularConcepto, ajustarConcepto, archivarAlumno, asignarMonitor,
  avanzarLiquidaciones, baixaInscripcion, buscarParaPrueba, cambiarEstadoLiquidacion, cambiarHorario, cambiarPin, cambiarSocio, cobrarConceptos,
  corregirHora, corregirLiquidacionPagada, crearAlumno, csvCrubaments, eliminarAjuste, eliminarAlumno, eliminarInscripcion, eliminarSubstitucionTemporal,
  esAdminRol, esMonitorQueImparte, finalizarAsignacion, generarCodigoActivacion, generarSesiones, guardarActividad, guardarConfigTemporada, guardarLista,
  guardarMonitor, guardarObservaciones, guardarSubstitucionTemporal, guardarTarifa, iniciarSesion, inscribir, marcarSesion, monitor, normalizar,
  registrarClaseExtra, registrarCobro, resolverClaseExtra, retirarPrueba, revelarIban, revisarPrueba, sellarRegistro, validarSubstituciones,
  type Actor, type EstadoAee, type Monitor, type Resultado,
} from '@garona/reglas-aee';
import { AHORA_DEMO, CODIGO_DEMO, PIN_DEMO, estadoInicial } from '@garona/reglas-aee/semilla';
import { ErrorFuente, type Accion, type Fuente, type Instantanea, type MetaDocumento, type Pantalla, type Perfil, type ResultadoAccion } from './tipos';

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
  // «Data d'inici d'usatge dera app» (en la API, el parámetro `aee.generar_des_de`).
  let inicioUso: string | null = null;
  const oyentes = new Set<() => void>();
  // Las reglas no leen el reloj: el registro se sella aquí, al guardar (en el servidor, al insertar).
  const guardar = (s: EstadoAee) => { estado = sellarRegistro(s, instante()); oyentes.forEach(f => f()); };
  const aplicar = (r: Resultado | { ok: true; estado: EstadoAee; aviso?: string } | { ok: false; mensaje: string }, datos: Record<string, unknown> = {}): ResultadoAccion => {
    if (!r.ok) throw regla(r.mensaje);
    // Como el trabajo diario del servidor: las sesiones que falten se generan al guardar.
    guardar(generarSesiones(r.estado, AHORA_DEMO, inicioUso ?? undefined));
    return { aviso: r.aviso ?? null, datos };
  };
  const actor = (admin: boolean): Actor => {
    if (!yo) throw new ErrorFuente(401, 'Cau tornar a entrar.');
    return { id: yo.id, nombre: yo.nombre, admin: admin && yo.admin };
  };
  // Calendarios subidos: solo en memoria (se pierden al recargar), como el resto de la demo.
  const documentos: (MetaDocumento & { temporadaId: string; blob: Blob; url: string })[] = [];
  const meta = ({ temporadaId: _t, blob: _b, url: _u, ...m }: (typeof documentos)[number]): MetaDocumento => m;
  const extraDe = (p?: Pantalla): Record<string, unknown> => {
    const t = estado.temporada;
    const docs = documentos.filter(d => d.temporadaId === t.id).reverse();
    if (p?.p === 'inici') return { calendariPendent: !docs.some(d => d.actual) };
    if (p?.p !== 'calendari') return {};
    return {
      inicioUso, temporadaSel: { id: t.id, nombre: t.nombre, inicio: t.inicio, fin: t.fin, estado: 'Activa' },
      temporadas: [{ id: t.id, nombre: t.nombre, inicio: t.inicio, fin: t.fin, estado: 'Activa' }],
      noLectivosSel: estado.noLectivos.filter(n => n.fecha >= t.inicio && n.fecha <= t.fin),
      documento: docs.find(d => d.actual) ? meta(docs.find(d => d.actual)!) : null, anteriores: docs.filter(d => !d.actual).map(meta),
    };
  };
  const instantaneaDemo = (p?: Pantalla): Instantanea => ({ estado, ahora: AHORA_DEMO, versiones: {}, extra: extraDe(p) });

  const adminDemo = () => {
    const a = actor(true);
    if (!a.admin) throw new ErrorFuente(403, 'Sonque era administracion dera AEE pòt hèr aquerò.');
    return a;
  };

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
      case 'noLectivos': return aplicar(aplicarNoLectivos(s, a.cambios, adm()));
      case 'inicioUso': {
        adm();
        if (a.fecha !== null && !/^\d{4}-\d{2}-\d{2}$/.test(a.fecha)) throw regla('Data non valida.');
        inicioUso = a.fecha;
        return aplicar({ ok: true, estado: { ...s, registro: [{ at: '', quien: adm().nombre, accion: 'Data d’inici d’usatge', detalle: a.fecha ?? '—' }, ...s.registro] } });
      }
      case 'fechasTemporada': return aplicar(a.id === s.temporada.id ? cambiarFechasTemporada(s, a.inicio, a.fin, adm()) : { ok: false, mensaje: 'Temporada non trobada.' });
      case 'quitarNoLectivo': return aplicar(quitarNoLectivo(s, a.fecha, adm()));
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
    leer: async p => instantaneaDemo(p),
    leerYa: p => instantaneaDemo(p),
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
    async subirCalendario(temporadaId, f) {
      const a = adminDemo();
      const bytes = new Uint8Array(await f.arrayBuffer());
      const e = validarDocumento({ nombre: f.name, mime: f.type, bytes });
      if (e) throw regla(e);
      for (const d of documentos) if (d.temporadaId === temporadaId) d.actual = false;
      const blob = new Blob([bytes], { type: f.type });
      const d = { id: `doc-${documentos.length + 1}`, nom: f.name, mime: f.type, mida: bytes.length, actual: true, pujatAt: instante(), pujatPer: a.nombre, temporadaId, blob, url: URL.createObjectURL(blob) };
      documentos.push(d);
      guardar({ ...estado, registro: [{ at: '', quien: a.nombre, accion: 'Calendari escolar pujat', detalle: `${estado.temporada.nombre} · ${f.name}` }, ...estado.registro] });
      return meta(d);
    },
    urlDocumento: id => documentos.find(d => d.id === id)?.url ?? '',
    async bytesDocumento(id) {
      const d = documentos.find(x => x.id === id);
      if (!d) throw new ErrorFuente(404, 'Document non trobat.');
      return d.blob.arrayBuffer();
    },
    async preverNoLectivos(cambios) {
      adminDemo();
      const r = preverNoLectivos(estado, cambios);
      if (!r.ok) throw regla(r.mensaje);
      const e = r.efecto;
      return { anadits: e.anadidos.length, tirats: e.quitados.length, renomenats: e.renombrados.length, anullades: e.anuladas, restablides: e.restauradas, senseTocar: e.sinTocar };
    },
    async exportarCsv(ids) { descargar('crubaments-aee-demo.csv', csvCrubaments(estado, ids)); },
    reiniciar() { guardar(estadoInicial()); },
    demo: { pin: PIN_DEMO, usuario: 'quim.rius', codigo: CODIGO_DEMO, ahora: AHORA_DEMO, usuarios: ['pau.arjo', 'marta.sola', 'admin.demo'] },
  };
}
