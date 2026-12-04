# 0021 · Bibliotèques: descartada, se sigue usando Zite

Fecha: 2026-12-04 · Estado: aceptada

## Contexto
El plan inicial (ADR 0001, `docs/arquitectura.md`) incluía rehacer Bibliotèques (catálogo, quioscos de préstamo y consola) fuera de Zite. Solo llegó a haber una demo en `apps/biblioteca`.

## Decisión
El usuario decide no hacerla: las bibliotecas seguirán con la app de Zite. Se borran `apps/biblioteca` y su especificación. Las tablas de biblioteca de `migrations/escola/0001_inicial.sql` se quedan tal cual: la migración ya está aplicada en producción y no se reescribe; si algún día molestan, una migración nueva las quitará.

## Consecuencias
- El monorepo queda con Scenaris y AEE. Las ADR antiguas que hablan de la biblioteca (p. ej. 0003, quiosco Raspberry) son historia.
- Lo de seguridad de la app de Zite de la biblioteca sigue apuntado en `docs/pendientes.md`.
