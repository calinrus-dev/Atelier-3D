# Estado real · 0.5.0 · 26/09/2026

## Entrega 0.6 · Controles y activación local

Implementado: ayuda con búsqueda y 21 atajos reasignables, detección de conflictos, restauración y persistencia; tooltips vinculados a los atajos elegidos. Las teclas continuas WASD/flechas y modificadores de transformación mantienen su función y no se reasignan.

Ratón: botón derecho arrastrado orbita; Mayús+derecho desplaza; clic derecho sin arrastre conserva el menú. Configuración permite elegir otro comportamiento, sensibilidad, velocidad e inversión del zoom, suavizado y zoom al cursor. Se mantienen rueda pulsada, Alt, Espacio, touchpad y foco exclusivo del visor. Primera persona añade velocidad configurable, entrada gradual y mirada con ambos botones. En navegador funciona captura continua del ratón con salida Esc. **WebView2 la rechaza con WrongDocumentError en este equipo**: el escritorio utiliza arrastre y no ofrece un botón de captura inoperante.

XR: teletransporte por arco con destino validado, movimiento continuo opcional, giro por pasos de 15/30/45° o continuo, alineación inicial con la vista y giro alrededor de la posición física del usuario. Suspender la sesión o perder el mando detiene la entrada. Se conserva la altura física; navegación en un nivel, sin escaleras ni locomoción física completa. Geometría y amortiguación tienen pruebas unitarias; **sesión con dispositivo y mandos físicos pendiente**, sin certificación universal.

Licencias: verificación Ed25519 en Rust, duración exacta de 30 días desde emisión y vínculo al código de instalación de Windows. Activación por archivo o texto; caducidad y equipo ajeno se rechazan. Generador separado, sin Node, con clave privada DPAPI fuera del repositorio y de la app distribuible. Registro local de fecha con tolerancia de cinco minutos; no es protección infalible frente a administradores, clonación de Windows o parcheo del binario. Sin servidor de activación/revocación. Firma de licencia y firma Authenticode del ejecutable son distintas: el ejecutable/instalador siguen sin Authenticode.

Pruebas y entrega: consultar el apartado 0.6 de QA_REPORT. La licencia del equipo principal está activada; la segunda se emite desde el gestor al recibir el código del otro equipo. El escritorio contiene accesos separados a la aplicación y al gestor privado. Guía: [LICENSES_ES.md](LICENSES_ES.md).

Los apartados siguientes son históricos; sus limitaciones se sustituyen solo cuando una entrega posterior lo indica explícitamente.


## Continuación 0.5 · Piso, luces y recorridos

- Repositorio registrado en Git local desde la base 0.4.1. No se ha publicado ni modificado Selector Starly. Inspector, marco de diálogos, paneles de piso/huecos/luces/recorrido y lógica espacial separados en módulos; App todavía concentra otras funciones.
- Añadir estancia contigua con dimensiones y lado, rechazar solapamientos, abrir una puerta común y combinar dos o más estancias desde el inspector/selección múltiple. Combinar conserva posición mundial de muebles, luminarias y referencias, retira la separación y admite perímetros en L. Deshacer, guardar y reabrir verificados en escritorio.
- Puertas/pasos y ventanas rectangulares son huecos geométricos. Ancho, alto, posición, antepecho, marco y vidrio se guardan. Editar/eliminar una puerta común actualiza ambas caras. La puerta es un paso abierto; no hay hoja animada.
- BVH indirecto por geometría para raycast y comprobación de triángulos; conserva índices. Broad phase seguida de OBB/BVH para objetos. Cápsula al caminar, pasos acotados, deslizamiento, búsqueda de entrada libre y soporte de suelo etiquetado. En escenas importadas sin suelo etiquetado no se aplica esa última restricción; no hay escaleras ni física general.
- Sol, orientación/elevación, temperatura, ambiente y reflejos; presets estudio/día/tarde/noche. Luces puntuales y focos en metros, lúmenes y kelvin, posición/dirección, alcance y activación. Editor, publicación y vídeo comparten esos datos. Exposición calibrada para evitar saturación al añadir luminarias a proyectos anteriores.
- Captura de puntos desde **Recorrer**, orden/eliminación, duración y envío al secuenciador. El borrador sobrevive a cambiar de selección o modo durante la sesión; se convierte en dato persistente al añadirlo al vídeo. Trayectoria lineal por tramos sin sobrepasar esquinas, orientación interpolada y rechazo de tramos que cruzan obstáculos. No calcula automáticamente una ruta entre habitaciones.
- Ejemplo de cinco estancias, 32 muebles, cinco luminarias y cinco conexiones. MP4 real de 6 s, 180 frames, H.264, 1280×720, 30 FPS; reproducción desde historial y visor independiente comprobadas.
- NSIS compilado, por usuario y en español; ejecutable y paquete portable. Instalador **sin firma**; instalación limpia pendiente. FFmpeg sigue siendo una dependencia externa elegible en la interfaz.
- Textos de interfaz centrados en acciones y parámetros, sin mensajes comerciales. La investigación queda en documentación, no en pantallas promocionales.

**Pendiente:** modelo canónico de muros compartidos, redistribución automática al redimensionar estancias conectadas, contorno libre, varios niveles, puertas animadas, iluminación global/lightmaps, espejos, IES y calibración fotométrica. Las celdas de una unión conservan su forma; ancho/fondo global no se editan como un rectángulo. Máximo 64 celdas por estancia, 32 luminarias y 2 luminarias con sombra además del sol; las luces sin sombra pueden atravesar cerramientos. No se certifica fotorrealismo equivalente a motores especializados.

La sesión WebXR existente recibe correcciones de reconstrucción de escena, suspensión y detección de capacidad. El diagnóstico distingue contexto seguro, API, permisos y disponibilidad de sesión, con **Volver a comprobar** y **Abrir en navegador** desde escritorio. La publicación se sirve en loopback y puede seguir abierta al volver al editor o consultar otros medios. La última vista externa se conserva hasta abrir otra externa o cerrar la aplicación. Una URL local no sirve para conectar otro equipo: ese flujo necesita HTTPS accesible y no está desplegado. Teletransporte, interfaz de mandos, diagnóstico específico de cada dispositivo y pruebas físicas siguen pendientes. Unity/SketchUp se documentan por intercambio GLB; no hay lector nativo SKP/.unity/IFC/FBX ni ensayo dentro de esas aplicaciones.

Planes: [consolidación](ANALYSIS_ACTION_PLAN_ES.md), [investigación y prioridades](COMPETITIVE_RESEARCH_ES.md), [piso y navegación](APARTMENT_VR_PLAN_ES.md). Evidencia: [QA_REPORT.md](QA_REPORT.md). Los apartados siguientes son históricos.

## Corrección 0.4.1 · Flechas y foco

- Se elimina el manejador global que permitía mover la cámara desde pestañas y otros controles. Los atajos de cámara pertenecen al visor enfocado; primera persona tiene su propio recorrido exclusivo.
- Flechas mantenidas: desplazamiento continuo por tiempo, sin depender de la repetición del sistema. Mayús+flechas gira en la dirección correspondiente; las diagonales no aceleran. Planta conserva su orientación.
- Soltar, Esc, cambiar de campo/panel, perder foco u ocultar la ventana cancela el movimiento y descarta repeticiones antiguas. Esto también detiene WASD en Recorrer.
- Alt+flechas mueve la pieza en la dirección de pantalla proyectada al suelo, manteniendo 10 cm/1 cm y las restricciones. Las flechas normales no transforman modelos.
- Al detenerse en Recorrer se publica inmediatamente la posición final, evitando guardar una muestra anterior al último paso.

La evidencia específica está en `keyboard-web-0.4.1-qa.json`, `keyboard-native-0.4.1-qa.json` y `publication-0.4.1-qa.json`. No se atribuyen nuevas pruebas físicas a esta corrección; los ejemplos de vídeo conservan su evidencia 0.4.

## Continuación 0.4 · Navegación, gestor e inspector

- El gestor centra la estancia o el mueble seleccionado. Configuración permite Centrar, Conservar o Aislar; la selección múltiple no reencuadra. El clic en el visor conserva la cámara y selecciona la raíz del mueble importado. El inspector muestra contexto, dimensiones y herramientas de la selección.
- Entrada arbitrada por gesto: clic selecciona, rueda pulsada/Alt+arrastre orbitan, Mayús+rueda pulsada/Espacio+arrastre desplazan, botón derecho abre menú sin confundir arrastres que regresan al inicio. Q selecciona; M/R/E editan. F centra.
- Perfil de ratón/touchpad explícito, sensibilidad, inversión de zoom y pasos de ajuste. Dos dedos desplazan en ambos ejes, pinch acerca al cursor; se normaliza la rueda y se utiliza una sola animación temporal interrumpible. Los gestos táctiles de publicación también se conservan.
- Arrastre directo de pieza sobre su apoyo; eje vertical y aro horizontal por defecto, XYZ opcional. Cancelación exacta y una operación por gesto. Límites con aviso durante el arrastre, contacto y deslizamiento en los ejes de la estancia. Colisión por cajas orientadas de cada malla; conserva huecos entre piezas separadas, sin pretender física de triángulos. La inserción avisa y rechaza posiciones inválidas antes de confirmar.
- Planta ortográfica real, persistencia de proyección/escala y PNG. Primera persona distingue clic/arrastre, permite variantes de mueble, conserva altura y restaura la cámara de edición al salir.
- Transformaciones, nombres, visibilidad y guardado actualizan la escena existente; ya no clonan/materializan todos sus recursos. Cambiar estructura o materiales sí reconstruye. 100 clics y edición sin reconstrucción comprobados.

Evidencia actual: informes `navigation-*-0.4-qa.json`, `*-robustness-0.4-qa.json`, `layout-*-0.4.0-qa.json`, `studio-web-0.4-qa.json`, `release-0.4-qa.json` y `cinema-native-0.4-qa.json`. Los apartados siguientes conservan el alcance e historial de las entregas anteriores.

Pendiente: valoración con ratón/touchpad/gafas físicos, inercia específica de drivers, medidas uniformes de hitboxes de gizmo, zoom mínimo/máximo adaptado automáticamente al contenido, perfiles interactivos prolongados y máquinas distintas. La prueba offscreen a 720p de 96/2.400 mallas mide coste de render en este equipo; no certifica 60 FPS del editor ni escenas de cualquier complejidad.

## Continuación 0.3.1 · Organización y formularios

- Proyectos y Plantillas separados; búsqueda, orden, nuevo proyecto y menú de tarjeta por tres puntos/clic derecho. Renombrar, duplicar y eliminar probados en web y mediante almacenamiento nativo. Eliminar archiva los archivos propios; no borra assets compartidos ni exportaciones. Restauración por interfaz pendiente.
- Barra con grupos de herramientas; Ambiente/Propuestas integrados arriba y sin su antigua franja sobre la escena. Menús excluyentes, cierre con Esc/clic fuera y pestañas navegables por teclado. Comparación en Vistas y secuenciador en Vídeo.
- Configuración unificada: tema, acento, escala de interfaz automática o 90–175%, sonidos y paneles. Persistencia de escala comprobada tras recargar. Formularios con cabecera y acciones fijas; el contenido central tiene scroll propio.
- Crear estancia y accesibilidad del botón de confirmación probados al 100/125/175% en 1036×563 CSS, tanto en navegador como en WebView2. El patrón compartido se aplica también a importación, biblioteca y opciones; no se afirma una matriz manual completa de todos los diálogos.
- Corregida una reconstrucción repetitiva de escena al mostrar Propuesta A. Probado cambio entre A y Actual. Al volver a Inicio se libera el documento del editor para que un guardado posterior no revierta un renombrado ni restaure un proyecto eliminado.

Evidencia: `layout-web-0.3.1-qa.json`, `layout-native-0.3.1-qa.json` y QA_REPORT. El motor de vídeo no cambia; los MP4 entregados mantienen sus pruebas identificadas como 0.3.

## Plan de navegación

[NAVIGATION_PLAN_ES.md](NAVIGATION_PLAN_ES.md) conserva el diagnóstico original, las referencias y los criterios. Los cambios de software se aplicaron en 0.4. Los límites de validación física y las diferencias respecto de las metas iniciales están identificados arriba.

## H0 · Probado en Windows

Ejecutable Tauri release compilado, almacenamiento nativo, SQLite, esquema versionado, GLB demo exportado y reimportado, runtime web incluido y FFmpeg detectado con una codificación real de prueba. Fuentes y lockfiles conservados.

## H1 · Recorrido inicial implementado y probado

- Crear, importar demo GLB, seleccionar por jerarquía, modificar posición/material, guardar y reabrir mediante IPC y archivos reales.
- glTF externo con textura Unicode, múltiples slots e instancias; Meshopt del Selector Starly con 361 mallas. Dependencias ausentes, extensión requerida no soportada y traversal rechazados.
- Recursos de la escena y biblioteca mínima con alcance todos/varios/uno; revisión independiente de instancias; búsqueda y favorito. Los alcances comparten un GLB físico en la prueba.
- Opciones de color/material, visibilidad y alternancia de modelos. Presentación con runtime compartido y publicación estática independiente. La alternativa invisible se conserva y los objetos privados se eliminan físicamente del GLB publicado.
- PNG real, proyecto portable y GLB de selección. Portabilidad y hashes comprobados en raíces de almacenamiento aisladas.
- Claro/oscuro/sistema, acento configurable y escala de texto; persistencia nativa de apariencia. Barra Vista/Biblioteca/Ayuda y atajos. Scroll por panel y reduced motion probados en la build nativa.

Límites: sin alineación/distribución completa. Catálogo y recursos guardados ofrecen previsualización al colocar; no se arrastran directamente desde el cajón. Las categorías/etiquetas no tienen todavía un gestor completo y falta «Usado en». No se anuncia importación CAD directa.

## H2 · Multimedia probada con límites declarados

- MP4 H.264 real: 5 s × 30 FPS = 150 frames. Resoluciones completadas: 1280×720, 1920×1080, 720×1280 y 1080×1080. FFprobe, decodificación y reproducción comprobadas.
- Secuencia PNG de 150 archivos y cancelación con limpieza nativa verificadas.
- Cola acotada a un frame, archivos parciales, validación final y sondeo real de libx264. Ausencia de encoder probada en Rust; fallback PNG probado en app. FFmpeg no se redistribuye.
- Extracción conserva matrices bajo padre rotado y escala no uniforme: error geométrico medido 0 en el fixture.
- A/B por alternancia y comparación de dos modelos en vistas independientes. Secuencia editable de planos con destinos, orden, inclusión, duración y tres entradas; 14 cámaras automáticas más cámara guardada y ocho recetas. MP4 nativo de dos estancias, 4 segundos/120 frames/30 FPS, decodificado por FFmpeg. Wrapper Framer generado; integración en Framer externo sin probar.

## Refinamiento solicitado durante la sesión

Implementados: barra superior, biblioteca recogida por defecto, árbol plegable, laterales ajustables, inspector contextual, controles fuera del lienzo, zoom proporcional para rueda/pinch, teclas +/− y navegación por flechas, planta ortográfica (0.4), menú de clic derecho, scroll horizontal de recursos, fondo de contraste automático y entorno de estudio offline. En 0.3 los acabados procedurales se amplían a doce.

Pruebas específicas y resultados de la build final: `examples/native-visual-qa.json`, `examples/native-navigation-qa.json` y `examples/materials-qa.json`. El archivo de navegación distingue eventos de wheel/pinch enviados a WebView2 de una prueba física del touchpad; esta última requiere comprobación por la persona que lo utiliza. No se da por certificada la compatibilidad con todos los drivers.

## H3/H4 · Parciales / pendientes

Estancias rectangulares con cuatro paredes y techo editables, más tabiques por dos puntos; sin huecos de puertas/ventanas, polígonos de habitación ni editor de planos completo. Faltan biblioteca portable, edición de audio/keyframes libres, WordPress/Shopify, optimización avanzada y reimportación asistida. Sin instalador firmado, prueba en máquina limpia o macOS/Linux. La recuperación ante reinicio físico del driver GPU y los proyectos de gran escala siguen sin validar.

No hay un bloqueo del recorrido local disponible en este equipo. Firma e integraciones externas no se presentan como realizadas. La app no está declarada libre de bugs ni toda la especificación terminada.

## Continuación 0.2 · Edición y robustez probadas

- Selección múltiple en árbol y escena con Ctrl/Mayús, centro compartido y transformaciones de conjunto. No se transforma dos veces a un hijo cuando también está seleccionado su padre. Matrices conservadas bajo padres distintos, rotados y con escala no uniforme.
- Arrastres nativos de mover, girar y escalar proporcionalmente; una operación de deshacer por gesto. Esc restaura las matrices exactas incluso si continúa el movimiento del puntero. Duplicación y eliminación conjuntas probadas. Navegar no borra la selección ni mueve las piezas.
- Recuperación del lienzo tras pérdida de contexto inducida mediante `WEBGL_lose_context` en WebView2: conserva una edición sin guardar, reconstruye el visor y permite guardar y reabrir. Esto no certifica reinicios físicos del driver ni una pérdida durante un vídeo completo.
- Guardados en cola; la miniatura se guarda por separado y no vuelve a escribir el documento. Cámara incluida en el autoguardado. Respaldos independientes `.json.bak` y `.png.bak`: corregida una colisión que permitía a la miniatura reemplazar el respaldo JSON. La corrección no recupera copias antiguas ya sobrescritas.
- Evidencia: `native-robustness-qa.json`, pruebas de edición y almacenamiento. Las acciones de conjunto adicionales (guardar recurso y GLB) están implementadas; su recorrido múltiple completo no tiene todavía una prueba nativa específica.

## Reutilización y pruebas base

`Selector Starly` permanece intacto: 26 tests y typecheck pasaron. Se reutilizaron geometría procedural y encuadre; las identidades, la persistencia y la publicación se adaptaron al contrato nativo. Detalle de aceptación y comandos: [QA_REPORT.md](QA_REPORT.md).

## Continuación 0.3 · Estancias, catálogo e inspector

- Izquierda: estancias y modelos con «+», doble clic/F2 para renombrar, duplicar/eliminar con deshacer y menú contextual. La arquitectura paramétrica y el grupo «Arquitectura» de la demo se excluyen del árbol visible, conservando íntegro el documento importado. Un GLB arbitrario no se clasifica semánticamente por arte de magia.
- Derecha: contexto de estancia, superficie, mueble, selección múltiple o recorrido. Medidas interiores, espesor, cuatro paredes y techo; acceso directo a los acabados. Muebles del catálogo se insertan como hijos de la estancia activa. Importación ofrece también ese destino explícito.
- Siete plantillas editables: salón, cocina, baño, dormitorio, comedor, vestíbulo y despacho. Todas creadas y renderizadas durante la generación de miniaturas. 56 modelos GLB con licencias documentadas y búsqueda/categorías; dos detallados y 54 esquemáticos. Los 56 pasan glTF Validator sin errores; los detallados acumulan 20 avisos de tangentes e imágenes registrados.
- Colocación de catálogo con previsualización, giro R, cancelación Esc y apoyo en suelo/superficie/pared/techo. Tabiques por dos puntos, Mayús para alinear. Doce materiales procedurales con escala y giro; UV métricas para cerramientos. Cambiar medidas de estancia conserva la escala de muebles; las piezas marcadas como ancladas al techo acompañan cambios de altura.
- Dimensiones de modelo editables con m/cm/mm, proporciones y marca manual de contraste de medidas. El catálogo diferencia dimensiones de referencia y dimensiones del archivo; ninguna se anuncia como certificación comercial.
- Escena, mueble aislado, vista superior y primera persona con WASD/flechas, arrastre para mirar, altura de ojos y colisión con deslizamiento por rayos a tres alturas. Esta colisión es aproximada, sin navegación física completa ni escaleras. WebXR comprueba capacidad e incorpora palanca izquierda para caminar y derecha para giros de 45° con zona muerta. No probado con gafas ni mandos físicos.
- Sonidos opcionales sintetizados para colocar/exportar/error/pasos, progreso de preparación y exportación, nueva marca vectorial e icono nativo. No se ha realizado una evaluación auditiva manual ni una certificación de accesibilidad.

Pruebas del recorrido 0.3: `examples/studio-web-qa.json`; prueba nativa y exportaciones se registran por separado en `examples/studio-native-qa.json`. Consultar QA_REPORT para la build exacta verificada. No se declara terminada toda la especificación H3/H4.

## Selección, catálogos y multimedia · ampliación 0.3

- Los clics ignoran objetos ocultos y cerramientos cuando la cámara está fuera. Desde dentro siguen permitiendo seleccionar superficies. La selección de catálogo asciende a la raíz del mueble, despliega sus ancestros en el árbol y mantiene el inspector contextual.
- Límites activados por defecto para estancias paramétricas: cajas de muebles dentro del volumen de estancia, rechazo de nuevos solapamientos, margen de contacto y excepción de alfombras finas. Gizmos conservan el último movimiento válido. Alt+flechas mueve 10 cm, con Mayús 1 cm; corchetes giran 15°, con Mayús 90°. Se pueden desactivar los límites. Son cajas conservadoras, no colisiones exactas ni una simulación física.
- Duplicación busca espacio cercano; sustitución conserva posición/giro y las dimensiones del nuevo modelo, con deshacer. Las opciones de la geometría sustituida se retiran. Catálogos personales persistidos fuera de proyectos y colecciones propias del documento: selección de piezas o catálogo completo, copia al proyecto y uso de recursos guardados. La portabilidad independiente de bibliotecas aún no está resuelta.
- Barra Edición/Estancia/Vistas/Vídeo; miniaturas con más contraste; color hexadecimal, muestras y recientes; comparación simultánea de dos piezas o estancias. Presentación con variantes flotantes al seleccionar una pieza que tenga opciones publicadas.
- Secuenciador limitado a 60 planos y 180 segundos de salida, con previsualización, reproducción, scrubbing, corte, fundido cruzado y fundido a oscuro. Exporta mediante el mismo evaluador de cámaras. Calidad FFmpeg borrador/equilibrada/alta. Los recorridos automáticos interiores requieren revisar posibles obstáculos: no calculan rutas libres.
- Historial nativo de nuevas exportaciones por proyecto/estancia/formato, reproducción MP4 y vista PNG, renombrado del registro, eliminación del archivo y copia para compartir. Los archivos anteriores permanecen en la carpeta; no se infiere su proyecto retroactivamente. Compartir significa guardar una copia local, sin publicación automática ni envío a terceros.
- `cinema-native-qa.json`: comparación, recetas, inclusión/orden, preview y MP4 real. `workspace-native-qa.json`: catálogos, atajos/límites, sustitución, copia con hueco libre e historial PNG con renombrado, vista y borrado real. La selección exterior/interior tiene pruebas de rayos; no se certifican todos los modelos importados.
