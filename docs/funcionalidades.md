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
- `apps/biblioteca` · **demo local**. Catálogo público; quioscos de 4au y generau con tema propio (`src/temas.ts`), pasos guiados Prèstec / Retorn / Catalòg / Estat como en la app actual; préstamo por código de ejemplar (también sin ISBN) con ISBN como alternativa; devolución de un escaneo sin carnet; quiosco como dispositivo autorizado o revocado; bloqueo por vencidos, límite entre bibliotecas, permisos por curso, una prórroga; consola con préstamos, títulos y ejemplares (sinopsis IA ocultas hasta verificar), carnets imprimibles, incidencias con vuelta a circulación, inventario y registro. 26 tests.
  - Falta: catalogación rápida por ISBN, importación, formularios de alta, administradores y roles, matrículas y promoción, exportación, PDF.
- `apps/aee` · **demo local**. Identidad verde propia; entrada con usuario + PIN (sin lista pública de usuarios) y código de activación de un solo uso; inicio con Passar lista / Es mies classes / Administracion; pasar lista con próxima sesión, tres anteriores, calendario y alumnos a prueba; Es mies classes con Sessions / Calendari / Istoric, corrección y clase extra; consola agrupada (Inici, Familhes, Monitors, Activitats, Registre). Reglas: clave de sesión estable, varios monitores por actividad con vigencia, cada sesión se paga una vez a quien la hizo, extras con aprobación, liquidación Borrador → Enviada → Revisada → Pagada con importes congelados y corrección registrada, precios por temporada, baja de socio anula la cuota. 44 tests.
  - Falta: importación de archivos, PDF, cambio de temporada, prorrateo, modo sin conexión.
