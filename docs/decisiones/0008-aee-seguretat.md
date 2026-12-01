# 0008 · AEE: arreglos de la revisión de seguridad

Fecha: 2026-11-30 · Estado: aceptada (cambia parte del ADR 0005; el 0005 queda como historia)

## Contexto
La revisión de seguridad del 2026-11-30 (informe fuera del repositorio) encontró: una carrera en la verificación de PIN y código (A1, alto), bloqueos permanentes que cualquiera podía provocar (M1), datos de más en las instantáneas de los monitores (M2), cambio de IBAN sin reautenticación (M3), previsualizaciones con la D1 de producción (M4), huecos de integridad en cargos y pagos (M5), coste del acceso anónimo (M6) y varios bajos (B1–B9, I2, I4). Las pruebas de regresión están en `apps/aee/test/api/seguretat.test.ts` (reproducen cada hallazgo).

## Decisión

### Acceso (A1, M1, M6, B1, B5, B9)
- **Reserva atómica antes de derivar.** Cada intento (entrar, activar, cambiar el PIN, reautenticarse para cambiar un IBAN) suma su fallo y fija el bloqueo que toque en **una sola sentencia** (`UPDATE credencials SET intents = intents + 1, bloquejat_fins = CASE … WHERE … no bloqueada RETURNING intents`; para usuarios sin credencial, el mismo `INSERT … ON CONFLICT DO UPDATE … WHERE … RETURNING` en `intents_usuari`). Sin reserva (cuenta bloqueada) no se deriva nada → 429. El `CASE` sale de `tablaBloqueos(POLITICA)` del paquete de reglas, que sigue siendo quien decide.
- **Acierto con guarda:** contadores a cero solo si siguen como los dejó la reserva propia (`CASE WHEN intents = <reservado>`); si otro falló entre medias, solo se devuelve el intento propio. Nunca un `bloquejada = 0` incondicional.
- **Límite por IP «insertar y luego contar»:** el intento se apunta en `intents_ip` antes de mirar el PIN y se cuenta después (las peticiones en vuelo cuentan); un acierto borra su fila. **IPv6 por prefijo /64** (`prefijoIp`).
- **Límite global:** 120 peticiones a `/api/acceso/*` por IP (o /64) y minuto (`peticions_ip`, UPSERT con guarda: pasado el límite ni escribe).
- **Bloqueos temporales crecientes, nunca permanentes** (`POLITICA_ACCESO_PRODUCCION`): 1 min al 3.er fallo seguido, 5 min al 6.º, 15 min al 8.º, 1 h al 10.º y el doble en cada fallo más (2 h, 4 h, 8 h, 16 h) hasta **24 h** como tope. Solo un acierto, un código nuevo o el **desbloqueo de la administración** («Desblocar» en Monitors, con entrada «Compde desblocat» en el registro) ponen los contadores a cero. La migración 0006 convierte los bloqueos permanentes que hubiera en 1 h. Los bloqueos de 1 h o más dejan «Compde blocat» en el registro.
- **Cálculo de la fuerza bruta con la política nueva** (simulación del atacante óptimo, que prueba justo al acabar cada bloqueo y desde tantas IP como quiera): **14 intentos el primer día y 1 por día después** (≈ 378 al año) **por cuenta**. El PIN tiene 9 986 valores válidos (se rechazan los triviales): adivinar una cuenta concreta lleva de media ~13 años (≈ 4 993 intentos) y la probabilidad de acertarla en un año es ≈ 3,8 %. Contra muchas cuentas a la vez la probabilidad sube (≈ 1 − 0,962^N al año; con 30 cuentas ≈ 69 %), **pero** un ataque sostenido deja cada cuenta atacada bloqueada 24 h al día: su dueño no puede entrar, lo nota en el primer día y la administración le da un código nuevo (PIN nuevo: los intentos acumulados no sirven). Con el bloqueo permanente anterior eran 10 intentos por cuenta y código, pero cualquiera podía bloquear a todos (también a la administración) con una ráfaga. Se acepta el cambio: la indisponibilidad que puede causar un anónimo pasa de «permanente hasta otro código» a «hasta 24 h o hasta que la administración desbloquee», y la tasa de prueba sigue acotada a ~1 PIN por cuenta y día.
- Lo que queda: alguien puede seguir molestando a una cuenta concreta (1 petición al día la deja bloqueada) y la administración puede desbloquearla cuando quiera. Segunda barrera recomendada (fuera del código): regla de *Rate Limiting* de Cloudflare sobre `/api/acceso/*`.
- **Contadores de usuarios sin credencial** (`intents_usuari`): se olvidan 24 h después del último fallo o del final del bloqueo (purga al reservar, siempre en un acierto y al 2 % de los fallos). Las cuentas reales **no** se olvidan (si no, la tasa de prueba subiría a ~6 PIN/día): esto permite, en teoría, distinguir un usuario existente esperando más de 24 h entre fallos; se acepta (los usuarios son predecibles, `nombre.apellido`, y un acierto del dueño también pone a cero su cuenta).
- **Coste de un fallo:** una fila de `peticions_ip`, una de `intents_ip` y el contador (antes 3–4 escrituras y un bucle de reintentos que perdía fallos con contención, B9).
- **Secretos (B1):** sin `PIN_PEBRE`, `IP_CLAU` o un `IBAN_CLAU` de 32 bytes la API responde 500 genérico a todo y lo anota en la consola; `derivar` se niega a usar un pebre vacío.
- **Sesiones (B5):** administración 12 h fijas; monitores 30 días como máximo **y** 14 días sin usarla (`sessions_auth.darrer_us`, actualizado como mucho una vez por hora).

### Datos que ve un monitor (M2, I7)
`estadoVisible` (lista blanca por rol, `functions/_lib/instantanea.ts`), y las rutas de monitor calculan con ese estado: inscripciones solo con `{id, temporada, alumno, actividad, inicio, fin, estado}`; sustituciones solo propias (tarifa y observaciones solo si es el sustituto); asignaciones propias y de las plazas que cubre; tarifa de actividad solo de las suyas; sesiones, asistencia, pruebas, liquidaciones y ajustes solo suyos; nunca cargos, pagos, socios ni tarifas familiares. La búsqueda «a pròva» (B8) pide 3 letras, da 10 como mucho (nombre y grupo) y queda en el registro.

### IBAN (M3, I2)
Poner o cambiar un IBAN pide el **PIN actual** de quien lo hace (misma reserva y contadores que el acceso), deja «IBAN cambiat» con la máscara anterior y la nueva en el registro, y el monitor ve «Eth tòn IBAN a cambiat eth <data>» en «Ara» y «Es mies classes» hasta que pulsa «D’acòrd» (`monitors.iban_canviat`, `iban_avis`). El mismo IBAN otra vez no cuenta como cambio. AES-GCM lleva ahora el id del monitor como datos asociados (`v2:`); lo cifrado antes se sigue leyendo.

### Integridad (M5, B3)
Triggers (migración 0006): un cargo con pagos vivos no se anula, ni se exime, ni baja de lo pagado; un cargo anulado, exento o saldado no admite pagos; lo congelado de una liquidación Revisada o Pagada (instantánea, fechas, correcciones) solo cambia con las transiciones (las observaciones sí: son notas). Cobrar, ajustar, anular y deshacer pagos solo en la temporada activa (temporadas pasadas: solo lectura). Al pasar a Revisada, guarda en el lote con la «firma» de las sesiones y ajustes leídos (409 si algo cambió). Un monitor no puede cambiar sesiones de un mes que pasa a Enviada mientras guarda (guarda en el lote; no es trigger porque la base no sabe si quien escribe es la administración, que sí puede corregir un mes Enviado).

### Interfaz y despliegue (M4, B2, B4, I4)
`public/_headers`: CSP sin orígenes externos ni nada en línea, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `nosniff`, HSTS. Lato servida desde `/assets` (`@fontsource/lato`), sin Google Fonts. Las respuestas de la API llevan `nosniff` y `default-src 'none'`; el documento del calendario, `CSP: sandbox` y, si es PDF, `attachment` (la app lo pinta con pdfjs). `wrangler.toml` tiene `[env.preview]` con otra D1 (marcador) y las previsualizaciones están desactivadas en Pages.

## Consecuencias
- Migración `0006_seguretat.sql` antes de publicar este código (ver `docs/despliegue-aee.md`).
- El script `scripts/cargar-iban.js` manda el PIN (`AEE_PIN`) en cada IBAN; tras cargarlos, cada monitor verá el aviso una vez.
- Textos aranesos nuevos pendientes de revisar (`docs/pendientes.md`).

## Decisiones del usuario (2026-12-01)
- El PIN de la administración se queda en **4 cifras** (no se sube a 6).
- Tope de bloqueo de **24 horas**: aceptado.
