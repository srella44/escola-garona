import type { EstadoEscenaris } from './tipos';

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
 * También la plaza (ADR 0017): la baja la libera al momento. La base cuenta en el cupo solo las elecciones del
 * alumnado activo (triggers `eleccions_cupo_*`, migración 0009), igual que `plazasCurso` sobre este estado.
 * Si el alumno vuelve de alta, su elección vuelve a contar aunque la clase quede por encima del cupo
 * («excepcion», p. ex. 4/3).
 */

/** Ids del alumnado activo. */
export const idsActivos = (s: Pick<EstadoEscenaris, 'alumnos'>) => new Set(s.alumnos.map(a => a.id));

/** ¿Alumno activo en el estado? (matriculado en el curso y no de baja). */
export const esAlumnoActivo = (s: Pick<EstadoEscenaris, 'alumnos'>, alumnoId: string) => s.alumnos.some(a => a.id === alumnoId);

/** El estado sin nada del alumnado de baja (tampoco sus plazas). Idempotente; si no hay nada que quitar, devuelve el mismo. */
export function soloAlumnadoActivo<S extends EstadoEscenaris>(s: S): S {
  const vivos = idsActivos(s);
  const fuera = (x: { alumnoId: string }) => !vivos.has(x.alumnoId);
  if (!s.elecciones.some(fuera) && !s.participaciones.some(fuera) && !s.documentos.some(fuera) && !s.versiones.some(fuera)
    && !s.ajustes.some(fuera) && !s.historico.some(fuera)) return s;
  const de = <T extends { alumnoId: string }>(xs: T[]) => xs.filter(x => vivos.has(x.alumnoId));
  return {
    ...s,
    elecciones: de(s.elecciones), historico: de(s.historico), participaciones: de(s.participaciones),
    documentos: de(s.documentos), versiones: de(s.versiones), ajustes: de(s.ajustes),
  };
}
