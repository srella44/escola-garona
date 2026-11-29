# AGENTS.md · Escòla Garona

Instrucciones para cualquier agente de código que trabaje en este repositorio.

## Qué es

Reconstrucción, fuera de Zite, de las aplicaciones de la Escòla Garona (Val d'Aran). Son 3 (decisión 0005: la web de elección del alumnado se elimina):

1. **Scenaris**: profesorado. Registro de elecciones (el alumnado elige de viva voz y el tutor lo registra), evaluación en los escenarios, informes, consola.
2. **Bibliotèques**: Bibliotèca de 4au y Bibliotèca generau. Catálogo, quioscos de préstamo, consola.
3. **AEE**: extraescolares de la asociación de familias. Monitores, inscripciones, cobros, liquidaciones.

Las reglas de elección viven en `packages/reglas-escenarios`. Scenaris y Bibliotèques comparten la base de datos del centro.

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
- Solo el profesorado registra elecciones (no hay web del alumnado).
- 2.º trimestre: comentario cualitativo colaborativo; cada responsable debe aportar (escribir o corregir) antes de cerrar su turno.
- La evaluación con rúbrica tiene que ser rápida: es la pantalla más usada.
- Los textos en aranés se revisan al final del proyecto.

## Comandos

```
npm install
npm test          # vitest
npm run typecheck # tsc
npm run lint      # oxlint
```
