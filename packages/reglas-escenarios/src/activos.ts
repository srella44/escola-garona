import type { EstadoEscenaris, PlazaBaja } from './tipos';

/*
 * Alumnado activo: la fuente de verdad es `s.alumnos` (matriculado en el curso del estado y no de baja:
 * `alumnes.actiu = 1` en la base). El alumnado de baja (`s.bajas`, solo para la consola de la dirección)
 * conserva todos sus datos en la base, pero NO es trabajo pendiente en ningún sitio.
 *
 * `soloAlumnadoActivo` deja el estado con las elecciones, evaluaciones, textos, informes, ajustes e histórico
 * del alumnado activo, y nada más. Lo aplican quien carga el estado (el servidor, tras cada lectura; la demo,
 * al entregarlo a la pantalla), así que todos los recuentos y todas las listas salen de las mismas filas y no
 * pueden volver a discrepar (fallo visto en producción: «Damb pendents 3» y la lista vacía en «Avalorar», con
 * dos alumnos de baja; los recuentos contaban sus evaluaciones y la lista las descartaba al no encontrar
 * al alumno).
 *
 * Única excepción: la plaza. La base cuenta en el cupo toda elección con escenario (trigger
 * `eleccions_cupo_*`), también la de un alumno de baja; para que la pantalla y el servidor digan lo mismo,
 * esas elecciones quedan solo como plaza ocupada (`plazasBajas`), sin tarea ni lista. Se liberan al
 * eliminar al alumno definitivamente.
 */

/** Ids del alumnado activo. */
export const idsActivos = (s: Pick<EstadoEscenaris, 'alumnos'>) => new Set(s.alumnos.map(a => a.id));

/** ¿Alumno activo en el estado? (matriculado en el curso y no de baja). */
export const esAlumnoActivo = (s: Pick<EstadoEscenaris, 'alumnos'>, alumnoId: string) => s.alumnos.some(a => a.id === alumnoId);

/** El estado sin nada del alumnado de baja (salvo sus plazas ocupadas). Idempotente; si no hay nada que quitar, devuelve el mismo. */
export function soloAlumnadoActivo<S extends EstadoEscenaris>(s: S): S {
  const vivos = idsActivos(s);
  const fuera = (x: { alumnoId: string }) => !vivos.has(x.alumnoId);
  if (!s.elecciones.some(fuera) && !s.participaciones.some(fuera) && !s.documentos.some(fuera) && !s.versiones.some(fuera)
    && !s.ajustes.some(fuera) && !s.historico.some(fuera)) return s;
  const de = <T extends { alumnoId: string }>(xs: T[]) => xs.filter(x => vivos.has(x.alumnoId));
  const previas = s.plazasBajas ?? [];
  const nuevas: PlazaBaja[] = s.elecciones.filter(e => fuera(e) && e.escenarioId && e.estado !== 'ABSENT' && !previas.some(p => p.eleccionId === e.id))
    .map(e => ({ eleccionId: e.id, alumnoId: e.alumnoId, escenarioId: e.escenarioId!, trimestreId: e.trimestreId, turno: e.turno, claseId: e.claseId }));
  return {
    ...s,
    elecciones: de(s.elecciones), historico: de(s.historico), participaciones: de(s.participaciones),
    documentos: de(s.documentos), versiones: de(s.versiones), ajustes: de(s.ajustes),
    ...(previas.length || nuevas.length ? { plazasBajas: [...previas, ...nuevas] } : {}),
  };
}
