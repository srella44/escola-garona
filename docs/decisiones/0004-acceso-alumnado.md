# 0004 · Acceso del alumnado a la web de elección

Fecha: 2026-11-29 · Estado: **sustituida por la 0005** (no hay web del alumnado)

## Contexto
El alumnado de 4au a 6au entra en la web de elección con el usuario de su correo escolar (la parte antes de @), sin contraseña, como en la app de Zite. Se propusieron dos alternativas (código aleatorio impreso; usuario + contraseña) y el usuario eligió mantener el acceso actual.

## Riesgo aceptado
El usuario escolar es fácil de adivinar (inicial, apellido, año). Cualquiera que lo conozca puede elegir escenario en nombre de otro alumno y ver su nombre de pila, su clase y su recorrido.

## Mitigaciones (sin añadir fricción al alumnado)
1. **Límite de intentos** por dispositivo/IP y por usuario: tras 5 fallos, bloqueo temporal y aviso «Demana ajuda ath tòn tutor».
2. **Solo con turno abierto:** fuera de la ventana de un turno, la web no muestra datos del alumno.
3. **Datos mínimos:** nombre de pila e inicial, clase, escenarios disponibles y su propio recorrido. Nada de notas ni comentarios.
4. **Elección no modificable por el alumno** (ya regla): un error o un abuso lo corrige el tutor.
5. **Trazabilidad:** cada elección guarda hora y dispositivo; el tutor ve «trigat peth alumne a les 10:42» y puede corregir.
6. **Opcional, recomendado:** aceptar elecciones solo desde la red de la escuela (IP del centro). Cero fricción dentro del centro; impide elegir desde casa en nombre de otro. Pendiente de confirmar con el usuario.

## Uso actual (confirmado 2026-11-29)
Hoy el alumnado dice su elección de viva voz al tutor y es el tutor quien la registra. Por eso:
- El registro por el tutor es el camino principal para todos los niveles.
- La web del alumnado queda preparada pero **cerrada por defecto**: se abre turno a turno («Torn dubèrt entar alumnat») solo si el centro quiere usarla.
- Mientras no se use, el riesgo de este acceso es nulo.

## Revisión
Si hay un incidente, cambiar a código aleatorio impreso por alumno (la app lo soporta sin cambios de modelo).
