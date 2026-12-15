# AGENTS.md · Escòla Garona

Instrucciones para cualquier agente de código (Claude Code, Codex) que trabaje en este repositorio.

## Ramas y publicación (leer antes de tocar nada)

- **Rama de trabajo y de producción: `claude/escola-garona-workspace-wzcvfw`** (también es la rama por defecto de
  GitHub; no hay `main`). Cloudflare Pages publica esa rama en los dos proyectos. Comprobado el 2026-12-15 en `/version.json`.

  | App | Carpeta | Proyecto de Pages | Dirección |
  | --- | --- | --- | --- |
  | Scenaris (profesorado y web del alumnado) | `apps/scenaris` | `scenaris-escolagarona` | `scenaris-escolagarona.pages.dev` (dominio previsto `scenaris.escolagarona.com`) |
  | AEE | `apps/aee` | `aee-escolagarona` | `aee-escolagarona.pages.dev` (dominio previsto `aee.escolagarona.com`) |

- **Un `push` a la rama de producción publica las dos apps**, y cada despliegue obliga a actualizar a todo el
  profesorado y a los monitores (ADR 0011). Junta los cambios pequeños. Si un commit no cambia las apps (solo
  documentación), empieza su mensaje con `[CF-Pages-Skip]` y Cloudflare no publica; en una fusión, el prefijo va en el
  título del commit de fusión.
- Forma de trabajar: rama corta desde la de producción › pull request contra la de producción › fusionar.
  Las previsualizaciones están desactivadas a propósito (nunca la base de datos real en una vista previa, ADR 0008):
  lo que se sube a otras ramas no se publica en ningún sitio. No las actives.
- Si un cambio necesita una migración de D1, se aplica en producción **antes** de publicar el código que la usa
  (`docs/despliegue-aee.md`, `docs/despliegue-scenaris.md`). Sergio no usa la terminal: avísale y acuerda con él cómo
  aplicarla antes de fusionar.
- Ramas con trabajo que no está en producción (a 2026-12-15): `claude/learning-evidence-form-rbyqt6` (Evidéncies
  d'aprenentatge, web del alumnado en Google Apps Script) y `claude/affectionate-dirac-j9z5ku` (notas de una
  investigación sobre es Banhs de Les, ajena a las apps). No las fusiones sin que Sergio lo pida.

## Cómo trabajar con Sergio

- Sergio no programa. Explícale en castellano llano qué has cambiado y qué va a ver distinto en la app. Sin jerga y sin
  pedirle que use la terminal.
- Lo que haya que hacer en un panel (Cloudflare, GitHub, GoDaddy) se le da en pasos, uno a uno, con el nombre exacto de
  cada botón. Puede estar con el iPhone, sin ordenador delante.
- **El aranés lo valida él.** Un texto nuevo en aranés se le enseña en el chat (aranés y castellano) y se apunta en
  `docs/pendientes.md`. Para las palabras que ya tiene decididas, mira el glosario común de Prètzhèt Digitau
  (`docs/glossari-aranes.md` en los repositorios `Tutoria` y `CONVOCATOR-ia`; aquí no hay copia). No cambies en bloque
  los textos que ya existen para ajustarlos al glosario: vienen de las apps que usa el centro y se revisan al final.
- Estas apps las usan otras personas (profesorado, alumnado, monitores y familias de la AEE). Si un cambio quita o mueve
  algo que se usa, pregúntale antes.

## Qué es

Reconstrucción, fuera de Zite, de las 4 aplicaciones de la Escòla Garona (Val d'Aran):

1. **Scenaris · Avaloracion**: profesorado. Evaluación del alumnado en los escenarios, informes, consola.
2. **Scenaris · Eleccion**: alumnado de 4au a 6au. Elección de escenario por turno; se entra con el usuario del correo escolar (decisión 0004).
3. ~~**Bibliotèques**~~: descartada el 2026-12-04; se sigue usando la app de Zite (ADR 0021).
4. **AEE**: extraescolares de la asociación de familias. Monitores, inscripciones, cobros, liquidaciones.

Las apps 1 y 2 están conectadas: comparten base de datos y el paquete `packages/reglas-escenarios`.

Fuente de verdad: `docs/especificacions/*.md` (qué hace cada app) y `docs/arquitectura.md` (cómo se construye).

## Reglas para agentes

- **Nunca datos reales.** Solo datos ficticios. Ni nombres, ni IBAN, ni fotos, ni textos del alumnado o del personal.
  **El repositorio es público:** tampoco claves ni contraseñas. Los secretos van solo en Cloudflare (`wrangler.toml` de cada app dice cuáles).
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

Por app (desde `apps/scenaris` o `apps/aee`; el build de Cloudflare usa Node 22):

```
npm run dev         # interfaz en desarrollo
npm run build       # app real (dist/)
npm run build:demo  # demostración con datos ficticios, sin servidor
npm run db:seed     # D1 local con datos ficticios
npm run dev:api     # app + API en local (Scenaris en el puerto 8789, AEE en el 8788)
npm run e2e         # Playwright contra la app local (ver docs/despliegue-*.md)
```

## Estructura

```
apps/scenaris/     Scenaris: src/vistas (profesorado, consola y web del alumnado), functions/api (API), e2e, scripts
apps/aee/          AEE: src/vistas, functions/api (API), e2e, scripts
packages/reglas-escenarios/   reglas de Scenaris, con tests
packages/reglas-aee/          reglas de la AEE, con tests
packages/acceso/              reglas de PIN compartidas
packages/actualizacion/       actualización obligatoria común (ADR 0011)
migrations/escola/ · migrations/aee/   esquema de las dos bases D1
docs/
  especificacions/   qué hace cada app
  arquitectura.md    cómo se construye
  decisiones/        ADR
  funcionalidades.md qué existe hoy
  pendientes.md      qué falta y textos de aranés por validar
  despliegue-scenaris.md · despliegue-aee.md   Cloudflare, secretos, migraciones y copias, paso a paso
```
