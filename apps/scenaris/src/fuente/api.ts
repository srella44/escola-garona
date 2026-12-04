import type { Docente, EstadoEscenaris, Excepcion, FilaPreviaDocente, FilaPrevista, RolDocente } from '@garona/reglas-escenarios';
import { CODIGO_VERSION } from '@garona/actualizacion';
import { actualizador } from '../version';
import { ErrorFuente, type Accion, type CuentaDocente, type DatosAlumno, type DocenteCreado, type EstatClauEnllac, type Fuente, type Perfil, type ResultadoAccion } from './tipos';

/*
 * Fuente «api»: Pages Functions + D1. Cookies de sesión HttpOnly (`credentials: 'same-origin'`);
 * todo POST lleva `X-Scenaris: 1` y JSON (protección CSRF del servidor). Errores con {error, missatge}.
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
      headers: { ...actualizador.cabeceras(), ...(metodo === 'POST' ? { 'Content-Type': 'application/json', 'X-Scenaris': '1' } : { Accept: 'application/json' }) },
      body: metodo === 'POST' ? JSON.stringify(cuerpo ?? {}) : undefined,
    });
  } catch {
    throw new ErrorFuente(0, 'Sense connexion damb eth servidor. Torna-i a ensajar.', 'xarxa');
  }
  const tipo = r.headers.get('Content-Type') ?? '';
  const datos = tipo.includes('json') ? await r.json().catch(() => ({})) : await r.text();
  if (!r.ok) {
    const d = (typeof datos === 'object' && datos ? datos : {}) as Datos & { missatge?: string; error?: string; versio?: string };
    if (r.status === 409 && d.error === CODIGO_VERSION) actualizador.avisarServidor(d.versio);
    throw new ErrorFuente(r.status, d.missatge ?? `Error ${r.status}.`, d.error ?? '', d);
  }
  return datos as T;
}

/** Bytes de un fichero en base64 (en trozos: `btoa` no admite cadenas enormes de golpe). */
async function aBase64(b: Blob): Promise<string> {
  const u = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Petición de cada acción (ruta y cuerpo con los nombres de la API). */
function peticion(a: Accion): [string, Datos] {
  const av = (id: string, que: string) => `/api/avaloracions/${enc(id)}/${que}`;
  const torn = (x: { alumnoId: string; trimestreId: string; turno: number }) => ({ alumneId: x.alumnoId, trimestreId: x.trimestreId, torn: x.turno });
  /** Excepción confirmada de la dirección: explícita en la petición (y su motivo, si lo hay). */
  const exc = (e?: Excepcion) => (e ? { excepcio: true, ...(e.motivo ? { motiuExcepcio: e.motivo } : {}) } : {});
  switch (a.t) {
    case 'elegir': return ['/api/eleccions', { ...torn(a), escenariId: a.escenarioId, excepcional: !!a.excepcional, motiu: a.motivo ?? '', ...exc(a.excepcion) }];
    case 'absent': return ['/api/eleccions/absent', { ...torn(a), ...exc(a.excepcion) }];
    case 'suprimir': return ['/api/eleccions/suprimir', { ...torn(a), ...exc(a.excepcion) }];
    case 'notas': return [av(a.partId, 'notes'), { canvis: a.cambios }];
    case 'barrar': return [av(a.partId, 'barrar'), {}];
    case 'absencia': return [av(a.partId, 'absencia'), {}];
    case 'reabrir': return [av(a.partId, 'reobrir'), {}];
    case 'texto': return [av(a.partId, 'text'), { texte: a.texto, revisio: a.revision, barrar: !!a.barrar }];
    case 'barrarTorn': return [av(a.partId, 'barrar-torn'), {}];
    case 'reabrirTorn': return [av(a.partId, 'reobrir-torn'), {}];
    case 'revisar': return ['/api/informes/revisar', { alumneId: a.alumnoId, trimestreId: a.trimestreId, ...(a.textoFamilias !== null ? { texteFamilies: a.textoFamilias } : {}), validar: a.validar }];
    case 'reabrirInforme': return ['/api/informes/reobrir', { alumneId: a.alumnoId, trimestreId: a.trimestreId }];
    case 'ajuste': return ['/api/informes/ajust', { alumneId: a.alumnoId, trimestreId: a.trimestreId, objectiu: a.objetivo, valor: a.valor, motiu: a.motivo }];
    case 'webTurno': return [`/api/direccio/torns/${enc(a.turnoId)}/alumnat`, { obert: a.abierto }];
    case 'estadoTurno': return [`/api/direccio/torns/${enc(a.turnoId)}/estat`, { estat: a.estado }];
    case 'nuevoTurno': return ['/api/direccio/torns', { trimestreId: a.trimestreId }];
    case 'modoMedia': return ['/api/direccio/mitjana', { mode: a.modo }];
    case 'trimestre': return [`/api/direccio/trimestres/${enc(a.trimestreId)}`, { barrat: a.cerrado }];
    case 'alumno': return ['/api/direccio/alumnes', { id: a.id, nom: a.datos.nombrePila, cognoms: a.datos.apellidos, classeId: a.datos.claseId, usuari: a.datos.usuario }];
    case 'bajaAlumno': return [`/api/direccio/alumnes/${enc(a.id)}/actiu`, { actiu: a.activo }];
    case 'eliminarAlumnos': return ['/api/direccio/alumnes/eliminar', { ids: a.ids, confirmar: true }];
    case 'tutor': return [`/api/direccio/classes/${enc(a.claseId)}/tutor`, { docentId: a.docenteId }];
    case 'responsables': return [`/api/direccio/escenaris/${enc(a.escenarioId)}/responsables`, { etapa: a.etapa, docents: a.docentes, obertes: a.abiertas }];
    case 'escenario': return ['/api/direccio/escenaris', {
      id: a.id, nom: a.datos.nombre, descripcio: a.datos.descripcion, espai: a.datos.espacio, color: a.datos.color, icona: a.datos.icono, actiu: a.datos.activo,
      responsables: a.datos.responsables, obertes: a.abiertas,
    }];
    case 'formaCaratula': return ['/api/direccio/caratules/forma', { forma: a.forma }];
    case 'baja': return ['/api/direccio/baixes', { titularId: a.titularId, substitutId: a.sustitutoId, inici: a.inicio, fiPrevista: a.finPrevista }];
    case 'finBaja': return [`/api/direccio/baixes/${enc(a.id)}/fi`, {}];
  }
}

export function crearFuenteApi(): Fuente {
  return {
    modo: 'api',
    sesion: async () => (await pedir<{ usuari: Perfil | null }>('GET', '/api/acceso/sessio')).usuari,
    entrar: async (usuari, pin) => (await pedir<{ usuari: Perfil }>('POST', '/api/acceso/entrar', { usuari, pin })).usuari,
    activar: async (usuari, codi, pin, pin2) => (await pedir<{ usuari: Perfil }>('POST', '/api/acceso/activar', { usuari, codi, pin, pin2 })).usuari,
    salir: async () => { await pedir('POST', '/api/acceso/sortir'); },
    cambiarPin: async (actual, pin, pin2) => { await pedir('POST', '/api/acceso/pin', { actual, pin, pin2 }); },
    clauEnllac: async () => { const r = await pedir<{ permes?: boolean; clau: EstatClauEnllac | null }>('GET', '/api/enllac/clau'); return r.permes === false ? undefined : r.clau; },
    crearClauEnllac: async () => pedir<{ clau: string; estat: EstatClauEnllac }>('POST', '/api/enllac/clau'),
    revocarClauEnllac: async () => { await pedir('POST', '/api/enllac/clau/revocar'); },
    estado: async () => {
      const r = await pedir<{ estado: EstadoEscenaris; docente: Docente }>('GET', '/api/estat');
      return { estado: r.estado, yo: r.docente };
    },
    accion: async (a, local): Promise<ResultadoAccion> => {
      const [ruta, base] = peticion(a);
      // La excepción confirmada de la dirección va explícita en cualquier escritura.
      const cuerpo = a.excepcion ? { ...base, excepcio: true, ...(a.excepcion.motivo ? { motiuExcepcio: a.excepcion.motivo } : {}) } : base;
      try {
        const extra = await pedir<Datos>('POST', ruta, cuerpo);
        return { ok: true, estado: local, extra };
      } catch (e) {
        if (e instanceof ErrorFuente && e.codigo === 'conflicte_text' && e.datos.conflicte) {
          return { ok: false, mensaje: e.message, conflicto: e.datos.conflicte as { texto: string; revision: number } };
        }
        throw e;
      }
    },
    docentes: async () => (await pedir<{ docents: CuentaDocente[] }>('GET', '/api/admin/docents')).docents,
    altaDocente: async (nom: string, usuari: string, rol: RolDocente) => { await pedir('POST', '/api/admin/docents', { nom, usuari, rol }); },
    codigo: async id => pedir<{ codi: string; caduca: string }>('POST', `/api/admin/docents/${enc(id)}/codi`),
    desbloquear: async id => { await pedir('POST', `/api/admin/docents/${enc(id)}/desblocar`); },
    editarDocente: async (id, nom, rol) => { await pedir('POST', `/api/admin/docents/${enc(id)}`, { nom, rol }); },
    activarDocente: async (id, actiu) => { await pedir('POST', `/api/admin/docents/${enc(id)}/actiu`, { actiu }); },
    importarDocentes: async (filas, importar) => pedir<{ files: FilaPreviaDocente[]; creats: DocenteCreado[] }>('POST', '/api/admin/docents/importar', {
      files: filas.map(f => ({ nom: f.nombre, cognoms: f.apellidos, usuari: f.usuario, rol: f.rol, tutoria: f.tutoria, scenaris: f.escenarios })), importar,
    }),
    importarAlumnos: async (filas, importar) => pedir<{ files: FilaPrevista[]; creats: number }>('POST', '/api/direccio/alumnes/importar', {
      files: filas.map(f => ({ nom: f.nombre, cognoms: f.apellidos, classe: f.clase, usuari: f.usuario })), importar,
    }),
    subirCaratula: async (id, imagen, dim) => (await pedir<{ versio: string }>('POST', `/api/direccio/escenaris/${enc(id)}/caratula`, {
      mime: imagen.type, contingut: await aBase64(imagen), ...dim,
    })).versio,
    quitarCaratula: async id => { await pedir('POST', `/api/direccio/escenaris/${enc(id)}/caratula/treir`); },
    urlCaratula: (id, version) => `/api/caratules/${enc(id)}?v=${enc(version)}`,
    bajaConSustitutoNuevo: async d => pedir<{ codi: string; caduca: string }>('POST', '/api/direccio/baixes', {
      titularId: d.titularId, nouSubstitut: { nom: d.nom, usuari: d.usuari }, inici: d.inicio, fiPrevista: d.finPrevista,
    }),
    descartarAvisos: async claus => { await pedir('POST', '/api/avisos/descartar', { claus }); },
    webAlumnat: async () => pedir<{ obert: boolean; sessio: boolean }>('GET', '/api/alumnat/web'),
    entrarAlumno: async usuari => { await pedir('POST', '/api/alumnat/entrar', { usuari }); },
    salirAlumno: async () => { await pedir('POST', '/api/alumnat/sortir'); },
    vistaAlumno: async () => pedir<DatosAlumno>('GET', '/api/alumnat/jo'),
    triar: async (tornId, escenariId) => { await pedir('POST', '/api/alumnat/triar', { tornId, escenariId }); },
  };
}
