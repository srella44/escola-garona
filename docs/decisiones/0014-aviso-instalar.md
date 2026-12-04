# 0014 · Aviso para instalar las apps en la pantalla de inicio

Fecha: 2026-12-04 · Estado: hecho en la AEE y en la web del profesorado de Scenaris

## Contexto
El usuario quiere que, al abrir una app en un teléfono o una tableta, se explique cómo añadirla a la pantalla de
inicio (PWA: icono propio, pantalla completa, y la actualización obligatoria del ADR 0011 funciona igual).
La AEE ya tenía la detección (`beforeinstallprompt`, `instalada()`, `plataforma()`) y la explicación en el perfil.

## Decisión
- Dentro de **`@garona/actualizacion`** (el paquete de la PWA de todas las apps; no un paquete nuevo):
  `instalar.ts` (detección pura y «instalador» del navegador, con pruebas) e `instalar-react.tsx` (hoja
  `AvisoInstalar` y `PasosInstalar`, estilos en línea por CSSOM como la pantalla de actualizar). La lógica de
  `apps/aee/src/pwa.ts` se ha movido aquí; el perfil de la AEE usa los mismos pasos.
- **Cuándo sale:** al abrir la app en iPhone/iPad (también iPadOS, que se presenta como Mac táctil:
  `maxTouchPoints > 1`) o Android (teléfono o tableta), si NO se está usando ya instalada
  (`display-mode: standalone|fullscreen` o `navigator.standalone`). Nunca en el ordenador ni dentro de la app instalada.
- **Dónde no sale:** en la **demo** (un HTML suelto: instalarla no tiene sentido y taparía capturas y pruebas) ni en
  la **web del alumnado de Scenaris** (`/alumnat`: aparatos compartidos de la escuela). Los e2e usan Chromium de
  escritorio, así que tampoco les sale.
- **Contenido:** iPhone/iPad: Safari › Compartir (icono dibujado) › «Ahíger ara pantalha d’inici», avisando de que
  el aparato lo escribe en su lengua («Añadir a pantalla de inicio»); en otro navegador de iOS, que se abra en Safari.
  Android: botón «Installar» si el navegador lo ofrece (`prompt()`); si no, menú ⋮ › «Instalar aplicación» /
  «Añadir a pantalla de inicio».
- **Cerrar:** «Ara non» (también tocar fuera o Escape) → hasta la próxima vez que se abra (sessionStorage);
  «Non tornar a mostrar» → nunca más en ese aparato (localStorage). Todo el almacenamiento en try/catch.
- **Prioridad:** con otra versión desplegada no sale; «Ia ua version naua» va siempre encima (z-index mayor).
  Es una hoja de abajo que se quita con un toque; no tapa el acceso de forma permanente y devuelve el foco
  adonde estaba (p. ej. el campo del usuario).

## Alternativas descartadas
- Paquete nuevo solo para esto: más configuración (tsconfig, dependencias) para dos ficheros de la misma PWA.
- Aviso discreto en una esquina: en el teléfono tapaba el teclado del PIN; la hoja se quita con un toque.
- Que cada app escriba su propia hoja con Tailwind: duplicaría pasos y textos; cada app pasa sus colores, radio y logo.

## Consecuencias
- Bibliotèques (aún sin versión conectada) lo integrará con `crearInstalador` + `AvisoInstalar` al pasar a producción.
- Los nombres de las opciones del sistema van en castellano como ejemplo; dependen del idioma del aparato.
