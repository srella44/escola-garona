import { normalizarUsuarioEscolar } from '@garona/acceso';
import {
  cambiarCaratula, crearSustitucion, fechaLocal, importarAlumnos, importarDocentes, previaImportacionDocentes, limpiarDocente, motivoNoBaja, motivoNoCambioRol, previaImportacion,
  registrarEleccion, soloAlumnadoActivo, trimestre, turnosAbiertosAlumno, vistaAlumno,
  type Docente, type EstadoEscenaris, type RolDocente,
} from '@garona/reglas-escenarios';
import { estadoInicial, USUARIOS_DOCENTES } from '@garona/reglas-escenarios/semilla';
import { aplicar } from './acciones';
import { ErrorFuente, type ControlDemo, type CuentaDocente, type Fuente, type Perfil } from './tipos';

/*
 * Fuente «demo»: el estado ficticio en memoria y las reglas del paquete (las mismas que el servidor).
 * Sin pantalla de acceso: la franja de la demo elige la persona. La web del alumnado tiene un límite de
 * intentos en memoria (en la app real lo aplica el servidor, por IP y por usuario).
 */


export function crearFuenteDemo(): Fuente {
  const inicial = (): EstadoEscenaris => ({ ...estadoInicial(), bajas: [] });
  let estado: EstadoEscenaris = inicial();
  /** Cuentas dadas de baja (en la app real, `docents.actiu = 0`). */
  let inactivos: Docente[] = [];
  /** Carátulas subidas en la demo: versión → URL `blob:` (la CSP de la app la admite). */
  const caratulas = new Map<string, string>();
  let persona = 'd-t4b';
  let alumnoId: string | null = null;
  /** Avisos borrados por persona (en la app real, en el servidor). */
  const descartes: Record<string, string[]> = {};
  const intentos = { fallos: 0, hasta: 0 };
  let n = 0;
  const instante = () => new Date().toISOString();
  /** El estado con el día de hoy (decide qué bajas temporales están vigentes). */
  const hoy = () => { estado = { ...estado, hoy: fechaLocal(new Date()) }; return estado; };
  const yo = (): Docente => estado.docentes.find(d => d.id === persona)!;
  const perfil = (d: Docente): Perfil => ({ id: d.id, nombre: d.nombre, usuario: USUARIOS_DOCENTES[d.id] ?? d.id, rol: d.rol });
  const demo: ControlDemo = {
    get personas() { return estado.docentes; },
    persona: () => persona,
    setPersona: id => { persona = id; },
    reiniciar: () => { estado = inicial(); inactivos = []; alumnoId = null; },
    simularEdicion: partId => {
      const p = estado.participaciones.find(x => x.id === partId);
      if (!p) return;
      const doc = estado.documentos.find(d => d.alumnoId === p.alumnoId && d.trimestreId === p.trimestreId);
      const revision = (doc?.revision ?? 0) + 1;
      const texto = `${doc?.texto ?? ''}${doc?.texto ? '\n\n' : ''}Nòta dera direccion: a participat damb entusiasme ena jornada de pòrtes dubèrtes.`;
      estado = {
        ...estado,
        versiones: [...estado.versiones, { id: `v-${p.alumnoId}-${p.trimestreId}-${revision}`, alumnoId: p.alumnoId, trimestreId: p.trimestreId, turno: 99, autorId: 'd-admin', texto, revision, at: instante() }],
        documentos: [...estado.documentos.filter(d => d !== doc), { alumnoId: p.alumnoId, trimestreId: p.trimestreId, texto, revision, estado: 'En cors', textoFamilias: null }],
      };
    },
    usuariosAlumnos: ['a-c-4a-1', 'a-c-4a-3', 'a-c-4b-2', 'a-c-4b-8', 'a-c-5a-2'].map(id => estado.alumnos.find(a => a.id === id)!.usuario!),
  };

  return {
    modo: 'demo',
    demo,
    sesion: async () => perfil(yo()),
    entrar: async () => perfil(yo()),
    activar: async () => perfil(yo()),
    salir: async () => undefined,
    cambiarPin: async () => undefined,
    // La demo no tiene servidor: el enlace con Tutoria solo existe en la app real (el perfil no lo enseña).
    clauEnllac: async () => undefined,
    crearClauEnllac: async () => { throw new ErrorFuente(400, 'Non disponible ena demo.'); },
    revocarClauEnllac: async () => undefined,
    estado: async () => ({ estado: { ...soloAlumnadoActivo(hoy()), avisosDescartados: descartes[persona] ?? [] }, yo: yo() }),
    accion: async a => {
      const r = aplicar(hoy(), a, yo(), instante(), () => `r-demo-${++n}`);
      if (r.ok) estado = r.estado;
      return r;
    },
    docentes: async () => [...estado.docentes.map(d => ({ d, actiu: true })), ...inactivos.map(d => ({ d, actiu: false }))].map(({ d, actiu }): CuentaDocente => ({
      id: d.id, nom: d.nombre, usuari: USUARIOS_DOCENTES[d.id] ?? d.id, rol: d.rol, actiu, acces: actiu ? 'actiu' : 'sense', intents: 0, blocatFins: null,
    })).sort((a, b) => Number(b.actiu) - Number(a.actiu) || a.nom.localeCompare(b.nom)),
    altaDocente: async (nom: string, usuari: string, rol: RolDocente) => {
      const l = limpiarDocente({ nombre: nom, usuario: usuari, rol });
      if (!l.ok) throw new ErrorFuente(422, l.mensaje, 'regla');
      if (Object.values(USUARIOS_DOCENTES).includes(l.datos.usuario)) throw new ErrorFuente(409, 'Aguest usatgèr ja existís.', 'conflicte');
      const id = `d-nou-${++n}`;
      USUARIOS_DOCENTES[id] = l.datos.usuario;
      estado = { ...estado, docentes: [...estado.docentes, { id, nombre: l.datos.nombre, rol: l.datos.rol }] };
    },
    editarDocente: async (id, nom, rol) => {
      const d = estado.docentes.find(x => x.id === id) ?? inactivos.find(x => x.id === id);
      if (!d) throw new ErrorFuente(404, 'Docent non trobat.', 'no_trobat');
      const l = limpiarDocente({ nombre: nom, usuario: USUARIOS_DOCENTES[id] ?? 'demo', rol });
      if (!l.ok) throw new ErrorFuente(422, l.mensaje, 'regla');
      const m = motivoNoCambioRol(yo(), id, d.rol, l.datos.rol, estado.docentes.filter(x => x.rol === 'admin').length);
      if (m) throw new ErrorFuente(422, m, 'regla');
      const cambia = (x: Docente) => (x.id === id ? { ...x, nombre: l.datos.nombre, rol: l.datos.rol } : x);
      estado = { ...estado, docentes: estado.docentes.map(cambia) };
      inactivos = inactivos.map(cambia);
    },
    activarDocente: async (id, actiu) => {
      if (actiu) {
        const d = inactivos.find(x => x.id === id);
        if (d) { inactivos = inactivos.filter(x => x !== d); estado = { ...estado, docentes: [...estado.docentes, d] }; }
        return;
      }
      const d = estado.docentes.find(x => x.id === id);
      if (!d) return;
      const m = motivoNoBaja(estado, yo(), id, estado.docentes.filter(x => x.rol === 'admin').length, d.rol === 'admin');
      if (m) throw new ErrorFuente(422, m, 'regla');
      estado = { ...estado, docentes: estado.docentes.filter(x => x.id !== id) };
      inactivos = [...inactivos, d];
    },
    importarDocentes: async (filas, importar) => {
      if (yo().rol !== 'admin') throw new ErrorFuente(403, 'Sonque era administracion gestione es compdes.', 'prohibit');
      const usados = new Set(Object.values(USUARIOS_DOCENTES));
      const nombres = new Set(inactivos.map(d => d.nombre));
      const previa = previaImportacionDocentes(estado, filas, { ocupado: u => usados.has(u), nombreExiste: x => nombres.has(x) });
      if (!importar) return { files: previa, creats: [] };
      const r = importarDocentes(estado, yo(), previa, () => `d-nou-${++n}`, instante());
      if (!r.ok) throw new ErrorFuente(422, r.mensaje, 'regla');
      for (const d of r.creados) USUARIOS_DOCENTES[d.id] = d.usuario;
      estado = r.estado;
      return { files: previa, creats: r.creados.map(d => ({ id: d.id, nom: d.nombre, usuari: d.usuario, rol: d.rol })) };
    },
    importarAlumnos: async (filas, importar) => {
      const previa = previaImportacion(estado, filas);
      if (!importar) return { files: previa, creats: 0 };
      const r = importarAlumnos(estado, yo(), previa, () => `a-imp-${++n}`, instante());
      if (!r.ok) throw new ErrorFuente(422, r.mensaje, 'regla');
      estado = r.estado;
      return { files: previa, creats: r.creados.length };
    },
    subirCaratula: async (id, imagen) => {
      const version = `demo${++n}`;
      const r = cambiarCaratula(estado, yo(), id, version, instante());
      if (!r.ok) throw new ErrorFuente(422, r.mensaje, 'regla');
      caratulas.set(version, URL.createObjectURL(imagen));
      estado = r.estado;
      return version;
    },
    quitarCaratula: async id => {
      const r = cambiarCaratula(estado, yo(), id, null, instante());
      if (!r.ok) throw new ErrorFuente(422, r.mensaje, 'regla');
      estado = r.estado;
    },
    urlCaratula: (_id, version) => caratulas.get(version) ?? '',
    bajaConSustitutoNuevo: async d => {
      if (yo().rol !== 'admin') throw new ErrorFuente(403, 'Sonque era administracion crea compdes naus: tria un docent qu’existisque.', 'prohibit');
      const l = limpiarDocente({ nombre: d.nom, usuario: d.usuari, rol: 'mestre' });
      if (!l.ok) throw new ErrorFuente(422, l.mensaje, 'regla');
      if (Object.values(USUARIOS_DOCENTES).includes(l.datos.usuario)) throw new ErrorFuente(409, 'Aguest usatgèr ja existís.', 'conflicte');
      const id = `d-nou-${++n}`;
      const con: EstadoEscenaris = { ...hoy(), docentes: [...estado.docentes, { id, nombre: l.datos.nombre, rol: 'mestre' }] };
      const r = crearSustitucion(con, yo(), { titularId: d.titularId, sustitutoId: id, inicio: d.inicio, finPrevista: d.finPrevista }, `b-demo-${++n}`, instante());
      if (!r.ok) throw new ErrorFuente(422, r.mensaje, 'regla');
      USUARIOS_DOCENTES[id] = l.datos.usuario;
      estado = r.estado;
      return { codi: '246810', caduca: new Date(Date.now() + 72 * 3600_000).toISOString() };
    },
    codigo: async () => ({ codi: '246810', caduca: new Date(Date.now() + 72 * 3600_000).toISOString() }),
    desbloquear: async () => undefined,
    descartarAvisos: async claus => { descartes[persona] = [...new Set([...(descartes[persona] ?? []), ...claus])]; },
    webAlumnat: async () => ({ obert: estado.turnos.some(t => t.abierto && !trimestre(estado, t.trimestreId)?.cerrado), sessio: !!alumnoId }),
    entrarAlumno: async (usuari: string) => {
      if (!estado.turnos.some(t => t.abierto)) throw new ErrorFuente(403, 'Ara era web der alumnat ei barrada. Quan era direccion la dubrisque, poderàs triar.', 'web_barrada');
      const t = Date.now();
      if (intentos.hasta > t) throw new ErrorFuente(429, 'Massa intents. Demana ajuda ath tòn tutor.', 'massa_intents');
      const a = estado.alumnos.find(x => x.usuario && normalizarUsuarioEscolar(x.usuario) === normalizarUsuarioEscolar(usuari));
      if (!a) {
        intentos.fallos++;
        if (intentos.fallos >= 5) { intentos.fallos = 0; intentos.hasta = t + 60_000; throw new ErrorFuente(429, 'Massa intents. Demana ajuda ath tòn tutor.', 'massa_intents'); }
        throw new ErrorFuente(401, 'Er usatgèr non ei corrècte. Revisa-lo e torna-i.', 'acces');
      }
      intentos.fallos = 0;
      alumnoId = a.id;
    },
    salirAlumno: async () => { alumnoId = null; },
    vistaAlumno: async () => {
      if (!alumnoId) throw new ErrorFuente(401, 'Cau tornar a entrar damb er usatgèr.', 'no_autenticat');
      if (!estado.turnos.some(t => t.abierto)) return { obert: false };
      return vistaAlumno(estado, alumnoId)!;
    },
    triar: async (turnoId: string, escenarioId: string) => {
      const a = estado.alumnos.find(x => x.id === alumnoId);
      const t = a && turnosAbiertosAlumno(estado, a.id).find(x => x.id === turnoId);
      if (!a || !t) throw new ErrorFuente(422, 'Aguest torn non ei dubèrt.', 'regla');
      const r = registrarEleccion(estado, { alumnoId: a.id, escenarioId, trimestreId: t.trimestreId, turno: t.numero }, { id: a.id, nombre: a.nombre, rol: 'alumne' }, instante());
      if (!r.ok) throw new ErrorFuente(422, r.mensaje, 'regla');
      estado = r.estado;
    },
  };
}
