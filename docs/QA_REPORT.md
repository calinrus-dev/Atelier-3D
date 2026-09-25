# Informe de pruebas · Atelier 3D 0.5.0

## Pruebas 0.5 · 25–26/09/2026

- `npm run typecheck`, `npm run lint`, `npm test`: 63 pruebas TypeScript, 12 archivos. Unión en L/ciclo de cuatro habitaciones, conservación de muebles, rechazo de islas/solapamientos, puerta vinculada, ventana con antepecho, huella en U, BVH de malla fusionada/contención, paso por puerta, soporte de suelo/entrada libre, trayectoria determinista, dirección/presupuesto de luces y diagnóstico XR por contexto/API/permisos/sesión.
- `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml`: 13 pruebas ordinarias; `cargo clippy` sin advertencias. `apartment_portable_opens_in_empty_storage -- --ignored` comprueba aparte los 28 recursos del portable, cinco estancias, cinco luces, seis puntos y la igualdad exacta del documento al guardar/reabrir. Se activó `serde_json/float_roundtrip` tras detectar un cambio de un ULP en una matriz durante esa prueba. No se atribuyen a Rust todas las reglas geométricas del validador TypeScript.
- `npm run desktop:build` y `npx tauri bundle --config apps/desktop/src-tauri/tauri.conf.json --bundles nsis`: binario Windows y NSIS 0.5.0 generados. Continúan avisos de tamaño del bundle, importación dinámica inefectiva y externalización de módulos Node de glTF Transform. No se ha firmado ni instalado el NSIS en máquina limpia.
- `scripts/apartment-render-qa.mjs`: tres instantes del recorrido, planta general y publicación recargada desde GLB. Cinco luces, KHR_lights_punctual, dos sombras y orientación del foco conservadas. Se comprueba que todos los techos permanecen visibles en los planos de primera persona, sin aplicar el recorte del editor. Informe `apartment-render-0.5-qa.json`; PNG en `examples/apartment-0.5/`.
- `scripts/apartment-native-qa.mjs`: WebView2/IPC/Rust reales. Añadir, conectar, combinar por inspector/selección múltiple, rechazar solapamiento, deshacer, editar ambos lados de una puerta, cambiar ambiente y foco, capturar puntos caminando y conservar el borrador al cambiar de modo, guardar/reabrir, preview, MP4, historial y publicación. `apartment-native-0.5-qa.json` registra cero errores JavaScript. La conexión CDP de automatización se reconectó durante el vídeo; la aplicación permaneció abierta y la salida terminó. No se presenta como un ensayo sin incidencias de automatización.
- MP4 validado por FFprobe y decodificado completo con FFmpeg: **H.264, 1280×720, 30/1 FPS, 180 frames, 6 s**. Reproducción desde historial y Edge independiente. No es una captura de pantalla ni un vídeo de interfaz.
- `scripts/apartment-publication-qa.mjs`: publicación emitida por escritorio, abierta en servidor estático independiente, sin Vite. Recorrer/altura y reproducción MP4, viewports 390×844 y 768×1024 sin desbordamiento horizontal, cero solicitudes remotas y cero errores JavaScript. `apartment-publication-0.5-qa.json`.
- `scripts/keyboard-qa.mjs` (web y `--native`) y `scripts/interaction-qa.mjs` (web): foco, flechas mantenidas, rotación/desplazamiento, separación pieza/cámara, planta, caminar, ratón/touchpad emulado, selección, arrastre/cancelación/undo y estabilidad de 100 clics. Informes `keyboard-*-0.5.0-qa.json` y `navigation-web-0.5.0-qa.json`.
- `scripts/xr-native-qa.mjs`: WebView2 devuelve `http://tauri.localhost`, contexto seguro, API WebXR presente y sesión inmersiva no disponible. Aviso específico, repetición de consulta, exportación y comando de apertura en navegador ejecutados; publicación cargada además en Edge independiente con contexto seguro. Permiso `xr-spatial-tracking` del iframe comprobado. Volver al editor y abrir/cerrar otra previsualización de vídeo no interrumpe la publicación externa. Comando de apertura sin una publicación actual rechazado. Cero errores JavaScript; `physicalSessionTested=false` en `xr-native-0.5-qa.json`. La primera ejecución falló solo al buscar un botón de encuadre oculto en modo Recorrer durante la limpieza del ensayo; corregido el selector, se repitió el recorrido completo y pasó.

Capturas inspeccionadas visualmente. El contenido es de referencia y estilizado; no demuestra fotorrealismo. No se han repetido todos los casos históricos ni probado hardware XR, Unity/SketchUp, lectores de pantalla, otros drivers, instalación limpia o rendimiento sostenido. El alcance pendiente figura en STATUS.md.

## Historial hasta 0.4.1

Fecha: 25/09/2026. Las secciones conservan el historial por versión; los ensayos nuevos están en «Continuación 0.4». Windows 11 Pro 10.0.26200, build 26200; NVIDIA RTX 3070 Ti Laptop e Intel Iris Xe; WebView2 instalado. Node 24.17.0, Rust 1.96.0 y Visual Studio 2022 Community para desarrollo. Las mediciones pertenecen a este equipo.

## Rutas de prueba

- **Fuente de partida**: Selector Starly, 26 tests y typecheck correctos antes de reutilizar piezas.
- **Código nuevo**: `npm run typecheck`, `npm run lint`, `npm test` (41 tests en 9 archivos en 0.4), `npm run test:web` (recorrido E2E), `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` (13 tests ordinarios en 0.4) y clippy con `-D warnings`. La prueba de portables de entrega se ejecuta aparte después de empaquetar.
- **Build**: `npm run desktop:build`, release de Windows real. Frontend y visor precompilados; no bundle/instalador generado.
- **Nativo**: scripts `native-smoke`, `native-followups`, `native-scopes`, `visual-qa --native`, `navigation-qa` y `native-export-final`. Playwright controla WebView2 mediante CDP activado solo para QA. Las llamadas Tauri, SQLite, archivos, procesos y preview son reales; no hay IPC simulado. El proyecto de la última prueba de navegación es una copia con id `qa-navigation`.
- **Independiente**: `check-imports`, `check-geometry`, `check-materials`, `check-publication` y `final-web-qa`. El último abre archivos exportados por el ejecutable a través de un servidor estático de ejemplos. No utiliza el servidor Vite ni el editor para interpretar la publicación.

El script `scripts/serve-examples.mjs` sirve `examples` en 127.0.0.1:4178 para estas comprobaciones. Los scripts nativos esperan una instancia de QA con CDP en 127.0.0.1:9224. La distribución no habilita ese puerto por defecto. WebdriverIO/tauri-driver no se configuró; la ruta usada es CDP de WebView2 con IPC nativo real.

## Evidencia por escenario

- **Q01, guardar/reabrir**: JSON y assets escritos por Rust; recarga del WebView y reapertura conservan opciones, posición y material. Apariencia leída también de `appearance.json`. Ver `native-smoke.json`, `native-followups.json` y `native-visual-qa.json`.
- **Q02, biblioteca**: todos/varios/uno, cambio entre proyectos y un único GLB compartido en disco. `library-scopes-qa.json`.
- **Q03, importación**: salón GLB y glTF con textura relativa Unicode, 8 mallas/8 texturas, 4 instancias y varios slots; modelo Meshopt de 361 mallas. `import-qa.json`. Además se abrió ese Meshopt (602 nodos) en la release nativa: `native-meshopt-qa.json`. Se corrigió el bloqueo de su decodificador al arrancar añadiendo el permiso CSP específico de WebAssembly, sin habilitar evaluación arbitraria de JavaScript. El selector de archivos de Windows no se automatizó; la importación GLB demo sí atraviesa los servicios nativos reales.
- **Q04–Q06, geometría/identidad**: padre rotado con escala no uniforme, cizalladura conservada, error geométrico 0 en el fixture; nombres duplicados con identificadores distintos; materiales clonados por instancia. Tests de escena y `geometry-qa.json`.
- **Q07**: una malla fusionada permanece fusionada; mensaje de revisión estructural, sin reconocimiento semántico prometido. No hay prueba de separación inexistente.
- **Q08**: selección múltiple, movimiento numérico con undo/redo, arrastres nativos de mover/girar/escalar, escala proporcional, un deshacer por gesto y cancelación con Esc conservando matrices exactas. Duplicar/eliminar conjuntos y mantener selección durante órbita también pasan. `native-robustness-qa.json`; pruebas unitarias bajo padres rotados con escala no uniforme. No cubre toda combinación posible de jerarquía, bloqueo y herramienta.
- **Q09**: coma decimal, unidades y proporciones; modificación nativa de posición y pruebas unitarias. Edición con cizalladura bloqueada para evitar conversión destructiva.
- **Q10**: en 0.3, cuatro paredes y techo con medidas interiores, redimensionado conservando muebles y tabiques por dos puntos. Huecos de puerta/ventana pendientes. Evidencia específica en `studio-geometry-qa.json`.
- **Q11–Q12**: opción de modelo sofá/sillón, estado inicial guardado y reapertura, A/B por alternancia. Cámara común; no comparación por slider.
- **Q13–Q17**: publicación independiente, variante invisible utilizable, exclusión física de privados, subcarpeta `Cliente Á/Salón`, dos iframes con estados independientes y funcionamiento del superviviente tras desmontar el otro. `final-web-qa.json`. No se ha cuantificado memoria GPU después del desmontaje.
- **Q18**: viewports emulados 360×640, 390×844 y 768×1024, sin desbordamiento horizontal. No equivale a pruebas en teléfonos físicos.
- **Q19**: render PNG, salida transparente y resolución; `render-720p.png`, `render-alpha.png`. No es captura de pantalla.
- **Q20**: MP4 H.264/yuv420p, 150 frames, 30/1 FPS, 5 s. Cuatro resoluciones completadas. Reproducción en Edge con `currentTime > 1` y `readyState = 4`. `video-verification.json`, `video-profiles-qa.json`, `publication-qa.json`.
- **Q21**: cancelación de trabajo de 60 s tras generar frames: no jobs temporales remanentes ni falso final. `native-followups.json` y tests Rust.
- **Q22**: encoder inexistente devuelve error en prueba Rust; secuencia de 150 PNG completada en ejecutable. No se realizó una instalación en equipo sin ningún encoder.
- **Q23**: pérdida de contexto inducida mediante `WEBGL_lose_context` en la release nativa; reconstrucción del lienzo, conservación de una edición sin guardar y posterior guardado/reapertura comprobados. `native-robustness-qa.json` registra el único error inyectado y cero errores inesperados. Reinicio físico del driver y pérdida durante una exportación de vídeo completa pendientes.
- **Q24**: rutas relativas Unicode válidas; traversal, URLs remotas, dependencia ausente y ZIP malicioso rechazados; hashes y roundtrip portable comprobados por Rust en directorios temporales aislados.
- **Q25**: archivado de recursos no implementado. Las revisiones creadas son inmutables.
- **Q26**: executable release compilado y usado; visor web incluido, exportaciones realizadas sin lanzar Node/Rust desde el producto. No se ha validado instalación en máquina limpia.
- **Q27**: wrapper Framer generado y aislado por iframe; plataforma Framer no probada. WordPress y Shopify no implementados.
- **Q28**: tema/acento/escala persistentes; contraste de seis acentos y extremos de color ≥4.5 en pruebas; foco, atajos, paneles con scroll contenido y reduced motion probados. No es una auditoría completa WCAG ni de lector de pantalla.

## Refinamiento de navegación y render

`native-navigation-qa.json` registra distancias de cámara antes/después de +, −, wheel y ctrl+wheel; vista en planta, desplazamiento, menú contextual, scroll horizontal y guardado de texturas. Los eventos se envían al WebView real: no sustituyen una comprobación física de todos los touchpads/gestores de gestos de Windows.

Se corrigieron dos regresiones durante la revisión: guardar podía devolver la cámara a una posición anterior, y salir del aislamiento no restauraba la visibilidad. La navegación comprueba estabilidad después de guardar; el test de aislamiento comprueba que vuelven los objetos de la escena sin revelar alternativas deliberadamente ocultas. El cajón inferior mantiene su cabecera fija y desplaza únicamente los recursos.

`materials-qa.json` comprueba que color y normal map de 256×256 siguen presentes después de exportar y recargar GLB, con 0 errores del validador Khronos. Se corrigió durante la prueba una incompatibilidad del exportador con fuentes DataTexture al invertir canales de normales; las superficies procedurales utilizan una fuente Canvas compatible en la ruta de navegador.

Los ajustes de fondo e iluminación se serializan, y el paquete final los conserva. El fondo automático estima la claridad de los colores de material visibles; no analiza semánticamente texturas fotográficas. Los presets pueden elegirse manualmente. La iluminación de estudio y los mapas procedurales funcionan offline.

La primera revisión de vídeo se comparó con su frame PNG de referencia: SSIM 0.999203 (`video-ssim.txt`); corresponde a esa revisión, no certifica todos los materiales o drivers. La hoja `video-frames.png` conserva esa inspección. Las regeneraciones posteriores tienen sus propios informes FFprobe; no se atribuye a ellas una métrica no recalculada.

En la regeneración final falló la espera de automatización CDP en los perfiles 1080p y vertical con «session closed». La aplicación siguió ejecutándose y los archivos finales con sus 150 frames quedaron validados por FFprobe; al reconectar, la interfaz confirmó el resultado. Se continuó el perfil restante con conexiones breves y se recopilaron los archivos finales (`collect-final-videos.mjs`). Se conserva esta incidencia sin presentarla como un cierre de todas las pruebas de estabilidad.

## Continuación 0.2: correcciones comprobadas

`scripts/robustness-qa.mjs --native` trabaja sobre `qa-robustness`, una copia separada de los proyectos del usuario. Usa el ratón sobre los gizmos reales, teclado, IPC y lectura de los documentos escritos por Rust. El visor se reconstruye sin desmontar el editor ni su historial. La prueba de pérdida GPU es una inyección controlada; no equivale a una prueba de fallo físico.

La prueba nativa detectó que el documento y su miniatura compartían el nombre del respaldo. `atomic()` ahora conserva la extensión: `proyecto.json.bak` y `proyecto.png.bak`. Un test Rust comprueba ambas copias y el recorrido nativo confirma que el respaldo JSON contiene la edición anterior tras otro guardado. Las escrituras de documento se ordenan en una cola; un rechazo no bloquea las siguientes. Se separó el guardado de la miniatura para evitar una segunda escritura del mismo documento.

Las pruebas históricas de importación, cuatro perfiles de vídeo, scopes y navegación corresponden a 0.1.0. No se presentan como repetidas íntegramente en cada build. La regresión de exportación de 0.2 se registra por separado en `release-0.2-qa.json`.

En 0.2 se regeneraron desde el ejecutable el configurador independiente, PNG 1280×720 y MP4 H.264 de 5 segundos/150 fotogramas/30 FPS. FFprobe, decodificación completa con FFmpeg y reproducción en Edge pasaron. La publicación se comprobó de nuevo en subcarpeta Unicode, tres tamaños móviles emulados y dos instancias independientes, sin errores JavaScript ni solicitudes externas. Los otros tres perfiles conservan su evidencia de 0.1.

## Límites y avisos de build

Vite muestra la externalización de rutas Node de glTF Transform; se usa WebIO y su flujo real con texturas externas pasó. También avisa de un import dinámico que no separa un chunk porque el módulo ya se importa estáticamente. No se silencian esos avisos.

FFmpeg es externo: build Gyan 2025-06-28-git-cfd1f81e7d con libx264, GPLv3. No se redistribuye. La disponibilidad en este ordenador no demuestra que exista en otro. `npm audit` reportó 0 vulnerabilidades después de actualizar tsx/esbuild; no equivale a revisión integral de seguridad.

Pendientes: instalador/firma, máquina limpia, otros sistemas y GPU, grandes escenas y medición de rendimiento, fallos por espacio insuficiente reales, recuperación de proceso interrumpido, integraciones externas y herramientas espaciales avanzadas.

## Continuación 0.3: catálogo y edición de estancias

- `studio-web-qa.json`: plantilla real, árbol sin cerramientos, renombrado doble clic/F2, medidas con cm/m, invariancia de muebles al redimensionar, terrazo, colocación cancelada y confirmada con giro, pertenencia a estancia, duplicación y eliminación, aislamiento de mueble, recorrido WASD a 1,65 m y guardado/reapertura. Sin errores JavaScript inesperados.
- `studio-geometry-qa.json`: siete plantillas creadas con sus recursos y matrices finitas; límites de caja de los 56 GLB contrastados contra las dimensiones declaradas (error máximo inferior a 0,1 mm). Esto mide el archivo, no certifica un producto de fabricante. Ventilador anclado al techo acompaña la altura. Pared con dos clics y Mayús, nueva estancia separada y encuadre de la estancia creada.
- `catalog-validation.json`: SHA-256 y bytes coinciden en los 56 archivos; cero errores glTF Validator. 20 avisos de tangentes generadas e información de color en imágenes de los dos modelos detallados, además de mensajes informativos; se conservan sin ocultarlos.
- `bake-templates.mjs` crea las siete miniaturas de estancias y doce muestras de material mediante ImageRenderer. Se inspeccionaron capturas y renders reales; no son mockups.
- Se volvió a ejecutar `robustness-qa.mjs` en navegador: gizmos reales, grupos, cancelación exacta, undo/redo, órbita y reconstrucción tras pérdida gráfica controlada pasan. No se repitió toda la matriz nativa histórica de 0.2.
- Primer ensayo nativo detectó filas del catálogo colapsadas con un área de 1036×563 CSS y alta escala de pantalla. Corregido con alturas de fila por contenido; recorrido de catálogo y scroll repetidos en ese tamaño. El primer timeout de publicación (límite de test de 5 s) fue de la prueba: la exportación nativa sí terminó. Se amplió el tiempo del ensayo para esperar su resultado real.

Pendientes específicos de 0.3: gafas físicas y mandos VR, valoración auditiva manual, colisiones complejas/escaleras, huecos de arquitectura y validación comercial de las medidas. Los sonidos están implementados como WebAudio opcional. La prueba de VR verifica el mensaje de capacidad no disponible, no una sesión inmersiva simulada.

## Ampliación 0.3: interacción y vídeo

- `cinema-web-qa.json` y `cinema-native-qa.json`: dos vistas de comparación, selección y orden de estancias, recetas, duración, exclusión y reordenación de planos, reproducción/scrubbing y persistencia. La prueba nativa exporta MP4 1280×720, 30 FPS, 120 frames y 4 s y lo decodifica por completo. El historial incluye reproducción y búsqueda temporal en la última ejecución del script.
- `film-render-qa.json`: composición pixel a pixel del fundido cruzado frente a dos planos estáticos reales, error máximo 0,5 niveles de 255; fundido a oscuro llega a RGB 16/23/19 y corte coincide con el nuevo plano. Son renders WebGL con los GLB incluidos. `cinema.test.ts` evalúa las 14 cámaras, límites de secuencia, referencias, planos desactivados y cámara guardada.
- `workspace-web-qa.json` y `workspace-native-qa.json`: catálogo personal de dos piezas, copia al proyecto, desplazamiento de 10 cm, giro, rechazo de salida de la habitación, sustitución conservando identidad y padre, duplicación buscando hueco y eliminación. En nativo, exportación PNG, renombrado del registro, vista 1280 px y borrado real del archivo de prueba. Se usan proyectos nuevos separados.
- `interaction.test.ts`: rayos ignoran cerramientos exteriores y ancestros invisibles, permiten superficies interiores, y validan límites/solapamientos/restauración de matrices de un gizmo. Se detectó y corrigió la necesidad de actualizar matrices mundo tras cambios manuales. La repetición de studio-qa detectó que una subpieza podía contar a su padre como obstáculo; ahora se excluyen los ancestros y el árbol despliega solo hasta la raíz seleccionada del mueble.
- Colisiones por cajas conservadoras; las habitaciones importadas sin roomConfig no reciben límites paramétricos inventados. Ni las cajas ni los rayos constituyen física completa. Las gafas/mandos no se probaron físicamente; solo capacidad no disponible, lógica de ejes y código de sesión real. Referencias de implementación: [entradas WebXR](https://developer.mozilla.org/en-US/docs/Web/API/WebXR_Device_API/Inputs) y [transformaciones de referencia](https://developer.mozilla.org/en-US/docs/Web/API/XRReferenceSpace/getOffsetReferenceSpace).
- Copias mediante diálogo Guardar de Windows y ZIP de carpetas implementados; el selector nativo de destino y el envío del archivo a otra persona no están automatizados. El historial registra salidas nuevas, no atribuye archivos históricos a proyectos por conjetura. Renombrar cambia el título de la entrada, conserva su ruta estable.

## Cierre de la entrega 0.3

- Build final: repetidos `cinema-qa --native` y `workspace-qa --native`, sin errores JavaScript. El primero usa muestreo temporal `frame / fps`, genera 120 fotogramas y comprueba reproducción y salto a 3 s desde el historial. El segundo vuelve a comprobar catálogos, atajos, límites, sustitución, duplicación y eliminación de un PNG creado para la prueba.
- `release-0.3-qa.json`: publicación independiente del estudio y actualización de la demo anterior al runtime 0.3; selector de mueble, créditos, variante «Sillón Oliva», tres tamaños móviles emulados sin desbordamiento y ninguna petición externa. PNG 1280×720 y MP4 de 5 s/150 frames decodificado íntegramente y reproducido en Edge.
- `native-final-0.3-qa.json`: control de límites accesible desde Vista en ventana de altura reducida, guardado final y captura del editor. Las miniaturas del catálogo se inspeccionaron con fondos grises y etiquetas visibles a esa escala.
- La prueba de geometría adicional comprueba una pieza junto a la pared de una habitación trasladada y girada 45°; admite la posición interior y rechaza salir 10 cm. Los límites se miden con las geometrías transformadas al espacio de la habitación.
- Los scripts trabajan sobre copias y nuevos proyectos de prueba. Una primera ejecución del cierre encontró ocho muebles donde esperaba siete: se conservó ese proyecto y se preparó una copia aislada del fixture; no se eliminó la pieza adicional.
- `release_portables_open_in_empty_storage` pasó con los dos `.atelierproj` entregados: apertura mediante el lector Rust real en almacenes temporales vacíos, guardado, nueva exportación y reapertura en otro almacén, igualdad completa del documento y SHA-256 de todos los modelos. Conserva los tres planos de la secuencia, incluido el desactivado. Se ejecutó con `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml release_portables_open_in_empty_storage -- --ignored --nocapture`: 1 prueba adicional a las 12 ordinarias, sin tocar los proyectos del usuario.
- `package-0.3-qa.json` registra el SHA-256 del ejecutable y la comprobación byte a byte de todos los archivos del ZIP final. El ejecutable distribuido coincide con el compilado y probado; los cambios posteriores son documentación, empaquetado y pruebas.

## Continuación 0.3.1: interfaz y gestión de proyectos

- `layout-web-0.3.1-qa.json` y `layout-native-0.3.1-qa.json`: Inicio con Proyectos/Plantillas separados, búsqueda, menús por clic derecho, renombrado, duplicación, cancelación de borrado y borrado confirmado de una copia creada por el propio ensayo. Reapertura del original de prueba conservada.
- Menús Ambiente/Propuestas/Añadir excluyentes, Escape y apertura de Configuración; pestañas por teclado; selección de ambiente, guardar Propuesta A y alternar A/Actual. La prueba detectó un bucle de reconstrucción al derivar un documento de propuesta en cada render; se estabilizó esa referencia y el recorrido repetido pasa.
- Crear estancia mantiene su botón dentro de una ventana de 1036×563 CSS al 100/125/175%. El scroll mueve el cuerpo del formulario, no su pie. Se confirma la creación al 100% y se cancelan los otros dos ensayos. Escala automática conservada tras recargar. Se restauran las preferencias nativas anteriores al terminar.
- Catálogo visible, comparación con dos lienzos y acceso al botón de exportación del secuenciador. El lienzo principal mide aproximadamente 598×356 CSS con ambos laterales presentes en esa ventana. Las capturas de distribución se toman independientemente de la carga asíncrona del modelo; `layout-native-final-0.3.1.png` muestra además la escena cargada tras encuadrar.
- `layout-export-native-0.3.1-qa.json`: botón Exportar PNG visible sin scroll en la ventana pequeña, render real terminado, entrada de historial y previsualización de 1280 píxeles. Cero errores JavaScript. No se volvió a codificar MP4 en esta revisión de organización; se conservan los vídeos y pruebas de 0.3, identificados como tales.
- Typecheck, lint, 33 pruebas TypeScript, E2E de importación/guardado/presentación, clippy y build release pasaron. Rust: 13 pruebas ordinarias pasadas y una prueba portable que se ejecuta aparte. El nuevo test de eliminación comprueba archivo de respaldo, conservación de assets compartidos/otros proyectos y rechazo de traversal. Su primer fixture usaba bytes que no eran GLB: se corrigió el fixture antes de repetir el conjunto completo.
- La inspección para el plan de navegación confirma que `canSelect` bloquea los clics en Recorrer. La selección flotante en presentación orbital no prueba esa ruta. La corrección, el zoom al cursor, el reparto de botones y la planta ortográfica son propuestas pendientes; la documentación los distingue de la interfaz implementada.

`package-0.3.1-qa.json` registra el paquete de esta revisión; conserva por separado la versión de los ejemplos multimedia. No se atribuyen a 0.3.1 pruebas físicas de ratón/touchpad, gafas ni una evaluación general de fluidez.


## Continuación 0.4: navegación y contexto

- Typecheck, lint, 41 pruebas TypeScript y E2E importación/guardado/presentación. Rust: 13 ordinarias, clippy y compilación release. El test adicional de portables se ejecuta sobre el paquete final.
- `navigation-web-0.4-qa.json` y `navigation-native-0.4-qa.json`: selección del gestor centrada/conservada/aislada, 100 clics sin mover cámara ni piezas, arrastre directo, una operación de deshacer, Esc exacto, órbita sin cambiar selección, clic derecho ida/vuelta, pan diagonal y pinch enviados al navegador, gestos táctiles emulados, planta ortográfica con guardado/reapertura, selección en recorrido y regreso al encuadre. Contador real de buildScene comprueba que estas operaciones no reconstruyen el modelo.
- `web-robustness-0.4-qa.json` y `native-robustness-0.4-qa.json`: regresión de manipulación con gizmos reales, grupos, escala proporcional, giro, cancelación, duplicar/eliminar, pérdida WebGL inducida, guardado/reapertura. Ejes avanzados activados para comprobar el gizmo XYZ además del arrastre simple del ensayo anterior.
- `layout-web-0.4.0-qa.json` y `layout-native-0.4.0-qa.json`: repetición de gestión de proyectos, menús excluyentes, escala persistente, formularios 100/125/175%, catálogo, comparación y secuenciador. No es una matriz exhaustiva de todos los formularios y resoluciones.
- `studio-web-0.4-qa.json`: renombrar estancia, medidas, acabado de suelo, cancelar y confirmar inserción con giro, duplicar/eliminar, primera persona, guardar/reabrir. Se detectó que Esc podía quedar bloqueado al restaurar el foco desde el catálogo a un campo del inspector; ahora cancela siempre una inserción activa sin diálogo. Los selectores de las pruebas antiguas se actualizaron a la nueva barra; no se simularon resultados.
- `navigation-render-0.4-qa.json`: PNG ortográfico real 1280×720, 256.668 bytes. Banco offscreen a 720p en i7-12700H, 16 GB, Intel Iris Xe/ANGLE D3D11, Edge headless. 35 muestras tras calentamiento: 96 mallas, mediana 0,8 ms/p95 1,3 ms/máximo 1,7 ms; 2.400 mallas, mediana 6,2 ms/p95 7 ms/máximo 7,4 ms. Mide llamada de render + gl.finish; excluye eventos/React/composición/latencia del visor y no equivale a FPS interactivos. Incluye GPU y número de llamadas/triángulos en JSON.
- `navigation-0.4.mp4`: grabación de 35,08 s de la prueba de navegador, 1440×960. Muestra selección, manipulación, cámara, recorrido y persistencia; es automatización, no una prueba con dispositivo físico. El descargador de FFmpeg de Playwright agotó sus servidores; se usó el FFmpeg instalado para grabar/convertir, sin cambiar el runtime distribuido.

Incidencias corregidas durante la prueba: actualización de cámara al volver de Recorrer y al terminar un encuadre inferior al umbral interno de OrbitControls; selección de submallas importadas a la raíz de mueble; persistencia de tipo/escala ortográfica; cancelación de inserción desde un foco de inspector. Las capturas antiguas de fallo permanecen como diagnóstico, no como entrega actual.

Pendiente de validación física: touchpad y su inercia por driver, comodidad con ratón, gafas/mandos, audición manual, otras GPU. Las colisiones siguen siendo aproximadas por malla; geometrías fusionadas, huecos arquitectónicos y física compleja no están resueltos por esta revisión.

En 0.4 se añaden dos casos de colisión con geometría descentrada, rotada y reflejada: la implementación de OBB de la dependencia no transforma el centro local completo; Atelier lo corrige explícitamente y usa semiextensiones positivas. La regresión de inserción verifica además que una posición exterior muestra el motivo y no confirma la pieza.


Cierre multimedia 0.4: `cinema-native-0.4-qa.json` confirma 120 fotogramas/4 s/H.264, decodificación íntegra y reproducción/búsqueda en el historial. `release-0.4-qa.json` confirma PNG 1280×720 y MP4 150 fotogramas/5 s, decodificación y reproducción; configuradores del estudio y demo en runtime 0.4, variante, créditos, selector de producto, tres tamaños móviles emulados y cero peticiones externas/errores JavaScript. El cambio posterior del cálculo de cajas de colisión no modifica el render de vídeo; la exportación de estudio sí se repite sobre el ejecutable final.

Build: el bundle del editor es de aproximadamente 1,82 MB antes de gzip y supera el aviso configurado de 1,8 MB. Se conserva el aviso; no se ha dividido todavía en chunks por herramienta. El visor independiente es de aproximadamente 1,41 MB antes de gzip. No se añaden dependencias de ejecución.

Una repetición del ensayo nativo por coordenadas registró desplazamiento cero al intentar arrastrar el eje; la siguiente ejecución completa pasó sobre el mismo binario. La causa puntual no quedó aislada. Se conserva la captura de fallo, sin atribuirle una corrección de producto no demostrada. La selección del fixture también se hizo única por proyecto para evitar que un nombre de prueba repetido abriera una copia anterior.


## Corrección 0.4.1: teclado y foco

`keyboard-qa.mjs` crea proyectos aislados y verifica que las flechas en pestañas, botón Guardar y campos no cambian la cámara; pulsación frente a tecla mantenida; dirección de giro horizontal/vertical; pan conservando distancia y objetivo; repetición del SO; parada al soltar, cambiar foco o perderlo; ignorar repeticiones viejas; separación entre cámara y Alt+flechas de pieza; planta; caminar con flechas y detener WASD al enfocar la altura de ojos. Guarda y lee documentos reales en web y mediante Rust en WebView2. Cero errores JavaScript en los recorridos pasados.

46 pruebas TypeScript en 10 archivos, typecheck, lint y E2E base. Los cinco casos nuevos cubren teclas mantenidas/diagonales, ausencia de procesamiento duplicado y desplazamiento relativo a vistas frontal, trasera y planta. La prueba de integración detectó una muestra de cámara atrasada al guardar inmediatamente tras caminar: se publica el último estado al soltar/parar y la repetición pasa. Un ensayo inicial se interrumpió al cambiar la versión durante la recarga de Vite; se repitió con el código estable.

`publication-0.4.1-qa.json` comprueba las dos publicaciones regeneradas con runtime 0.4.1, giro por teclado en el visor independiente y conservación de la variante Sillón Oliva. Los PNG/MP4 y sus pruebas siguen identificados como 0.4; no se vuelve a atribuir su render a esta corrección del teclado. La sesión de QA habilita CDP temporalmente; el ejecutable se vuelve a abrir sin ese puerto.
