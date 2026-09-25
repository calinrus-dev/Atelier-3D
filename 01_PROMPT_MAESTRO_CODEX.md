# ATELIER 3D · Prompt maestro de construcción

**Destino:** Codex o un agente de programación con acceso al repositorio y terminal.  
**Documento complementario obligatorio:** `02_ESPECIFICACION_ATELIER_3D.md`.  
**Fecha de investigación:** 25 de septiembre de 2026.  
**Nombre provisional del producto:** Atelier 3D. El nombre debe ser configurable; no presupongas dominio, marca registrada ni identidad comercial definitiva.

---

## 1. Encargo y resultado que debes construir

Actúa como responsable técnico y de producto de una aplicación de escritorio de autoría 3D para interiorismo y presentación de productos. Implementa el software, no te limites a proponer cómo hacerlo.

La usuaria trabaja con escenas que prepara en SketchUp u otras herramientas 3D. Debe poder importar una habitación completa, verla correctamente, convertir sus elementos identificables en recursos reutilizables, organizarlos en bibliotecas y editar espacios, materiales y variantes sin programar. También debe crear habitaciones sencillas, colocar muebles visualmente, presentar diseños y exportar configuradores web, imágenes y vídeos cinematográficos.

La aplicación es **local y de escritorio**. No es una landing, una tienda, un dashboard de estadísticas, un servicio en la nube ni una simple web envuelta en una ventana que pierde sus datos al cerrarse. React puede formar parte de la interfaz interna, pero la usuaria debe recibir una aplicación ejecutable con archivos, proyectos y exportaciones reales.

El producto debe transmitir profesionalidad mediante interacción precisa, claridad visual, estabilidad de los datos y calidad de las exportaciones. No mediante añadir controles decorativos que no hacen nada.

### Flujo principal obligatorio

1. Abrir la aplicación y crear un proyecto desde una tarjeta «+».
2. Importar un GLB con una habitación amueblada.
3. Conservar su disposición, jerarquía, escala, materiales y referencias compatibles.
4. Ver su contenido en el árbol y en «Recursos de esta escena».
5. Confirmar qué grupos representan modelos reutilizables y guardarlos en una biblioteca.
6. Seleccionar un mueble, moverlo, rotarlo, ajustar dimensiones con las limitaciones explicadas y cambiar materiales.
7. Crear opciones para el cliente: colores, acabados, modelos o visibilidad.
8. Guardar, cerrar y reabrir sin perder información.
9. Entrar en presentación y utilizar el mismo configurador que se publicará.
10. Exportar un paquete web estático, una imagen y un recorrido de cámara reproducible.

## 2. Lee primero, conserva lo que exista y trabaja por entregas

Lee ambos documentos completos antes de modificar la arquitectura. Este archivo gobierna la ejecución; el segundo define comportamiento, contratos, diseño, exportación y aceptación.

Inspecciona el repositorio actual, sus instrucciones, dependencias, assets y pruebas. Si ya existe un configurador React funcional, aprovecha su runtime y sus piezas comprobadas. No borres el trabajo existente, no resetees cambios del usuario ni rehagas todo para imponer una estructura diferente sin necesidad. Registra lo reutilizado y las migraciones necesarias.

Antes de desarrollar, crea:

- `docs/IMPLEMENTATION_PLAN.md`, con hitos y criterios de salida.
- `docs/DECISIONS.md`, con decisiones y limitaciones verificadas.
- `docs/DEPENDENCIES.md`, con versiones exactas, compatibilidad y licencias.
- `docs/STATUS.md`, con estado real por función: no iniciada, implementada, probada o bloqueada.

No pases la sesión entera escribiendo planificación. Haz una inspección breve, decide una arquitectura y construye inmediatamente un recorrido funcional completo. Actualiza esos documentos mientras avanzas.

Si se agota la sesión, conserva un punto ejecutable, pruebas y una siguiente tarea concreta. No dejes una migración que rompa el proyecto sin señalarlo. No declares implementada una función por tener un botón, un tipo o un archivo vacío.

## 3. Stack y decisiones que debes respetar

Usa como base:

- **Tauri 2 + Rust estable** para aplicación nativa, archivos, proyectos, trabajos y exportación.
- **Vite 8 + React 19 + TypeScript estricto**, con versiones de parche compatibles verificadas en el entorno. La investigación y sus fuentes están en el segundo documento.
- **Three.js + React Three Fiber + Drei** para visualización e interacción 3D. Verifica las dependencias entre versiones; React 19 requiere una versión compatible de Fiber.
- **WebGL 2 como línea base**. WebGPU será una capacidad opcional posterior, no un requisito que deje sin funcionar la demo.
- **Zustand**, separando documento persistente, sesión del editor y recursos GPU.
- **SQLite local**, accesible desde servicios Rust, para índice de bibliotecas y metadatos. Los modelos y texturas son archivos, no grandes blobs dentro de la base de datos.
- **glTF Transform** donde aporte lectura, análisis, extracción y optimización real, respetando qué partes funcionan en navegador y cuáles requieren herramientas nativas.
- **FFmpeg nativo** para vídeo mediante un proceso controlado, con encoder disponible comprobado y distribución documentada.
- Componentes accesibles de **Radix**, iconos lineales y diseño propio con variables CSS. Usa dependencias de UI solo si reducen trabajo y están justificadas.
- **Vitest + pruebas Rust + Playwright para el runtime web**; pruebas de escritorio con una ruta compatible de WebdriverIO/Tauri y comprobaciones manuales del ejecutable.

No instales versiones «latest» sin comprobar compatibilidad. Fija versiones y conserva lockfiles. No uses `--force` ni ignores peer dependencies para ocultar problemas. Si la última combinación falla, elige una estable compatible y documenta la razón.

**La usuaria final no debe necesitar Node.js, npm, Rust, Python ni una terminal para usar el editor o exportar a web.** El runtime de publicación se precompila al construir la aplicación y se incluye entre sus recursos. La exportación ensambla archivos, no ejecuta un nuevo proyecto Vite en el ordenador de la usuaria.

No cambies a Electron, Godot, Bevy, un renderer nativo o una arquitectura de servidor por preferencia personal. Solo cambia una decisión fundamental ante un bloqueo reproducible y documentado. Tauri no elimina los límites de GPU, memoria o WebView: mide y aplica perfiles de calidad.

## 4. Arquitectura mínima y reutilización

Organiza el código con límites claros, sin crear decenas de paquetes vacíos:

```text
apps/
  desktop/                  # Tauri, interfaz y adaptadores del sistema
  viewer/                   # entrada web de publicación y prueba independiente
packages/
  document/                 # esquemas, validación, migraciones y comandos
  scene-core/               # resolución de escena, materiales y transformaciones
  viewer-runtime/           # cámara, interacción y configurador publicable
  export-core/              # selección, dependencias, manifiestos y adaptadores
  ui/                       # tokens y componentes realmente compartidos
apps/desktop/src-tauri/
  src/                      # archivos, índice, tareas, preview y vídeo
```

Puedes mantener módulos internos hasta que exista una necesidad real de extraerlos. Respeta las fronteras aunque la estructura física sea más pequeña.

El runtime publicado **no importa Tauri, SQLite, el editor, paneles de desarrollo ni acceso al disco**. El editor, la presentación y la publicación usan el mismo núcleo de interpretación. Comparten el código, no necesariamente la misma instancia mutable de escena.

Guarda documentos serializables y referencias estables. No serialices objetos Three.js como formato principal del proyecto. No uses los nombres visibles de los meshes como identificadores únicos.

## 5. Experiencia y diseño que debes ejecutar

Diseña una herramienta editorial de interiorismo, no una consola técnica.

### Inicio

Tarjeta «Nuevo proyecto», proyectos recientes con miniaturas reales, acceso a bibliotecas y a plantillas. Sin gráficas de métricas inventadas. Primer inicio con un proyecto demo opcional, sin cuenta y sin conexión obligatoria.

### Editor

Barra superior compacta; navegación contextual a la izquierda; viewport grande en el centro; inspector contextual a la derecha; biblioteca inferior plegable y timeline solo al editar vídeo. Paneles redimensionables y distribución persistente. Modo de concentración para ocultarlos.

La selección y las herramientas deben ser comprensibles: mover, girar, dimensiones, material, variantes. Manipulación visual primero, valores exactos como alternativa. Deshacer/rehacer, atajos, selección múltiple, centrar vista, aislar objeto y restablecer cámara.

### Apariencia

Claro, oscuro y seguir sistema. Tipografía legible, superficies sobrias, un único acento configurable, jerarquía clara y sombras discretas. No neones, enormes degradados, glassmorphism invasivo ni iconos sustituidos por emojis.

No reduzcas el contraste o el tamaño del texto para que parezca «premium». Añade escala de interfaz, foco visible, tooltips, teclado y reduced motion. El diseño exacto está en la especificación.

### Presentación y web

El visor es protagonista. Opciones claras, swatches con nombres, presets y selección directa de objetos. En móvil, controles cómodos y visor visible; nunca un inspector de escritorio encogido.

## 6. Importación y bibliotecas: condiciones esenciales

Ofrece tres rutas de importación:

1. Importar como escena conservando todo.
2. Importar a biblioteca como escena reutilizable y modelos seleccionados.
3. Importar como escena y registrar sus recursos en una biblioteca a la vez.

Una biblioteca puede estar disponible para todos los proyectos, para varios proyectos elegidos o para uno solo. Las escenas base también son recursos reutilizables. Categorías, subcategorías, etiquetas, búsqueda, favoritos, miniaturas y acción «Usado en».

No dupliques todos los archivos por cada proyecto. Usa recursos con revisiones inmutables y referencias. La edición de una instancia no modifica otras instancias ni la biblioteca por accidente. Empaquetar un proyecto sí debe incorporar las dependencias necesarias para hacerlo portable.

**No prometas reconocer semánticamente un sofá a partir de cualquier malla.** Analiza la jerarquía real, propone agrupaciones por componentes y deja confirmarlas. Una malla con varios materiales puede permitir cambios por material sin ser varios muebles. Una malla fusionada sin separación no se convierte automáticamente en una biblioteca de muebles.

Extraer objetos no debe moverlos de sitio, alterar su escala ni perder texturas. Conserva matrices, pivotes y relaciones; prueba los casos con padres transformados. No confundas extraer con aplanar destructivamente.

No anuncies importación directa de SKP, DWG, RVT, MAX o BLEND sin un conversor real integrado y probado. La ruta inicial es GLB/glTF 2.0; explica cómo exportarlo desde la herramienta de origen.

## 7. Edición: alcance deliberado

Implementa selección, grupos, instancias, posición, rotación, escala, dimensiones, materiales, visibilidad, duplicado, alineación, apoyado en suelo y variantes.

Añade creación de habitaciones paramétricas simples con ancho, fondo, altura y espesor, planos de suelo y techo, y herramientas visuales. Extiende posteriormente a puertas y ventanas con huecos robustos. Una habitación importada no se vuelve paramétrica por cargarla.

Cambiar la escala de un GLB no equivale a rediseñar un mueble. Bloquea proporciones por defecto y explica la deformación al activar escala no uniforme. Los tamaños comerciales pueden usar modelos distintos. No incorpores escultura, edición de vértices, un CAD general, BIM, físicas completas o un sistema de nodos.

## 8. Exportación: funcionalidad central, no último detalle

Debes distinguir claramente:

- Proyecto editable portable.
- Biblioteca portable.
- Modelo/selección/escena GLB.
- Configurador o visor web estático.
- Integración para Framer, WordPress, Shopify, React/MDX y HTML.
- Imagen renderizada.
- Vídeo de recorrido.

Una exportación web debe llevar solo contenido publicado y sus dependencias, incluidas todas las variantes publicadas. No copies la biblioteca entera ni datos internos de clientes. Los originales privados no deben filtrarse dentro de un GLB que contiene otros objetos ocultos.

Genera primero una publicación estática válida y luego adaptadores finos. Framer recibe un wrapper React compatible con su entorno que incrusta la publicación. WordPress puede recibir un plugin/shortcode pequeño. Shopify puede recibir una sección Liquid; una Theme App Extension completa es otro modo de despliegue, no un ZIP universal.

**Exportar no es publicar.** Sin hosting la usuaria puede trabajar y presentar localmente. Para acceder desde una web pública debe alojarse el paquete en una URL accesible. No fabriques enlaces públicos, no subas archivos ni crees cuentas sin autorización. Una URL localhost no es un enlace compartible por Internet.

La aplicación debe previsualizar la exportación real antes de entregarla. No simules la exportación mostrando el viewport del editor.

## 9. Vídeo: implementación exigida

Incluye un primer recorrido orbital funcional y después una timeline sencilla con keyframes de cámara. Permite duración, resolución, relación de aspecto, FPS, encuadre y calidad.

La ruta robusta es:

```text
documento congelado + configuración elegida
→ evaluar cámara en t = i / FPS
→ renderizar el fotograma a resolución de salida
→ enviar fotograma con cola acotada
→ FFmpeg / secuencia de imágenes
→ verificar archivo terminado
```

No uses una grabación de pantalla como exportación cinematográfica principal. No dependas de que el viewport mantenga 60 FPS. No acumules miles de imágenes o cadenas base64 en memoria.

Detecta FFmpeg y sus encoders; integra el binario cuando la distribución esté preparada o permite seleccionarlo de forma explícita. Sin encoder disponible, ofrece secuencia PNG y explica la ausencia de MP4. Eso es un fallback, no una prueba de que la exportación MP4 esté terminada.

Progreso real por fotogramas, cancelar, limpieza temporal, tratamiento de errores, comprobación de espacio libre y archivo final validado. No llames MP4 a un WebM renombrado. Una resolución seleccionable no cuenta como soportada hasta completar una exportación de prueba.

## 10. Orden de construcción y primera entrega

El alcance completo no debe convertirse en una única operación sin puntos verificables. Construye en este orden y conserva una versión utilizable al cerrar cada hito.

### H0 · Base comprobada

Inspección, versiones, arranque Tauri, viewport, acceso a archivos autorizado, build inicial, esquema y fixtures. Crear un GLB demo y volver a importarlo mediante la ruta real.

### H1 · Primera entrega demostrable

Inicio y proyecto; importar habitación; jerarquía y recursos; biblioteca con relación a proyectos; mover/rotar/escalar; materiales; guardar/reabrir; configurador con opciones; presentación; exportación estática y PNG. Probarlo en la aplicación y en el paquete publicado independiente.

No esperes a tener todos los adaptadores para probar una exportación. El recorrido de extremo a extremo es prioritario.

### H2 · Primera entrega multimedia

Recorrido orbital con duración configurable, muestreo fijo, salida PNG secuencial y MP4 con encoder comprobado; exportación de objeto GLB; wrapper Framer; comparación A/B básica. Genera un clip corto real, no solo un botón de exportación.

### H3 · Editor ampliado

Plantillas de estancias, dimensiones visuales, colocación asistida, aberturas simples, bibliotecas más completas, timeline de varios planos, exportaciones de WordPress y Shopify, optimización no destructiva y empaquetado portable de bibliotecas.

### H4 · Consolidación

Pruebas del instalador, pérdida/recuperación de contexto, proyectos pesados, integraciones reales cuando haya acceso a plataformas, accesibilidad, documentación y calidad visual final.

La primera entrega se prioriza para poder enseñarla cuanto antes; no inventes una promesa horaria. No marques H3/H4 como terminados para aparentar que una suite completa quedó validada en una sesión.

## 11. Calidad, seguridad y autonomía

- Ejecuta TypeScript, lint, pruebas, build y las pruebas nativas disponibles.
- Mantén ejemplos reproducibles y resultados reales en `docs/QA_REPORT.md`.
- Una captura de una web no demuestra que el ejecutable Tauri funcione.
- Una prueba con IPC simulado no demuestra que se guardan archivos reales.
- Un build correcto no demuestra que el vídeo, los materiales o las integraciones funcionan.
- No afirmes «sin bugs». Informa pruebas pasadas, escenarios no probados y limitaciones.
- No ocultes excepciones, no suprimas validadores ni cambies pruebas para maquillar fallos.
- El código importado en proyectos no se ejecuta. Los datos se validan y las rutas se restringen.
- No expongas comandos de shell genéricos, acceso completo al disco ni SQL arbitrario al frontend.
- No descargues modelos con licencias desconocidas ni ejecutes instaladores de fuentes no verificadas.
- No incrustes claves, credenciales o datos personales en demos, repositorios o exportaciones.
- No publiques, borres originales, compres servicios ni conectes cuentas por tu cuenta.

Toma decisiones pequeñas sin interrumpir continuamente. Pregunta únicamente ante un bloqueo que no pueda resolverse inspeccionando el proyecto o mediante un valor predeterminado reversible.

## 12. Entregables finales del agente

Entrega el código, los ejemplos y, cuando el entorno lo permita, el ejecutable o instalador del sistema realmente compilado. La usuaria no debe recibir instrucciones para compilar como sustituto de un binario que afirmas haber generado.

Incluye:

1. `README.md`: desarrollo, build y uso para usuarios finales claramente separados.
2. `docs/USER_GUIDE_ES.md`: importar, organizar, editar, presentar y exportar.
3. `docs/QA_REPORT.md`: prueba, sistema, resultado y evidencia.
4. `docs/STATUS.md`: capacidades reales y pendientes, sin ambigüedad.
5. `docs/ASSET_LICENSES.md` y avisos de terceros.
6. Proyecto demo, GLB demo importable, publicación web de ejemplo, PNG y clip de prueba cuando esté disponible el encoder.
7. Instrucciones de Framer/WordPress/Shopify acordes con lo implementado.
8. Rutas exactas de los artefactos existentes y comandos de desarrollo comprobados.

Tu resumen final debe ser breve y distinguir: **construido**, **probado**, **no probado**, **bloqueado**. No presentes planes como software terminado.

Comienza leyendo `02_ESPECIFICACION_ATELIER_3D.md`, inspecciona el repositorio y ejecuta H0. Continúa con H1 y H2 antes de ampliar herramientas secundarias.
