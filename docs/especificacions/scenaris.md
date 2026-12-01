# Escenarios · Elección y evaluación (apps 1 y 2)

Especificación funcional extraída del código de Zite (`avaloracion-scenaris-esc-la-garona` y `eleccion-de-scenaris-alumnat`), con las reglas confirmadas por el usuario el 2026-11-29. Es la base para reconstruirlas. Términos de interfaz en aranés entre «comillas».

## 1. Qué son y cómo se conectan

- **App 1 · Avaloracion Scenaris** (profesorado): evaluación del alumnado en los escenarios, informes trimestrales, registro de elecciones de I3 a 3au, consola de administración.
- **App 2 · Eleccion de Scenaris · Alumnat** (pública, alumnado de 4au a 6au): el niño entra con un código, ve los escenarios del turno abierto y elige uno.
- **Comparten base de datos y reglas.** La elección (`Scenario Elections`) es el puente: cuando el enlace está activo, cada elección crea la ficha de evaluación (`Participation`) del escenario correspondiente.
- El escenario es el contexto; **se evalúa al alumno**, no al escenario.

## 2. Conceptos

| Concepto | Significado |
|---|---|
| Curso escolar | `School Years` (Actiu / Archivat / Preparacion), uno marcado como actual |
| Trimestre | `Terms` 1, 2, 3 de cada curso; estado «Obèrt» / «Barrat» |
| Etapa / ciclo | Infantila (I3–I5), Cicle iniciau (1èr–3au), Cicle superior (4au–6au) |
| Escenario | Espacio de aprendizaje (`Scenaris`): nombre, color, foto/carátula, descripción, objetivos, materiales, actividades, espacio |
| Disponibilidad por etapa | `Scenario Stage Assignments`: si el escenario existe en esa etapa y quién es responsable (1 o 2 docentes). Sin fila = «no configurado» y se considera disponible |
| Turno | `Scenario Election Rounds`: trimestre + número de turno (`slot`, 1–50) + niveles permitidos + catálogo + apertura/cierre |
| Elección | `Scenario Elections`: alumno + trimestre + turno + escenario; origen «Mèstre» o «Alumne»; estado «Enregistrada», «Enlaçada» o «ABSENT» |
| Rotación | `Rotations`: clase + escenario + trimestre + docentes + versión de rúbrica |
| Participación | `Participations`: la ficha de evaluación de un alumno en un turno; estado «Pendent», «En cors», «Acabada», «Anullada», «ABSENT» |
| Rúbrica | `Rubric Versions` por ciclo; `Rubric Items` con código, texto, bloque y área |

## 3. Reglas de elección (confirmadas)

1. **Sin repetición, nunca.** Un alumno no puede elegir un escenario que ya haya elegido o realizado, en cualquier trimestre y en cualquier curso anterior. Se muestra «JA REALIZAT». **No hay excepción para nadie, tampoco para la administración** (confirmado 2026-11-29). La app actual tiene `allowRepeats` en `adminAssign`: eliminarlo.
2. **Cupo: 3 alumnos por clase, escenario y turno.** Cada turno vuelve a tener 3 plazas. Otras clases tienen su propio cupo. Se cuentan elecciones y evaluaciones ya existentes, sin contar dos veces al mismo alumno. Se muestra «0/3» … «3/3» y «COMPLÈT».
3. **4.ª plaza excepcional:** solo la puede conceder un docente (tutor o administración), nunca el alumno. **Una sola clase de cada nivel** (p. ej. entre 4au A y 4au B) puede usarla en ese escenario y turno. Queda registrada como excepción. *(La app actual lo limita por ciclo; cambiar a nivel.)*
3b. **Plazas por encima de la 4.ª: solo la administración.** En caso excepcional, el administrador puede añadir una 5.ª plaza o las que hagan falta, sin tope, y también conceder una 4.ª aunque otra clase del nivel ya la tenga. Pide **motivo obligatorio**, queda en el registro de cambios y la ocupación se muestra como excepción (p. ej. «5/3 · excepcion»). El tutor no puede pasar de la 4.ª. Esta excepción afecta solo al cupo: **la regla de no repetir escenario no tiene excepción**.
4. **Una elección por alumno y turno.** Clave única `alumno + trimestre + turno`, garantizada por la base de datos.
5. **Quién elige:** I3–3au → el tutor registra la elección. 4au–6au → el alumno en su web cuando la dirección abre el turno; el profesorado revisa y elige desde «+» para quien no vino o cualquier otro caso. Abrir y cerrar la web del alumnado es cosa de la dirección; los tutores no lo necesitan (confirmado 2026-11-29).
6. **El alumno no puede cambiar una elección confirmada.** El tutor sí puede corregir una elección mientras la evaluación no tenga datos (sin puntuaciones, sin texto, estado «Pendent»).
7. **Turno abierto:** `open` y (`forceOpen` o dentro de la ventana `openingAt`–`closingAt`) y trimestre no «Barrat». Las fechas solo limitan al alumnado, no al profesorado.
8. **Niveles y catálogo del turno:** si el turno lista niveles o escenarios, solo esos. El escenario tiene que estar activo y disponible en la etapa del alumno.
9. **Turno no realizado («ABSENT»):** para alumnos que se incorporan a mitad de curso. Se marca en lugar de un escenario, no ocupa plaza, no genera evaluación y no cuenta en las notas. Distinto de «abséncia» (alumno con escenario asignado que faltó). Solo tutor o administración; el alumno nunca.
10. **Las reglas se validan en el servidor**, no solo en la interfaz, y dentro de una transacción (ver § 9).

## 4. Enlace elección → evaluación

- Interruptor de administración `electionSyncEnabled`, **desactivado por defecto**. No se debe decir que está activo si no lo está.
- Al activarse, cada elección «Enregistrada» intenta crear su participación:
  - necesita clase activa, escenario activo y disponible en la etapa, **1 o 2 responsables activos** configurados para escenario + etapa (nunca el tutor por defecto) y, en trimestres 1 y 3, una rúbrica activa del ciclo con indicadores (Infantil puede ir sin rúbrica);
  - si falta algo → queda **pendiente**; si ya hay una evaluación distinta con datos en ese turno → **conflicto**, nunca se sobrescribe;
  - si la evaluación del turno existe pero está intacta, se mueve al nuevo escenario;
  - reutiliza o crea la rotación clase + escenario + trimestre.
- Una consola de «Comprovar enlaç» lista pendientes y conflictos con su causa.
- En la reconstrucción: el enlace se hace en el mismo momento de guardar la elección (transacción) y un proceso de reintento solo para pendientes; nada de reprocesar todas las elecciones en cada cierre de evaluación.

## 5. Evaluación

### 5.1 Quién evalúa
- Solo los **responsables** de la participación (los configurados para escenario + etapa) o la administración.
- El tutor asigna/registra elecciones y revisa el informe, pero no puntúa escenarios ajenos.
- Ciclos de un docente = tutoría ∪ escenarios que imparte (configuración, rotaciones, participaciones). Determina qué ve en «Scenari» y «Seguiment».
- Los responsables se configuran por escenario y etapa **para todo el curso** (confirmado 2026-12-01).
- **Baja temporal** (2026-12-01, ADR 0013): la dirección registra la baja de un docente con un sustituto (existente o cuenta nueva con código), inicio y fin prevista opcional. Mientras dura, el sustituto es a todos los efectos el tutor y el responsable en lugar del titular (evaluar, texto del 2.º trimestre, informes, elecciones de la tutoría); el titular conserva la cuenta y solo consulta. Al acabar, todo vuelve al titular; lo hecho queda firmado «X (substitucion de Y)». Sin solapes para el mismo titular; un sustituto puede cubrir a varias personas.

### 5.2 Trimestres 1 y 3 · rúbrica
- **Tiene que ser rápida** (pantalla más usada; ~26 indicadores): progreso fijo arriba, avance automático al siguiente pendiente, relleno rápido de un bloque (solo los vacíos), bloques completos plegados, «Següent alumne pendent» al cerrar.
- Cada indicador: 1, 2, 3, 4 o «Non observat». Se puede desmarcar.
- Solo indicadores de la versión de rúbrica de la participación.
- Rúbrica por ciclo: Infantil → la de Infantil (puede no existir aún); Cicle iniciau → la suya; Cicle superior → la suya; en el 1.er trimestre, si Superior no tiene, se usa la de Iniciau (compatibilidad); en el 3.º, no.
- **Cerrar** («Acabada»): exige al menos un indicador puntuado; los vacíos pasan a «Non observat»; se guarda la media de la participación. *(Mejora: avisar «N de M indicadores» y pedir confirmación si faltan muchos.)*
- Una evaluación «Acabada» no se edita. Reabrir = acción de administración con copia y registro.

### 5.3 Trimestre 2 · texto cualitativo compartido
- **Un único documento por alumno y trimestre** (`Term Reports.familyText`), que escriben por turnos los responsables de cada escenario, en cualquier orden.
- Cada guardado crea una versión (`Fragment Versions`) con autor y turno; la interfaz colorea qué parte escribió cada turno (diff por palabras).
- Control de concurrencia optimista: si el documento del servidor cambió desde que lo abrí → conflicto, se muestra el texto del servidor, no se pisa.
- Para cerrar mi turno, el documento guardado tiene que ser mi última revisión: **cada responsable aporta siempre algo (escribe o corrige)**. Es un comentario cualitativo colaborativo entre los docentes de los escenarios por los que ha pasado el alumno (confirmado 2026-11-29).
- Cuando todos los turnos están «Acabada» o «ABSENT» → informe «Entà revisar».
- Un turno cerrado se puede reabrir (responsable o administración) mientras el informe no esté validado.

### 5.4 Abséncia en un escenario asignado
- Responsable, tutor o administración marcan «ABSENT» en la participación; se guarda el estado anterior para poder deshacer. No cuenta en medias. Si el informe estaba validado, solo administración.

### 5.5 Informe trimestral, medias y ajustes
- Tabla: columnas = escenarios del trimestre (con fechas y responsables), filas = indicadores; media por indicador, bloque y área.
- **Solo cuentan participaciones «Acabada»**; «Non observat», vacíos y «ABSENT» no cuentan como cero.
- *Decisión pendiente para la dirección:* hoy la media de bloque/área mezcla todas las celdas (pesa más el indicador observado más veces). Alternativa: media de las medias de cada indicador. Documentar la regla elegida en el PDF.
- **Ajuste final:** tutor o administración ponen un valor 1–4 (dos decimales) en indicador, bloque o área, con **motivo pedagógico obligatorio**. Se guarda la media calculada en ese momento. Si después cambian notas, el ajuste queda «pendiente de revisar».
- Estados del informe: «Pendent» → «En cors» → «Entà revisar» → «Validat» → «Barrat». Validado o barrado solo lo reabre la administración. Cualquier cambio de notas devuelve un informe validado a «Entà revisar».
- PDF del informe (rúbrica o cualitativo) y PDF con los comentarios de toda la clase.

### 5.6 Cierre de trimestre
- Trimestre «Barrat» bloquea todo (elecciones, notas, textos, ajustes) salvo reapertura de administración.

## 6. Pantallas

**Profesorado (menú único):** Inici · Es mies classes (Es mèns scenaris / Tutoria) · Scenari (por escenario y por clase, de mis ciclos) · Seguiment (el mío / general, filtrable por ciclo) · Elecciones (tutores) · Ficha de alumno (tres trimestres, historial pedagógico) · Informe · Estadísticas por clase · Avisos (evaluaciones pendientes, turnos nuevos). Botón «+» para asignar escenarios (tutor/admin). Móvil primero: buscar alumno → evaluar → siguiente.

**Consola de administración:** Centre (alumnos y matrículas, clases y tutores, profesorado y accesos, importación Excel, cursos y trimestres) · Scenaris (catálogo, etapas y responsables, turnos/elecciones/enlace, códigos del alumnado) · Avaloracions (seguimiento, rúbricas versionadas, informes y cierre, gestión de evaluaciones con copia recuperable) · Configuracion (parámetros, exportación JSON, cambio de curso, registro de cambios).

**Web del alumnado:** entrar con código → turnos abiertos → tarjetas con foto, descripción, ocupación y etiquetas «TRIGAR», «JA REALIZAT», «COMPLÈT», «JA AS TRIGAT» → confirmar → recorrido histórico.

## 7. Cambio de curso
- Decisión por alumno: promociona, repite, baja, archiva. 6au promocionado → archivado.
- Paso automático de nivel conservando letra, **salvo I5→1èr (grupos A/B/C) y 3au→4au (A/B)**, donde se mezclan grupos y la letra se asigna a mano.
- Crea el curso nuevo «Preparacion», sus 3 trimestres y las clases; I3–I5 A/B siempre.

## 8. Seguridad y privacidad
- Profesorado: usuario + contraseña (sin mínimo de longitud por decisión del centro, nunca vacía), PBKDF2, bloqueo 15 min tras 5 fallos, sesiones con token cuyo hash se guarda, caducidad, cierre por inactividad.
- Alumnado: entra con el usuario de su correo escolar, sin contraseña (decisión del usuario, ver `docs/decisiones/0004-acceso-alumnado.md`). Mitigaciones: límite de intentos, solo con turno abierto, datos mínimos, trazabilidad y, si se confirma, solo desde la red de la escuela.
- Registro de cambios de toda acción relevante. Copias («Evaluation Backups») antes de reiniciar o eliminar evaluaciones.
- Sin datos reales en el repositorio; datos de demostración ficticios.

## 9. Problemas de la app actual que la reconstrucción debe evitar

| # | Problema | Dónde | Solución |
|---|---|---|---|
| 1 | Lecturas con límite de 2000 filas sin paginar: con el segundo curso la web del alumnado mostrará plazas y «JA REALIZAT» erróneos | `electionBoard.ts`, `chooseScenario.ts` | Consultas SQL filtradas por alumno, clase, trimestre |
| 2 | Cupo e unicidad validados leyendo y luego escribiendo, con borrado si se pasa: dos peticiones simultáneas pueden fallar ambas o colarse | `chooseScenario.ts`, `electionStaffAction.ts` | Índice único + transacción en la base de datos |
| 3 | Borrar un turno anula evaluaciones con datos sin confirmar y, para elecciones antiguas, puede anular las de alumnos que no eligieron en ese turno | `electionStaffAction.ts` (`deleteRound`, `legacyOwner`) | Bloquear si hay evaluaciones con datos; confirmación con recuento |
| 4 | Lógica de elección copiada en las dos apps y ya diferente (la web del alumnado puede marcar ABSENT con el enlace apagado; la 4.ª plaza solo existe en la consola) | `choiceSync.ts`, `selectionLimits.ts` | Un único módulo de reglas compartido |
| 5 | La web del alumnado acepta «ABSENT» si se manipula la petición | `chooseScenario.ts` | Rechazar en servidor |
| 6 | Usuarios de alumno adivinables y sin límite de intentos | `chooseScenario.ts`, `electionBoard.ts` | Riesgo aceptado; mitigaciones de la decisión 0004 |
| 7 | `adminAssign` permite repetir escenario y usa otro formato de clave | `adminAssign.ts` | Eliminar; todo pasa por elecciones |
| 8 | El informe usa una sola versión de rúbrica por trimestre; si cambia a mitad, desaparecen indicadores | `report.ts` | Agrupar por versión o impedir el cambio con evaluaciones |
| 9 | Cada cierre de evaluación reprocesa todas las elecciones y cada una descarga 5 tablas completas; todos los endpoints descargan tablas enteras | `confirmParticipation.ts`, `choiceSync.ts`, `common.ts` | Consultas por clave; reintento solo de pendientes |
| 10 | Turnos de participación deducidos por posición cuando falta `scenarioSlot` | varios | `slot` obligatorio |
| 11 | Se puede cerrar una rúbrica con un solo indicador puntuado | `confirmParticipation.ts` | Aviso y confirmación |

## 10. Decisiones pendientes
- Regla de media de bloque y área (§ 5.5).
- Mínimo de indicadores para cerrar una rúbrica.
- Rúbricas de Infantil (trimestres 1 y 3).
