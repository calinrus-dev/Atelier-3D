# Decisiones y límites

## 0.6 · Navegación y licencias

- Un registro de comandos gobierna ejecución, editor de atajos y tooltips. Los gestos continuos del visor permanecen fijos para evitar conflictos de contexto.
- Derecho arrastrado orbita por defecto; el usuario puede conservar menú exclusivamente. El umbral de arrastre evita abrir menús después de navegar.
- El escritorio WebView2 rechaza Pointer Lock en la prueba real. Se usa mirada por arrastre; la captura se ofrece solo en navegador, donde se ha probado.
- XR conserva local-floor, altura física y rotación alrededor del usuario; teletransporte por defecto y continuo opcional. Validación física pendiente.
- Ed25519 para licencias, DPAPI para la clave privada local. Emisor como binario Cargo con feature opcional, fuera del paquete distribuible. Duración de 30 días desde emisión, un código de instalación por licencia. Sin activación online ni promesas de DRM invulnerable.


- Edición múltiple mediante un pivote común y delta de matriz en espacio mundo. Se capturan matrices locales y de los padres al empezar; se previsualiza sin cambiar la jerarquía y se confirma un comando al soltar. Esc restaura las matrices originales, sin decomponerlas a TRS. Los descendientes de otra raíz seleccionada se excluyen de la operación para evitar transformaciones dobles.
- El límite de recuperación gráfica rodea solo el Canvas. El documento, la selección y el historial viven fuera, permitiendo reconstruir WebGL sin descartar cambios en memoria. Se validó una pérdida inducida de contexto en la release Windows; no un reinicio real del driver.
- Los guardados del documento son FIFO y la miniatura usa un comando aparte. Los respaldos conservan la extensión original para que JSON y PNG no compartan destino. La escritura de una miniatura no modifica el respaldo del documento; no hay restauración automática de copias antiguas.

- Windows x64 es el primer destino; entorno inspeccionado con Node 24.17.0, Rust/Cargo 1.96.0 y Visual Studio 2022 Community.
- Al iniciar solo estaban los dos documentos; después apareció Selector Starly. Se preserva intacto, se probaron sus 26 tests y typecheck, se reutilizó geometría procedural y encuadre y se adaptaron conceptos de carga, extracción e iframe. Se construyó un host Tauri y un documento estable para persistencia nativa.
- Tauri 2, React 19/Fiber 9 y Vite 8; WebGL2. Módulos compartidos sin acceso nativo en el visor.
- Almacén local por SHA-256, revisiones inmutables y biblioteca SQLite. Documento JSON validado, independiente de objetos GPU.
- Exportación web ensamblada desde recursos precompilados; no necesita Node en el equipo final.
- FFmpeg y ffprobe ya están instalados. No se redistribuye automáticamente un binario ajeno: detección local y selección explícita, con fallback PNG. La build encontrada es Gyan 2025-06-28, GPLv3, libx264. Codificación, ffprobe, decodificación y reproducción pasaron; se probaron cuatro resoluciones.
- Las pruebas de navegador no se consideran pruebas nativas. Firma, máquina limpia y otras plataformas se registrarán separadamente.
- Prueba nativa mediante Playwright conectado a WebView2/CDP del ejecutable compilado: usa el IPC real, disco, SQLite, encoder y runtime incluido. Se activa el puerto solo en el proceso de QA mediante una variable de entorno; la release no incorpora servidor ni plugin de test. WebdriverIO/tauri-driver no se configuró en esta entrega.
- Tema/acento/escala son preferencias de interfaz, guardadas también mediante Rust. Fondo/exposición pertenecen al proyecto: un único estudio con PMREM procedural offline, sombras PCF y tone mapping ACES compartido entre editor, presentación, PNG y vídeo. No se descargan HDRI ni fuentes al abrir.
- Barra Vista/Biblioteca/Ayuda, controles de objeto contextuales y paneles con scroll contenido. Popover nativo HTML para Vista y Radix para diálogos; teclado y reduced motion. No se añade una dependencia de animación para transiciones breves.
- El paquete publicado usa solo dependencias publicables; se materializa un GLB nuevo. Las alternativas inicialmente invisibles se mantienen, los subárboles privados se eliminan y una opción que dependa de ellos bloquea la publicación con un error.
- Las rutas se validan en Rust y el frontend no dispone de shell, SQL ni sistema de archivos arbitrarios. Exportación MP4 con cola de un frame, archivos temporales, nombre parcial, comprobación de espacio y validación final antes de renombrar.
- CSP permite `wasm-unsafe-eval` para inicializar el decodificador Meshopt incluido; no permite `unsafe-eval` de JavaScript. La carga del GLB comprimido se verificó también en la release nativa después de recargarla.
- Las rutas de Node externalizadas por Vite corresponden a funciones NodeIO de glTF Transform. La ruta WebIO utilizada se probó con texturas externas Unicode. El aviso se mantiene visible; no se ha suprimido para aparentar compatibilidad.
- Wheel/pinch se capturan sin listeners pasivos y se normalizan por magnitud/deltaMode; la cámara no usa el paso fijo por evento del OrbitControls incluido en three-stdlib. La suavización es temporal y reduced motion la desactiva. Se separó la cámara solicitada de la cámara del documento para evitar que guardar/restaurar materiales hiciera saltar la vista.
- En WebView2 se habilita la entrega de gestos y se impide que los atajos de zoom cambien la escala de la interfaz. La escala de la aplicación es una preferencia explícita. Referencias: [Tauri WindowConfig](https://v2.tauri.app/reference/config/#windowconfig), [WebView2 IsPinchZoomEnabled](https://learn.microsoft.com/en-us/dotnet/api/microsoft.web.webview2.core.corewebview2settings.ispinchzoomenabled). Los drivers físicos de touchpad no se certifican mediante eventos CDP.

Fuentes consultadas: https://v2.tauri.app/start/frontend/vite/ ; https://v2.tauri.app/develop/tests/webdriver/ ; https://github.com/pmndrs/react-three-fiber ; https://ffmpeg.org/ffmpeg.html . Las versiones se verifican también contra los registros oficiales npm y crates.io.

## Estancias y catálogo 0.3

- Se conserva el grafo importado. La organización visual separa estancias/modelos de cerramientos sin borrar geometría ni cambiar identidades. La clasificación automática de arquitectura solo usa roles creados por Atelier y el grupo conocido de la demo. No se infiere la semántica de todos los GLB a partir de sus nombres.
- Estancia rectangular en metros con superficies unitarias y matrices persistentes. Redimensionar cambia cerramientos, no escala muebles. Las UV se expresan en metros para mantener el módulo del acabado. No hay CSG de huecos en esta entrega.
- El catálogo se prepara durante desarrollo, con hash y atribuciones por archivo, y se empaqueta offline. Las medidas son de referencia o del origen, nunca certificadas como producto comercial. Los cambios de materiales o medidas son operaciones del documento y exportan geometría real.
- WebXR usa requestSession y el renderer XR de Three.js; la disponibilidad se consulta con isSessionSupported. En WebView2 sin dispositivo se muestra el estado real. Publicación en HTTPS/localhost y navegador compatible: [MDN WebXR](https://developer.mozilla.org/en-US/docs/Web/API/WebXR_Device_API). Sin hardware no se certifica la experiencia VR.
- El recorrido usa rayos a tres alturas y lateralmente, con deslizamiento por ejes. No sustituye un controlador físico ni resuelve escaleras, geometrías abiertas o todos los obstáculos finos. La vista superior sigue usando perspectiva.
- El primer ensayo nativo 0.3 encontró compresión de filas del catálogo en ventanas bajas/alta escala. Se fijó grid-auto-rows a max-content y align-content a start para conservar alturas de tarjetas dentro del scroll. La corrección se comprueba también a 1036×563 píxeles CSS.

- Los planos se guardan como datos del documento y se evalúan por tiempo, con aislamiento después de actualizar la cámara/recorte. Previsualización y exportación comparten FilmRenderer; pausar deja de renderizar frames iguales. Los fundidos usan composición 2D de frames WebGL reales; FFmpeg solo codifica la secuencia terminada.
- Las colecciones personales se guardan en catalogs.json; las del proyecto forman parte de su documento. Sus entradas referencian catálogo incluido o revisiones de biblioteca, con alcances existentes. La portabilidad de una biblioteca completa sigue siendo un trabajo diferente a empaquetar un proyecto.
- Historial output-history.json con rutas canónicas confinadas a exports. Previsualización por HTTP exclusivamente local, token por sesión y rangos de vídeo; no habilita shell genérico. Guardar copia usa un destino elegido por la persona. La CSP admite media/imágenes de localhost para esta función.

## Piso y consolidación 0.5

- Contexto seguro y soporte de sesión XR son comprobaciones diferentes. El WebView inspeccionado devuelve `isSecureContext=true`, API presente e `isSessionSupported("immersive-vr")=false`. Se ofrece una publicación en navegador externo mediante URL loopback generada por Rust; no se aceptan URLs arbitrarias ni se desactiva la seguridad del navegador. Se conserva como máximo una publicación externa y una previsualización interna. La petición de sesión ocurre dentro de la activación del clic, sin esperar una segunda consulta de capacidades.
- El recorrido de vídeo en primera persona conserva paredes y techos; el recorte para editar interiores no se aplica a esos planos. El guardado Rust usa `serde_json/float_roundtrip` para conservar exactamente los números del documento durante ida/vuelta, incluidas matrices cercanas a cero.

- Mantener Tauri/React/Three y los guardados existentes. Se registró una base local en Git antes de ampliar. Separar inspector, arquitectura, luces y recorrido sin sustituir el editor ni crear una maqueta paralela. La descomposición de App es parcial.
- Habitación identificable y espacio continuo son compatibles: conectar una puerta conserva las estancias; combinar elimina una división. Unión de celdas rectangulares, perímetro real y huecos por subdivisión de pared; no CSG general. Las medianeras todavía se representan por ambas caras y las puertas comparten un identificador de enlace. Un grafo canónico de paredes compartidas queda para la siguiente etapa.
- BVH en modo indirecto evita cambiar índices de materiales. Se comparte por geometría, se invalida al liberarla y conserva broad phase antes de las consultas de triángulos. La contención supone mallas cerradas; no se promete detección perfecta de volumen para superficies abiertas.
- Luminarias en el documento, KHR_lights_punctual al exportar. El foco orienta su matriz local en -Z para conservar la dirección en GLB. Metadato de sombra preservado en publicación, dos luminarias con sombra además del sol. La exposición y el ambiente tienen una escala consistente entre vista, PNG y película. No es un motor de iluminación global ni una simulación fotométrica certificada.
- Geometría paramétrica se materializa al publicar y se marca geometryBaked; el visor no duplica marcos ni vuelve a perforar paredes. Luces baked en el GLB no se duplican como nuevas entidades de documento.
- Recorrido por puntos en coordenadas mundiales, tramos lineales y orientación interpolada sin desbordar esquinas. Una cápsula valida pasos a intervalos de hasta 10 cm. El mismo evaluador gobierna preview y vídeo, con FPS fijos y exportación nativa existente. No hay pathfinding ni edición de curvas libre.
- Recursos GPU de sombras se liberan antes de destruir el contexto del renderizador de exportación; se corrigió un fallo al liberar mapas de sombras cúbicos. Los cambios de variantes no reinician deliberadamente una sesión XR activa; la suspensión detiene movimiento.
- Vocabulario de herramienta, sin mensajes comerciales ni promesas en la interfaz. La investigación se guarda en documentación técnica. GLB es el intercambio inicial; Unity/SketchUp nativos, teletransporte y la certificación de dispositivos son etapas pendientes.
- NSIS por usuario, español y WebView2 bootstrapper. Firma, instalación limpia y actualización automática no se confunden con generar el instalador.
