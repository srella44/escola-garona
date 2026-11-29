# Pendientes

## Accesos
- Dar acceso a la app de Claude en GitHub a este repositorio para poder subir cambios.

## Decisiones de la dirección
- Web de elección del alumnado: hoy no se usa (eligen de viva voz y registra el tutor). Si se activa, decidir si solo desde la red de la escuela (decisión 0004).
- Regla de media de bloque y área en los informes (media de celdas o media de medias por indicador).
- Mínimo de indicadores puntuados para cerrar una rúbrica.
- Rúbricas de Infantil (trimestres 1 y 3).
- Dominio de cada app.
- Monitores de la AEE: PIN largo o contraseña.

## Seguridad en las apps de Zite mientras se migra
- Biblioteca: quioscos públicos y carnets secuenciales; limitar el acceso a las URL de quiosco.
- AEE: que todos los monitores tengan PIN; borrar cuentas sin uso.

## Construcción (orden decidido por el usuario, 2026-11-29)
Una app cada vez y **hasta producción** (demo aprobada → versión real → migración desde Zite → en marcha) antes de empezar la siguiente:
1. **AEE**
2. **Scenaris** (con la web del alumnado)
3. **Bibliotèques**

## Aranés
- Validar los textos de interfaz nuevos que no vengan de las apps actuales. Ejemplos de las demos: «Resta presents», «Correccion de pagament», «Tornar a dubrir», «Plaça», «pendenta d'aprovar», «Recordadi en aguest dispositiu», «Còdi d'activacion», «Desbrembar», «Companh que l'a hèta», «Session anteriora», «Compde bancari», «Familhes», «Quiòsc autorizat», «Tornar a circulacion».

- Scenaris (demo profesorado, 2026-11-29): «Contunhar avalorant», «Veir totes», «Es nòsti alumnes», «Sonque pendents», «Eleccions enregistrades», «Progression per trimèstre», «Scenaris mès trigadi», «Comparacion de cicle», «Trigar un aute trimèstre», «Tocar entà consultar», «Ara avalorant», «Avaloracion independenta: pòs passar a quinsevolh aute scenari quan volgues», «Non avalorat», «Desament automatic», «Un unic tèxte compartit», «Editar eth madeish tèxte», «Barrar eth mèn torn», «Conflicte: non s’a sauvat arren», «Partir deth tèxte actuau», «Cargar era version actuau», «Cambis sense sauvar», «Istoric de versions», «Versions d’escritura per scenari (intèrnes)», «Version unificada entàs families», «Sauvar borrador», «Copiar comentari», «Torn dubèrt entar alumnat», «Registre rapid», «Sautar», «ENLAÇ PENDENT», «Trigat per er alumne», «Avaloracion protegida», «Suprimir definitivament?», «Òc, suprimir», «Benvengudi!», «Er usatgèr», «Massa intents. Demana ajuda ath tòn tutor.», los 15 indicadores y títulos de bloque de la rúbrica ficticia (`apps/scenaris/src/demo/datos.ts`) y las frases de ejemplo del 2.º trimestre.
- Scenaris, rúbrica rápida y 2.º trimestre (2026-11-29; el aranés se revisa al final del proyecto): «Pròxim pendent», «Avançar sol», «Tot eth blòc», «sonque es vuets», «mèdia», «Complèt», «Següent alumne pendent», «Non te demore cap alumne pendent en aguest trimèstre», «Un toc avalore; tornar a tocar desmèrque. Se sauve sol.», «Tèxte conjunt des mèstres de toti es scenaris der alumne: abans de barrar eth tòn torn, cau que i escrigues o corregisques.».
- Scenaris: con 26 indicadores reales, comprobar en un móvil que el relleno por bloque y el plegado siguen siendo cómodos (la demo tiene 15).
- Scenaris: confirmar si abrir/cerrar un turno al alumnado es solo de la dirección (la demo lo limita a la dirección) y el límite real de intentos de acceso del alumnado (por IP y por usuario en el servidor).

## Identidad
- Colores y logos definitivos de cada biblioteca (`apps/biblioteca/src/temas.ts`) y de la AEE. Las demos usan escudos genéricos: los logos actuales contienen el nombre de una persona.

## Seguridad (versión real)
- AEE: PIN y códigos de activación con hash (la demo los guarda en claro).
- AEE (ADR 0005): crear los secretos `IBAN_CLAU`, `PIN_PEBRE` e `IP_CLAU` en Pages (fase 7). Política de PIN aplicada en la API: pausa de 1 min cada 3 fallos, bloqueo al 10.º, códigos erróneos cuentan, 20 fallos por IP en 15 min, código de 72 h. El ADR 0005 aún dice «bloqueo al 5.º» en la lista de mitigaciones (la sección final dice 10) y `SameSite=Strict` (la API usa `Lax`, como se pidió en la fase 3): corregir el ADR.
- AEE: resuelto en la fase 4 que la pausa y el bloqueo no revelen si el usuario existe (los inexistentes también cuentan). Sigue abierto: ¿unificar además el texto de pausa con el de PIN erróneo?
- AEE: duración de la sesión (12 h administración, 30 días monitores) por confirmar.

## AEE · producción (fases 3–8 de `docs/plan-aee.md`)
- Resuelto en la fase 3: ids uuid (las reglas reciben `generarId`); inscripción eliminada → `estat = 'Anullada'` al guardar; el servidor solo crea liquidaciones en Borrador/Enviada (modo «migracio» para la carga de Zite); los códigos de activación erróneos cuentan para el bloqueo.
- Hecho en las fases 4 y 5: interfaz conectada (fuente `demo`/`api`), cambio de PIN propio, intentos de usuarios inexistentes, semilla local (`npm run db:seed`) y e2e (`npm run e2e`).
- Interfaz en modo API, diferencias con la demo: la lista de «Familhes» se pagina de 100 en 100 en el servidor (los filtros de actividad y grupo de «Mès» solo miran la página cargada); el CSV de «Familhes» exporta toda la temporada (la demo, solo lo filtrado); «Classa extra» del monitor y los meses de informes no se filtran por meses con sesiones.
- Endpoints que faltan respecto a Zite: importación de alumnado, editar nombre/grupo de un alumno, PDF, CSV de asistencia y de registros, eliminar día no lectivo (la interfaz rediseñada tampoco ofrece estas acciones; no hay nada oculto en modo API).
- `intents_usuari` crece con cada usuario inexistente probado (limitado por el tope por IP); decidir si se purga y cómo sin delatar cuentas.
- Eliminar una sustitución temporal ya usada en meses cerrados o en sesiones tocadas a mano se rechaza (la clave foránea lo impediría); confirmar que es lo deseado.
- Migración desde Zite (fase 6): herramienta hecha (`apps/aee/scripts/migrar-zite*.js|ts`); informe previo entregado al usuario fuera del repositorio. Falta: que el usuario decida los registros marcados como prueba, dar de alta los días no lectivos de la temporada (en Zite no hay ninguno: sin ellos se generan y pagan clases en festivos), poner la tarifa por hora de los monitores que no la tienen, y cargar en producción (pasos en `docs/despliegue-aee.md`).
- Alta de la primera cuenta de administración en producción: `PIN_PEBRE` solo existe en Cloudflare, así que el «script de un solo uso» que inserta un código con hash no puede calcularlo fuera; decidir el mecanismo (p. ej. ruta de arranque protegida por un secreto de un solo uso que se borra después).
- La migración guarda en `parametres` con prefijo `zite.` lo que no tiene sitio en el esquema (textos de portada, avisos, descripciones y precio público de las actividades); decidir si la app nueva los usa.
- Opcional: Worker con Cron Trigger diario para adelantar la generación de sesiones (`docs/despliegue-aee.md`).

## Textos del rediseño (revisión de aranés al final)
- Scenaris: «Auei», «Mès», «Fèt», «Sauvar e barrar», «Qui a escrit qué», «Demoren N places», «Enregistrar N pendents», «Consòla».
- Bibliotèques: «Escaneja eth tòn carnet o un libre», «Prestat!», «Tornat!», «Desfer», «Aguest libre ja ei tòn», «Quin exemplar as ena man?», «Disponible ara», «Taulell de prèstec», «Ja ei plaçat», «Vençudi per reclamar», «Fuelha A4», nombres de los meses.
- AEE: «Eth mèn mes», «Ath dia», «Desfèr», «Començar damb toti presents», «Barrar N», «Per resòlver», «Classa d'ara».
- AEE, API (fase 3): «Cau tornar a entrar.», «Non as permís entà hèr aquerò.», «Peticion non permetuda.», «Quauquarrés a cambiat mentre i trabalhaves: torna a cargar.», «Era lista a cambiat dempús que l'ues dubèrt: torna-la a cargar.», «Aguesta session non ei tua.», «Non i a cap temporada activa.», «IBAN non valid (ES + 22 chifres damb dígits de contròl corrèctes).», «Compde blocat», «Sortida», «Sessions generades», «Observacions sauvades», «Exportacion CSV», «Temporada creada/activada», «Aguesta substitucion ja s'a utilizat en sessions barrades o modificades a man: non se pòt eliminar.», «Ua liquidacion naua sonque pòt començar en Borrador o Enviada.».
- AEE, fase 4: «Eth mèn perfil», «Cambiar eth PIN», «Cambiar eth mèn PIN», «PIN actuau», «Eth PIN actuau non ei corrècte.», «Eth PIN nau a d’èster diferent der actuau.», «PIN cambiat. Es autes sessions obèrtes s’an barrat.», «Sauvant…», «Cargant…», «Comprovant…», «Tornar a ensajar», «S’an tornat a cargar es donades.», «Aguesta session a cambiat dempús que la dubrisses: torna a cargar.», «Aguesta liquidacion a cambiat…», «Sense connexion damb eth servidor.», «Anteriors / Seguents», «Mès entrades», «Cap alumne trobat.», «Session non trobada.», «Fèt.».
- AEE, reglas y base de datos: «Massa intents. Torna-i a ensajar en quauqui minuts.» y los mensajes de los triggers de D1 («mes barrat», «supèra eth pendent», «sonque se pòden anullar», «sonque se pòt apondre», «transicion non permetuda», «se marquen coma Anullada, non s'esborren»).

