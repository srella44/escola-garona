# Evidéncies d'aprenentatge (app 5)

Web para que el alumnado de 4au a 6au documente lo aprendido. Decisión técnica: ADR 0023. Reglas:
`packages/reglas-evidencias/src/index.ts` (los campos de cada tipo están ahí; este documento los resume).

## Flujo del alumno (4 pasos y envío)
1. **Qué documentes?** Projècte · Scenaris · Prepauses scientifiques · Expèrts en lengües.
2. **Qui ès?** Nombre y apellidos, curso (4au/5au/6au), fecha (hoy por defecto), correo del maestro (opcional, del
   centro). Su propio correo lo pone Google.
3. **Eth tòn trabalh** (según el tipo) con foto: obligatoria salvo en Expèrts.
4. **Reflexions** (según el tipo) y grado de satisfacción (1–5 estrellas).
5. **Revisar y enviar**: la ficha A4 con el logo se ve entera; «Enviar era fiche» la guarda en Drive y la envía por
   correo. Después: «Descargar eth PDF», «Ua auta fiche» y, en proyectos, «Fiche n.º N d'aguest projècte».

En el ordenador la ficha se va rellenando al lado mientras escriben. El borrador se recuerda en el dispositivo.

## Los cuatro tipos
| Tipo | Documento | Trabajo | Reflexiones | Formato de la ficha |
|---|---|---|---|---|
| Projècte (cualquier tema; varias fichas por proyecto) | Carpeta d'aprenentatge | Nombre del proyecto, n.º de ficha, individual / pareja / grupo (+ compañeros), foto | Qué volem saber? · Qué è hèt? · Qué è aprés? · Coma auem trabalhat amassa? (si no es individual) · E ara, qué vòs saber? | Azul con cuadrícula, n.º de ficha en círculo, tarjetas |
| Scenaris | Itinerari personalizat | Escenario (10), actividad, foto | Las 4 de la hoja IP + error (opcional) | La hoja IP: escenario marcado en su color |
| Prepauses scientifiques (situación problema, caja de aprendizaje, centro de interés) | Carpeta d'aprenentatge | Centro de interés, situación problema, foto | Qué sabia abans? · Qué è hèt entà trobar era solucion? · Qué è aprés? · Entà qué me servís? · error (opcional) | Libreta verde, problema destacado, recorrido en 3 pasos, polaroid |
| Expèrts en lengües | Itinerari personalizat | Lengua (5), aspectos (Ortografia, Expression escrita/orau, Comprenença lectora/orau; varios), título, foto y audio opcionales | Qué è hèt? · Paraules o expressions naues · Qué m'a costat mès? · Coma ac poderia milhorar? | Lila con bocadillos, código de lengua, palabras como etiquetas, QR del audio |

## Drive y correo
- Carpeta raíz «Evidéncies d'aprenentatge» › curso escolar (`2026-27`) › curso (`5au`) › «Nom Cognoms».
- PDF: `Scenaris-Aina-Serra-Bonet-2026-12-06.pdf` (proyecto: con nombre y número de ficha). Audio: mismo nombre `.m4a`.
- Correo al alumno (y copia al maestro), desde la cuenta del centro, con el PDF adjunto y el enlace del audio.
