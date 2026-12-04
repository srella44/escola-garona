# 0020 · AEE: cara de monitor y cara de la Consòla (interruptor); menús sin repeticiones

Fecha: 2026-12-04 · Estado: hecho (pedido por el usuario)

## Contexto
Con datos reales (462 alumnos, 195 inscripciones, 124 familias por cobrar), el inicio de quien es administrador y
monitor mezclaba las dos cosas: «Per hèr» con «Crubar 124 familhes · 24.460,00 €» y «22 configuracions per acabar»,
cuatro teselas de la administración y, debajo, «Es mies classes». El usuario pidió separar la parte de monitor de la
de administración y tener en las dos los menús bien organizados y sin repeticiones (como hizo Scenaris, ADR 0019).
Después añadió: «un interruptor que cambie de cara entre monitor y admin puede estar bien».

## Decisión
- **«Inici» (pantalla `ara`) es el inicio de monitor de TODO el que da clases**, administración incluida: tarjeta
  «Ara» (o la próxima clase), «Aué tanben», «Per hèr» de monitor (listas de días anteriores sin pasar, con «Passar» a
  un toque, y las clases que sustituye estos días; las de hoy no se repiten), el mes (lo ganado, clases y horas) y
  las próximas clases. Nada de la administración.
- **Todo lo de la administración, en la página de la Consòla:** la carpeta plegable «Pendents dera consòla» (cerrada
  por defecto, con el total y una línea de resumen; abierta, las tareas agrupadas como la Consòla —Familhes e
  crubaments, Classes e monitors, Temporada— con sus acciones rápidas; abierta o cerrada se recuerda en el aparato,
  `aee-consola-pendents`), las cuatro teselas de cifras y, debajo, las secciones. Las listas de hoy sin pasar que salen
  en la carpeta son todas (también las propias: en la cara de la Consòla no se ve «Inici»).
- **Interruptor de cara «Monitor | Consòla»** en la barra superior, junto al avatar, en todas las anchuras, solo para
  quien es administración Y monitor. Cambia la app entera: la cara de monitor tiene exactamente los menús de un
  monitor (Inici, Es mies classes, [Passar lista]) y la de la Consòla exactamente los de la administración sin clases
  (Consòla y sus secciones, [Crubar], «Mès»), con el acento lila (borde de la barra superior). Así ninguna superficie
  mezcla las dos cosas y no hay una entrada más: el interruptor sustituye a tener las dos en el menú. La última cara se
  recuerda en el aparato (`aee-cara`; por defecto, monitor). Un enlace a una pantalla de la otra cara (p. ej.
  «Pagaments» desde la carpeta) cambia de cara solo. En la cara de la Consòla no sale «Passar lista»: la acción del
  día es «Crubar», como para la administración sin clases (sigue habiendo UN solo botón naranja); para pasar lista,
  el interruptor (o la lista de hoy desde la carpeta). Monitor sin administración y administración sin clases no ven
  el interruptor.
- **La administración que no da clases entra directamente en la Consòla** (es su inicio; no tiene «Inici» ni «Es mies
  classes»). Se ha preferido a dejar un «Inici» con un aviso que lleve a la Consòla: un toque menos y ninguna
  pantalla casi vacía. La vista antigua «inici» se sigue aceptando y lleva al inicio de cada uno.
- **Cada destino, una vez por superficie del menú** (`apps/aee/src/navegacion.ts`, con tests):
  - Barra inferior (móvil), por cara: monitor `Inici · [Passar lista] · Es mies classes`; Consòla
    `Consòla · [Crubar] · Mès`. El botón central es el único naranja.
  - «Mès» (cajón): SOLO las secciones de la Consòla por grupos (antes repetía Inici, Es mies classes, Consòla y el
    perfil).
  - Barra lateral, por cara: bloque de monitor (Inici, Es mies classes) o Consòla y sus grupos.
    Sin el perfil al pie: el perfil (y «Barrar session») está una sola vez, en el avatar de la barra superior.

## Consecuencias
- Sin cambios en la API ni migraciones: la Consòla lee además la pantalla `inici` (`/api/admin/inici`), como antes
  el inicio. El comportamiento del ADR 0018 se conserva (la carpeta y las tareas viven dentro de `ConPantalla`, que
  no se vuelve a montar al refrescar; lo abierto que se resuelve se cierra con `useCerrarSiDesaparece`).
- `InicioAdmin.tsx` pasa a `PendentsConsola.tsx` (`ResumConsola`); desaparecen «Veir totes (N)» (la carpeta agrupa) y
  el orden «clase → Per hèr» del inicio mixto.
- Tests: `apps/aee/test/navegacion.test.ts` (inicio y vistas por rol, barra por cara, interruptor, cara recordada y
  sin almacenamiento); e2e (carpeta cerrada por defecto y recordada, total = filas, grupos, barra y cajón sin
  repeticiones por rol y cara, perfil una vez, nada de la administración en «Inici», interruptor y cara recordada).
