# Especificación funcional · AEE Escòla Garona («AEPI» / «AEEpay»)

Documento extraído del código fuente de la app Zite `apps/aepi-activities-manager` (en adelante, las rutas son relativas a `apps/aepi-activities-manager/src/`) y del esquema `database.json` / `.zite/db.ts`. Es la única referencia para la reconstrucción.

Convenciones:
- Los términos de interfaz se citan en aranés tal como aparecen en el código, entre «comillas».
- `archivo.ts:NN` = fichero y línea del código original.
- No se reproducen datos personales reales: donde hace falta un ejemplo se usan marcadores (`<NOMBRE>`, `ES00 0000 …`).
- Importes del módulo de monitores: euros con decimales (`number`, redondeo a 2 decimales). Importes del módulo de familias: **céntimos enteros** (`amountCents`). Son dos convenciones distintas en la misma app.
- Fechas: cadenas ISO `YYYY-MM-DD`; meses `YYYY-MM`; horas `HH:MM`. Zona horaria de negocio: `Europe/Madrid`.

---

## 1. Propósito y usuarios / roles

### 1.1 Propósito
Aplicación de la asociación de familias (AEE) de la escuela para gestionar las actividades extraescolares:
1. **Remuneración de monitores**: calendario de actividades → generación automática de sesiones → marcado de sustituciones/anulaciones → liquidación mensual por monitor (horas × tarifa + ajustes) → informes PDF y pago (IBAN).
2. **Censo propio de alumnado** («Cens propi dera AEE»), independiente del censo escolar de la app de evaluación «Scenaris» (comparten base de datos pero no tablas; la app nunca escribe en las tablas de Scenaris).
3. **Inscripciones y cobros a familias** («Crubaments de familhes»): tarifas por mes o por curso, cuota anual de socio, pack, exenciones, pagos y anulaciones.
4. **Asistencia** («Passar lista») desde el móvil del monitor, alumnos «a pròva» (prueba) y avisos para administración.
5. Informes y exportaciones CSV.

El texto de la portada indica «Curs 2026/27 · Vielha» (`pages/Portada.tsx:24`, texto fijo en código).

### 1.2 Roles
Tabla `Monitors.Rol` (opciones del esquema: `Superadministrador | Administrador AEE + Monitor | Administrador AEE | Monitor`). El código solo reconoce tres (`server/auth.ts:5-6`):

| Rol | isAdmin | isMonitor | Qué ve |
|---|---|---|---|
| `Administrador AEE + Monitor` | sí | sí | Inicio con 3 tiles («Passar lista», «Es mies classes», «Administracion») |
| `Administrador AEE` | sí | no | Redirigido a `/consola`; puede usar `/passar-lista` |
| `Monitor` | no | sí | Redirigido a `/registre` (espacio del monitor) y `/passar-lista` |
| `Superadministrador` | no | no | **Bucle de redirección infinito** (ver §6, B-01) |

**Familias: no tienen acceso.** No hay login de familias; el «Area de familias» (`pages/FamilyArea.tsx`) es una pantalla de administración (alumnado, cobros y avisos). Los «avisi» son avisos internos para la administración (pruebas pendientes de revisar), no comunicaciones a familias. La tabla `AEE Avisos` del esquema no la usa esta app.

### 1.3 Autenticación
- **Selector de usuario + PIN de 4 dígitos.** La pantalla de acceso llama a `loginOptions` (endpoint **público, sin autenticación**) que devuelve `{usuari, nom, activat}` de todos los monitores activos y no archivados (`api/loginOptions.ts:10-13`). El usuario elige su nombre y teclea el PIN en un teclado numérico; con 4 dígitos se envía automáticamente (`pages/LoginPage.tsx:121`). El último usuario se recuerda en `localStorage['aepi_last_user']`.
- **Primer acceso («Prumèr accès»)**: si el monitor no tiene `pinHash`, se le pide definir PIN (dos veces). Endpoint `activate` (`api/activate.ts`): PIN `^\d{4}$`, rechaza 4 dígitos iguales y `1234`, `4321`, `0123`; usuario debe existir, `actiu` y no `arxivat`; si ya tiene PIN → error. Guarda hash, limpia códigos de activación y bloqueos, registra auditoría «Prumèr accès» y abre sesión. **No hay código de activación** (los campos `Codi Activacio Hash/Caduca` y `randomCode()` en `server/auth.ts:42-45` son restos no usados; `adminData` aún calcula `codiPendent`).
- **Login** (`api/login.ts`): usuario normalizado `trim().toLowerCase()`; error genérico «Usuari o PIN incorrècte.» si no existe / inactivo / archivado; si no tiene PIN → «Prumèr accès: tria eth tòn PIN.» (revela que la cuenta no está activada).
- **Bloqueo**: `MAX_ATTEMPTS = 5`, `LOCK_MINUTES = 15` (`server/auth.ts:7-8`). Cada fallo incrementa `pinIntentsFallits`; al 5º fallo se fija `pinBloquejatFins = ahora+15 min` y el contador se **pone a 0** (`api/login.ts:20-26`). Mensaje «PIN incorrècte. Te demòren N intents.». Un login correcto resetea contador y bloqueo.
- **Cambio de PIN** por el propio usuario (`api/changePin.ts`): exige PIN actual; nuevo PIN 4 dígitos no repetitivo (no rechaza `1234`). Sin limitación de intentos.
- **Reset por admin** (`api/resetAccess.ts`): asigna un PIN concreto (4 dígitos, sin reglas de debilidad) o lo borra (el monitor lo definirá en su próximo acceso); limpia bloqueo y **revoca todas las sesiones** abiertas del monitor.
- **Hash del PIN**: PBKDF2-SHA256, 100 000 iteraciones, sal aleatoria de 16 bytes, formato `pbkdf2$100000$<salHex>$<hashHex>`; comparación en tiempo constante (`server/auth.ts:21-36`).
- **Sesiones** (`server/auth.ts:47-53`, tabla `AEPI Sessions`): token aleatorio de 32 bytes (hex); se guarda solo `sha256(token)`; caducidad fija 30 días (sin renovación); `revocada` boolean. El token vive en `localStorage['aepi_token']` y se envía en el cuerpo de cada llamada (`token` en el input de todos los endpoints). `requireUser` valida sesión no revocada/no caducada y monitor `actiu && !arxivat` en cada petición (`server/auth.ts:67-74`); `requireAdmin` exige rol admin.
- **Logout**: revoca la sesión en servidor, borra el token y hace `location.replace('/acceso')` (`lib/session.tsx:37-45`).
- Desactivar/archivar un monitor revoca sus sesiones (`api/saveMonitor.ts:38-41`); eliminarlo también (`api/deleteMonitor.ts:25-26`).

---

## 2. Modelo de datos

Todas las tablas viven en la base Zite compartida «Escòla Garona» (que también contiene las tablas de Scenaris y de la biblioteca, ajenas a esta app). Cada fila tiene un `id` de sistema. **El esquema no define restricciones de unicidad**: las «claves» (`Clau`, `Key`) son campos de texto cuya unicidad depende del código (upsert `bulkCreate(..., matchOn:['key'])` o comprobaciones previas). Las relaciones son, salvo una, IDs guardados como texto (sin integridad referencial). Muchas tablas duplican nombres (`monitorNom`, `activitatNom`…) como instantánea.

### 2.1 Módulo monitores / sesiones

#### `Activitats`
| Campo | Tipo | Notas |
|---|---|---|
| Nom | texto | obligatorio |
| Descripcio | texto largo | |
| Grup | texto | p. ej. «Primària, 4au–6au» (libre) |
| Franja | select | `Infantila` · `Primària` · `Tarde` |
| Dies | texto | lista `1..5` separada por comas (1=lunes); servidor exige `^[1-5](,[1-5])*$` |
| Hora Inici / Hora Fi | texto | `HH:MM`, fin > inicio |
| Ores | número (2 dec.) | duración de la sesión; calculada en cliente con `hoursBetween` |
| Tipus Tarifa | select | `Tarifa del monitor` · `Tarifa per ora de l'activitat` · `Import fix per classe` |
| Tarifa | moneda € | €/hora (tarifa de actividad) o € por clase (importe fijo); `null` = pendiente |
| Estat | select | `Activa` · `Inactiva` · `Arxivada` |
| Clau Origen | texto | `slug(nom-grup)-<timestamp base36>` al crear |
| Monitors | enlace (inverso de `Monitors.Activitats Assignades`) | |
| Visible ena Portada | checkbox (def. true) | no usado |
| Lòc | texto | no usado |
| Prètz Public | texto | precio público mostrado (p. ej. «12,50 €/mes»); solo se compara con la tarifa familiar |
| Data Inici / Data Fin | fecha | ventana opcional de la actividad dentro de la temporada |

#### `Monitors` (usuarios de la app, incluidos administradores)
| Campo | Tipo | Notas |
|---|---|---|
| Nom | texto | |
| Usuari | texto | `^[a-z0-9._-]{3,40}$`, minúsculas, único por código (`api/saveMonitor.ts:24-25`); autogenerado en cliente como `nombre.apellido` sin acentos |
| Rol | select | ver §1.2 |
| Actiu / Arxivat | checkbox | `actiu` se guarda como `actiu && !arxivat` |
| Preu Hora | moneda € | 0–999,99; `null` = «Tarifa pendenta» |
| Pin Hash | texto | ver §1.3 |
| Pin Intents Fallits | número | |
| Pin Bloquejat Fins | fecha-hora | |
| Codi Activacio Hash / Caduca | texto / fecha-hora | obsoletos |
| Activitats Assignades | enlace múltiple → Activitats | **única relación real** del modelo |
| Iban | texto | IBAN normalizado (sin espacios, mayúsculas) **en claro** |

#### `Registres` (una sesión/clase impartida o prevista)
| Campo | Tipo | Notas |
|---|---|---|
| Clau | texto | `${activitatId}\|${data}\|${horaInici}` (`server/sessions.ts:61`, `api/saveRecord.ts:61`) |
| Monitor Id / Monitor Nom | texto | **quien cobra** (habitual o sustituto) |
| Data | fecha | |
| Mes | texto | `YYYY-MM` = `data.slice(0,7)` |
| Activitat Id / Activitat Nom | texto | |
| Grup, Hora Inici, Hora Fi | texto | |
| Ores | número | 0 si anulada |
| Preu Hora | moneda | tarifa aplicada (null para importe fijo o anulada) |
| Import | moneda | importe congelado al guardar; `null` = sin tarifa («Sense tarifa») |
| Tipus Tarifa | texto | tipo aplicado o `Tarifa dera substitucion temporau` |
| Tipus | select | `Ordinària` («Normau») · `Extraordinària` · `Recuperacion` · `Cancelada` («Anullada») |
| Detall | texto largo | observaciones |
| Substitucio | checkbox | la impartió un sustituto |
| Responsable Id / Nom | texto | monitor habitual cuando hay sustitución |
| Validacio | select | `Pendenta` · `Validada` (solo si `substitucio`) |
| Automatica | checkbox | generada por el sincronizador |
| Substitucio Temporal Id | texto | id de `Substitucions Temporals` aplicada |
| Creat (created_at), Modificat, Modificat Per | | `Modificat Per` = nombre o `Automatic` / `Substitucion temporau` / `Fin de substitucion temporau` |

#### `Liquidacions` (estado de pago mensual por monitor)
| Campo | Tipo | Notas |
|---|---|---|
| Clau | texto | `${monitorId}\|${mes}` |
| Monitor Id, Mes | texto | |
| Estat | select | `Borrador` · `Enviada` («Manada») · `Revisada` · `Pagada` («Pagat») |
| Data Enviament | fecha | se fija la primera vez que pasa a `Enviada` |
| Data Pagament | fecha | obligatoria para `Pagada` |
| Total Tancat, Ores Tancades, Sessions Tancades | números | instantánea al cerrar |
| Detall Tancat | texto largo | JSON `{lines: LiqLine[], ajustos, importSessions}` |
| Observacions | texto largo | |
La fila se crea perezosamente en el primer cambio de estado; sin fila, el estado es `Borrador`.

#### `Ajustos` (ajustes económicos)
`Motiu` (texto, obligatorio), `Monitor Id`, `Mes`, `Import` (€ con signo, ≠ 0 en UI, redondeado a 2 dec.), `Creat`.

#### `Substitucions Temporals`
`Activitat Id/Nom`, `Habitual Id/Nom`, `Substitut Id/Nom`, `Data Inici`, `Data Fin` (inclusive), `Dies` (subconjunto `1..7` separado por comas; vacío = todos los días de la actividad), `Tarifa` (€/h propia del sustituto, opcional, 0–999,99), `Observacions`.

#### `Dies Non Lectius`
`Data` (fecha), `Motiu` (por defecto «Non lectiu»). Solo días laborables (el alta por rango omite sábados y domingos).

#### `Temporades`
`Nom`, `Data Inici`, `Data Fi` (fin > inicio), `Estat` (`Activa` · `Arxivada`). Solo una activa: guardar una como activa archiva las demás (`api/saveConfig.ts:42-45`).

#### `AEPI Parametres`
Pares `Clau`/`Valor`. Claves usadas: `entitatNom` (defecto «AEE Escòla Garona»), `entitatNif`, `entitatAdreca` (se edita pero no se usa en PDFs), `aee:quota:<seasonId>` (cuota anual de socio en céntimos; defecto 3000 = 30 €).

#### `AEPI Sessions`
`Token Hash` (sha256 hex), `Monitor Id`, `Caduca` (fecha-hora), `Revocada`. No se purgan nunca.

#### `AEPI Historial` (auditoría)
`Accio`, `Entitat`, `Entitat Id`, `Detall` (texto o JSON; las modificaciones usan `{abans, despres}` o `{before, after}`), `Actor Id`, `Actor Nom`, `Data` (created_at), `Arxivat` (oculta la entrada del listado general).

### 2.2 Módulo familias (todas con `seasonId`; importes en céntimos)

#### `AEE Students` (censo propio)
`Full Name`, `Class Name` (p. ej. «3au B», «I4 A»), `Level` (texto; valores usados: `I3 I4 I5 1èr 2au 3au 4au 5au 6au`), `Status` (select `Actiu` · `Baixa` · `Archivat`; etiqueta UI «Estat der alumne en AEE»), `Creation Request Key` (idempotencia de altas: `aee:<uuid>` o `aee:<uuid>:<fila>`). No es por temporada (censo global, sin promoción de curso).

#### `AEE Student Archives`
`Student ID`, `Archived` (bool), `Reason` (defecto «Archivament AEE»), `Archived At/By`, `Restored At/By`. Una fila por alumno (upsert por `studentId`). Es el indicador real de «archivado en AEE» (distinto del `Status` del censo).

#### `AEE Socis` (socio/cuota anual)
`Key` = `${seasonId}|${studentId}`, `Student Id`, `Season Id`, `Member` (bool), `Amount Cents`, `Exempt`.

#### `AEE Tarifes` (tarifas familiares, separadas de la tarifa del monitor)
`Key` = `${seasonId}|${activityId}|${frequency}`, `Season Id`, `Activity Id` (id de actividad o `pack:psicomotricitat`), `Frequency` (`Mensuau` · `Annau` · `Pack`), `Amount Cents`, `Includes` (ids de actividades separadas por coma, solo pack), `Label`.

#### `AEE Inscripcions`
`Key` = `${seasonId}|${studentId}|${activityId}|${startDate}`, `Student Id`, `Season Id`, `Activity Id`, `Start Date`, `End Date` (texto ISO; por defecto fin de temporada), `Status` (`Actiu` · `Baixa`; el código también filtra `Anullada`, que nunca se escribe), `Frequency` (`Mensuau` · `Annau` · `Pack`), `Covered By` (id de la inscripción-pack que la cubre), `Amount Cents` (tarifa aplicada, adaptada o la estándar), `Exempt`.

#### `AEE Conceptes` (cargos a familias)
`Key` = `${seasonId}|${studentId}|${activityId}|${period}`; para la cuota `${seasonId}|${studentId}|member`. `Activity Id` (id, `member` o pack), `Registration Id`, `Period` (`YYYY-MM` o `annual`), `Label`, `Reason`, `Original Cents` (tarifa estándar), `Amount Cents` (a cobrar), `Exempt`, `Settled` («saldat»), `Void` (anulado; nunca se borran).

#### `AEE Cobraments` (pagos)
`Key` = `${seasonId}|${requestId}` (uuid generado al abrir el formulario → idempotencia), `Student Id`, `Season Id`, `Concept Id`, `Date` (texto ISO), `Method` (`Efectiu` · `Transferéncia` · `D’auti`, con apóstrofo tipográfico), `Actor Id`, `Reason` (motivo de anulación), `Amount Cents` (>0), `Void`.

#### `AEE Assistencia`
`Key` = `${sessionId}|${studentId}` (sessionId = id de `Registres`), `Student Id`, `Season Id`, `Activity Id`, `Session Id`, `Date`, `Time`, `Status` (`Pendent` · `PRESENT` · `ABSENT` · `Anullada`), `Monitor Id` (quien cobra la sesión), `Updated At` (texto ISO), `Trial` (bool).

#### `AEE Proves` (alumnos a prueba)
`Key` = `${sessionId}|${studentId}` (si ya existió una prueba anulada con esa clave: `…|<uuid>`), `Student Id`, `Season Id`, `Activity Id`, `Session Id`, `Date`, `Time`, `Monitor Id`, `Review State` (`Pendent` · `Revisat` · `Inscrit` · `Descartat` · `Anullada`), `Registration Id`.

### 2.3 Constantes y valores fijos en código
- Pack: id `pack:psicomotricitat`, etiqueta «Pack complèt de psicomotricitat»; precio esperado 350 € (35000 c) y equivalencia informativa «43,75 €/mes» (`lib/familyText.ts:25`, `pages/FamilyArea.tsx:99`).
- Tarifa familiar por curso esperada: 100 € para actividades no de tarde (`FamilyArea.tsx:92`); las de `Tarde` solo requieren tarifa mensual.
- Sugerencias al crear actividad: mensual 12,50 € (15,00 € si `Tarde`), anual 100,00 € (vacío si `Tarde`) (`pages/console/ActivityDialog.tsx:36-37`).
- Cuota de socio por defecto: 3000 c.
- Meses en aranés: `gèr, hereuèr, març, abriu, mai, junh, junhsèga, agost, seteme, octobre, noveme, deseme` (`lib/format.ts:4`); días `Deluns…Dimenge`.

---

## 3. Pantallas y flujos

### 3.1 Rutas (`App.tsx`)
| Ruta | Acceso | Pantalla |
|---|---|---|
| `/` | público | Portada (logo, «Accès monitors», 3 características) |
| `/acceso` (o cualquiera sin sesión) | público | Login |
| `/inici` | autenticado | Inicio con tiles según rol |
| `/registre` | isMonitor | Espacio del monitor («Registre d'activitats») |
| `/passar-lista` | isMonitor o isAdmin | Pasar lista |
| `/consola/*` | isAdmin | Consola: `tauler`, `alumnat`, `cobraments`, `assistencia`, `avisi`, `monitors`, `activitats`, `calendari`, `registres`, `liquidacions`, `informes`, `configuracio` |
Cabecera común: logo, sección, menú de perfil («Cambiar eth PIN»), «Barrar session».

### 3.2 Pasar lista (móvil primero) — `pages/RollCall.tsx`
1. Carga `familyAction('data', {rollCall:true}, sessionId)`; la primera carga ejecuta `syncSessions`. Refresco automático cada 60 s y al recuperar el foco (re-sincroniza si cambió el día).
2. **Selector de actividad** (lista lateral en escritorio, desplegable en móvil, con buscador). Monitor: actividades asignadas + las que cubre por sustitución temporal en la temporada. Admin: todas las activas.
3. Selección inicial automática: sesión de hoy no anulada (en día no lectivo solo si es `Extraordinària`/`Recuperacion`); si no, la próxima.
4. Tarjetas: «Session d’aué» (estado «Lista passada» / «Futura» / «Pendent de passar», chips si hay varias hoy), «Pròxima session programada» (calculada en cliente con el horario, días no lectivos y sustituciones temporales: `nextRecurringSession`, `RollCall.tsx:29-52`), «Tres sessions anteriores» y un calendario emergente con las sesiones pasadas (verde = lista pasada). Insignia «Ès eth substitut» si el usuario cobra/cubre la sesión.
5. **Lista de alumnos** («Alumnes dera session»): una fila compacta por alumno (iniciales, nombre, curso·grupo, etiqueta «A pròva») con botones «Present»/«Absent». Pulsar el estado activo lo devuelve a `Pendent` (`RollCall.tsx:194-196`). Contadores presentes/ausentes/pendientes. Los cambios son borradores locales hasta pulsar **«Sauvar lista»**, que envía solo las filas cambiadas (`saveAttendance`). Los borradores sobreviven a los refrescos automáticos.
6. **«+ Alumne a pròva»**: buscador (≥2 caracteres, debounce 300 ms) sobre alumnos `Actiu`, no archivados y con grupo; al elegir, crea la prueba y la fila de asistencia `Pendent`. Texto: «Aguesta pròva non cree ua inscripcion ne ua quòta.»
7. Papelera en filas «a pròva» → confirmación «Retirar alumne a pròva?» → `removeTrial`.
8. Todo deshabilitado si la sesión es futura (comparación solo por **fecha**).

### 3.3 Espacio del monitor — `pages/MonitorSpace.tsx`
Botón grande «Passar lista» y tres pestañas (barra inferior en móvil):
- **«Sessions»**: «Es mies sessions d'aguest mes» hasta hoy (incluye las cedidas a un sustituto, marcadas «Substituït per …», y las que cubre como sustituto «Substitucion de … (pendenta de validar)»). Cada fila tiene el conmutador triple `SessionQuick`: «Normau» / «Substitut» (popover para elegir compañero) / «Anullada». Deshabilitado si el mes está bloqueado o si la fila es una sustitución que él cubre. Tarjetas: «Totau deth mes» (excluye canceladas, cedidas y sustituciones no validadas), «Sessions hètes», «Ores», «Es mies activitats». Botón «Classa extra» (formulario `RecordForm`).
- **«Calendari»**: vista mes/semana (lunes–viernes), eventos previstos (azul «Prevista») fusionados con registros («Registrada», «Cancelada», «Substitucion»), días no lectivos rayados; clic en día pasado → nueva clase extra; clic en registro → corregir (si no bloqueado).
- **«Istoric»** (`components/MyHistory.tsx`): selector de mes, buscador, totales, lista con editar/eliminar (candado si bloqueado).
- **Formulario de registro** (`components/RecordForm.tsx`): actividad (tarjetas si ≤6), fecha, grupo, inicio/fin (las horas recalculan `ores`), horas (0–12, paso 0,25), tipo, «Qui a hèt era classa?» = «Jo» / «Substitucion» (elige compañero) / «Classa anullada», observaciones. No se permiten fechas futuras salvo anulación. Si existe otro registro de la misma actividad y día → diálogo «Possible registre duplicat» → «Sauvar parièr» reenvía con `confirmDuplicate`.
- «Companhs» = monitores activos, no archivados, distintos de uno mismo y con rol ≠ `Administrador AEE`.

### 3.4 Consola de administración (`pages/console/ConsoleLayout.tsx`)
Menú lateral (escritorio) o píldoras horizontales (móvil): «Inici», «Alumnat», «Crubaments», «Assisténcia», «Avisi» (con contador de pruebas pendientes, refresco 60 s), «Monitors», «Activitats», «Calendari», «Registres», «Pagaments des monitors», «Informes», y «Configuracion» abajo. Al entrar carga `adminData` (que ejecuta `syncSessions`).

- **Tauler («Inici»)**: selector de mes; KPIs: monitores activos (+ «sense tarifa»), actividades activas (+ sin monitor asignado), sesiones hechas, horas, «Despensa mensuau» (total liquidaciones), liquidaciones pendientes (estado ≠ Pagada con sesiones o ajustes), sesiones sin tarifa, monitores sin tarifa; gráfico de barras de horas por monitor con total y estado; «Darrèri registres» (8 últimos creados).
- **Activitats**: tabla filtrable (texto, franja, estado; por defecto «Actives»), ordenable; columnas actividad/grupo, franja, días, horario y horas, monitores («Pendent d'assignar»), tarifa (o «Pendent»), estado; acciones: «Tarifes familhaus» (lleva a Crubaments con `?preu=`), editar, duplicar («(copia)», sin monitores), archivar. **Diálogo**: nombre, grupo, franja, estado, días (Dl–Dv), inicio/fin, fechas de inicio/fin, duración calculada, tipo de tarifa y tarifa, monitores asignados (excluye archivados y rol `Administrador AEE`), descripción; al crear, bloque opcional «Tarifa familhau prepausada» (crear tarifas mensual/anual en la temporada activa); al editar, sección «Substitucions temporaus».
- **Substitucions temporaus** (`TempSubsSection.tsx`): lista (insignia «En cors» si vigente), alta/edición: monitor habitual, sustituto, fechas, días afectados (subconjunto de los días de la actividad; si se marcan todos se guarda vacío), tarifa €/h opcional, observaciones; eliminar.
- **Monitors**: pestañas «Actius»/«Desactivadi», buscador; tarjeta con tarifa, «Accès actiu»/«Prumèr accès pendent», «Blocat», actividades; acciones: editar, «Cambiar PIN» (asignar o borrar), «Veir registres», desactivar/reactivar, eliminar (con explicación: solo si no hay historia económica). **Diálogo**: nombre (autogenera usuario), usuario, rol, tarifa/h, IBAN (placeholder con IBAN enmascarado; vacío = mantener), activo, actividades asignadas.
- **Calendari**: calendario mes/semana de todas las actividades con filtros monitor/actividad/grupo/estado; clic en evento → editar registro; en hueco → registrar sesión (formulario con selector de monitor).
- **Registres**: mes, buscador, filtros monitor/actividad/tipo («Substitucions», «Pendentes de validar», tipos); aviso «N substitucions pendentes de validar»; tabla paginada (25) con `SessionQuick`, botón «Validar substitucion», importe o «Sense tarifa», historial por registro (auditoría), editar/eliminar (candado si mes cerrado); totales por monitor y por actividad; «Istoric de cambis» general.
- **Pagaments des monitors** (`Liquidacions.tsx` + `LiquidationDetail.tsx`): por mes; KPIs total/pagado/pendiente/sesiones sin tarifa; un bloque por monitor con: IBAN oculto → «Mostrar er IBAN» (auditado) y «Copiar»; flujo `1. Borrador → 2. Enviada → 3. Revisada → 4. Pagada`; tabla por actividad (sesiones, horas, importe) + ajustes; añadir ajuste (motivo, ± €) / eliminar (si no cerrado); observaciones y fecha de pago; botones «Mercar coma manada», «Revisar e barrar impòrts», «Registrar pagament», «Tornar a daurir coma borrador», «Sauvar observacions», «PDF».
- **Informes**: mes, año (actual −3…+1), monitor; cuatro PDF: «Mensuau per monitor», «Annau per monitor», «Mensuau generau AEE» (+ variante «Damb IBAN»), «Annau generau AEE» (con comparativa del año anterior y gráfico). Lista de enlaces generados en la sesión.
- **Configuracio**: temporadas (crear/editar, una activa); días no lectivos (desde/hasta/motivo, lista con eliminar); tarifas y roles (solo lectura); parámetros (entidad, NIF, dirección); exportar CSV (registros, actividades, monitores, liquidaciones); historial de cambios: descargar CSV y «Reiniciar» (archiva las entradas visibles tras confirmación con checkbox).

### 3.5 Alumnado, cobros y avisos (`pages/FamilyArea.tsx`, áreas `students` / `finance` / `notices`)
Común: selector de temporada, refresco (y cada 60 s), filtros: texto, grupo, curso, actividad, socio sí/no, estado de pago («Pendent», «Pagament parciau», «Pagat», «Exempt»), estado escolar, archivo («Actiu» por defecto / «Archivat en AEE» / «Toti»).

- **«Alumnat»**: lista ordenada por grupo y nombre (socio/no socio, nº actividades activas, estado de pago). Botones «Alumne nau» (nombre, grupo, curso, estado) e «Importar fichèr».
- **Ficha del alumno**: cabecera (editar, archivar/restablecer, eliminar —deshabilitado si tiene historia y no está archivado—); secciones «Sòcis» (cuota), «Inscripcions» (editar, eliminar si no está cubierta por pack, «Dar de baisha»), «Crubaments» (conceptos con «Enregistrar crubament», «Tarifa adaptada», «Eliminar crubament» si sin pagos) + «Istoriau de movements» (pagos, «Anullar movement»), «Istoriau d’assisténcia» (presentes, ausentes, %), «Pròves anteriores».
- **Formulario de inscripción**: actividad (incluye pack), alta, baja (por defecto fin de temporada), periodicidad si hay varias tarifas (o «tarifa istoric dera inscripcion»), resumen «Tarifes familhaus: X € × N mesi = Y €», tarifa adaptada (€; por mes o por curso), exento, motivo (obligatorio si exento o importe ≠ estándar); para el pack muestra las actividades incluidas (solo lectura).
- **«Crubaments»**: KPIs «Totau previst / crubat / pendent»; contadores «Quòta pendenta» y «Activitat pendenta de pagament»; «Exportar CSV»; panel «Tarifes familhaus» (cuota anual, «Revisar tarifes» con problemas detectados, editar tarifa mensual/anual por actividad o importe + actividades incluidas del pack); listado por alumno desplegable; resumen por actividad.
- **«Avisi»**: número de pruebas pendientes y listado de pruebas (pendientes primero) con «Revisar», «Inscríuer definitivament» (abre inscripción y marca `Inscrit`), «Descartar inscripcion», «Pròves anteriores».
- **Importación**: ver §4.14.

### 3.6 Assistència (consola) — `pages/console/Assistencia.tsx`
Informe de solo lectura (`attendanceReport`), pestañas «Per activitat» / «Per alumne»; filtros temporada, actividad, monitor, curso, grupo, mes o trimestre, desde/hasta; contadores: alumnos participantes, sesiones realizadas, asistencias, ausencias, listas pendientes. Estado de sesión: `Anullada` / `Futura` / `Lista passada` (hay al menos una asistencia no-prueba PRESENT/ABSENT) / `Lista pendenta`. Exportaciones CSV: por actividad, por alumno, histórico por fechas, resumen mensual y trimestral.

---

## 4. Reglas de negocio

### 4.1 Generación automática de sesiones — `server/sessions.ts`
- Se ejecuta perezosamente desde `adminData`, `myWorkspace` y `familyAction('data',{rollCall:true})`; limitada a una vez cada 60 s **por instancia de servidor** (variable de módulo `lastRun`, `sessions.ts:7,16-17`).
- Temporada: la primera con `estat='Activa'`; si no hay, desde el día 1 del mes actual hasta hoy (`:26-28`).
- Para cada actividad `Activa` (`:20`):
  - monitor = el **primero** encontrado no archivado, activo y con la actividad asignada (`:32`). Si hay varios asignados, solo el primero cobra.
  - se omite si no hay monitor, días, hora de inicio u horas (`:34`).
  - rango = `max(inicioTemporada, actividad.dataInici)` … `min(finTemporada, hoy, actividad.dataFin)` (`:35-36`).
  - cada día cuyo día de la semana (1=lunes…7) está en `Dies` y no es no lectivo genera un candidato (`:37-41`).
- Se descartan candidatos cuya `clau` ya existe (consulta SQL de todas las claves con `data >= inicioTemporada`, paginada) o cuyo `monitorHabitual|mes` tenga liquidación cerrada (`Revisada`/`Pagada`) (`:44-53`).
- Si hay sustitución temporal vigente para esa actividad/fecha/día (`tempSubFor`), cobra el sustituto: `substitucio=true`, `responsable`=habitual (de la sustitución o el monitor), `validacio='Validada'`, `substitucioTemporalId`, precio con `priceTemp` (`:56-65`). Si no, cobra el habitual con `priceSession(..., 'Ordinària')`.
- Campos: `tipus='Ordinària'`, `ores=actividad.ores`, `automatica=true`, `modificatPer='Automatic'`. Inserción en lotes de 100 con upsert por `clau` (`:69`).
- Las sesiones **nunca se generan para fechas futuras**; el calendario y «Pròxima session» las calculan en cliente.
- Una sesión generada cuenta como «hecha normalmente» hasta que alguien marca sustituto o anulación.

### 4.2 Cálculo de precio de una sesión — `server/econ.ts:9-18`
- `Cancelada` → importe 0, sin tarifa.
- `Import fix per classe` → importe = `actividad.tarifa` (null si no hay).
- `Tarifa per ora de l'activitat` → `actividad.tarifa × ores`.
- `Tarifa del monitor` (por defecto) → `monitorQueCobra.preuHora × ores`.
- Sustitución temporal con `tarifa` propia → `tarifa × ores`, tipo «Tarifa dera substitucion temporau»; si no, reglas normales con el sustituto como pagado (`server/tempSubs.ts:16-19`).
- El importe se congela en el registro al guardarse; si es `null` (sin tarifa), se calcula con la tarifa vigente en el momento de liquidar (`econ.ts:87-90`).

### 4.3 Quién cobra una sesión
- Una sesión se paga **una sola vez** (una fila por `clau`) y la cobra `monitorId`.
- Con sustituto: cobra el sustituto, con su tarifa; el habitual queda en `responsableId` y cobra 0 («cedida»).
- Sustitución **no validada**: no la cobra nadie (ni sustituto ni habitual) hasta validarla (`econ.ts:83`); cuenta como `pendentsValidacio` y bloquea el cierre del mes.
- Validación: automática si la marca un admin o procede de una sustitución temporal; `Pendenta` si la marca un monitor (`api/markSession.ts:47`, `api/saveRecord.ts:69`). El admin valida con `validateRecord` (`api/validateRecord.ts:13-14`).
- Clase anulada: `tipus='Cancelada'`, `ores=0`, `import=0`, no cuenta como sesión ni la cobra nadie.

### 4.4 Marcado rápido de una sesión — `api/markSession.ts`
Acciones `normal` / `substitut` / `anullada`:
- Responsable = `responsableId` si ya es sustitución, si no `monitorId` (`:17`). Puede actuar el admin, el responsable o quien cobra (`:18-19`).
- `normal`: cobra el responsable salvo que haya sustitución temporal vigente (entonces el sustituto temporal, validada) (`:24-27`).
- `substitut`: requiere `substitutId` existente, no archivado y distinto del responsable (`:28-32`).
- Bloqueo por mes: para el monitor actual y el nuevo pagado; admin bloqueado si `Revisada/Pagada`; monitor bloqueado si existe liquidación en cualquier estado ≠ `Borrador` (`:33-37`).
- Horas: 0 si se anula; al «desanular» se recuperan las horas de la actividad (`:40`). Recalcula precio y guarda auditoría («Substitucion marcada», «Classa anullada», «Classa normau»).

### 4.5 Alta/corrección manual de registros — `api/saveRecord.ts`
- Validaciones: fecha ISO, horas 0–12, tipo válido; responsable = `monitorId` enviado (admin) o el previo / el propio usuario (monitor) (`:27-30`); sustituto ≠ responsable, no archivado; un monitor solo puede registrar actividades asignadas al responsable (`:41-42`).
- Bloqueo de mes para pagado, responsable y la fila anterior (`:45-52`).
- Duplicados: misma actividad + fecha + hora de inicio → siempre error «Aguesta classa ja ei registrada…»; misma actividad + fecha con otra hora → error `DUPLICATE` salvo `confirmDuplicate` (`:55-59`).
- `clau` se recalcula (cambia si cambian fecha u hora). Anulada → ores 0. Las clases extra de un monitor (tipo `Extraordinària`/`Recuperacion`) **no requieren validación** y se pagan directamente.
- Borrado (`api/deleteRecord.ts`): monitor solo los suyos (`monitorId`) y con mes en `Borrador`; admin salvo mes cerrado.

### 4.6 Sustituciones temporales — `api/tempSubs.ts`, `server/tempSubs.ts`
- Validación: fechas ISO con fin ≥ inicio; sustituto ≠ habitual; tarifa 0–999,99; ambos monitores existen y sustituto no archivado; **sin solapes** con otras sustituciones de la misma actividad que compartan algún día de la semana (`api/tempSubs.ts:32-40`).
- Aplicable a una fecha si `dataInici ≤ fecha ≤ dataFin` y (`dies` vacío o contiene el día de la semana) (`server/tempSubs.ts:10-13`).
- Tras guardar/eliminar se ejecuta `reapplyTempSubs(actividad)` (`server/tempSubs.ts:26-64`): recorre los registros **automáticos** de la actividad; solo toca los que proceden de una sustitución temporal o están intactos (no sustitución manual, no anulados); si la sustitución aplicable cambió, reasigna al sustituto (validada, precio `priceTemp`) o devuelve al habitual (precio normal); omite meses cerrados de cualquiera de los monitores afectados.
- En el pase de lista, el sustituto temporal tiene acceso a las sesiones de las fechas cubiertas (§4.12).

### 4.7 Liquidación mensual — `server/econ.ts:30-95`, `api/updateLiquidation.ts`
- Resumen por cada par `monitor|mes` que tenga registros, ajustes o fila de liquidación. Por actividad: sesiones (no canceladas y no sustituciones pendientes), horas, importe, `pendents` (sin tarifa). Totales: `importSessions + ajustos = total`. Además: `substitucions` (validadas que hizo), `cedides` (las que cedió), `pendentsValidacio`.
- **Estados**: `Borrador → Enviada → Revisada → Pagada`. La API permite cualquier transición; la UI ofrece: Borrador→Enviada, Borrador/Enviada→Revisada, Revisada→Pagada, cualquiera→Borrador, y «Sauvar observacions» (reenvía el mismo estado).
- **Cierre** (pasar a `Revisada` o `Pagada` desde un estado abierto): prohibido si hay sesiones sin tarifa o sustituciones pendientes de validar (`:21-24`); se congela la instantánea (`totalTancat`, `oresTancades`, `sessionsTancades`, `detallTancat`) (`:33-37`). Un mes cerrado usa siempre la instantánea (`econ.ts:57,64-67`).
- `Pagada` exige `dataPagament`; `Enviada` fija `dataEnviament` la primera vez (`:25,32`).
- **Reapertura** (a `Borrador`/`Enviada` desde cerrado): borra la instantánea (`:38`) y vuelve al cálculo en vivo.
- **Bloqueos derivados**: monitor no puede modificar/borrar/marcar sesiones de un mes con liquidación ≠ `Borrador` (ya «Enviada»); admin no puede si `Revisada/Pagada`; el sincronizador no genera sesiones en meses cerrados; las sustituciones temporales no reescriben meses cerrados; los ajustes no se pueden crear/borrar en meses cerrados.
- Auditoría «Pagament <estat>» con antes/después y total.

### 4.8 Ajustes — `api/adjustment.ts`
Alta: monitor, mes, motivo no vacío, importe finito (positivo o negativo; la UI exige ≠ 0), redondeo a 2 decimales. Alta/baja prohibidas si la liquidación del mes está cerrada (`:16-19`). Se suman al total del mes.

### 4.9 Tarifas familiares — `familyAction` acción `price`, `api/saveActivity.ts:43-61`
- Por temporada y actividad, una tarifa por frecuencia (`Mensuau`, `Annau`; el pack usa `Pack` con `includes`). Clave `${season}|${activity}|${frequency}`; si existe se actualiza.
- Cambiar una tarifa **no recalcula** inscripciones ni cargos existentes («Es cambis s’apliquen as inscripcions naues»).
- Al crear una actividad se pueden crear sus tarifas familiares en la temporada activa si hay exactamente una activa y no existe ya la clave.
- «Revisar tarifes» (cliente, `FamilyArea.tsx:85-101`) marca como problema: falta tarifa mensual (y anual salvo `Tarde`); tarifas duplicadas; mensual ≠ número que aparezca en «Prètz Public»; anual ≠ 100 € (no tarde); pack ≠ 350 € o que no incluya exactamente todas las actividades activas de franja `Infantila`.
- Cuota de socio: parámetro `aee:quota:<season>` (acción `quota`).

### 4.10 Inscripciones y generación de cargos — `familyAction.ts:91-150`, `lib/familyModel.ts:25-33`
- Requisitos: alumno existente, con grupo y no archivado; actividad existente o pack (`:92-94`).
- Frecuencia: la enviada, la de la inscripción previa, o la única tarifa disponible; si no se puede determinar → «Tarifa non configurada…» (`:98-101`). Se admite mantener la «tarifa histórica» de una inscripción editada aunque ya no exista.
- Importe distinto del estándar o exento ⇒ motivo obligatorio (`:102`).
- Fechas: alta y baja dentro de la temporada, baja ≥ alta; baja por defecto = fin de temporada (`:103`).
- Sin solapes con otra inscripción no anulada del mismo alumno y actividad (`:106-107`).
- **Plan de cargos** (`chargePlan`): `Mensuau` → un concepto por cada mes natural entre alta y baja (meses completos, **sin prorrateo**); `Annau` y `Pack` → un único concepto `annual`. Cada concepto: `amountCents` = importe de la inscripción (0 si exenta), `originalCents` = tarifa estándar, `exempt`, `label` = nombre de la tarifa.
- **Deduplicación**: clave `${season}|${student}|${activity}|${period}`; si el concepto existe, se reprecia solo si no tiene pagos (si tiene pagos y cambia el importe → error «I a pagaments enregistradi…»); si estaba anulado y sin pagos, se reactiva (`saveConcept`, `:71-84`).
- Al editar, los conceptos de la inscripción que ya no estén en el plan se anulan (si alguno tiene pagos → error) (`:122-134`).
- Si existe un pack activo del alumno que cubre el periodo e incluye la actividad, la inscripción queda `coveredBy=pack` y no genera cargos (`:127-131`).
- **Pack**: exige que las actividades seleccionadas coincidan exactamente con `includes`; sus hijos se crean (frecuencia `Annau`, importe 0, `coveredBy=pack`) o se marcan cubiertos; los conceptos previos de esas actividades en el periodo se anulan (motivo pack) — prohibido si alguno tiene pagos (`:113-117,135-147`).
- **Baja** (`withdraw`, `:354-364`): fecha de baja dentro de temporada y ≥ alta; motivo obligatorio; la inscripción y sus cubiertas pasan a `Baixa` con esa fecha; se anulan los conceptos **mensuales** posteriores al mes de baja sin pagos (los pagados quedan; los anuales no se tocan).
- **Eliminar inscripción** (`:365-377`): no si está cubierta por un pack; no si algún concepto tiene pagos; anula sus conceptos y **borra físicamente** la inscripción y sus cubiertas.

### 4.11 Socios, exenciones, pagos, ajustes de cargo
- **Socio** (`:340-352`): importe ≠ cuota estándar o exento ⇒ motivo; upsert en `AEE Socis`; si `member=true` crea/actualiza el concepto `member` (periodo `annual`). Con `member=false` **no** se anula el concepto existente (ver B-12).
- **Saldo** (`familyModel.ts:13-18`): pagado = suma de pagos no anulados; esperado = 0 si anulado/exento, si no `amountCents`; pendiente = 0 si anulado/exento/saldado, si no `max(0, esperado − pagado)`; estado: `Exempt` / `Pagat` (pendiente 0) / `Pagament parciau` (pagado > 0) / `Pendent`.
- **Pago** (`:405-413`): importe > 0 y ≤ pendiente; concepto no anulado, del mismo alumno y no exento; fecha ISO válida; método del enum; idempotente por `requestId` (si la clave existe con mismo concepto e importe, devuelve el existente).
- **Anular pago** (`:414-420`): motivo obligatorio; marca `void`; si el concepto estaba «saldat», lo desmarca.
- **Tarifa adaptada / ajuste de cargo** (`adjust`, `:421-427`): motivo obligatorio; con pagos solo se permite importe ≥ pagado y no exento; `settle` («Deishar saldat damb er impòrt abonat») fija `amount = pagado` y `settled = true`; `exempt` fija importe 0.
- **Eliminar cargo** (`voidConcept`, `:280-289`): solo sin pagos y con pendiente > 0; lo anula (motivo «Crubament anullat des deth panèu de crubaments.»), nunca lo borra.

### 4.12 Asistencia y acceso a sesiones — `familyAction.ts:50-70, 214-261`
- **Acceso a una sesión**: admin siempre; monitor si la actividad le está asignada, o si es el sustituto de una sustitución temporal que cubre esa fecha (`:50-56`). La sesión debe estar dentro de la temporada seleccionada.
- **Plantilla («roster»)** (`:60-70`): alumnos con inscripción que cubre la fecha (`status ≠ Anullada`, `startDate ≤ fecha ≤ endDate`) + alumnos con asistencia no anulada (solo si la sesión ya ha llegado) + pruebas no anuladas (las descartadas solo en sesiones pasadas); se excluyen alumnos archivados en sesiones futuras; orden alfabético; estado por defecto `Pendent`.
- **Guardar lista** (`saveAttendance`, `:246-261`): sesión no anulada y con fecha ≤ hoy; sin alumnos repetidos; cada alumno debe tener prueba activa, inscripción vigente o asistencia previa; upsert por `sessionId|studentId`, `trial` = tiene prueba activa; auditoría «Llista de preséncies sauvada».
- Estados de asistencia: `Pendent`, `PRESENT`, `ABSENT`, `Anullada`. «Lista passada» = hay alguna asistencia no-prueba en `PRESENT`/`ABSENT`.
- No hay bloqueo temporal: un monitor puede modificar listas pasadas sin límite.

### 4.13 Pruebas («pròves»)
- **Alta** (acción `trial`, `:219-226`): sesión iniciada (fecha ≤ hoy) y no anulada; alumno `Actiu`, no archivado; sin inscripción que cubra la fecha; reutiliza la prueba activa si existe; crea asistencia `Pendent` con `trial=true`; `reviewState='Pendent'` → aparece en «Avisi».
- **Retirar** (`removeTrial`, `:233-245`): marca la prueba `Anullada`; su asistencia pasa a `trial=false` y a `Anullada` (o conserva estado si el alumno ya tiene inscripción).
- **Revisión** (`reviewTrial`, `:428-438`, solo admin): `Revisat`, `Descartat` o `Inscrit`. No se puede cambiar una prueba `Inscrit` a otro estado ni tocar una `Anullada`. `Inscrit` reutiliza una inscripción que cubra hoy o crea una nueva con el formulario (`enroll`).
- Una prueba no crea inscripción ni cuota.

### 4.14 Censo, importación, archivo y borrado de alumnos
- **Alta manual** (`census`, `:314-318`): nombre y grupo obligatorios; si existe otro alumno con mismo nombre y grupo normalizados (sin acentos, minúsculas) → error «Triga er alumne que correspon…»; idempotencia por `creationRequestKey`. Edición: actualiza nombre, grupo, curso y estado.
- **Importación** (`lib/familyImport.ts`, cliente): formatos `.xlsx .xls .csv .pdf .docx`, ≤20 MB, ≤1000 filas (50 hojas, 1002 filas por hoja, PDF ≤100 páginas; PDF sin texto → «Eth PDF non conten tèxte»). Detecta cabeceras (nombre completo, nombre + apellidos, grupo, curso) en catalán/castellano/aranés/inglés, o líneas de contexto tipo «Classe 3r A» / «P4 B»; normaliza curso (`p3→I3`, `1→1èr`, `2→2au`…). Ignora filas que empiezan por «Tutor:/Total:»…
- **Vista previa** (`importPreview`): por fila marca `skip` si se repite en el fichero, `review` si coincide con un alumno existente (nombre+grupo), si no `create`; el usuario resuelve cada fila (crear, ignorar, vincular a existente) y puede editar o añadir filas. **Confirmación** (`importConfirm`) prohibida si queda alguna `review`; `link` no modifica la ficha existente (solo vincula), `create` crea; idempotencia `aee:<requestId>:<índice>`.
- **Archivar** (`:294-300`): crea/actualiza `AEE Student Archives` (`archived=true`). Efectos: oculto por defecto, no inscribible ni buscable para pruebas, fuera de plantillas futuras; se conserva todo su historial. **Restablecer**: `archived=false` con fecha y autor.
- **Eliminar** (`:301-307`): permitido si no tiene historia (inscripciones, cargos, pagos, asistencias, pruebas, socio, en cualquier temporada) o si está archivado; borra la ficha y su fila de archivo; **la historia queda huérfana** (se conserva sin ficha). Nunca toca Scenaris.

### 4.15 Temporadas y días no lectivos — `api/saveConfig.ts`
- Temporada: nombre, inicio < fin; activar una archiva las demás. Determina el rango de generación de sesiones y el ámbito de tarifas/inscripciones/cargos/asistencia (todo filtrado por `seasonId`). No existe proceso de cambio de curso: tarifas, socios e inscripciones se crean de nuevo cada temporada; el censo no se promociona.
- Días no lectivos: alta de un día o rango (máx. 100 días laborables nuevos por operación, omite fines de semana y duplicados); borrar uno a uno. No afectan a sesiones ya generadas.

### 4.16 Monitores y actividades
- Monitor: no puede desactivarse/archivarse/degradarse a sí mismo; IBAN validado (formato, ES de 24 caracteres, módulo 97); eliminar solo sin registros (como cobrador o responsable), liquidaciones, ajustes ni sustituciones temporales.
- Actividad: la asignación de monitores se sincroniza desde la actividad actualizando `activitatsAssignades` de todos los monitores (`api/saveActivity.ts:63-70`); «archivar» = `estat='Arxivada'`.

### 4.17 Informes PDF y exportaciones
- `generateReport` renderiza HTML → PDF (`ZitePdf.renderHtml`) y devuelve una URL. Contenido: KPIs, tablas de sesiones (con estado Normau / Substitucion / Anullada / Cedida), resumen por actividad, ajustes, totales, estado de pago, observaciones; anuales con gráfico de barras por mes; general anual con comparativa del año anterior y % por monitor; variante administrativa con IBAN completo por monitor. Cabecera con logo externo, `entitatNom` y `entitatNif`; pie con fecha y autor.
- CSV servidor (`exportData`): separador `;`, sin BOM en servidor (el cliente añade BOM). CSV cliente (`familyModel.exportCsv`): `;`, BOM, CRLF, protección contra inyección de fórmulas.

### 4.18 Auditoría
Toda escritura relevante crea una entrada `AEPI Historial`: accesos («Prumèr accès», «PIN cambiat», «Accès restablit»), «Registre creat/corregit/eliminat», «Substitucion marcada/validada», «Classa anullada/normau», «Pagament <estat>», «Ajustament apondut/eliminat», «Monitor creat/modificat/eliminat», «IBAN consultat», «Activitat creada/modificada», «Substitucion temporau sauvada/eliminada», «Dies non lectius apondudi», «Temporada sauvada», «Paramètres actualizadi», acciones de familias (inscripción, baja, pago, anulación, tarifa, asistencia, pruebas, archivo/borrado de alumnos…), «Istoric de cambis reiniciat». Listado general: últimas 300 no archivadas; por entidad: 200 (incluye archivadas).

---

## 5. Seguridad y privacidad

### 5.1 Lo que está bien
- PIN con PBKDF2-SHA256 (100k, sal 16 B) y comparación constante; tokens de 256 bits guardados como SHA-256; revocación de sesiones al desactivar, borrar o resetear.
- Comprobación de rol y estado del usuario en cada petición; los monitores solo pueden ejecutar las acciones `data`, `search`, `attendance`, `trial`, `removeTrial`, `saveAttendance` de `familyAction` (`familyAction.ts:171-172`).
- IBAN enmascarado (`ES00 •••• •••• 0000`) en el listado; revelado solo por admin con auditoría «IBAN consultat» (`api/revealIban.ts:15`).
- Escapado HTML en los PDF; CSV de familias protegido contra fórmulas.
- Idempotencia de pagos y altas con `requestId`.

### 5.2 Debilidades
- **S-01 Toma de cuentas sin activar** (`api/activate.ts`, `api/loginOptions.ts`): `loginOptions` es público y publica nombre completo, usuario y si la cuenta está activada; cualquiera puede llamar a `activate` con un usuario sin PIN y fijarle un PIN, obteniendo sesión (incluso de un administrador recién creado o tras un «PIN esborrat»).
- **S-02 Fuerza bruta del PIN**: espacio de 10⁴; 5 intentos por 15 min y el contador se reinicia al bloquear (`api/login.ts:23`) ⇒ ~480 intentos/día por cuenta → PIN adivinado en días. Sin límite por IP ni CAPTCHA. Además cualquiera puede bloquear todas las cuentas (DoS) porque la lista de usuarios es pública.
- **S-03** `changePin` no limita intentos del PIN actual y acepta PIN débiles (`1234`); `resetAccess` admite cualquier PIN (`0000`).
- **S-04** Mensaje distinto para cuenta no activada (enumeración).
- **S-05 IBAN en claro** en la base de datos (`Monitors.Iban`), visible para cualquiera con acceso a la base Zite (que comparte otras apps escolares). Los PDF «Damb IBAN» incluyen todos los IBAN, **no se auditan** (`api/generateReport.ts:83`) y se sirven por una URL de fichero probablemente accesible sin autenticación.
- **S-06 Token en `localStorage`** (exposición ante XSS), 30 días fijos sin rotación ni expiración por inactividad; sesiones nunca purgadas.
- **S-07 Auditoría ocultable**: un admin puede «reiniciar» (archivar) todo el historial visible (`api/resetHistory.ts`); limitado a 2000 entradas; no hay registro de lecturas de datos de menores.
- **S-08 Datos de menores**: cualquier monitor puede buscar por nombre a todo el alumnado activo (acción `search`, solo exige una sesión accesible) y recibe `historyCounts` (ids de todos los alumnos con nº de movimientos) en `data` (`familyAction.ts:196`).
- **S-09** CSV del servidor sin protección contra inyección de fórmulas (`api/exportData.ts:7-10`).
- **S-10** Logo cargado desde un dominio externo en la app y en los PDF (fuga de IP/referer, dependencia externa).
- **S-11** `xlsx@0.18.5` (SheetJS de npm) con vulnerabilidades conocidas (prototype pollution / ReDoS) al parsear ficheros subidos (en cliente).
- **S-12** Sin transacciones: operaciones de varias escrituras (inscripción + cargos + pack) pueden quedar a medias ante un error.
- **S-13** App en modo `accessMode: external` (pública en Internet); toda la seguridad descansa en el PIN.

---

## 6. Bugs, riesgos y deudas

**B-01 Rol «Superadministrador» → bucle infinito.** `server/auth.ts:5-6` no lo incluye en ningún rol; `HomePage.tsx:24` redirige a `/registre` y `App.tsx:35` devuelve a `/inici`. Escenario: un usuario con ese rol inicia sesión y el navegador entra en bucle.

**B-02 Doble pago al cambiar la hora de inicio de una actividad.** La clave es `actividad|fecha|horaInici` (`sessions.ts:53,61`). Si el admin cambia `horaInici` a mitad de temporada, el siguiente `syncSessions` no encuentra las claves nuevas para todos los días pasados de meses abiertos y las genera de nuevo ⇒ cada clase pasada aparece y se paga dos veces.

**B-03 Doble pago al corregir hora/fecha de una sesión automática.** `saveRecord` recalcula `clau` (`api/saveRecord.ts:61`); la clave original desaparece y `syncSessions` vuelve a crearla. Escenario: un monitor corrige la hora real de una clase (16:00→16:15) y en ≤60 s aparece otra sesión a las 16:00 cobrada.

**B-04 Las sesiones automáticas no se pueden borrar.** `deleteRecord` borra la fila y `syncSessions` la regenera (misma clave). Solo se puede anular.

**B-05 Varios monitores en una actividad: solo cobra el primero.** `sessions.ts:32` toma el primer monitor asignado (orden indeterminado). El segundo nunca recibe sesiones; si cambia el orden devuelto, nuevas sesiones podrían ir a otro monitor.

**B-06 Días no lectivos o cambios añadidos a posteriori no corrigen sesiones ya generadas.** Añadir una huelga/fiesta pasada o desactivar una actividad no elimina las sesiones ya creadas; quedan pagadas salvo anulación manual. A la inversa, como la generación es perezosa, si nadie abre la app durante días, el monitor asignado en el momento de generar (no el de la fecha) es quien cobra.

**B-07 Sustituto puntual sin acceso al pase de lista.** `sessionAccess` (`familyAction.ts:50-56`) no considera `r.monitorId === me.id`. Un monitor que sustituye una clase de una actividad no asignada (marcado con «Substitut») no puede pasar lista, aunque la UI prevé la insignia «Ès eth substitut».

**B-08 Truncado silencioso a 2000 registros.** `buildLiquidations` usa `limit: 2000` (`econ.ts:32-37`); el informe anual general (12 meses, todos los monitores) y el año anterior pueden superar 2000 sesiones y dar totales inferiores sin aviso. Igual `adminRecords`, `myRecords` (500 cedidas), `reapplyTempSubs`, `resetHistory`, `buildLiquidations` cedidas en informe mensual (500).

**B-09 Throttle de sincronización en memoria.** `lastRun` es de módulo (`sessions.ts:7`): con varias instancias se ejecuta en paralelo; con el upsert por `clau` sin restricción de unicidad en BD, dos ejecuciones concurrentes pueden duplicar filas.

**B-10 Mes «cerrado» sin instantánea.** Si se cierra un mes y `summary` es `undefined` (`updateLiquidation.ts:33`), se guarda `Revisada/Pagada` sin `detallTancat`; `buildLiquidations` lo trata como abierto (`econ.ts:57`) y recalcula en vivo.

**B-11 Transiciones de liquidación sin control en la API.** Se puede pasar de `Borrador` a `Pagada` directamente o de `Pagada` a `Borrador` (borrando la instantánea y `dataPagament`) sin motivo ni doble confirmación; un pago ya realizado puede «reabrirse» y cambiar de importe.

**B-12 Darse de baja como socio no anula la cuota.** `membership` con `member=false` (`familyAction.ts:349-350`) no toca el concepto `member`: la familia sigue debiendo la cuota.

**B-13 Reinscripción anual tras baja.** La clave de concepto no incluye la inscripción: una segunda inscripción `Annau` del mismo alumno y actividad en la misma temporada reutiliza el concepto `annual` anterior (si tiene pagos y distinto importe → error; si está anulado → se reactiva con el importe nuevo).

**B-14 Baja sin prorrateo ni aviso.** `withdraw` solo anula meses posteriores sin pagos; los cargos anuales y los meses ya pagados posteriores a la baja quedan sin aviso. El alta a mitad de mes cobra el mes completo.

**B-15 `validateRecord` no comprueba el cierre del mes** (`api/validateRecord.ts:12-14`) ni permite «des-validar».

**B-16 Clases extra de monitores pagadas sin validación.** Un monitor puede registrar sesiones `Extraordinària`/`Recuperacion` de cualquier fecha pasada de un mes abierto (incluso otra hora el mismo día con `confirmDuplicate`) que se pagan sin aprobación.

**B-17 `markSession` permite elegir como sustituto a cualquier monitor no archivado** (también inactivos o solo-administradores), y el monitor no ve ese control en la API.

**B-18 Fecha vs hora en el pase de lista.** `sessionHasStarted` compara solo fechas (`familyAction.ts:16`, `RollCall.tsx:19`): se puede pasar lista o añadir pruebas antes de que empiece la clase el mismo día.

**B-19 Borrado de alumno deja historia huérfana** (inscripciones, pagos, asistencias con `studentId` inexistente): los listados la ocultan o muestran «—».

**B-20 `saveRecord` no limpia `substitucioTemporalId` ni `automatica`**: una sesión automática editada manualmente sigue siendo candidata a `reapplyTempSubs` y puede ser reasignada.

**B-21 Ores de actividad no validadas en servidor** (`api/saveActivity.ts`): acepta `ores` ≤ 0 o incoherentes con el horario.

**B-22 Lógica de negocio fija en el cliente**: 350 € pack, 100 € anual, 30 € cuota, 12,50/15 € sugeridos, «Curs 2026/27» en la portada.

**B-23 Inconsistencias menores**: mezcla de aranés/catalán/castellano en textos («Guardar», «Actividades asignadas», «Ajuste», «no se incluyen…»); `plannedSessions` usa `getDay()` (domingo = 0, `lib/format.ts:50-51`) frente a 1..7 en el resto; `entitatAdreca` no se usa; `toMe(m)` sin efecto en `login.ts:30`; `generateReport` mantiene un array `MESOS` no usado; `dies` de actividad limitado a lunes–viernes pero sustituciones admiten 1–7.

### 6.1 Rendimiento
- **P-01** `familyAction` carga **todas las filas de 15 tablas** (incluida `Registres` completa de todas las temporadas, monitores, alumnos, cargos, pagos, asistencia…) en cada llamada (`familyAction.ts:29-45`), incluida cada marca de asistencia, cada búsqueda con debounce y cada refresco automático de 60 s de cada dispositivo con «Passar lista», «Alumnat/Crubaments/Avisi» o «Assisténcia» abiertos. `noticeCount` carga todas las temporadas y todas las pruebas cada 60 s. Crece linealmente con los años.
- **P-02** `syncSessions` consulta todas las claves de la temporada en cada ejecución (≤ 1/min por instancia) y recorre todo el rango día a día por actividad.
- **P-03** Escrituras secuenciales: comprobaciones de liquidación una a una, `reapplyTempSubs` actualiza fila a fila, `saveActivity` lanza una actualización por monitor, `enroll` crea conceptos uno a uno.
- **P-04** Filtrado y agregados (liquidaciones, informes, asistencia) en memoria en lugar de consultas agregadas.

---

## 7. Mejoras recomendadas para la reconstrucción

1. **Identidad de la sesión estable**: separar la identidad de la clase planificada (`actividad + fecha + franja/slot id`) de su hora real; restricción `UNIQUE` en base de datos; editar hora/fecha no debe crear nuevas claves; cambio de horario de una actividad con fecha de efecto («a partir de…») sin regenerar el pasado.
2. **Generación explícita y transaccional**: job programado diario (y botón «regenerar mes») con idempotencia por restricción única y bloqueo; marcar sesiones generadas como «programadas» y permitir «eliminar» (soft delete) sin que reaparezcan; aplicar retroactivamente días no lectivos y desactivaciones en meses abiertos (con aviso).
3. **Modelo de asignación**: relación actividad–monitor con fechas de vigencia y monitor principal explícito (o reparto entre varios); sustituciones (puntuales y temporales) como entidades con trazabilidad.
4. **Base de datos relacional** con claves foráneas, `UNIQUE` en todas las claves de negocio, importes en céntimos enteros en todo el sistema, transacciones para inscripción/pack/pagos, borrado lógico de alumnos.
5. **Liquidaciones**: máquina de estados estricta en servidor (Borrador→Enviada→Revisada→Pagada; reapertura solo desde Revisada, con motivo y auditoría; Pagada inmutable salvo «anular pago» explícito); instantánea siempre presente; validación de sustituciones dentro del flujo; aprobación también de clases extra de monitores.
6. **Autenticación**: eliminar `loginOptions` público (o mostrar solo nombre de pila tras introducir usuario), códigos de activación de un solo uso generados por admin para primer acceso/reseteo, PIN de 6 dígitos o contraseña, rate-limit por IP + usuario con backoff exponencial, cookies `HttpOnly`/`SameSite` en lugar de `localStorage`, expiración por inactividad, purga de sesiones, opcionalmente passkeys para administradores.
7. **IBAN**: cifrado en reposo (clave fuera de la BD), revelado con auditoría (incluido el PDF con IBAN), PDF generados bajo demanda y servidos tras autenticación o con URL firmada de corta duración; plantearse generar remesa SEPA en lugar de PDF con IBANs.
8. **Permisos de datos de menores**: los monitores solo ven alumnos de sus sesiones; la búsqueda para pruebas limitada a nivel/grupo de la actividad; registro de accesos; política de conservación por temporada.
9. **Auditoría inmutable** (append-only, sin «reiniciar»; como mucho filtros de vista).
10. **Rendimiento**: endpoints específicos y paginados (roster de una sesión, lista de alumnos, saldos agregados por SQL), sin snapshot global; refrescos por eventos o con `If-Modified-Since`; agregados de liquidación en SQL; sin límites silenciosos (paginar o avisar).
11. **Reglas configurables**: precios de pack, cuota, tarifas sugeridas, precio esperado por curso y composición del pack como configuración por temporada; texto del curso en portada derivado de la temporada activa.
12. **Cobros**: anular la cuota al dejar de ser socio (si no hay pagos), prorrateo opcional en altas/bajas, aviso de cargos pagados posteriores a la baja, clave de concepto que incluya la inscripción, recibos/justificantes de pago, exportación a remesa bancaria.
13. **Pase de lista**: acceso por sesión (incluido sustituto puntual), apertura desde la hora de inicio (con margen configurable), bloqueo de edición tras N días o tras cierre del mes, modo offline con cola en el móvil.
14. **Cambio de curso**: asistente de nueva temporada (copiar actividades, tarifas, cuota; promoción de nivel del censo; renovación de socios).
15. **i18n**: todos los textos en un catálogo `oc`/`es` (eliminar mezcla de idiomas), validación de los términos araneses.
16. **Importación** con librería mantenida (SheetJS desde CDN oficial o `exceljs`), procesado aislado y límites; mantener la vista previa con resolución de duplicados.
17. **Pruebas automatizadas** de las reglas críticas: generación de sesiones, precios, sustituciones, cierre de liquidación, plan de cargos, saldos y pagos.
