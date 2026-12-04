# 0017 · Scenaris: la baja de un alumno libera su plaza al momento

Fecha: 2026-12-04 · Estado: aceptada (decidida por el usuario)

## Contexto
Hasta ahora la elección de un alumno de baja (`alumnes.actiu = 0`) seguía ocupando su plaza: los triggers de cupo
(`eleccions_cupo_*`) contaban todas las elecciones y el estado lo reflejaba con `plazasBajas`; la plaza solo se
liberaba al eliminar al alumno definitivamente (ADR 0015). El usuario ha decidido que la baja libere la plaza al
momento. También ha confirmado que los informes y evaluaciones de un alumno de baja siguen ocultos mientras está de
baja (se conservan y vuelven con el alta).

## Decisión
- **Solo el alumnado activo ocupa plaza**, en las reglas y en la base:
  - `plazasCurso` (`packages/reglas-escenarios/src/elecciones.ts`) cuenta solo elecciones y evaluaciones de alumnos de
    `s.alumnos` (también sobre un estado sin filtrar, como el de la demo). Fuera `plazasBajas` y `PlazaBaja`.
  - Migración `migrations/escola/0009_baixa_libera_placa.sql`: los dos triggers de cupo cuentan solo elecciones de
    `alumnes.actiu = 1`, también en la comprobación de «4.ª plaza por nivel». Mismos nombres y mensajes.
- **Nada se borra:** la elección del alumno de baja sigue en la base, con sus evaluaciones, textos e informes (ocultos).
- **Vuelta de alta con la plaza ya ocupada (regla más sencilla y coherente):** el alumno **conserva su elección**. Dar
  de alta no toca `eleccions` y no falla nunca; si mientras tanto otro alumno ocupó la plaza, la clase queda por
  encima del cupo (p. ex. «4/3 · excepcion», como una plaza de la dirección) y se ve así en las pantallas de
  elección. Mientras siga por encima, nadie más entra en esa clase, escenario y turno con plaza normal ni con la 4.ª
  del tutor; la dirección puede, con motivo, como siempre. Esa clase cuenta como la que «usa la 4.ª plaza» del nivel.
  La dirección puede corregirlo cambiando o suprimiendo elecciones si lo cree necesario.
- «Nadie repite» no cambia: el índice único cubre todas las elecciones, también las de alumnos de baja.

## Consecuencias
- **Orden de despliegue: aplicar `0009` y después publicar el código.** Con la migración aplicada y el código
  anterior publicado, la app sigue contando la plaza de las bajas (`plazasBajas`): es más estricta que la base, no
  hay error posible, solo se libera la plaza cuando llega el código nuevo. Al revés (código nuevo sin migración), la
  app ofrecería una plaza que la base rechaza («COMPLÈT»).
- Sustituye a la última línea del ADR 0015 («sus plazas se liberan al eliminarlo»): ya se liberan con la baja.
