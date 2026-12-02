# Atelier 3D · editor de interiores y arquitectura

El showcase presenta el flujo del estudio en español e inglés con capturas del proyecto Serena. La descarga preliminar para Windows x64 incluye el instalador, el agente opcional y sus huellas SHA-256. La versión estable disponible es la 1.0. [Showcase](https://calinrus-dev.github.io/atelier-3d-showcase/es/) · [Descargas 1.3.0](https://github.com/calinrus-dev/atelier-3d-showcase/releases/tag/v1.3.0).

La [candidata 1.3](docs/ESTUDIO_1_3_ES.md) reúne cotas asociativas, estudio solar y cuaderno de autor exportable a Word y PDF. Foto HD ofrece guiado experimental mediante cascadas de radiancia y un filtro Vulkan opcional en Windows. Consulta los [pasos de uso](docs/USER_GUIDE_ES.md#estudio-y-foto-hd-en-13).

La [versión 1.2](docs/USER_GUIDE_ES.md#comparar-presupuestos-y-editar-carpinterías-en-12) explica las diferencias de precio por estancia y permite consultar propuestas desde el agente con permiso por envío. Las puertas y ventanas de medianera se editan desde cualquiera de sus caras.

En Windows, el [agente de proyecto](docs/USER_GUIDE_ES.md#agente-de-proyecto) prepara estancias, acabados, luces y cámaras en lotes editables. El complemento se instala por separado y admite proveedores compatibles con Chat Completions y herramientas MCP.

El [plan de producto para estudios de interiorismo](docs/PLAN_PRODUCTO_PROFESIONAL_ES.md) describe la evolución del editor, las entregas y sus criterios de aceptación.

> **Candidata de escritorio 1.3.0.** Consulta los [resultados medidos en Windows](docs/evidence/1.3.0/README.md) y las [instrucciones para reproducir los benchmarks](docs/BENCHMARKS_ES.md). La [verificación de la entrega 1.0](docs/VERIFICACION_ENTREGA_1_0_ES.md) conserva la evidencia histórica. Para trabajar con Codex: [navegación con Graphify](docs/REPO_NAVIGATION_ES.md) (`npm run context -- list`). El [nuevo plan de evolución](docs/EVOLUTION_PLAN_ES.md) cubre interfaz Windows/Flow/macOS, AR, estados, edificios y la extensión opcional de IA. El texto de versiones anteriores que sigue se conserva como histórico.

Editor local para importar escenas GLB/glTF, construir estancias conectadas, editar piezas y materiales, guardar recursos, preparar variantes y exportar presentaciones, imágenes y vídeo. Windows x64, versión 0.6.0. El alcance real y las pruebas están en [STATUS](docs/STATUS.md) y [QA_REPORT](docs/QA_REPORT.md).

La entrega 0.6 añade atajos configurables, navegación con botón derecho, ajustes de zoom/recorrido, locomoción XR seleccionable y licencias firmadas de 30 días por equipo. [Controles y límites](docs/CONTROLS_0_6_PLAN_ES.md) · [Generar y activar licencias](docs/LICENSES_ES.md).

## Abrir la aplicación

Abre `release/Atelier 3D.exe` con doble clic o utiliza `release/Atelier 3D_0.6.0_x64-setup.exe`. Necesita Windows con WebView2 y GPU compatible con WebGL 2. No necesita Node, npm, Rust ni terminal. El instalador NSIS no está firmado; instalación limpia pendiente de prueba.

En 0.5 puedes añadir estancias contiguas, conectarlas por puertas reales o combinarlas, editar ventanas, colocar luces y capturar puntos de cámara para un recorrido de vídeo. Abre `release/piso.atelierproj` desde **+ Nuevo proyecto → Abrir proyecto portable**. La [investigación y el plan de evolución](docs/COMPETITIVE_RESEARCH_ES.md) separan esta entrega de las funciones todavía pendientes; la [guía de intercambio](docs/INTEROPERABILITY_ES.md) distingue GLB de los formatos nativos no implementados.

Inicio separa **Proyectos** y **Plantillas**. En Proyectos puedes buscar, ordenar, crear con **+ Nuevo proyecto** y renombrar, duplicar o eliminar desde los tres puntos o el clic derecho. En Plantillas hay siete estancias amuebladas y el ejemplo **Salón Serena**, que se importa como GLB real. El catálogo incluye 56 modelos offline con autor, licencia y medidas. Puedes abrir `examples/salon-serena.atelierproj` desde **+ Nuevo proyecto → Abrir proyecto portable**.

La barra superior reúne **Edición**, **Estancia**, **Vistas** y **Vídeo** en grupos de herramientas. **Ambiente** y **Propuestas** están integrados en esa barra; solo se abre un menú a la vez. **Configuración** reúne tema, acento, escala de interfaz automática o 90–175%, cuadrícula y distribución. Los formularios de creación mantienen las acciones visibles y desplazan solo su contenido. Inicio incluye configuración y catálogos personales, separados de las colecciones de cada proyecto.

La investigación solicitada sobre ratón, touchpad, selección y manipulación está en [el plan de navegación](docs/NAVIGATION_PLAN_ES.md). Está implementado en 0.4.0: selección y navegación separadas, perfil touchpad, arrastre de muebles, planta ortográfica y clic en primera persona. El gestor centra la estancia o el mueble seleccionado; Configuración permite conservar el encuadre o aislar. En 0.4.1 las flechas actúan solo con el visor enfocado y se mueven de forma continua; Mayús gira y Alt desplaza la pieza según la vista. Soltar o cambiar de panel detiene el movimiento. La valoración con dispositivos físicos sigue pendiente.

La versión 0.3 añade catálogo offline, siete estancias amuebladas, superficies editables, comparación de dos piezas, primera persona, selección que atraviesa cerramientos desde fuera, límites de colocación y sustitución de muebles. El secuenciador tiene ocho recetas, 14 movimientos de cámara, cámara guardada y tres transiciones, con MP4 real e historial. Conserva selección múltiple, deshacer, cancelación y recuperación del visor. Los guardados se serializan y el documento y la miniatura conservan respaldos independientes.

Consulta [la guía en español](docs/USER_GUIDE_ES.md). Para MP4 se usa una instalación local de FFmpeg con libx264 y ffprobe; puedes elegirla en Exportar. No se distribuye FFmpeg dentro de este ejecutable. La secuencia PNG funciona sin encoder.

## Ejemplos entregados

- `release/piso.atelierproj`: cinco estancias conectadas, muebles, huecos, luces y recorrido editable de 0.5.
- `release/recorrido-piso.mp4`: 6 s, 30 FPS, 180 fotogramas, 1280×720, generado por el ejecutable.
- `release/publicacion/`: visor independiente de 0.6; servir por HTTP/HTTPS.
- Los siguientes archivos son ejemplos históricos conservados con su versión de prueba.

- `examples/salon.glb`: salón procedural con piezas separadas.
- `examples/salon-serena.atelierproj`: proyecto editable y recursos empaquetados.
- `release/estudio.atelierproj` y `release/secuencia-estancias.atelierproj`: ejemplos 0.4 con los modelos incluidos; el segundo conserva los planos del vídeo y sus transiciones.
- `examples/publicacion-0.4.1/`: configurador web estático independiente con muebles y créditos; `publicacion-demo-0.4.1/` conserva las variantes de la demo en el runtime actual.
- `examples/studio-render.png`: render, no captura de interfaz.
- `examples/studio-recorrido.mp4`: órbita real de 5 s, 30 FPS, 150 fotogramas.
- `examples/secuencia-estancias.mp4`: secuencia de dos estancias con fundido cruzado, 4 s/120 fotogramas.
- `examples/recorrido-1920x1080.mp4`, `recorrido-720x1280.mp4` y `recorrido-1080x1080.mp4`: perfiles adicionales probados.
- `examples/sofa-extraido.glb`: objeto exportado y validado.

Los perfiles adicionales de vídeo conservan sus pruebas históricas; no se presentan como regenerados en cada revisión. El ZIP de entrega reúne ejecutable, ejemplos actuales, licencias, guía y estado de pruebas.

Para enseñar la publicación sin hosting utiliza la previsualización local de **Exportar → Configurador web**. Los módulos del paquete web requieren un servidor HTTP: no se abre haciendo doble clic sobre `index.html`. Exportar no publica archivos en Internet.

**Recorrer → VR** diferencia problemas de contexto, permisos, API y sesión. **Abrir en navegador** abre la publicación en un navegador externo con URL local confiable; Atelier debe permanecer abierto. Para otro dispositivo se necesita alojamiento HTTPS accesible. El diagnóstico y la ruta externa están probados; la sesión física sigue pendiente. Consulta [VR y navegador](docs/USER_GUIDE_ES.md#vr-y-navegador).

## Desarrollo

Requisitos comprobados: Windows x64, Node 24.17.0, Rust 1.96.0, herramientas C++ de Visual Studio 2022 y WebView2. Versiones fijadas en los dos lockfiles. No usar `--force` para resolver dependencias.

```powershell
npm ci
npm run desktop
```

`npm run dev` abre únicamente el frontend de desarrollo, con almacenamiento del navegador. No sirve como prueba de persistencia nativa o de vídeo.

```powershell
npm run typecheck
npm run lint
npm test
npm run test:web
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml
cargo clippy --manifest-path apps/desktop/src-tauri/Cargo.toml --all-targets -- -D warnings
npm run desktop:build
```

La build genera `apps/desktop/src-tauri/target/release/atelier-3d.exe`. `npx tauri bundle --config apps/desktop/src-tauri/tauri.conf.json --bundles nsis` genera el instalador. `node scripts/package-release-0.6.mjs` exige los informes de QA de esta entrega antes de empaquetar. El visor se precompila y se incluye en la aplicación; al exportar no se ejecuta Vite ni se instala software.

## Código y procedencia

`apps/desktop` contiene interfaz y servicios nativos. `apps/viewer` es la entrada independiente. `packages/document`, `scene-core`, `viewer-runtime`, `export-core` y `ui` contienen los módulos compartidos.

`Selector Starly` se conserva intacto. Se han aprovechado su geometría procedural y sus cálculos de encuadre, y adaptado ideas de carga, extracción y presentación. No se redistribuye su biblioteca de modelos ajenos. Véanse [decisiones](docs/DECISIONS.md), [dependencias](docs/DEPENDENCIES.md), [licencias de contenido](docs/ASSET_LICENSES.md) y [avisos de terceros](docs/THIRD_PARTY_NOTICES.txt).
