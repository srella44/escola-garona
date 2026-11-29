# 0003 · Quioscos de biblioteca en Raspberry Pi (modo quiosco)

Fecha: 2026-11-29 · Estado: aceptada (contexto confirmado por el usuario); detalles de hardware pendientes

## Contexto
Cada biblioteca (4au y generau) tiene una Raspberry Pi con Chromium en modo quiosco que muestra la pantalla de préstamo. El lector de códigos de barras USB actúa como teclado.

## Decisión
- **Ruta propia y ligera** para el quiosco (`/quiosc/<biblioteca>`), separada del catálogo y de la consola: poco JavaScript, sin animaciones pesadas; los fondos (degradado, estrellas, montañas) en CSS/SVG estático para que una Pi modesta vaya fluida.
- **Dispositivo autorizado:** al instalar, la consola genera un código de alta de un solo uso; la Pi lo canjea por un token de dispositivo guardado en el propio navegador. Sin token válido, el quiosco no muestra datos. Desde la consola se puede revocar.
- **Lector USB:** un campo siempre enfocado recoge lo que escribe el lector (termina en Enter). El teclado en pantalla solo aparece al tocar «Escriuer eth còdi».
- **Pantalla completa y sin salida:** sin barra del navegador, sin menú contextual, sin zoom con gestos, sin selección de texto; tamaños táctiles grandes.
- **Privacidad:** los datos del lector se borran tras 90 s de inactividad y al terminar cada operación. Nada personal en el almacenamiento del navegador salvo el token del dispositivo.
- **Red caída:** aviso claro («Sense connexion») y bloqueo de préstamos hasta que vuelva; nunca préstamos sin confirmar por el servidor.
- **Arranque automático:** la Pi arranca directamente en Chromium `--kiosk` apuntando a la URL del quiosco; recarga diaria programada para aplicar actualizaciones.

## Usuarios: alumnado (confirmado 2026-11-29)
- El quiosco lo usan **niños**: la pantalla de inicio muestra siempre **4 botones grandes** (Prèstec, Retorn, Catalòg, Estat) y cada uno abre un flujo guiado de pocos pasos muy claros. Escanear desde el inicio es solo un atajo.
- **La consola nunca es accesible desde el quiosco**: ni enlaces ni botones ni pistas. El personal la usa en otro dispositivo con inicio de sesión. Para mantenimiento en la propia Pi hay un gesto oculto con PIN de personal que solo permite recargar, cambiar de biblioteca o salir.

## Pendiente de confirmar
Modelo de cada Raspberry Pi, pantalla (tamaño, resolución, táctil o no) y si hay teclado físico. Ajustan tamaños y efectos visuales.
