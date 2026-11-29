# Despliegue · AEE (borrador, fase 3)

La AEE se publica en **Cloudflare Pages** (interfaz `apps/aee/dist` + API `apps/aee/functions/api/`) con una base **D1** propia (`aee`, ADR 0005). Todo cabe en el plan gratuito. Este documento es un borrador: la fase 7 de `docs/plan-aee.md` lo completa con los ids reales (que no van al repositorio).

## Piezas
- **Proyecto de Pages** con raíz `apps/aee` (`wrangler.toml` ahí). Build: `npm run build -w @garona/aee`; salida `dist`.
- **D1 `aee`**: enlace `AEE`; migraciones en `migrations/aee/` (`migrations_dir = "../../migrations/aee"`).
- **Secretos** (`npx wrangler pages secret put <NOMBRE>` o panel › Settings › Variables › *Encrypt*):
  - `IBAN_CLAU`: 32 bytes en base64 (`openssl rand -base64 32`). Clave AES-GCM de los IBAN. **Guardar una copia fuera de Cloudflare**: sin ella los IBAN cifrados no se recuperan.
  - `PIN_PEBRE`: secreto que se mezcla con PIN y códigos antes de PBKDF2. Cambiarlo invalida todos los PIN (habría que generar códigos nuevos).
  - `IP_CLAU`: secreto del HMAC de las IP en `intents_ip`.
- Variable opcional `ORIGENS`: orígenes extra aceptados en peticiones que cambian datos (además del propio).

## Primer despliegue (fase 7)
1. Crear la base: `npx wrangler d1 create aee` → poner el `database_id` en `apps/aee/wrangler.toml` (en la rama de despliegue o con `--config` local; el repositorio lleva un marcador).
2. `npx wrangler d1 migrations apply aee --remote` (desde `apps/aee`).
3. Crear el proyecto de Pages (Git o `wrangler pages deploy dist`), enlazar D1 `AEE` y los tres secretos.
4. Temporada activa y cuentas de administración directamente en producción (los nombres no van al repositorio). Cada cuenta entra con un código de activación generado desde la administración (la primera, con un script de un solo uso que inserta su código con hash).
5. Dominio `aee.escolagarona.com`: CNAME en GoDaddy → `<proyecto>.pages.dev` y dominio personalizado en Pages.
6. Copias de seguridad diarias de D1 (Time Travel de D1 + exportación periódica `wrangler d1 export`).

## Desarrollo local
```
cd apps/aee
cp .dev.vars.example .dev.vars      # secretos SOLO de desarrollo
npx vite build                      # pages dev sirve dist/
npm run dev:api                     # aplica migraciones en la D1 local y arranca http://localhost:8788
```
La D1 local empieza vacía: hay que insertar una temporada, actividades y una cuenta con datos ficticios (pendiente: script de semilla de desarrollo, ver `docs/pendientes.md`). Probado el 2026-11-29 con `wrangler@4.159.0`: entrar, «Ara» con generación de sesiones, inicio de administración, IBAN cifrado y revelado, código de activación, registro, CSV y salir funcionan en workerd.

## Seguridad de la API (resumen)
- Sesión: cookie `__Host-aee` (`HttpOnly; Secure; SameSite=Lax; Path=/`), token de 32 bytes, en D1 solo su SHA-256; 12 h para administración, 30 días para monitores; se revoca al salir, al desactivar al monitor o al generar un código nuevo.
- CSRF: todo `POST` exige `X-AEE: 1`, `Content-Type: application/json` y `Origin` del propio sitio.
- PIN: PBKDF2-SHA256 100 000 iteraciones + sal de 16 bytes + `PIN_PEBRE`; comparación en tiempo constante. Política `POLITICA_ACCESO_PRODUCCION` (pausa de 1 min cada 3 fallos, bloqueo al 10.º, códigos erróneos cuentan, 20 fallos por IP en 15 min).
- Permisos por ruta en el servidor (`functions/_lib/app.ts`): público / con sesión / monitor / administración; un monitor solo ve y toca sus sesiones.
- Registro `registre` solo de añadir (triggers); toda escritura deja entrada con el actor.

## Generación de sesiones
Pages no tiene cron: las lecturas que muestran sesiones generan lo que falta de forma perezosa e idempotente (`functions/_lib/generacion.ts`; claves únicas de D1, `ON CONFLICT DO NOTHING`, nunca pisa sesiones tocadas a mano). **Opcional más adelante:** un Worker aparte con *Cron Trigger* diario (p. ej. 05:00 Europe/Madrid) con el mismo enlace D1 que llame a `generarPendientes`; seguiría siendo idempotente y solo adelantaría el trabajo.
