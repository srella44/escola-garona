# Despliegue · Evidéncies d'aprenentatge

La web del alumnado para documentar lo aprendido (ADR 0023, `docs/especificacions/evidencias.md`) es una **web app de
Google Apps Script**. Vive en una cuenta del centro, guarda los PDF en el Drive de esa cuenta y envía los correos
desde ella. No hay servidor propio ni base de datos.

**Estado (2026-12-06):** código listo y probado en el repositorio (`apps/evidencias/apps-script`). **Sin publicar:**
falta la cuenta del centro, que se creará cuando la dirección dé el visto bueno.

Nunca pegar en el chat ni en el repositorio la URL de la web app ni los ids de las carpetas: no son contraseñas, pero
no hace falta difundirlos.

## 0. Antes de empezar
- **Cuenta del centro** en Google Workspace de `escolagarona.com` (por ejemplo, una cuenta solo para esto). Tiene que
  ser del dominio: si no, Google no deja publicar la web «solo para el centro».
- **Ficheros actualizados:** si se han cambiado las reglas (`packages/reglas-evidencias`), ejecutar antes
  `npm run build -w @garona/evidencias`, que regenera `Regles.js`, `ReglesPagina.html` y `Logo.html`. Un test avisa si
  están desfasados.

## 1. Crear el proyecto
1. Entrar con la cuenta del centro en <https://script.google.com> › **Proyecto nuevo**. Ponerle de nombre
   «Evidéncies d'aprenentatge».
2. **Configuración del proyecto** (rueda dentada) › marcar **«Mostrar el archivo de manifiesto appsscript.json en el
   editor»**. Zona horaria: «(GMT+01:00) Madrid».
3. En **Editor**, crear estos ficheros y pegar en cada uno el contenido entero del fichero del repositorio
   (`apps/evidencias/apps-script/…`). El nombre se escribe **sin extensión**: Apps Script la pone sola.

   | En Apps Script | Tipo | Contenido de |
   |---|---|---|
   | `Codi` (sustituye a `Código.gs`) | Secuencia de comandos | `Codi.js` |
   | `Regles` | Secuencia de comandos | `Regles.js` |
   | `Index` | HTML | `Index.html` |
   | `ReglesPagina` | HTML | `ReglesPagina.html` |
   | `Logo` | HTML | `Logo.html` |
   | `appsscript.json` | (ya existe) | `appsscript.json` |

   `Regles` y `ReglesPagina` tienen nombres distintos a propósito: Apps Script no deja un `.gs` y un `.html` con el
   mismo nombre. `Logo.html` es una sola línea muy larga (la imagen); pegarla entera.
4. **Guardar** (icono del disquete).

> Para quien sepa usar la terminal: `clasp` (`npm i -g @google/clasp`, `clasp login`, `clasp create --type webapp
> --rootDir apps/evidencias/apps-script`, `clasp push`) sube los mismos ficheros sin copiar y pegar. El `.clasp.json`
> que crea lleva el id del script: no subirlo al repositorio.

## 2. Autorizar
1. En el editor, elegir la función `doGet` arriba y pulsar **Ejecutar**.
2. Google pide permisos: **Revisar permisos** › la cuenta del centro › **Permitir**. Son: ver y gestionar los ficheros
   de Drive, enviar correo como la cuenta y ver la dirección de correo de quien usa la web.
3. La ejecución acaba bien (devuelve la página). Si dice «Entra damb eth tòn compde», también es normal: el editor no es
   la web.

## 3. Publicar
1. **Implementar › Nueva implementación** › tipo **Aplicación web**.
2. Descripción: «v1». **Ejecutar como: Yo** (la cuenta del centro). **Quién tiene acceso: Cualquier usuario de
   escolagarona.com**.
3. **Implementar** y copiar la **URL de la aplicación web** (acaba en `/exec`). Esa es la dirección para el alumnado:
   ponerla en el Classroom o en un acceso directo en las tabletas.

## 4. Carpeta de Drive
- La primera ficha enviada crea en el Drive de la cuenta del centro la carpeta **«Evidéncies d’aprenentatge»** (y
  dentro: curso escolar › curso › alumno) y guarda su id en las **propiedades del script** (`CARPETA_ARREL`).
- **Compartir esa carpeta con el profesorado** (clic derecho › Compartir › tutores como «Lector»; o «Editor» si deben
  poder mover o borrar). Lo que se comparte en la carpeta raíz vale para todo lo que hay dentro.
- El alumnado **no** ve la carpeta: recibe su PDF por correo y lo puede descargar al acabar.
- Opcional: usar una carpeta que ya exista (también en una unidad compartida). Copiar su id (lo que va después de
  `folders/` en la dirección) y, en **Configuración del proyecto › Propiedades del script**, añadir `CARPETA_ARREL` con
  ese id. La cuenta del centro tiene que poder editar esa carpeta.
- `DOMINI` (también en Propiedades del script) solo hace falta si un día cambia el dominio; por defecto,
  `escolagarona.com`.

## 5. Audio de Expèrts
- El audio se guarda en la carpeta del alumno y se comparte como **«Cualquier persona con el enlace»** para que el QR de
  la ficha funcione en cualquier móvil (decisión del usuario: «Quien sea»).
- Si la consola de administración de Google del centro **no deja compartir fuera del dominio**, la web lo comparte solo
  con el dominio: el QR entonces solo abre el audio con una cuenta de `escolagarona.com`. Para permitirlo:
  <https://admin.google.com> › Aplicaciones › Google Workspace › Drive y Documentos › **Configuración de uso
  compartido** › en la unidad organizativa de la cuenta del centro, permitir compartir fuera de `escolagarona.com`.
  Basta con la unidad de la cuenta del centro; no hace falta abrirlo al alumnado.

## 6. Probar (con datos inventados)
1. Abrir la URL con **una cuenta de alumno de prueba** (o la del maestro): arriba debe salir «As entrat damb …@escolagarona.com».
2. Hacer una ficha de cada tipo con un nombre inventado (por ejemplo, «Aina Serra Bonet»), una foto cualquiera y, en
   Expèrts, un audio corto. Poner el correo de un maestro en la copia.
3. Comprobar: llega el correo al alumno y la copia al maestro, con el PDF adjunto; el PDF se ve bien y con el logo; está
   en Drive en «Evidéncies d’aprenentatge › 2026-27 › 5au › Aina Serra Bonet»; el QR del audio abre el audio desde un
   móvil sin sesión iniciada; el botón «Baishar eth PDF» descarga el fichero.
4. Abrir la URL **con una cuenta de fuera del centro** (Gmail personal): Google no debe dejar entrar.
5. **Borrar las fichas y carpetas de prueba** del Drive.

## 7. Actualizar
1. Cambiar el código en el repositorio (y `npm run build -w @garona/evidencias` si se tocaron las reglas); `npm test`.
2. Pegar en Apps Script los ficheros que hayan cambiado.
3. **Implementar › Gestionar implementaciones** › lápiz › Versión: **Nueva versión** › Implementar. Así **la URL no
   cambia**. (Con «Nueva implementación» saldría una URL nueva.)
4. Si se añaden permisos nuevos en `appsscript.json`, volver a autorizar (paso 2).

## Límites
- Correo: la cuota diaria de la cuenta de Workspace (1.500 destinatarios al día). Si se acaba, la ficha se guarda igual
  en Drive y la web avisa de que el correo no se ha enviado.
- Cada alumno puede enviar como máximo 20 fichas por hora. PDF hasta 8 MB; audio hasta 15 MB.
