# 0023 · Evidéncies d'aprenentatge: web dentro de Google (Apps Script)

Fecha: 2026-12-06 · Estado: aceptada por el usuario (falta crear la cuenta del centro, con el visto bueno de la dirección)

## Contexto
Después de un proyecto, Scenaris, una prepausa scientifica o Expèrts en lengües, el alumnado de 4au a 6au documenta lo
aprendido en una hoja: Projèctes y Prepauses van a la *Carpeta d'aprenentatge*; Scenaris y Expèrts, al *Itinerari
personalizat*. Se quiere un formulario sencillo que rellene la hoja con el logo, la envíe en PDF al correo del alumno
(y, si quiere, al del maestro) y la guarde en Drive por curso escolar › curso › alumno. Expèrts puede llevar un audio,
con un QR en la ficha. Referencia: el formulario «Documentació Maker» del CESIRE. Se aprobó antes un prototipo
(artefacto) con los cuatro formatos.

## Decisión
- **Web aparte** (no dentro de Scenaris), servida por **Google Apps Script** desde una **cuenta del centro**
  (`@escolagarona.com`, propietaria de la carpeta y remitente de los correos). Publicación «Ejecutar como: yo» y
  «Acceso: cualquier usuario de escolagarona.com».
- **Identidad por Google**: el alumno entra con su cuenta escolar; el servidor toma el correo de
  `Session.getActiveUser()` y no del formulario. Nadie puede enviar en nombre de otro ni desde fuera del centro.
- **Reglas en un paquete con tests** (`packages/reglas-evidencias`): campos de cada tipo, validación, ruta de Drive,
  nombres de archivo, límites y texto del correo. Un generador (`apps/evidencias/scripts/construir.ts`) las convierte
  en un objeto global para el servidor (`Regles.js`) y para la página (`ReglesPagina.html`): **el servidor valida siempre con
  el mismo código** que ayuda en la página. Un test comprueba que los ficheros generados están al día.
- **PDF en el navegador** (html2canvas + jsPDF, el diseño aprobado del prototipo). El servidor comprueba que es un PDF
  y su tamaño, y valida los datos; no puede comprobar que el dibujo corresponde a los datos (riesgo aceptado: es la
  evidencia del propio alumno, identificado por Google).
- **Drive**: raíz «Evidéncies d'aprenentatge» › `2026-27` › `5au` › alumno. La carpeta del alumno se reconoce por su
  correo (descripción de la carpeta), no por el nombre que escribe. Bloqueo de script al crear carpetas.
- **Audio** (solo Expèrts): se sube antes que el PDF, se comparte «cualquiera con el enlace» (decisión del usuario: que
  lo puedan escuchar las familias) y la ficha lleva su QR. Si el administrador de Google del centro no deja compartir
  fuera, queda «cualquiera del centro con el enlace» y la página sigue.
- **Límites**: 20 llamadas por hora y alumno (caché del script), audio ≤ 15 MB, PDF ≤ 8 MB, fecha del último año.
  Cuota de Gmail del script (Workspace: unas 1500 al día): si se acaba, la ficha se guarda igual y la página lo dice.

## Alternativas descartadas
- **Web en Cloudflare + script de Google como almacén**: el alumno escribiría su correo a mano (cualquiera podría usar
  el de otro), y el plan gratuito de Workers (10 ms de CPU) no da para mover fotos y audios grandes.
- **Cuenta de servicio de Google Cloud**: necesita proyecto, claves y delegación de dominio; nada que ganar aquí.
- **Guardar en el Drive de cada alumno**: las fichas quedarían repartidas y el profesorado no las tendría ordenadas.

## Consecuencias
- No hay base de datos ni Cloudflare para esta app. El número de ficha de un proyecto se recuerda por dispositivo.
- La carpeta es de la cuenta del centro: el alumno recibe el PDF por correo (no ve la carpeta). Los tutores la ven si
  se les comparte (por curso escolar o por curso).
- Actualizar la app = volver a pegar los ficheros de `apps/evidencias/apps-script` y publicar una versión nueva
  (pasos en `docs/despliegue-evidencias.md`).
