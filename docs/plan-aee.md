# Plan · AEE hasta producción

Primera app que se termina (orden: AEE → Scenaris → Bibliotèques). Objetivo: **en marcha a principios de enero de 2027**, con diciembre de prueba en paralelo con Zite.

## Decisiones (usuario, 2026-11-29)
- **Dirección:** `aee.escolagarona.com` (dominio de la escuela; ver «Pendiente»).
- **Acceso de monitores:** usuario + **PIN de 4 cifras**, sin lista pública de usuarios, código de activación de un solo uso, bloqueo por intentos (por usuario y por IP), sesión en cookie `HttpOnly`.
- **Migración:** leer los datos de la AEE directamente de Zite desde la sesión; nunca pasan por GitHub. Informe previo antes de cargar.
- **Fecha:** enero de 2027.
- **Administración:** 2 personas (el usuario y otra persona de la AEE). Sus cuentas se crean directamente en producción; los nombres no van al repositorio.

## Estado de los datos en Zite (recuento, 2026-11-29)
23 actividades, 47 tarifas, 3 monitores, 25 alumnos, 2 inscripciones, 20 conceptos, 2 cobros, 75 registros de sesión, 1 liquidación, 1 temporada. **Son datos reales** (confirmado por el usuario): se migran todos. El informe previo marcará los registros con pinta de prueba (p. ej. nombres «Prueba…») para que el usuario decida uno a uno.

## Fases
1. **Reglas en un paquete** `packages/reglas-aee`: mover la lógica pura de la demo (sesiones, pagos, liquidaciones, cobros, inscripciones, accesos) con sus 57 pruebas. La demo y el servidor usan el mismo código.
2. **Base de datos D1 `aee`:** esquema SQL con claves únicas (sesión = actividad + fecha + plaza; cobro idempotente; una liquidación por monitor y mes), migraciones versionadas, IBAN cifrado.
3. **API** (Cloudflare Pages Functions): inicio de sesión con PIN (PBKDF2), sesiones, permisos monitor/administración, endpoints por pantalla con consultas filtradas, registro de cambios solo de añadir, tarea programada diaria de generación de sesiones.
4. **App conectada:** la interfaz rediseñada pasa de los datos en memoria a la API; se conserva el modo demo para enseñar.
5. **Pruebas de extremo a extremo** en local con D1 de desarrollo (Playwright).
6. **Migración desde Zite:** script de lectura → informe de inconsistencias → carga. Herramienta e informe hechos el 2026-11-29 (`apps/aee/scripts/migrar-zite.ts`, pasos de carga en `docs/despliegue-aee.md`); la carga espera a que el usuario apruebe el informe.
7. **Despliegue:** ✅ hecho el 2026-11-29 (ver `docs/despliegue-aee.md`); falta el CNAME en GoDaddy. proyecto de Pages, D1 de producción, dominio, copias de seguridad diarias de D1.
8. **Diciembre:** uso en paralelo y ajustes; **enero:** Zite en solo lectura.

## Notas de despliegue
- **Dominio:** `escolagarona.com` está en GoDaddy. Plan: el dominio y su DNS se quedan en GoDaddy (no se toca el correo ni la web actual); en la fase 7 se añade un único registro CNAME `aee` → `<proyecto>.pages.dev` y se asocia el dominio personalizado en Cloudflare Pages (cuenta de Cloudflare del usuario, la de Tutoria). Hará falta un token de API de Cloudflare en ese momento.
