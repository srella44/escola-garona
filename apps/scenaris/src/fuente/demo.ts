import { normalizarUsuarioEscolar } from '@garona/acceso';
import {
  enlazarPendientes, escenario, nombreAlumno, registrarEleccion, trimestre, turnosAbiertosAlumno, vistaAlumno,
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
  let estado: EstadoEscenaris = estadoInicial();
  let persona = 'd-t4b';
  let alumnoId: string | null = null;
  const intentos = { fallos: 0, hasta: 0 };
  let n = 0;
  const instante = () => new Date().toISOString();
  const yo = (): Docente => estado.docentes.find(d => d.id === persona)!;
  const perfil = (d: Docente): Perfil => ({ id: d.id, nombre: d.nombre, usuario: USUARIOS_DOCENTES[d.id] ?? d.id, rol: d.rol });
  const demo: ControlDemo = {
    personas: estado.docentes,
    persona: () => persona,
    setPersona: id => { persona = id; },
    reiniciar: () => { estado = estadoInicial(); alumnoId = null; },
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
    estado: async () => ({ estado, yo: yo() }),
    accion: async a => {
      const r = aplicar(estado, a, yo(), instante(), () => `r-demo-${++n}`);
      if (r.ok) estado = r.estado;
      return r;
    },
    docentes: async () => estado.docentes.map((d): CuentaDocente => ({
      id: d.id, nom: d.nombre, usuari: USUARIOS_DOCENTES[d.id] ?? d.id, rol: d.rol, actiu: true, acces: 'actiu', intents: 0, blocatFins: null,
    })),
    altaDocente: async (nom: string, usuari: string, rol: RolDocente) => {
      const id = `d-nou-${++n}`;
      USUARIOS_DOCENTES[id] = usuari;
      estado = { ...estado, docentes: [...estado.docentes, { id, nombre: nom, rol }] };
    },
    codigo: async () => ({ codi: '246810', caduca: new Date(Date.now() + 72 * 3600_000).toISOString() }),
    desbloquear: async () => undefined,
    enlacePendientes: async () => ({
      actiu: estado.config.enlace,
      pendents: enlazarPendientes(estado).pendientes.map(p => ({
        alumne: nombreAlumno(estado, p.eleccion.alumnoId), escenari: escenario(estado, p.eleccion.escenarioId)?.nombre ?? '—',
        trimestre: trimestre(estado, p.eleccion.trimestreId)?.nombre ?? '', torn: p.eleccion.turno, motiu: p.motivo,
      })),
    }),
    webAlumnat: async () => ({ obert: estado.turnos.some(t => t.abierto && !trimestre(estado, t.trimestreId)?.cerrado), sessio: !!alumnoId }),
    entrarAlumno: async (usuari: string) => {
      if (!estado.turnos.some(t => t.abierto)) throw new ErrorFuente(403, 'Ara era web der alumnat ei barrada. Quan era direccion la dubrisque, poderàs trigar.', 'web_barrada');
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
    trigar: async (turnoId: string, escenarioId: string) => {
      const a = estado.alumnos.find(x => x.id === alumnoId);
      const t = a && turnosAbiertosAlumno(estado, a.id).find(x => x.id === turnoId);
      if (!a || !t) throw new ErrorFuente(422, 'Aguest torn non ei dubèrt.', 'regla');
      const r = registrarEleccion(estado, { alumnoId: a.id, escenarioId, trimestreId: t.trimestreId, turno: t.numero }, { id: a.id, nombre: a.nombre, rol: 'alumne' }, instante());
      if (!r.ok) throw new ErrorFuente(422, r.mensaje, 'regla');
      estado = r.estado;
    },
  };
}
