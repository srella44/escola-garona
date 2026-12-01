# Principios de diseño · Escòla Garona

Libertad de diseño (AGENTS.md): las apps de Zite y los vídeos son referencia de **qué** se hace, no de **cómo**. Cada pantalla tiene que mejorar la actual en al menos una de estas cosas: menos toques, más claridad, más rapidez, mejor en móvil. Si una pantalla nueva se parece mucho a la de Zite y no mejora nada, se rehace.

## Principios comunes a las apps

1. **Primero lo que toca hacer ahora.** La pantalla de inicio de cada perfil responde a «¿qué tengo pendiente hoy?» (evaluaciones, préstamos vencidos, listas por pasar, liquidaciones por revisar), no a un menú de secciones.
2. **Una acción principal por pantalla**, visible y al alcance del pulgar en el móvil (barra inferior o botón fijo abajo).
3. **Nada de tarjetas vacías ni rejillas decorativas.** Listas densas y legibles (zonas táctiles ≥ 44 px) antes que mosaicos de tarjetas grandes. Lo vacío se pliega o se ve discreto.
4. **Divulgación progresiva:** primero el resumen, el detalle al tocar. Bloques completos plegados.
5. **Estado con color + texto**, mismos colores en toda la app (pendiente, en curso, acabada, error).
6. **Hojas inferiores en el móvil** para acciones y formularios cortos; nunca ventanas superpuestas unas sobre otras ni `window.confirm`.
7. **Deshacer mejor que confirmar** cuando la acción es reversible; confirmar solo lo que destruye datos o es irreversible, diciendo exactamente qué se pierde.
8. **Respuesta inmediata:** guardado automático con indicador discreto; nada de pantallas grises de carga (consultas pequeñas y datos en caché).
9. **Búsqueda siempre a mano** donde hay listas largas (alumnado, libros, actividades).
10. **Accesible:** contraste suficiente, foco visible, textos que no se cortan, funciona con `prefers-reduced-motion`.

## Identidad de cada app

- **Scenaris:** «Pati de colors» (ADR 0010): azul, naranja (solo acción) y amarillo sobre crema, Nunito, tarjetas muy redondas, un color por nota (1 rojo · 2 ámbar · 3 verde · 4 azul) y color + icono por escenario. Alegre en la web del alumnado; más sobria en el profesorado.
- **Bibliotèques:** quiosco oscuro con tema por biblioteca (`apps/biblioteca/src/temas.ts`); consola clara.
- **AEE:** verde propio de la asociación.
- Logos definitivos pendientes (los actuales llevan el nombre de una persona).
