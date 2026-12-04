# 0012 · Scenaris: consola de gestión completa y carátulas de los escenarios

Fecha: 2026-12-01 · Estado: propuesta (pendiente de confirmar con el usuario los puntos marcados)

## Contexto
La administración gestiona todo desde «Mès › Consòla» y no encontraba altas y cambios de alumnado (ni la
importación), cuentas del profesorado, tutorías, responsables de cada escenario ni el catálogo. Además quiere
poner el cartel de cada escenario (los pósteres de la escuela) como carátula, también en la web del alumnado.

## Decisión
- **Consòla = lista de secciones** (Alumnat, Professorat, Tutories, Scenaris, Web der alumnat, Trimèstres,
  Progrès, Configuracion), cada una con su estado en una línea; dentro, «← Consòla» y una fila de accesos a las
  demás. Ediciones en hojas inferiores; la ficha de un escenario es una pantalla con barra de guardar fija.
- **Reglas en el paquete** (`gestion.ts`, `importacion.ts`): `guardarAlumno` (alta, cambio y traslado de clase),
  `alternarBajaAlumno`, `previaImportacion`/`importarAlumnos`, `asignarTutor`, `asignarResponsables`,
  `guardarEscenario`, `cambiarCaratula`, `fijarFormaCaratula`, `validarCaratula` (tipo por los bytes),
  `limpiarDocente`, `motivoNoBaja`, `motivoNoCambioRol`. Todo queda en el registro de solo añadir.
- **Permisos en el servidor:** alumnado, tutorías, responsables, escenarios y carátulas → `direccio` o `admin`;
  cuentas del profesorado (alta, nombre y rol, baja, código, desbloqueo) → solo `admin` (ADR 0009). «Restablir
  eth PIN» = código de activación nuevo (anula el PIN y cierra sesiones). Nadie se quita su propia
  administración ni se queda el centro sin ella; no se da de baja a quien aún es tutor o responsable.
- **Alumnado:** apellidos aparte (`alumnes.cognoms`, migración `0003`; las filas antiguas lo tienen todo en `nom`).
  Usuario escolar propuesto como el del correo: inicial + «.» + primer apellido + año de nacimiento del nivel
  («a.serra2017»); si está cogido, «ar.serra2017» y después «a.serra2017b»… Único en toda la base (índice
  único; el servidor mira también bajas y otros cursos). La baja es `actiu = 0` (se conserva todo, revoca la
  sesión del alumno). El alumno solo ve «Nòm I.» en su web.
- **Importación:** Excel (.xlsx, con el mismo lector que la AEE, `read-excel-file`, cargado solo en esa hoja) o
  CSV, en fichero o pegado; vista previa calculada por el servidor (errores, repetidos en el fichero, ya
  existentes) y «Importar N» crea solo las filas buenas en un lote.
- **Importación del profesorado** (2026-12-04, solo administración): mismo camino que la del alumnado
  (`importacionDocentes.ts`, `POST /api/admin/docents/importar`): columnas nombre, apellidos, usuario (o correo), rol,
  tutoría y escenarios con etapa; las cuentas existentes no se tocan; avisos (clase con tutor, escenario con dos
  responsables) sin bloquear la cuenta. Los códigos de activación se piden después, uno por petición (un PBKDF2 por
  petición: límite de CPU de los Workers), y se muestran una sola vez (copiar / CSV generado en el navegador).
- **Responsables:** se mantienen **por escenario y etapa** (lo que dice la especificación; el catálogo es del
  centro, no del curso), **para todo el curso escolar** (no cambian por trimestre ni turno; confirmado por el
  usuario el 2026-12-01). Las bajas temporales no los cambian: ver ADR 0013. Cada evaluación guarda sus responsables al crearse; al cambiarlos se puede (por
  defecto sí) pasar los nuevos a las evaluaciones aún abiertas de trimestres no barrados; las acabadas no cambian.
- **Carátulas:** tabla `caratules` en D1 (una por escenario, WebP/JPEG/PNG ≤ 600 kB, tipo comprobado por los
  bytes, `versio` = SHA-256 → ETag). La interfaz reduce el cartel antes de subirlo (1200 px, ~300 kB, WebP; JPEG
  si el navegador no codifica WebP). `GET /api/caratules/:id?v=versio` solo con sesión (docente o alumno),
  `private, max-age=31536000, immutable` con la versión en la URL, 304 con `If-None-Match`, CSP `sandbox`.
  La CSP de la app no cambia (`img-src 'self'`; en la demo, `blob:`).
- **Componente `Caratula`** con `forma` «adhesiu» (pegatina orgánica, por defecto), «polaroid» (cinta) y «arc»
  (ventana en arco): el cartel llena la forma (`cover`, centrado) y toma su silueta (actualizado en dic. 2026:
  antes se veía entero con `contain`, como un rectángulo dentro de la forma, y quedaba peor); sin cartel, ilustración SVG generada con el color y el icono. La forma es de todo el centro
  (`configuracio.forma_caratula`). Se usa en la ficha del escenario, el catálogo, «Scenari», las tarjetas de
  elección y como protagonista de las tarjetas de la web del alumnado.

## Consecuencias
- Aplicar `migrations/escola/0003_consola_caratules.sql` al desplegar.
- Confirmado (2026-12-01): responsables por escenario y etapa, para todo el curso. El usuario escolar lo traerá el
  fichero de importación (columna de usuario, ver `importacion.ts`); el propuesto solo rellena celdas vacías.
- Por confirmar: forma por defecto «adhesiu»; la baja del alumnado no borra nada.
- *2026-12-04:* confirmado por el usuario que «Es mèns scenaris» puede salir vacío (quien no es responsable de nada) y
  que dirección y administración registran elecciones con el turno cerrado. La Consòla es una sola entrada del menú
  que abre «Seccions»; el interruptor del enlace desaparece (enlace automático, ADR 0009).
