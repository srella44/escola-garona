# Plan · Scenaris hasta producción

Segunda app (orden: AEE → Scenaris → Bibliotèques). Mismo camino que la AEE (`docs/plan-aee.md`).

## Supuestos de partida (a confirmar por el usuario; se pueden cambiar sin rehacer nada)
- **Dirección:** `scenaris.escolagarona.com` (CNAME en GoDaddy, como la AEE). Web del alumnado en la misma app (`/alumnat`), cerrada por defecto.
- **Acceso del profesorado:** usuario + PIN de 4 cifras con el mismo sistema que la AEE (pausas, bloqueo, códigos de activación de un solo uso, cookie `HttpOnly`), en un paquete compartido.
- **Media de bloque y área:** configurable; por defecto «media de las medias de cada indicador» hasta que decida la dirección.
- **Migración desde Zite:** no se leen datos reales (son de menores) hasta que el usuario lo autorice expresamente. Las fases 1–5 se hacen con datos ficticios.

## Fases (estado a 2026-12-01)
1. **Paquetes** — *hecho.* `packages/reglas-escenarios`: modelo `EstadoEscenaris`, elecciones (cupo, 4.ª, 5.ª, alumnado, enlace), rúbrica (notas, cierre, reapertura, abséncia, ayudas de la pantalla rápida), texto compartido del 2.º trimestre (versiones, autoría, conflictos), informes (medias configurables, ajustes, validación), avisos y cambio de curso; semilla ficticia aparte. `packages/acceso` con las reglas de PIN de la AEE.
2. **Base de datos D1 `escola`** — *hecho.* `migrations/escola/0001_inicial.sql` con las reglas duras en la base (ADR 0009). Textos y notas sin cifrar en la aplicación (pendiente de decidir).
3. **API** (Pages Functions) — *hecho.* Mismas bases de seguridad que la AEE; alumnado solo con la web abierta.
4. **App conectada** (demo + API) — *hecho.* Falta: pantalla de cambio de curso, alta de alumnado/importación, versiones nuevas de rúbrica, PDF propio.
5. **Pruebas de extremo a extremo** — *hecho* (`apps/scenaris/e2e/e2e.cjs`, 15 pasos).
6. **Migración desde Zite** (solo con autorización) — *estructura hecha* (2026-12-01: curso, trimestres, turnos, clases,
   escenarios y rúbricas, directamente en producción). Alumnado y profesorado no se migran: la administración los
   importa y da de alta desde la consola.
7. **Despliegue** — *hecho* (2026-12-01): D1 `escola`, proyecto `scenaris-escolagarona`, secretos y cuentas de
   administración con código de activación (`docs/despliegue-scenaris.md` › Estado de producción). Falta el CNAME.
8. **Uso en paralelo y puesta en marcha** — pendiente.
