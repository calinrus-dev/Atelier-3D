# Navegación y manipulación · investigación y plan

25/09/2026 · Base inspeccionada: escritorio 0.3.1. **Implementado en 0.4.0; validación física pendiente.** Se conserva debajo el diagnóstico de 0.3.1 y el plan que originó los cambios. La petición posterior del usuario cambia una regla: seleccionar en el gestor centra por defecto, con preferencias Conservar/Centrar/Aislar; seleccionar en el visor conserva la cámara.

Implementado: coordinador de gestos, perfil explícito de touchpad, zoom anclado, arrastre sobre apoyo, eje vertical y giro horizontal, ejes avanzados, restricciones por malla orientada con deslizamiento, planta ortográfica persistente/exportable, selección en primera persona, inspector y actualización incremental del visor. Los controles de cámara mantienen límites amplios de 1,5 cm–10 km; no ajustan todavía ese rango automáticamente al tamaño de la escena. Las hitboxes del gizmo son las de Three; su tamaño visual se redujo, pero no se ha certificado una zona uniforme de 12–16 px.

Evidencia: QA_REPORT.md y los informes 0.4. Pruebas físicas con ratón/touchpad, inercia específica de cada driver y gafas siguen pendientes. La medición de render offscreen no se anuncia como FPS del editor.

La prioridad es que cada gesto tenga un resultado predecible: seleccionar sin mover la cámara, navegar sin cambiar la selección y colocar una pieza sin saltos. La suavidad se ajustará después de separar esas acciones. Conservaremos importación, catálogo, matrices, historial, exportación y el trabajo ya probado.

## Qué explica la sensación actual

Estos puntos se verificaron en el código; atribuirles toda la sensación percibida sería una inferencia. Todavía falta observar una sesión con ratón y touchpad físicos.

- **Clic y órbita comparten entrada.** `Viewport.tsx` asigna rotación al botón izquierdo y acepta selección por debajo de 4 píxeles de movimiento. Existe protección contra arrastres grandes, pero OrbitControls puede empezar a rotar antes de que un gesto pequeño deje de contar como clic.
- **El touchpad cambia de acción según la dirección de cada evento.** En el manejador de rueda, un delta horizontal dominante desplaza; en otro caso el vertical acerca. Una diagonal puede alternar ambas decisiones. La prueba automatizada anterior verifica desplazamientos de cámara, no la comodidad ni los eventos de un dispositivo físico.
- **El zoom no recibe el punto señalado.** La ruta personalizada consume la rueda y llama a `dollyIn`; no transmite las coordenadas necesarias para acercarse hacia el cursor. Tener amortiguación no corrige ese centro de interés.
- **Mover empieza con una herramienta demasiado general.** El manipulador usa tres ejes del mundo; no hay arrastre directo del cuerpo del mueble sobre su plano de apoyo. Con Ajustar activado, el salto es de 10 cm; el giro salta 15°.
- **Los límites dan información tarde.** Ante una posición inválida se restaura el último estado válido del objeto, pero el motivo llega al soltar y el pivote puede seguir el intento de movimiento. Las cajas alineadas al mundo son conservadoras: rechazan encajes que visualmente podrían ser válidos.
- **Hay dos inconsistencias funcionales.** `canSelect` bloquea toda selección en Recorrer, impidiendo allí las variantes por clic. El filtro de clic derecho compara origen y final, por lo que un arrastre que vuelve al inicio puede abrir el menú.
- **Rendimiento por medir.** El visor reconstruye la escena cuando cambia el documento; las restricciones recalculan cajas/geometrías durante el movimiento. Son candidatos a causar tirones, todavía sin un perfil que cuantifique su coste.

Referencias locales: [Viewport](../packages/viewer-runtime/Viewport.tsx), [SelectionControls](../packages/viewer-runtime/SelectionControls.tsx), [WalkControls](../packages/viewer-runtime/WalkControls.tsx), [restricciones](../packages/scene-core/constraints.ts) y [transacciones de transformación](../packages/scene-core/transform.ts). Las transacciones ya permiten un deshacer por gesto y cancelación exacta: se conservarán.

## Qué tomar de otras herramientas

SketchUp ofrece órbita temporal con la rueda pulsada, desplazamiento temporal y zoom de rueda centrado en el cursor. Es una referencia útil para inspeccionar habitaciones sin abandonar la herramienta de edición. [Manual de SketchUp](https://help.sketchup.com/en/sketchup/viewing-model).

Unity ofrece encuadre de selección con F, órbita con Alt+arrastre y navegación libre con botón derecho y WASD. Unreal también distingue herramientas de transformación, enfoque y navegación, aunque sus combinaciones de botones difieren. No hay un único mapa universal que copiar. [Manual de Unity](https://docs.unity3d.com/Manual/SceneViewNavigation.html), [controles de Unreal](https://dev.epicgames.com/documentation/unreal-engine/viewport-controls-in-unreal-engine).

Blender permite ajustar centro de órbita, profundidad y zoom al ratón. La enseñanza aplicable es hacer estable el punto de interés y permitir adaptar la sensibilidad al dispositivo. [Preferencias de navegación de Blender](https://docs.blender.org/manual/en/latest/editors/preferences/navigation.html).

Three.js proporciona controles de órbita, objetivo, amortiguación y zoom al cursor. Eso es una base técnica, no una política completa de interacción para el editor. Además, los eventos 3D pueden propagarse entre objetos intersectados: la prioridad de selección debe ser deliberada. [OrbitControls](https://threejs.org/docs/pages/OrbitControls.html), [eventos de React Three Fiber](https://r3f.docs.pmnd.rs/api/events).

La propuesta siguiente es una decisión para Atelier; no se presenta como estándar de esas aplicaciones.

## Comportamiento propuesto

### Seleccionar y navegar

- **Clic izquierdo:** seleccionar el mueble completo; Ctrl/Mayús suma o retira piezas. Clic en vacío limpia la selección. Seleccionar en el visor conserva la cámara. En el gestor, la preferencia nueva determina si conserva, centra o aísla.
- **Órbita:** rueda pulsada y arrastre; Alt+arrastre izquierdo como alternativa sin botón central. Mantener el horizonte vertical y un pivote estable durante el gesto. F encuadra la selección y establece ese punto de interés; Inicio encuadra la escena.
- **Desplazamiento:** Mayús+rueda pulsada o Espacio+arrastre izquierdo. Botones visibles equivalentes para quien no use atajos.
- **Acercar:** rueda hacia el punto bajo el cursor; +/− hacia el centro cuando se usa teclado. Distancias mínima/máxima proporcionales al contenido, con límites que no impidan inspeccionar objetos pequeños.
- **Touchpad:** perfil explícito en Configuración. Dos dedos desplazan en ambos ejes; pinch acerca al cursor; Alt+arrastre orbita. Añadir dirección y sensibilidad. Si un driver no entrega pinch, mantener +/− y botones como alternativa. No deducir el dispositivo únicamente por la dominancia de `deltaX`.
- **Clic derecho en edición:** menú contextual. Una trayectoria que superó el umbral de arrastre no abre el menú aunque vuelva al punto inicial.
- La rueda sobre un panel desplaza ese panel; la cámara responde solo sobre el visor. Diálogos, menús e inputs tienen prioridad sobre atajos de escena.

Se mantendrán los atajos actuales M/R/E y se añadirá Q para selección. La ayuda y los títulos de botones mostrarán el mapa elegido; cambiar de perfil no alterará las medidas ni los documentos.

### Colocar, mover y girar

- **Mover (M):** arrastrar una pieza seleccionada sobre el suelo o su superficie de apoyo. Conservar el punto de agarre para evitar saltos al centro. Un control vertical separado modifica altura; los ejes XYZ quedan disponibles como opción avanzada.
- **Girar (R):** aro horizontal principal, ángulo visible y giro alrededor del centro/base de apoyo. Los otros ejes se muestran al pedirlos. La previsualización de inserción conserva su giro rápido y Esc.
- **Tamaño (E):** proporciones activadas inicialmente, dimensiones reales visibles y entrada exacta m/cm/mm. No escalar involuntariamente desde Mover. Transformaciones bajo padres girados o escalados deben conservar las matrices válidas existentes.
- **Ajuste:** movimiento libre inicialmente en el nuevo perfil; imán visible para pasos de 1/5/10 cm y 15°. Preservar la preferencia guardada del usuario. Mayús durante el arrastre ofrece precisión, sin cambiar la multiselección de un clic. Mantener Alt+flechas 10 cm, Alt+Mayús+flechas 1 cm y los giros por teclado existentes.
- **Límites:** detener o deslizar contra la pared; indicar el obstáculo durante el gesto. El objeto válido, su contorno y el manipulador deben coincidir. Una posición solicitada inválida puede mostrarse como guía tenue, nunca como colocación aceptada.
- **Apoyos:** distinguir suelo, mesa, pared y techo. Permitir decoración apoyada y alfombras; revisar el caso silla bajo mesa usando formas de colisión adecuadas, no solo cajas envolventes. Para GLB arbitrarios sin datos fiables, explicar la aproximación y ofrecer desactivar límites.
- Controles con tamaño estable en pantalla, zona de acierto inicial de 12–16 píxeles CSS y estados hover/selección diferenciados. Son valores a validar, no una garantía ergonómica ya medida.

### Planta y primera persona

Planta debe usar una cámara ortográfica real, conservando el centro al entrar y salir. Hoy es una perspectiva vista desde arriba. Ofrecer frente/lateral como vistas secundarias, sin añadir otra barra permanente.

En Recorrer, WASD/flechas caminan a una altura inicial de 1,65 m, modificable. Arrastrar para mirar solo después de superar el umbral; un clic breve selecciona un mueble y abre variantes disponibles. Esc libera la interacción y vuelve a edición. El movimiento se detiene al perder foco. Mantener la implementación XR existente y validar después con gafas físicas; las pruebas de escritorio no certifican VR.

## Orden de ejecución y comprobación

### 1. Resolver conflictos de gestos — prioridad inmediata

Crear un coordinador de entrada con estados explícitos: pendiente, seleccionar, orbitar, desplazar, transformar y recorrer. Una vez iniciado, un gesto tiene un solo propietario. Prioridad: interfaz → manipulador/colocación → objeto → cámara. Usar desplazamiento máximo desde el inicio, no solo la distancia al soltar. Gestionar captura, cancelación, pérdida de captura y pérdida de foco.

Corregir la selección en Recorrer y el clic derecho de ida/vuelta. Centralizar la resolución de atajos de App/Viewport conservando sus comandos. Antes de cambiar controles, registrar posición de cámara, matrices, eventos e historial en escenas de prueba.

**Aceptación:** 100 clics no cambian la cámara; órbita/desplazamiento no editan ni borran selección; arrastre de gizmo no mueve cámara; Esc restaura matrices; perder foco detiene el gesto. Cero operaciones de deshacer para clics o movimientos nulos; una por transformación confirmada.

### 2. Cámara coherente con ratón y touchpad

Aplicar el mapa anterior, normalizar unidades de rueda y mantener la acción durante la secuencia de gestos/inercia. Implementar el anclaje del zoom mediante punto de intersección/plano de respaldo y conservarlo durante el acercamiento. No basta activar `zoomToCursor`: el `dollyIn` personalizado actual evita el cálculo de coordenadas del manejador de rueda de `three-stdlib`.

Usar una sola capa de suavizado, dependiente del tiempo. Las transiciones de encuadre se interrumpen inmediatamente con entrada nueva; reducir movimiento las desactiva. El arrastre de objetos permanece directamente ligado al puntero.

**Aceptación:** diagonales de touchpad no alternan pan/zoom; mismo gesto con distinta frecuencia produce distancia equivalente; punto de zoom estable con objetivo inicial de error ≤2 píxeles cuando no actúan límites. Guardar, seleccionar y editar no reinician la cámara.

### 3. Manipulación sencilla y restricciones comprensibles

Aprovechar `TransformSession` para arrastre sobre apoyo, giro horizontal, entrada exacta y previsualización reversible. Separar detección amplia por cajas de una comprobación más precisa orientada a la pieza; almacenar cajas locales y actualizar solo lo necesario. Unificar límites de gizmo, teclado, duplicación, sustitución y colocación.

**Aceptación:** colocar junto a paredes sin atravesarlas ni saltar; girar muebles en una estancia rotada; apoyar lámpara/decoración; probar silla/mesa y alfombra; mismo resultado con ratón e inspector. Multiselección, padres con escala no uniforme, undo/redo y cancelación exacta conservan sus pruebas.

### 4. Planta, recorrido y pulido medido

Incorporar cámara ortográfica y transiciones coherentes; separar clic/arrastre en recorrido. Revisar reconstrucciones de escena y medir tiempo por frame antes de optimizar. Añadir ayuda contextual pequeña al gesto activo, sensibilidad y restauración de preferencias.

**Aceptación:** altura de ojos persistente; variantes por clic al recorrer; retorno a la cámara de edición; ninguna tecla de movimiento actúa escribiendo. La planta no cambia escala aparente con la profundidad.

Medir en escenas pequeñas y grandes con hardware, resolución y número de mallas registrados. Objetivo inicial: navegación cercana a 60 FPS en el fixture de referencia y sin pausas de reconstrucción perceptibles al soltar; publicar percentiles/peores pausas y condiciones, sin anunciar un rendimiento universal.

## Validación final

Repetir pruebas automatizadas en navegador y en el ejecutable WebView2: escalas de interfaz 100/125/175%, menús, cámara, selección, transformación y guardado. Añadir una sesión manual con ratón y touchpad físicos que incluya diagonales, pinch, inercia, arrastre fuera del visor y pérdida de foco. Una grabación corta mostrará seleccionar → mover → girar → deshacer → recorrer → volver.

La entrega deberá distinguir: comportamiento implementado, prueba automatizada pasada y valoración manual pendiente. Los resultados existentes de `native-navigation-qa.json` no se reutilizarán como prueba de que este nuevo diseño ya funciona.
