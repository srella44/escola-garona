# Despliegue · Scenaris

Scenaris (evaluación del profesorado y web de elección del alumnado en `/alumnat`) se publica en **Cloudflare
Pages** (interfaz `apps/scenaris/dist` + API `apps/scenaris/functions/api/`) con la base **D1 `escola`** (ADR 0009).
Mismo camino que la AEE (`docs/despliegue-aee.md`). **Publicado el 2026-12-01** (ver «Estado de producción»); el
repositorio lleva el id de la D1 de producción (no es secreto) y ningún secreto.

## Estado de producción (2026-12-01)
- **D1 `escola`** creada en Europa occidental (id `ac4f4be0-b3b2-4afb-a3c5-ded622925af9`, en `apps/scenaris/wrangler.toml`,
  solo en la sección de producción; `[env.preview]` sigue con el marcador). Migraciones `0001`–`0004` aplicadas en remoto.
- **Proyecto de Pages `scenaris-escolagarona`** conectado a GitHub (como la AEE): cada `push` a la rama de producción
  publica. Raíz `apps/scenaris`, build `cd ../.. && npm ci && npm run build -w @garona/scenaris`, salida `dist`,
  `NODE_VERSION=22` (el build usa Node 22), enlace D1 `ESCOLA`. Rama de producción provisional:
  `claude/escola-garona-workspace-wzcvfw` (pasar a `main` cuando exista). **Previsualizaciones desactivadas**
  (`preview_deployment_setting: none`).
- **Secretos** `PIN_PEBRE` e `IP_CLAU` generados al azar (32 bytes, base64) en un script y guardados solo en Cloudflare
  (nadie los ha visto; no están en ningún fichero). Sin `ARRENCADA_CLAU`: la ruta de arranque no existe (404).
- **Publicado** (despliegue de producción correcto, comprobado por la API de Cloudflare: build, Functions y estáticos)
  en `https://scenaris-escolagarona.pages.dev`. `/version.json` lo sirve Pages y la API lo lee con `env.ASSETS` (ADR 0011).
- **Estructura base cargada** (directamente en producción, nunca en el repositorio; fuente: el espacio de Zite de
  Scenaris, solo tablas de estructura, sin alumnado, elecciones, evaluaciones ni profesorado): curso **2026-2027**
  activo con sus 3 trimestres (`rubrica`/`escrita`/`rubrica`); **4 turnos** como en Zite (1.º: torn 1; 2.º: torns 1 y 2;
  3.º: torn 1), todos los niveles y todo el catálogo, **cerrados al alumnado**; **22 clases** (I3–I5 A/B, 1èr–2au A/B/C,
  3au–4au A/B, 5au–6au A/B/C) sin tutor; **10 escenarios** con su color (icono propuesto, cambiable en la consola),
  disponibles en las 3 etapas y **sin responsables** (30 filas `escenaris_etapa`, como «no configurado» de Zite);
  **2 rúbricas** (Cicle iniciau y Cicle superior, versión 1, 26 indicadores cada una en 8 bloques y 2 áreas). Sin
  rúbrica de Infantil (tampoco la hay en Zite). Forma de las carátulas: «adhesiu». Una entrada «Estructura iniciau»
  en el registro.
- **Cuentas de administración**: las dos personas que administran la AEE, con el mismo usuario y rol `admin`. Cada una
  tiene un **código de activación** de un solo uso (72 h, hasta el 2026-12-04) calculado en el mismo proceso que generó
  `PIN_PEBRE` con la función del servidor (`derivar`, PBKDF2 + sal + pebre); en el registro, «Arrencada: còdi d’accès».
  Entran con «Prumèr accès» (usuario + código + PIN nuevo). Si caduca: hace falta la ruta de arranque (ver abajo).
- **Pendiente:** CNAME en GoDaddy `scenaris` → `scenaris-escolagarona.pages.dev` (el dominio `scenaris.escolagarona.com`
  ya está añadido en Pages, esperando el CNAME). El alumnado (fichero con usuarios escolares), el profesorado, tutorías,
  responsables y carátulas los pone la administración desde la consola. El proyecto `scenaris-demo` se borró el 2026-12-04 (ya no
  haga falta.

## Piezas
- **Proyecto de Pages `scenaris-escolagarona`** conectado a GitHub (como la AEE; `wrangler pages deploy` no funciona
  desde las sesiones de Claude). Raíz `apps/scenaris`, build `cd ../.. && npm ci && npm run build -w @garona/scenaris`,
  salida `dist`, variable `NODE_VERSION=22`, enlace D1 `ESCOLA`. Rama de producción: la misma que la AEE (pasar a
  `main` cuando exista). **Previsualizaciones desactivadas** (Settings › Builds › Branch control › Preview branch: None).
- **D1 `escola`**: `npx wrangler d1 create escola` (Europa occidental) y poner el `database_id` en
  `apps/scenaris/wrangler.toml` (sustituye al marcador `00000000-…`; el id no es secreto). Migraciones en
  `migrations/escola/` (`migrations_dir = "../../migrations/escola"`).
- **Secretos** (`npx wrangler pages secret put <NOMBRE> --project-name scenaris-escolagarona`, generados al azar,
  p. ej. `openssl rand -base64 32`, y que nadie vea):
  - `PIN_PEBRE`: se mezcla con PIN y códigos antes de PBKDF2. Cambiarlo invalida todos los PIN.
  - `IP_CLAU`: secreto del HMAC de IP y usuarios en los contadores de intentos.
  - `ARRENCADA_CLAU` (**temporal**, ≥ 32 caracteres): solo para los primeros códigos de las cuentas de administración.
  - Sin `PIN_PEBRE` o `IP_CLAU` la API responde 500 a todo (falla cerrada).
- Variable opcional `ORIGENS`: orígenes extra aceptados en peticiones que cambian datos.
- **Dominio** (supuesto del plan): `scenaris.escolagarona.com` → CNAME en GoDaddy a `scenaris-escolagarona.pages.dev`.

## Primer despliegue
1. Crear la D1 y poner su id en `wrangler.toml` (commit).
2. `cd apps/scenaris && npx wrangler d1 migrations apply escola --remote` (aplica `0001`, `0002` —icono de escenario y descriptores de nivel, ADR 0010— y `0003` —apellidos, carátulas y su forma, ADR 0012—; las siguientes, en orden: `0008` —eliminar alumnado de baja, ADR 0015— se aplica antes de publicar el código que la usa).
3. Crear el proyecto de Pages (Git), enlace D1 `ESCOLA` y los secretos; publicar.
4. **Datos de producción** (nunca en el repositorio): curso actual (`cursos` con `estat = 'Actiu'`), sus 3 trimestres
   (`mode` `rubrica`/`escrita`/`rubrica`), clases, alumnado con su usuario escolar normalizado y matrículas,
   profesorado, escenarios con su disponibilidad y responsables por etapa (`escenaris_etapa`), rúbricas e
   indicadores, turnos. Lo hará el script de migración desde Zite (fase 6, solo con autorización del usuario).
5. Cuentas de administración: crearlas (`INSERT INTO docents (id, nom, usuari, rol) VALUES (…, 'admin')`) y darles el
   primer código con la ruta de arranque, igual que la AEE:
   ```
   CLAU=$(openssl rand -hex 32)
   printf %s "$CLAU" | npx wrangler pages secret put ARRENCADA_CLAU --project-name scenaris-escolagarona   # y volver a desplegar
   curl -sS https://scenaris-escolagarona.pages.dev/api/acceso/arrencada \
     -H 'Content-Type: application/json' -H 'X-Scenaris: 1' -H 'Origin: https://scenaris-escolagarona.pages.dev' \
     -H "X-Scenaris-Arrencada: $CLAU" -d '{"usuaris":["<usuari>"]}'
   npx wrangler pages secret delete ARRENCADA_CLAU --project-name scenaris-escolagarona                       # y volver a desplegar; la ruta → 404
   ```
   Después, el resto de cuentas desde «Consòla › Centre › Professorat e accèssi» (alta, «Còdi d’accès», «Desblocar»).
6. Comprobar: `curl -sI https://scenaris-escolagarona.pages.dev/ | grep -i -E 'content-security|referrer|strict-transport'`,
   entrar con una cuenta, abrir `/alumnat` (debe decir «Era web ei barrada»).
7. **Versión (ADR 0011):** cada build registra su service worker (`/sw.js?v=<id>`) y escribe `dist/version.json`; la API
   rechaza (409 VERSION) las apps de otra versión y quien tenga la app abierta ve «Ia ua version naua». Comprobar
   `curl -sI https://scenaris-escolagarona.pages.dev/version.json | grep -i cache-control` (`no-cache`).
8. Opcional (recomendado): regla de *Rate Limiting* de Cloudflare sobre `/api/acceso/*` y `/api/alumnat/entrar`.

## Uso de la web del alumnado
Cerrada por defecto. La dirección la abre turno a turno en «Consòla › Scenaris» (interruptor de cada turno) y la
cierra al acabar; al barrar un trimestre se cierran sus turnos. Si se confirma «solo desde la red de la escuela»
(ADR 0004), añadir una regla de Cloudflare (WAF) que limite `/alumnat` y `/api/alumnat/*` a la IP del centro.

## Copias de seguridad
Igual que la AEE: Time Travel de D1 (`npx wrangler d1 time-travel info escola`) y exportación diaria a un disco
privado (`npx wrangler d1 export escola --remote --output ~/copias-escola/escola-$(date +%F).sql`): contiene datos de
menores; nunca en el repositorio ni en el correo. Antes de cada migración, exportación manual.

## Desarrollo local
```
cd apps/scenaris
cp .dev.vars.example .dev.vars      # secretos SOLO de desarrollo (ignorado por git)
npm run db:seed                     # BORRA la D1 local, aplica migraciones y carga la semilla FICTICIA
npm run build                       # pages dev sirve dist/
npm run dev:api                     # http://localhost:8789
npm run build:demo                  # demo de un solo HTML con los datos en memoria (dist-demo/)
```
Cuentas ficticias (PIN `2580`): `direccio.demo` (admin), `aura.demo` (tutora 4au A), `bort.demo` (tutor 4au B),
`celia.demo` (tutora 5au A), `darius.demo`, `elna.demo`. Alumnado ficticio: p. ej. `a.serra2017` (web cerrada hasta que
la dirección abra un turno).

## Pruebas
- `npm test` (raíz): reglas del paquete, esquema D1 sobre `node:sqlite` y la API en el mismo proceso (`apps/scenaris/test/api`).
- `cd apps/scenaris && npm run build && npm run e2e`: Playwright (el de la máquina) contra `wrangler pages dev` con la D1
  local recién sembrada, a 390 px. Capturas en `SCENARIS_E2E_CAPTURES` (por defecto `<tmp>/scenaris-e2e`).

## Seguridad (resumen)
- Profesorado: cookie `__Host-scenaris` (`HttpOnly; Secure; SameSite=Lax`), 12 h dirección/administración, 30 días como
  máximo y 14 sin usarla el resto; CSRF con `X-Scenaris: 1`, JSON y `Origin`; PIN con PBKDF2 + sal + pebre y la política
  de la AEE (ADR 0008).
- Alumnado: cookie `__Host-scenaris-alumne` (`SameSite=Strict`, 30 min), solo con un turno abierto, 5 fallos → pausa.
- `public/_headers`: CSP sin orígenes externos (Lato en `/assets`), sin marcos, sin referer, HSTS. La API pone sus cabeceras.
- Service worker: solo la carcasa; nunca `/api/`.

## Demo pública (2026-12-01)
- ~~Proyecto de Pages **`scenaris-demo`** conectado a GitHub (misma rama de producción): raíz del repositorio, build `npm ci && npm run build:demo -w @garona/scenaris`, salida `apps/scenaris/dist-demo`, `NODE_VERSION=22`, previsualizaciones desactivadas. Sin Functions ni D1: solo la demo de un HTML con datos ficticios en memoria. Se actualiza sola con cada `push`.~~ **Borrado el 2026-12-04.**
- ~~Dirección: `https://scenaris-demo.pages.dev` (para enseñarla a la dirección). Borrar el proyecto cuando esté la app real.~~
