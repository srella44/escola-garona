# 0002 · Reglas de elección de escenarios

Fecha: 2026-11-29 · Estado: aceptada (confirmada por el usuario)

## Decisión
1. **Nadie repite un escenario**, en ningún trimestre ni curso. Sin excepción, tampoco para la administración.
2. **3 plazas por clase, escenario y turno.** Cada turno tiene sus 3 plazas; cada clase, su cupo.
3. **4.ª plaza:** la concede el tutor (o la administración). Solo **una clase de cada nivel** por escenario y turno.
4. **5.ª en adelante**, o una 4.ª cuando otra clase del nivel ya la usa: **solo la administración, con motivo obligatorio** y registro.
5. El alumno no usa plazas excepcionales, no marca «ABSENT» y no corrige una elección confirmada.

## Cambios respecto a la app de Zite
- La 4.ª plaza se limitaba por ciclo; ahora por nivel.
- La administración no tenía forma de pasar de la 4.ª.
- Se elimina `allowRepeats` (asignación manual con repetición).

## Implementación
`packages/reglas-escenarios` (`validarEleccion`), función pura con tests. El servidor la ejecuta dentro de la transacción que escribe la elección.
