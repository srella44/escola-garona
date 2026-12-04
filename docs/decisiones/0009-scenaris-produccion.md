# 0009 · Scenaris en producción: Pages Functions + D1 «escola», reglas en el paquete y en la base

Fecha: 2026-12-01 · Estado: propuesta (fases 1–5 de `docs/plan-scenaris.md` hechas; falta el despliegue)

## Contexto
Scenaris (evaluación del profesorado y web de elección del alumnado) pasa de demo a producción con el mismo
camino que la AEE (ADR 0005 y 0008). Datos de menores: notas, textos cualitativos y usuarios escolares.

## Decisión
- **Stack, como la AEE:** Cloudflare Pages (`apps/scenaris`) + Pages Functions (`functions/api/[[ruta]].ts`) + D1
  `escola` (enlace `ESCOLA`, migraciones en `migrations/escola`). La base `escola` la compartirá Bibliotèques.
- **Reglas puras en `packages/reglas-escenarios`** sobre `EstadoEscenaris` (elecciones, enlace, rúbrica, texto
  compartido, informes, ajustes, cambio de curso). El servidor carga solo las filas de cada operación, ejecuta la
  regla y escribe la diferencia en un único `db.batch` (`functions/_lib/guardar.ts`). La interfaz aplica la misma
  regla en local para responder al momento; el servidor decide.
- **Reglas duras repetidas en la base** (un endpoint con un fallo no las salta): `UNIQUE(alumno, trimestre, turno)`;
  índice único `(alumno, escenario)` = nadie repite en ningún curso; **triggers de cupo** (3 por clase; `quarta` solo
  con la clase a 3 y sin otra clase del nivel por encima de 3; `direccio` con motivo obligatorio), notas
  inmutables en evaluaciones acabadas o con abséncia, trimestre «Barrat» que bloquea todo, versiones del texto con
  revisión única (dos guardados simultáneos → 409) y de solo añadir, registro de solo añadir. Una carrera entre dos
  tutores en la última plaza acaba en 409 «COMPLÈT», nunca en 4/3.
- **Acceso del profesorado igual que la AEE** (PIN de 4 cifras, PBKDF2 + sal + `PIN_PEBRE`, reserva atómica,
  bloqueos crecientes hasta 24 h, límites por IP, códigos de activación, cookie `__Host-scenaris`, cabecera
  `X-Scenaris` + `Origin`). Las reglas de PIN se copian a `packages/acceso` (compartido; la AEE pasará a usarlo).
- **Roles:** `mestre`, `direccio` y `admin`. Dirección y administración deciden lo mismo en las reglas (abrir la web
  del alumnado, 5.ª plaza, reabrir, cerrar trimestre); solo `admin` gestiona cuentas (alta, código, desbloqueo).
  «Tutor» no es un rol: sale de la clase.
  *Nota 2026-12-04 (confirmado por el usuario):* `admin` tiene **exactamente** los poderes de `direccio` en todas
  partes (elecciones de todas las clases con 4.ª/5.ª plaza, web del alumnado, trimestres, evaluar y consultar todo,
  validar informes, configuración, progreso, consola) más la gestión de cuentas. Una sola comprobación,
  `esDireccion` (= `direccio` o `admin`), en reglas, enrutador e interfaz; tests acción por acción
  (`packages/reglas-escenarios/test/roles.test.ts`, `apps/scenaris/test/api/roles.test.ts`). Un tutor (de
  cualquier rol) tiene su clase en «Assignar scenaris» aunque aún no tenga alumnado (`clasesParaElecciones`).
  *Excepción 2026-12-04 (confirmado por el usuario):* abrir y cerrar la web del alumnado es SOLO de `admin`
  (`esAdministracion`; ruta `POST /api/direccio/torns/:id/alumnat` con acceso `admin`), y solo desde Consòla › Web der
  alumnat. Dirección y administración SÍ registran elecciones con el turno cerrado (el profesorado no).
  *Ronda 3 (2026-12-04, CONFIRMADO por el usuario):* el turno tiene estado explícito `torns.estat` «Pròxim» ·
  «Dubèrt» · «Acabat» (migración 0006, compatible: `obert_alumnat` = «Dubèrt» sigue mandando al leer), que solo la
  administración cambia en Consòla › Torns (`POST /api/direccio/torns/:id/estat`). Profesorado y alumnado escriben
  elecciones solo en «Dubèrt». La dirección y la administración ven las mismas pantallas que el profesorado y,
  cuando hacen algo que un docente no podría (otra clase, turno no «Dubèrt», 5.ª plaza), la interfaz pide
  confirmarlo (motivo obligatorio en un turno no abierto y en la 5.ª plaza); la petición lleva `excepcio: true`
  (+ `motiuExcepcio`), sin ella el servidor responde 422, y queda en el registro. Sustituye a «siempre» de arriba.
  *Ciclos (ronda 3, CONFIRMADO):* `GET /api/estat` recorta el estado de cada docente a sus ciclos (`ciclosDe`:
  responsable de un escenario activo del ciclo o sustituto de quien lo es, tutor de una clase del ciclo, o
  responsable de una evaluación de un alumno del ciclo; `recortarACiclos`). La dirección y la administración, todo.
  *Evaluar como excepción (ronda 4, 2026-12-04, CONFIRMADO por el usuario):* lo mismo vale al EVALUAR: notas de
  rúbrica, barrar/tornar a dubrir una evaluación, absencias, texto compartido del 2.º trimestre y ajustes/validación
  de informes de un grupo o alumno del que la dirección no es responsable (ni sustituta) o tutora. La primera
  escritura en ese grupo pide «Confirmar era excepcion» (sin motivo) y no se vuelve a pedir en la sesión; tornar a
  dubrir (evaluación, turno de texto, informe) pide siempre motivo. El servidor exige `excepcio: true`
  (`poderes.ts`: `poderParticipacion`, `poderInforme`; 422 `MENSAJE_FORA_GROP`, `MENSAJE_FORA_TUTORIA_INFORME`,
  `MENSAJE_MOTIU_EXCEPCION`) y lo anota en el registro («Excepcion de direccion … · Excepcion confirmada (fòra des
  sòns grops | fòra dera tutoria | tornar a dubrir) · Motiu: …»). Ver no pide nada.
  *Trimestre barrat (ronda 4):* `trimestres.barrat_at` y `barrat_per` (migración 0007, compatible: columnas nulas)
  guardan cuándo y quién lo barró; al dubrir se vacían. La interfaz lo enseña en todas partes (candado y rayado en
  los selectores, banda «… barrat · sonque consulta», pantallas de solo consulta) y la consola lista lo pendiente
  antes de barrar (`pendientesCierre`).
  *Enlace elección → evaluación (2026-12-04):* siempre activo, sin interruptor; `GET /api/estat` repara en silencio
  las elecciones «Enregistrada» que ya se pueden enlazar (`repararEnlaces`).
- **Alumnado (ADR 0004):** solo usuario escolar, y **solo mientras la dirección tiene un turno abierto** (si no, la
  API ni mira el usuario y la web dice «barrada»). 5 fallos por usuario → pausa de 5 min y el doble después (hasta
  24 h), límites por IP, cookie aparte `__Host-scenaris-alumne` (`SameSite=Strict`, 30 min), datos mínimos
  (`vistaAlumno` del paquete), elección con hora en el registro y marca «alumne» para el tutor.
- **Estado filtrado por rol** (`GET /api/estat`): dirección, todo el curso (con usuarios escolares y registro);
  profesorado, su tutoría y el alumnado de sus escenarios (sin usuarios escolares), y solo de sus ciclos. Las
  elecciones del curso de sus ciclos (cupos: por clase y nivel, siempre dentro de un ciclo).
- **Media de bloque y área:** configurable (`configuracio.mode_mitjana`); por defecto «media de las medias de cada
  indicador», hasta que decida la dirección.

## Consecuencias y pendientes
- Textos y notas **no** van cifrados en la aplicación (D1 ya cifra en reposo); si la dirección lo pide, cifrar
  `versions_text.texte` e `informes.texte*` con una clave como `IBAN_CLAU` de la AEE (pendiente de decidir).
- PDF de informes: de momento «Imprimir» del navegador con estilos de impresión.
- Cambio de curso: regla hecha (`planCambioCurso`), falta la pantalla y la ruta.
- Despliegue y migración desde Zite: `docs/despliegue-scenaris.md` y fases 6–8 del plan.
