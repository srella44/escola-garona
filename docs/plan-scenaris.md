# Plan · Scenaris hasta producción

Segunda app (orden: AEE → Scenaris → Bibliotèques). Mismo camino que la AEE (`docs/plan-aee.md`).

## Supuestos de partida (a confirmar por el usuario; se pueden cambiar sin rehacer nada)
- **Dirección:** `scenaris.escolagarona.com` (CNAME en GoDaddy, como la AEE). Web del alumnado en la misma app (`/alumnat`), cerrada por defecto.
- **Acceso del profesorado:** usuario + PIN de 4 cifras con el mismo sistema que la AEE (pausas, bloqueo, códigos de activación de un solo uso, cookie `HttpOnly`), en un paquete compartido.
- **Media de bloque y área:** configurable; por defecto «media de las medias de cada indicador» hasta que decida la dirección.
- **Migración desde Zite:** no se leen datos reales (son de menores) hasta que el usuario lo autorice expresamente. Las fases 1–5 se hacen con datos ficticios.

## Fases
1. **Paquetes:** `packages/reglas-escenarios` ya tiene las reglas de elección; añadir evaluación (rúbrica, cierre, medias, ajustes), texto compartido del 2.º trimestre (versiones, autoría, conflictos), informes y cambio de curso, moviendo la lógica pura de la demo. Paquete compartido `packages/acceso` con las reglas de PIN de la AEE.
2. **Base de datos D1 `escola`:** cursos, trimestres, clases, alumnado, matrículas, profesorado, escenarios y disponibilidad por etapa, turnos, elecciones (UNIQUE alumno+trimestre+turno), participaciones, rúbricas versionadas, puntuaciones, textos y versiones, informes, ajustes, registro de solo añadir. Textos y notas de menores cifrados en reposo donde tenga sentido.
3. **API** (Pages Functions): mismas bases que la AEE.
4. **App conectada** (demo + API).
5. **Pruebas de extremo a extremo.**
6. **Migración desde Zite** (solo con autorización).
7. **Despliegue.**
8. **Uso en paralelo y puesta en marcha.**
