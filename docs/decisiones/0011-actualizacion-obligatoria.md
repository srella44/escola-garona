# 0011 · Actualización obligatoria de las apps

Fecha: 2026-12-01 · Estado: hecho en la AEE y en Scenaris (profesorado y web del alumnado); Bibliotèques, pendiente (aún sin versión conectada)

## Contexto
Con las apps en producción se seguirá publicando. Una PWA instalada o una pestaña abierta durante días puede seguir ejecutando la versión vieja: reglas, validaciones y formatos de petición antiguos. El usuario quiere que monitores y profesorado estén **obligados** a pasar a la versión nueva.

## Decisión
Paquete común **`packages/actualizacion`** (`@garona/actualizacion`), con tests, para todas las apps:
- `index.ts` (puro): id de build, comparación, espera entre reintentos, registro anti-bucle y textos en aranés.
- `vite.ts`: plugin que da a cada build un **id único** (`AAAA.MM.DD-HHMMSS[-commit]`, UTC; commit de `CF_PAGES_COMMIT_SHA`), lo define en el cliente (`__BUILD_ID__`) y escribe **`version.json`** (`{"versio": id}`) junto a la página. La demo no lo escribe.
- `servidor.ts`: la API lee la versión desplegada de **su propio `/version.json` por el enlace `ASSETS` de Pages** (estáticos y funciones de un despliegue van juntos), una vez por instancia; sin ficheros generados en el código ni variables que mantener. Si la petición trae `X-Version` y no coincide → **409 `{error: 'VERSION', missatge, versio}`** antes de nada (también al entrar y en las lecturas): un cliente viejo nunca escribe con lógica vieja. Sin cabecera (descargas con enlace, scripts) o sin `version.json` (desarrollo, pruebas) no se comprueba.
- `navegador.ts`: el cliente manda `X-Version` en cada llamada y mira `/version.json` (sin caché) al arrancar, al volver a la app (`focus`, `visibilitychange`, `online`, `pageshow` —página recuperada de la caché atrás/adelante de Safari—; como mucho cada 5 s) y cada 5 minutos. Cualquier versión distinta (también una vuelta atrás) obliga a actualizar.
- `react.tsx`: **pantalla completa que no se puede cerrar**, «Ia ua version naua» / «Entà seguir, cau actualizar era aplicacion.» / «Es cambis son sauvadi.» y un solo botón, «Actualizar ara». Estilos en línea por CSSOM (sin `<style>`: la CSP no lo deja) con los colores de cada app.

«Actualizar ara»: mensaje `saltar-espera` al service worker en espera, `update()`, borrar las cachés de la carcasa de la app y recargar. La página va «red primero», así que la recarga trae la nueva.

**Sin bucles:** antes de recargar se apunta en `sessionStorage` a qué versión se iba. Si tras recargar sigue llegando otra (propagación de la CDN), se ve «Actualizant…» y se reintenta solo con espera creciente (2, 4, 8… hasta 60 s); el botón deja reintentar ya. En cuanto coincide, se borra el registro.

**Trabajo sin sauvar:** si hay un guardado en curso, el botón dice «Acabant de sauvar…» y espera. Las pantallas con cambios locales sin sauvar (el pase de lista de la AEE) lo declaran (`useSinSauvar`) y la pantalla avisa «Es cambis d’aguesta pantalla que non as sauvat se perderàn.» en lugar de «Es cambis son sauvadi.». Un 409 VERSION nunca se enseña como error genérico ni como «conflicto»: solo la pantalla.

**Service worker:** cada build registra `/sw.js?v=<id>`; el SW toma el nombre de su caché del id (`aee-carcasa-<id>`) y al activarse borra las demás. Ya no hace falta cambiar a mano `VERSION` en `sw.js`.

## Alternativas descartadas
- Módulo generado en `functions/` durante el build: rompe `typecheck` y los tests en un checkout limpio y obliga a ignorar un fichero de código.
- Variable de entorno de Pages con la versión: hay que acordarse de cambiarla en cada despliegue.
- Aviso discreto («hay una versión nueva») sin obligar: el usuario quiere obligar; y el servidor rechaza igualmente la app vieja.
- Guardar el pase de lista sin sauvar en el almacenamiento del navegador para recuperarlo tras recargar: más complejidad y datos del alumnado en el dispositivo; se avisa en su lugar.

## Consecuencias
- Cada despliegue saca de la versión vieja a todo el mundo a la primera llamada a la API o en menos de 5 minutos.
- Lo que una app vieja intente guardar en ese momento se rechaza (409) y hay que repetirlo tras actualizar.
- E2E de la AEE: app vieja (X-Version de otro build) → 409 al entrar y al sauvar, pantalla y «Actualizar ara»; despliegue nuevo simulado (otro `version.json`) → pantalla al volver a la app y «Actualizant…» hasta que llega.
- Scenaris y Bibliotèques: integrar el paquete (plugin en `vite.config.ts`, `X-Version` en su `pedir`, `rechazoPorVersion` en su enrutador, `<PantallaActualizacion>` y `/sw.js?v=`).
