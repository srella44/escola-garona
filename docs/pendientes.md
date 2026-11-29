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

## Construcción (orden)
1. Base común: `auth`, `ui`, `i18n`, base de datos `escola` (alumnado, clases, cursos, profesorado).
2. Scenaris (apps 1 y 2).
3. Biblioteca.
4. AEE.
5. Scripts de migración desde la exportación de Zite.

## Aranés
- Validar los textos de interfaz nuevos que no vengan de las apps actuales. Ejemplos de las demos: «Resta presents», «Correccion de pagament», «Tornar a dubrir», «Plaça», «pendenta d'aprovar», «Recordadi en aguest dispositiu», «Còdi d'activacion», «Desbrembar», «Companh que l'a hèta», «Session anteriora», «Compde bancari», «Familhes», «Quiòsc autorizat», «Tornar a circulacion».

## Identidad
- Colores y logos definitivos de cada biblioteca (`apps/biblioteca/src/temas.ts`) y de la AEE. Las demos usan escudos genéricos: los logos actuales contienen el nombre de una persona.

## Seguridad (versión real)
- AEE: PIN y códigos de activación con hash (la demo los guarda en claro).
