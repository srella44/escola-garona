# 0013 · Scenaris: bajas temporales del profesorado con sustituto

Fecha: 2026-12-01 · Estado: aceptada (pedida por el usuario; detalles marcados abajo, por confirmar)

## Contexto
Cuando un docente está de baja (enfermedad…), otra persona hace su trabajo durante un tiempo: su tutoría y sus
escenarios (evaluar la rúbrica, escribir el texto del 2.º trimestre, revisar informes, registrar elecciones de la
tutoría). Al volver, todo tiene que volver a él, y lo hecho por el sustituto debe quedar y saberse quién lo hizo.

## Decisión
- **Nada guardado cambia de dueño.** `classes.tutor_id`, `escenaris_etapa.responsables` y
  `participacions.responsables` siguen siendo del titular. Una tabla nueva, `substitucions` (migración `0004`), dice
  quién sustituye a quién y cuándo; las reglas traducen al día de hoy (`packages/reglas-escenarios/src/efectivo.ts`):
  `sustitutoDe`, `sustituidosPor`, `tutorEfectivo`, `esResponsable`, `responsablesEfectivos`.
- **Todas las comprobaciones de permiso pasan por ahí**, en la interfaz y en el servidor: `esTutorDe`, `clasesTutor`,
  `puedeAsignar` y `puedeEvaluar(s, d, p)` (ahora con el estado) usan el tutor/responsable efectivo, y las rutas
  de la API (elecciones, notas, cierre, abséncia, texto, turnos, informes, ajustes) ya decidían con esas reglas.
  El estado lleva `hoy` (día del centro, Europe/Madrid, que pone el servidor con la hora de la petición) y
  `sustituciones` (las del curso, con su historial). Sin `hoy`, ninguna baja está vigente.
- **Fechas** «AAAA-MM-DD»: vigente si `inici ≤ hoy`, `hoy ≤ fi_prevista` (si la hay) y `hoy < fi` (si se acabó a
  mano). «Fin dera baixa» pone `fi` = hoy (el titular vuelve ese mismo día); una baja programada se anula
  (`fi` = `inici`). Con fecha prevista, la baja se acaba sola el día siguiente (sin proceso nocturno: es la
  comparación de fechas).
- **Titular de baja: cuenta activa, solo consulta** (decisión tomada aquí): sigue viendo su tutoría y sus
  escenarios, pero no puede escribir (la regla lo rechaza: no es el tutor/responsable efectivo). En «Inici» ve
  «Ès de baixa temporau… Es tues tasques les hè X». El rol de dirección/administración no es una asignación: un
  miembro de la dirección de baja conserva sus permisos de dirección.
- **Sustituto:** ve y hace el trabajo como suyo («Ara», «Per hèr», «Avalorar», avisos). Puede cubrir a más de una
  persona. No puede estar él mismo de baja en esas fechas, y un titular de baja no sustituye a nadie (sin cadenas).
- **Sin solapes** para el mismo titular (bajas seguidas sí). En la regla y en un trigger de la base.
- **Autoría:** `participacions.avaluat_per` + `substitucio_de`, `versions_text.substitucio_de`,
  `eleccions.substitucio_de`; el registro firma «X (substitucion de Y)», también la validación del informe y los
  ajustes. La interfaz enseña «Avalorat per X (substitucion de Y)» en la rúbrica y en el historial del texto.
- **Historial de solo añadir:** una baja no se borra ni cambia de personas, inicio ni fin prevista; solo se acaba
  una vez (triggers). Altas y fines quedan en `registre` («Baixa temporau», «Fin dera baixa», «Baixa anullada»).
- **Quién:** crear y acabar bajas, la dirección o la administración (`/api/direccio/baixes`, `/:id/fi`). Un
  sustituto **nuevo** es una cuenta nueva: solo la administración; en el mismo lote se crea la cuenta (rol mestre),
  su código de activación y la baja. No se da de baja la cuenta de quien tiene una baja abierta (titular o sustituto).
- **Interfaz:** Consòla › Professorat → ficha del docente → «Baixa temporau» (existente o «Nau docent»,
  inicio, fin prevista opcional) y la lista de bajas con «Fin dera baixa». Etiquetas «De baixa» y «Substitucion» en
  la lista del profesorado, «Substitucion» en Tutories y en Scenaris (con quién la lleva hoy).

## Consecuencias
- Aplicar `migrations/escola/0004_substitucions.sql` al desplegar.
- `puedeEvaluar` cambia de firma (`(s, d, p)`).
- Si la app queda abierta pasada la medianoche, la interfaz usa el `hoy` de su última carga hasta recargar; el
  servidor siempre decide con el día de la petición.
- Por confirmar con el usuario: titular de baja en solo lectura (y no oculto); la fin prevista acaba la baja sola;
  la dirección de baja conserva el rol.
