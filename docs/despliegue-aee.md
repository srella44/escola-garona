# Despliegue · AEE

La AEE se publica en **Cloudflare Pages** (interfaz `apps/aee/dist` + API `apps/aee/functions/api/`) con una base **D1** propia (`aee`, ADR 0005). Todo cabe en el plan gratuito. Este documento es un borrador: la fase 7 de `docs/plan-aee.md` lo completa con los ids reales (que no van al repositorio).

## Piezas
- **Proyecto de Pages** con raíz `apps/aee` (`wrangler.toml` ahí). Build: `npm run build -w @garona/aee`; salida `dist`.
- **D1 `aee`**: enlace `AEE`; migraciones en `migrations/aee/` (`migrations_dir = "../../migrations/aee"`).
- **Secretos** (`npx wrangler pages secret put <NOMBRE>` o panel › Settings › Variables › *Encrypt*):
  - `IBAN_CLAU`: 32 bytes en base64 (`openssl rand -base64 32`). Clave AES-GCM de los IBAN. **Guardar una copia fuera de Cloudflare**: sin ella los IBAN cifrados no se recuperan.
  - `PIN_PEBRE`: secreto que se mezcla con PIN y códigos antes de PBKDF2. Cambiarlo invalida todos los PIN (habría que generar códigos nuevos).
  - `IP_CLAU`: secreto del HMAC de las IP en `intents_ip`.
  - `ARRENCADA_CLAU` (**temporal**): solo mientras se crean las primeras cuentas de administración (ver «Primeras cuentas de administración»). Sin él, la ruta de arranque no existe (404). Se borra justo después.
- Variable opcional `ORIGENS`: orígenes extra aceptados en peticiones que cambian datos (además del propio).

## Estado de producción (2026-11-29)
- **D1 `aee`** creada en Europa occidental (id en `apps/aee/wrangler.toml`), migraciones 0001–0002 aplicadas (la 0003, `documents`, pendiente: aplicarla antes de publicar «Calendari escolar»).
- **Proyecto de Pages `aee-escolagarona`** conectado a GitHub (como Tutoria): cada `push` a la rama de producción publica. Raíz `apps/aee`, build `cd ../.. && npm ci && npm run build -w @garona/aee`, salida `dist`, `NODE_VERSION=22`, enlace D1 `AEE`. Rama de producción provisional: `claude/escola-garona-workspace-wzcvfw` (pasar a `main` cuando exista).
- **Secretos** `IBAN_CLAU`, `PIN_PEBRE`, `IP_CLAU` generados aleatoriamente y guardados solo en Cloudflare (nadie los ha visto). Si se pierde `IBAN_CLAU`, los IBAN se vuelven a introducir.
- **Publicado y comprobado** en `https://aee-escolagarona.pages.dev` (página, API, sesión, CSRF, PIN).
- **Dominio** `aee.escolagarona.com` añadido en Pages; falta el CNAME en GoDaddy: `aee` → `aee-escolagarona.pages.dev`.
- `wrangler pages deploy` (subida directa) no funciona desde las sesiones de Claude (el proxy reescribe la cabecera de autorización del token de subida); por eso se usa la integración con GitHub.
- El token de API de Cloudflare guardado en el entorno de Claude caduca el 2026-12-29.

- **2026-11-30:** migración 0003 aplicada; datos de Zite cargados (sin sesiones: eran pruebas); 25 días no lectivos del calendario 2026/27; temporada 2026-10-05 → 2027-06-04; `aee.generar_des_de = 2026-12-01`; códigos de activación de los dos administradores emitidos con la ruta de arranque y secreto `ARRENCADA_CLAU` **ya borrado** (la ruta responde 404).

## Funciones nuevas (2026-11-30): qué hacer en producción
1. **Migración `0004_preparacio_temporada.sql`** (tabla del plan de «Nau cors»), antes de publicar este código: `npx wrangler d1 migrations apply aee --remote` (desde `apps/aee`). Solo crea una tabla y un trigger; no toca datos.
2. Opcional: identidad en los documentos de pago (por defecto «AEE Escòla Garona», sin NIF): `npx wrangler d1 execute aee --remote --command "INSERT INTO parametres (clau, valor) VALUES ('aee.entitat_nif', '<NIF>') ON CONFLICT (clau) DO UPDATE SET valor = excluded.valor"` (igual con `aee.entitat_nom`).
3. Dependencias nuevas de la interfaz (se instalan con `npm ci` en el build de Pages): `pdf-lib` (PDF de pago, cargado al pedirlo) y `read-excel-file` (importación xlsx, cargado en esa hoja). Ninguna corre en el servidor.
4. Rutas nuevas (todas de administración): `POST /api/admin/alumnes/:id`, `POST /api/admin/inscripcions/:id/editar`, `POST /api/admin/monitors/:id/iban/copiat`, `POST /api/admin/liquidacions/ibans`, `POST /api/admin/importacio/previsualitzar`, `POST /api/admin/importacio`, `GET /api/admin/exportar/{assistencia,sessions,activitats,monitors,liquidacions,registre}.csv`, `GET|POST /api/admin/nau-cors`, `POST /api/admin/nau-cors/:id`, `POST /api/admin/nau-cors/:id/activar`. `GET /api/admin/assistencia` acepta `desde`/`fins`/`activitat` (y sigue aceptando `mes`). `POST /api/admin/temporades` y `/temporades/:id/activar` pasan por «Nau cors» (preparar con plan; activar aplica el plan).
5. **Cambio de curso** (antes por API): «Mès › Nau cors». Preparar la temporada (fechas después de la activa), revisar precios, subir su calendario y marcar sus días no lectivos («Calendari escolar» con la temporada nueva elegida), elegir actividades y monitores y «Activar» cuando acabe la temporada en curso. Antes de activar, copia de seguridad (`wrangler d1 export`). Tras activar, revisar «Data d’inici d’usatge dera app» si estaba puesta.

## Funciones finales (2026-11-30): qué hacer en producción
1. **Antes de publicar:** copia (`npx wrangler d1 export aee --remote --output aee-antes-0005.sql`, fuera del repositorio) y **migración `0005_funcions_finals.sql`**: `npx wrangler d1 migrations apply aee --remote` (desde `apps/aee`). Solo añade columnas con valor por defecto (`conceptes.saldat_motiu`, `activitats.descripcio`, `temporades.descartada`) y tres triggers; no toca datos. Si aún no se aplicó la 0004, se aplican las dos en orden.
2. Rutas nuevas (todas de administración y con registro): `POST /api/admin/conceptes/:id/saldar`, `POST /api/admin/temporada/tarifes`, `POST /api/admin/monitors/:id/eliminar`, `POST /api/admin/activitats/:id/duplicar`, `POST /api/admin/nau-cors/:id/descartar`, `GET|POST /api/admin/entitat`, `GET /api/admin/anual?monitor=`. `GET /api/admin/familhes` y `/familhes/:id` aceptan `?temporada=` (anteriores, solo lectura). `POST /api/admin/activitats` acepta `descripcio`.
3. La identidad de la AEE (nombre, NIF, dirección) ya se edita en «Mès › Identitat dera AEE» (el `INSERT INTO parametres` de arriba ya no hace falta).
4. **PWA:** `dist/` lleva `manifest.webmanifest`, `icons/`, `sw.js` y `_headers` (Pages sirve `sw.js` y el manifiesto sin caché larga). Tras publicar, en el móvil: «Eth mèn perfil › Instal·lar ena pantalha d’inici». El service worker solo guarda la carcasa (página con red primero, `/assets` con hash, iconos); nunca `/api/`. Para forzar que se borren las copias antiguas, cambiar `VERSION` en `public/sw.js`. Si algún día hiciera falta quitarlo: publicar un `sw.js` que llame a `self.registration.unregister()`.

## Copias de seguridad (plan diario, sin infraestructura nueva)
- **Time Travel de D1** (incluido en el plan gratuito, últimos 7 días; 30 en el de pago): restaura la base a cualquier minuto. Ver el marcador actual: `npx wrangler d1 time-travel info aee`. Restaurar a un instante (sobrescribe la base entera; antes, exportar lo que hay): `npx wrangler d1 time-travel restore aee --timestamp=2026-12-01T08:00:00Z` (o `--bookmark=<marcador>` que dio `info`). La orden devuelve el marcador anterior por si hay que deshacer la restauración.
- **Exportación diaria a un fichero** (la hace la persona responsable desde su ordenador, p. ej. al acabar la jornada, o con una tarea programada de su sistema): `cd apps/aee && npx wrangler d1 export aee --remote --output ~/copias-aee/aee-$(date +%F).sql`. El fichero contiene datos personales y los IBAN **cifrados** (sin `IBAN_CLAU` no se leen): guardarlo en un disco cifrado o carpeta privada, nunca en el repositorio ni en correo; conservar p. ej. 30 diarias y una por mes.
- **Antes de cada operación delicada** (migración, «Nau cors › Activar», carga masiva): exportación manual y anotar el marcador de `time-travel info`.
- **Restaurar desde un fichero** (si Time Travel ya no llega): crear una base vacía (`npx wrangler d1 create aee-restaurada`), `npx wrangler d1 execute aee-restaurada --remote --file=aee-AAAA-MM-DD.sql`, comprobar recuentos y cambiar el `database_id` del enlace `AEE` en Pages (o volcar sobre `aee` vaciada). Los secretos (`IBAN_CLAU`, `PIN_PEBRE`, `IP_CLAU`) tienen que ser los mismos que cuando se hizo la copia.
- Comprobar una vez al trimestre que una copia se restaura en una base de prueba.

## Primer despliegue (fase 7, pasos de referencia)
1. Crear la base: `npx wrangler d1 create aee` → poner el `database_id` en `apps/aee/wrangler.toml` (en la rama de despliegue o con `--config` local; el repositorio lleva un marcador).
2. `npx wrangler d1 migrations apply aee --remote` (desde `apps/aee`).
3. Crear el proyecto de Pages (Git o `wrangler pages deploy dist`), enlazar D1 `AEE` y los tres secretos.
4. Temporada activa y cuentas de administración directamente en producción (los nombres no van al repositorio). Cada cuenta entra con un código de activación generado desde la administración (la primera, con un script de un solo uso que inserta su código con hash).
5. Dominio `aee.escolagarona.com`: CNAME en GoDaddy → `<proyecto>.pages.dev` y dominio personalizado en Pages.
6. Copias de seguridad diarias de D1: ver «Copias de seguridad».

## Primeras cuentas de administración (arranque)
`PIN_PEBRE` solo existe en Cloudflare, así que el código de activación con hash no se puede calcular fuera. Para las primeras cuentas hay una ruta de un solo uso, `POST /api/acceso/arrencada`, que **solo existe mientras el secreto `ARRENCADA_CLAU` está puesto** (con 32 caracteres o más; si no, 404 como cualquier dirección inexistente). Hace lo mismo que «Còdi d’accès» de la administración (código de 6 cifras con hash y pebre, 72 h, un solo uso, anula el PIN y revoca sesiones), lo apunta en el registro («Arrencada: còdi d’accès», actor «Arrencada») y devuelve los códigos **una sola vez**. Solo acepta usuarios existentes, activos y con rol de administración (todo o nada). Pide las cabeceras CSRF de siempre (`X-AEE: 1`, JSON, `Origin` del sitio); el secreto se compara en tiempo constante y los fallos cuentan en el límite por IP (20 en 15 min).

Desde `apps/aee` (los secretos de Pages se aplican en el **siguiente despliegue**):
1. Migraciones al día: `npx wrangler d1 migrations apply aee --remote` (la 0003 crea `documents`; hay que aplicarla antes de publicar este código).
2. Si las cuentas no existen, crearlas (nombres reales solo en producción, nunca en el repositorio):
   `npx wrangler d1 execute aee --remote --command "INSERT INTO monitors (id, nom, usuari, rol) VALUES ('$(uuidgen | tr A-Z a-z)', '<Nom>', '<usuari>', 'Administrador AEE')"` (o `'Administrador AEE + Monitor'` si además da clases; usuario en minúsculas, 3–40 caracteres).
3. Secreto: `CLAU=$(openssl rand -hex 32)` y `printf %s "$CLAU" | npx wrangler pages secret put ARRENCADA_CLAU --project-name aee-escolagarona`; volver a desplegar (un `push` a la rama de producción o «Retry deployment» en el panel).
4. Pedir los códigos (una sola vez):
   ```
   curl -sS https://aee-escolagarona.pages.dev/api/acceso/arrencada \
     -H 'Content-Type: application/json' -H 'X-AEE: 1' -H 'Origin: https://aee-escolagarona.pages.dev' \
     -H "X-AEE-Arrencada: $CLAU" -d '{"usuaris":["<usuari1>","<usuari2>"]}'
   ```
   Respuesta: `{"codis":[{"usuari","nom","codi","caduca"}…]}`. Pasar cada código a su persona por un canal privado; cada una entra con «Prumèr accès» (usuario + código + PIN nuevo dos veces) antes de 72 h.
5. **Borrar el secreto en seguida:** `npx wrangler pages secret delete ARRENCADA_CLAU --project-name aee-escolagarona`, volver a desplegar y comprobar que la ruta ya no existe (el mismo `curl` → 404). `unset CLAU`.
6. A partir de aquí, los códigos nuevos se generan desde la administración (Monitors › «Còdi d’accès»).

## Calendari escolar (cada cambio de curso)
«Mès › Calendari escolar» (o el aviso de «Inici» si la temporada activa no tiene calendario): subir el calendario de la escuela (PDF o imagen, máx. 1,9 MB por el límite de fila de D1; se guarda en `documents`, uno actual por temporada y los anteriores conservados; solo lo ve la administración) y marcar los días no lectivos sobre el calendario de la temporada. Si el PDF es la plantilla de la escuela (12 tablas de mes con «Set.» + Dl..Dg y celdas de color), la app la **interpreta y marca sola** los días no lectivos (sin guardar): rojo/rosa = fiesta o «Liure disposicion», azul/lavanda = vacaciones (solo entre el inicio y el final de curso, en verde), naranja = «dubtós» (se lista aparte y solo se marca a mano); el nombre sale de la leyenda «Hèstes e diades» (se ignora su año, que trae erratas) y las fechas de la AEE de la nota al pie se ofrecen como inicio y fin de la temporada (`POST /api/admin/temporades/:id/dates`). Los días pasados se enseñan pero no se marcan solos. La administración revisa, corrige a mano si hace falta y guarda de una vez. Si la plantilla no se reconoce, solo sugerencias de fechas sueltas del texto. Comprobación local con un PDF real (no se sube al repositorio): `cd apps/aee && npx vite-node scripts/comprobar-calendari.js -- <calendari.pdf>`. Al guardar se ve antes cuántas sesiones ya generadas se anulan; nunca se tocan meses cerrados ni sesiones modificadas a mano. API: `GET /api/admin/calendari?temporada=`, `POST /api/admin/calendari/document`, `GET /api/admin/documents/:id`, `POST /api/admin/non-lectius/previsualitzar|lot`, `POST /api/admin/non-lectius/:data/eliminar`. `pdfjs-dist` se carga solo en esa pantalla (trozo aparte y su worker en `dist/assets`); la demo de un solo HTML no lo incluye.

## Migración desde Zite (fase 6)
Los datos reales nunca entran en el repositorio: volcado, SQL, informe e IBAN viven en una carpeta de trabajo fuera de él (el script se niega a leer o escribir dentro). Desde `apps/aee`:
1. **Volcado** de Zite (un JSON por tabla, nombre del fichero = nombre de la tabla en Zite; sin hashes de PIN ni de códigos).
2. **Informe y SQL:** `npx vite-node scripts/migrar-zite-cli.js -- --volcado <volcado> --salida <salida> [--decisiones <salida>/decisiones.json] --hoy AAAA-MM-DD --hasta AAAA-MM-DD`. Escribe `informe-datos.md`, `decisiones.json` (lo propuesto para no migrar), `mapa-ids.json`, `carga.sql` (solo si no hay bloqueos), `prueba.json` (prueba en seco en una D1 en memoria) e `ibanes.json` (solo si hay IBAN; permisos 600).
3. **Decisiones:** el usuario mueve ids entre `noMigrar` y `migrar` en `decisiones.json` y se repite el paso 2 con `--decisiones`.
4. **Antes de cargar:** copia de seguridad (`npx wrangler d1 time-travel info aee` y `npx wrangler d1 export aee --remote --output <salida>/antes.sql`) y comprobar que la base está vacía (`carga.sql` empieza con una guarda que aborta si hay temporadas, monitores o alumnos).
5. **Carga:** `npx wrangler d1 execute aee --remote --file=<salida>/carga.sql`; comprobar recuentos con `--command "SELECT …"`.
6. **Después:** dar de alta los días no lectivos (antes de que la app genere esas fechas), crear las cuentas de administración con código de activación, y, si hay `ibanes.json`, `AEE_USUARI=<admin> AEE_PIN=<pin> node scripts/cargar-iban.js <salida>/ibanes.json https://aee.escolagarona.com` (el servidor cifra cada IBAN con `IBAN_CLAU` y lo anota en el registro); borrar `ibanes.json`.
- No se migran: hashes de PIN ni códigos de activación (cada cuenta se activa con un código nuevo), sesiones de navegador de Zite, ni el historial de Zite (el registro nuevo es solo de añadir: se deja una entrada «Importacion de Zite» con los recuentos; Zite queda en solo lectura como archivo).

## Desarrollo local
```
cd apps/aee
cp .dev.vars.example .dev.vars      # secretos SOLO de desarrollo (no se sube: .gitignore)
npm run db:seed                     # BORRA la D1 local, aplica migraciones y carga la semilla FICTICIA
npx vite build                      # pages dev sirve dist/ (build normal = interfaz conectada a la API)
npm run dev:api                     # http://localhost:8788
```
- `npm run db:seed`: siembra una D1 en memoria con `@garona/reglas-aee/semilla` pasando por la misma capa de guardado del servidor (modo «migracio», `scripts/sembrar.ts`, la misma que usan los tests de la API), apunta en orden las sentencias que escriben en `.wrangler/semilla-dev.sql` y las ejecuta con `wrangler d1 execute aee --local`. Cuentas ficticias: `admin.demo`, `aina.portet`, `pau.arjo`, `marta.sola`, `jep.calvet`, `nuri.bonet` con PIN `2580`; `quim.rius` con código de activación `482913` (72 h). Los PIN se derivan con el `PIN_PEBRE` de `.dev.vars`.
- `npm run build:demo` sigue generando la demo de un solo HTML con los datos en memoria (`vite build --mode demo`); el build normal no incluye la semilla.

## Pruebas de extremo a extremo (fase 5)
```
cd apps/aee
npm run e2e                         # build + semilla + wrangler pages dev + Chromium a 390 y 1280 px
```
`e2e/e2e.cjs` usa el Playwright instalado en la máquina (`require('playwright')`, no es dependencia del repositorio) y `npx -y wrangler@4.159.0`. Por cada ancho: siembra la D1 local, arranca `wrangler pages dev` (puerto `AEE_E2E_PUERTO`, 8788) y recorre: monitor (PIN, «Ara», pasar y sauvar lista, marcar una sustitución, clase extra, cambiar el propio PIN, salir, volver a entrar con el PIN nuevo, «Desbrembar»), administración (validar sustituciones en bloque, aprobar la clase extra, cobrar con doble clic → un solo cobro, pasos de liquidación del mes, ver un IBAN y verlo en el registro, CSV, «Calendari escolar» con un PDF ficticio generado en la prueba: sugerencias, intervalo, arrastre en escritorio, previsión, guardar y quitar un día) y dos navegadores con la misma lista (el segundo recibe el 409 y no pisa nada), funciones de antes de enero (ficha, inscripción, documentos, importación, asistencia, «Nau cors») y las finales (paso «finals»: PWA, «Revisat», «Deishar saldat», tarifas y pack, eliminar monitor, descripción y «Duplicar», identidad, resúmenes anuales con PDF, descartar en «Nau cors», calendario en dos columnas a 1280 px, perfil con «Instal·lar ena pantalha d’inici» y «Familhes» de la temporada anterior). Falla si hay errores en la consola o de la página o desbordamiento horizontal. Capturas y `resultats.json` en `AEE_E2E_CAPTURES` (por defecto `<tmp>/aee-e2e`); `AEE_E2E_ANCHOS=390` para un solo ancho; `--sin-preparar` se salta el build.

## Seguridad de la API (resumen)
- Sesión: cookie `__Host-aee` (`HttpOnly; Secure; SameSite=Lax; Path=/`), token de 32 bytes, en D1 solo su SHA-256; 12 h para administración, 30 días para monitores; se revoca al salir, al desactivar al monitor o al generar un código nuevo.
- CSRF: todo `POST` exige `X-AEE: 1`, `Content-Type: application/json` y `Origin` del propio sitio.
- PIN: PBKDF2-SHA256 100 000 iteraciones + sal de 16 bytes + `PIN_PEBRE`; comparación en tiempo constante. Política `POLITICA_ACCESO_PRODUCCION` (pausa de 1 min cada 3 fallos, bloqueo al 10.º, códigos erróneos cuentan, 20 fallos por IP en 15 min).
- Permisos por ruta en el servidor (`functions/_lib/app.ts`): público / con sesión / monitor / administración; un monitor solo ve y toca sus sesiones.
- Registro `registre` solo de añadir (triggers); toda escritura deja entrada con el actor.

## Puesta en marcha: «Data d’inici d’usatge dera app»
Parámetro `aee.generar_des_de` (AAAA-MM-DD, tabla `parametres`): el generador perezoso nunca crea sesiones antes de esa fecha (tampoco al quitar una sustitución temporal). Se edita en «Calendari escolar» (queda en el registro) o con `POST /api/admin/parametres/inici-usatge {data}` (`null` lo quita). Sin él, todo igual que antes. Tras borrar las sesiones de prueba migradas de Zite: ponerlo (p. ej. `2026-12-01`) **antes** de que alguien abra la app, o directamente `npx wrangler d1 execute aee --remote --command "INSERT INTO parametres (clau, valor) VALUES ('aee.generar_des_de', '2026-12-01') ON CONFLICT (clau) DO UPDATE SET valor = excluded.valor"`.

## Generación de sesiones
Pages no tiene cron: las lecturas que muestran sesiones generan lo que falta de forma perezosa e idempotente (`functions/_lib/generacion.ts`; claves únicas de D1, `ON CONFLICT DO NOTHING`, nunca pisa sesiones tocadas a mano). **Opcional más adelante:** un Worker aparte con *Cron Trigger* diario (p. ej. 05:00 Europe/Madrid) con el mismo enlace D1 que llame a `generarPendientes`; seguiría siendo idempotente y solo adelantaría el trabajo.

## Interfaz conectada (fase 4)
- `src/fuente/`: interfaz `Fuente` con dos implementaciones elegidas en el build (`import.meta.env.MODE`): `demo` (estado en memoria, reglas del paquete) y `api` (fetch con `credentials: 'same-origin'`, `X-AEE: 1` y JSON en todo POST).
- Cada pantalla lee una «instantánea» (`estat` + `versions` + `ahora`) que devuelven los GET de la API: el estado parcial ya filtrado por el servidor, con la forma de las reglas; la interfaz pinta con las mismas funciones que la demo. A un monitor nunca le llegan usuario, tarifa ni IBAN de los demás, ni credenciales.
- Escrituras: acciones → endpoints. Cobros con `peticio` = `crypto.randomUUID()` por acción del usuario (doble clic o reintento → un solo cobro); listas con `versio`; sesiones y liquidaciones con la `versio` vista (409 si cambió: aviso y recarga, nunca se pisa). 401 → pantalla de acceso; 400/422/429 → el `missatge` del servidor. Indicador «Sauvant…» mientras se guarda; «Desfèr» solo donde hay acción inversa (lista, alumno a prueba, cobro).
- Caché en memoria por pantalla durante la sesión (se pinta lo último al instante y se refresca); en el navegador solo se guarda la lista de usuarios recordados del dispositivo (`aee_usuaris`, con «Desbrembar») y la preferencia «toti presents».
