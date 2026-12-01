# 0010 · Scenaris: rediseño «Pati de colors» y uso por tareas

Fecha: 2026-12-01 · Estado: aceptada (el usuario eligió la propuesta D entre cinco; le gustaban también B y C)

## Contexto
La primera interfaz de Scenaris usaba el petròli de la escuela y el lenguaje de la AEE. El usuario pidió una
identidad propia, distinta de la AEE, alegre para el alumnado de 9–12 años y cómoda para el uso diario del
profesorado, y cambios de uso: inicio que sabe en qué momento del curso estamos, menú por tareas, evaluar por
indicador, plazas visibles, color e icono por escenario y web del alumnado con celebración.

## Decisión
- **Estética D «Pati de colors»:** azul `#2B59C3`, naranja `#FF8A1F` (el único color de acción), amarillo `#FFD34D`,
  crema `#FFFAF1`, tinta `#26304A`; Nunito servida desde el propio sitio (`@fontsource/nunito`, solo latín y latín
  ampliado, 400–900); tarjetas muy redondas con borde de 2 px, manchas de color fijas en el fondo, pequeños giros en
  iconos (en la web del alumnado, también en las tarjetas). Cada nota con su color: 1 rojo · 2 ámbar · 3 verde · 4 azul.
  Más sobria en el profesorado (tarjetas rectas, giros solo en iconos); más juguetona en `/alumnat`.
- **CSP intacta:** solo clases; los colores de escenario llegan como variable `--esc` por CSSOM (`style`), que la CSP
  permite; confeti y animaciones en CSS, quietos con `prefers-reduced-motion`.
- **Color + icono por escenario en el modelo:** `Escenario.icono` (lista cerrada `ICONOS_ESCENARIO` en
  `packages/reglas-escenarios`) y columna `escenaris.icona` (migración `0002`, clave corta en minúsculas para no tener
  que migrar al añadir iconos; uno desconocido se ve como estrella). `emoji` se conserva como alternativa de texto.
- **Descriptores de nivel opcionales:** `Indicador.descriptores` (4 textos) y `indicadors.descriptors` (JSON de 4 o
  NULL, `CHECK` en la base). La pantalla solo enseña el botón «i» y la pulsación larga donde existen.
- **Menú por tareas, igual para todo el profesorado:** Inici · Alumnat · [Avalorar] (botón central naranja) · Informes ·
  Mès. La dirección también imparte escenarios: tiene el mismo menú y la misma pantalla de inicio; la gestión (web del
  alumnado, turnos, trimestres, cuentas, configuración y el **progreso por clase y docente**) está en «Mès › Consòla»,
  solo para dirección/administración.
- **«Ara» = `momentoDocente`** (regla pura con tests): turno abierto al alumnado con alumnos de mis clases sin escenario →
  elecciones; si no, mi siguiente trabajo (grupo de rúbrica o mi parte del texto del 2.º trimestre); si no, huecos de
  elección en trimestres abiertos; si no, al día.
- **Evaluar por indicador** (`rellenarBloqueGrupo`, `deshacerRelleno`, `progresoIndicador`, `siguienteIndicadorGrupo`,
  `notasEditables`): un indicador y todo el grupo (escenario · trimestre · turno, misma rúbrica). Cada nota sigue siendo
  una acción `notas` por evaluación: el servidor valida igual que antes (no hay endpoint nuevo). «Tot eth blòc a 3»
  rellena solo vacíos de las evaluaciones editables y se deshace (solo lo que aún tiene el valor puesto). El modo
  (por alumno / por indicador) se recuerda en el dispositivo.
- **Barra de acción fija abajo en la ficha y en «por indicador»** (sin barra de navegación en esas pantallas); la página
  deja sitio debajo: el botón «Barrar avaloracion» ya no tapa la última fila de notas.
- **«triar»** en toda la app (interfaz y mensajes del servidor). La ruta del alumnado pasa a `POST /api/alumnat/triar`
  (no estaba en producción). Valores guardados y claves no cambian.

## Consecuencias
- Aplicar `migrations/escola/0002_icona_descriptors.sql` al desplegar (se aplica solo con `wrangler d1 migrations apply`).
- Los iconos de la PWA (montañas sobre petròli) quedan provisionales hasta el logo definitivo.
- El build demo crece (Nunito y el logo de Prètzhèt van dentro del HTML).
