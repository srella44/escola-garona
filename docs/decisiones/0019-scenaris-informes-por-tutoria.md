# 0019 · Scenaris: informes por tutoría; los del centro, en la Consòla

Fecha: 2026-12-04 · Estado: aceptada (pedida por el usuario)

## Contexto
En «Avaloracion › Informes» la dirección y la administración veían un selector con todas las clases del centro;
en el móvil las etiquetas («1èr A») se partían en dos líneas y se solapaban. El usuario pidió que cada tutor vea solo
los informes de su clase y que los de todo el centro estén en la Consòla, mejor organizados. También pidió agrupar
los pendientes de la Consòla en una carpeta y que cada tutor tenga el aviso de alumnos sin escenario de su clase.

## Decisión
- «Informes» = la tutoría efectiva (`clasesDeInformes`, como `clasesDeEleccion`), igual para todos los roles; el
  sustituto de un tutor de baja (ADR 0013) la ve en su lugar. Lo que la dirección PUEDE hacer no cambia.
- Sección nueva «Consòla › Informes deth centre» (ruta `cInformes`, solo dirección y administración): clases por
  etapa (`ETAPAS`) con su avance (`resumenInformesClase`), trimestre y la lista común (`ListaInformesClase`).
- «Pendents dera consòla»: una carpeta plegable, cerrada por defecto y recordada por aparato.
- La tarea de elección del tutor sale siempre en «Per hèr» (ya no se esconde cuando coincide con «Ara»).
- `Segmentado` no parte etiquetas y pasa a otra línea si no caben (raíz del solapamiento).

## Consecuencias
- Sin migración ni cambios en la API: el servidor ya comprobaba el permiso de cada informe (`poderInforme`).
