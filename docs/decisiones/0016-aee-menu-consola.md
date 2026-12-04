# 0016 · AEE: menú como el de Scenaris (lo de cada monitor / Consòla) e inicio nuevo

Fecha: 2026-12-04 · Estado: hecho

## Contexto
El usuario (administrador que también es monitor) no veía claro en el menú de la AEE qué era de monitor y qué era
consola de administración («Inici · Familhes · Sessions · Mès», con todo lo demás mezclado en «Mès») y pidió que se
pareciera al de Scenaris, donde sí queda claro. El inicio, en la tableta apaisada, era una columna estrecha con mucho
vacío. Después pidió que la interfaz entera tomara parecido con la de Scenaris, «manteniendo las distancias».

## Decisión
- **Misma estructura que el menú del profesorado de Scenaris**, con la identidad de la AEE (logo, verde, Lato):
  barra superior en todas las anchuras (logo, rótulo «Consòla» cuando se está en ella, curso y avatar), barra lateral
  debajo (`w-72`) y barra inferior en el móvil con el botón de la acción del día en el centro (cuadrado redondeado
  girado, como Scenaris; sigue siendo el ÚNICO naranja).
- **Arriba, lo de cada monitor** («Es mies classes»: Inici y Es mies classes; «Passar lista», el botón grande).
  **Una línea y la Consòla** (lila #5b43a8, ni el verde de la AEE ni el naranja): UNA entrada «Consòla» que abre la
  página de secciones y, debajo, sus grupos de colores, cerrados por defecto (se abre el de la pantalla actual; lo
  abierto se recuerda en el aparato). Quien no es de la administración no ve la Consòla en ninguna parte.
- **Grupos de la Consòla** (`apps/aee/src/menu.tsx` · `GRUPOS_CONSOLA`): Familhes e crubaments (Familhes, Tarifes
  dera temporada) · Classes e monitors (Sessions, Activitats, Monitors, Substitucions temporaus, Pagaments) ·
  Temporada (Calendari escolar, Nau cors, Identitat dera AEE) · Consultes (Informes, Assisténcia, Registre de cambis).
  Importar, documentos de pago y fichas siguen dentro de sus pantallas. En cada sección, encima, «‹ Consòla» y la fila
  de accesos a las demás (como `CabeceraConsola` de Scenaris).
- **Móvil:** monitor: Inici · [Passar lista] · Es mies classes. Administración: Inici · Es mies classes (o Familhes
  si no da clases) · [Passar lista / Crubar] · **Consòla** (lila) · **Mès** (cajón con el menú completo, la Consòla
  separada por una línea).
- **Pantallas (no hay URL; la vista es estado):** «mas» pasa a llamarse «consola» y se sigue aceptando; «ara» de la
  administración lleva a «inici» (que ya lleva su clase). Nada queda inaccesible (lo comprueba el e2e).
- **Inicio:** saludo como Scenaris («Bon dia, Pau!» + «AEE · fecha · hora» en versalitas), dos columnas desde 1024 px.
  Monitor: tarjeta «Ara» del color de la actividad (las actividades no tienen color: `colorActividad(id)` elige uno
  fijo de una paleta sin naranja) con su inicial en una pastilla girada, hora, grupo, inscritos y barra de lo marcado;
  sin clase hoy, un vacío amable con la próxima clase. Al lado, el mes (lo ganado, clases y horas) y las próximas
  clases. Administración: «Per hèr» en tarjetas redondas y cuatro teselas con cifras reales (alumnado inscrito hoy,
  por cobrar, cobrado este mes, clases y coste del mes). Administración + monitor: bloque «Es mies classes» y bloque
  «Consòla», con su clase primero los días que tiene clase y después de «Per hèr» los otros días (como antes).
- **«Passar lista» no se repite en el inicio** (decisión anterior que el e2e protege): la tarjeta «Ara» solo informa.
- **Cifras nuevas sin cargar tablas:** `GET /api/admin/inici` devuelve `cifras` con un `COUNT` (misma cuenta que
  `cifrasInscripcion` de `@garona/reglas-aee`, con test que compara servidor y regla).
- **Sin paquete compartido de interfaz por ahora:** Scenaris y la AEE tienen temas Tailwind distintos y Scenaris
  cambia a diario; se ha copiado el patrón (clases `menu-g-*`, `nav-baix`, `nav-fab`, `ara`) y no el código. Si una
  tercera app lo necesita (Bibliotèques), sacar `MenuLateral` a un paquete con los colores por variables CSS.
