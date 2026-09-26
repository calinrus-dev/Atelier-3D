# Atelier 3D 0.9.5 · ejecución del masterplan

Versión de producto: 0.9.5. Base conservada: commit a91d883, Tauri/Rust, React/Three y documentos v1. Instrucción de firma: usuario no tiene certificado; preparar integración, no declarar Authenticode aplicado. Sin código privado de firma en la aplicación.

## Hitos y salida verificable

R1. Fiabilidad y distribución: historial acotado por memoria, recuperación explícita de copias nativas, guardar en background, separación de módulos de App, una instancia nativa y activación coherente. Generador con carpeta Llaves junto al ejecutable, listado/búsqueda/descarga, emisión atómica automática y conservación de autoridad. Instalador de producción sin documentos internos, avisos legales accesibles dentro de app, integración de firma configurable. Verificar instalación normal desde Explorer (evitar virtualización MSIX), acceso y licencia.

R2. Construcción y precisión: medición A-B, cortes X/Y/Z que afectan PNG y vídeo, alineación/imanes con umbral en metros y guía visual, propiedades comerciales de piezas y presupuesto PDF. Plano como referencia calibrada con trazado revisable; no afirmar interpretación automática universal. Probar persistencia, cancelación y undo de nuevas operaciones.

R3. Interacción y ambiente: comportamientos declarativos acotados (bisagra/deslizamiento/giro/interruptor), un evaluador temporal compartido por visor y vídeo, iluminación por hora, mejores materiales y sonido opcional con volúmenes. Movimiento accesible sin balanceo forzado; seguimiento físico XR no debe añadir head bob. Validar los tiempos de vídeo deterministas y no prometer física/óptica completa.

R4. Flujo: barra de actividad compacta, árbol/inspector desacoplados, paleta de acciones contextual accesible por teclado, drop de archivos con validación y recuperación, API de comandos explícita (sin shell ni eval), paquetes locales de recursos y metadatos/créditos. Internacionalización con cobertura comprobada por pantalla, sin etiquetas que anuncien traducciones ausentes.

R5. Intercambio y entrega: GLB/glTF conserva jerarquía y metadatos; lector IFC limitado con dependencias offline si se valida. FBX nativo no se improvisa: conservar intercambio glTF compatible con Unity/Unreal. AR/QR solo para una URL HTTPS real elegida; localhost no sirve al móvil. PDF de presupuesto con precios introducidos, unidades, subtotales y captura; no inventar precios ni afirmar normativas por un aviso de 80 cm.

## Decisiones sobre requisitos absolutos

- Se aprovechan undo/redo, autosave, BVH, propuestas, web autónoma y FFmpeg existentes. Se mejoran donde hay evidencia, no se reescriben por el nombre del patrón.
- El límite fijo de 26 MB no es criterio de calidad: se mide distribución real. Extensiones locales serán paquetes de datos validados, no ejecución arbitraria ni una tienda simulada.
- Paredes desde imagen: escala y trazado asistido con confirmación. Visión automática general, BIM autoral completo y física de booleanos arbitrarios quedan fuera; no hay datos/modelo que justifiquen prometerlo.
- Pasos mínimos son comprobaciones geométricas orientativas configurables, no certificación legal/accesibilidad.
- Espejos y transparencia deben presupuestar render; SSR universal, GI/volumetría y refracción físicamente exacta no se afirman por poner un material transparente.
- Desniveles/escaleras y techos complejos se separan de la topología actual para no romper pisos guardados. No se marcarán implementados por añadir campos sin geometría/colisión.
- Audio generado o con licencia verificable; no descargar música de licencia desconocida. Head bob opcional únicamente en pantalla, no en XR.
- Firma digital preparada; cero alertas de antivirus y protección total son promesas descartadas por no poder garantizarse.
- Documentación, planes, QA y fuentes permanecen en el repositorio. Producción contiene app/instalador y recursos necesarios; atribuciones de terceros siguen cumpliéndose dentro de la app.

## Estado de la entrega · 26/09/2026

La 0.9.5 está compilada e instalada en este equipo. No representa la implementación íntegra del masterplan. La evidencia detallada está en [QA_REPORT.md](QA_REPORT.md); [STATUS.md](STATUS.md) describe el producto actual. Las secciones siguientes separan las decisiones de alcance de las funciones pendientes.

- **R1, implementado y probado:** historial limitado a 80 estados y aproximadamente 64 MiB; guardado nativo serializado en background; checkpoints cada cinco minutos cuando hay cambios guardados, diez copias por proyecto y recuperación como proyecto nuevo; generador con emisión atómica, Llaves, búsqueda, descarga, preparación de renovación y archivado; actualización de la instalación conservando la licencia y la autoridad DPAPI. La restauración de una base SQLite corrupta sigue pendiente. La separación de App es parcial. Mica utiliza la API de Windows con fallback; no todos los controles son nativos.
- **R2, implementado y probado:** mediciones persistentes A-B, cortes XYZ compartidos por render, snapping de rejilla y proximidad a vértices/bordes, plano calibrado y trazado rectangular revisable, ficha comercial y presupuesto PDF con captura. Los avisos de anchura se aplican a huecos de puerta/paso, no a cualquier corredor entre muebles. Paredes oblicuas libres, niveles, escaleras y techos inclinados siguen pendientes; no se sustituyen por campos de formulario.
- **R3, implementado y probado en pantalla/render:** comportamientos de bisagra, deslizamiento, giro e interruptor; bucles y evaluador compartido por vídeo, iluminación artística por hora, un espejo planar, pasos según acabado, volumen y balanceo opcional en pantalla, ambiente sonoro sintetizado para MP4. La activación por mando XR tiene código integrado; falta ensayo físico. No hay óptica volumétrica, GI/SSR, pantallas de vídeo, reverb geométrica ni simulación acústica. Las puertas creadas como huecos no generan una hoja animada automáticamente.
- **R4, implementado y probado:** barra de actividad/Ctrl+B, árbol separado con + contextual de muebles y recursos, reubicación entre estancias, paleta Ctrl+K, 23 atajos reasignables y API de acciones limitada y explícita. Drop nativo de modelos conectado al importador; gesto real desde Explorador pendiente de ensayo. Paquetes de recursos .atelierpack con validación y roundtrip nativo. No hay drop universal de texturas/JSON, sandbox didáctico ni traducción completa a ocho idiomas. La interfaz continúa en español.
- **R5, implementado y probado:** IFC geométrico mediante worker/WASM offline, jerarquía y metadatos GLB, PDF multipágina con precios explícitos, QR de una dirección HTTPS introducida, galería PDF/MP4 y exportación H.264/AAC determinista. La publicación web autónoma y el secuenciador existentes se conservan. No hay lectura directa SKP/.unity/FBX, edición BIM completa, hosting automático ni experiencia AR móvil integrada. FFmpeg continúa como dependencia externa; la cola de frames es acotada y usa archivos temporales, no un pipe de imágenes.

El catálogo existente de 56 piezas y sus plantillas se conserva. Se incorporan metadatos y créditos verificables; no se ha realizado la expansión radical de decoración descrita en el masterplan. Los recursos importados por el usuario no reciben una licencia de redistribución inventada.

## Continuidad que sí tiene sentido

1. **Fiabilidad antes de ampliar formatos:** recuperación de índice SQLite, matriz de instalación limpia Windows 10/11 con WebView2 y FFmpeg ausentes, pruebas de UI de drop y file picker. Aceptación: conservar proyectos ante interrupción y ofrecer una acción recuperable ante cada dependencia ausente.
2. **Geometría estructural:** modelo canónico de muros/huecos compartidos y niveles, seguido de contornos no ortogonales y cubiertas. Aceptación: dimensiones, colisiones, unión/deshacer, guardado y recorrido coherentes; ningún tabique invisible bloquea una puerta ni se pierde mobiliario al combinar.
3. **Recorrido inmersivo:** prueba física con un runtime OpenXR y un navegador/dispositivo compatible, ajuste de locomoción y selección, interfaz espacial para variantes y edición acotada. Aceptación: entrada, pausa, pérdida de seguimiento y salida sin deriva ni movimiento no solicitado. No se promete compatibilidad con todas las gafas o todos los Windows.
4. **Localización completa:** extraer textos y formatos, traducir las ocho lenguas, añadir fuentes y revisar diálogos/teclado/overflow por idioma. Aceptación: ninguna pantalla anuncia un idioma con controles todavía sin traducir.
5. **Render e intercambio:** presupuestos de GPU, iluminación precalculada y materiales por perfiles; formatos adicionales mediante conversores mantenidos con licencias claras. Aceptación: escenas de referencia con medidas/jerarquía, diferencias de render medidas y límites visibles. El QR solo podrá llamarse puente AR cuando exista una publicación accesible y una sesión AR probada.

Se descartan las garantías absolutas de cero alertas de antivirus, protección total, óptica perfecta y soporte universal. El tamaño se informa medido: instalador y ZIP público de aproximadamente 18,1 MiB, sin FFmpeg. Estas decisiones no convierten las funciones pendientes en terminadas.

## Referencias técnicas

- https://v2.tauri.app/distribute/windows-installer/
- https://v2.tauri.app/distribute/sign/windows/
- https://v2.tauri.app/reference/config/
- https://threejs.org/docs/pages/WebGLRenderer.html
- https://threejs.org/docs/pages/Reflector.html
- https://thatopen.github.io/engine_web-ifc/docs/
