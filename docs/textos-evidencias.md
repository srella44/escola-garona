# Textos · Evidéncies d'aprenentatge

Todos los textos que ve el alumnado (pantalla, ficha PDF, correo y Drive), en el orden en que aparecen. La columna de
castellano da el sentido para revisar el aranés y servirá para el segundo idioma. Entre llaves, lo que se rellena solo.

Dónde se cambian: los campos de cada tipo, las listas y los mensajes de error en `packages/reglas-evidencias/src/index.ts`;
el resto en `apps/evidencias/apps-script/Index.html` (pantalla y ficha) y `Codi.js` (errores del servidor). Después,
`npm run build -w @garona/evidencias`.

## Dudas para la revisión
Diferencias que he visto al reunir los textos. No he cambiado nada:
1. Paso 1: la pestaña dice **«Qué documentes?»** y el título **«Qué vòs documentar?»**. Mejor una sola forma.
2. Expèrts: el formulario dice **«Paraules o expressions naues qu'è aprés»** y la ficha, **«Paraules e expressions naues»**.
3. **«entar alumnat»** (pantalla sin sesión): seguramente **«entà er alumnat»**.
4. **«daurir»**: las otras apps dicen **«dubrir»** («Tornar a dubrir»).
5. **«lhéger»**: las otras apps dicen **«liéger»**.
6. **«Seguent»**: en las otras apps aparecen «Seguent» y «Següent». Hay que elegir una.
7. **«Enrè»** (botón Atrás): las otras apps no lo usan. Revisar si es la forma buena.
8. Projècte mezcla personas: «Qué **volem** saber?» (nosotros), «Qué **è** hèt?» (yo), «E ara, qué **vòs** saber?» (tú). Si
   no es a propósito, unificar.
9. «Ès orgulhós/a (capinaut/a)…»: viene de la hoja IP de Scenaris. Revisar si se quiere dejar las dos palabras.

## Cabecera (todas las pantallas)
| Aranés | Castellano |
|---|---|
| Evidéncies d'aprenentatge | Evidencias de aprendizaje (también título de la pestaña) |
| Documenta çò qu'as aprés e crea era tua fiche | Documenta lo que has aprendido y crea tu ficha |
| Era tua fiche se va emplenant mentre escrives. | Tu ficha se va rellenando mientras escribes (encima de la vista previa) |
| Era tua fiche. | Tu ficha. (lo mismo, en la revisión) |
| Un moment… | Un momento… |

## Sin sesión del centro
| Aranés | Castellano |
|---|---|
| Entra damb eth tòn compte | Entra con tu cuenta |
| Aguesta pagina ei sonque entar alumnat dera escòla. Entra en Google damb eth tòn compte **@escolagarona.com** e torna a daurir era pagina. | Esta página es solo para el alumnado de la escuela. Entra en Google con tu cuenta @escolagarona.com y vuelve a abrir la página. |

## Pasos y botones
| Aranés | Castellano |
|---|---|
| 1. Qué documentes? · 2. Qui ès? · 3. Eth tòn trabalh · 4. Reflexions | 1. ¿Qué documentas? · 2. ¿Quién eres? · 3. Tu trabajo · 4. Reflexiones |
| Seguent | Siguiente |
| Enrè | Atrás |
| Veir era fiche | Ver la ficha |
| (opcionau) | (opcional) |
| \* | obligatorio |
| {N}/{máx.} | contador de letras |

## Paso 1 · Qué documentes?
| Aranés | Castellano |
|---|---|
| Qué vòs documentar? | ¿Qué quieres documentar? |
| Tria eth tipe de trabalh. | Elige el tipo de trabajo. |
| Projècte · Carpeta d'aprenentatge | Proyecto · Carpeta de aprendizaje |
| Scenaris · Itinerari personalizat | Escenarios · Itinerario personalizado |
| Prepauses scientifiques · Carpeta d'aprenentatge | Propuestas científicas · Carpeta de aprendizaje |
| Expèrts en lengües · Itinerari personalizat | Expertos en lenguas · Itinerario personalizado |

## Paso 2 · Qui ès?
| Aranés | Castellano |
|---|---|
| Qui ès? | ¿Quién eres? |
| Entres coma **{correo}**. Aciu recebràs era fiche. | Entras como {correo}. Aquí recibirás la ficha. |
| Nòm e cognoms | Nombre y apellidos |
| Cors | Curso (botones 4au · 5au · 6au) |
| Data | Fecha |
| Correu deth tòn mèstre o mèstra | Correo de tu maestro o maestra |
| S'ac escrives, tanben recebrà era fiche. | Si lo escribes, también recibirá la ficha. |

## Paso 3 · Eth tòn trabalh
Subtítulo: «{tipo} · {documento}» (p. ej. «Projècte · Carpeta d'aprenentatge»).

### Projècte
| Aranés | Castellano |
|---|---|
| Nòm deth projècte | Nombre del proyecto |
| Exemple: Projècte dera Val d'Aran | Ejemplo: Proyecto del Valle de Arán |
| Fiche n.º | Ficha n.º |
| Pòs hèr ua fiche nava cada còp qu’aprenes quauquarren nau. | Puedes hacer una ficha nueva cada vez que aprendes algo nuevo. |
| Coma trabalhes? | ¿Cómo trabajas? |
| Individuau · En parelha · En grop | Individual · En pareja · En grupo |
| Es tòns companhs | Tus compañeros (solo en pareja o grupo) |

### Scenaris
| Aranés | Castellano |
|---|---|
| Scenari | Escenario (lista de escenarios) |
| Activitat elaborada | Actividad elaborada |

### Prepauses scientifiques
| Aranés | Castellano |
|---|---|
| Centre d'interès | Centro de interés |
| Era situacion problèma | La situación problema |
| Quin problèma o quina pregunta auíem de resòlver? | ¿Qué problema o qué pregunta teníamos que resolver? |

### Expèrts en lengües
| Aranés | Castellano |
|---|---|
| Lengua | Lengua |
| Aranés · Catalan · Castelhan · Anglés · Francés | Aranés · Catalán · Castellano · Inglés · Francés |
| Qué as trabalhat? | ¿Qué has trabajado? |
| Pòs triar mès d’un. | Puedes elegir más de uno. |
| Ortografia · Expression escrita · Expression orau · Comprenença lectora · Comprenença orau | Ortografía · Expresión escrita · Expresión oral · Comprensión lectora · Comprensión oral |
| Títol deth trabalh | Título del trabajo |

### Foto (los cuatro tipos; opcional en Expèrts)
| Aranés | Castellano |
|---|---|
| Fòto deth tòn trabalh | Foto de tu trabajo |
| Ajustar ua fòto / Cambiar era fòto | Añadir una foto / Cambiar la foto |
| Pòs hèr-la ara medish damb era camèra o triar-la dera galeria. Vertical o orizontau: non se deforme. | Puedes hacerla ahora mismo con la cámara o elegirla de la galería. Vertical u horizontal: no se deforma. |
| Treir | Quitar |
| Fòto triada | Foto elegida (lector de pantalla) |

### Audio (solo Expèrts)
| Aranés | Castellano |
|---|---|
| Àudio | Audio |
| Ajustar un àudio / Cambiar er àudio | Añadir un audio / Cambiar el audio |
| Se guardarà en Drive e era fiche portarà un còdi QR entà escotar-lo. Màxim 15 MB. | Se guardará en Drive y la ficha llevará un código QR para escucharlo. Máximo 15 MB. |
| Treir | Quitar |

## Paso 4 · Reflexions
| Aranés | Castellano |
|---|---|
| Reflexions | Reflexiones |
| Pensa e respon damb es tues paraules. | Piensa y responde con tus palabras. |
| Grad de satisfaccion | Grado de satisfacción (5 estrellas) |
| {N} de 5 | {N} de 5 (lector de pantalla) |

### Projècte
| Aranés | Castellano |
|---|---|
| Qué volem saber? | ¿Qué queremos saber? |
| Qué è hèt? | ¿Qué he hecho? |
| Qué è aprés? | ¿Qué he aprendido? |
| Coma auem trabalhat amassa? | ¿Cómo hemos trabajado juntos? (solo en pareja o grupo) |
| E ara, qué vòs saber? | Y ahora, ¿qué quieres saber? |

### Scenaris (preguntas de la hoja IP)
| Aranés | Castellano |
|---|---|
| Coma m'è planificat? | ¿Cómo me he planificado? |
| Qué ei çò que mès m'a costat en procès d'elaboracion? | ¿Qué es lo que más me ha costado en el proceso de elaboración? |
| Qué ei çò que mens m'a costat en procès d'elaboracion? | ¿Qué es lo que menos me ha costado en el proceso de elaboración? |
| Ès orgulhós/a (capinaut/a) damb era tua creacion finau? Per qué? | ¿Estás orgulloso/a de tu creación final? ¿Por qué? |
| Qué è aprés d'un error? | ¿Qué he aprendido de un error? (opcional) |

### Prepauses scientifiques
| Aranés | Castellano |
|---|---|
| Qué sabia abans? | ¿Qué sabía antes? |
| Qué è hèt entà trobar era solucion? | ¿Qué he hecho para encontrar la solución? |
| Pensa ena caisha d'aprenentatge e enes activitats. | Piensa en la caja de aprendizaje y en las actividades. |
| Qué è aprés? | ¿Qué he aprendido? |
| Entà qué me servís çò qu'è aprés? | ¿Para qué me sirve lo que he aprendido? |
| Qué è aprés d'un error? | ¿Qué he aprendido de un error? (opcional) |

### Expèrts en lengües
| Aranés | Castellano |
|---|---|
| Qué è hèt? | ¿Qué he hecho? |
| Paraules o expressions naues qu'è aprés | Palabras o expresiones nuevas que he aprendido |
| Separa-les damb comes. | Sepáralas con comas. |
| Qué m'a costat mès? | ¿Qué me ha costado más? |
| Coma ac poderia milhorar? | ¿Cómo lo podría mejorar? |

## Revisar y enviar
| Aranés | Castellano |
|---|---|
| Revisa era tua fiche | Revisa tu ficha |
| S'ei tot ben, envia-la. Se guardarà en dossièr dera escòla e la recebràs per correu. | Si está todo bien, envíala. Se guardará en la carpeta de la escuela y la recibirás por correo. |
| Enviar era fiche | Enviar la ficha |
| Corregir | Corregir |
| Guardant er àudio… | Guardando el audio… |
| Creant eth PDF… | Creando el PDF… |
| Enviant… | Enviando… |

## Hèt!
| Aranés | Castellano |
|---|---|
| Hèt! | ¡Hecho! |
| Era tua fiche de {tipo} ei guardada en dossièr dera escòla. | Tu ficha de {tipo} está guardada en la carpeta de la escuela. |
| S'a enviat a {correo} e {correo} | Se ha enviado a {correo} y {correo} |
| Correu | Correo |
| Uei non s'a pogut enviar eth correu (limit de Google). Era fiche ei guardada; descarga-la se la vòs ara. | Hoy no se ha podido enviar el correo (límite de Google). La ficha está guardada; descárgala si la quieres ahora. |
| Descargar eth PDF | Descargar el PDF |
| Fiche n.º {N} d'aguest projècte | Ficha n.º {N} de este proyecto |
| Ua auta fiche | Otra ficha |

## Mensajes de error
### Al rellenar (debajo de cada campo)
| Aranés | Castellano |
|---|---|
| Tria un tipe de trabalh. | Elige un tipo de trabajo. |
| Escriu nòm e cognom. | Escribe nombre y apellido. |
| Tria eth tòn cors. | Elige tu curso. |
| Era data non ei corrècta. | La fecha no es correcta. |
| Eth correu deth mèstre a d'èster de l'escòla. | El correo del maestro tiene que ser de la escuela. |
| Escriu-ac. | Escríbelo. |
| Respon aguesta pregunta. | Responde esta pregunta. |
| Tria ua opcion. | Elige una opción. |
| Ei massa long. | Es demasiado largo. |
| Escriu un nombre. | Escribe un número. |
| Ajusta ua fòto deth tòn trabalh. | Añade una foto de tu trabajo. |
| Non s'a pogut lhéger aguesta imatge. | No se ha podido leer esta imagen. |
| Aguest àudio non se pòt ajustar (format o mida: màxim 15 MB). | Este audio no se puede añadir (formato o tamaño: máximo 15 MB). |

### Al enviar
| Aranés | Castellano |
|---|---|
| Non s'a pogut cargar eth generador de PDF. Torna a cargar era pagina. | No se ha podido cargar el generador de PDF. Vuelve a cargar la página. |
| Quauquarren non a anat ben. Torna-ac a ensajar. | Algo no ha ido bien. Vuelve a intentarlo. |
| Entra damb eth tòn compte de l'escòla (@escolagarona.com). | Entra con tu cuenta de la escuela. |
| Revisa era fiche: {error de la lista de arriba} | Revisa la ficha: {error} |
| As enviat massa fiches en pòc temps. Demora ua ora. | Has enviado demasiadas fichas en poco tiempo. Espera una hora. |
| Aguest tipe de fiche non a àudio. | Este tipo de ficha no tiene audio. |
| Er àudio non se pòt guardar (format o mida). Màxim 15 MB. | El audio no se puede guardar (formato o tamaño). Máximo 15 MB. |
| Er àudio non ei deth tòn dossièr. | El audio no es de tu carpeta. |
| Eth PDF non ei corrècte. Torna-ac a ensajar. | El PDF no es correcto. Vuelve a intentarlo. |

## Ficha PDF
Además de las preguntas de arriba (salen igual en la ficha):
| Aranés | Castellano |
|---|---|
| Carpeta d'aprenentatge / Itinerari personalizat | encima del título de cada ficha |
| Projècte · Scenaris · Prepausa scientifica · Expèrts en lengües | título de la ficha (Prepauses va en singular) |
| Nòm · Cors · Data | Nombre · Curso · Fecha |
| Grad de satisfaccion: | Grado de satisfacción: |
| Escòla Garona · Val d'Aran · curs {2026-27} | pie de página, a la izquierda |
| {documento} · {título} | pie de página, a la derecha |
| FICHE {N} | Ficha {N} (Projècte, en el círculo) |
| Projècte | Proyecto (casilla del nombre del proyecto) |
| damb {compañeros} | con {compañeros} (Projècte) |
| REFLEXIONS | Reflexiones (Scenaris) |
| MIYAMOTO, JULIA OTERO… | los 10 escenarios en mayúsculas (Scenaris) |
| Títol: | Título: (Expèrts) |
| Paraules e expressions naues | Palabras y expresiones nuevas (Expèrts) |
| OC · CA · ES · EN · FR | código de la lengua (Expèrts) |
| Escota er àudio | Escucha el audio (debajo del QR) |
| Eth còdi QR der àudio apareisherà en enviar era fiche | El código QR del audio aparecerá al enviar la ficha (solo en la vista previa) |

## Correo
| Aranés | Castellano |
|---|---|
| Remitente: Escòla Garona | |
| Asunto: Evidéncia d'aprenentatge · {tipo} · {nombre y apellidos} | Evidencia de aprendizaje · {tipo} · {nombre} |
| Bon dia {nombre}, | Buenos días {nombre}, |
| Aciu as era tua evidéncia de **{tipo}** ({documento}) deth {dd/mm/aaaa}. Era fiche en PDF va adjunta e tanben ei guardada en dossièr dera escòla. | Aquí tienes tu evidencia de {tipo} ({documento}) del {fecha}. La ficha en PDF va adjunta y también está guardada en la carpeta de la escuela. |
| Er àudio: escotar. | El audio: escuchar. (enlace; solo si hay audio) |
| Escòla Garona | firma |

## Drive
| Aranés | Castellano |
|---|---|
| Evidéncies d'aprenentatge › {2026-27} › {5au} › {Nombre Apellidos} | carpetas |
| Projecte-Projecte-dera-Val-d-Aran-2-Aina-Serra-Bonet-2026-12-06.pdf | nombre del PDF de un proyecto (sin acentos) |
| Scenaris-Aina-Serra-Bonet-2026-12-06.pdf | nombre del PDF de los demás tipos; el audio, igual con `.m4a`, `.mp3`… |

## Listas
- **Escenarios** (nombres propios, no se traducen): Miyamoto, Julia Otero, Arzak, Elisabetta Dami, Marie Curie, Coco
  Chanel, Pablo Picasso, Aula Gaudí, Shakespeare, Gutenberg.
- **Cursos**: 4au, 5au, 6au.
