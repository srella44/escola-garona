# Termas Baronía de Les: verificación en la web oficial (consulta del 2026-12-08)

Método: se descargaron el 2026-12-08 las 37 páginas que declara el sitemap oficial (`https://www.termasbaroniadeles.com/sitemap.xml`, generado por Wix) más la página de servicio de reservas, y se extrajo su texto. Todas respondieron HTTP 200. **Las tarifas, los horarios, el cartel de Termal Kids, la página de servicio médico y las fichas de tratamientos son imágenes alojadas en `static.wixstatic.com`, un dominio que esta sesión no puede abrir** (falla la resolución DNS; la herramienta indica que hay que permitirlo en la red de la sesión). Por eso **no se ha podido leer ninguna tabla oficial de precios ni de horarios del circuito**: solo los nombres de archivo de esas imágenes, que sí aparecen en el HTML. La web no tiene PDF enlazados. `/aviso-legal` y `/politica-de-privacidad` devuelven 404, y no existe ninguna otra página legal.

**Fechas visibles en la web.** Pie de página «© 2018 Termas Baronía De Les». En el sitemap, todas las páginas tienen `lastmod` 2025-08-31, la misma fecha para todo el sitio, así que es una republicación general y no indica cuándo se revisó cada contenido. El servicio de reserva «Circuito termal» tiene `updatedDate` 2025-11-06 (revisión 13). En la página de contacto sigue el aviso «próxima apertura 06/12/2019». **Ninguna página muestra «tarifas 2026» ni otra fecha de vigencia.**

Páginas consultadas (todas el 2026-12-08):
- Inicio: https://www.termasbaroniadeles.com/
- Tarifas y horarios: https://www.termasbaroniadeles.com/tarifas (solo imágenes)
- Horarios: https://www.termasbaroniadeles.com/horarios (solo imagen)
- Circuito termal: https://www.termasbaroniadeles.com/instalaciones
- Nuestras aguas / Nuestro balneario: https://www.termasbaroniadeles.com/nosotros y https://www.termasbaroniadeles.com/copia-de-nuestras-aguas
- Historia: https://www.termasbaroniadeles.com/historia-de-nuestras-aguas
- Propiedades del agua: https://www.termasbaroniadeles.com/caracteristicas-de-nuestras-aguas
- Contacto: https://www.termasbaroniadeles.com/contacto
- Reserva: https://www.termasbaroniadeles.com/service-page/circuito-termal y https://www.termasbaroniadeles.com/book-online
- Tratamientos: https://www.termasbaroniadeles.com/tratamientos2, /copia-de-tratamientos, /tratamientos-corporales, /estetica-facial, /packs, /rituales y las fichas /ficha-* (imágenes)
- Termal Kids: https://www.termasbaroniadeles.com/infotermalkids (solo imagen)
- Servicio médico: https://www.termasbaroniadeles.com/servicio-medico (solo imagen)
- Servicios externos: https://www.termasbaroniadeles.com/servicios-externos
- Tienda: https://www.termasbaroniadeles.com/shop
- Blog: https://www.termasbaroniadeles.com/blog (vacío)
- Sitemaps: https://www.termasbaroniadeles.com/pages-sitemap.xml, /booking-services-sitemap.xml y /store-products-sitemap.xml

## Precios oficiales vigentes (circuito, niños, mayores, residentes, bonos, vales regalo, tratamientos, packs)

### Takeaway
El único precio del circuito que la web oficial da en texto es **25 € por una sesión de 1 h 30 min** con reserva en línea; el servicio se actualizó el 2025-11-06. La tabla completa de tarifas (franjas, niños, mayores, residentes, bonos) solo está en imágenes que no se han podido abrir; el nombre del archivo indica una tarjeta de precios de **noviembre de 2021**. Los precios de tratamientos y packs sí están en texto, pero sin fecha.

### Cited Findings
- Servicio «CIRCUITO TERMAL»: duración **1 h 30 min**, precio **25 €** («25 euros»), ubicación «Les», botón «Reservar ahora». — [Página de servicio](https://www.termasbaroniadeles.com/service-page/circuito-termal); [Book Online](https://www.termasbaroniadeles.com/book-online)
- Datos internos del servicio en el HTML: precio fijo de 25 EUR, pago **solo en línea** (`online: true`, `inPerson: false`), sin depósito ni planes de precios (`pricingPlanIds` vacío, es decir, **ningún bono vendible en línea**), servicio creado el 2021-05-26 y actualizado el **2025-11-06**. — [Book Online, HTML](https://www.termasbaroniadeles.com/book-online)
- La página «Tarifas y horarios» solo tiene los títulos «Tarifas» y «Horario» y tres imágenes. Sus nombres de archivo son «horario 1.png», «**tarjeton precios 15x15 NOV21-05.jpg**» y «upscalemedia-transformed.png». No se ha podido leer su contenido. — [Tarifas](https://www.termasbaroniadeles.com/tarifas)
- **Masajes** (sin fecha): descontracturante de espalda 25' / 42 €; holístico 50' / 65 €; antiestrés 25' / 39 € o 50' / 60 €; tailandés 25' / 42 € o 50' / 75 €; «Apre-ski piernas» 25' / 39 €; «Facial lifting sin cirugía kobido» 45' / 65 €. — [Tratamientos](https://www.termasbaroniadeles.com/tratamientos2)
- La página duplicada «copia-de-tratamientos» repite esos precios y añade «**Infantil con chocolate** 25' / 39 €». — [Copia de tratamientos](https://www.termasbaroniadeles.com/copia-de-tratamientos)
- **Tratamientos corporales:** wellness pies 25' / 42 € o 50' / 65 €; exfoliación + envoltura hidratante 50' / 65 €; wellness manos 25' / 42 € o 50' / 65 €; **pack embarazada** 55' / 65 €; exfoliación con aceite 25' / 42 €. — [Tratamientos corporales](https://www.termasbaroniadeles.com/tratamientos-corporales)
- **Estética facial:** exprés 25' / 42 €; limpieza de cutis 50' / 60 €; «Rituales», tratamiento personalizado Karicia Alta Cosmética Natural, 80' / 82 €; For Men 25' / 42 €. — [Estética facial](https://www.termasbaroniadeles.com/estetica-facial)
- **Packs:** «Pack Après-ski», circuito termal ilimitado + masaje de piernas 25', **66 €**; «Pack Despre-ocúpate», circuito termal ilimitado + masaje antiestrés 50', **87 €**; «Pack Deluxe», servicio exclusivo y personalizado «a la carta», 90', **115 €**. — [Packs](https://www.termasbaroniadeles.com/packs)
- Tienda en línea con 7 productos de marca propia (gel y champú, hidratante corporal, «Eau thermale spray», «Cream antiaging caviar», «Pack duo cerveza artesana con agua termal», etc.). **Todos aparecen como «Agotado».** Las fichas datan de 2018-2019 según el sitemap. — [Shop](https://www.termasbaroniadeles.com/shop); [store-products-sitemap](https://www.termasbaroniadeles.com/store-products-sitemap.xml)

### Inferences
- El precio de 25 € por 1 h 30 min (actualizado en noviembre de 2025) **no coincide** con los 35/38 € por franja ni con los 38 € por 2 h que dan los blogs citados en el informe. Son productos distintos (1 h 30 frente a franjas de 3 h o 2 h), o bien una de las dos cifras está desfasada. La web oficial no permite saber cuál.
- Los packs hablan de «circuito termal **ilimitado**», que no casa con las sesiones de 90 minutos del sistema de reservas. Puede tratarse de textos antiguos.
- Las páginas de tratamientos existen en el sitemap, pero **el menú visible de la página de inicio no las enlaza**: solo enlaza Historia, Propiedades, Nuestro balneario, Circuito termal, Tarifas y horarios y Contacto, más un «Más...». Puede que sean páginas ocultas o antiguas, y no hay que darlas por oferta vigente sin confirmarlo.

### Gaps
- Precios del circuito por franja horaria, niños, mayores de 65, residentes, bonos de 10 entradas y vales regalo: **solo en las imágenes de /tarifas**, que no se han podido leer porque el dominio `static.wixstatic.com` está bloqueado. La web no menciona en texto ningún descuento ni vale regalo. En el HTML hay una referencia a la app «Gift Card» de Wix, pero forma parte del catálogo genérico de apps de Wix y no prueba que se vendan vales.
- Ningún precio tiene fecha de vigencia. Para 2026 hay que confirmarlo por teléfono.

## Días y horarios de apertura, cierres de temporada (¿abierto en diciembre de 2026?), edad mínima, Termal Kids y normas

### Takeaway
La web oficial **no da en texto ni horarios ni temporada**. Las dos páginas de horarios son imágenes (una se llama «IMG-20220728-WA0003.jpg», una foto de WhatsApp del 28-07-2022). El sistema de reservas confirma sesiones de 90 minutos y permite reservar con hasta 15 días de antelación, pero **no se puede afirmar desde la web si está abierto en diciembre de 2026**. La edad mínima y las condiciones de Termal Kids no aparecen en texto.

### Cited Findings
- La página «Horarios» solo contiene una imagen llamada «IMG-20220728-WA0003.jpg». La página «Tarifas y horarios» contiene además «horario 1.png». — [Horarios](https://www.termasbaroniadeles.com/horarios); [Tarifas](https://www.termasbaroniadeles.com/tarifas)
- Datos del servicio de reservas: sesiones de **90 minutos** sin tiempo entre sesiones; primera sesión programada el 2021-06-23 a las 19:00 UTC; **capacidad por defecto de 50**; **1 participante por reserva**; reserva como máximo **21.600 minutos (15 días)** antes; cancelación o cambio hasta **24 h** antes («Para cancelar o reprogramar tu reserva contactos con 24horas de antelación»). — [Book Online, HTML](https://www.termasbaroniadeles.com/book-online); [Página de servicio](https://www.termasbaroniadeles.com/service-page/circuito-termal)
- La zona horaria del sitio está configurada como «America/New_York», no como Europe/Madrid. — [Book Online, HTML](https://www.termasbaroniadeles.com/book-online)
- La página de contacto mantiene el aviso «Gracias por contactar con nosotros, actualmente estamos mejorando nuestras instalaciones, **próxima apertura 06/12/2019**». — [Contacto](https://www.termasbaroniadeles.com/contacto)
- Termal Kids: la página «infotermalkids» solo tiene un cartel en imagen llamado «or_cartel kids_NOV-01.jpg». No se ha podido leer. — [Infotermalkids](https://www.termasbaroniadeles.com/infotermalkids)
- Normas: «**Es obligatorio el uso de chanclas, toalla y gorrito.**» — [Circuito termal](https://www.termasbaroniadeles.com/instalaciones)
- «Servicios externos»: estimulación acuática para bebés, aquayoga y acupuntura, sin precios ni horarios. — [Servicios externos](https://www.termasbaroniadeles.com/servicios-externos)

### Inferences
- El aviso de reapertura de 2019 y la imagen de horario de 2022 indican que **la web no se mantiene al día**. Su silencio sobre la temporada no prueba ni que abra ni que cierre en diciembre.
- Con «1 participante por reserva», cada persona reserva por separado en línea. Para un grupo escolar habría que pactarlo por teléfono.
- La capacidad de 50 es un parámetro del sistema de reservas y podría ser el valor por defecto de Wix. **No se debe presentar como aforo oficial.**
- Con la zona horaria mal configurada, la hora de la primera sesión (19:00 UTC) no permite deducir con seguridad a qué hora local empiezan las sesiones.

### Gaps
- Días y horas de apertura, cierres de temporada y apertura en diciembre de 2026: no constan en texto. Las imágenes son ilegibles desde esta sesión y el calendario de sesiones se carga con JavaScript (no consultado). Hay que llamar al 973 648 717.
- Edad mínima (7 años o «más de 6» según terceros): **no aparece en ningún texto de la web oficial.** Posiblemente está en el cartel de Termal Kids o en la tarjeta de precios, pero sin verificar.
- Condiciones de Termal Kids (miércoles, gratuidad, edades): no verificables.

## Instalaciones y circuito, aforo y accesibilidad

### Takeaway
La web oficial confirma el circuito: vaporarium, sauna finlandesa, sala de mármol caliente, duchas de cubo y bañera de agua muy fría, pediluvio y pista de reflexología podal, piscina interior y exterior, tres jacuzzis a distintas temperaturas y espacio de relax con tés e infusiones. Se define como «espacio lúdico termal» o «centro lúdico». No da aforo oficial ni dice nada de accesibilidad.

### Cited Findings
- «El Circuito termal consta de vaporarium, sauna finlandesa, sala de mármol caliente, duchas cubo y bañera de inmersión de agua muy fría, pediluvio y pista de reflexología podal, piscina interior y exterior, 3 jacuzzis a distintas temperaturas, espacio de relax y selección de tés e infusiones.» — [Circuito termal](https://www.termasbaroniadeles.com/instalaciones); [Página de servicio](https://www.termasbaroniadeles.com/service-page/circuito-termal)
- «Nuestro balneario es un espacio lúdico termal basado en el agua sulfurosa que emerge en las inmediaciones del establecimiento». — [Nosotros](https://www.termasbaroniadeles.com/nosotros); [Nuestro balneario](https://www.termasbaroniadeles.com/copia-de-nuestras-aguas)
- Descripción SEO del negocio: «Centro lúdico con agua termal mineromedicinal». Meta descripción: «espacio termoludico, tratamientos personalizados, circuito termal con agua mineromedicinal en el valle de aran». — [Inicio, HTML](https://www.termasbaroniadeles.com/); [Book Online, HTML](https://www.termasbaroniadeles.com/book-online)
- Hay una página «Servicio médico», pero su único contenido es una imagen («Sin título-1.jpg») que no se ha podido leer. — [Servicio médico](https://www.termasbaroniadeles.com/servicio-medico)

### Inferences
- La lista oficial coincide con la del informe (femturisme y Visit Val d'Aran). Añade la **bañera de inmersión de agua muy fría** y las **duchas de cubo**, que el informe llamaba «fuente de hielo», y el **pediluvio**.
- La única «oferta gastronómica» oficial es la selección de tés e infusiones del espacio de relax.

### Gaps
- Aforo oficial: no publicado. El único número es el parámetro de reservas de 50, de fiabilidad dudosa.
- Accesibilidad para personas con movilidad reducida: **ninguna mención** en la web.
- Alojamiento propio u hotel asociado: **ninguna mención** en la web.

## El agua: composición, temperatura, caudal, profundidad, declaración legal

### Takeaway
La web oficial publica la clasificación del agua con algunos valores: **sulfurada carbonatada sódica**; aniones en porcentaje (carbonatos 43,2 %, sulfatos 21,3 %, cloruros 14,2 %) y sodio 81,86 %; **H2S 2 mg/L**; **SiO2 45,8 mg/L**; blanda, **hipotermal (29-30 °C)**, de mineralización muy débil e hipotónica. Da también una surgencia a 30 °C (o «más de 30º»), un caudal de **16.000 l/h** y la captación a más de 300 m. **No da fecha del análisis, ni laboratorio, ni ninguna resolución de declaración mineromedicinal o de utilidad pública.**

### Cited Findings
- «Son aguas Sulfuradas Carbonatadas Sódicas con presencia de carbonatos (43,2%), sulfatos (21,3%), cloruros (14,2%), sodio (81,86%), calcio, magnesio y otros cationes. Destacan por la presencia de Sulfuro de Hidrógeno de 2mg/L y de 45,8mg/L de Si O2. Son aguas Blandes, Hipotermales (29-30º), de Mineralización muy débil e Hipotónicas.» — [Propiedades de nuestras aguas](https://www.termasbaroniadeles.com/caracteristicas-de-nuestras-aguas)
- La misma página se titula «¿Por qué se consideran las aguas de las Termas Baronía de Les cómo mineromedicinales?» y atribuye a las aguas sulfuradas efectos antiinflamatorios, antifúngicos, antibacterianos y antipruriginosos. Las indica para el acné, la psoriasis, el aparato locomotor y los procesos reumáticos, y para los aparatos inmunológico, digestivo, respiratorio, circulatorio y genitourinario. No cita estudios propios. — [Propiedades de nuestras aguas](https://www.termasbaroniadeles.com/caracteristicas-de-nuestras-aguas)
- «agua minero-medicinal sulfurada carbonatada sódica. Temperatura de surgencia a 30º y captada a más de 300 metros de profundidad, rica en sulfuro de hidrógeno, silicio, magnesio, calcio...» — [Circuito termal](https://www.termasbaroniadeles.com/instalaciones)
- «agua sulfurosa que emerge en las inmediaciones del establecimiento a más de 30º de temperatura, un caudal de **16.000 l/h** captado a **300 m de profundidad**. Rico en sílice y acompañado de gas sulfhídrico en disolución, lo que le confiere un peculiar olor.» Indicaciones: reuma, artritis, artrosis, piel, sistema circulatorio y vías respiratorias. — [Nosotros](https://www.termasbaroniadeles.com/nosotros)
- En «Historia»: «Aguas sulfurosas que emanan a 300m de profundidad y a mas de 30º de temperatura». — [Historia](https://www.termasbaroniadeles.com/historia-de-nuestras-aguas)

### Inferences
- Los porcentajes (43,2 + 21,3 + 14,2 = 78,7 % de aniones; sodio 81,86 % de cationes) parecen **porcentajes en miliequivalentes** sobre el total de aniones y de cationes, que es la forma habitual de nombrar un agua por sus iones mayoritarios. La web no lo dice expresamente. Esto confirma el **carácter sódico** y desmiente la ficha turística «cálcica».
- El dato oficial de **29-30 °C** coincide con la cifra de 29 °C del grupo de Zaragoza y resuelve en parte la tabla de temperaturas del informe: la temperatura del pozo moderno es de unos 29-30 °C. «Más de 30º» es un redondeo comercial.
- Los 45,8 mg/L de SiO2 respaldan el «rica en sílice». Los 2 mg/L de H2S son una sulfuración baja pero suficiente para el olor.
- La web oficial es la fuente primaria del caudal de 16.000 l/h que repiten Infomapas y Aranexperience.
- Que la empresa diga que el agua es «mineromedicinal» **no equivale a una resolución publicada**. La web no menciona la «utilidad pública».

### Gaps
- Análisis completo en mg/L (HCO3, SO4, Cl, Na, Ca, Mg, residuo seco, pH, conductividad): no publicado. Fecha y laboratorio del análisis: no constan.
- Fecha y número de la declaración como mineromedicinal o de utilidad pública (DOGC/BOE): la web no da ninguno.

## Historia según la web (romanos, baronía, baños del siglo XIX, hotel termal, apertura en 2003)

### Takeaway
La web oficial solo cuenta la versión legendaria y romana: inscripciones a las ninfas y a la «diosa Lex», visita de Pompeyo, nombre «Baronía» que atribuye a la época romana. Afirma que el centro actual se inauguró «**a principios del año 2003**». No menciona la baronía histórica, el balneario del siglo XIX, el hotel termal ni el cierre de los años sesenta.

### Cited Findings
- «El balneario "Baronía de Les" tiene el origen de su nombre en la época del dominio romano (ninfas y diosa Lex). [...] Se han encontrado altares votivos y otros objetos que atestiguan que en tiempos de la Antigua Roma ya servían como termas, habiendo sido visitadas por Pompeyo, encontrándose en la población inscripciones donde se da gracias a las ninfas y a la diosa Lex por la curación obtenida.» — [Historia de nuestras aguas](https://www.termasbaroniadeles.com/historia-de-nuestras-aguas)
- «Hoy en día se convierte en un moderno y agradable Centro Termal inagurado a principios del año 2003.» — [Historia de nuestras aguas](https://www.termasbaroniadeles.com/historia-de-nuestras-aguas)
- Portada: «Sumérgete en las aguas sulfurosas como ya hicieron los Romanos cuando llegaron a este magnífico valle.» — [Inicio](https://www.termasbaroniadeles.com/)
- Viquipèdia (artículo «Banys de Les», revisión del 2026-06-16) trata solo el edificio histórico: construido en 1834 y reformado en 1852, propiedad comunal arrendada al barón de Les y otros socios, cerrado en los años sesenta por la central de Sant Joan de Toran; «En el 2000 s'estava bastint un nou edifici més avall de la vila». — [ca.wikipedia, Banys de Les](https://ca.wikipedia.org/wiki/Banys_de_Les)

### Inferences
- La fecha oficial de inauguración (principios de 2003) **confirma** la del informe. La web oficial es la fuente primaria de esa fecha.
- La web hace suya la tesis de las inscripciones romanas auténticas y de la visita de Pompeyo. Es discurso comercial y no corrige la crítica de las inscripciones probablemente falsas. Atribuir «Baronía» a la época romana es anacrónico: la baronía es medieval o moderna.

### Gaps
- Promotor, inversión y arquitecto del edificio de 2003: la web no dice nada.
- **No existe ningún artículo en ca.wikipedia ni en es.wikipedia sobre «Termas Baronía de Les».** `https://ca.wikipedia.org/wiki/Termas_Baronía_de_Les` devuelve 404. Las búsquedas de «Termas Baronia», «termasbaroniadeles» y «Baronia de Les balneari» en las API de ca y es.wikipedia no dan ningún artículo sobre el spa, solo «Banys de Les» (edificio histórico). Algunas consultas a es.wikipedia fallaron por respuestas vacías, así que la búsqueda en es.wikipedia no es exhaustiva.

## Restaurante «Es Banhs» u otra oferta gastronómica, colaboraciones o packs con restaurantes

### Takeaway
La web oficial **no menciona** el restaurante Es Banhs, ni ningún otro restaurante, cafetería o pack con restauración. La única oferta para comer o beber es la «selección de tés e infusiones» del espacio de relax, y una cerveza artesana con agua termal en la tienda en línea, agotada.

### Cited Findings
- Espacio de relax con «selección de tés e infusiones». — [Circuito termal](https://www.termasbaroniadeles.com/instalaciones)
- «Pack duo Cerveza artesana con agua termal», agotado; la ficha es de 2019. — [Shop](https://www.termasbaroniadeles.com/shop); [store-products-sitemap](https://www.termasbaroniadeles.com/store-products-sitemap.xml)
- El texto de las 37 páginas no contiene ninguna mención de «Es Banhs», restaurante, cafetería, menú ni hotel. — páginas listadas al principio (búsqueda en el texto extraído)

### Inferences
- Confirma que el restaurante Es Banhs es un negocio independiente, sin vínculo comercial con el spa visible en la web oficial.

### Gaps
- Que no exista ningún acuerdo informal con restaurantes u hoteles (el informe cita el Hotel Juan Canejan y RV Hotels) no se puede afirmar a partir de la web.

## Empresa explotadora (razón social, NIF), contacto, teléfono, correo, dirección

### Takeaway
La web oficial **no tiene aviso legal ni política de privacidad**, así que no da razón social ni NIF. Contacto oficial: teléfono **+34 973 648 717**, correos **info@termasbaroniadeles.com** (página de contacto) y **termasbaroniadeles@gmail.com** (sistema de reservas), dirección **Carrer de les Termes / Carrer des Termes s/n, antiguo Camino de la Lana, 25540 Les**.

### Cited Findings
- «Tel:+34 973 648 717 · Email: info@termasbaroniadeles.com · Carrer de les Termes s/n - Antiguo Camino de la lana · 25540 Les, Val D'Arán · Lleida.» — [Contacto](https://www.termasbaroniadeles.com/contacto)
- Portada: «Carrer de les termes s/n, 25540 Les, Val D'Arán». — [Inicio](https://www.termasbaroniadeles.com/)
- Reservas: «Termas Baronía de Les, Les, Spain · +34 973648717 · termasbaroniadeles@gmail.com». Dirección configurada como «CARRER DES TERMES S/N», 25540 Les, CT, ES, con coordenadas 42.8142446, 0.7127283. — [Página de servicio](https://www.termasbaroniadeles.com/service-page/circuito-termal); [Book Online, HTML](https://www.termasbaroniadeles.com/book-online)
- `/aviso-legal` y `/politica-de-privacidad` devuelven HTTP 404, y ninguna página del sitemap es un texto legal. No aparece ningún NIF/CIF ni ninguna forma societaria (S.L., S.A.) en el HTML de las páginas descargadas. — [Sitemap de páginas](https://www.termasbaroniadeles.com/pages-sitemap.xml)
- El único nombre de titular que aparece es el comercial, «Termas Baronía de Les» (businessName de Wix y pie «© 2018 Termas Baronía De Les»). — [Inicio](https://www.termasbaroniadeles.com/)

### Inferences
- El teléfono oficial coincide con el del informe (973 64 87 17).
- Hay dos grafías de la calle, «Carrer de les Termes» (catalán) y «Carrer des Termes» (forma aranesa). La forma aranesa marcada con † en el informe («C/ Es Termes») no aparece así en la web.
- La falta de aviso legal es un incumplimiento aparente de la LSSI (art. 10) en una web con venta en línea. Es una inferencia, no un hecho comprobado jurídicamente.

### Gaps
- Razón social, NIF y propietario: **no están en la web**. Hay que consultar el BORME o el registro mercantil, o pedirlos en el correo o la factura de una reserva.
- Perfiles en redes (Instagram, Facebook, X): la web no los enlaza en el texto extraído; no verificado.
