# Atelier 3D · Plan 1.0

**Revisión posterior de cierre:** [Qué falta para instalar y distribuir la 1.0](CIERRE_1_0_ES.md). Este documento conserva la propuesta y auditoría de base; el estado actualizado de las 48 tareas está en [RELEASE_1_0_PROGRESS.json](RELEASE_1_0_PROGRESS.json).

26 de septiembre de 2026. Base auditada: **0.9.5 · ec95554**. Plan propuesto; no cambia el estado de implementación de la 0.9.5.

[Abrir la vista navegable](plan-1.0/index.html) · [Estado de producto](STATUS.md) · [Informe de pruebas](QA_REPORT.md)

La 0.9.5 tiene un recorrido de trabajo real: crear e importar, organizar, editar, guardar, presentar y exportar. La 1.0 debe cerrar la continuidad y la fiabilidad de ese recorrido. Añadir más controles sin resolver identidad de paredes, reimportación, calidad visual y navegación produciría más inconsistencias.

## 1. Método y evidencia

Auditoría documental y de código del repositorio, contrastada con QA_REPORT.md, STATUS.md y los informes locales de examples/release-0.9.5. Se ha vuelto a ejecutar npm test: 76 pruebas en 14 archivos, todas correctas. No se han repetido en esta revisión las pruebas nativas, la instalación ni los renders: su evidencia pertenece al cierre de 0.9.5 del mismo día.

La investigación de herramientas es documental, en fuentes oficiales consultadas el 26/09/2026. No constituye una prueba práctica de esos programas, sus últimas versiones completas ni su interoperabilidad con Atelier. Las propuestas derivadas de la comparación son decisiones de diseño, no capacidades ya implementadas.

No se asigna un porcentaje global de finalización: un botón, una implementación y una prueba real son evidencias distintas. Los límites y los ensayos pendientes se mantienen explícitos.

Este trabajo produce el plan y su vista navegable. No modifica la aplicación instalada, las licencias, el instalador ni el ZIP de distribución.

- **Prueba nueva:** npm test: 76/76 en 14 archivos. Lógica y regresiones cubiertas por ese conjunto; no acredita comodidad con dispositivos físicos.

- **Evidencia revisada de 0.9.5:** 17 pruebas Rust de aplicación, 2 del emisor, typecheck, lint, clippy y 2 E2E documentados. Dos pruebas portables históricas quedan excluidas de la ejecución ordinaria.

- **Salida real revisada:** MP4 H.264/AAC de 2 s, 48 frames, 1280×720 a 24 FPS, decodificado y reproducido; PDF de cuatro páginas; IFC básico atravesando worker/WASM y almacenamiento nativo. No representan exportaciones largas ni BIM general.

- **Pendiente de ensayo:** Sesión física XR, comodidad de ratón/touchpad, varios Windows/GPU, instalación limpia, lectores de pantalla, recorrido completo mediante selectores de Windows e intercambio real con SketchUp/Unity/Blender.

## Seis funciones concretas: revisión de cobertura

Ampliación solicitada el 26/09/2026. Se ha leído el nuevo adjunto completo y se distingue su texto de esta petición concreta. La lista siguiente corrige omisiones del plan: varias ideas estaban descritas solo parcialmente y AR móvil estaba pospuesta. Aquí se explicitan entregables; no se implementan funciones por modificar el plan.

### Foto HD local con Path Tracing · R05

**Antes en el plan/app:** La biblioteca estaba apuntada para evaluar; faltaba comprometer una función completa de captura.

**Ahora en el alcance 1.0:** Se incorpora Capturar foto HD: estado y cámara congelados en una copia, acumulación progresiva, calidad/muestras, progreso, cancelar, continuar refinando y guardar PNG en la galería. La UI sigue respondiendo. Puede avanzar sin esperar al horneado de luz de todo el piso.

**Criterio y límites:** 5–10 segundos es un presupuesto de previsualización a medir, no garantía de imagen convergida. Hay que adaptar materiales, instancias y auxiliares de espejos/cortes al renderer elegido. No se promete Path Tracing interactivo o de vídeo con este bloque.

Fuentes: [three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer).

### Antes/después y escenarios A/B con cortina · N06

**Antes en el plan/app:** Hay propuestas guardadas y comparación de dos muebles en vistas independientes. El plan proponía una cámara común, pero no concretaba una cortina de escenas completas.

**Ahora en el alcance 1.0:** Se añade base Existente y propuestas nombradas con identidad persistente, cámara común, conmutación y cortina accesible. Conservar geometría, materiales, variantes, luces y ambiente de cada revisión; exportar comparación al visor web, PNG y PDF.

**Criterio y límites:** Reutilizar y migrar snapshots existentes. No limitar a tres nombres fijos ni resolverlo etiquetando nodos: una pared eliminada y una luz cambiada deben sobrevivir en su escenario correcto. El botón actual de guardar propuesta copia nodos/selecciones, pero no luces/ambiente; requiere corregir y probar ese contrato.

### Cotas automáticas y pasos mínimos · G05

**Antes en el plan/app:** La cinta A-B ya existe; el aviso actual comprueba la anchura de puertas/pasos, no el hueco entre muebles. El plan sí incluía ampliar el análisis.

**Ahora en el alcance 1.0:** Se explicitan cotas contextuales de selección y distancias a obstáculos, etiquetas legibles en pantalla y exportación, y zonas de paso resaltadas con anchura medida y umbral configurable. Comprobar también apertura de hojas/cajones.

**Criterio y límites:** Rayos a altura de cadera pueden ayudar al diagnóstico, pero no bastan para afirmar transitabilidad. Usar volumen y continuidad de ruta, con tolerancias. Mostrar milímetros no convierte un modelo sin escala o un plano deformado en una medición exacta. Los avisos no certifican cumplimiento normativo.

### Calco a escala sobre PNG, JPG y PDF · G03

**Antes en el plan/app:** Hay calibración por dos puntos y trazado rectangular sobre imagen en un panel. Faltaban PDF, referencia persistente en planta y trazado por esquinas.

**Ahora en el alcance 1.0:** Se incorpora selección de página PDF y rasterización local, plano como recurso con escala/origen/rotación/opacidad, bloqueo, recalibración y trazado de tabiques por puntos directamente en planta. El portable conserva referencia y unidades.

**Criterio y límites:** PDF.js es candidato para renderizar páginas, no para reconocer muros automáticamente. Un escaneo puede estar deformado: contrastar una segunda cota. No prometer un piso exacto en 60 segundos con cualquier imagen.

Fuentes: [Render de páginas con PDF.js](https://mozilla.github.io/pdf.js/examples/).

### Secciones dinámicas con relleno sólido · G06

**Antes en el plan/app:** Los cortes X/Y/Z ya funcionan en visor y render; faltaba el cierre visual sólido de lo seccionado.

**Ahora en el alcance 1.0:** Se añade altura numérica/preset de planta, cara de corte con relleno o trama, contorno y opciones de cotas. Reutilizar los planos existentes y conservar la geometría original. Sección coherente en visor, PNG, vídeo y PDF.

**Criterio y límites:** clippingPlanes recorta; el relleno requiere trabajo adicional de stencil o geometría de cierre. El stencil del raster no se traslada automáticamente al Path Tracing: definir un adaptador geométrico o indicar esa combinación como no disponible hasta validarla.

Fuentes: [Ejemplo oficial de corte y stencil](https://threejs.org/examples/webgl_clipping_stencil.html).

### Ver en mi espacio mediante QR · V06

**Antes en el plan/app:** El QR actual abre una URL HTTPS introducida. AR móvil completa se había dejado después de la 1.0.

**Ahora en el alcance 1.0:** Se incorpora a 1.0 un puente AR acotado: pieza o conjunto ligero seleccionado, variante actual, medidas y origen correctos; publicación HTTPS accesible desde móvil, botón AR según capacidad y fallback al visor 3D. Evaluar model-viewer con WebXR/Scene Viewer y Quick Look/USDZ.

**Criterio y límites:** Validar Android e iPhone físicos. Quick Look/Scene Viewer son experiencias nativas y no transportan la UI/JavaScript del configurador; congelar la variante exportada. Registrar un piso entero sobre el espacio real, oclusión y anclajes persistentes quedan como ampliación posterior.

Fuentes: [Rutas AR de model-viewer](https://modelviewer.dev/examples/augmentedreality/) · [Quick Look de Apple](https://developer.apple.com/quick-look-gallery/).

## 2. Qué está hecho y qué falta

### A01 · Proyecto, guardado y recuperación

**Estado: Parcial.** Hay guardado atómico con sync_all, copia .bak, checkpoints, recuperación como proyecto nuevo, portables y undo/redo acotado. La inicialización todavía propaga errores de SQLite o de un manifiesto de biblioteca; el arranque puede terminar antes de mostrar recuperación.

Evidencia y límite: storage::init carga índice y archivos auxiliares con propagación de errores; main setup termina en expect. Riesgo deducido del código, no corrupción reproducida en esta revisión.

Código/evidencia: [apps/desktop/src-tauri/src/storage.rs:38](../apps/desktop/src-tauri/src/storage.rs), [apps/desktop/src-tauri/src/storage.rs:68](../apps/desktop/src-tauri/src/storage.rs), [apps/desktop/src-tauri/src/main.rs:750](../apps/desktop/src-tauri/src/main.rs). Siguiente trabajo: **B01, B02, B03**.

### A02 · Interfaz y estructura del editor

**Estado: Implementado con límites.** Temas, acento, escala, árbol separado del inspector, + contextual de muebles, arrastre entre estancias, menús, paleta y 23 atajos existen. App.tsx se ha reducido de 5.819 a 33 líneas; workspace/ contiene servicios por responsabilidad, composición, inspector y diálogos tipados. Los recorridos de editor, tutorial y exportación se verifican tras la extracción.

Evidencia y límite: flow.json verifica +, paleta, metadatos y plano; las pruebas históricas cubren exclusión de menús y pies de formularios. No se ha inspeccionado visualmente cada diálogo en esta revisión.

Código/evidencia: [apps/desktop/src/App.tsx](../apps/desktop/src/App.tsx), [apps/desktop/src/ActionPalette.tsx](../apps/desktop/src/ActionPalette.tsx), [packages/viewer-runtime/shortcuts.ts](../packages/viewer-runtime/shortcuts.ts). Siguiente trabajo: **B04, U01, U02, U03**.

### A03 · Selección, movimiento y precisión

**Estado: Parcial.** La selección desde fuera atraviesa cerramientos, el árbol sigue la pieza, hay arrastre, gizmos, cancelación, límites y colisiones. El imán busca puntos y bordes cercanos al cursor; no equivale a elegir un vértice de origen y hacerlo coincidir con una cara o vértice de destino.

Evidencia y límite: nearestSceneFeature recorre mallas y genera bordes; omite geometrías con más de 100.000 posiciones. Conviene indexar y medir antes de ampliar la búsqueda. Las cajas de objetos no son una prueba general de paso libre.

Código/evidencia: [packages/scene-core/snapping.ts:57](../packages/scene-core/snapping.ts), [packages/viewer-runtime/SelectionControls.tsx](../packages/viewer-runtime/SelectionControls.tsx), [packages/scene-core/clearance.ts](../packages/scene-core/clearance.ts). Siguiente trabajo: **U04, U05, G05**.

### A04 · Piso, estancias, paredes y huecos

**Estado: Parcial.** Se pueden conectar estancias, combinar celdas rectangulares en L/U, abrir puertas y ventanas y conservar mobiliario. Las paredes se identifican por coordenadas/longitud y los huecos compartidos se representan por dos entradas enlazadas. No existe todavía un muro compartido canónico con identidad independiente de su geometría.

Evidencia y límite: roomTiles genera IDs geométricos. connectRooms duplica un hueco enlazado en ambos lados; mergeRooms exige altura y espesor compatibles. No hay editor libre de paredes oblicuas, niveles ni escaleras.

Código/evidencia: [packages/document/spatial.ts:125](../packages/document/spatial.ts), [packages/scene-core/apartment.ts](../packages/scene-core/apartment.ts). Siguiente trabajo: **G01, G02, G03, G04**.

### A05 · Catálogos y materiales

**Estado: Implementado con límites.** Hay 56 piezas base, acabados procedurales, catálogo global y de proyecto, paquetes de recursos, variantes y ficha comercial. Falta un flujo completo de procedencia, actualización de definiciones/instancias, anclajes de colocación, revisión de medidas y materiales PBR con escala física consistente.

Evidencia y límite: La existencia de dimensiones geométricas no verifica las medidas comerciales de un producto. Los precios ausentes no deben convertirse en cero ni los modelos públicos adquirir permisos inventados.

Código/evidencia: [packages/document/index.ts](../packages/document/index.ts), [docs/ASSET_LICENSES.md](../docs/ASSET_LICENSES.md), [docs/STATUS.md](../docs/STATUS.md). Siguiente trabajo: **I01, I03, I04, I05**.

### A06 · Importación e interoperabilidad

**Estado: Parcial.** GLB/glTF estático conserva jerarquía, matrices y metadatos; IFC geométrico funciona en un fixture. Se rechazan GLB con skins o animaciones. La importación ordinaria genera UUID nuevos, por lo que no hay reimportación diferencial que conserve de forma fiable cambios locales.

Evidencia y límite: Un glTF exportado desde Unity o SketchUp es una ruta de intercambio, no lectura directa de .unity o .skp ni conversión de scripts, shaders o semántica BIM.

Código/evidencia: [packages/scene-core/index.ts:84](../packages/scene-core/index.ts), [packages/scene-core/index.ts:138](../packages/scene-core/index.ts), [docs/INTEROPERABILITY_ES.md](../docs/INTEROPERABILITY_ES.md). Siguiente trabajo: **I01, I02, I06**.

### A07 · Iluminación y realismo

**Estado: Parcial.** Existen iluminación artística por hora, luces puntuales/focos, materiales, un espejo planar y comportamientos compartidos con vídeo. No hay iluminación indirecta precalculada, pipeline UV2, probes completos, simulación óptica ni validación de escenas interiores realistas.

Evidencia y límite: render.json demuestra cambios de píxeles, repetibilidad temporal y ausencia de auxiliares del espejo en GLB. No demuestra realismo físico. El documento admite hasta 32 luces; el presupuesto efectivo de sombras es mucho menor.

Código/evidencia: [packages/scene-core/index.ts](../packages/scene-core/index.ts), [packages/document/index.ts](../packages/document/index.ts), [examples/release-0.9.5/render.json](../examples/release-0.9.5/render.json). Siguiente trabajo: **R01, R02, R03, R04, R05**.

### A08 · Presentación y recorrido

**Estado: Parcial.** Hay vistas de escena y pieza, comparación, variantes, primera persona, altura de ojos y colisiones. Falta convertirlo en una navegación orientada: plano con posición, habitaciones enlazadas, historial de vistas y rutas que respeten el espacio transitable.

Evidencia y límite: Existen pruebas automatizadas de foco y navegación, pero las mediciones offscreen históricas no equivalen a latencia interactiva ni a confort. Se necesitan sesiones humanas y métricas de un piso completo.

Código/evidencia: [packages/viewer-runtime](../packages/viewer-runtime), [docs/NAVIGATION_PLAN_ES.md](../docs/NAVIGATION_PLAN_ES.md), [docs/QA_REPORT.md](../docs/QA_REPORT.md). Siguiente trabajo: **N01, N02, N03, N06**.

### A09 · XR

**Estado: Pendiente de prueba física.** Existe sesión WebXR, referencia local-floor, teletransporte, giro por pasos, locomoción y activación por mando. En el equipo ensayado el contexto seguro y la API estaban presentes, pero no se ofrecía una sesión inmersiva. No hay reproductor nativo OpenXR.

Evidencia y límite: physicalSessionTested=false en la evidencia existente. HTTPS/contexto seguro es necesario, pero también importan dispositivo, navegador, runtime, permisos y GPU. No se puede declarar soporte universal Windows.

Código/evidencia: [packages/viewer-runtime/Immersive.tsx](../packages/viewer-runtime/Immersive.tsx), [docs/APARTMENT_VR_PLAN_ES.md](../docs/APARTMENT_VR_PLAN_ES.md), [docs/QA_REPORT.md](../docs/QA_REPORT.md). Siguiente trabajo: **D03, N04, N05**.

### A10 · Vídeo y entregables

**Estado: Implementado con límites.** MP4 real con FFmpeg, 16 tipos de plano, 8 recetas, cortes/fundidos, cámara guardada/recorrido, PNG, PDF y publicación web. El backend limita cada dimensión a 1.920 y la duración a 180 s. Usa imágenes temporales en disco y FFmpeg externo; no hay cola persistente ni editor de pistas completo.

Evidencia y límite: native.json/gallery.json verifican un vídeo corto real y su reproducción. La reserva de disco usa una estimación conservadora de frames sin comprimir. No se han probado 4K ni películas largas.

Código/evidencia: [packages/document/film.ts](../packages/document/film.ts), [apps/desktop/src-tauri/src/video.rs:107](../apps/desktop/src-tauri/src/video.rs), [apps/desktop/src-tauri/src/outputs.rs](../apps/desktop/src-tauri/src/outputs.rs). Siguiente trabajo: **V01, V02, V03, V04, V05, V06**.

### A11 · Licencias e instalación

**Estado: Implementado con límites.** Licencias Ed25519 de 30 días ligadas a equipo, autoridad protegida mediante DPAPI, generador con Llaves y actualización instalada. Falta ensayar máquina limpia, recuperación de autoridad y ciclo de actualizaciones. Authenticode está preparado, no aplicado.

Evidencia y límite: Una firma de licencia no cifra el documento ni sustituye la firma del ejecutable. DPAPI local requiere una estrategia explícita de copia recuperable; no implica revocación remota.

Código/evidencia: [docs/LICENSES_ES.md](../docs/LICENSES_ES.md), [docs/WINDOWS_SIGNING_ES.md](../docs/WINDOWS_SIGNING_ES.md), [docs/QA_REPORT.md](../docs/QA_REPORT.md). Siguiente trabajo: **Q03, Q04, Q05**.

### A12 · Idiomas, accesibilidad y acabado

**Estado: Parcial.** La interfaz es española. Temas y reducción de movimiento tienen pruebas parciales; no existe traducción completa a ocho idiomas ni auditoría integral de teclado/lector de pantalla. La fuente PDF actual no cubre chino/hindi.

Evidencia y límite: La cobertura de una pantalla o un contraste calculado no acredita toda la aplicación. La aceptación debe incluir formularios, modales, catálogo, visor y exportaciones.

Código/evidencia: [apps/desktop/src](../apps/desktop/src), [docs/QA_REPORT.md](../docs/QA_REPORT.md). Siguiente trabajo: **U02, Q01, Q02**.

## 3. Investigación y aplicación a Atelier

No hay una herramienta que convenga copiar completa. Se toma el mecanismo útil para cada tarea y se adapta al documento y a la interfaz de Atelier. No se comparan precios ni se presupone que un formato conserva toda la semántica del programa de origen.

### SketchUp

Su separación entre definición de componente e instancia permite reutilizar modelos sin perder control local. Las inferencias y las escenas guardadas hacen precisas tareas comunes sin exponer toda la complejidad del modelo.

**Añadir a Atelier:** Definiciones vinculadas, hacer única, sustituir una/todas; origen de colocación y medidas durante el gesto; vistas guardadas con opciones explícitas de cámara, corte y visibilidad. Reimportar un GLB exportado desde SketchUp con revisión de diferencias.

**Límite de la comparación:** No convertir Atelier en un modelador de caras y aristas ni llamar compatible con SKP a una ruta de glTF.

Fuentes oficiales: [Componentes](https://help.sketchup.com/en/sketchup/components) · [Escenas](https://help.sketchup.com/en/sketchup/creating-scenes) · [Inferencias](https://help.sketchup.com/en/sketchup/introducing-drawing-basics-and-concepts) · [Intercambio glTF](https://help.sketchup.com/en/sketchup/working-gltf-files).

### VS Code

La distribución de vistas y los atajos condicionados por contexto permiten mantener un área central amplia. Los comandos constituyen una vía consistente de acceso a funciones.

**Añadir a Atelier:** Un registro común para barra, menú contextual, paleta y atajos; contextos de teclado; áreas de trabajo guardadas y restauración; panel de tareas/diagnóstico colapsable; árbol que revela la selección sin robar el foco.

**Límite de la comparación:** No añadir una terminal, un mercado de extensiones ni una cinta de cientos de botones solo por parecer profesional.

Fuentes oficiales: [Distribución del espacio](https://code.visualstudio.com/docs/configure/custom-layout) · [Atajos y contextos](https://code.visualstudio.com/docs/configure/keybindings).

### Blender

Distingue origen y destino del snapping y ofrece ajustes sobre caras; el navegador de assets organiza recursos mediante catálogos y previsualizaciones. Son referencias de mecanismos, no un objetivo para la interfaz completa.

**Añadir a Atelier:** Ancla visible de origen/destino, alinear a normal, pivote temporal, ejes local/global; catálogo con miniaturas fiables y filtros por uso. Herramientas avanzadas bajo demanda.

**Límite de la comparación:** No copiar sus modos de edición de malla, nodos y atajos sin adaptación. Se han utilizado manuales oficiales versionados 4.2/4.4; no se afirma haber probado la interfaz actual.

Fuentes oficiales: [Snapping 4.2](https://docs.blender.org/manual/en/4.2/editors/3dview/controls/snapping.html) · [Asset Browser 4.4](https://docs.blender.org/manual/en/4.4/editors/asset_browser.html).

### Matterport

Diferencia las vistas interiores basadas en capturas de la navegación en dollhouse/planta. Su organización de vistas, etiquetas y recorridos ayuda al visitante a conservar la orientación.

**Añadir a Atelier:** Planta interactiva con posición, vista general seccionada, punto inicial, habitaciones nombradas, volver al punto anterior y capítulos del recorrido. Notas y puntos de interés discretos.

**Límite de la comparación:** Una captura panorámica o un escaneo no se transforma automáticamente en paredes editables. La apariencia fotográfica de una captura no es un indicador equivalente al render de una escena editable.

Fuentes oficiales: [Vocabulario de modos](https://matterport.github.io/showcase-sdk/sdk_vocabulary.html) · [Vistas y capas](https://matterport.github.io/showcase-sdk/modelapi_views_and_layers.html).

### Shapespark

Su iluminación precalculada y sus opciones interactivas muestran que un interior convincente necesita trabajar la luz indirecta y los materiales, además de la navegación. El horneado incorpora calidad, densidad, denoising y trabajos en cola.

**Añadir a Atelier:** Pipeline de luz indirecta con UV2, perfiles y caché; cambio de materiales durante la visita; actualizaciones de reflejos y evaluación de variantes. Compartir el estado visual entre visor y vídeo.

**Límite de la comparación:** No prometer esa calidad añadiendo luces a la escena actual. La documentación de material picker y el changelog difieren sobre crear materiales: las novedades más recientes prevalecen; no se usa esa limitación antigua como comparación.

Fuentes oficiales: [Horneado de lightmaps](https://help.shapespark.com/hc/en-us/articles/360009198617-Bake-Lightmap-baking) · [Interactividad](https://help.shapespark.com/hc/en-us/articles/360010148837-Interactivity-settings) · [Cambios recientes](https://www.shapespark.com/changelog).

### Kuula

Organiza recorridos panorámicos mediante planos, puntos enlazados y tarjetas informativas. Es una referencia útil para transiciones y orientación, aunque su contenido principal son panoramas.

**Añadir a Atelier:** Un pequeño plano siempre recuperable, orientación al pasar de sala, enlaces de ida/vuelta y ficha flotante de una pieza; recorrido manual y guiado sobre el mismo contenido.

**Límite de la comparación:** No confundir panoramas 360 enlazados con movimiento libre por geometría 3D. Ofrecer panoramas más adelante como salida adicional, si aportan valor.

Fuentes oficiales: [Plano interactivo](https://kuula.co/help/floor-plan) · [Hotspots](https://kuula.co/help/hotspots) · [Tarjetas](https://kuula.co/help/interactive-cards).

### Godot

XR Tools separa locomoción e interacciones y puede trabajar con OpenXR y WebXR. Es una referencia para el cuerpo del usuario, sus controles y los objetos interactuables.

**Añadir a Atelier:** Separar origen XR, cuerpo de colisión y cámara física; interacciones declarativas comunes. Evaluar un reproductor nativo pequeño si la prueba de hardware demuestra que el navegador no cubre el objetivo.

**Límite de la comparación:** El toolkit no se instala directamente sobre React/Three. No reescribir el editor en Godot sin una prueba que justifique coste y duplicación de render.

Fuentes oficiales: [XR Tools](https://docs.godotengine.org/en/stable/tutorials/xr/introducing_xr_tools.html).

### Unity

XR Interaction Toolkit coordina proveedores de teletransporte, giro y movimiento mediante un origen/cuerpo compartido. glTFast permite exportar jerarquías; no convierte toda la lógica de una escena Unity.

**Añadir a Atelier:** Arbitraje de entradas, perfiles de mando, estados de sesión y controles de comodidad. Contrato de escena común para una eventual reproducción nativa y fixtures reales exportados desde Unity.

**Límite de la comparación:** No prometer importación directa de .unity, scripts C#, iluminación horneada o shaders personalizados a partir de un GLB.

Fuentes oficiales: [Locomoción XRI 3.0](https://docs.unity3d.com/Packages/com.unity.xr.interaction.toolkit@3.0/manual/locomotion.html) · [Exportación glTFast 6.0](https://docs.unity3d.com/Packages/com.unity.cloud.gltfast@6.0/manual/ExportRuntime.html).

### Twinmotion

El reimportado y Direct Link hacen explícita la relación con la fuente. Mantener o restablecer cambios locales es una parte central del flujo con herramientas de autoría.

**Añadir a Atelier:** Procedencia, IDs de origen, comparación al reimportar, conservar transformaciones/materiales locales y resolver cambios conflictivos. Primero archivos, después un enlace vivo si hay demanda y contrato estable.

**Límite de la comparación:** No comenzar por un conector para cada programa. Las reglas de precedencia importado/local deben estar resueltas antes de automatizar la sincronización.

Fuentes oficiales: [Reimportar contenido](https://dev.epicgames.com/documentation/twinmotion/reimporting-content-into-twinmotion) · [Direct Link](https://dev.epicgames.com/documentation/twinmotion/datasmith-direct-link-workflow-in-twinmotion).

## 4. Decisiones de arquitectura y producto

### Mantener el editor y definir contratos

Conservar Tauri/Rust, React/Three y las funciones existentes. Separar documento editable, geometría derivada, estado transitorio de herramientas y servicios nativos. Un registro de comandos opera sobre transacciones validadas; escena, colisiones y exportadores consumen la misma revisión del documento. La extracción de App.tsx acompaña estos límites, sin reescritura masiva.

### La arquitectura debe ser un plano, no una colección de cajas

Evolucionar a Floor, Room/Zone, Wall, Opening y Surface con UUID persistentes. Un muro compartido tiene dos caras/acabados y uno o varios huecos alojados. La malla es derivada y reemplazable; su índice no es la identidad. Las habitaciones conservan significado aunque compartan un espacio abierto. Migrar celdas actuales conservando muebles, luces, cámaras y propuestas.

### Cuatro operaciones distintas sobre espacios

Conectar abre una puerta/paso y conserva las estancias. Combinar retira particiones elegidas y muestra antes qué cambia. Agrupar crea una zona sin tocar geometría. Dividir dibuja un tabique y propone la asignación del contenido. Cada operación muestra vista previa, motivo si es imposible, cancelación exacta y un solo deshacer. La idea de combinar como celdas sirve como gesto, no como modelo de datos.

### Reutilización y reimportación desde la misma identidad

AssetDefinition referencia una revisión inmutable del recurso; cada instancia mantiene sus ajustes. SourceBinding conserva archivo, hash, unidades, ejes e identificadores externos. Al reimportar se compara la fuente anterior, la nueva y los cambios locales. Si el exportador no ofrece identidad fiable, se muestra la ambigüedad; nunca se emparejan automáticamente dos muebles solo porque comparten nombre.

### Luz con dos perfiles y estados explícitos

Separar calidad de edición y de presentación. Prototipar iluminación indirecta precalculada para superficies estáticas, con objetos dinámicos y reflejos compatibles. Guardar la revisión y parámetros de cada resultado; invalidar cuando cambien sus dependencias y ofrecer una alternativa dinámica mientras se recalcula. No borrar la iluminación local ni bloquear la edición por un trabajo de render.

### Una experiencia navegable, varios entornos de ejecución

Documento y comportamientos compartidos; adaptadores para ratón/teclado, touchpad y XR. WebXR es la primera ruta a validar. Un reproductor OpenXR nativo es una decisión condicionada al ensayo temprano, no un segundo editor. Si se elige, debe superar equivalencia de escala, materiales, variantes y locomoción. La matriz de compatibilidad será concreta.

### El producto muestra capacidad y resultado reales

No ofrecer modos vacíos, idiomas parciales ni botones que prometan formatos no admitidos. Una tarea distingue preparación, ejecución, resultado y error recuperable. Los informes técnicos y este plan permanecen en el repositorio; la distribución sigue incluyendo solo aplicación, recursos y avisos legales necesarios.

## 5. Hitos, dependencias y backlog

**P0:** base o recorrido crítico; su fallo bloquea las etapas dependientes. **P1:** alcance funcional propuesto para la 1.0, después de estabilizar P0. Ambos requieren aceptación antes del cierre, salvo decisión condicional explícita. Todo este backlog está pendiente: «situación actual» describe lo que se aprovecha, no la finalización de la tarea.

**Tamaño relativo:** S acotado; M varios componentes; L documento/editor/runtime; XL investigación y varias iteraciones. No son días ni compromisos de calendario.

### M0 · Fijar el contrato de la 1.0

**Depende de:** Inicio. **Salida:** Fixtures, presupuesto de rendimiento, matriz de entornos y prototipos de mayor riesgo resueltos antes de comprometer rutas de desarrollo.

#### D01 · Contrato de alcance y fixtures · P0 / M

**Situación actual:** Existen fixtures de funciones y evidencia por versión; no un banco representativo de la 1.0.

**Implementar:** Crear tres escenas de referencia con planos y medidas conocidas; fijar rutas críticas, límites, matriz de formatos y criterios visuales. Añadir copias de documentos históricos y origen/licencia de cada recurso.

**Aceptación:** Fixtures reproducibles en almacén vacío, inventario de medidas/materiales/identidades y capturas de referencia. Cada tarea del plan tiene una prueba de salida y estado.

**Dependencias:** Inicio.

#### D02 · Presupuesto de rendimiento y diagnóstico · P0 / M

**Situación actual:** Hay BVH y un benchmark offscreen histórico; no latencia interactiva sostenida del piso objetivo.

**Implementar:** Instrumentar entrada, selección, frame CPU/GPU cuando esté disponible, memoria, construcción de escena y trabajos. Congelar perfiles de hardware/calidad y un informe sin datos personales.

**Aceptación:** Informe de percentiles en A/B/C; costes principales identificados y límites fijados. Separar carga fría/caliente y rendering de composición/entrada. No mostrar FPS estimados como medidos.

**Dependencias:** D01.

#### D03 · Decidir la ruta XR con hardware real · P0 / L

**Situación actual:** WebXR integrado; sesión física pendiente y ausencia de sesión en el WebView ensayado.

**Implementar:** Ensayar navegador compatible y PC con runtime configurado. Matriz propuesta: visor autónomo Quest 3/3S por navegador y una combinación PC/visor OpenXR disponible. Registrar versiones y comprobar capacidades. Prototipo nativo solo si existe una carencia demostrada.

**Aceptación:** Entrar, seleccionar, caminar/teletransportar, girar, pausar y salir físicamente. Decisión escrita WebXR suficiente / reproductor nativo necesario, con coste, límites y criterios de paridad.

**Dependencias:** D01. **Condición:** Necesita acceso físico a los dispositivos; los modelos citados son objetivos propuestos, no soporte confirmado.

#### D04 · Prototipo de luz indirecta y materiales · P0 / L

**Situación actual:** Render dinámico artístico; no horneado de iluminación.

**Implementar:** Dos prototipos separados: foto progresiva local con three-gpu-pathtracer (R05) y UV2/cálculo de luz estática (R01). Evaluar una habitación realista con materiales, espejos, fuentes de luz, instancias, tiempos de preparación, memoria y cambios de variantes.

**Aceptación:** Escenas de día/noche con tiempos y límites por GPU; decidir adaptación de foto y motor de horneado por separado. Verificar versiones de Three/BVH, conversión de materiales y diferencias respecto al raster. Ninguna demo aislada se presenta como función terminada.

**Dependencias:** D01, D02.

### M1 · Fiabilidad y base de edición

**Depende de:** M0. **Salida:** Arranque recuperable, revisiones consistentes, migración ensayada y comandos transaccionales sin pérdida de cambios.

#### B01 · Arranque tolerante a corrupción · P0 / M

**Situación actual:** Una excepción de init puede impedir arrancar antes del panel de recuperación.

**Implementar:** Tratar el índice como reconstruible y aislar manifiestos inválidos. Abrir en modo de recuperación cuando un recurso falle; conservar originales y ofrecer reconstruir, localizar o exportar diagnóstico.

**Aceptación:** SQLite dañado y un JSON auxiliar inválido no bloquean los otros proyectos. Pruebas de fallo en directorio temporal; ningún archivo válido se pierde ni se sobrescribe silenciosamente.

**Dependencias:** D01.

#### B02 · Consistencia de proyectos, biblioteca y salidas · P0 / L

**Situación actual:** Guardado serializado con sync_all; operaciones de salida y varios manifiestos siguen siendo read/modify/write independientes.

**Implementar:** Definir fuente de verdad, orden de confirmación, journal recuperable y serialización por recurso/proyecto. Coordinar JSON, índice, assets y galería sin prometer una transacción de sistema de archivos inexistente. Limpieza con referencias y vista previa.

**Aceptación:** Fallo antes/después de cada etapa, exportación simultánea y borrado/reintento dejan revisiones recuperables. Ningún éxito se anuncia antes de persistir; eliminar una salida no rompe las demás.

**Dependencias:** B01.

#### B03 · Documento v2 y migraciones reversibles · P0 / L

**Situación actual:** Documento v1; validación Rust no reproduce todas las reglas actuales de TypeScript.

**Implementar:** Introducir revisión de esquema, migrador por pasos y validación contractual en ambos lados. Guardar copia antes de migrar y conservar la lectura v1. Propuestas, cámaras, huecos y variantes mantienen referencias estables.

**Aceptación:** Abrir los fixtures v1, migrar, editar, guardar y reabrir sin perder contenido. Archivos futuros no se sobrescriben. Roundtrip portable y fallos de migración comprobados.

**Dependencias:** B02.

#### B04 · Comandos, transacciones y límites del editor · P0 / L

**Situación actual:** Historial con ramas compartidas y validación por transacción; API de acciones finita. App.tsx compone servicios y pantallas desacoplados en workspace/. La unificación completa de comandos sigue en revisión.

**Implementar:** Unificar ejecutar/validar/deshacer y disponibilidad por contexto; separar documento, selección/herramientas, render y servicios Tauri. Capturar un undo por gesto y agrupar cambios relacionados. Medir antes de sustituir snapshots por parches.

**Aceptación:** Misma acción desde menú, árbol, paleta y atajo produce el mismo estado. Esc restaura exactamente; eventos transitorios no ensucian el documento. Extraer módulos conservando las regresiones.

**Dependencias:** B03, D02.

#### B05 · API de automatización acotada · P1 / M

**Situación actual:** window.atelierCommands permite acciones conocidas; no consultas completas ni contratos de parámetros.

**Implementar:** Exponer consultas de árbol/selección/diagnóstico y comandos tipados con validación, transacción, resultado y versión. Sin shell, eval ni escritura arbitraria al store. API local de desarrollo con la misma semántica que la UI.

**Aceptación:** Una herramienta puede listar, seleccionar, mover con unidades y deshacer una copia de prueba. Entrada inválida no altera el proyecto; una transacción parcial se revierte.

**Dependencias:** B04.

### M2 · Control y precisión cotidiana

**Depende de:** M1. **Salida:** Editar con ratón, touchpad y teclado resulta predecible; medidas, anclas, selección y paneles pasan las tareas de uso.

#### U01 · Entrada y atajos por contexto · P0 / M

**Situación actual:** 23 atajos reasignables y controles de cámara/pieza; sigue pendiente el confort físico.

**Implementar:** Registro de contextos visor/árbol/inspector/diálogo/recorrido; perfiles ratón/touchpad, sensibilidad y zoom al cursor. Atajo visible según configuración, conflictos explicados y HUD temporal. Mantener el flujo conocido por defecto.

**Aceptación:** Ratón y touchpad físicos; edición de texto nunca mueve escena; pérdida de foco suelta entradas; Ctrl/Alt/teclas repetidas no duplican acciones; restaurar perfil recupera los controles.

**Dependencias:** B04.

#### U02 · Distribución compacta y paneles consistentes · P0 / M

**Situación actual:** Barra, árbol, inspector y escala existen; cobertura visual parcial.

**Implementar:** Presets de trabajo Editar/Materiales/Presentar/Vídeo, paneles acotados, restauración de layout. Acciones fijas en diálogos y scroll contenido; jerarquía tipográfica y contraste uniforme de catálogos. Edición múltiple con valores mixtos.

**Aceptación:** Sin desbordamiento ni botones inaccesibles a 1366×768 con escalas 100/125/150%; navegación por teclado, un solo menú emergente y foco restaurado. Revisar todas las pantallas, no una muestra.

**Dependencias:** B04.

#### U03 · Árbol, búsqueda y ayuda ejecutable · P1 / M

**Situación actual:** + contextual, renombrar, duplicar y mover ya funcionan.

**Implementar:** Filtrar/revelar selección, expandir ruta, iconos por tipo, virtualización según medición y grupos/zones. Menú contextual y + según destino. Ayuda encuentra una intención y enfoca la acción; escena de práctica separada.

**Aceptación:** Añadir mueble a la estancia seleccionada desde cada entrada, renombrar por F2/doble clic y sustituir sin perder padre. Búsqueda no oculta la selección sin indicarlo ni cambia el documento.

**Dependencias:** B04, U01.

#### U04 · Snapping de origen a destino · P0 / L

**Situación actual:** Rejilla y proximidad a puntos/bordes; sin elección completa del ancla de origen.

**Implementar:** Ancla/pivote temporal, cara/borde/vértice de destino, normal y ejes; números durante el gesto, umbral en píxeles e histéresis. Caché espacial actualizada por revisión para evitar reconstruir bordes en cada movimiento.

**Aceptación:** Encajar módulos con tolerancia geométrica definida ≤1 mm en el fixture métrico; padres rotados y escalados no alteran coincidencia. Guía visual, prioridad de imanes, cancelar y un undo.

**Dependencias:** B04, D02.

#### U05 · Colocación, alineación y repetición · P1 / L

**Situación actual:** Límites/solapamientos y duplicación buscando hueco; colocación de decoración limitada.

**Implementar:** Superficies de apoyo y montaje, fantasma, rotación por pasos/libre, alinear/distribuir y duplicar en fila. Distinguir soporte permitido de penetración; permitir cambio avanzado de regla con alcance explícito.

**Aceptación:** Plato sobre mesa, lámpara al techo, cuadro en pared y módulos contiguos se colocan de forma predecible; invalidez muestra motivo. Reemplazar preserva anclaje y verifica nuevas dimensiones.

**Dependencias:** U04, I03.

### M3 · Piso y arquitectura conectada

**Depende de:** M1; herramientas M2. **Salida:** Muros compartidos, contornos, puertas, niveles sencillos y recorrido usan una geometría coherente y reversible.

#### G01 · Modelo canónico de muros y huecos · P0 / XL

**Situación actual:** Celdas y paredes derivadas con IDs geométricos; puertas enlazadas por duplicado.

**Implementar:** UUID de muro, dos caras, espesor, extremos/altura, encuentros y aperturas alojadas. Room y Zone referencian límites, no copias de muros. Derivar render, selección, área y colisión desde la misma topología.

**Aceptación:** Mover una pared mantiene puerta, acabados y referencias de vídeo. Una pared común no se duplica; las dos caras son editables. Migración v1 y undo conservan muebles y propuestas.

**Dependencias:** B03, B04.

#### G02 · Conectar, combinar, agrupar y dividir · P0 / L

**Situación actual:** Conexión y unión rectangular ya existen; semántica de las operaciones incompleta.

**Implementar:** Vista previa de tabiques afectados, puertas conservadas/eliminadas y zonas resultantes. Contenido mantiene posición mundo y cambia pertenencia solo con regla explícita. No permitir retirar por accidente muros bloqueados.

**Aceptación:** Cocina/salón conectados y combinados, pasillo dividido y conjunto agrupado; revisión de huecos y selección conservadas. Cancelar y deshacer restauran IDs, geometría y relaciones exactas.

**Dependencias:** G01, U04.

#### G03 · Calco a escala PNG/JPG/PDF y contornos · P1 / L

**Situación actual:** Plano de imagen calibrado por dos puntos y trazado rectangular en panel; PDF y referencia persistente en planta pendientes.

**Implementar:** Importar PNG/JPG/PDF con selector de página, render local y límites; guardar original/página/calibración como recurso portable. Referencia 1:1 en planta con origen, giro, opacidad y bloqueo. Calcar por clics esquinas/tabiques con cotas, ángulo, cierre y espesor; una segunda medida permite detectar deformación de la imagen.

**Aceptación:** Recrear pasillo y paredes oblicuas; cotejar dos cotas conocidas, editar segmentos, guardar/reabrir y portable sin perder referencia/escala. Ensayar PDF multipágina/rotado, cancelar y archivo dañado; no confundir precisión del modelo con exactitud del escaneo.

**Dependencias:** G01, G02.

#### G04 · Niveles sencillos, puertas y techos · P1 / XL

**Situación actual:** Un nivel, techo horizontal y huecos sin hoja automática.

**Implementar:** Cotas de suelo/techo, escalón y escalera recta paramétrica, barandilla/obstáculo básico; puerta con hoja, bisagra y estado coherente. Pilares/elementos bloqueables y montaje al techo. Cubiertas complejas quedan fuera.

**Aceptación:** Paso entre dos niveles sencillos, puerta que abre y colisiona según estado, lámpara colocada y conservada al cambiar altura. Render, medidas, ruta y vídeo coinciden; no basta añadir campos.

**Dependencias:** G01, G03, N02.

#### G05 · Pasos, medidas y superficies fiables · P1 / L

**Situación actual:** A-B y aviso de anchura de hueco; no análisis de paso libre entre objetos.

**Implementar:** Cotas automáticas contextuales de dimensiones y distancias, A-B por raycast/snapping y etiquetas 2D ancladas al 3D; unidades mm/cm/m, precisión y referencias rotas visibles. Comprobar volumen transitable y continuidad de rutas a varias alturas; overlay del cuello de botella con medida/umbral, apertura de puertas y cajones. Área neta/bruta y descuento de huecos definidos.

**Aceptación:** Cama/armario y sofá/pared detectados; descartar falsos positivos por alternativa de paso, objetos elevados o puerta abierta. Comparar fixture de medidas conocidas, cuerpos bajos y varias alturas, giro/reflejo/escala, cotas legibles en PNG/PDF. Los 70/80 cm son umbrales editables; no equivalen a certificación legal.

**Dependencias:** G01, N02, U04.

#### G06 · Secciones rellenas y planta técnica · P1 / L

**Situación actual:** Sección X/Y/Z persistente, posición e inversión; clipping en viewport/PNG/vídeo. No hay tapas ni stencil de relleno.

**Implementar:** Plano de corte deslizable y numérico, preset horizontal a 1,20 m y vistas ortográficas; relleno/trama y contorno de sección. Evaluar stencil en raster y geometría derivada para salidas que la requieran. Mantener geometría original, dimensiones y colliders; decidir si las sombras usan la sección.

**Aceptación:** Pared con puerta, ventana y encuentro oblicuo presenta corte sólido sin tapar el vacío real. Coinciden altura/forma en visor, PNG, vídeo y PDF. Geometría abierta importada se diagnostica. Foto HD exige cierre compatible o bloqueo explicativo; un stencil no se da por exportado al path tracer.

**Dependencias:** B04.

### M4 · Recursos e intercambio

**Depende de:** M1; puede avanzar junto a M3. **Salida:** Modelos con procedencia, unidades y materiales verificables; reimportación real sin perder cambios locales.

#### I01 · Definiciones, instancias y procedencia · P0 / L

**Situación actual:** Recursos compartidos en disco e instancias con ajustes; sin flujo completo de definición y revisión.

**Implementar:** AssetDefinition, revisión inmutable, instancias y overrides. Hacer única, editar todas las vinculadas o solo una; SourceBinding con hash/IDs/unidades/ejes y licencia. Biblioteca global versionada; proyecto decide cuándo actualizar.

**Aceptación:** Cambiar un sofá vinculado actualiza solo las instancias elegidas; hacer único rompe el vínculo de forma reversible. Un proyecto antiguo no cambia silenciosamente por actualizar el catálogo.

**Dependencias:** B03, B04.

#### I02 · Reimportación con revisión de diferencias · P0 / XL

**Situación actual:** Nueva importación genera IDs y no compara contra la fuente anterior.

**Implementar:** Comparar fuente anterior/nueva/ajustes Atelier, visualizar añadido/eliminado/cambiado y conflictos. Mantener selección, transformaciones, variantes, cámaras y materiales locales cuando corresponda. Emparejamiento manual si no hay identidad estable.

**Aceptación:** Modificar y reexportar una escena real desde cada programa objetivo; reimportar sin perder ajustes seleccionados. Nombres duplicados y nodos eliminados no generan emparejamientos silenciosos ni referencias huérfanas.

**Dependencias:** I01.

#### I03 · Catálogo con medidas y anclajes · P1 / M

**Situación actual:** 56 piezas, catálogo global/proyecto, metadatos y paquetes.

**Implementar:** Dimensiones medidas, unidades y procedencia verificable, tipo de apoyo, anclajes y vistas de comparación a igual escala. Favoritos, usados/no usados, búsqueda por sinónimos, etiquetas y dependencias del paquete.

**Aceptación:** Catálogo puede copiar piezas o enlazar una revisión de manera explícita. Mueble blanco/negro/cristal reconocible en miniatura; medidas correctas tras importar/duplicar/reemplazar. Un pack no pierde texturas ni créditos.

**Dependencias:** I01, U02.

#### I04 · Editor de materiales PBR y acabados · P1 / L

**Situación actual:** Materiales y acabados procedurales; control físico/UV y diagnóstico incompletos.

**Implementar:** Canales PBR, color space, UV, normal, rugosidad/metal/transmisión según soporte, tamaño en metros y rotación. Biblioteca de suelos/pintura/tejidos, pipeta, vista previa y aplicación por cara/instancia/definición.

**Aceptación:** Baldosa de 60 cm conserva escala al redimensionar sala; veta y juntas previsibles; textura ausente/UV inválida tiene diagnóstico. Mismo material exportado y reabierto conserva aspecto dentro de límites documentados.

**Dependencias:** I01, G01.

#### I05 · Paquetes de decoración y ambientes curados · P1 / M

**Situación actual:** Biblioteca base y plantillas existentes; expansión realista pendiente.

**Implementar:** Completar cocina, baño, dormitorio, comedor, entrada, despacho y exterior con piezas pequeñas y luminarias coherentes. Cada pack incluye licencias, medidas, anclajes, miniaturas y presupuesto de GPU. Separar siempre plantilla y proyecto.

**Aceptación:** Un ambiente completo se monta sin corregir manualmente unidades, sombras o apoyos de todas las piezas. Priorizar calidad y cobertura de usos sobre una cifra de miles de assets.

**Dependencias:** I03, I04, D02.

#### I06 · Importador y matriz de interoperabilidad · P1 / L

**Situación actual:** GLB/glTF estático e IFC básico; formatos complejos no certificados.

**Implementar:** Preflight con ejes/unidades/origen/normal/UV/texturas y reporte de extensiones. Ensayar SketchUp→GLB, Blender→glTF y Unity→glTF; exportación de retorno. IFC geométrico con unidades/GlobalId cuando exista y propiedades seleccionadas, sin autoría BIM.

**Aceptación:** Fixtures reales y versiones de exportadores registradas; medidas, jerarquía y materiales comprobados. Cada incompatibilidad produce informe preciso. Una animación/skin no admitida no se ignora ni se promete convertida.

**Dependencias:** I01, I02.

### M5 · Calidad visual y rendimiento

**Depende de:** Prototipo M0; M3/M4 para cierre. **Salida:** Interior de referencia iluminado, perfiles medidos, resultados coherentes en visor y exportaciones.

#### R01 · Iluminación indirecta con trabajos y caché · P0 / XL

**Situación actual:** No hay lightmaps ni preparación UV2.

**Implementar:** Implementar la opción elegida en D04: preparar UV2, calcular luz, guardar resultado por revisión, cancelar/reintentar y detectar dependencias desactualizadas. Superficies estáticas y dinámicas con una estrategia explícita para variantes.

**Aceptación:** Interior día/noche de referencia; guardar/reabrir/publicar conserva iluminación. Cambios de geometría/luz invalidan lo necesario; una pieza movida no conserva una sombra imposible sin indicación.

**Dependencias:** D04, G01, I04, B02.

#### R02 · Luz interior/exterior y reflejos · P1 / L

**Situación actual:** Sol artístico, luces puntuales/focos y un espejo planar.

**Implementar:** Controles de temperatura/intensidad con semántica definida, exposición y entornos HDR; perfiles de luminaria e IES si el prototipo lo valida. Sombras de contacto y probes/reflejos dentro de presupuesto, estados día/noche guardados.

**Aceptación:** Blancos conservan detalle, piezas oscuras se distinguen y no flotan; cristal, espejo y metal funcionan en sus límites. Cambiar ambiente no altera escala/colisiones ni rompe la vista de catálogo.

**Dependencias:** R01, I04.

#### R03 · Optimización y calidad adaptada · P0 / L

**Situación actual:** BVH presente, límites de luces y recursos sin matriz de carga sostenida.

**Implementar:** LOD/instancias/culling/cachés según los cuellos medidos; compresión de textura admitida, carga diferida y presupuesto de VRAM. Perfiles PC y navegador/visor autónomo, preflight de escena y diagnóstico accionable.

**Aceptación:** Fixtures A/B/C con mismos datos y perfil documentado alcanzan objetivos D02 o presentan un límite explícito. Ninguna optimización pierde identidad, selección, materiales ni compatibilidad de reimportación.

**Dependencias:** D02, I01, R01.

#### R04 · Comportamientos y audio coherentes · P1 / M

**Situación actual:** Bisagra/deslizamiento/giro/interruptor y sonido opcional; audio espacial limitado.

**Implementar:** Triggers y estados declarativos, sincronización luz/puerta, atenuación por distancia y categorías de volumen. Sonidos mecánicos y ambientes con licencia; reverb por preset de sala opcional, claramente aproximada. Restablecer estado inicial.

**Aceptación:** Mismo instante y estado en visor, previsualización y MP4. Mutear no cambia tiempos; abandonar sala detiene fuentes innecesarias. Movimiento de cabeza añadido desactivado siempre en XR.

**Dependencias:** G01, B04.

#### R05 · Capturar foto HD local con Path Tracing · P0 / L

**Situación actual:** PNG raster real existente; three-gpu-pathtracer todavía no está integrado. Antes figuraba solo como biblioteca a evaluar.

**Implementar:** Capturar una revisión inmutable con cámara/luces/variante/instante elegidos; acumular muestras localmente con three-gpu-pathtracer. Progreso por preparación/muestras, presupuesto de tiempo, continuar refinando, cancelar y guardar PNG con parámetros en galería. Suspender interacción de la captura sin congelar la UI. Resolver materiales compatibles, instancias, luces, reflejos y cierre de recursos; preflight de cortes y GPU.

**Aceptación:** PNG real de interior con reflejo, vidrio y sombras, revisado a resolución objetivo; repetir sesiones sin fuga GPU, cancelar/pérdida de contexto recuperables, sin envíos externos ni overlays de selección. Registrar resolución, muestras, bounces y tiempos de preparación/render por GPU. 5/10 s es un preset de tiempo, nunca garantía de convergencia. Contrastar versión Three/BVH del repo antes de fijar dependencia.

**Dependencias:** D04, B04, B02. **Condición:** Independiente de R01: no espera a lightmaps. Admitir solo materiales y combinaciones verificadas, con alternativa raster explícita cuando el dispositivo no sea compatible.

### M6 · Navegación, presentación y XR

**Depende de:** M2/M3; M5 para calidad final. **Salida:** Orientación, recorridos y variantes completos; sesiones físicas aprobadas en una matriz explícita.

#### N01 · Orientación y vistas guardadas · P0 / M

**Situación actual:** Vistas/recorrido existen sin plano de navegación completo.

**Implementar:** Plano con posición/dirección, sala actual, inicio y volver; vista general seccionada y vistas nombradas. Guardar cámara y elegir si incluye iluminación, corte o visibilidad. Transiciones cancelables que no secuestran el control.

**Aceptación:** Recorrer todas las salas y volver al punto anterior sin perder orientación; clic de sala en árbol respeta ajuste de encuadrar/conservar. Cambiar vista no modifica el modelo.

**Dependencias:** G01, U01.

#### N02 · Cuerpo, suelo y rutas transitables · P0 / L

**Situación actual:** Colisiones y teletransporte existentes; no navegación completa por rutas.

**Implementar:** Unificar cápsula, soporte de suelo, altura de ojos y espacio transitable; click-to-walk y ruta editada usan consulta de camino. Validar tramos, puertas y desniveles; recalcular o avisar cuando muebles/puertas bloqueen.

**Aceptación:** No atravesar tabiques ni caer fuera; pasar por hueco abierto y parar ante hoja cerrada. Ruta sin conexión explica el problema. D03 usa la misma escala y límites físicos.

**Dependencias:** G01, D03.

#### N03 · Presentación interactiva y comparación · P1 / M

**Situación actual:** Variantes, comparación y selección en recorrido presentes.

**Implementar:** Fichas discretas, propuestas completas, comparación con cámara/escala común y estado de visitante separado. Hotspots de puerta/sala/pieza, capítulos guiados y regreso manual. Aplicar al proyecto es una acción explícita.

**Aceptación:** Cambiar sofá/material y propuesta no cambia posición del visitante ni guarda accidentalmente. Exportación conserva estado inicial elegido; contraste y foco correctos con dos comparaciones simultáneas.

**Dependencias:** I01, N01, R04.

#### N06 · Antes/después: escenarios completos y cortina · P0 / L

**Situación actual:** Snapshots de nodos/selecciones y comparación de muebles en cámaras independientes. El esquema admite luces/ambiente, pero el creador actual de propuestas no los copia.

**Implementar:** Base Existente y propuestas con UUID, nombre y rol opcional, sin enum que limite a tres estados. Capturar geometría, recursos/revisiones, materiales, variantes, luces y ambiente; corregir el contrato actual. Conmutación y slider de cortina con cámara/proyección/exposición de comparación compartidas según opción explícita. Control por teclado/táctil, indicador de lados y restauración del estado de visita.

**Aceptación:** Antes con tabique y después sin él, con muebles/materiales/luces distintos; alternar y deslizar sin perder cámara ni contaminar el otro escenario. Guardar/reabrir/portable y migración conservan todos los estados y assets. PNG/PDF y publicación web permiten la comparación; medir memoria de doble render y liberar recursos. Etiquetar diferencias si se mantiene distinta exposición intencionadamente.

**Dependencias:** B03, B04, I01. **Condición:** Primera entrega sobre snapshots existentes; no necesita esperar al nuevo editor de muros. Coordinar con N03 y R05 para publicar/exportar cada estado.

#### N04 · XR natural y comprobado · P0 / L

**Situación actual:** Entrada WebXR y controles implementados sin sesión física validada.

**Implementar:** Origen XR/cuerpo/cámara separados; teletransporte y snap turn por defecto, continuo optativo; calibración sentado/de pie, altura y mano dominante. Arbitrar locomoción/selección/UI espacial y manejar reconexión de mandos/seguimiento.

**Aceptación:** Aprobar D03 con diez minutos de navegación y variantes, recuperar foco/seguimiento, salir/reentrar sin deriva, sin traslación duplicada del movimiento físico ni head bob sintético. Lista concreta de entornos aprobados.

**Dependencias:** D03, N02, N03, R03.

#### N05 · Reproductor nativo si la matriz lo exige · P1 / XL

**Situación actual:** No existe; no necesario por defecto.

**Implementar:** Solo tras D03: elegir Unity o Godot para un reproductor que consuma el contrato de escena versionado, sin duplicar el editor. Materiales/luces/variantes y comandos de interacción tienen adaptación y límites explícitos.

**Aceptación:** Misma escala, posiciones, variantes, rutas y estados en navegador y reproductor. Instalación/runtime/actualización comprobados. Si no aporta una mejora necesaria, documentar decisión y no añadirlo.

**Dependencias:** D03, B03, N02, R03, I01. **Condición:** Condicional: ejecutar únicamente si D03 demuestra la necesidad; completar antes de cerrar N04 en esa ruta nativa.

### M7 · Vídeo, publicación y entregables

**Depende de:** M1/M4/M5/M6. **Salida:** Secuencia editable, trabajos recuperables, historial fiable y salidas verificadas de extremo a extremo.

#### V01 · Secuenciador de vídeo editable · P0 / L

**Situación actual:** 16 planos, 8 recetas, orden/duración y path de cámara; sin edición completa de trayectoria.

**Implementar:** Timeline de clips con miniaturas, reordenar/excluir, duración y transiciones; puntos de cámara editables en planta/3D con altura, lente, mirada y easing. Rutas a pie comprobadas y cámara libre distinguida. Plantillas reutilizables sobre salas elegidas.

**Aceptación:** Editar un recorrido de tres salas sin volver a crearlo; previsualizar/scrub da el mismo estado que el frame exportado. Curvas no atraviesan paredes por overshoot y deshacer restaura la secuencia.

**Dependencias:** N02, N01, B04.

#### V02 · Eventos y sonido por secuencia · P1 / L

**Situación actual:** Comportamientos deterministas y ambiente sonoro básico.

**Implementar:** Puntos de cambio de variante/luz/puerta, pausas y pistas de audio con volumen/fade, importar audio autorizado. Evaluación temporal pura y estado inicial explícito. No depender del reloj de reproducción de pantalla.

**Aceptación:** Buscar hacia atrás/adelante o exportar frames fuera de orden reproduce el mismo estado. Audio A/V dentro de un frame del perfil y recursos persistentes al compartir el proyecto.

**Dependencias:** V01, R04, I01.

#### V03 · Cola de exportación y FFmpeg · P0 / L

**Situación actual:** MP4 hasta 1920 por dimensión y 180 s; frames en disco y FFmpeg externo.

**Implementar:** Cola persistente con snapshot de documento, preflight, espacio disponible, fase/progreso, cancelación/reintento y limpieza. Evaluar pipe acotado frente a frames reanudables con medición. Detección y configuración guiada de FFmpeg/FFprobe.

**Aceptación:** Trabajo largo, disco insuficiente, encoder ausente y cierre/reinicio recuperables. Resultado solo tras validar archivo. 1080p completo obligatorio; 4K habilitado tras ensayo específico de memoria/tiempo/decodificación.

**Dependencias:** B02, V01, R03. **Condición:** 4K y redistribución opcional de FFmpeg requieren evaluación técnica y de licencias de los binarios elegidos.

#### V04 · Galería y revisiones de salidas · P1 / M

**Situación actual:** Historial con preview, renombrar título, exportar y borrar.

**Implementar:** Agrupar por proyecto/escena/revisión y tipo, buscar, reproducir y abrir ubicación. Indicar desactualizado, archivo ausente o trabajo interrumpido; reconectar, repetir configuración, copiar para compartir y quitar registro separado de borrar archivo.

**Aceptación:** Renombrar/mover un MP4 fuera de la app no rompe la galería; exportaciones simultáneas no pierden registros. Vista y archivo correctos tras reiniciar, fallar o cancelar.

**Dependencias:** B02, V03.

#### V05 · Web y documentos derivados del mismo proyecto · P1 / L

**Situación actual:** Web autónoma, PNG, GLB, QR HTTPS y presupuesto PDF existentes.

**Implementar:** Asistente de preflight y tamaño de publicación, navegación inicial, escenarios/cortina permitidos y recursos/créditos. Planos PDF a escala con leyenda, cantidades netas/brutas y CSV de materiales/piezas con precios explícitos. QR apunta a URL real verificada; distinguir apertura web del puente AR V06.

**Aceptación:** Publicación independiente sin editor y con rutas Unicode; URL inaccesible no se presenta como publicada. PDF multipágina/idiomas inspeccionado, fotos HD y antes/después incluidos cuando se eligen, totales derivados de geometría/entradas reales sin precios inventados.

**Dependencias:** I06, N03, N06, G05, G06, Q01.

#### V06 · QR y Ver en mi espacio para piezas · P1 / L

**Situación actual:** QR hacia HTTPS real introducida; sin sesión AR móvil ni exportación USDZ integrada. Antes se posponía toda la AR móvil.

**Implementar:** Desde la publicación, exportar pieza/conjunto ligero y variante seleccionada con escala/origen de apoyo correctos. GLB y ruta USDZ/Quick Look verificadas; evaluar model-viewer con WebXR y Scene Viewer. Empaquetar dependencias, publicar recursos accesibles por HTTPS, QR a esa página, botón según capacidad, permisos y ayuda de colocación. Fallback 3D cuando no haya AR.

**Aceptación:** Escanear desde Android e iPhone físicos, colocar y comprobar escala 1:1, orientación, material y variante; cancelar/volver, permisos denegados, recurso ausente y dispositivo sin AR. El QR no apunta a localhost ni a un blob del PC. La UI del configurador no se promete dentro de Quick Look/Scene Viewer; registrar variante y límites de materiales antes de abrir.

**Dependencias:** B03, I01, D01. **Condición:** 1.0 incluye piezas y conjuntos acotados. AR de un piso completo sobre el espacio real se evalúa después; no hay hosting automático implícito. No espera a terminar V05: aprovecha el publicador actual y se integra con él.

### M8 · Compatibilidad y cierre de release

**Depende de:** Transversal desde M1; cierre tras M7. **Salida:** Idiomas, accesibilidad, instalación limpia, licencias y recorridos críticos ensayados con el paquete final.

#### Q01 · Ocho idiomas completos · P1 / L

**Situación actual:** Interfaz española; fuentes PDF sin chino/hindi.

**Implementar:** Extraer mensajes y formatos desde M1; español/inglés como base y luego chino, hindi, portugués, alemán, italiano y francés. Plurales, decimales, unidades, fuentes y atajos por teclado; revisión humana de términos técnicos.

**Aceptación:** Cada idioma anunciado cubre todas las pantallas, errores y exportaciones. Pruebas de expansión de texto, CJK/hindi, fuentes embebidas y selección persistente sin reinicio destructivo.

**Dependencias:** B04, U02.

#### Q02 · Accesibilidad y regresión visual · P0 / M

**Situación actual:** Tema/foco/reduced motion parcialmente probados.

**Implementar:** Lista completa de pantallas/estados, navegación sin ratón, lectura de controles, contraste y movimiento. Revisar DPI/ventanas pequeñas/multimonitor, catálogo claro/oscuro y modales largos con datos reales.

**Aceptación:** Las ocho tareas críticas se completan por teclado; modales atrapan/restauran foco correctamente, mensajes tienen contexto y toda acción principal permanece accesible. Ensayo real de lector de pantalla.

**Dependencias:** U01, U02, Q01.

#### Q03 · Instalación limpia y actualización · P0 / L

**Situación actual:** 0.9.5 instalada y actualizada solo en este equipo; firma pendiente.

**Implementar:** Matriz de Windows soportados y dependencias, cuenta sin admin, asociación de archivos, segunda instancia y drop real. Actualizaciones verificadas con rollback; Authenticode y firma de paquetes de actualización como capas separadas.

**Aceptación:** Instalar, abrir portable, activar, exportar, actualizar y desinstalar sin perder proyectos/autoridad. Ensayar paquete exacto en máquina limpia con WebView2/FFmpeg ausentes y rutas Unicode.

**Dependencias:** B02, V03. **Condición:** Aplicar Authenticode cuando se disponga del certificado/servicio; no afirmar que elimina cualquier aviso de Windows.

#### Q04 · Generador de licencias y recuperación · P0 / M

**Situación actual:** Emisión firmada 30 días ligada a equipo, Llaves, renovar y archivar ya probados.

**Implementar:** Copia de autoridad cifrada y recuperable fuera del mismo perfil DPAPI, restauración ensayada, keyId/rotación planificada, estado de cada emisión y caducidad. Asistente coherente en ventana local; separar autoridad de instalador siempre.

**Aceptación:** Restaurar una copia de prueba y verificar licencias emitidas anteriormente sin revelar clave. Renovación no duplica accidentalmente; otro equipo/reloj alterado/firma dañada se tratan con mensajes concretos. Transferencia implica política explícita; offline no equivale a revocación.

**Dependencias:** B02, Q03.

#### Q05 · Release candidata basada en evidencia · P0 / L

**Situación actual:** Hay QA por versión y pruebas automatizadas; faltan matrices físicas/limpias.

**Implementar:** Ejecutar los ocho recorridos con usuarios y paquete final, regresiones de integridad y render, hardware admitido y licencias. Congelar cambios de esquema, conservar fixture/fallo y reportar límites en Ayuda. Auditar contenido de distribución.

**Aceptación:** Cada P0/P1 aceptado o condición resuelta antes de etiquetar; ninguna función solo visual se marca terminada. Instalador y ZIP sin claves, generador, documentos internos o puertos de QA, con avisos legales necesarios. Foto HD, cortina, calco PDF, pasos, secciones y AR de piezas cuentan con evidencia específica.

**Dependencias:** Q02, Q03, Q04, V05, V06, N04, N06, R03, R05, I06, G04.

## 6. Herramientas y bibliotecas a evaluar

Ninguna dependencia se instala como consecuencia de este análisis. Antes de incorporarla: licencia y redistribución, mantenimiento, tamaño, ejecución offline, compatibilidad CSP/WASM y prueba con el fixture. Preferir lo ya incluido cuando resuelva el problema.

### glTF Transform

Aprovechar la dependencia existente para inspección/optimización y recursos de exportación. Congelar extensiones admitidas y verificar antes/después jerarquía, metadatos, material y dimensiones.

**Límite:** Una optimización no debe destruir los IDs necesarios para reimportar. Elegir compresión según compatibilidad y medir su coste.

Fuente: [glTF Transform](https://github.com/donmccurdy/glTF-Transform).

### three-mesh-bvh y Recast/Detour

Mantener el BVH existente para rayos/colisión; prototipar una malla de navegación y consulta de rutas para click-to-walk y validación de recorridos.

**Límite:** Recast es C++; elegir y probar un binding/WASM mantenido. La ruta sobre suelo no sustituye la cápsula corporal ni resuelve muebles móviles por sí sola.

Fuente: [three-mesh-bvh y Recast/Detour](https://github.com/recastnavigation/recastnavigation).

### polygon-clipping

Evaluar uniones/diferencias 2D en el editor de contornos y migración de celdas.

**Límite:** No resuelve espesores, encuentros de muros, huecos ni semántica arquitectónica: esos contratos pertenecen a Atelier.

Fuente: [polygon-clipping](https://github.com/mfogel/polygon-clipping).

### xatlas

Prototipar atlas UV2 para el pipeline de luz estática, con métricas de solapamiento y densidad.

**Límite:** El desempaquetado UV no es un motor de horneado; también hacen falta cálculo de luz, caché, materiales y empaquetado.

Fuente: [xatlas](https://github.com/jpcy/xatlas).

### three-gpu-pathtracer

Integrar la captura local progresiva R05, tras una prueba de compatibilidad con las versiones de Three/BVH del repositorio. La función de foto tiene entrega propia y no espera al pipeline de lightmaps.

**Límite:** WebGL2; preparar una copia compatible de la escena y probar consumo de memoria, materiales, instancias y cierre de recursos. Tiempo de convergencia variable. No sustituye automáticamente al horneado de luz ni al renderer de vídeo/XR.

Fuente: [three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer).

### PDF.js

Evaluar lectura y rasterización local de páginas PDF para G03. Worker empaquetado offline, página/rotación/resolución explícitas y límites de tamaño.

**Límite:** Renderizar un plano no extrae su semántica arquitectónica. Conservar la calibración sobre la página elegida y gestionar documentos dañados o protegidos sin bloquear el editor.

Fuente: [PDF.js](https://mozilla.github.io/pdf.js/examples/).

### model-viewer y Quick Look

Evaluar la presentación AR de V06: modelo seleccionado en GLB, ruta USDZ para Quick Look, detección de capacidad y escala física comprobada.

**Límite:** Probar la conversión real de materiales/escala. La UI personalizada del configurador no viaja a los visores nativos; no anunciar WebXR universal en móviles. Recursos publicados en una URL accesible por el dispositivo.

Fuente: [model-viewer y Quick Look](https://modelviewer.dev/examples/augmentedreality/).

### Poly Haven y Kenney

Curar HDRI, materiales y modelos con licencia documentada; mantener fuente y revisión en los paquetes. Kenney sirve como base ligera; un catálogo realista necesita una selección adicional coherente.

**Límite:** CC0 de los assets no autoriza inventar marcas/medidas ni ignorar términos de API. No descargar masivamente ni incluir recursos del usuario sin permiso de redistribución.

Fuente: [Poly Haven y Kenney](https://polyhaven.com/license) · [Furniture Kit](https://kenney.nl/assets/furniture-kit).

## 7. Detalles de uso que forman parte de la aceptación

- **Foco y gestos:** Clic selecciona; arrastre tiene umbral; cancelar vuelve al estado inicial. Doble clic tiene una función visible y coherente. No se mueve la cámara al escribir, al usar flechas en un menú ni al perder el foco.

- **Orientación del control:** El pivote de órbita es reconocible; encuadrar no modifica el objeto. Zoom al cursor configurable, límites suaves, misma dirección de rueda en editor y presentación; restaurar controles y sensibilidad por dispositivo.

- **Selección visible:** Resaltado de hover diferente del seleccionado; raíz del mueble predecible; revelar en árbol sin cambiar scroll de otros paneles. Respetar ocultos, bloqueados y variantes, incluidos ancestros.

- **Colocación:** Fantasma antes de confirmar, ancla visible, contacto con suelo/pared/techo y motivo de rechazo. Duplicar encuentra espacio válido o permite reposicionar. Decoración puede apoyarse en una mesa sin tratarla como solapamiento prohibido.

- **Medidas reales:** Entrada m/cm/mm con coma o punto; unidades mostradas siempre; giro con incremento y valor libre. Dimensiones geométricas y ficha del fabricante claramente separadas; no deformar una pieza para encajar sin avisar.

- **Acabados:** Caras interiores/exteriores distintas, dirección de veta, junta y tamaño de baldosa en metros, continuidad opcional entre estancias. Pintura y material estructural separados. Muestrario con vista previa y alcance de aplicación explícito.

- **Catálogo:** Miniaturas con suelo neutro, exposición estable y contraste en objetos blancos/negros/cristal. Esqueleto de carga, error recuperable, favoritos, usados en el proyecto, búsqueda por sinónimos y comparación a la misma escala.

- **Paneles:** Acciones primarias siempre visibles; scroll del contenido, no de toda la ventana. Inspector gradual por selección, secciones recordadas, estado mixto en selección múltiple. Una sola capa de menú contextual abierta.

- **Vista central:** Paneles laterales acotados y ocultables; cajón inferior solo al necesitarlo. Pantalla de 1366×768 y DPI alto como prueba obligatoria. Restablecer distribución desde teclado incluso si un panel queda fuera de pantalla.

- **Ayuda:** Ayuda contextual que ejecuta/enfoca la herramienta, muestra el atajo configurado y abre una escena de práctica separada. Describir por qué una acción está deshabilitada; evitar páginas de eslóganes.

- **Transiciones:** Duraciones cortas y consistentes, sin retrasar la entrada. Reducir movimiento respeta preferencias del sistema. Sin balanceo añadido a la cámara física XR; sonidos opcionales y nunca como único indicador.

- **Presentación:** Empezar en un punto válido, saber en qué sala se está y poder volver. Cambiar variante no mueve al visitante ni guarda accidentalmente una propuesta nueva. Ficha de pieza no tapa la salida ni captura WASD.

- **Trabajo largo:** Guardar/hornear/exportar informa fases y progreso medido. Cancelación, reintento y abrir resultado en el mismo lugar. Avisar al cerrar si queda una operación importante, conservando un estado recuperable.

- **Historia:** Nombre y revisión de proyecto en cada salida, miniatura y duración reales. Renombrar título y renombrar archivo son acciones distintas. Archivo externo movido produce reconectar/quitar registro, no un fallo global.

- **Ventanas y accesibilidad:** Orden de tabulación, foco restaurado al cerrar, labels de iconos, contraste, tamaño táctil y escalado. Recordar ventana por monitor con límites seguros cuando cambia la pantalla.

## 8. Validación de la 1.0

### Fixtures y mediciones

Crear A: estancia pequeña con muebles blancos, negros, cristal y espejo; B: piso de aproximadamente 120 m², ocho espacios y alrededor de 200 instancias; C: importación compleja con texturas y jerarquía. Son fixtures propuestos, no tamaños ya certificados. Registrar triángulos, texturas, nodos, luces, GPU/driver, resolución, DPR, navegador y perfil en cada resultado.

### Rendimiento interactivo

Objetivos iniciales sujetos a M0: p95 de frame ≤20 ms en PC de referencia a 1080p/perfil acordado; feedback de selección ≤100 ms; ninguna pausa de guardado >50 ms en el hilo UI del fixture B. Registrar percentiles, memoria y latencia real de entrada; el antiguo benchmark offscreen no sirve para aprobar estos criterios.

### Sesión XR

Ensayo mínimo de diez minutos por combinación admitida, con manos/mandos o entradas declaradas. Presupuesto ligado a la frecuencia real: 13,9 ms a 72 Hz o 11,1 ms a 90 Hz. Objetivo inicial de menos del 1% de frames perdidos tras carga, sin desplazamiento no solicitado, deriva de escala ni bloqueo tras pérdida de foco/seguimiento. Confort valorado por personas; un contador de FPS no lo demuestra.

### Integridad

Inyectar disco lleno, permisos, proceso interrumpido, JSON auxiliar corrupto e índice SQLite dañado en almacenes temporales. Guardar, migrar, deshacer 100 gestos variados y reabrir; comparar IDs, matrices, materiales, enlaces y hashes. Nunca ejecutar ensayos destructivos sobre proyectos reales.

### Equivalencia visual

Comparar cámaras y estados temporales idénticos en edición/presentación, PNG, vídeo y web. Evaluar luz interior/exterior, sombras de contacto, cristal, metal, suelo y reflejos con un conjunto de referencia; no exigir identidad pixel a pixel entre motores distintos, sí tolerancias explícitas y ausencia de diferencias funcionales.

### Entregables

MP4 decodificado íntegramente, resolución/fps/frames comprobados, audio sincronizado y reproducción/búsqueda real. PDF inspeccionado por páginas, tipografías e importes. Publicación servida de forma independiente y sin dependencias remotas accidentales. 4K solo se habilita después de aprobar memoria, disco, cancelación y duración del perfil nuevo.

### Uso humano

Proponer cinco participantes que completen ocho tareas: crear, importar, conectar/dividir, colocar con medida, cambiar material/variante, guardar/reabrir, recorrer y exportar. Registrar ayuda necesaria, errores, retrocesos y tiempos. No fijar una cifra de satisfacción ficticia ni sustituir esta sesión por Playwright.

### Paquete final

Instalación/actualización/desinstalación en Windows soportados con y sin WebView2/FFmpeg, cuenta normal, rutas Unicode y espacios. Probar apertura por asociación, drop real, activación, expiración, reloj alterado y conservación de proyectos. Ensayar el mismo artefacto que se distribuye, sin puertos de depuración ni autoridad privada.

## 9. Alcance y requisitos anteriores

### Dentro de la 1.0 propuesta

Todos los elementos P0/P1 del backlog: edición conectada, reimportación y bibliotecas fiables, render interior con perfiles, navegación orientada, XR validado en una matriz concreta, vídeo y publicaciones completas, ocho idiomas con cobertura comprobada, instalación y licencias ensayadas. Si un bloque no supera su salida, sigue pendiente: no se sustituye por una interfaz ni se da por aprobado por el número de versión.

### Seis funciones incorporadas explícitamente

Foto HD local R05, escenarios con cortina N06, cotas/pasos G05, calco PNG/JPG/PDF G03, secciones rellenas G06 y AR de piezas V06 forman parte de la 1.0 propuesta. Se corrige así el alcance anterior, que solo evaluaba Path Tracing y posponía toda la AR móvil. Están planificadas, no implementadas por esta ampliación.

### Condicional dentro de la 1.0

Reproductor OpenXR nativo, método de horneado y 4K dependen de los prototipos M0 y de sus pruebas. Foto HD y AR de piezas tienen entregables propios, con matriz de GPU/dispositivos y límites explícitos; no se consideran resueltos por una demo de la dependencia. Authenticode requiere el certificado/servicio que el usuario todavía no tiene. Cualquier recorte se documenta antes de cerrar la release.

### Después de 1.0

Cubiertas complejas y muros curvos, modelado de mallas completo, importación nativa SKP/FBX/.unity, Direct Link, BIM autoral, reconocimiento automático general de planos, AR de pisos completos registrada sobre el espacio real con oclusión/anclajes persistentes, visitas multiusuario, marketplace de código y acústica física. Las pantallas de vídeo/materiales animados y panoramas 360 son extensiones posibles, tras fijar formatos, coste y sincronización.

### Requisitos anteriores reformulados

Plano a 3D se convierte en trazado asistido y revisable; imanes profesionales pasan a anclas elegibles; 80 cm es una regla configurable con volumen comprobado, no una certificación; la API para automatización es tipada y transaccional, no acceso libre al store; el límite de 26 MB se cambia por medidas de tamaño/arranque; una música solo se incluye con licencia verificable.

### Promesas descartadas

Cero alertas antivirus, protección de licencia invulnerable, todos los dispositivos Windows/XR, cualquier escena sin pérdidas, realismo perfecto y compatibilidad total por el mero uso de glTF. Firma Ed25519, cifrado de claves y Authenticode resuelven problemas diferentes.

## 10. Orden de ejecución y cierre

1. Primer bloque ejecutable: B01/B02 (arranque y consistencia), D01/D02 (fixtures/medición) y D03/D04 (pruebas XR/luz). En D04 separar desde el inicio una foto progresiva R05 del horneado R01: no hace falta terminar todo el motor arquitectónico para obtener una captura local útil.

2. Después: B03/B04, G01 e I01. Identidad de documento, muro y recurso antes de añadir más modalidades de editar el mismo contenido.

3. Con esos contratos estables: M2, M3 y M4 pueden avanzar por incrementos completos. Dar prioridad visible a la foto R05 y al comparador N06; G03/G05/G06 completan el modo técnico. V06 añade el puente AR de piezas sobre la publicación existente. Cada incremento incluye persistencia y una salida comprobada, no solo el panel.

4. M5 y M6 se prototipan pronto y se cierran con el piso real de M3/M4. M7 consume sus estados y trayectorias. Internacionalización, accesibilidad y empaquetado se trabajan desde M1, no la última semana.

5. No hay calendario cerrado sin los prototipos ni un equipo definido. Los tamaños S/M/L/XL son relativos: S acotado a un subsistema; M cruza UI y servicio; L cruza documento/editor/runtime; XL requiere prototipo y varias iteraciones. No equivalen a días ni permiten sumar un plazo fiable.

6. Una release candidata solo se etiqueta cuando los ocho recorridos críticos, migraciones y paquete final pasan, con limitaciones publicadas dentro de Ayuda/Compatibilidad. La 0.9.5 continúa siendo la versión entregada mientras este plan no se ejecute.

## Mantenimiento de este documento

Fuente estructurada: `docs/plan-1.0/plan-data.mjs`. Generación: `node scripts/build-plan-1.0.mjs`. Produce este Markdown y `docs/plan-1.0/index.html`, sin red ni dependencias adicionales. Actualizar cada tarea con evidencia al implementarla; no sobrescribir retrospectivamente los informes de versiones anteriores.

Referencias de continuidad: [plan 0.9.5](RELEASE_0_9_5_PLAN_ES.md), [arquitectura y recorrido](APARTMENT_VR_PLAN_ES.md), [interoperabilidad](INTEROPERABILITY_ES.md), [decisiones anteriores](DECISIONS.md).
