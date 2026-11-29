# Despliegue · AEE

La AEE se publica en **Cloudflare Pages** (interfaz `apps/aee/dist` + API `apps/aee/functions/api/`) con una base **D1** propia (`aee`, ADR 0005). Todo cabe en el plan gratuito. Este documento es un borrador: la fase 7 de `docs/plan-aee.md` lo completa con los ids reales (que no van al repositorio).

## Piezas
- **Proyecto de Pages** con raíz `apps/aee` (`wrangler.toml` ahí). Build: `npm run build -w @garona/aee`; salida `dist`.
- **D1 `aee`**: enlace `AEE`; migraciones en `migrations/aee/` (`migrations_dir = "../../migrations/aee"`).
- **Secretos** (`npx wrangler pages secret put <NOMBRE>` o panel › Settings › Variables › *Encrypt*):
  - `IBAN_CLAU`: 32 bytes en base64 (`openssl rand -base64 32`). Clave AES-GCM de los IBAN. **Guardar una copia fuera de Cloudflare**: sin ella los IBAN cifrados no se recuperan.
  - `PIN_PEBRE`: secreto que se mezcla con PIN y códigos antes de PBKDF2. Cambiarlo invalida todos los PIN (habría que generar códigos nuevos).
  - `IP_CLAU`: secreto del HMAC de las IP en `intents_ip`.
- Variable opcional `ORIGENS`: orígenes extra aceptados en peticiones que cambian datos (además del propio).

## Estado de producción (2026-11-29)
- **D1 `aee`** creada en Europa occidental (id en `apps/aee/wrangler.toml`), migraciones 0001–0002 aplicadas.
- **Proyecto de Pages `aee-escolagarona`** conectado a GitHub (como Tutoria): cada `push` a la rama de producción publica. Raíz `apps/aee`, build `cd ../.. && npm ci && npm run build -w @garona/aee`, salida `dist`, `NODE_VERSION=22`, enlace D1 `AEE`. Rama de producción provisional: `claude/escola-garona-workspace-wzcvfw` (pasar a `main` cuando exista).
- **Secretos** `IBAN_CLAU`, `PIN_PEBRE`, `IP_CLAU` generados aleatoriamente y guardados solo en Cloudflare (nadie los ha visto). Si se pierde `IBAN_CLAU`, los IBAN se vuelven a introducir.
- **Publicado y comprobado** en `https://aee-escolagarona.pages.dev` (página, API, sesión, CSRF, PIN).
- **Dominio** `aee.escolagarona.com` añadido en Pages; falta el CNAME en GoDaddy: `aee` → `aee-escolagarona.pages.dev`.
- `wrangler pages deploy` (subida directa) no funciona desde las sesiones de Claude (el proxy reescribe la cabecera de autorización del token de subida); por eso se usa la integración con GitHub.
- El token de API de Cloudflare guardado en el entorno de Claude caduca el 2026-12-29.

## Primer despliegue (fase 7, pasos de referencia)
1. Crear la base: `npx wrangler d1 create aee` → poner el `database_id` en `apps/aee/wrangler.toml` (en la rama de despliegue o con `--config` local; el repositorio lleva un marcador).
2. `npx wrangler d1 migrations apply aee --remote` (desde `apps/aee`).
3. Crear el proyecto de Pages (Git o `wrangler pages deploy dist`), enlazar D1 `AEE` y los tres secretos.
4. Temporada activa y cuentas de administración directamente en producción (los nombres no van al repositorio). Cada cuenta entra con un código de activación generado desde la administración (la primera, con un script de un solo uso que inserta su código con hash).
5. Dominio `aee.escolagarona.com`: CNAME en GoDaddy → `<proyecto>.pages.dev` y dominio personalizado en Pages.
6. Copias de seguridad diarias de D1 (Time Travel de D1 + exportación periódica `wrangler d1 export`).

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
`e2e/e2e.cjs` usa el Playwright instalado en la máquina (`require('playwright')`, no es dependencia del repositorio) y `npx -y wrangler@4.159.0`. Por cada ancho: siembra la D1 local, arranca `wrangler pages dev` (puerto `AEE_E2E_PUERTO`, 8788) y recorre: monitor (PIN, «Ara», pasar y sauvar lista, marcar una sustitución, clase extra, cambiar el propio PIN, salir, volver a entrar con el PIN nuevo, «Desbrembar»), administración (validar sustituciones en bloque, aprobar la clase extra, cobrar con doble clic → un solo cobro, pasos de liquidación del mes, ver un IBAN y verlo en el registro, CSV) y dos navegadores con la misma lista (el segundo recibe el 409 y no pisa nada). Falla si hay errores en la consola o de la página o desbordamiento horizontal. Capturas y `resultats.json` en `AEE_E2E_CAPTURES` (por defecto `<tmp>/aee-e2e`); `AEE_E2E_ANCHOS=390` para un solo ancho; `--sin-preparar` se salta el build.

## Seguridad de la API (resumen)
- Sesión: cookie `__Host-aee` (`HttpOnly; Secure; SameSite=Lax; Path=/`), token de 32 bytes, en D1 solo su SHA-256; 12 h para administración, 30 días para monitores; se revoca al salir, al desactivar al monitor o al generar un código nuevo.
- CSRF: todo `POST` exige `X-AEE: 1`, `Content-Type: application/json` y `Origin` del propio sitio.
- PIN: PBKDF2-SHA256 100 000 iteraciones + sal de 16 bytes + `PIN_PEBRE`; comparación en tiempo constante. Política `POLITICA_ACCESO_PRODUCCION` (pausa de 1 min cada 3 fallos, bloqueo al 10.º, códigos erróneos cuentan, 20 fallos por IP en 15 min).
- Permisos por ruta en el servidor (`functions/_lib/app.ts`): público / con sesión / monitor / administración; un monitor solo ve y toca sus sesiones.
- Registro `registre` solo de añadir (triggers); toda escritura deja entrada con el actor.

## Generación de sesiones
Pages no tiene cron: las lecturas que muestran sesiones generan lo que falta de forma perezosa e idempotente (`functions/_lib/generacion.ts`; claves únicas de D1, `ON CONFLICT DO NOTHING`, nunca pisa sesiones tocadas a mano). **Opcional más adelante:** un Worker aparte con *Cron Trigger* diario (p. ej. 05:00 Europe/Madrid) con el mismo enlace D1 que llame a `generarPendientes`; seguiría siendo idempotente y solo adelantaría el trabajo.

## Interfaz conectada (fase 4)
- `src/fuente/`: interfaz `Fuente` con dos implementaciones elegidas en el build (`import.meta.env.MODE`): `demo` (estado en memoria, reglas del paquete) y `api` (fetch con `credentials: 'same-origin'`, `X-AEE: 1` y JSON en todo POST).
- Cada pantalla lee una «instantánea» (`estat` + `versions` + `ahora`) que devuelven los GET de la API: el estado parcial ya filtrado por el servidor, con la forma de las reglas; la interfaz pinta con las mismas funciones que la demo. A un monitor nunca le llegan usuario, tarifa ni IBAN de los demás, ni credenciales.
- Escrituras: acciones → endpoints. Cobros con `peticio` = `crypto.randomUUID()` por acción del usuario (doble clic o reintento → un solo cobro); listas con `versio`; sesiones y liquidaciones con la `versio` vista (409 si cambió: aviso y recarga, nunca se pisa). 401 → pantalla de acceso; 400/422/429 → el `missatge` del servidor. Indicador «Sauvant…» mientras se guarda; «Desfèr» solo donde hay acción inversa (lista, alumno a prueba, cobro).
- Caché en memoria por pantalla durante la sesión (se pinta lo último al instante y se refresca); en el navegador solo se guarda la lista de usuarios recordados del dispositivo (`aee_usuaris`, con «Desbrembar») y la preferencia «toti presents».
