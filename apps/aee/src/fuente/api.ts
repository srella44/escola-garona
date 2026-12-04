import { MAX_DOCUMENTO, type EstadoAee, type FilaImportacion, type FilaPrevista, type ObjetivoPrecio, type PlanNuevoPrecio } from '@garona/reglas-aee';
import { CODIGO_VERSION } from '@garona/actualizacion';
import { actualizador } from '../version';
import { ErrorFuente, type Accion, type EfecteNoLectius, type Fuente, type Instantanea, type MetaDocumento, type Pantalla, type Perfil, type ResultadoAccion } from './tipos';

/*
 * Fuente «api»: Pages Functions + D1. Cookie de sesión HttpOnly (`credentials: 'same-origin'`);
 * todo POST lleva `X-AEE: 1` y JSON (protección CSRF del servidor). Errores con {error, missatge}.
 * Toda llamada lleva `X-Version` (ADR 0011): si la app es de otra versión, la API responde 409 VERSION
 * sin hacer nada y se enseña la pantalla «Ia ua version naua».
 */

const enc = encodeURIComponent;
type Datos = Record<string, unknown>;

async function pedir<T = Datos>(metodo: 'GET' | 'POST', ruta: string, cuerpo?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(ruta, {
      method: metodo, credentials: 'same-origin', cache: 'no-store',
      headers: { ...actualizador.cabeceras(), ...(metodo === 'POST' ? { 'Content-Type': 'application/json', 'X-AEE': '1' } : { Accept: 'application/json' }) },
      body: metodo === 'POST' ? JSON.stringify(cuerpo ?? {}) : undefined,
    });
  } catch {
    throw new ErrorFuente(0, 'Sense connexion damb eth servidor. Torna-i a ensajar.', 'xarxa');
  }
  const tipo = r.headers.get('Content-Type') ?? '';
  const datos = tipo.includes('json') ? await r.json().catch(() => ({})) : await r.text();
  if (!r.ok) {
    const d = (typeof datos === 'object' && datos ? datos : {}) as { missatge?: string; error?: string; versio?: string };
    if (r.status === 409 && d.error === CODIGO_VERSION) actualizador.avisarServidor(d.versio);
    throw new ErrorFuente(r.status, d.missatge ?? `Error ${r.status}.`, d.error ?? '');
  }
  return datos as T;
}

function ruta(p: Pantalla): string {
  switch (p.p) {
    case 'ara': return '/api/monitor/ara';
    case 'mes': return `/api/monitor/mes?mes=${enc(p.mes)}`;
    case 'lista': return `/api/lista/${enc(p.id)}`;
    case 'inici': return '/api/admin/inici';
    case 'familhes': {
      const q = new URLSearchParams();
      if (p.temporadaId) q.set('temporada', p.temporadaId);
      if (p.q) q.set('q', p.q);
      if (p.filtro === 'deute') q.set('deute', '1');
      if (p.filtro === 'socis') q.set('socis', '1');
      if (p.filtro === 'archivadi') q.set('arxivats', '1');
      if (p.pagina) q.set('pagina', String(p.pagina));
      return `/api/admin/familhes?${q}`;
    }
    case 'familha': return `/api/admin/familhes/${enc(p.id)}${p.temporadaId ? `?temporada=${enc(p.temporadaId)}` : ''}`;
    case 'inscripcions': return '/api/admin/inscripcions';
    case 'sessions': return `/api/admin/sessions?desde=${enc(p.desde)}&fins=${enc(p.fins)}`;
    case 'liquidacions': return `/api/admin/liquidacions?mes=${enc(p.mes)}`;
    case 'monitors': return '/api/admin/monitors';
    case 'activitats': return '/api/admin/activitats';
    case 'temporada': return '/api/admin/temporada';
    case 'informes': return `/api/admin/informes?mes=${enc(p.mes)}`;
    case 'assistencia': return `/api/admin/assistencia?desde=${enc(p.desde)}&fins=${enc(p.fins)}${p.actividadId ? `&activitat=${enc(p.actividadId)}` : ''}`;
    case 'nauCors': return '/api/admin/nau-cors';
    case 'calendari': return `/api/admin/calendari${p.temporadaId ? `?temporada=${enc(p.temporadaId)}` : ''}`;
    case 'anual': return `/api/admin/anual${p.monitorId ? `?monitor=${enc(p.monitorId)}` : ''}`;
    case 'entitat': return '/api/admin/entitat';
  }
}

/** Petición de cada acción (método POST, ruta y cuerpo con los nombres de la API). */
function peticion(a: Accion): [string, Datos] {
  const ses = (admin: boolean, id: string, que: string) => `/api/${admin ? 'admin' : 'monitor'}/sessions/${enc(id)}/${que}`;
  switch (a.t) {
    case 'lista': return [`/api/lista/${enc(a.id)}`, { versio: a.versio, canvis: a.canvis }];
    case 'prova': return [`/api/lista/${enc(a.id)}/prova${a.retirar ? '/retirar' : ''}`, { alumneId: a.alumneId }];
    case 'marcar': return [ses(a.admin, a.id, 'marcar'), { accio: a.accio, substitutId: a.substitutId, inici: a.inici, fi: a.fi, versio: a.versio }];
    case 'hora': return [ses(a.admin, a.id, 'hora'), { inici: a.inici, fi: a.fi, versio: a.versio }];
    case 'extra': {
      const d = a.datos;
      return [a.admin ? '/api/admin/extra' : '/api/monitor/extra', { activitatId: d.actividadId, data: d.fecha, inici: d.inicio, fi: d.fin, tipus: d.tipo, monitorId: d.monitorId, detall: d.detalle }];
    }
    case 'validar': return ['/api/admin/substitucions/validar', { ids: a.ids }];
    case 'resolverExtras': return ['/api/admin/extres/resoldre', { ids: a.ids, aprovar: a.aprovar }];
    case 'revisarPrueba': {
      const i = a.inscripcio;
      return [`/api/admin/proves/${enc(a.id)}`, {
        decisio: a.decisio,
        inscripcio: i && { activitatId: i.actividadId, frequencia: i.frecuencia, inici: i.inicio, fi: i.fin, import: i.importe ?? null, exempt: i.exento, motiu: i.motivo },
      }];
    }
    case 'noLectivo': return ['/api/admin/non-lectius', { data: a.fecha, motiu: a.motivo }];
    case 'noLectivos': return ['/api/admin/non-lectius/lot', { canvis: a.cambios.map(c => ({ data: c.fecha, motiu: c.motivo })) }];
    case 'inicioUso': return ['/api/admin/parametres/inici-usatge', { data: a.fecha }];
    case 'fechasTemporada': return [`/api/admin/temporades/${enc(a.id)}/dates`, { inici: a.inicio, fi: a.fin }];
    case 'quitarNoLectivo': return [`/api/admin/non-lectius/${enc(a.fecha)}/eliminar`, {}];
    case 'crearAlumno': return ['/api/admin/alumnes', { nom: a.nombre, classe: a.clase, nivell: a.nivel, peticio: a.peticio }];
    case 'archivar': return [`/api/admin/alumnes/${enc(a.id)}/archivar`, { archivar: a.archivar }];
    case 'eliminarAlumno': return [`/api/admin/alumnes/${enc(a.id)}/eliminar`, {}];
    case 'inscribir': {
      const i = a.datos;
      return ['/api/admin/inscripcions', {
        alumneId: i.alumnoId, activitatId: i.actividadId, frequencia: i.frecuencia, inici: i.inicio, fi: i.fin, import: i.importe ?? null,
        exempt: i.exento, motiu: i.motivo, peticio: a.peticio,
      }];
    }
    case 'baixa': return [`/api/admin/inscripcions/${enc(a.id)}/baixa`, { data: a.fecha, motiu: a.motivo }];
    case 'eliminarInscripcion': return [`/api/admin/inscripcions/${enc(a.id)}/eliminar`, {}];
    case 'socio': return [`/api/admin/socis/${enc(a.alumnoId)}`, { soci: a.socio, import: a.importe ?? null, exempt: a.exento ?? false, motiu: a.motivo ?? '' }];
    case 'crubar': return ['/api/admin/crubar', { conceptes: a.conceptos, data: a.fecha, metode: a.metodo, peticio: a.peticio }];
    case 'cobro': return ['/api/admin/cobraments', { concepte: a.conceptoId, import: a.importe, data: a.fecha, metode: a.metodo, peticio: a.peticio }];
    case 'anularCobros': return ['/api/admin/cobraments/anullar', { ids: a.ids, motiu: a.motivo }];
    case 'ajustarConcepto': return [`/api/admin/conceptes/${enc(a.id)}/ajustar`, { import: a.importe, exempt: a.exento, motiu: a.motivo }];
    case 'anularConcepto': return [`/api/admin/conceptes/${enc(a.id)}/anullar`, { motiu: a.motivo }];
    case 'guardarMonitor': {
      const m = a.datos;
      return ['/api/admin/monitors', { id: m.id, nom: m.nombre, usuari: m.usuario, rol: m.rol, actiu: m.activo, tarifaHora: m.tarifaHora, iban: m.iban, pin: a.pin }];
    }
    case 'codigo': return [`/api/admin/monitors/${enc(a.monitorId)}/codi`, {}];
    case 'desbloquear': return [`/api/admin/monitors/${enc(a.monitorId)}/desblocar`, {}];
    case 'avisoIbanVisto': return ['/api/monitor/iban/vist', {}];
    case 'avanzarLiq': return ['/api/admin/liquidacions/avancar', { mes: a.mes, monitors: a.ids, desti: a.destino, dataPagament: a.fechaPago }];
    case 'estadoLiq': return ['/api/admin/liquidacions/estat', { mes: a.mes, monitorId: a.monitorId, desti: a.destino, dataPagament: a.fechaPago, motiu: a.motivo, versio: a.versio }];
    case 'corregirLiq': return ['/api/admin/liquidacions/corregir', { mes: a.mes, monitorId: a.monitorId, motiu: a.motivo }];
    case 'observaciones': return ['/api/admin/liquidacions/observacions', { mes: a.mes, monitorId: a.monitorId, text: a.texto }];
    case 'ajuste': return ['/api/admin/ajustos', { mes: a.mes, monitorId: a.monitorId, motiu: a.motivo, import: a.importe }];
    case 'eliminarAjuste': return [`/api/admin/ajustos/${enc(a.id)}/eliminar`, {}];
    case 'guardarActividad': {
      const d = a.datos;
      return ['/api/admin/activitats', {
        id: d.id, nom: d.nombre, grup: d.grupo, franja: d.franja, estat: d.estado, tipusTarifa: d.tipoTarifa, tarifa: d.tarifa, inici: d.inicio ?? '', fi: d.fin ?? '',
        ...(d.descripcion !== undefined ? { descripcio: d.descripcion } : {}),
        horari: d.horario && { dies: d.horario.dias, inici: d.horario.inicio, fi: d.horario.fin },
      }];
    }
    case 'horario': return [`/api/admin/activitats/${enc(a.id)}/horari`, { desde: a.desde, dies: a.dias, inici: a.inicio, fi: a.fin }];
    case 'asignar': return ['/api/admin/assignacions', { activitatId: a.datos.actividadId, monitorId: a.datos.monitorId, placa: a.datos.plaza, desde: a.datos.desde, fins: a.datos.hasta ?? '' }];
    case 'finalizarAsignacion': return [`/api/admin/assignacions/${enc(a.id)}/finalizar`, { fins: a.fins }];
    case 'substitucion': {
      const d = a.datos;
      return ['/api/admin/substitucions', {
        activitatId: d.actividadId, placa: d.plaza, substitutId: d.substitutoId, desde: d.desde, fins: d.hasta, dies: d.dias, tarifaHora: d.tarifaHora, observacions: d.observaciones,
      }];
    }
    case 'eliminarSubstitucion': return [`/api/admin/substitucions/${enc(a.id)}/eliminar`, {}];
    case 'configTemporada': return ['/api/admin/temporada/config', { config: a.config }];
    case 'editarAlumno': return [`/api/admin/alumnes/${enc(a.id)}`, { nom: a.datos.nombre, classe: a.datos.clase, nivell: a.datos.nivel, estat: a.datos.estado }];
    case 'editarInscripcion': {
      const d = a.datos;
      return [`/api/admin/inscripcions/${enc(a.id)}/editar`, { inici: d.inicio, fi: d.fin, frequencia: d.frecuencia, import: d.importe ?? null, exempt: d.exento, motiu: d.motivo }];
    }
    case 'importar': return ['/api/admin/importacio', { peticio: a.peticio, files: filasApi(a.filas), inscriureDes: a.inscribirDesde }];
    case 'nauCorsCrear': return ['/api/admin/nau-cors', { nom: a.datos.nombre, inici: a.datos.inicio, fi: a.datos.fin }];
    case 'nauCorsGuardar': return [`/api/admin/nau-cors/${enc(a.id)}`, { ...(a.datos ? { nom: a.datos.nombre, inici: a.datos.inicio, fi: a.datos.fin } : {}), ...(a.plan ? { pla: a.plan } : {}) }];
    case 'nauCorsActivar': return [`/api/admin/nau-cors/${enc(a.id)}/activar`, {}];
    case 'nauCorsDescartar': return [`/api/admin/nau-cors/${enc(a.id)}/descartar`, {}];
    case 'saldar': return [`/api/admin/conceptes/${enc(a.id)}/saldar`, { saldat: a.saldat, motiu: a.motivo }];
    case 'tarifasTemporada': return ['/api/admin/temporada/tarifes', {
      config: a.config, tarifes: a.cambios.map(c => ({ activitatId: c.actividadId, frequencia: c.frecuencia, import: c.importe })),
    }];
    case 'nuevoPrecio': return ['/api/admin/temporada/pretz-nau', { objectius: objetivosApi(a.objetivos) }];
    case 'eliminarMonitor': return [`/api/admin/monitors/${enc(a.id)}/eliminar`, {}];
    case 'duplicarActividad': return [`/api/admin/activitats/${enc(a.id)}/duplicar`, { nom: a.nombre }];
    case 'entidad': return ['/api/admin/entitat', { nom: a.datos.nombre, nif: a.datos.nif, adreca: a.datos.direccion ?? '' }];
  }
}

const objetivosApi = (os: ObjetivoPrecio[]) => os.map(o => (o.tipo === 'tarifa' ? { tipus: o.tipo, activitatId: o.actividadId, frequencia: o.frecuencia } : { tipus: o.tipo }));
const filasApi = (fs: FilaImportacion[]) => fs.map(f => ({ nom: f.nombre, classe: f.clase, nivell: f.nivel, activitat: f.actividad }));

/** Descarga directa (la cookie va sola: misma web) de una ruta GET que devuelve un fichero. */
function descargar(ruta: string) {
  const a = document.createElement('a');
  a.href = ruta;
  a.download = '';
  document.body.append(a);
  a.click();
  a.remove();
}

export function crearFuenteApi(): Fuente {
  return {
    modo: 'api',
    jo: async () => (await pedir<{ usuari: Perfil | null }>('GET', '/api/acceso/sessio')).usuari,
    entrar: async (usuari, pin) => (await pedir<{ usuari: Perfil }>('POST', '/api/acceso/entrar', { usuari, pin })).usuari,
    activar: async (usuari, codi, pin, pin2) => (await pedir<{ usuari: Perfil }>('POST', '/api/acceso/activar', { usuari, codi, pin, pin2 })).usuari,
    async sortir() { await pedir('POST', '/api/acceso/sortir', {}); },
    async cambiarPin(actual, pin, pin2) { await pedir('POST', '/api/acceso/pin', { actual, pin, pin2 }); },
    async leer(p) {
      const { estat, versions, ahora, ...extra } = await pedir<Datos & { estat: EstadoAee; versions: Record<string, number>; ahora: Instantanea['ahora'] }>('GET', ruta(p));
      return { estado: { ...estat, generarId: undefined }, versiones: versions ?? {}, ahora, extra };
    },
    async hacer(a): Promise<ResultadoAccion> {
      const [r, cuerpo] = peticion(a);
      const { aviso, ...datos } = await pedir<Datos & { aviso?: string | null }>('POST', r, cuerpo);
      return { aviso: aviso ?? null, datos };
    },
    async buscarPrueba(sesionId, q) {
      return (await pedir<{ alumnes: { id: string; nombre: string; clase: string }[] }>('GET', `/api/lista/${enc(sesionId)}/cerca?q=${enc(q)}`)).alumnes;
    },
    revelarIban: async id => (await pedir<{ iban: string }>('POST', `/api/admin/monitors/${enc(id)}/iban`, {})).iban,
    async registro({ q, abans }) {
      const sp = new URLSearchParams();
      if (q) sp.set('q', q);
      if (abans) sp.set('abans', abans);
      const r = await pedir<{ entrades: { id: number; at: string; actor_nom: string; accio: string; detall: string }[]; seguent: number | null }>('GET', `/api/admin/registre?${sp}`);
      return {
        entradas: r.entrades.map(e => ({ id: String(e.id), at: e.at, quien: e.actor_nom, accion: e.accio, detalle: e.detall })),
        seguent: r.seguent === null ? null : String(r.seguent),
      };
    },
    async subirCalendario(temporadaId, f) {
      if (f.size > MAX_DOCUMENTO) throw new ErrorFuente(413, 'Eth fichèr ei massa gran (màxim 1,9 MB).', 'massa_gran');
      const b = new Uint8Array(await f.arrayBuffer());
      let bin = '';
      for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
      const r = await pedir<{ documento: MetaDocumento }>('POST', '/api/admin/calendari/document', { temporadaId, nom: f.name, mime: f.type, contingut: btoa(bin) });
      return r.documento;
    },
    urlDocumento: id => `/api/admin/documents/${enc(id)}`,
    async bytesDocumento(id) {
      let r: Response;
      try { r = await fetch(`/api/admin/documents/${enc(id)}`, { credentials: 'same-origin', cache: 'no-store', headers: actualizador.cabeceras() }); } catch { throw new ErrorFuente(0, 'Sense connexion damb eth servidor.', 'xarxa'); }
      if (!r.ok) {
        const d = await r.json().catch(() => ({})) as { error?: string; versio?: string };
        if (r.status === 409 && d.error === CODIGO_VERSION) actualizador.avisarServidor(d.versio);
        throw new ErrorFuente(r.status, `Error ${r.status}.`, d.error ?? '');
      }
      return r.arrayBuffer();
    },
    async preverNoLectivos(cambios) {
      return (await pedir<{ efecte: EfecteNoLectius }>('POST', '/api/admin/non-lectius/previsualitzar', { canvis: cambios.map(c => ({ data: c.fecha, motiu: c.motivo })) })).efecte;
    },
    async exportarCsv() {
      // El servidor la apunta en el registro.
      descargar('/api/admin/exportar/crubaments.csv');
    },
    async exportar(tipo, filtros = {}) {
      const sp = new URLSearchParams();
      for (const [k, v] of Object.entries(filtros)) if (v) sp.set(k, v);
      const q = sp.toString();
      descargar(`/api/admin/exportar/${tipo}.csv${q ? `?${q}` : ''}`);
    },
    async ibanCopiado(id) { await pedir('POST', `/api/admin/monitors/${enc(id)}/iban/copiat`, {}); },
    ibanesMes: async (mes, monitorIds) => (await pedir<{ ibanes: Record<string, string> }>('POST', '/api/admin/liquidacions/ibans', { mes, ...(monitorIds ? { monitors: monitorIds } : {}) })).ibanes,
    preverNuevoPrecio: async objetivos => (await pedir<{ plans: PlanNuevoPrecio[] }>('POST', '/api/admin/temporada/pretz-nau/previsualitzar', { objectius: objetivosApi(objetivos) })).plans,
    preverImportacion: async (filas, inscribirDesde) =>
      (await pedir<{ files: FilaPrevista[] }>('POST', '/api/admin/importacio/previsualitzar', { files: filasApi(filas), inscriureDes: inscribirDesde })).files,
  };
}
