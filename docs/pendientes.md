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
- AEE (ADR 0005): crear el secreto `IBAN_CLAU` y el de HMAC de IP en Pages; confirmar la política de PIN de producción (pausa de 1 min cada 3 fallos, bloqueo al 5.º, 20 fallos por IP en 15 min, código de 72 h).

## AEE · producción (fases 3–8 de `docs/plan-aee.md`)
- Ids: las reglas crean ids deterministas por contador (`sig`); el servidor necesita uuid. Decidir en la fase 3 si las reglas reciben un generador de ids o si el servidor los sustituye al guardar.
- Inscripción «eliminada»: en D1 pasa a `estat = 'Anullada'` (sus cargos la referencian); las reglas aún la quitan de la lista.
- Liquidaciones: la base no impide crear una fila directamente en Revisada/Pagada (útil para migrar desde Zite); el servidor solo las crea en Borrador/Enviada.
- Los intentos fallidos con el código de activación no cuentan para el bloqueo por usuario (solo el límite por IP).

## Textos del rediseño (revisión de aranés al final)
- Scenaris: «Auei», «Mès», «Fèt», «Sauvar e barrar», «Qui a escrit qué», «Demoren N places», «Enregistrar N pendents», «Consòla».
- Bibliotèques: «Escaneja eth tòn carnet o un libre», «Prestat!», «Tornat!», «Desfer», «Aguest libre ja ei tòn», «Quin exemplar as ena man?», «Disponible ara», «Taulell de prèstec», «Ja ei plaçat», «Vençudi per reclamar», «Fuelha A4», nombres de los meses.
- AEE: «Eth mèn mes», «Ath dia», «Desfèr», «Començar damb toti presents», «Barrar N», «Per resòlver», «Classa d'ara».
- AEE, reglas y base de datos: «Massa intents. Torna-i a ensajar en quauqui minuts.» y los mensajes de los triggers de D1 («mes barrat», «supèra eth pendent», «sonque se pòden anullar», «sonque se pòt apondre», «transicion non permetuda», «se marquen coma Anullada, non s'esborren»).

