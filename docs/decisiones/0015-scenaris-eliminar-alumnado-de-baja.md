# 0015 · Scenaris: eliminar definitivamente alumnado de baja

Fecha: 2026-12-04 · Estado: aceptada (pedida por el usuario)

## Contexto
La baja del alumnado (`alumnes.actiu = 0`, ADR 0012) lo conserva todo. La administración pidió además poder borrar
del todo a un alumno de baja (altas por error, alumnos que se han ido). La base protegía la historia con triggers
(versiones del texto de solo añadir, evaluaciones con datos, trimestres barrados) que impedían cualquier borrado.

## Decisión
- **Solo alumnos de baja**, desde Consòla › Alumnat › Baixes (hoja del alumno o «Eliminar es N…» con el filtro
  actual). Mismo permiso que gestionar el alumnado: dirección o administración. Regla `eliminarAlumnos`
  (`gestion.ts`); ruta `POST /api/direccio/alumnes/eliminar {ids, confirmar: true}` (máximo 50).
- **Confirmación fuerte en la interfaz:** el diálogo dice qué se borra y que no se puede deshacer, y el botón solo se
  activa al escribir el nombre del alumno (o «ELIMINAR» si son varios). No es una excepción de la dirección:
  no usa «Confirmar era excepcion».
- **Un solo lote** (D1: todo o nada) por petición: marca `alumnes.esborrant = 1`, borra notas, evaluaciones,
  elecciones, versiones, informes, ajustes, sesiones de la web y matrículas (de todos los cursos), y el alumno.
- **La base lo repite** (migración `0008`): marcar a un alumno activo o borrar uno sin marca falla
  («alumne: sonque se pòt eliminar un alumne de baixa»); los triggers de protección solo se levantan para las filas
  de un alumno marcado. Si alguien lo da de alta entre la lectura y el lote, falla todo (409).
- **Registro:** una entrada «Alumne eliminat» por alumno (nombre, clase), con `entitat = 'alumne'` y su id. El
  registro es de solo añadir: las entradas anteriores con su nombre se quedan (es el historial de auditoría).
- Sus plazas ocupadas (ver `soloAlumnadoActivo`) se liberan al eliminarlo. **Cambiado por el ADR 0017:** ya se liberan al darle de baja.

## Consecuencias
- Aplicar `migrations/escola/0008_eliminar_alumnes.sql` **antes** de desplegar el código que la usa.
- Lo eliminado no se recupera (ni desde la app ni desde el registro).
