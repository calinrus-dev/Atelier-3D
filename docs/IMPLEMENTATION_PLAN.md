# Plan de implementación — Atelier 3D

## Continuación 0.3 solicitada

Ampliar la aplicación existente: catálogo offline con autores/licencias y medidas visibles; plantillas amuebladas para salón, cocina, baño, dormitorio, comedor y vestíbulo; arquitectura editable con medidas interiores y techo; materiales de suelo/pared; colocación visual y calibración de dimensiones; modos escena/producto/planta/recorrido y acceso WebXR condicionado al dispositivo. Retirar eslóganes, compactar paneles y añadir estados de carga y sonidos opcionales. Probar persistencia y exportación con los recursos nuevos; no certificar gafas físicas sin hardware.

Leídos íntegramente 01 y 02 el 25/09/2026. Inspección: carpeta sin código, sin Git ni assets, solo los documentos del encargo. No hay aplicación que migrar.

1. **H0**: fijar dependencias compatibles; Tauri Windows/WebGL2; contrato versionado; GLB procedural propio importado por GLTFLoader; almacenamiento nativo; compilar y abrir el ejecutable.
2. **H1**: proyecto/reapertura; árbol real; biblioteca SQLite con tres alcances; transformaciones y materiales por instancia; opciones declarativas; presentación compartida; publicación precompilada y PNG. Salida: recorrido probado con archivos reales y publicación independiente.
3. **H2**: extracción GLB con matrices; A/B; wrapper Framer; render determinista orbital, PNG secuencial, FFmpeg nativo y cancelación. Salida: clip de 5 s a 30 FPS inspeccionado, 150 fotogramas.
4. **H3/H4**: ampliaciones posteriores; no serán declaradas terminadas por disponer de contratos.

Evidencia: typecheck, lint, Vitest, Rust, Playwright web y prueba del ejecutable con su IPC real. Registrar límites por escenario en QA_REPORT.md y STATUS.md. Se prioriza cerrar el recorrido antes de ampliar herramientas.

## Ejecución y refinamiento

Selector Starly se aportó después de la primera inspección: se preservó, probó y reutilizó lo aplicable. H0 pasó, H1 tiene recorrido nativo y web probado, y H2 genera MP4/PNG reales. Los criterios detallados están en STATUS y QA_REPORT; no se cierra toda la especificación.

Durante la sesión se incorporaron las correcciones pedidas: tema/acento nativos, barra Vista/Biblioteca/Ayuda, scroll contenido, mayor lienzo, inspector contextual, árbol plegable, separadores, cámara con touchpad/teclado y planta, menú contextual, contraste automático, iluminación offline y texturas con exportación. Se verifican contra el ejecutable recompilado y el paquete independiente.

Continuación 0.2: selección múltiple y gizmo consolidado con arrastres nativos de mover/girar/escalar, cancelación con Escape y deshacer exacto; recuperación del visor con una pérdida de contexto inducida; cola de guardado y respaldos independientes de documento/miniatura. Evidencia en `native-robustness-qa.json` y pruebas unitarias de matrices y almacenamiento.

En 0.3 se implementaron colocación asistida y habitación paramétrica, además de catálogos personales/proyecto, sustitución, límites aproximados, comparación doble, secuenciador multicámara e historial de exportaciones. Las pruebas concretas se registran en STATUS y QA_REPORT. Próximos bloques: huecos, gestión «Usado en», bibliotecas portables y edición audiovisual avanzada. Máquina limpia, reinicio físico del driver GPU e integraciones externas permanecen pendientes, con sus propios criterios de aceptación.
