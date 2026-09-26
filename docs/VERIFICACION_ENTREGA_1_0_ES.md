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

- 156 pruebas TypeScript en 41 archivos; tipos y lint.
- 15 recorridos de navegador pasados en una ejecución completa: recursos publicados reales, foto progresiva/cancelación, mando simulado sin foco en el canvas, paneles a 1366×768 y escalas 100/125/150, siete idiomas adicionales, editor GLB, IFC/PDF, tutorial y operaciones del workspace.
- Rust: 26 pruebas de aplicación y cuatro de emisor; dos pruebas históricas de paquetes antiguos siguen ignoradas y no se contabilizan como aprobadas. Clippy sin avisos.
- 109 GLB locales con hash y validador; licencias y créditos incluidos en la aplicación. La comprobación de producción excluye documentación interna, API de desarrollo, emisor y claves.
- Windows normal: candidata 1.0.0 instalada, licencia activa y dos proyectos originales conservados con sus hashes. Se han respaldado por separado los datos normales y los de la caché del entorno de desarrollo.
- Vídeo nativo del piso: cinco estancias, 297 nodos, recorrido en primera persona y tomas de dormitorio/cocina, cambio de luz y ambiente sonoro. Pausa al fotograma 6, cierre y reapertura del proceso, edición del proyecto y finalización desde la copia congelada. Dos trabajos secuenciales. MP4 H.264, 1920×1080, 24 FPS, 216 fotogramas, AAC; decodificación completa con FFmpeg externo de verificación. El producto utiliza su codificador Windows incluido.
- La máscara de paredes permanece estable dentro de la toma orbital muestreada. No se deduce de ello que cualquier escena importada esté libre de defectos geométricos.
- Generador instalado 1.0.0: firma Ed25519 comprobada con la clave pública del producto, duración exacta 2.592.000 s, vínculo al código del equipo, archivo automático, renovación, archivo y copia cifrada. La restauración en perfil vacío y el rechazo de contraseña/manipulación se verifican en Rust.

Las pruebas nativas se reproducen con `prepare-acceptance-fixture.mjs`, `acceptance-native.mjs` (prepare/resume/verify), `acceptance-photo-native.mjs` y `acceptance-issuer.mjs`. Usan un proyecto de verificación independiente. WebView2 perdió la sesión de automatización durante un render; se reconectó y verificó la salida final y la cola vacía. No se oculta esa incidencia del arnés como un ensayo continuo sin interrupciones.

## Correcciones de la última prueba

- La captura HD produjo un PNG nativo de 1920×1080 y refinó de 109 a 217 muestras. La cancelación posterior descubrió una doble llamada no idempotente a `WorkerBase.dispose`; se corrigió y se añadió una regresión WebGL real. El ensayo con el binario final se registra por separado.
- El mando ya no depende de que el canvas conserve el foco. El recorrido activo acepta mando desde su barra, lo pausa para campos/diálogos y exige posición neutra al volver. La regresión usa la API Gamepad simulada, no hardware físico.
- Se eliminó el solapamiento entre largueros y travesaños de los marcos. La prueba geométrica comprueba las cuatro esquinas y el vidrio centrado dentro del muro.
- La ventana Windows usa composición opaca y fondo coordinado con el tema. El tema guardado se aplica antes de React/activación. Se retiran los efectos Mica del WebView; el desenfoque interno permanece en los paneles. Esto reduce la ruta de composición que podía producir destellos, sin atribuirle todos los fallos gráficos posibles.
- CI de `f912ace` detectó un timeout al primer clic tras compilar shaders por software; se amplía ese margen de prueba a 60 s sin omitir aserciones. La ejecución local completa posterior pasa. El estado remoto final queda en el registro de entrega.

## Límites conservados

Quedan condicionadas a acceso a dispositivos las pruebas físicas XR/AR y mando. Un contexto seguro no garantiza sesiones inmersivas en WebView2. No se afirma soporte nativo universal para SKP, proyectos Unity ni sus shaders; las rutas de intercambio pasan por formatos admitidos. Blender sí dispone de una prueba real de intercambio anterior, además del acceso desde la aplicación.

La exportación de vídeo se limita a 1920 px por lado y 180 s. Un reproductor Unity/Godot y vídeo 4K siguen siendo decisiones condicionadas del plan. La firma Authenticode está preparada, pero el instalador no está firmado porque no se dispone de certificado. Una segunda licencia necesita el código del segundo ordenador; no se distribuye la autoridad privada.

Las evidencias locales y los informes de CI se conservan fuera del paquete distribuible. El ZIP del escritorio contiene únicamente `Atelier 3D_1.0.0_x64-setup.exe` (92.595.320 bytes de ZIP). Se preservaron la activación y los tres proyectos del usuario; se archivó solo el fixture de QA y sus diez salidas.

Código de aplicación compilado: `29415fbff1ac766aae1479641128fb38fac43203`. El commit siguiente solo modifica la sincronización de una prueba de mando en CI.

- ZIP SHA-256: `989f0d68188de5114c92aff27b3829637158a2c536a37316541bdf22799a6b65`.
- Instalador SHA-256: `c75fdda806b0b74e05ec78a82bbc61e5cba3c66753c516a332f73682f1300ef8`.
- EXE instalado SHA-256: `44410e7e41781572287ece8f18abd2e77d607844dd00e7b2f3dbd9ca1ac45a3c`.

La diferencia entre el EXE de Cargo y el instalado son exactamente tres bytes del marcador oficial de Tauri (`__TAURI_BUNDLE_TYPE_VAR_UNK` → `NSS`). La comparación normalizada del binario completo pasa. No se exige erróneamente igualdad entre la versión previa y posterior al empaquetado NSIS.

La foto del piso completo volvió a pasar en el EXE instalado: 1920×1080, refinado de cuatro a ocho muestras completadas, PNG y cancelación/reinicio sin errores. Se acotó cada bloque a 192×192 píxeles y se espera la finalización GPU antes de enviar el siguiente: las muestras ya representan trabajo acabado, no una cola CPU que podía saturar y reiniciar el controlador. La imagen mejora al acumular más muestras; cinco segundos no garantizan una imagen sin ruido en cualquier GPU.

El mismo EXE completó otra vez los dos vídeos después del reinicio. La salida principal vuelve a tener 216 frames H.264 1080p/24 FPS y AAC, decodificados completamente. La conexión CDP se perdió durante la espera; la aplicación y el trabajo continuaron. Una conexión nueva confirmó la cola vacía y comprobó los archivos, sin ocultar la incidencia en `automationReconnect`.

Fuentes tipográficas: [Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc) y [Noto Sans Devanagari](https://github.com/google/fonts/tree/main/ofl/notosansdevanagari), SIL OFL. Para SC se fija el eje de peso a 400; en PDF se incrusta la fuente completa para evitar el fallo de remapeo de glifos del subconjunto CJK. Sus avisos legales se conservan en la aplicación.
