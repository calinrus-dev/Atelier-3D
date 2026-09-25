# Investigación de herramientas y plan de evolución

Revisión de fuentes oficiales: 25/09/2026. Investigación documental, sin licencias ni pruebas prácticas de los competidores. Los precios mostrados están en USD, no convertidos a euros; impuestos, pago anual/mensual y condiciones deben compararse por separado. El producto de 150 €/mes citado por el usuario aún no está identificado.

## Conclusión de producto

El objetivo es editar una escena completa, recorrerla con comodidad y comparar acabados. Importar un piso completo y construirlo por módulos son dos entradas al mismo documento. La aplicación mantiene vocabulario de herramienta: proyectos, estancias, modelos, materiales, iluminación, recorrer y exportar. El contexto de uso no se convierte en mensajes comerciales, eslóganes ni pantallas promocionales.

No tomar «combinar celdas» como arquitectura de todo el producto: una vivienda es un espacio continuo con habitaciones identificables, paredes, huecos y conexiones. Pasar del salón al pasillo no exige fusionarlos. «Conectar con puerta» conserva ambas estancias; «Combinar» retira una separación para cocina abierta o salón-comedor. En una evolución posterior las medianeras deben ser entidades compartidas con dos acabados, no dos paredes que puedan divergir. La primera implementación modular debe declarar esta limitación y no prometer BIM.

## Qué aporta cada referencia

**Twinmotion:** referencia para presentación local y calidad de visualización. Su documentación distingue VR en editor/presentación local y contenido de Twinmotion Cloud; no dar por hecho que todos los formatos cloud tienen navegación libre equivalente. La licencia publicada cuesta 445 USD por puesto/año con Cloud; existe uso gratuito sujeto al umbral de ingresos de un millón de USD. No sirve asumir que toda la competencia cuesta 150 €/mes. [Licencia](https://www.twinmotion.com/license) · [VR](https://dev.epicgames.com/documentation/en-us/twinmotion/viewing-twinmotion-content-in-virtual-reality) · [Configuraciones Cloud](https://www.twinmotion.com/twinmotion-cloud).

**Enscape:** referencia para integración en SketchUp/Revit y recorrido inmediato desde el modelo de autoría. Documenta Quest 3/Vive Pro 2, teletransporte, minimapa y menú sobre el mando; VR no está disponible en Mac según la guía consultada. Solo se anuncia desde 47,90 USD/mes facturados anualmente, no una cuota mensual comparable directamente. La calidad VR depende de un PC/GPU adecuado. [Funciones](https://www.chaos.com/enscape/features) · [Gafas y controles](https://docs.chaos.com/display/ESKETCHUP/Virtual%2BReality%2BHeadset) · [Tarifas](https://www.chaos.com/enscape/buy-online).

**D5:** referencia para presentación guiada. Interactive Presentation prepara estados de materiales, visibilidad, entorno, transformaciones y cámara, accionados por diapositivas o elementos 3D. Dispone de VR; su guía dice que Pixel Streaming funciona actualmente en LAN. La tarifa dinámica no permitió fijar un precio fiable en esta consulta. [Guía oficial](https://www.d5render.com/posts/interactive-3d-presentation-d5-step-by-step) · [Planes](https://www.d5render.com/pricing).

**Shapespark:** referencia para visitas web. Usa lightmaps calculados con trazado de caminos; eso es distinto de calcular iluminación global dinámica en cada fotograma. Su registro de cambios documenta mandos visibles, colisiones VR y cambio de escena. La página de tarifas muestra Standard 49 USD/mes y Plus 99 USD/mes; alojamiento propio requiere Premium. No confundir visor entregable con hosting gratuito. [Iluminación](https://help.shapespark.com/hc/en-us/articles/360009198617-Bake-Lightmap-baking) · [Cambios](https://www.shapespark.com/changelog) · [Planes](https://www.shapespark.com/pricing).

**SENTIO VR:** referencia para operación con gafas y reuniones. Distingue tours panorámicos de paseos 3D/BIM: Lite 2.000 USD/año para 360°; Advanced 3.000 USD/año añade walkthroughs 3D y formatos de construcción. Que ambos se vean en gafas no significa que ambos permitan moverse libremente. [Planes y funciones](https://www.sentiovr.com/pricing).

**HomeByMe:** referencia para edición comprensible: dibujar la planta a escala o partir de una imagen/plano, luego amueblar y presentar. Adoptar esa claridad sin exponer la complejidad de un editor general de videojuegos. [Funciones profesionales](https://home.by.me/en/pro-features/).

## Arquitectura recomendada

Mantener Tauri/React para autoría y Three/WebXR para publicación ligera. No reescribir ahora el editor en Unity. GLB es el intercambio inicial con SketchUp y Unity: conserva las capacidades compatibles, no scripts, shaders de terceros, datos BIM ni una sincronización en vivo. Si las pruebas con un piso real demuestran que WebXR no alcanza el rendimiento/calidad requeridos, evaluar un reproductor nativo OpenXR como producto separado, manteniendo el documento y el editor existentes.

Dos perfiles técnicos de salida propuestos: **ligero** para navegador y dispositivos autónomos (geometría optimizada, texturas acotadas, iluminación horneada cuando exista un proceso real) y **calidad** en PC (mayor detalle, más iluminación dinámica). El vídeo se calcula aparte a FPS fijos; su fluidez no demuestra rendimiento interactivo. Mantener funcionamiento local independiente de servicios de streaming.

El realismo requiere materiales PBR correctos a escala, UV válidas, luz indirecta, reflejos coherentes, buen contenido y exposición. Añadir luces y sombras mejora la base; no equivale por sí solo a Enscape/D5. Comparar la misma vivienda, cámara y GPU antes de afirmar equivalencia. La iluminación horneada exige recalcular al mover muros y manejar explícitamente cambios de acabados.

## Plan con puertas de aceptación

1. **Base fiable y piso de referencia.** Git, descomposición del inspector, huecos transitables, espacios contiguos, colisión sobre geometría, luminarias persistentes y recorrido entre estancias. Demo de un piso con salón, cocina, dormitorio, baño y pasillo; importar además un modelo real del cliente cuando esté disponible. Comprobar dimensiones, guardado, undo, publicación y MP4.
2. **Navegación y variantes.** Separar «Editar» y «Presentar». En recorrido: plano con posición/estancias, puntos guardados, siguiente/anterior, selección de acabados y restablecer vista. Guardar variantes locales y un resumen de selecciones con fecha/versión. El inspector muestra sólo controles correspondientes al modo activo.
3. **Realismo medido.** Evaluar un pipeline de lightmaps/reflejos y optimización de assets con el piso de referencia. Preparar tres ambientes (día/tarde/noche) y comparación idéntica. Presupuesto inicial propuesto, no rendimiento demostrado: PC 60 FPS; gafas frecuencia nativa elegida (72/80/90 Hz), percentiles y frames perdidos durante 10 minutos. Publicar hardware y resolución junto al resultado.
4. **Interacción inmersiva.** Elegir un dispositivo y conexión, probar escala 1:1, altura de suelo, teletransporte, giro discreto, selección de materiales en el mando, recentrado, pausa, desconexión/reconexión y salida. Movimiento continuo voluntario. Pantalla espejo y reinicio de sesión. Requiere prueba física antes de declarar compatibilidad.
5. **Interoperabilidad y entrega.** Matriz por formato y versión: GLB/glTF verificado; SketchUp/Unity vía exportador compatible y fixture real; SKP/IFC/FBX como adaptadores separados si aportan demanda. Instalador, actualización y firma, copia portable, exportaciones con licencia de contenido y pruebas en máquina limpia.
6. **Validación de uso.** Dos plantas diferentes y un catálogo limitado de acabados. Medir preparación del piso, arranque del recorrido, tareas sin ayuda, estabilidad durante 30 minutos y recuperación. Evaluar con usuarios antes de ampliar distribución y complejidad.

## Diferenciación viable y límites

La mejora inicial es reducir preparación y fricción: una misma escena editable sirve para recorrido local, navegador y vídeo, con catálogo reutilizable y variantes. «Mejor» debe medirse en esas tareas, no afirmarse para todo el renderizado. Comparar costes de preparación, hardware, alojamiento y mantenimiento por separado de la cuota de licencia.

La investigación fundamenta el plan; no acredita integración física con gafas, equivalencia visual ni compatibilidad universal. El estado de las funciones construidas se mantiene por separado en STATUS.md.
