# Escòla Garona · Arquitectura propuesta

Propuesta para reconstruir fuera de Zite las 4 aplicaciones del centro. Las especificaciones funcionales están en `docs/especificacions/`. Este documento es una propuesta: hay que revisarla antes de programar.

## 1. Las 4 aplicaciones

| # | App | Usuarios | Acceso |
|---|---|---|---|
| 1 | **Scenaris · Avaloracion** | Profesorado, tutores, dirección | Usuario + contraseña |
| 2 | **Scenaris · Eleccion** | Alumnado de 4au a 6au | Código individual aleatorio, con límite de intentos |
| 3 | ~~**Bibliotèques**~~ (descartada el 2026-12-04, sigue en Zite; ADR 0021) (4au B + Generau) | Comunidad escolar, quioscos, equipo de biblioteca | Catálogo público; quiosco con token de dispositivo y carnet; consola con contraseña |
| 4 | **AEE** | Administración de la AEE y monitores | Usuario + contraseña o PIN largo, con códigos de activación de un solo uso |
| 5 | **Evidéncies d'aprenentatge** (añadida el 2026-12-06; Google Apps Script, ADR 0023) | Alumnado de 4au a 6au | Cuenta de Google del centro |

Las apps 1 y 2 van conectadas: comparten base de datos y **un único módulo de reglas** (cupos, no repetición, enlace con la evaluación). La app 2 es una interfaz pública muy pequeña sobre la misma API.

## 2. Stack (el mismo que Tutoria, ya conocido)

| Pieza | Elección |
|---|---|
| Interfaz | React 19 + TypeScript + Vite + Tailwind CSS 4, PWA |
| API | Cloudflare Pages Functions |
| Base de datos | Cloudflare D1 (SQLite) con migraciones SQL |
| Archivos (portadas, carátulas) | Cloudflare R2 |
| Tareas programadas | Cron Triggers (generación de sesiones AEE, reintento de enlaces, avisos) |
| PDF | `pdf-lib` |
| Coste | Planes gratuitos de Cloudflare |

## 3. Repositorio

```
apps/
  scenaris/        app 1 (profesorado + consola)
  eleccion/        app 2 (alumnado)
  aee/             app 4
packages/
  regles-scenaris/ cupos, no repetición, enlace elección → evaluación (con tests)
  auth/            contraseñas, sesiones en cookie HttpOnly, límites de intentos
  ui/              componentes comunes, identidad visual de la escuela
  i18n/            textos oc / es
migrations/
  escola/          base de datos del centro (apps 1, 2 y 3)
  aee/             base de datos de la AEE (app 4)
docs/
  especificacions/ scenaris.md, aee.md
  decisiones/      ADR
```

## 4. Datos

- **Dos bases de datos.** `escola` para Scenaris y Biblioteca, que comparten alumnado, clases y cursos. `aee` aparte: es otra entidad (la asociación), maneja dinero e IBAN y tiene su propio censo.
- **Reglas en la base de datos, no solo en el código:** claves únicas (una elección por alumno y turno, una sesión por actividad y fecha, un préstamo activo por ejemplar), transacciones para cupos y préstamos.
- **Consultas filtradas**, nunca descargar tablas enteras; nada de límites de 2000 filas.
- **Registro de cambios** que solo se puede añadir, no borrar.
- IBAN cifrado; datos mínimos en todo lo público.

## 5. Migración desde Zite

1. Exportar los datos desde Zite (CSV o la herramienta de Zite) cuando la app nueva esté lista.
2. Script de importación que respete identificadores y relaciones y que informe de inconsistencias (participaciones sin turno, elecciones duplicadas, etc.).
3. Periodo en paralelo: Zite en solo lectura hasta comprobar que todo cuadra.
4. Los datos reales nunca entran en el repositorio; el desarrollo usa datos ficticios.

## 6. Orden de trabajo propuesto

1. Base común: repositorio, `auth`, `ui`, `i18n`, base de datos `escola` (alumnado, clases, cursos, profesorado).
2. **Scenaris** (apps 1 y 2): es la más importante y compleja. Primero el módulo de reglas con tests, luego elección, evaluación, informes y consola.
3. ~~**Biblioteca.**~~ Descartada (ADR 0021).
4. **AEE.**

## 7. Decisiones abiertas

- Dominio de cada app (¿subdominios de un dominio de la escuela?).
- ¿Los monitores de la AEE siguen con PIN (más largo) o pasan a contraseña?
- Regla de media de bloque y área en los informes; mínimo de indicadores para cerrar una rúbrica.
- Quién valida el aranés de los textos nuevos.
