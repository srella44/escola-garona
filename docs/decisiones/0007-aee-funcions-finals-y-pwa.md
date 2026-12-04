# 0007 · AEE: funciones finales respecto a Zite y PWA

Fecha: 2026-11-30 · Estado: hecho

## Decisión
- **Migración `0005_funcions_finals.sql`** (solo añade columnas y triggers): `conceptes.saldat_motiu` («Deishar saldat» con motivo; el estado ya existía en `saldat`), `activitats.descripcio` y `temporades.descartada`.
- **Temporada preparada descartada = marcada, no borrada.** Los documentos (calendario) nunca se borran (trigger de 0003) y apuntan a la temporada; por eso «Descartar» quita el plan (`preparacio_temporada`) y marca `descartada = 1`. Triggers: una descartada no puede pasar a activa ni volver a prepararse; la activa no se descarta. Todas las consultas de temporadas la ignoran. Los días no lectivos de sus fechas se conservan (no tocan la activa).
- **Eliminar monitor solo sin ninguna historia**, contada en toda la base (sesiones como titular o como quien la dio, asignaciones, sustituciones, liquidaciones, ajustes, pruebas y lo registrado por la persona: pagos, ajustes, listas, documentos). Con historia, solo desactivar. Su credencial y sus sesiones de navegador se borran en el mismo lote.
- **Resúmenes anuales en el navegador** como los mensuales (ADR 0006): el servidor da la temporada filtrada (`GET /api/admin/anual?monitor=`) y las reglas (`documentoAnualMonitor`, `documentoAnualGeneral`) hacen el contenido; la versión anual no lleva IBAN completo.
- **PWA con un service worker mínimo**: manifiesto, iconos generados del logo (`scripts/iconos-pwa.py`) y `sw.js` que SOLO guarda la carcasa (página, `/assets` con hash, iconos, logo). La página va **red primero** (la copia solo sin conexión), así que tras publicar nunca se queda una versión vieja; `/api/` no pasa nunca por el SW (ni datos personales ni sesiones en caché). Se registra solo en la app conectada en producción (no en la demo ni en desarrollo). Cambiar `VERSION` en `sw.js` borra las copias anteriores (desde ADR 0011, una caché por build).

## Nota (2026-12-04): llevar un precio nuevo a lo ya inscrito
Los cargos se siguen fijando al crear la inscripción (no se recalculan solos al cambiar una tarifa). Para cambiar el precio de lo ya inscrito hay una acción explícita con previsión, «Aplicar eth prètz nau as inscripcions existentes» (`preverNuevoPrecio`/`aplicarNuevoPrecio`, `POST /api/admin/temporada/pretz-nau`): solo cargos sin pagos vivos, no saldados, no exentos y no adaptados a mano (`importe = original`); los demás se listan como excluidos. Se compara con el precio nuevo (idempotente), en un lote con guardas contra pagos que lleguen entre la lectura y la escritura. Sin migración.
