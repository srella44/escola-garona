# AGENTS.md · Escòla Garona

Instrucciones para cualquier agente de código que trabaje en este repositorio.

## Qué es

Reconstrucción, fuera de Zite, de las 4 aplicaciones de la Escòla Garona (Val d'Aran):

1. **Scenaris · Avaloracion**: profesorado. Evaluación del alumnado en los escenarios, informes, consola.
2. **Scenaris · Eleccion**: alumnado de 4au a 6au. Elección de escenario por turno; se entra con el usuario del correo escolar (decisión 0004).
3. **Bibliotèques**: Bibliotèca de 4au y Bibliotèca generau. Catálogo, quioscos de préstamo, consola.
4. **AEE**: extraescolares de la asociación de familias. Monitores, inscripciones, cobros, liquidaciones.

Las apps 1 y 2 están conectadas: comparten base de datos y el paquete `packages/reglas-escenarios`.

Fuente de verdad: `docs/especificacions/*.md` (qué hace cada app) y `docs/arquitectura.md` (cómo se construye).

## Reglas para agentes

- **Nunca datos reales.** Solo datos ficticios. Ni nombres, ni IBAN, ni fotos, ni textos del alumnado o del personal.
- **Las reglas de negocio viven en paquetes con tests**, no repartidas por los endpoints. Las reglas de elección de escenarios solo en `packages/reglas-escenarios`.
- **El servidor valida siempre.** La interfaz solo ayuda; nunca es la única barrera.
- **Unicidad y cupos en la base de datos** (índices únicos y transacciones), no con «leer, escribir y borrar si sobra».
- **Consultas filtradas.** Nunca descargar tablas enteras ni usar límites que trunquen en silencio.
- **Interfaz en aranés** (normativa del Institut d'Estudis Aranesi), castellano como segundo idioma. Aranés nuevo no validado → apuntarlo en `docs/pendientes.md`.
- Cada decisión de arquitectura relevante → un fichero en `docs/decisiones/` (ADR corto).
- Al terminar una tarea: actualizar `docs/funcionalidades.md` y `docs/pendientes.md`.
- Antes de hacer commit: `npm test`, `npm run typecheck` y `npm run lint` sin errores.

## Reglas de elección confirmadas (no cambiar sin la dirección)

- **Nadie repite un escenario**, en ningún trimestre ni curso. Sin excepción, tampoco para la administración.
- **Cupo: 3 alumnos por clase, escenario y turno.**
- **4.ª plaza:** la concede el tutor o la administración; solo **una clase de cada nivel** por escenario y turno.
- **5.ª plaza en adelante:** solo la administración, con motivo obligatorio y registro.
- El alumno nunca usa plazas excepcionales ni marca «ABSENT». La web del alumnado la abre y cierra la dirección; el profesorado revisa y completa desde «+».
- 2.º trimestre: comentario cualitativo colaborativo; cada responsable debe aportar (escribir o corregir) antes de cerrar su turno.
- La evaluación con rúbrica tiene que ser rápida: es la pantalla más usada.
- Los textos en aranés se revisan al final del proyecto.

## Diseño

Libertad de diseño (indicación del usuario, 2026-11-29; principios en `docs/diseno.md`): las apps de Zite y los vídeos son referencia de flujo y contenido, no un modelo que copiar. Se puede rediseñar todo lo que **mejore** lo que hay: menos toques, más claridad, más rapidez, mejor en móvil. Si un cambio quita algo que se usa, explicarlo antes.

## Comandos

```
npm install
npm test          # vitest
npm run typecheck # tsc
npm run lint      # oxlint
```
