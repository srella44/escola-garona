# Qué existe hoy

## Paquetes
- `packages/reglas-escenarios`: etapas y niveles, ventana de los turnos, cálculo de ocupación, «JA REALIZAT», validación de elecciones con 4.ª plaza por nivel y plazas de administración con motivo. 26 tests.

## Apps
- `apps/scenaris` · **demo local** (sin servidor, datos ficticios en memoria). `npm run build:demo -w @garona/scenaris` genera `apps/scenaris/dist-demo/index.html`, una sola página.
  - Web del alumnado: entrar con código, tarjetas con ocupación, «TRIGAR», «JA REALIZAT», «COMPLÈT», «JA AS TRIGAT», confirmación y recorrido.
  - Elecciones del tutor: ocupación por escenario, desplegable por alumno, 4.ª plaza por nivel, «ABSENT» (turno no realizado), bloqueo si la evaluación ya empezó.
  - Dirección: plazas excepcionales sin tope con motivo, turnos abrir/cerrar, enlace elección → evaluación, registro de cambios.
  - Evaluación con rúbrica: 1–4 / «Non observat», progreso, aviso de rúbrica incompleta al cerrar.
  - Informe: medias por indicador, bloque y área; selector para comparar las dos reglas de media; ajustes con motivo.
  - Falta en la demo: 2.º trimestre (texto compartido), PDF, consola de centro, cambio de curso.
