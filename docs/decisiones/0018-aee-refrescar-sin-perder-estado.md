# 0018 · AEE: refrescar los datos sin perder lo abierto, lo tecleado ni los filtros

Fecha: 2026-12-04 · Estado: hecho

## Contexto
La AEE pinta cada pantalla con lo último en caché y la refresca detrás (`apps/aee/src/datos.tsx`: `useLectura`,
`ConPantalla`); después de cada escritura, `generacion` cambia y las pantallas montadas se vuelven a leer; con
`mantener`, al cambiar de filtro, mes o búsqueda se sigue viendo lo anterior atenuado. En producción, al refrescar
se perdía lo que el usuario tenía abierto o tecleado (filas y hojas abiertas, filtros, búsqueda, grupos y
desplazamiento). Solo se había apañado para los grupos de «Familhes», subiendo su estado por encima de la lista.

Causas encontradas:
1. **`ConPantalla` cambiaba de envoltorio:** atenuado (`obsoleto`) devolvía `<div aria-busy>{…}</div>` y sin atenuar,
   el contenido a pelo. Al cambiar la forma del árbol, React vuelve a montar TODO lo de dentro, dos veces por cada
   búsqueda, filtro, semana o mes sin caché (al empezar a cargar y al llegar lo nuevo). Se perdía todo el estado de la
   pantalla (y el foco del buscador mientras se tecleaba).
2. **Pantallas que se desmontan para enseñar otra cosa:** el pase de lista (`App.tsx`) y la ficha de una familia
   (`VistaFamilias`) sustituían a la pantalla de la que se venía; al volver (normalmente tras sauvar) se montaba de
   cero: otra semana o mes, filtros y filas cerrados y arriba del todo.
3. **Copias de un elemento en el estado** (hojas de sesión con el objeto `Sesion`): tras refrescar enseñaban lo de
   antes; y lo abierto que ya no existía se quedaba «abierto» para cuando volviera a salir.
4. **Registre:** al refrescar se perdían las páginas cargadas con «Mès entrades».

## Decisión
- **`ConPantalla` pinta siempre el mismo envoltorio** (una caja; solo cambian la clase de atenuado y `aria-busy`):
  refrescar sustituye los datos en su sitio y nada de dentro se vuelve a montar. Refrescar nunca vacía lo que se ve
  (ni tras escribir ni si la lectura falla). Es el arreglo central: vale para todas las pantallas.
- **Lo que tapa una pantalla va encima y la deja montada (oculta con `hidden`)**: el pase de lista y la ficha de
  familia. Al volver, la pantalla está como se dejó, con los datos ya refrescados, y en el mismo desplazamiento. El
  aviso con la hoja abierta (`Toast`) solo mira hojas visibles.
- **Lo abierto se guarda por id y se mira en los datos frescos.** `useCerrarSiDesaparece(abierto, existe, cerrar)`
  cierra con calma la fila u hoja cuyo elemento ya no está (eliminado, archivado, tarea resuelta): Activitats,
  Familhes (fila y ficha), Monitors (fila y ficha), Pagaments, Inici («Per hèr»), Sessions y Es mies classes (hojas
  de sesión, ahora por id), ficha de alumno (inscripciones y cargos).
- **Lo que depende de los datos se ajusta en vez de reiniciarse:** Calendari empieza de cero lo marcado solo cuando
  llegan los datos de OTRA temporada (no al pedirla); Assisténcia conserva el alumno elegido mientras siga en el
  periodo; Registre conserva las páginas cargadas al refrescar (`fusionarRegistro`, sin huecos: si no empalma, solo la
  página nueva).
- El estado de los grupos de «Familhes» vuelve a la lista (ya no hace falta subirlo).

## Consecuencias
- Tests: `apps/aee/test/refresco.test.tsx` (con `happy-dom`, dependencia de desarrollo nueva): una escritura y un
  refresco con `mantener` no vuelven a montar nada ni pierden la fila abierta ni el texto; lo abierto que desaparece
  se cierra; un refresco que falla no quita nada; `fusionarRegistro`. e2e: la fila de una actividad sigue abierta
  tras escribir; «Es mies classes» conserva mes y desplazamiento al volver del pase de lista; «Familhes» conserva la
  búsqueda y la fila abierta al volver de la ficha tras sauvar.
- La pantalla oculta bajo el pase de lista o la ficha también se relee tras cada escritura (una lectura más).
- Un cambio de pantalla desde el menú (`nav.ir`) sigue empezando de cero, como antes.
