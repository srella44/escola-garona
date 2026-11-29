# Especificación funcional · «Bibliotèques dera Escòla Garona» (app Zite)

Documento extraído del código fuente de la app Zite `apps/bibliot-ques-dera-esc-la-garona` (id `54urhdpcfw`, `accessMode: "external"`) y del esquema de base de datos (`database.json`, `.zite/db.ts`). Es la única referencia para la reconstrucción.

Convenciones:
- Rutas relativas a `apps/bibliot-ques-dera-esc-la-garona/src/` salvo indicación. `archivo:línea` señala la línea exacta.
- Los términos de interfaz en aranés van en «comillas» tal como aparecen en el código.
- Los valores internos de base de datos (inglés) van en `código`.
- No se reproducen datos personales reales; donde el código contiene un nombre real se sustituye por `[PERSONA_FONDO]`.

---

## 1. Propósito, usuarios y roles

### 1.1 Propósito
Catálogo público, préstamo autoservicio y gestión de dos bibliotecas escolares de la Escòla Garona (Val d'Aran):

| Biblioteca | `libraryCode` | Quiosco | Hardware indicado en la UI |
| --- | --- | --- | --- |
| «Bibliotèca de 4au» (aula de 4º B) | `4au` | `/quiosc/4au` | «Raspberry Pi 5» (`components/AdminConsole.tsx:422`) |
| «Bibliotèca generau» | `generau` | `/quiosc/generau` | «Raspberry Pi 3» |

Toda la interfaz está en aranés. El registro de cada biblioteca se mantiene separado (préstamos, devoluciones, valoraciones, normas), pero el catálogo público muestra los fondos de ambas.

### 1.2 Rutas de la SPA (`App.tsx:18-22, 43-47`)
- `/quiosc/4au` y `/quiosc/generau`: quiosco público (sin login). Cualquier otra ruta no-admin se reescribe a `/quiosc/4au`.
- `/admin`: consola protegida. `/consola` es ruta heredada y se reescribe a `/admin`.
- Pantallas del quiosco (estado interno, sin URL propia): `home`, `catalog`, `checkout`, `return`, `status`.

### 1.3 Actores y cómo se identifican

| Actor | Autenticación | Qué puede hacer |
| --- | --- | --- |
| **Quiosco / público** | Ninguna. El «código de quiosco» es la URL (`4au`/`generau`), un enum público. La tabla `Library Kiosks` tiene `Device Token Hash` y `Darrèra connexion`, pero **no se usan en ningún sitio** (la propia UI lo dice: «non i a cap configuracion ne credenciau per dispositiu», `AdminConsole.tsx:421`). | Ver catálogo, devolver libros (sin carnet), y con un código de carnet: identificarse, prestar, prorrogar, consultar estado e historial, valorar. |
| **Lector (patron)** | Escanea su **carnet**: código de barras Code128 con su identificador `EG-NNNNNN`. No tiene cuenta ni contraseña. `getPatron` busca primero por `Library Card Code` y luego por `Unique Identifier`, siempre con `Active = true` (`lib/library.ts:21-25`). | Tipos: `Student` (alumne), `Teacher` (mèstre), `Administrator` (administrador con carnet). |
| **Personal de biblioteca** | Login de Zite por correo (código enviado por email, «Era connexion se hè damb eth còdi de corrèu de Zite», `components/AdminPeople.tsx:33`). Endpoints con `authenticated: true`. Después, `getAdmin(email)` busca una fila activa en `Library Administrators` por email (sin distinguir mayúsculas) (`lib/library.ts:92-99`). Si no hay fila, o el rol es `Profesor`, se deniega. | Según rol y asignaciones (ver 1.4). |
| **Servicios externos** | Claves de integración en el servidor (Firecrawl), endpoints públicos (Google Books, Open Library, A punt) e IA integrada de Zite. | Ver 4.9. |

### 1.4 Roles administrativos y permisos

Rol global (`Library Administrators.Role`). Opciones en BD: `Superadministrator`, `General library manager`. El código también escribe `Administrador`, `Responsable` y `Profesor` (`api/adminSaveAdministrator.ts:10`); Zite acepta cadenas libres en los select.

| Rol global | Efecto |
| --- | --- |
| `Superadministrator` | Todo. Gestión exclusiva de: administradores (`people`), fondos (`funds`), lectores/carnets (`patrons`), matrículas y promoción (`school`), cursos, autorización de préstamo a alumnado en la biblioteca general, identificadores EG, borrado de alumnos. |
| `General library manager` (heredado; en la UI se muestra como «Responsable») | Todos los permisos en las bibliotecas de su `Library Scope` (`lib/library.ts:106`). |
| `Administrador` / `Responsable` | Solo lo que dan sus filas de `Library Administrator Assignments` activas. |
| `Profesor` | No entra en la consola (`lib/library.ts:96`). Solo sirve para crearle un carnet de tipo `Teacher` (`lib/library.ts:51`). |

Asignación por biblioteca (`Library Administrator Assignments`): `Role` ∈ {`Administrador`, `Responsable`}; `Permissions` ⊂ {`Books`, `Copies`, `Locations`, `Loans`, `Settings`, `Themes`, `Patrons`, `Kiosks`, `Funds`}.
- `Responsable` ⇒ permisos fijos `Books, Copies, Locations, Loans` (`lib/library.ts:109`; se fuerzan al guardar, `api/adminSaveAdministrator.ts:34`).
- `Administrador` ⇒ la lista de `Permissions` marcada.

Funciones de autorización (`lib/library.ts:101-127`):
- `canManageLibrary(admin, lib)`: superadmin, o `lib` en `libraryScope`, o hay alguna asignación a `lib`.
- `canManageResource(admin, lib, cap)`: superadmin → sí; GLM con `lib` en scope → sí; si no, mira la asignación a `lib`.
- `canManageAnyResource(admin, cap)`: ¿tiene `cap` en alguna biblioteca? Se usa para recursos globales (títulos, temáticas, ISBN).

Visibilidad de secciones en la consola (solo en el cliente, `AdminConsole.tsx:91-92`): `summary` y `audit` siempre; `quick`/`import` requieren Books y Copies; `people`, `funds`, `patrons` y `school` solo superadmin; el resto, su capacidad. **El cliente trata a cualquier GLM como si tuviera todos los permisos, sin mirar el scope** (`AdminConsole.tsx:91`). El servidor sí aplica el scope.

### 1.5 Carnets
- Identificador permanente `EG-` + número de 6 dígitos con ceros a la izquierda (`EG-000123`). Se reserva insertando una fila en la tabla autonumérica `Library Patron Numbers` y se comprueba que no exista ya como `Unique Identifier` ni como `Library Card Code` (hasta 100 intentos, `lib/library.ts:28-41`).
- `Library Card Code` = el mismo `EG-…` (o un código anterior si ya existía). El PDF exige `^EG-\d{6,}$` y código = identificador (`lib/cardPdf.ts:29`, `lib/patronCodePdf.ts:13`).
- `School Identifier`: identificador escolar externo, que se usa para emparejar importaciones.
- La tabla `Library Card Numbers` existe pero **no se usa**.

---

## 2. Modelo de datos

Notas generales de Zite:
- Todas las relaciones son `linked_record` multivalor, implementadas en SQL como tablas puente (p. ej. `"LibraryCopiesLibraryTitles"`). El código siempre usa el primer elemento (`linkedId`, `lib/library.ts:3`). **En la reconstrucción conviene usar claves foráneas 1:N.**
- Cada tabla tiene `id` UUID y `created_at` implícitos.
- No hay restricciones de unicidad en BD: toda unicidad se comprueba en código (y es vulnerable a condiciones de carrera).
- `Test Record` (checkbox) marca datos de prueba. Se excluyen del catálogo, las métricas, la búsqueda por ISBN, el inventario, los rankings y la lista de matrículas.

### 2.1 Tablas

**Library Catalogs** (biblioteca)
| Campo | Tipo | Notas |
| --- | --- | --- |
| Library Name | texto | «Bibliotèca de 4au», «Bibliotèca generau» |
| Library Code | texto | `4au` \| `generau` (fijo; enlaza con el quiosco) |
| Return Mode | select | `Direct to shelf` \| `Return point` (por defecto: la opción cuyo id es `dftt`) |
| Return Point | texto | texto libre que se muestra al devolver |
| Loan Duration Days | número | por defecto 21 |
| Maximum Active Loans | número | por defecto 3 |
| Maximum Renewals | número | por defecto 1 |
| Renewal Duration Days | número | por defecto 7 |
| Allow Student Loans | checkbox | por defecto false (relevante en `generau`) |
| Active | checkbox | por defecto true |
| inversas | — | Spaces, Locations, Course Permissions, Copies, Loans, Ratings, Kiosks, Administrators, Audit Logs, Funds, Admin Assignments, Inventory Sessions |

**Library Spaces** (espacio físico): Space Name, Library→Catalogs, Active. No hay UI para crearlos: deben venir sembrados.

**Library Locations** (ubicación): Location Name, Library→Catalogs, Space→Spaces, Zone, Shelf («Estantatgèra»), Shelf Level («Bauda/Balda»), Map Reference (todo texto).

**Library Courses** (curso que da permiso de préstamo): Course Name, Course Code (único en código, `api/adminSaveCourse.ts:13`; p. ej. `4au`), Group, Active.

**Library Course Permissions**: Permission Name (`"<curso> · <biblioteca>"`), Library, Course, Can Borrow. Clave lógica (Library, Course).

**Library Themes** (temática/categoría): Theme Name (único sin distinguir mayúsculas, `api/adminSaveTheme.ts:17`), Active. Son globales, no van por biblioteca.

**Library Titles** (obra/edición)
| Campo | Tipo | Valores |
| --- | --- | --- |
| Title | texto | obligatorio |
| Author, Publisher | texto | |
| ISBN | texto | único por forma normalizada (ver 4.8) |
| Synopsis | long text | sinopsis original/recuperada (cualquier idioma) |
| Synopsis Language | select | `Aranés`, `Castelhan`, `Catalan`, `Anglés`, `Aute` |
| Aranese Synopsis | long text | **la que se publica** |
| Synopsis Origin | select | `Manual`, `API bibliografica`, `IA · Originala` |
| Synopsis Source | texto | el código admite `Google Books`, `Open Library`, `Manual`, `Firecrawl Search`, `IA · Originala` (`api/adminSaveTitle.ts:43`) |
| Synopsis Sources | long text | JSON `[{title,url}]` |
| Synopsis Review Status | select | `Verificada`, `Pendent de revision` (null si no hay sinopsis aranesa) |
| Language | texto | código de idioma de la API (p. ej. `spa`) |
| Book Languages | multiselect | `Aranés`, `Catalan`, `Castelhan`, `Francés`, `Anglés`, `D’autes lengües`, `Pendent de verificar`, `Castellan` (+ valores libres desde la UI) |
| Recommended Age | texto | p. ej. «8–10 ans», «a compdar de 12 ans» |
| Recommended Cycles | multiselect | `Educacion Infantila` (3–6), `Cicle Iniciau` (6–8), `Cicle Miei` (8–10), `Cicle Superior` (10–12), `Lectura juvenila` (12+) |
| Recommendation Status | select | BD: `Verificada`, `Estimacion IA`, `Pendent de revision`, `Hònt bibliografica`. El código además escribe `Editorial`, `IA`, `Revisat` (`api/adminSaveTitle.ts:14`) |
| Theme Review Status | select | `Pendent de revision` (por defecto), `Verificada` |
| Cover URL | url | |
| Themes | →Themes multi | |
| Test Record | checkbox | |

**Library Copies** (ejemplar físico)
| Campo | Tipo | Notas |
| --- | --- | --- |
| Copy Code | texto | al crear = ISBN del título, o su título, o «Exemplar» (`api/adminSaveCopies.ts:36`). **No es único.** |
| Barcode | texto | siempre `''` al crear; no hay UI para darle valor. «Non se genère cap etiqueta o còdi de barres entàs libres» |
| Title, Library | → | obligatorios |
| Space, Location | → | ubicación **actual** |
| Usual Space, Usual Location | → | ubicación **habitual** |
| Fund Owner | →Funds | propietario/fondo; obligatorio en la UI para `4au` |
| Copy Status | select | `Available` (por defecto), `On loan`, `Pending reshelving`, `Inactive`, `Lost`, `Damaged` |
| Test Record | checkbox | |

La identidad real de un ejemplar es solo su UUID; en la UI se muestran los 8 primeros caracteres (`ID xxxxxxxx`).

**Library Funds** (fondo/propietario de ejemplares, p. ej. una familia o un docente que presta sus libros a la clase): Fund Name (único por biblioteca sin distinguir mayúsculas), Library, Usual Space, Active. «Eth hons ei ua procedéncia, non ua bibliotèca separada e non da accès administratiu».

**Library Patrons** (lector)
| Campo | Tipo | Notas |
| --- | --- | --- |
| Full Name | texto | |
| Unique Identifier | texto | `EG-NNNNNN` permanente |
| Library Card Code | texto | lo que se escanea; normalmente = Unique Identifier |
| School Identifier | texto | id escolar externo (importaciones) |
| Patron Type | select | `Student`, `Teacher`, `Administrator` |
| Course | →Courses | curso de **permiso** (no el nivel académico) |
| Group | texto | |
| Active | checkbox (true) | carnet válido |
| Can Borrow | checkbox (true) | |
| Library Administrator | →Administrators (1) | vínculo con la cuenta administrativa |
| Test Record | checkbox | |

**Library Academic Enrollments** (matrícula por curso escolar): Enrollment Name (`"<nombre completo> · <AAAA-AAAA>"`, **contiene el nombre**), Academic Year (`AAAA-AAAA`), Level (`1au`…`6au`), Group, Academic Status (`Active`, `Repeating`, `Withdrawn`, `Alumni`, `Transferred`), Patron. Clave lógica (Patron, Academic Year).

**Library Loans** (préstamo)
| Campo | Tipo | Notas |
| --- | --- | --- |
| Loan Reference | texto | `PR-` + 8 hex en mayúsculas (`lib/library.ts:11`) |
| Patron, Copy, Library | → | Patron puede quedar null (anonimizado) |
| Loan Date, Due Date, Return Date | date | fechas locales de Europe/Madrid |
| Loan Status | select | `Active` (por defecto), `Returned`, `Cancelled` (este último nunca lo escribe el código) |
| Origin Kiosk | texto | `4au`/`generau` |
| Renewal Count | número (0) | |
| Course Snapshot, Group Snapshot, Academic Year Snapshot, Level Snapshot | texto | foto académica en el momento del préstamo |
| Test Record | checkbox | heredado del ejemplar |

**Loan Extensions** (prórroga): Extension Reference (`PRR-…`), Loan, Previous Due Date, New Due Date, Extended At (datetime), Origin Kiosk.

**Library Ratings**: Rating Reference (`VAL-…`), Patron, Title, Library, Stars (rating, 1–5), Test Record. Clave lógica (Patron, Title, Library).

**Library Kiosks**: Kiosk Name, Kiosk Code (`4au`/`generau`), Default Library, Active, Device Token Hash (sin uso), Darrèra connexion (sin uso). Solo se leen el nombre y el código.

**Library Administrators**: Email, Role (ver 1.4), Library Scope (→Catalogs multi), Active, Display Name.

**Library Administrator Assignments**: Assignment (`"<email> · <libraryId>"`), Administrator, Library, Role (`Administrador`/`Responsable`), Permissions (multiselect), Active.

**Library Audit Logs**: Audit Entry (`"<acción> · <tipo>"`), Actor Email (email o `Kiosk 4au`/`Kiosk generau`), Action, Affected Type, Affected Record ID, Occurred At (datetime), Library.

**Library Patron Numbers**: Number (autonumber). Secuencia de los carnets EG.
**Library Card Numbers**: Number (autonumber). **Sin uso.**

**Synopsis Research Cache** (una fila por ISBN normalizado, o `TITLE-<uuid>` si no hay ISBN válido)
| Campo | Tipo | Notas |
| --- | --- | --- |
| ISBN | texto | clave (`bulkCreate … matchOn: ['isbn']`) |
| Title, Author | texto | |
| Verified Facts | long text | hechos extraídos + extractos de edad + «Available library themes» |
| Source URLs | long text | JSON `[{title,url,type,description}]` |
| Research Status | select | `Trobat`, `Sense informacion`, `Error tecnic` |
| Last Searched | updated_at | se usa como frescura (30 días) |
| Source Synopsis | long text | sinopsis bibliográfica original |
| AI Generation Requested | checkbox | |
| AI Draft Synopsis | long text **IA** | campo con generación IA de Zite, modelo `zite-mini` (ver 4.9) |
| Classification Draft | long text **IA** | campo con generación IA de Zite, modelo `zite-pro`, salida JSON (ver 4.9) |

**Copy Incidents**: Incident Summary («Libre perdut · <copyCode>» / «Libre deteriorat · …»), Copy, Incident Type (`Lost`/`Damaged`), Incident Date, Notes, Resolved (false), Resolved Date, Recorded By (email), Related Loan, Resolution Notes, Return To Circulation (false).

**Library Copy Incident Events**: Event Summary, Incident, Event Type (`Reported`, `Recovered`, `Repaired`, `Still Out Of Circulation`), Event Date, Notes, Recorded By.

**Inventory Sessions**: Session Name (`"Inventari · <biblioteca> · AAAA-MM-DD"`), Library, Space (opcional), Location (opcional), Status (`Started` por defecto, `Completed`), Started At, Completed At, Started By (email).

**Inventory Scans**: Scan Reference (`INV-…`), Session, Copy, Scanned ISBN (ISBN del título, no lo escaneado), Scanned Code (lo escaneado), Scanned At, Finding (`Located`, `Different Location`, `Pending Review`), Scanned Location (= ubicación de la sesión), Recorded By.

### 2.2 Datos semilla necesarios (no hay UI para crearlos)
- 2 filas `Library Catalogs` con códigos `4au` y `generau`.
- `Library Spaces` por biblioteca.
- `Library Kiosks` (opcional; solo da el nombre del quiosco).
- Al menos un `Superadministrator` activo en `Library Administrators`.
- Recursos estáticos que faltan en la extracción: `/library-logo.png`, `/library-4au-logo.png`, `/cards/carnet_alumnat_CR80.png` y `/cards/carnet_mestres_CR80.png` (plantillas de carnet de 1624×1024 px). En `public/` solo está `library-4au-logo.svg`.

### 2.3 Formatos de identificadores (resumen)
| Entidad | Formato | Fuente |
| --- | --- | --- |
| Carnet | `EG-` + ≥6 dígitos | `lib/library.ts:33` |
| Préstamo | `PR-XXXXXXXX` | `api/checkout.ts:54` |
| Prórroga | `PRR-XXXXXXXX` | `api/renewLoan.ts:23` |
| Valoración | `VAL-XXXXXXXX` | `api/rateBook.ts:21` |
| Escaneo de inventario | `INV-XXXXXXXX` | `api/adminInventory.ts:95` |
| Curso escolar | `AAAA-AAAA` (el 2º año = 1º + 1); empieza en septiembre | `api/adminAcademicRoster.ts:157-158` |
| Clave de caché | ISBN normalizado o `TITLE-<uuid>` | `api/adminRecoverSynopses.ts:70` |

---

## 3. Pantallas y flujos

### 3.1 Quiosco: portada (`App.tsx:112-153`)
- Fondo de montañas SVG, logo según la biblioteca, título «Bibliotèca de 4au» / «Bibliotèca Generau».
- Cuatro botones: «Prèstec», «Retorn», «Catalòg», «Estat». Botón ↻ para «Actualizar eth catalòg».
- Al cargar: `getKioskConfig({kioskCode})`. Si la biblioteca no existe o está inactiva → «Bibliotèca non disponible» con «Tornar a assajar».
- El catálogo se recarga al entrar en «Catalòg», al volver a la portada si tiene más de 5 s y al recuperar el foco o la visibilidad (`App.tsx:61-77`).
- **Sesión sensible**: tras identificar un carnet, 90 s sin interacción (puntero o teclado) devuelven a la portada con el aviso «Era session s’a barrat per inactivitat.» (`App.tsx:79-83`). Pie de página: «Es dades des prèstes se borren deth quiòsc après 90 segontes d’inactivitat.»
- Entrada del lector: campo con `inputMode="none"` (pensado para lector USB tipo teclado + Enter) y botón «Escriuer eth còdi» para teclear (`App.tsx:223-234`).

### 3.2 Quiosco: catálogo (`components/CatalogPage.tsx`, `api/getCatalog.ts`)
Datos (`getCatalog`, público):
- Bibliotecas activas, espacios activos, temáticas activas **y usadas** por algún título, cursos activos.
- **Todos** los títulos con `testRecord=false` (hasta 2000), **incluidos los que no tienen ejemplares**, de las dos bibliotecas.
- Por título: `copies` = ejemplares no de prueba, de bibliotecas activas y con estado ≠ `Inactive`. Estado derivado: `On loan` si hay préstamo activo; si no, `Lost`/`Damaged` si hay incidencia abierta (Lost tiene prioridad); si no, `Available`; si no, el estado guardado (`getCatalog.ts:102`).
- `synopsis` pública = `Aranese Synopsis`, o `Synopsis` si `Synopsis Language = Aranés`, o vacío (`getCatalog.ts:92`). **No se mira `Synopsis Review Status`.**
- `readCount` = número de préstamos `Active`+`Returned`; `averageRating`/`ratingCount` agregados **de todas las bibliotecas**; `isNew` = los 8 títulos de `created_at` más reciente; `addedAt`.
- `catalogTruncated` = true si alguna consulta llegó al límite de 2000.

UI:
- Buscador «Cerca per títol, autor o ISBN»: busca subcadena (sin distinguir mayúsculas) en título, autor, ISBN, editorial, sinopsis y temáticas.
- Pestañas: «Toti es libres» (alfabético con locale `oc`), «Nauetats» (**solo ordena por fecha de alta, no filtra**), «Disponibles» (≥1 ejemplar `Available`).
- Panel «Filtres» con contador: «Milhor avaloradi» (ordena: primero los que tienen valoraciones, luego media desc, número desc y título), «Categoria» (temática), «Lengua» (Book Languages), «Cicle». Botón «Netejar filtres».
- Rejilla de 2–5 columnas; carga de 12 en 12 con «Veir-ne mès». Recuento «N títols».
- Tarjeta: portada o marcador «Escòla Garona», título, autor, estado («Disponible» / «Prestat» / «Non disponible») y estrellas si hay valoraciones.
- Ficha modal: portada, título, autor, disponibilidad, valoración «x.x/5 · N valoracions», «Sinòpsi» (o «Sinòpsi en aranés pendent de completar.»), «Edat recomanada», «Cicles recomanadi», «Lengua», «Categoria», y la lista de ubicaciones únicas (biblioteca · espacio · ubicación · zona · «Estantatgèra X» · «Balda Y»).

### 3.3 Quiosco: préstamo (`App.tsx:167-190`)
1. «Identifica-te damb eth carnet» → `lookupPatron`. Devuelve un nombre público reducido («Nombre I.», `lib/library.ts:133-136`), el tipo, los préstamos activos **de esta biblioteca** y los préstamos vencidos **de todas las bibliotecas**.
2. Si hay vencidos: bloque «Prèst vençut» con cada título, fecha prevista y días de retraso, y «Non pòs manlevar cap libre nau enquia regularizar toti es prèstes vençudi…». No se ofrece el préstamo.
3. Si no: el usuario introduce el ISBN → «Cercar exemplars disponibles» (`getIsbnCopies` purpose `checkout`). Si hay exactamente 1 ejemplar se selecciona solo; si hay varios se elige el físico (portada, ubicación, biblioteca, fondo).
4. «Prestar aguest exemplar» → `checkout`. Confirmación «Prèstec enregistrat!» con título, autor y «Deu tornar-lo abans deth <fecha>». Opciones «Prestar un aute libre» y «Càmbia de carnet».

### 3.4 Quiosco: devolución (`App.tsx:192-205`)
1. **No pide carnet.** ISBN → «Cercar prèstes actius» (`getIsbnCopies` purpose `return`) → elegir el ejemplar → «Enregistrar eth retorn» (`returnCopy`).
2. Resultado según el estado nuevo:
   - `Lost`/`Damaged`/`Inactive`: «Retorn enregistrat; exemplar dehòra de circulacion.»
   - `Pending reshelving`: «Deisha-lo en: <Return Point>».
   - `Available`: «Deisha-lo en: biblioteca · espacio · zona · Estantatgèra · Balda».
3. Valoración opcional: «Qué t’a semblat aguest libre?». Escanear carnet + 1–5 estrellas → `rateBook`. «Sautar» para omitir.
- Desde «Estat» se puede saltar a «Retorn» con el ISBN precargado y búsqueda automática.

### 3.5 Quiosco: estado (`App.tsx:207-217`, `api/getStatus.ts`)
- Carnet → `getStatus`: «Adiu, <nombre>»; «Prèstes actius» (de esta biblioteca) con fecha de préstamo y vencimiento, «N dies de retard» o «N dies restants», y los botones «Prorrogar» (deshabilitado si vencido) y «Tornar».
- «Istòria personau»: hasta 50 préstamos no activos de esta biblioteca, con «Retornat eth …» o «Vençut eth …».
- **No exige `Can Borrow`** (a diferencia de `lookupPatron`).

### 3.6 Consola `/admin`: estructura (`components/AdminConsole.tsx`)
- Login «Consòla dera bibliotèca» → «Iniciar session» (Zite). Sin permiso: «Accès non autorizat» con el error y «Gésser deth compte».
- **Cierre automático de sesión tras 90 s sin actividad** (`AdminConsole.tsx:78-82`).
- Al cargar como superadmin se ejecutan solos, una vez por montaje, `adminEnsureAdministratorPatrons` y `adminEnsurePatronIdentifiers` (`AdminConsole.tsx:66-77`).
- Barra lateral con secciones: «Resum», «Ahíger libre», «Importar un lòt», «Títols», «Exemplars», «Hons e propietaris», «Administradors e responsables», «Tematiques», «Usatgèrs», «Alumnat e cors», «Inventari», «Ubicacions», «Prèstes», «Quiòsques», «Configuracion», «Auditoria».
- Casi todo se alimenta de **una única llamada** `adminData` que trae tablas completas (ver 6.3).

### 3.7 «Resum»
Tarjetas: Títols, Exemplars, Disponibles, Prestadi, Vençudi, «Pendent de tornar a plaçar». Tabla por biblioteca. Lista de ejemplares `Pending reshelving` con el botón «Plaçat» (`adminSetReshelved` → `Available`, requiere `Copies`).

### 3.8 «Ahíger libre» (catalogación rápida, `components/QuickCatalog.tsx`)
Tres pasos:
1. Escanear el ISBN (lector USB o «Escanejar damb era camera», con `BarcodeDetector` EAN-13/EAN-8/UPC-A/Code128 y 2 lecturas iguales seguidas, `components/BarcodeScanner.tsx`) → `lookupIsbn`.
2. Revisar la ficha: título, autor, editorial, portada, idiomas, edad, ciclos, procedencia de la recomendación, sinopsis aranesa y borradores IA.
3. Fondo y ubicación habituales (biblioteca, fondo, espacio y ubicación habituales; opción de una ubicación física actual distinta) y cantidad de 1 a 100.

Al guardar:
- Si la sinopsis aranesa es nueva, primero se pasa por A punt; si propone cambios se muestran y no se guarda hasta aplicarlos o descartarlos.
- Se crea o reutiliza el título (por ISBN o por título+autor) y se completan la sinopsis y la sinopsis aranesa vacías.
- `adminSaveCopies`.
- Si faltan edad o ciclos y el estado no es Verificada/Editorial/Revisat, se lanza la clasificación automática (`adminRecoverSynopses` con `classificationsOnly`+`agesOnly`, hasta 6 reintentos cada 1,2 s).

Otros comportamientos:
- «Darrèra alta» permite deshacer (`adminUndoCopies`).
- La selección de fondo y ubicación se guarda en `localStorage` con la clave `library.quickCatalog.selection`.
- El fondo por defecto está fijado en el código con el nombre de una persona real: `funds.find(f => f.name === '[PERSONA_FONDO]')` (`QuickCatalog.tsx:49`; también es el placeholder de `FundsManager.tsx:23`). **No reproducir.**

### 3.9 «Importar un lòt» (`components/BatchImport.tsx`)
- Archivo XLSX/CSV (SheetJS), primera hoja.
- Cabeceras reconocidas (normalizadas):
  - isbn
  - títol/titulo/title/nom
  - autor/author
  - editorial/publisher
  - sinopsi/sinopsis/resum/summary/description
  - lenga/idioma/language
  - edats/edad/age/recommendedage
  - quantitat/cantidad/quantity/exemplars/copies
  - tematiques/tematicas/themes/categories (separadas por `;` `,` `|`)
- Reglas:
  - Se descartan las filas sin título; máximo 100 ejemplares por fila.
  - Se detectan duplicados contra el catálogo y dentro del archivo.
  - En `4au` el fondo es obligatorio.
  - Proceso secuencial: crear título si no existe → `adminSaveCopies`. Si una fila falla se detiene e informa de cuántos ejemplares se crearon.

### 3.10 «Títols» (`AdminConsole.tsx:148-277`)
Formulario:
- Título*, Autor, ISBN (con «Cercar»).
- Editorial, Portada, «Lengua deth libre» (chips + «Ahíger ua lengua naua»).
- «Edat recomanada», «Cicles recomanadi», «Sinòpsi en aranés», «Categoria» (temáticas).
- Ejemplares del título, con «Ahíger exemplar» y «Gestionar».
- «Donades tecniques»: idioma API, fuente, procedencia de la edad (Pendent de revision, Editorial, Hònt bibliografica, IA, Revisat, Verificada, Estimacion IA), URL de portada, sinopsis original, origen y lengua de la sinopsis, casillas «Confirmi era revision manuaument» y temáticas verificadas, estado de investigación, fuentes consultadas, hechos encontrados.

Acciones:
- «Completar sinòpsi en aranés» (`adminRecoverSynopses` con `forceRetry`, hasta 6 sondeos `finalizeAi`).
- Borrador IA editable con botón para copiarlo a la sinopsis aranesa.
- Propuesta de edad/ciclos/temáticas «non verificada».
- Corrección A punt antes de guardar (`checkAraneseSynopsis`).
- Eliminar título con diálogo (`adminDeleteTitle`, borra en cascada).
- La búsqueda automática del ISBN al teclear (debounce 320 ms) **nunca se dispara** por un bug (ver 6.1).
- Debajo, «SynopsisBulkRecovery»: tareas masivas «sinòpsis», «classificacion» y «edats», título a título (`limit: 1`) con cursor `afterId`, cancelables, con reintento de errores y hasta 6 rondas de finalización IA.

### 3.11 «Exemplars»
- Alta: cantidad de 1 a 100, título, biblioteca, «Propietari / hons» (obligatorio en 4au), espacio y ubicación habituales, espacio y ubicación actuales.
- Edición: sin cantidad. **No se puede cambiar de biblioteca, ni editar un ejemplar prestado, ni cambiar su estado** (`api/adminSaveCopy.ts:23-24`).
- Lista filtrable por texto (título/ISBN) y biblioteca.
- No se pueden borrar ejemplares, salvo con «deshacer alta reciente» o borrando el título.

### 3.12 «Hons e propietaris» (solo superadmin)
CRUD de fondos (nombre, biblioteca, espacio habitual, activo; no se borran) con métricas por fondo: Exemplars, Disponibles, Prestadi y «Prèstes vençudi».

### 3.13 «Administradors e responsables» (solo superadmin, `components/AdminPeople.tsx`)
- Formulario: nombre, correo de la cuenta Zite, rol (Superadministrator / Administrador / Responsable / Profesor), «Accès actiu» y, para Administrador o Responsable, lista de asignaciones (biblioteca + rol + permisos).
- Al guardar se crea o vincula el carnet del administrador (ver 4.12).
- «Desactivar non des.hè cap registre»: hay un botón para restaurar el acceso. No se borran cuentas.

### 3.14 «Tematiques»
Crear, renombrar y activar/desactivar (sin borrado). Requiere `Themes` en alguna biblioteca.

### 3.15 «Usatgèrs» (carnets, solo superadmin)
- Alta y edición: nombre y apellidos, identificador (solo lectura, «S’assignarà automàticament»), tipo Alumne/Mèstre, curso (obligatorio si es alumno), grupo, «Carnet actiu», «Pòt manlevar libres». Los administradores no se editan aquí.
- Importación CSV (`components/PatronImport.tsx`):
  - Se mapean las columnas nombre, id escolar, tipo, curso y grupo.
  - Tipo por defecto y curso por defecto.
  - Lotes de 100 a `adminImportPatrons`.
- Lista filtrable por texto, tipo y grupo. Selección múltiple: «Seleccionar vista» / «Seleccionar eth grop».
- «Imprimir carnets (N)», «Imprimir còdis de carnet», «Imprimir carnet» por fila.
- Eliminar alumno con diálogo (`adminDeleteStudent`).

### 3.16 Impresión de carnets (`components/LibraryPrintPreview.tsx`, `lib/cardPdf.ts`, `lib/patronCodePdf.ts`)
- PDF generado en el cliente con `pdf-lib`. Plantilla PNG distinta para alumnado y para personal (Teacher/Administrator).
- Se imprime el nombre (centrado, en 1–2 líneas) y el Code128 del identificador EG con el texto debajo.
- Modos:
  - «Carnet individuau · CR80»: página de 85,6×53,98 mm.
  - Múltiple: A4 con 10 carnets por página.
  - «Còdis»: solo etiquetas de código en A4, ancho 30–100 mm, alto 18–60 mm (por defecto 55×30), margen 8 mm y separación 6 mm.
- Vista previa en un iframe con «Imprimir» y «Descargar».

### 3.17 «Alumnat e cors» (solo superadmin, `components/SchoolOrganization.tsx`, `api/adminAcademicRoster.ts`)
- **«Alumnat e grops»**:
  - Lista de matrículas filtrable por curso escolar, estado y texto, con recuentos por «curso · nivel grupo».
  - Los alumnos sin matrícula del curso actual aparecen como filas «legacy» derivadas de su `Course`/`Group` («Donades anteriores, pendent de confirmar…»).
  - «Ahíger matricula» / editar (alumno, curso escolar, nivel, grupo, estado).
  - «Exportar CSV»: `Identificador;Cors escolar;Nivèu;Grop;Estat`.
  - «Importar matricules CSV»: una línea por alumno con `identificador;cors escolar;nivèu;grop;estat` (separadores `;`, tab o `,`). El identificador es el **EG** (`uniqueIdentifier`), no el id escolar.
- **«Promocion de cors»**:
  1. Elegir el curso de origen. Se cargan las matrículas Active/Repeating con nivel válido.
  2. Para cada alumno se edita el nivel siguiente, el grupo y el estado.
  3. «Previsualizar cambiaments» y después «Confirmar promocion» con diálogo.
  - Reglas en 4.11.

### 3.18 «Inventari» (`components/InventoryManagement.tsx`, `api/adminInventory.ts`), requiere `Copies`
- **«Inventari fisic»**:
  - Elegir biblioteca, espacio y ubicación (opcionales) → «Començar inventari».
  - Escanear un ISBN o código → `resolveCode`. Si hay varios ejemplares se elige «sonque eth que veses fisicament».
  - `recordScan` registra la lectura. «Barrar session» la cierra.
  - Tarjetas: Esperadi, Comprovadi, En prèstec, Pendenti de comprovar, Non localizadi, «Ubicacion incorrecta», «Incidéncies dubèrtes».
  - Listas de pendientes y de comprobados. «Exportar CSV» con `;`.
  - Se reanuda la última sesión `Started`.
- **«Incidéncies des exemplars»**: alta (ejemplar, tipo, fecha, préstamo activo relacionado, notas, confirmación), historial filtrable (todas / abiertas / resueltas) con eventos, y resolución con notas, «tornar a circulacion» y acción Recovered/Repaired/Still Out Of Circulation (con confirmación).

### 3.19 «Ubicacions»
Crear y editar ubicaciones (biblioteca, espacio, nombre, zona, estantería, balda, referencia de mapa). No se borran.

### 3.20 «Prèstes» (`components/LoanManagement.tsx`, `api/adminLoanConsole.ts`, `api/adminManageLoanHistory.ts`)
Filtros comunes: curso escolar («Toti es corsi» o `AAAA-AAAA`, a partir de los años con préstamos más el actual) y biblioteca (en el registro).

Pestañas:
- **«Persones»**:
  - Alumnat: grupo y búsqueda; tarjetas con préstamos, títulos distintos y activos.
  - Mèstres: incluye `Administrator`.
  - El detalle muestra el historial completo paginado de 50 en 50. En alumnado con año: préstamos del año más los activos.
  - Requiere `Patrons` en todas las bibliotecas seleccionadas.
- **«Libres»**: ranking por préstamos del año (luego por título) con totales, ejemplares y activos; detalle con el historial.
- **«Registre»**:
  - Lista paginada con estado (Toti / Actius / Tornadi / Vençudi), tipo de persona, búsqueda (persona + título + autor + ISBN) y selección múltiple → eliminar seleccionados (máx. 100).
  - «Exportar CSV» de lo filtrado. Columnas: ID, Referéncia, Pròva, Persona («Dades anonimizades» si es null), Tipe, Grop, Libre, Autor, ISBN, Exemplar, Bibliotèca, Prèstec, Retorn previst, Retorn real, Estat.
  - Mantenimiento:
    1. «Verificar istoriau» (preview).
    2. «Exportar còpia de seguretat CSV»: todo el registro autorizado, en páginas de 200, archivo `copia-seguretat-istoriau-prestecs.csv`.
    3. «Vuedar istoriau de prèstes»: diálogo 1, que exige haber descargado la copia (**control solo en el cliente**), y diálogo 2, escribir «ELIMINAR» y marcar la segunda confirmación.
- Sin permiso `Patrons` los nombres y tipos de persona se sustituyen por vacío.

### 3.21 «Quiòsques» y «Configuracion»
- **Quiòsques**: solo lectura. Nombre, hardware, biblioteca, enlace público y estado (= biblioteca activa).
- **Configuracion** por biblioteca (requiere `Settings`):
  - «Dies de prèstec» (1–365), «Limit de libres» (1–20), «Prorrògues maximes» (0–10), «Dies per prorròga» (1–365).
  - «Modalitat de retorn» («Punt de retorn» / «Dirèctament ena prestatgèra») y «Punt de retorn».
  - En `generau` y solo para superadmin: «Autorizar prèstes d’alumnes ena bibliotèca generau».
  - Si está activo: «Permisi per cors», una casilla «Pòt prestar» por curso, y alta de cursos (solo superadmin).

### 3.22 «Auditoria»
Últimas 100 entradas (todas para superadmin; las de sus bibliotecas para los demás) con etiquetas traducidas.

---

## 4. Reglas de negocio exactas

### 4.1 Validación del quiosco
- `getPublicKiosk(code)`: solo `4au`/`generau` **y** que exista un `Library Catalogs` activo con ese `Library Code` (`lib/library.ts:14-19`). No consulta `Library Kiosks`.
- Todas las operaciones de quiosco se limitan a la biblioteca de ese código:
  - préstamo: `checkout.ts:23`
  - devolución: «Torna aguest libre en sòn quiòsc de bibliotèca», `returnCopy.ts:23`
  - prórroga: «Ges-te ath quiòsc dera bibliotèca que a prestat eth libre», `renewLoan.ts:16`
  - valoración: `rateBook.ts:14`
  - estado: `getStatus.ts:15`

### 4.2 Préstamo (`api/checkout.ts`)
Orden de comprobaciones:
1. Quiosco válido (l.11-12).
2. Carnet: `Active=true` (en `getPatron`) y `Can Borrow=true` (l.13-14). Error: «Carnet inactiu o non autorizat entà prèstes.»
3. **Bloqueo por vencidos en cualquier biblioteca**: hay algún préstamo `Active`, no de prueba, con `dueDate < hoy (Europe/Madrid)` (l.15-16; consulta en `lib/library.ts:138-158`). El mensaje lista los títulos.
4. El ejemplar existe (l.17-18) y **no tiene incidencias abiertas** (l.19-20).
5. `Copy Status = Available` (l.21). Los ejemplares `Pending reshelving` no se prestan hasta que se marcan «Plaçat».
6. El ejemplar es de la biblioteca del quiosco y esta está activa (l.22-25).
7. **El ISBN escaneado coincide** con el del título, normalizado (mayúsculas, solo `[0-9X]`), y no está vacío (l.26-29). ⇒ **Los títulos sin ISBN nunca se pueden prestar ni devolver en el quiosco.**
8. Permiso por perfil (l.30-39):
   - `Teacher` o `Administrator` → permitido.
   - `Student` en la biblioteca `4au` con curso activo de `Course Code = '4au'` → permitido.
   - `Student` en una biblioteca con `Allow Student Loans` y curso activo → permitido **solo si** existe un `Library Course Permissions` (biblioteca, curso, `Can Borrow=true`). Esta regla **sobrescribe** la anterior si se activara `Allow Student Loans` en `4au`.
   - Si no: «Eth tòn cors o perfil non a permís entà prestar ena bibliotèca assignada.»
9. Los préstamos activos del lector se cuentan **en todas las bibliotecas** (límite de lectura 500, l.40). Si ya hay uno activo de ese ejemplar → error. Si `nº activos ≥ max(1, Maximum Active Loans de ESTA biblioteca)` → «As arribat ath limit de N libres prestadi.» (l.41-43).
10. Foto académica (l.44-48, 56-57): curso escolar = `AAAA-(AAAA+1)` con inicio en septiembre (l.69-73). Se usa la matrícula de ese año solo si hay **exactamente una** `Active`/`Repeating`.
    - `courseSnapshot` = nivel de la matrícula ∨ nombre del curso ∨ código del curso.
    - `levelSnapshot` = nivel ∨ código del curso.
    - `groupSnapshot` = grupo de la matrícula ∨ grupo del lector.
    - `academicYearSnapshot` = año de la matrícula ∨ año calculado.
11. Vencimiento = hoy + `max(1, Loan Duration Days)` días naturales (l.49). No tiene en cuenta festivos ni fines de semana.
12. Escritura: ejemplar → `On loan`; se crea el préstamo; si la creación falla se revierte el ejemplar a `Available` (l.50-63). Auditoría `Loan created` con actor `Kiosk <code>`.
13. Respuesta: título, autor, vencimiento y número de activos.

### 4.3 Prórroga (`api/renewLoan.ts`)
- Requiere un carnet `Active`. **No comprueba `Can Borrow`** ni si tiene otros préstamos vencidos.
- El préstamo debe ser del lector, estar `Active` y ser de la biblioteca del quiosco (l.15-16).
- `Renewal Count < Maximum Renewals` (l.19).
- No vencido: `dueDate ≥ hoy`; el mismo día del vencimiento aún se puede prorrogar (l.20).
- Nueva fecha = **fecha de vencimiento anterior** + `max(1, Renewal Duration Days)` (l.21). `Renewal Count + 1`, se crea un `Loan Extensions` y se audita `Loan renewed`.
- No existen reservas, así que nada impide prorrogar.

### 4.4 Devolución (`api/returnCopy.ts`)
- **Sin carnet.** Ejemplar con `Copy Status = On loan` (l.14) y ISBN escaneado = ISBN del título (l.16-18). Se toma el primer préstamo `Active` del ejemplar (límite 2, l.19-21) y el ejemplar debe ser de la biblioteca del quiosco (l.22-23).
- Estado nuevo del ejemplar (l.28-33):
  1. si hay incidencias abiertas → `Lost` (si alguna es Lost) o `Damaged`;
  2. si no, si hay **alguna** incidencia resuelta con `Return To Circulation = false` → `Inactive`;
  3. si no, si `Return Mode = Return point` → `Pending reshelving`;
  4. si no → `Available`.
- El préstamo pasa a `Returned` con `returnDate = hoy`; si falla se revierte el ejemplar a `On loan`. Auditoría `Copy returned`.
- Respuesta: modo y punto de devolución, y biblioteca/espacio/zona/estantería/balda del ejemplar (ubicación **actual**, no la habitual).

### 4.5 Valoraciones (`api/rateBook.ts`)
- Requisitos: carnet `Active`, préstamo del lector en estado `Returned` y de la biblioteca del quiosco (l.14). No hay límite de tiempo.
- Upsert por (lector, título, biblioteca): una valoración por persona, título y biblioteca; si se repite, se sobrescriben las estrellas (l.19-21). 1–5, entero. `testRecord` heredado del ejemplar.
- La respuesta da la media y el recuento **de esa biblioteca**; el catálogo muestra la media **global** del título (`getCatalog.ts:47-53`).

### 4.6 Búsqueda de ejemplares por ISBN en el quiosco (`api/getIsbnCopies.ts`)
- El ISBN normalizado debe tener formato ISBN-10 (`\d{9}[\dX]`) o 13 dígitos. **No se valida el dígito de control.**
- Para préstamo devuelve ejemplares `Available` sin incidencias abiertas; para devolución, ejemplares `On loan` con la fecha de vencimiento del préstamo activo. Solo de la biblioteca del quiosco, sin pruebas, máximo 100.

### 4.7 Separación por biblioteca
- Préstamos, prórrogas, devoluciones y valoraciones van ligados a una biblioteca y solo se gestionan desde su quiosco.
- Excepciones:
  - el **bloqueo por vencidos** y el **contador de préstamos activos** son globales;
  - el catálogo público muestra las dos bibliotecas;
  - la media de valoraciones del catálogo es global;
  - títulos y temáticas son globales.
- En la consola, `adminData` filtra bibliotecas, ejemplares, espacios, ubicaciones, fondos, permisos, auditoría y préstamos por `canManageLibrary`/`canManageResource`.
  - Títulos: los que tienen algún ejemplar visible; el superadmin los ve todos (`adminData.ts:113, 129`). ⇒ **Un título sin ejemplares es invisible para los no-superadmin.**
  - Lectores para no-superadmin: solo los que tienen ≥1 préstamo y **todos** sus préstamos en bibliotecas donde el admin tiene `Loans` **y** `Patrons` (`adminData.ts:115-122`).
- Editar un título exige `Books` en todas las bibliotecas donde tiene ejemplares (`adminSaveTitle.ts:26-29`). Borrarlo exige `Books`+`Copies`+`Loans` en todas ellas y `Books` donde haya valoraciones (`adminDeleteTitle.ts:22-28`).

### 4.8 ISBN
- Normalización en todas partes: `toUpperCase().replace(/[^0-9X]/g,'')`.
- Validación con dígito de control (ISBN-13 con pesos 1/3, módulo 10; ISBN-10 con pesos 10..1 y X=10, módulo 11) en `lookupIsbn.ts:94-98`, `adminSaveTitle.ts:77-81` y `adminRecoverSynopses.ts:369-373`. En el cliente de «Títols» la validación está rota (ver 6.1).
- **Unicidad**: no puede haber dos títulos con el mismo ISBN normalizado (`adminSaveTitle.ts:35-39`). Error: «Ja i a un títol damb aguest ISBN. Pòs ahíger un aute exemplar des d’Exemplars.» Ediciones distintas son títulos distintos.
- Si el ISBN no cambia se conserva el formato original; si cambia se guarda normalizado (`adminSaveTitle.ts:34`).
- Se permiten títulos sin ISBN; la deduplicación por título+autor solo existe en el cliente.

### 4.9 Investigación bibliográfica, IA y servicios externos

**Cadena de `lookupIsbn`** (requiere `Books` en alguna biblioteca):
1. **Si el ISBN ya existe en el catálogo**: devuelve los datos guardados con `source: 'Already in catalog'` y no los modifica.
   - Si faltan edad o ciclos, busca fuentes de edad en Firecrawl.
   - Encola borradores IA (`queueBookDrafts`) si hay texto de origen o hechos.
2. **Si es nuevo**, ejecuta `researchBook(isbn)` (`lib/researchBook.ts`):
   1. **Google Books** `volumes?q=isbn:` con timeout de 5 s; acepta un volumen cuyo identificador coincida con el ISBN (`lib/bookMetadata.ts:37-52`).
   2. Búsqueda por `intitle`/`inauthor` solo si se conocen título y autor (no ocurre en `lookupIsbn`, que pasa título vacío).
   3. Si no hay sinopsis: **Open Library** `/isbn/<isbn>.json`, `/api/books?bibkeys=…&jscmd=data` y la obra vinculada (`bookMetadata.ts:73-111`).
   4. Si aún no hay sinopsis: **Firecrawl** (`lib/webBookSearch.ts:28-74`):
      - Caché de 30 días por ISBN, salvo `retry` o `Error tecnic`.
      - `POST https://api.firecrawl.dev/v2/search` con la consulta «ISBN "título" autor editorial book publisher» (8 resultados).
      - Solo se aceptan dominios de una lista blanca de editoriales y librerías, con https, y resultados que coinciden por ISBN o por título+autor (`webBookSearch.ts:121-152`).
      - Si hay menos de 2 señales de trama, se hace scraping de la página oficial de la editorial (`/v2/scrape`) y se extrae la sección «sinopsis/descripción/argumento».
      - Se considera suficiente con ≥2 señales y ≥140 caracteres.
      - Los «hechos verificados» se construyen con **expresiones regulares fijadas para dos libros concretos** (un libro de ajedrez y una novela juvenil de fantasía) (`webBookSearch.ts:153-178`). Para cualquier otro libro solo producen cabecera y referencias (ver 6.2).
3. Fuentes de edad: siempre otra búsqueda Firecrawl «… edad recomendada edad lectora …», más una búsqueda `site:<dominio oficial>` si la editorial está en el mapa (`webBookSearch.ts:13-26, 179-195`). Se ordenan por fiabilidad (editorial > librería > catálogo) y se quedan 8.
4. `queueBookDrafts` (`lib/synopsisDrafts.ts:4-37`):
   - Hace upsert en `Synopsis Research Cache` con `sourceSynopsis`, `verifiedFacts`, `sourceUrLs` y `aiGenerationRequested=true`.
   - Si la entrada cambió o hay `force`, **vacía** `aiDraftSynopsis` y `classificationDraft` para provocar que Zite los regenere.
5. Respuesta al cliente para títulos nuevos: `synopsis: ''` (la sinopsis bibliográfica de origen **no** se devuelve; queda solo en la caché), `synopsisDraft` = borrador IA si es válido, sugerencias de clasificación, diagnósticos de cada servicio y fuentes.

**Generación IA** (campos IA de Zite en `Synopsis Research Cache`; se ejecutan al crear o actualizar, se omiten si ya tienen valor o se editaron a mano):
- `AI Draft Synopsis` (modelo `zite-mini`). Instrucciones, resumidas:
  - sinopsis **original en aranés** según la norma del IEA, de 60–100 palabras, sin spoilers;
  - usar SOLO los hechos de `Verified Facts` y `Source Synopsis`, e ignorar la lista de temáticas;
  - si no hay información suficiente, devolver exactamente `INSUFFICIENT_VERIFIED_INFORMATION`.
- `Classification Draft` (modelo `zite-pro`):
  - JSON `{"ageRange","cycles","status","themes","rationale","themeRationale"}`;
  - `status` = «Estimada» solo con evidencia; si no, «Pendent de revision» con la edad vacía;
  - ciclos con las 5 etiquetas exactas; temáticas solo de la lista disponible.
- **Datos enviados a la IA**: ISBN, título, autor, hechos (extractos de webs públicas y la lista de temáticas) y la sinopsis de origen. **No se envían datos personales.**

**Validación del borrador** (`synopsisDrafts.ts:48-55`, `adminRecoverSynopses.ts:18-21`):
- 60–100 palabras;
- ≥3 palabras marcadoras distintas del aranés (eth, era, es, damb, enta…);
- palabras marcadoras del castellano ≤ max(2, 6 % de los tokens);
- ≠ `INSUFFICIENT_VERIFIED_INFORMATION`.

**`adminRecoverSynopses`** (paginado de 1 en 1, cursor `afterId`, orden por `t.id`):
- **Candidatos**:
  - Modo sinopsis: título sin sinopsis aranesa (ni sinopsis con lengua Aranés).
  - Modo `classificationsOnly`: falta edad/ciclos con estado ∉ {Verificada, Editorial, Revisat}, **o** temáticas no verificadas.
  - Modo `agesOnly`: solo lo primero.
  - Para no-superadmin, todos los ejemplares del título deben estar en bibliotecas donde tenga `Books` (`l.281-294`).
- Caché «Sense informacion» o «Error tecnic» de menos de 30 días ⇒ no se repite la búsqueda, salvo `retryErrors`/`forceRetry`/`finalizeAi`.
- **Sinopsis**: si el borrador es válido se pasa por el corrector **A punt** (`POST https://apunt.app/api/v1/corregir`, `{text}`, 10 s; si responde 410 queda desactivado en memoria) y, si sigue siendo válido y el título aún no tiene sinopsis aranesa, **se guarda directamente en `Aranese Synopsis`** con `Synopsis Origin = IA · Originala` y `Synopsis Review Status = Pendent de revision` (l.200-221). ⇒ **Se publica en el catálogo sin revisión humana**, aunque la UI de «Títols» diga «Non se publicarà enquia que lo copies…» (`AdminConsole.tsx:266`).
- **Edad/ciclos** (`l.117-195`):
  1. Edad oficial: regex «edad recomendada / a partir de / desde …N(-M) años» sobre las fuentes del dominio oficial de la editorial → `Editorial`.
  2. Si no, edad bibliográfica sobre otras fuentes → `Hònt bibliografica`.
  3. Si no, la propuesta IA con status «Estimada» → `IA`.
  - Solo se rellenan **campos vacíos** y nunca si el estado es Verificada/Editorial/Revisat.
  - Correspondencia edad → ciclos: rangos [3,6) Infantil, [6,8) Iniciau, [8,10) Miei, [10,12) Superior, [12,18] juvenil. Un rango abierto («a partir de», «+», o ≥12) llega hasta 18; sin máximo explícito se toma mínimo+2 (`l.251-261, 341-352`).
- **Temáticas propuestas por la IA**: solo se guardan si el título no tiene ninguna y `Theme Review Status ≠ Verificada`, y quedan en «Pendent de revision».
- No escribe auditoría.

**`checkAraneseSynopsis`**: envía a A punt el texto de la sinopsis (máx. 5000 caracteres) antes de guardar y devuelve la corrección y los problemas. Si A punt no responde, se permite guardar con un aviso.

**Estados de revisión al guardar un título** (`adminSaveTitle.ts:40-63`):
- `Synopsis Source`/`Origin`: si la sinopsis cambió, el valor recibido (si está en la lista permitida) o `Manual`; si no cambió, se conserva.
- `Synopsis Review Status`: null si no hay sinopsis aranesa; `Verificada` si se marca «Confirmi era revision»; `Pendent de revision` si la sinopsis aranesa cambió sin confirmar; si no, se conserva.
- `Recommendation Status`: el valor recibido; si no viene y cambió la edad o los ciclos → `Revisat`; si no, se conserva; si es nuevo y tiene edad/ciclos → `Pendent de revision`.
  - En la UI, editar la edad o los ciclos pone «Revisat» automáticamente (`AdminConsole.tsx:243-244`).
- `Theme Review Status`: el valor recibido; si no viene y las temáticas no cambiaron, se conserva; si hay temáticas → `Verificada`; si no → `Pendent de revision`.
  - ⇒ La importación por lotes marca como «Verificada» las temáticas que trae el archivo.

**Servicios externos y datos que reciben**

| Servicio | Datos enviados | Archivo |
| --- | --- | --- |
| Google Books | ISBN; título/autor/editorial (búsqueda alternativa) | `lib/bookMetadata.ts:38,57` |
| Open Library | ISBN; título/autor | `lib/bookMetadata.ts:75-88,143-148` |
| Firecrawl (de pago, token de integración) | consultas con ISBN, título, autor y editorial; URLs a raspar | `lib/webBookSearch.ts:77-106` |
| IA de Zite (`zite-mini`, `zite-pro`) | campos de la caché (sin datos personales) | `database.json`, campos IA |
| A punt (apunt.app) | texto de la sinopsis | `api/checkAraneseSynopsis.ts:14`, `api/adminRecoverSynopses.ts:358` |

### 4.10 Inventario (`api/adminInventory.ts`)
- Requiere `Copies` en la biblioteca de la sesión. Acciones: `options` (50 últimas sesiones), `start`, `resolveCode`, `recordScan`, `summary`, `complete`.
- **`resolveCode`**: dentro de la biblioteca de la sesión, busca ejemplares cuyo `barcode` o `copyCode` sea igual (sin distinguir mayúsculas), **o** cuyo ISBN normalizado coincida (solo si lo escaneado tiene formato ISBN). Máximo 100 (l.54-75). Como `copyCode` suele ser el ISBN, en la práctica se busca por ISBN.
- **`recordScan`** (l.80-98): el ejemplar debe ser de la biblioteca, no de prueba, y lo escaneado debe coincidir con su barcode/copyCode o con su ISBN.
  - Hallazgo: `Pending Review` si el ejemplar tiene préstamo activo; si no, `Different Location` si la sesión tiene ubicación y la ubicación **actual** del ejemplar es otra (o, sin ubicación, si el espacio es otro); si no, `Located`.
  - **No modifica el ejemplar** (ni estado ni ubicación). Se pueden registrar varias lecturas del mismo ejemplar (se crean filas duplicadas).
- **Resumen** (l.104-141), alcance = biblioteca + espacio/ubicación de la sesión, ejemplares no de prueba con estado ≠ `Inactive` (incluye `Lost`/`Damaged`):
  - `expected`: ejemplares en el alcance.
  - `checked`: escaneados.
  - `pending = expected − checked`.
  - `onLoan`: con préstamo activo.
  - `notLocated`: ni escaneados ni prestados.
  - `wrongLocation`: con lectura `Different Location`.
  - `incidents`: incidencias abiertas de los esperados.
  - Listas de faltantes y escaneados de hasta 2000 cada una.
- `complete` ⇒ `Completed` (después ya no se pueden registrar lecturas). «Es mancances non s’an marcat coma perdudes»: el inventario **nunca** marca un ejemplar como perdido.

### 4.11 Matrículas, promoción y fotos académicas (`api/adminAcademicRoster.ts`), solo superadmin
- **`save`**:
  - Una matrícula por (alumno, curso escolar); si hay duplicadas da error.
  - `Alumni` solo con nivel `6au`.
  - Bloqueo optimista: el `enrollmentId` debe coincidir con la matrícula existente.
- **`import`**:
  - Hasta 1000 líneas; el identificador es el EG; no admite duplicados (alumno, año); `Alumni` solo en 6au.
  - Upsert. Lee como máximo 2000 alumnos y 2000 matrículas.
- **`previewPromotion` / `applyPromotion`** (`l.72-95, 122-150`):
  - El curso destino debe ser el origen + 1. Cada fila del origen debe estar `Active`/`Repeating`.
  - Transiciones válidas:
    - `Active` ⇒ nivel + 1;
    - `Repeating` ⇒ mismo nivel;
    - `Withdrawn`/`Transferred` ⇒ mismo nivel;
    - `Alumni` ⇒ solo desde `6au`.
  - Error si algún alumno (no Alumni) ya tiene matrícula en el curso destino.
  - Aplicar exige `confirmed: true`:
    1. Crea matrículas del curso siguiente para los no-Alumni (en lotes de 100).
    2. Marca la matrícula de origen como `Alumni` o **`Transferred`** (esta última para todos los demás, incluidos promocionados y repetidores; ver 6.1).
    3. **Retira el curso de permiso `4au`** del lector (`course = null`) si su nivel nuevo ≠ `4au` o pasa a Alumni ⇒ pierde el derecho a prestar en la biblioteca de 4au. Nunca concede permisos nuevos («Es permisi non s’amplien»).
    4. Audita `Academic promotion applied`.
- Las fotos académicas de cada préstamo (4.2, punto 10) conservan el nivel, grupo y curso históricos aunque cambie la matrícula. La consola de préstamos muestra «nivel grupo» a partir de la foto, con respaldo en el curso y grupo actuales (`adminLoanConsole.ts:59`).

### 4.12 Administradores ↔ carnets (`lib/library.ts:43-79`, `api/adminSaveAdministrator.ts`)
- Solo el superadmin. Email en minúsculas.
- No se puede degradar ni desactivar al último superadmin activo; no se puede crear un superadmin inactivo.
- Administrador/Responsable necesitan ≥1 asignación, sin bibliotecas repetidas y solo bibliotecas activas.
- `Library Scope` = bibliotecas asignadas. Las asignaciones que dejan de estar se desactivan (no se borran).
- `ensureAdministratorPatron`: nombre = Display Name (o el nombre del usuario Zite).
  1. Si ya hay un carnet vinculado, se actualiza: `active=true`, `canBorrow=true`, tipo `Teacher` si es Profesor y `Administrator` en otro caso.
  2. Si no, y existe **exactamente un** carnet con el mismo nombre completo, se vincula y convierte (ver 6.1).
  3. Si no, se crea con un EG nuevo.

### 4.13 Lectores
- **`adminSavePatron`**: solo superadmin. Tipo `Student`/`Teacher` (no se pueden editar los `Administrator`). Un alumno necesita curso. El identificador EG se asigna al crear y es permanente. `libraryCardCode` = EG al crear.
- **`adminImportPatrons`**: solo superadmin, ≤100 filas por llamada.
  - Se empareja por `School Identifier` y, si no, por `Unique Identifier` = id escolar.
  - Se omiten administradores, ids repetidos en el archivo y cursos no encontrados (por nombre o código activo).
  - Las actualizaciones no tocan el EG; las altas reciben EG, `active` y `canBorrow`.
- **`adminDeleteStudent`**: solo superadmin y solo alumnos sin préstamos activos.
  - Pone `patron=null` en todos sus préstamos (se conservan las fotos académicas), borra sus valoraciones y borra el lector.
  - **No borra sus matrículas**, cuyo `Enrollment Name` contiene su nombre completo (ver 5.3).
- **`adminEnsurePatronIdentifiers`**: asigna un EG a los lectores que no lo tienen; se ejecuta solo al abrir la consola un superadmin.

### 4.14 Ejemplares, fondos y ubicaciones
- **`adminSaveCopies`**: requiere `Copies`; de 1 a 100 ejemplares; biblioteca activa.
  - El espacio, la ubicación, el fondo y los habituales deben pertenecer a la biblioteca; la ubicación debe pertenecer al espacio indicado; el fondo debe estar activo.
  - Crea `Available`; auditoría por ejemplar.
- **`adminSaveCopy`**: solo edición (el alta por esta vía es inalcanzable, `adminSaveCopy.ts:30`). Prohibido si `On loan` o si cambia de biblioteca. Un fondo inactivo solo se permite si ya era el suyo.
- **`adminUndoCopies`**: hasta 100 ids creados por el mismo actor (según auditoría), todos `Available`, sin ningún préstamo histórico y con `Copies`. Borra.
- **`adminSaveFund`**: solo superadmin, aunque existe la capacidad `Funds`. Nombre único por biblioteca.
- **`adminSaveLocation`**: requiere `Locations`; el espacio debe ser de la biblioteca.
- **`adminSetReshelved`**: `Pending reshelving` → `Available`; requiere `Copies`.

### 4.15 Incidencias (`api/adminCopyIncidents.ts`), requiere `Copies` en la biblioteca del ejemplar
- **Alta**: tipo `Lost`/`Damaged`; fecha `AAAA-MM-DD` válida (por defecto hoy en Madrid); préstamo relacionado opcional, que debe estar activo para ese ejemplar.
  - Si **no** hay préstamo activo, el ejemplar pasa a `Lost` (si alguna incidencia abierta es Lost) o `Damaged`. Si lo hay, sigue `On loan` y el préstamo no se cierra («Es prèstes actius non se barraràn ne s’atribuirà era responsabilitat automaticamente»).
  - Crea el evento `Reported` y audita.
- **Resolución** (solo de incidencias abiertas; una resuelta es **inmutable**):
  - `Still Out Of Circulation`: añade un evento y la incidencia **sigue abierta**.
  - `Recovered`/`Repaired`: añade un evento, `resolved=true`, `resolvedDate=hoy`, `resolutionNotes`, `returnToCirculation`. Estado del ejemplar: `On loan` si hay préstamo activo; si no, `Lost`/`Damaged` si quedan otras abiertas; si no, `Available` (si se vuelve a circulación) o `Inactive`.
- Un ejemplar con incidencia abierta no se ofrece para préstamo ni se presta (4.2, 4.6). Al devolverlo hereda el estado de la incidencia (4.4).
- **No existe ninguna vía para reactivar un ejemplar `Inactive`.**

### 4.16 Historial de préstamos: borrado (`api/adminManageLoanHistory.ts`)
- Permiso `Loans`. Acciones `preview`, `deleteSelected` (≤100 ids) y `clearAll` (todas las bibliotecas autorizadas).
- **Preflight** (solo para préstamos activos): ejemplar ligado y existente, de la misma biblioteca, en estado `On loan`, sin incidencias abiertas y siendo el único préstamo activo de ese ejemplar. Si hay cualquier problema no se borra nada.
- `clearAll` exige `confirmationText === 'ELIMINAR'`, `confirmedAgain === true` y `expectedCount` igual al recuento actual.
- Borrado uno a uno: si el préstamo estaba activo, el ejemplar pasa a `Available`; se borran sus prórrogas y el préstamo, con compensación si falla; se detiene en el primer error.
- **No se audita** y deja colgando `Copy Incidents.Related Loan`.

### 4.17 Borrado de título (`api/adminDeleteTitle.ts`)
Borra en cascada prórrogas → valoraciones → préstamos → ejemplares → título, y audita. **No borra** incidencias, eventos de incidencia ni lecturas de inventario de esos ejemplares (quedan huérfanos), ni la caché de investigación.

### 4.18 Auditoría
Acciones auditadas: altas y cambios de título, ejemplar (alta, edición, deshacer, recolocar), préstamo, prórroga, devolución, valoración, normas de biblioteca, curso, permiso de curso, ubicación, temática, fondo, lector (alta, edición, importación), administrador, borrado de alumno o título, incidencias, inventario (inicio, lectura, cierre) y matrículas (guardar, importar, promoción).

No se auditan: el borrado del historial de préstamos, `adminRecoverSynopses` (escrituras de la IA), `adminEnsure*` ni `lookupIsbn`.

---

## 5. Seguridad y privacidad

### 5.1 Mecanismos
- Consola: sesión Zite (email + código) y lista blanca en `Library Administrators`. Autorización en el servidor por endpoint (ver la tabla de 1.4). El servidor es la fuente de verdad; la visibilidad de secciones en el cliente es solo cosmética.
- Quiosco: **sin autenticación de dispositivo ni de usuario**. El «secreto» del lector es el número de carnet, que es secuencial y aparece impreso en el carnet.
- Las consultas SQL usan parámetros. Las interpolaciones existentes son de valores validados con zod (`LIMIT ${input.limit}`, `'${input.personType}'`, `adminLoanConsole.ts:173-216`) o de constantes.
- `dangerouslySetInnerHTML` solo con un SVG constante (`components/EFVALaserSignature.tsx:10`).
- `localStorage` solo guarda ids de la última selección de fondo y ubicación (no son datos personales).

### 5.2 Público vs protegido

| Endpoint | Auth | Expone |
| --- | --- | --- |
| `getKioskConfig`, `getCatalog`, `getIsbnCopies` | público | catálogo, ubicaciones, fondos (nombres de propietarios), fechas de vencimiento de ejemplares prestados |
| `lookupPatron`, `getStatus` | público + nº de carnet | nombre + inicial del apellido, tipo, préstamos activos, vencidos e **historial de lectura** (50) |
| `checkout`, `renewLoan`, `rateBook` | público + nº de carnet | acciones en nombre del lector |
| `returnCopy` | público (sin carnet) | devolver cualquier ejemplar prestado conociendo el ISBN y el id del ejemplar |
| todos los `admin*`, `lookupIsbn`, `checkAraneseSynopsis` | `authenticated: true` + `getAdmin` | según el rol |

### 5.3 Debilidades detectadas
1. **Enumeración de carnets y fuga del historial de lectura de menores**: los identificadores `EG-000001…` son secuenciales y `getStatus`/`lookupPatron` son públicos y sin límite de peticiones. Cualquiera en Internet que conozca la URL de la app puede recorrer los números y obtener nombre + inicial, tipo de lector, libros prestados e historial (`api/getStatus.ts`, `api/lookupPatron.ts`, `lib/library.ts:28-41`).
2. **Operaciones remotas suplantando a un lector**: `checkout`/`renewLoan`/`rateBook` aceptan cualquier número de carnet desde cualquier origen. `returnCopy` ni siquiera pide carnet: cualquiera puede marcar como devueltos libros que siguen fuera, y `getIsbnCopies` le da los `copyId` necesarios. No hay vínculo con el dispositivo físico, aunque existe `Device Token Hash` sin implementar.
3. **DoS / coste**: `getCatalog` (público) lanza 11 consultas sobre tablas completas en cada llamada y el cliente lo refresca con mucha frecuencia. Sin rate limiting.
4. **Publicación de IA sin revisión**: `adminRecoverSynopses` escribe en `Aranese Synopsis`, que se publica de inmediato porque `getCatalog` no filtra por `Synopsis Review Status` (`adminRecoverSynopses.ts:210-216`, `getCatalog.ts:92`).
5. **Fuga de nombres tras borrar un alumno**: `Library Academic Enrollments.Enrollment Name` = «Nombre completo · año» no se borra (`adminDeleteStudent.ts`). Tampoco se borran las incidencias ni las notas que lo mencionen. Las fotos de grupo (nivel + grupo + año) en préstamos «anonimizados» permiten reidentificar en grupos pequeños.
6. **Toma de control de carnet por homonimia**: `ensureAdministratorPatron` vincula y convierte a `Administrator`/`Teacher` el único carnet con el mismo nombre completo, aunque sea de un alumno (`lib/library.ts:62-71`).
7. **Un administrador desactivado conserva el carnet activo**: guardar un admin (incluso inactivo) fuerza `active=true, canBorrow=true` en su carnet (`lib/library.ts:55-58`, llamado desde `adminSaveAdministrator.ts:39`).
8. Copia de seguridad previa al vaciado del historial exigida **solo en el cliente** (`LoanManagement.tsx:194`). El servidor no la comprueba y el borrado no se audita.
9. **Inyección de fórmulas en CSV**: `csvCell` no neutraliza valores que empiezan por `=`, `+`, `-` o `@` (títulos y autores procedentes de APIs externas) (`LoanManagement.tsx:238`, `InventoryManagement.tsx:79`, `SchoolOrganization.tsx:63`).
10. Dependencia `xlsx@^0.18.5` (SheetJS en npm) con vulnerabilidades conocidas (prototype pollution, ReDoS) al parsear archivos subidos (`package.json:93`).
11. `coverUrl` acepta `http://` y cualquier dominio (contenido mixto y rastreo desde el quiosco) (`AdminConsole.tsx:28`).
12. Cualquier cuenta Zite puede iniciar sesión (la app es `external`); la protección depende solo de la tabla de administradores. Los correos de los administradores se ven en `adminData`.
13. Sin retención automática: los préstamos y el historial de menores se guardan indefinidamente salvo borrado manual.
14. Lo positivo:
    - los datos enviados a terceros (Google Books, Open Library, Firecrawl, IA de Zite, A punt) son solo bibliográficos, sin datos personales;
    - en la auditoría de quiosco el actor es el quiosco, no el lector;
    - en pantalla solo se muestra «Nombre I.».

---

## 6. Bugs, riesgos, deuda y rendimiento

### 6.1 Bugs concretos

| # | Ubicación | Problema | Escenario de fallo |
| --- | --- | --- | --- |
| B1 | `components/AdminConsole.tsx:475-476` | La regex está doblemente escapada (`/^\\d{13}$/`): `validIsbn` siempre devuelve false | La búsqueda automática del ISBN al teclear en «Títols» nunca se dispara (l.226-232); solo funciona el botón «Cercar» |
| B2 | `api/returnCopy.ts:29-33` | Cualquier incidencia **histórica** resuelta sin volver a circulación deja el ejemplar `Inactive` en todas las devoluciones posteriores | Incidencia 1 resuelta «no circula» → Inactive; incidencia 2 resuelta «circula» → Available; se presta y se devuelve → vuelve a `Inactive` sin motivo |
| B3 | `api/checkout.ts:35-39` | Con `allowStudentLoans` activo, la regla de permisos por curso sobrescribe la regla de 4au | Si se marca `Allow Student Loans` en `4au` sin filas de permiso, el alumnado de 4au deja de poder prestar |
| B4 | `api/checkout.ts:40-43` | El límite es el de la biblioteca actual, pero cuenta préstamos de todas las bibliotecas | Un docente con 3 préstamos en generau no puede prestar en 4au aunque 4au permita 3 |
| B5 | `api/adminAcademicRoster.ts:84` | Al promocionar, la matrícula de origen de todo no-Alumni queda en `Transferred` («Traslladat») | Los informes muestran a todo el alumnado promocionado o repetidor como trasladado de centro el curso anterior |
| B6 | `api/adminData.ts:40,117-122` | Préstamos `findAll` con límite 2000, sin orden y sin `hasMore` | Con más de 2000 préstamos en la historia, los admins no-superadmin pierden lectores de forma arbitraria; `BookCopiesOverview` y el selector de préstamo activo de incidencias muestran datos incompletos |
| B7 | `api/adminData.ts:38-40` (todas las tablas, límite 2000) | Truncado silencioso | Con más de 2000 títulos, ejemplares o lectores la consola oculta registros sin avisar |
| B8 | `api/checkout.ts:17-60` | Sin transacción ni bloqueo entre «leer Available» y «marcar On loan» | Dos quioscos (o dos peticiones) prestan el mismo ejemplar a la vez → dos préstamos activos; después la devolución y el borrado fallan en el preflight |
| B9 | `api/rateBook.ts:19-21`, `adminSaveTitle.ts:35-39`, `adminSaveTheme.ts:17` | Comprobaciones de unicidad sin restricción en BD | Duplicados de valoración, ISBN o temática en peticiones concurrentes |
| B10 | Select en BD vs código | `Recommendation Status` acepta `Editorial`, `IA`, `Revisat`, y `Role` acepta `Administrador`, `Responsable`, `Profesor`, que no están en las opciones | Valores fuera del catálogo y filtros o etiquetas inconsistentes; `recommendationLabel` mapea cualquier desconocido a «revision pendenta» |
| B11 | `api/adminSaveCopy.ts:6,30-33` | La rama de alta es inalcanzable (`id` es obligatorio y `!current` lanza error); el texto de auditoría «Copy created» es código muerto | — |
| B12 | `api/adminDeleteTitle.ts`, `api/adminManageLoanHistory.ts` | Borrados en cascada incompletos | Incidencias, eventos y lecturas de inventario huérfanos; `Related Loan` colgando |
| B13 | `lib/library.ts:62-71` | Homonimia (ver 5.3, punto 6) | El carnet de un alumno se convierte en el de un administrador |
| B14 | `lib/library.ts:55-58` | Reactivación del carnet de un admin desactivado | Una persona que ya no está en el centro sigue pudiendo prestar |
| B15 | `api/lookupIsbn.ts:52-58`, `lib/synopsisDrafts.ts:18-33` | En un título existente cada búsqueda de ISBN vuelve a llamar a Firecrawl y, si cambian los extractos de edad, vacía los borradores para que la IA los regenere | Coste de Firecrawl e IA en cada consulta repetida |
| B16 | `lib/webBookSearch.ts:153-178`, `112-114` | Los «verified facts» se basan en regex de dos libros concretos (y un filtro con el nombre de una autora concreta) | Para casi todos los libros la web no aporta hechos de trama y `sufficient` depende de señales genéricas; resultados poco fiables |
| B17 | `components/CatalogPage.tsx:36,52` | «Nauetats» no filtra, solo ordena | El usuario espera ver las novedades y ve todo el catálogo |
| B18 | `api/getIsbnCopies.ts:14`, `api/checkout.ts:29` | Sin ISBN no hay préstamo ni devolución en el quiosco | Libros antiguos o sin ISBN solo se pueden gestionar… de ninguna manera (no hay préstamo manual en la consola) |
| B19 | `components/AdminConsole.tsx:91` | El cliente da todos los permisos a cualquier GLM | Se muestran secciones que el servidor luego rechaza |
| B20 | `components/AdminConsole.tsx:479` | `statusLabel` muestra `Lost` y `Damaged` como «Inactiu» | Información errónea en la lista de ejemplares |
| B21 | `api/adminImportPatrons.ts:34-35` | Emparejamiento por `Unique Identifier = schoolIdentifier` | Un id escolar con forma `EG-…` actualizaría el lector equivocado |
| B22 | Zona horaria (`lib/library.ts:142,153`, `adminData.ts:60`) | `dueDate AT TIME ZONE 'Europe/Madrid'` sobre columnas `date` (cuyo tipo real en PG se desconoce) | Posible desfase de un día en el cálculo de vencidos según cómo almacene Zite las fechas |
| B23 | `api/adminRecoverSynopses.ts:135-145` | El modo `agesOnly` guarda «Editorial» y el mensaje dice «verificada» | Se presenta como verificada una edad sin revisión docente |
| B24 | Inactividad de la consola de 90 s (`AdminConsole.tsx:80`) | Cierre de sesión agresivo, incluso a mitad de una importación o del inventario (la actividad se mide solo con puntero o teclado) | Se pierde el formulario o la sesión durante procesos largos |

### 6.2 Deuda técnica
- Funciones duplicadas en varios archivos: `validIsbn`, `publisherDomain`/`officialPublisherDomain`, `parseRecommendation`, `inferThemeIds`/`suggestSchoolThemes`, `localDate`, `schoolYear`.
- Mezcla de lógica de negocio en el cliente: deduplicación por título+autor, encadenado de guardados en QuickCatalog y BatchImport sin transacción (un fallo a medias deja títulos sin ejemplares).
- Las relaciones multivalor de Zite se usan como 1:1 (`linkedId` toma el primer elemento).
- Tablas y campos sin uso: `Library Card Numbers`, `Device Token Hash`, `Darrèra connexion`, `Barcode`, `Loan Status = Cancelled`.
- Nombre de persona fijado en el código como fondo por defecto (`QuickCatalog.tsx:49`, `FundsManager.tsx:23`).
- `package.json` con decenas de dependencias sin uso (Stripe, Tiptap, Google Maps, dnd-kit…).
- Sin tests.

### 6.3 Rendimiento

| Endpoint | Problema |
| --- | --- |
| `getCatalog` (público) | 4 `findAll` de tablas completas + 5 agregados SQL sobre todos los préstamos y valoraciones en cada llamada; sin caché; se llama en cada cambio de pantalla o foco tras 5 s |
| `adminData` | 15 `findAll` de hasta 2000 filas + 2 CTE de métricas en **cada refresco** tras cualquier guardado. Filtro O(lectores × préstamos) (`l.115-122`) y O(ejemplares × títulos) (`l.133`) |
| `lookupPatron` (`l.20-24`), `getStatus` (`l.17-27`) | N+1: 2 `findOne` por préstamo (hasta 200 préstamos ⇒ 400 consultas) |
| `adminLoanConsole` | La CTE `base` recorre **todos** los préstamos de las bibliotecas con 10 joins y `DISTINCT ON` antes de filtrar; búsquedas `LIKE '%x%'`; dos consultas (recuento + página) por vista |
| `adminCopyIncidents` (list) | Carga bibliotecas, ejemplares, títulos, incidencias, eventos y préstamos activos completos (2000 cada uno) |
| `getAdmin` | Lee todos los administradores en cada petición protegida |
| `adminRecoverSynopses`, `SynopsisBulkRecovery` | Un título por llamada HTTP, más sondeos de 1,2 s; con cientos de títulos son miles de llamadas y de consultas a Firecrawl |
| `adminManageLoanHistory clearAll` | Borrado secuencial fila a fila con preflight por préstamo ⇒ timeouts con miles de registros |
| `adminEnsurePatronIdentifiers` / `adminEnsureAdministratorPatrons` | Recorren toda la tabla de lectores en cada apertura de la consola por un superadmin |
| Varios `regexp_replace(upper(isbn))` en `WHERE` | Impiden usar índices (búsqueda por ISBN = escaneo completo) |
| Límites silenciosos | 2000 (adminData, incidencias, inventario, roster, que lanza error si se supera), 500 (activos en checkout), 200 (getStatus), 100 (auditoría, getIsbnCopies) |

---

## 7. Mejoras recomendadas para la reconstrucción

**Seguridad del quiosco**
1. Registrar cada dispositivo (token secreto con hash en BD, `last_seen`) y exigir el token en todos los endpoints de quiosco. Rotación y revocación desde la consola. Restringir por red del centro si es posible.
2. Carnets con un **código no adivinable** (p. ej. EG visible + sufijo aleatorio o de control en el código de barras) y límite de peticiones por dispositivo y carnet. No devolver el historial sin el dispositivo autenticado.
3. Devolución: o se exige el quiosco autenticado, o un ejemplar con etiqueta individual.

**Modelo de datos**

4. Base relacional propia con FKs 1:N, `UNIQUE` (isbn_normalizado, course_code, (patron, title, library) en valoraciones, (patron, academic_year) en matrículas, (library, fund_name)), índice sobre `isbn_norm` e índice parcial «un préstamo activo por ejemplar» (`UNIQUE (copy_id) WHERE status='Active'`), que elimina B8.
5. Transacciones para préstamo, devolución, promoción y borrados en cascada.
6. **Código individual por ejemplar** (secuencia por biblioteca, p. ej. `4AU-000123`) con etiqueta Code128 imprimible. Permitiría títulos sin ISBN, inventario exacto y devolución sin ambigüedad.
7. Separar claramente el «curso de permiso» de la matrícula académica: los permisos de préstamo se derivan de la matrícula activa (nivel/grupo) con reglas por biblioteca, en lugar de `Course` manual + borrado al promocionar.
8. Enums cerrados y coherentes:
   - `recommendation_status` ∈ {pendent, ia, bibliografica, editorial, revisat};
   - `review_status` ∈ {pendent, verificada};
   - roles ∈ {superadmin, admin, responsable, profesor}.
   Eliminar `General library manager`.

**Reglas de negocio**

9. Aclarar con el centro y parametrizar:
   - límite de préstamos (¿por biblioteca o global?);
   - bloqueo por vencidos (global, como ahora);
   - calendario lectivo para los vencimientos;
   - plazo para valorar;
   - prórroga bloqueada si hay otros vencidos.
10. Arreglar B2: el estado se calcula solo con incidencias abiertas y una decisión explícita «retirar ejemplar», con acción para reactivar ejemplares `Inactive`.
11. Promoción: dejar el origen como `Completed`/`Promoted` en lugar de `Transferred` (B5).
12. Préstamo y devolución manuales desde la consola (incidencias, libros sin ISBN, caídas del quiosco).

**IA y textos**

13. Nunca publicar texto IA sin revisión: el catálogo solo muestra `Aranese Synopsis` con `review_status = verificada`, o una bandera explícita «publicada». La IA solo rellena borradores.
14. Sustituir los «verified facts» basados en regex por libro por un extractor genérico. Guardar las fuentes y respetar la caché para no repetir búsquedas de pago. Una cola en segundo plano (job) para la investigación masiva en lugar de sondeos 1 a 1 desde el navegador.
15. Mantener la revisión con A punt y la norma del IEA. Los textos de interfaz, en un archivo de traducciones aranés/castellano.

**Privacidad**

16. Borrado real del alumno: matrículas (o al menos el nombre en ellas), notas de incidencias y valoraciones. Política de retención (p. ej. anonimizar préstamos de más de N cursos). Auditar todos los borrados. Copia de seguridad obligatoria comprobada en el servidor (exportación firmada o registrada) antes de `clearAll`.
17. Exportaciones CSV con neutralización de fórmulas. Sustituir `xlsx` 0.18 por la versión oficial de SheetJS (CDN) o por `exceljs`, o parsear solo CSV.

**Rendimiento**

18. Endpoints paginados y filtrados en el servidor para cada sección de la consola (no un `adminData` monolítico). Catálogo público precalculado o con caché (ETag o materialización) e invalidación al prestar, devolver o editar.
19. Eliminar N+1 (joins) y los `LIKE '%..%'` sin índice (usar `pg_trgm` o búsqueda full-text). Avisar de truncados en lugar de truncar en silencio.

**UX**

20. Inactividad de la consola configurable (p. ej. 10–15 min) o detección de procesos en curso. Kiosco: mantener los 90 s.
21. Corregir B1, B17 y B20. Corregir el control de permisos del cliente (B19) derivándolo del servidor (`effectivePermissions` por biblioteca).
22. Quitar nombres reales del código; los valores por defecto (fondo preferido) deben ser configuración por biblioteca.
23. Sembrar por migración las bibliotecas, espacios y quioscos, e incluir los recursos gráficos (logos y plantillas CR80) en el repositorio del nuevo proyecto.
