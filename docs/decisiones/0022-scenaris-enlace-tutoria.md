# 0022 · Scenaris: enlace de solo lectura con Tutoria

Fecha: 2026-12-04 · Estado: aceptada (pedida por el usuario)

## Contexto
El tutor usa Tutoria (su cuaderno personal, local y cifrado, `tutoria.pretzhet.app`) para preparar los informes
trimestrales. Quiere ver en la ficha de cada alumno lo que pasó en Scenaris (escenarios por trimestre y turno, notas de
la rúbrica, comentarios e informes) y usarlo como evidencia, sin copiarlo a mano. Restricción: nada de pago.

## Decisión
- **Clave personal** «clau d’enllaç entà Tutoria» en «Eth mèn perfil › Enllaç damb Tutoria»: `scn_` + 32 bytes
  aleatorios (base64url). Se enseña **una sola vez** (con «Copiar era clau»); en D1 solo su SHA-256 (como los tokens de
  sesión: 256 bits de azar no necesitan PBKDF2), una pista (`scn_…abcd`), cuándo se creó y el **último uso**. Una sola
  activa por docente (índice único parcial): «Clau naua» revoca la anterior; «Revocar» la anula al momento. Un código de
  activación nuevo (cuenta reiniciada) también la revoca, y una cuenta desactivada deja de valer. Registro: «Clau d’enllaç
  creada/revocada». Tabla nueva `claus_enllac` (migración `0010_claus_enllac.sql`, solo añade).
- **Exportación** `GET /api/enllac/tutoria` con `Authorization: Bearer <clau>`. Solo lectura. Alcance = la tutoría
  efectiva del curso actual, con la misma regla que «Informes» (`clasesDeInformes`: el sustituto de un tutor de baja en
  su lugar; la titular de baja, nada; la dirección, solo su tutoría si la tiene). Regla pura y probada:
  `exportacionTutoria` (`packages/reglas-escenarios/src/enlace.ts`). Devuelve curso, trimestres, clases, alumnado
  (nombre, apellidos y clase), escenarios usados, indicadores usados (código, texto, bloque y área), un elemento por
  elección (trimestre, turno, escenario, estado de la evaluación o `null` si aún no hay, notas 1–4 o «NO») e informes
  (estado, texto compartido y texto para las familias). Nunca usuarios escolares, PIN, docentes, otras clases ni datos de
  contacto. Las consultas, filtradas por las clases del tutor.
- **Límites:** la ruta cuenta como acceso: 120 peticiones por IP y minuto, y una clave errónea es un fallo de acceso
  por IP (20 en 15 min → 429, también con la buena), apuntado antes de mirar la clave, como los PIN.
- **CORS** solo en esta ruta: `https://tutoria.pretzhet.app` y `http://localhost:*` / `http://127.0.0.1:*` (desarrollo y
  pruebas). Preflight `OPTIONS` (GET, cabecera `Authorization`, 10 min), sin credenciales (`Allow-Credentials` nunca: no
  hay cookies). Otro `Origin` → 403 sin cabeceras CORS. Sin `Origin` (no es un navegador) se atiende: autoriza la clave.
  La CSP de `_headers` es de los estáticos de Scenaris y no cambia (la API pone su propia CSP `default-src 'none'`).
- Tutoria la pide **directamente desde el navegador** (ver su ADR): la clave y los datos no pasan por ningún servidor
  intermedio.

## Consecuencias
- Pruebas: `apps/scenaris/test/api/enllac.test.ts` (una sola vez, hash, revocación, alcance con sustituto, sin fugas,
  límite, CORS), `packages/reglas-escenarios/test/enlace.test.ts` y el esquema; paso e2e del perfil.
- Para usarlo: el tutor crea la clave en Scenaris y la pega en Tutoria (Ajustes › Enllaç damb Scenaris).
- Migración segura antes del código (solo añade una tabla); el código nuevo la usa también al generar códigos.

## Actualización (2026-12-04): solo para quien lo tiene activado
A petición del usuario, el enlace no es para todo el profesorado. La variable de Cloudflare `TUTORIA_ENLLAC` (ids de docente separados por comas; guardada como SECRETO en el proyecto de Pages, no en el repositorio: una variable normal la borra cada despliegue porque `wrangler.toml` manda sobre las no secretas) dice quién lo usa; sin ella, nadie. Fuera de la lista: el perfil no enseña «Enllaç damb Tutoria» (`GET /api/enllac/clau` → `permes: false`), crear una clave da 403 y una clave ya creada deja de exportar (401) en cuanto el docente sale de la lista. Para dárselo a otro tutor, añadir su id a la variable.
