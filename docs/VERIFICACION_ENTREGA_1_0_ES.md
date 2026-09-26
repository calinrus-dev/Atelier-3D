# Verificación de la entrega 1.0

Documento interno. No forma parte del instalador ni del ZIP de distribución. La auditoría `CIERRE_1_0_ES.md` conserva el diagnóstico inicial; este documento y `RELEASE_1_0_PROGRESS.json` recogen los cambios posteriores.

## Cambios respecto a la auditoría

- Publicación: resolución estricta por hash de GLB, HDR, audio y luz indirecta; escenarios completos. Corregida también la revisión del horneado después de normalizar el documento publicado. Prueba WebGL real con textura, HDR, audio, tres mallas horneadas y dos escenarios.
- Edición: filtro del árbol con contexto y selección; distribuciones del área de trabajo; referencias de planos con escala, posición, giro, opacidad y bloqueo; canales PBR importados y acabados por instancia.
- Arquitectura: modelo persistido de límites compartidos, caras y huecos, regenerado al validar y editar. Las habitaciones siguen siendo la fuente editable; no se presenta como un modelador BIM ni como lectura universal de formatos propietarios.
- Revisión espacial: mapa de volumen libre, componentes transitables y muestreo de aperturas. Es un análisis geométrico con tolerancias explícitas, no una certificación normativa.
- Presentación: mapa de suelos importados obtenido de triángulos reales; capítulos, descripciones y puntos navegables; restablecimiento de la propuesta del visitante.
- Rendimiento: perfiles de resolución y medición de tiempos CPU/GPU, percentiles y recursos. El tiempo GPU se muestra como no disponible si el controlador no lo permite; la memoria JavaScript no se denomina memoria GPU.
- Salidas: cola persistida y ordenable, copias congeladas, reanudación; historial con archivos ausentes, recuperación por copia y reutilización de ajustes. PDF vectorial A4/A3 a escala fija, hojas por planta y CSV de superficies/cantidades.
- Idiomas: español, inglés, francés, alemán, italiano, portugués, chino e hindi. Diccionarios locales, fuentes incluidas, PDF y guardado antes de cambiar idioma. Los términos principales se han revisado; no se atribuye a las traducciones automáticas una revisión profesional completa.
- Licencias: emisión firmada de treinta días para un equipo, guardado en `Llaves`, renovación y archivo; copia de autoridad cifrada, verificada antes de escribirse en `Llaves/Copias`. Se mantiene la autoridad anterior.
- La versión se obtiene de una sola referencia y se comprueba en Node, Cargo, Tauri y publicación. El visor incorporado se genera durante la compilación, sin versionar un segundo paquete binario en Git.

## Pruebas de esta entrega

- 155 pruebas TypeScript en 41 archivos; tipos y lint.
- 13 recorridos de navegador: recursos publicados reales, paneles a 1366×768 y escalas 100/125/150, siete idiomas adicionales, editor GLB, IFC/PDF, tutorial y operaciones del workspace. El ensayo IFC se repitió tras una recarga de Vite durante el desarrollo.
- Rust: 26 pruebas de aplicación y cuatro de emisor; dos pruebas históricas de paquetes antiguos siguen ignoradas y no se contabilizan como aprobadas. Clippy sin avisos.
- 109 GLB locales con hash y validador; licencias y créditos incluidos en la aplicación. La comprobación de producción excluye documentación interna, API de desarrollo, emisor y claves.
- Windows normal: candidata 1.0.0 instalada, licencia activa y dos proyectos originales conservados con sus hashes. Se han respaldado por separado los datos normales y los de la caché del entorno de desarrollo.
- Vídeo nativo del piso: cinco estancias, 297 nodos, recorrido en primera persona y tomas de dormitorio/cocina, cambio de luz y ambiente sonoro. Pausa al fotograma 6, cierre y reapertura del proceso, edición del proyecto y finalización desde la copia congelada. Dos trabajos secuenciales. MP4 H.264, 1920×1080, 24 FPS, 216 fotogramas, AAC; decodificación completa con FFmpeg externo de verificación. El producto utiliza su codificador Windows incluido.
- La máscara de paredes permanece estable dentro de la toma orbital muestreada. No se deduce de ello que cualquier escena importada esté libre de defectos geométricos.
- Generador instalado 1.0.0: firma Ed25519 comprobada con la clave pública del producto, duración exacta 2.592.000 s, vínculo al código del equipo, archivo automático, renovación, archivo y copia cifrada. La restauración en perfil vacío y el rechazo de contraseña/manipulación se verifican en Rust.

Las pruebas nativas se reproducen con `prepare-acceptance-fixture.mjs`, `acceptance-native.mjs` (prepare/resume/verify), `acceptance-photo-native.mjs` y `acceptance-issuer.mjs`. Usan un proyecto de verificación independiente. WebView2 perdió la sesión de automatización durante un render; se reconectó y verificó la salida final y la cola vacía. No se oculta esa incidencia del arnés como un ensayo continuo sin interrupciones.

## Límites conservados

Quedan condicionadas a acceso a dispositivos las pruebas físicas XR/AR y mando. Un contexto seguro no garantiza sesiones inmersivas en WebView2. No se afirma soporte nativo universal para SKP, proyectos Unity ni sus shaders; las rutas de intercambio pasan por formatos admitidos. Blender sí dispone de una prueba real de intercambio anterior, además del acceso desde la aplicación.

La exportación de vídeo se limita a 1920 px por lado y 180 s. Un reproductor Unity/Godot y vídeo 4K siguen siendo decisiones condicionadas del plan. La firma Authenticode está preparada, pero el instalador no está firmado porque no se dispone de certificado. Una segunda licencia necesita el código del segundo ordenador; no se distribuye la autoridad privada.

Las evidencias locales y los informes de CI se conservan fuera del paquete distribuible. Los hashes definitivos de instalador/ZIP y la apertura final desde el acceso directo se añaden al registro de entrega al completar el empaquetado.

Fuentes tipográficas: [Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc) y [Noto Sans Devanagari](https://github.com/google/fonts/tree/main/ofl/notosansdevanagari), SIL OFL. Para SC se fija el eje de peso a 400; en PDF se incrusta la fuente completa para evitar el fallo de remapeo de glifos del subconjunto CJK. Sus avisos legales se conservan en la aplicación.
