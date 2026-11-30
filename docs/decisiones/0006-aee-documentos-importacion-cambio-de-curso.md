# 0006 · AEE: documentos de pago en el navegador, importación y «Nau cors»

Fecha: 2026-11-30 · Estado: hecho

## Decisión
- **PDF de pago en el navegador**, no en el servidor: el contenido es un modelo puro (`documentoLiquidacion`, `documentoResumenMes` en `@garona/reglas-aee`) que la interfaz pinta igual en una página para imprimir (`window.print`, `@media print`) y en PDF con `pdf-lib` (import dinámico, solo al pedirlo). Los Workers no necesitan librerías de PDF ni tiempo de CPU extra. La versión con IBAN completos pide los IBAN al servidor (`POST /api/admin/liquidacions/ibans`, solo administración, entrada en `registre`); nunca se guardan en el navegador.
- **Importación xlsx/CSV leída en el navegador** (`read-excel-file`, import dinámico; CSV con un lector propio en las reglas). Al servidor solo van filas ya mapeadas; la vista previa y el alta pasan por las reglas (`preverImportacion`, `importarAlumnos`) en un lote, idempotente por `clau_peticio` por fila (`imp:<peticio>:<fila>`; `guardar` admite una clave por id).
- **Cambio de curso preparado aparte**: temporada en `temporades` (Arxivada) + plan en `preparacio_temporada` (migración 0004, como mucho una). La temporada nueva empieza después de la activa, así su calendario no toca nada de la activa. «Activar» aplica el plan en un solo `db.batch` (regla `activarTemporadaPreparada`).
- **CSV desde el servidor** (`GET /api/admin/exportar/<tipo>.csv`): consultas filtradas con intervalos máximos (se rechaza, no se trunca) y entrada «Exportacion CSV» en el registro.
