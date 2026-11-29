# 0001 · Un repositorio, 4 apps, Cloudflare

Fecha: 2026-11-29 · Estado: propuesta

## Contexto
Las 4 apps de la escuela están en Zite. La lógica de elección está copiada en dos apps y las copias ya se han desviado; todas las consultas descargan tablas enteras y la unicidad se comprueba en código.

## Decisión
- Un único repositorio `escola-garona` con `apps/` (scenaris, eleccion, biblioteca, aee) y `packages/` compartidos.
- Mismo stack que Tutoria: React + Vite + Tailwind, Cloudflare Pages Functions, D1, R2, Cron Triggers. Solo planes gratuitos.
- Dos bases de datos: `escola` (Scenaris + Biblioteca) y `aee` (la asociación, con dinero e IBAN, separada).
- Separado del repositorio de Tutoria, que es un cuaderno personal cifrado.

## Consecuencias
Las reglas compartidas se escriben una vez. Unicidad y cupos se garantizan con índices y transacciones de D1.
