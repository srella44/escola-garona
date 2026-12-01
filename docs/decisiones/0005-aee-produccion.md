# 0005 · AEE en producción: Pages Functions + D1 propia

Fecha: 2026-11-29 · Estado: propuesta (fases 1 y 2 hechas; ver `docs/plan-aee.md`)

## Contexto
La AEE es la primera app que pasa de demo a producción (enero de 2027). Maneja dinero, IBAN de monitores y datos de familias; la entrada de los monitores es usuario + PIN de 4 cifras (decisión del usuario). En Zite la unicidad dependía del código y las reglas estaban repartidas por los endpoints.

## Decisión
- **Stack, como Tutoria:** Cloudflare Pages (interfaz de `apps/aee`) + Pages Functions (`functions/api/`, `tsconfig.functions.json` con `@cloudflare/workers-types`) + D1, configurado en `wrangler.toml` con `migrations_dir = "migrations/aee"`. Plan gratuito.
- **Reglas en un paquete:** `packages/reglas-aee` (puro: sin React, sin navegador, sin reloj; `ahora`/`instante` los pasa quien llama). Lo usan la demo y el servidor. La semilla ficticia está aparte (`@garona/reglas-aee/semilla`) y no entra en el servidor.
- **Base D1 `aee` separada** de la del centro (`escola`): otra entidad, con dinero e IBAN. Migraciones versionadas en `migrations/aee/NNNN_*.sql`.
- **Claves en la base, no solo en el código:**
  - sesión = `UNIQUE(activitat_id, data, placa)` + `clau` única (`actividad|fecha|pN`; las extras, con plaza NULL, por clave);
  - cobro idempotente: `cobraments.clau` única (`temporada|requestId`), trigger que impide pagar más de lo pendiente, solo se anulan con motivo, nunca se borran;
  - una liquidación por monitor y mes, estados con `CHECK` y trigger de transiciones (Borrador → Enviada → Revisada → Pagada; Revisada → Enviada; Pagada → Revisada solo añadiendo una corrección);
  - mes cerrado (Revisada/Pagada): triggers que impiden crear, cambiar o borrar sesiones y ajustes de ese monitor y mes;
  - sin solapes en asignaciones (plaza y monitor) ni en inscripciones; una prueba viva por sesión y alumno; una temporada activa; cargos e inscripciones no se borran (se anulan).
  - Ids TEXT (uuid), fechas ISO TEXT, dinero en céntimos INTEGER, tablas `STRICT`.
- **PIN de 4 cifras con mitigaciones:**
  - sin lista pública de usuarios; mismo error para usuario inexistente, sin activar o PIN erróneo;
  - por usuario: pausa de 1 minuto cada 3 fallos y bloqueo al 10.º hasta un código nuevo de la administración (`POLITICA_ACCESO_PRODUCCION`);
  - por IP: 20 fallos en 15 minutos → rechazo sin mirar el PIN (`intents_ip`, con la IP guardada como HMAC, no en claro);
  - PIN con PBKDF2-SHA256 (WebCrypto), sal aleatoria de 16 bytes, 100 000 iteraciones (máximo que admite Workers), comparación en tiempo constante; se rechazan PIN triviales;
  - primer acceso con código de 6 cifras de un solo uso, guardado con hash y con caducidad de 72 h; generarlo anula el PIN anterior y revoca las sesiones.
  - El paquete de reglas solo decide (intentos, pausas, bloqueos, validez del código); el hash se calcula en el servidor.
- **Sesión en cookie:** `__Host-aee` con `HttpOnly; Secure; SameSite=Lax; Path=/`; token aleatorio de 32 bytes, en D1 solo su SHA-256 (`sessions_auth`); caducidad fija; se revoca al cerrar sesión, al desactivar al monitor o al generar un código nuevo. Peticiones que cambian datos: solo `POST` con `Content-Type: application/json` y comprobación de `Origin`.
- **Registro de cambios solo de añadir:** tabla `registre` con triggers que rechazan `UPDATE` y `DELETE`; el instante lo pone la base (`DEFAULT strftime(...)`). Las reglas devuelven las entradas sin sellar (`at: ''`).
- **IBAN cifrado:** AES-GCM 256 con una clave de 32 bytes en el secreto `IBAN_CLAU` (`wrangler pages secret put`, nunca en el repositorio ni en `wrangler.toml`). En D1 solo `iban_cifrat` (iv ‖ texto cifrado, base64) e `iban_mascara`. Descifrar solo para administración y con entrada en el registro («IBAN consultat»).

## Consecuencias
- La base rechaza los errores graves aunque un endpoint tenga un fallo; las reglas del paquete dan el mensaje en aranés antes.
- Las reglas trabajan sobre `EstadoAee`: el servidor carga solo las filas que necesita cada operación (consultas filtradas por monitor y mes, actividad y fechas, alumno o temporada; hay índices para cada una).
- Cambiar el esquema = nueva migración; `packages/reglas-aee/test/esquema.test.js` aplica todas las migraciones a un SQLite en memoria y comprueba las restricciones.
- Pendiente de decidir: ids de las reglas (hoy deterministas por contador, en el servidor uuid), longitud del PIN si la dirección lo cambia (ver `docs/pendientes.md`).

## Política de acceso en producción (decidida al cerrar la fase 2)
- PIN de 4 cifras (decisión del usuario). Pausa de 1 minuto cada 3 fallos; a los **10 fallos** la cuenta queda bloqueada hasta que un administrador genere un código de activación nuevo.
- Los códigos de activación erróneos **también cuentan** para el bloqueo del usuario, además del límite por IP (20 fallos en 15 minutos).
- Códigos de activación válidos 72 h y de un solo uso.
- El servidor solo crea liquidaciones en Borrador o Enviada; los estados posteriores solo los alcanza por transiciones (la carga desde Zite es la única excepción, documentada en el script de migración).
- **Pimienta del PIN:** además de la sal por usuario, un secreto `PIN_PEBRE` fuera de D1, para que una copia filtrada de la base no baste para probar los 10.000 PIN.
- **Duración de sesión:** 12 h administración, 30 días monitores (en su móvil).
- **Mensajes de pausa y bloqueo:** deben ser los mismos exista o no el usuario (pendiente en la fase 4: contar intentos también para usuarios inexistentes).
- **Cambio de PIN por el propio monitor:** pendiente en la fase 4.

## Notas de la fase 4 (2026-11-29, solo se añade)
- **Mensajes de pausa y bloqueo iguales exista o no el usuario:** hecho. Los fallos con un usuario sin credencial (inexistente, inactivo o sin código) cuentan en `intents_usuari` (migración `0002`), con clave HMAC-SHA256(`IP_CLAU`, usuario normalizado), con la misma política; un usuario con código pendiente y sin PIN cuenta en su credencial. Las reglas (`contadoresDeUsuario`, `iniciarSesion`, `activarCuenta`) hacen lo mismo en la demo (`intentosUsuarios`). Las entradas fantasma no caducan (como el bloqueo de una cuenta real), para no delatar la existencia por la duración.
- **Cambio de PIN por la propia persona:** hecho (`POST /api/acceso/pin`, regla `cambiarPin`): PIN actual + nuevo dos veces, mismas reglas de PIN débil, distinto del actual; un PIN actual erróneo cuenta como fallo de acceso; revoca las demás sesiones abiertas de la persona. En la interfaz, hoja «Eth mèn perfil» (avatar de la cabecera) y enlace en «Eth mèn mes».
- **Interfaz ↔ API:** los GET devuelven además una instantánea del estado parcial (filtrada y saneada, `functions/_lib/instantanea.ts`) y la interfaz calcula con las mismas reglas; las ediciones de sesiones y liquidaciones aceptan la `versio` vista (409 si cambió). `GET /api/acceso/sessio` (público) dice si hay sesión sin generar un 401.

## Nota (2026-11-30, revisión de seguridad)
El bloqueo permanente al 10.º fallo, la caducidad fija de 30 días de los monitores y los contadores «fantasma» que no caducaban quedan sustituidos por el **ADR 0008** (bloqueos temporales crecientes hasta 24 h, reserva atómica del intento, 14 días de inactividad, purga a las 24 h).
