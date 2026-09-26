# Cierre de Atelier 3D 1.0: auditoría de lo que falta

> **Auditoría histórica.** Las carencias siguientes describen `a8b845a`. La implementación, pruebas y entrega posteriores están en [Verificación de entrega](VERIFICACION_ENTREGA_1_0_ES.md) y [estado actualizado](RELEASE_1_0_PROGRESS.json). No usar este diagnóstico inicial como estado actual del ejecutable.

Revisión del 26/09/2026 sobre `a8b845a56697903d66fe432d2e32e7c47bfdae0e`. **La 1.0 no está cerrada, instalada ni empaquetada.** El refactor es un avance concreto; no completa el producto. Esta revisión mantiene las 48 tareas del [plan original](PLAN_1_0_ES.md) y las peticiones posteriores. El estado actualizado por tarea está en [RELEASE_1_0_PROGRESS.json](RELEASE_1_0_PROGRESS.json), campo `closureReview`.

Documento interno de desarrollo. No se incluirá en el instalador ni en el ZIP.

## 1. Lo comprobado ahora

- Se han repetido **131 pruebas unitarias en 35 archivos: todas pasan**. La revisión anterior del mismo commit pasó tipos, lint, build y cuatro recorridos E2E: editor/guardado, IFC/PDF, tutorial y selección/atajos/duplicar/diálogos. No equivale a ejecutar todas las funciones en el instalador.
- `App.tsx` tiene **33 líneas**, con estado, comandos, inspector y diálogos separados. La selección se conserva al deshacer/rehacer. El refactor pedido está realizado; faltan aceptación integral y rendimiento del conjunto, no volver a empezar esa extracción.
- La compilación web existente supera `check-production`: **295 archivos y 109 modelos locales**, sin documentación interna, emisor ni API de desarrollo. Este control no certifica el contenido de un instalador 1.0, que todavía no existe.
- Hay código y pruebas parciales de pisos conectados, escaleras, colisiones, mapa, mando, escenarios, calco PDF, secciones, iluminación indirecta, captura con path tracing, audio y vídeo reanudable. Las pruebas de GPU, dispositivos y Windows final no se sustituyen por simulaciones.
- El repositorio privado y CI existen. **La CI de `a8b845a` ha terminado correctamente en Linux y Windows**, igual que la del commit anterior `c34d5c8`: [ejecución 36267129578](https://github.com/calinrus-dev/Atelier-3D/actions/runs/36267129578). El workflow de distribución no se ha ejecutado para una 1.0.
- Los manifiestos de Node, Tauri y Cargo siguen en **0.9.5**; la publicación también fija `runtimeVersion: "0.9.5"`, mientras Acerca de muestra **1.0** a mano. Hay que unificar la versión desde una fuente comprobable al preparar la candidata.

### Instalación y escritorio: discrepancia real

Los informes históricos de `examples/release-0.9.5` registran instalación, acceso directo y ZIP de 0.9.5. **No describen de forma fiable el escritorio observado ahora.**

En la inspección actual del escritorio solo aparecen el acceso al emisor y su carpeta, además del repositorio. No se encuentra un acceso a la aplicación ni un ZIP de Atelier. El emisor presente declara 0.9.5 y conserva la carpeta `Llaves`.

La sesión de herramientas ve un ejecutable 0.6.0 en la ruta de instalación y también en la caché del paquete Codex. Dos lecturas mediante un proceso Windows separado no encuentran el ejecutable en la ruta normal esperada. Esto es una **discrepancia entre contextos/rutas de instalación**, no evidencia de que la 0.9.5 siga correctamente instalada ni de que el usuario haya hecho algo mal. Conservar proyectos, activación y autoridad; verificar la ubicación real y volver a instalar la candidata desde un contexto Windows normal. No borrar las cachés para intentar arreglarlo.

Evidencia local: `.local-test/installed095.json`, `examples/release-0.9.5/desktop-delivery.json`, `C:/Users/calin/.codex/atelier-desktop-audit-fixed.json`. Ninguno acredita una entrega 1.0.

## 2. Funcionalidad que todavía requiere implementación

Estas carencias son distintas de una función ya implementada que solo necesita validarse.

### Defectos de integración concretos encontrados

Por inspección de `apps/desktop/src/workspace/usePresentation.ts` frente al contrato de `packages/export-core/index.ts`:

- **P0 · Recursos de presentación incorrectos.** `showPresentation` crea `new AssetCache(async () => result.bytes)`, ignorando el hash solicitado y `result.additionalAssets`. La publicación conserva HDR, audio y lightmaps como recursos separados; sus lecturas reciben los bytes de la escena principal. La exportación web sí consulta esos recursos en `useWebExport.ts`. Corregir el cargador y probar una misma escena con los tres tipos de recurso en editor/presentación/publicación, incluido recurso ausente.
- **P0 · Escenarios omitidos en presentación interna.** La llamada a `publication` no habilita `scenarios`; el exportador inicializa `snapshots: []` y solo incorpora escenarios cuando esa opción es verdadera. La cortina puede estar implementada y aun así no recibir las propuestas en este recorrido. Definir la opción coherente de presentación y probar dos estados distintos sin modificar el proyecto al compararlos.

Son hallazgos de lectura de código, todavía sin reproducción UI específica ni corrección en esta revisión. Quedan asociados a R01/R02/R04/N03/N06/V05; las pruebas verdes actuales no cierran esas combinaciones.

1. **Muros y huecos compartidos — G01.** Hay UUID estables y geometría compartida sin dos sólidos completos superpuestos. La persistencia sigue basada en estancias y vínculos; falta cerrar el modelo canónico de muro/hueco independiente que alimenta edición, medición, colisión y render. Probar resize, dividir, unir y deshacer conservando puertas, materiales, IDs y mobiliario.
2. **Calco editable — G03.** PDF multipágina e imagen calibrada existen. La referencia se guarda como GLB bloqueado; la opacidad se fija a 0,65. Faltan el flujo específico de origen, giro, opacidad, recalibración y segunda cota de comprobación, y completar el trazado directamente sobre la planta. No basta con rasterizar un PDF de dos páginas.
3. **Materiales y catálogo — I03/I04.** Hay acabados y controles de transmisión, IOR, relieve, emisión y barniz. Falta completar canales PBR importables, diagnóstico de UV/texturas, escala física y rotación de acabados, pipeta y aplicación por cara/instancia/definición. Distinguir siempre medida geométrica de medida comercial verificada. Revisar también anclajes de apoyo.
4. **Rendimiento medido y perfiles — D02/R03.** El historial es mucho más rápido; esa medición no acredita fluidez del visor. Faltan percentiles de interacción/frame, memoria/GPU cuando esté disponible, carga fría/caliente y perfiles según capacidad. LOD, instancias y otras optimizaciones se eligen después de medir, conservando identidad y selección.
5. **Interfaz, árbol y presentación — U02/U03/N01/N03/Q02.** Ya funcionan temas, escala, barra, + de muebles/estancias y tutorial. Faltan cerrar búsqueda/revelado de selección, presets de trabajo, controles contextuales consistentes, mapa de escenas importadas, estado separado del visitante y capítulos/hotspots. Revisar todos los diálogos y pantallas, no solo la principal, a 1366×768 y escalas 100/125/150%, con teclado y lector de pantalla.
6. **Pasos y documentación técnica — G05/V05.** Medir mallas a tres alturas es un avance; falta validar volumen/continuidad de paso y barrido de puertas/cajones. No certifica normativa. Faltan planos PDF a escala con leyenda, cantidades netas/brutas y CSV de materiales/piezas; el PDF de presupuesto actual no cubre esos entregables.
7. **Cola y galería — V03/V04.** Hay un trabajo activo, pausa, estado congelado y recuperación manual. Falta la cola completa y cerrar reordenación/reintentos y estado tras reinicio. La galería necesita completar reconexión de archivos movidos/ausentes, revisión de procedencia y repetir ajustes. El preflight de espacio libre sí existe; faltan ensayos de fallos durante el trabajo.
8. **Idiomas — Q01.** La interfaz sigue en español, con cadenas incrustadas. Los ocho idiomas comprometidos no están implementados. Faltan extracción de mensajes, formatos, persistencia del idioma, cobertura de errores y documentos y fuentes CJK/hindi. No anunciar idiomas parciales como completos.
9. **Actualización y entrega — Q03/Q04/Q05.** Hay instalador NSIS y firma opcional preparada. Falta cerrar actualización/recuperación con el paquete final, compilar y validar el emisor actualizado y ensayar su copia/restauración cifrada desde la interfaz instalada. No hay una actualización automática completa verificada.

## 3. Implementado parcialmente: falta probar el recorrido completo

### Guardar, recuperar y reutilizar

B01–B03 e I01–I02: persistencia atómica, recuperación, portables, revisiones e importación diferencial tienen código y pruebas. Faltan ensayos nativos encadenados con datos reales: importar → modificar → guardar → cerrar → reabrir → reimportar conservando cambios → exportar portable → abrir en perfil vacío. Interrumpir guardado y probar recurso ausente/corrupto, sin arriesgar el proyecto del usuario.

### Piso, edición y navegación

U01/U04/U05 y G02/G04: probar en la aplicación instalada un piso completo, crear/conectar/dividir/recombinar, suelo/techo/puertas/escalera, colocación de techo/pared/suelo y selección desde fuera. Arrastrar, rotar, pegar, duplicar, reemplazar, editar números, alinear y mover varias piezas deben cumplir los mismos límites y poder deshacerse.

N01/N02: la escena de cinco estancias y cuatro rutas desde el pasillo pasó la prueba local; la escalera de 18 peldaños y 3 m tiene una prueba específica. Falta el recorrido de usuario con puertas abiertas/cerradas, obstáculos cambiantes, zonas inaccesibles y distintas escalas de importación. La comodidad de ratón, touchpad y mando físico no se acredita con eventos sintéticos.

### Calidad visual y las seis funciones pedidas expresamente

- **Foto HD / R05:** path tracing real con refinado y PNG, pero la evidencia específica es 480×270. Probar el panel instalado a 1920×1080, pausar/continuar/guardar, materiales difíciles, falta de capacidad y varias capturas sin fuga de memoria. No hay DOF/bokeh implementado ni garantía de convergencia en diez segundos.
- **Antes/después / N06:** snapshots completos, cámara común y cortina existen. Cerrar exportación PNG/PDF/web del escenario elegido y comprobar que el visitante no modifica ni publica datos privados.
- **Cotas/pasos / G05:** completar los criterios de volumen y apertura citados arriba; registrar tolerancias y unidades.
- **Calco / G03:** completar el editor y demostrar escala con dos medidas conocidas después de guardar/reabrir y abrir el portable.
- **Secciones / G06:** cuatro pruebas geométricas de relleno; falta inspección visual y equivalencia entre visor, imagen, vídeo y PDF. Comprobar huecos y objetos rotados; no confundir relleno calculado con salida visual ya aceptada.
- **QR/AR / V06:** GLB y USDZ con metros y apoyo Y=0 están generados. Faltan sesiones físicas Android/iPhone, variante, permisos, cancelación y retorno. El QR necesita una URL HTTPS accesible; no existe alojamiento automático implícito.

R01/R02/R04: el horneado UV2, entorno HDR, materiales físicos y audio tienen pruebas parciales. Falta comparar día/noche, paredes blancas, muebles negros, cristal/espejos y texturas en editor/publicación/captura/vídeo, con idéntico documento. Validar invalidación de lightmaps, guardado/portable, cancelación y recursos liberados. La prueba de persistencia de luz indirecta cubre tres mallas, no un piso final completo.

### Vídeo: bloque obligatorio antes de entregar

V01–V03: timeline, tomas por salas, eventos, mezcla de audio, máscara estable de paredes y codificador Windows H.264/AAC existen. La evidencia nueva del helper es de **un segundo a 480×270**; el MP4 720p de `release-0.9.5` corresponde al sistema anterior. Ninguno sustituye el ensayo final.

Probar un MP4 1920×1080 del piso con al menos tres salas, cambios de altura/ángulo, luces, variantes, puerta y audio. Comprobar sin parpadeos ni cruces de muros, correspondencia con preview, tiempos/transiciones y sincronía. Decodificar todos los fotogramas, verificar FPS, dimensiones, duración y audio; reproducir desde galería y fuera de Atelier. Repetir pausa/reanudación tras cerrar la aplicación con el documento de origen ya modificado; debe usar la copia congelada. Probar disco insuficiente, encoder fallido y cancelación durante render y codificación.

**Límite implementado:** máximo 1920 px por lado y 180 s, validado también en Rust. 4K sigue condicionado a pruebas; no es una opción ya disponible. El helper de Windows evita depender de un FFmpeg instalado por el cliente. Redistribuir FFmpeg requiere revisar el binario elegido y sus obligaciones.

### Interoperabilidad, dispositivos y licencias

I06: Blender 5.1.2 se ha ejecutado de verdad para importar/editar/exportar. Falta la prueba del botón nativo y el retorno completo al proyecto. SketchUp y Unity tienen rutas documentadas vía glTF, **no fixtures reales verificados todavía**. No hay lectura universal de SKP, FBX, proyectos Unity, shaders o lógica de otros motores.

D03/N04 y mando: WebXR tiene detección de contexto/capacidad, navegación e interacción simulada; faltan sesiones físicas. Contexto seguro no garantiza que WebView2 disponga de sesión inmersiva. Documentar la ruta compatible exacta, pérdida/reanudación de sesión, mandos, escala, suelo y confort. Un reproductor nativo Unity/Godot solo se construye si esa matriz demuestra que hace falta (N05).

Q04: hay pruebas Rust de cifrado/restauración de la autoridad y rechazo de contraseña/archivo incorrectos. Validar el emisor actualizado instalado: emitir 30 días vinculados a equipo, guardar automáticamente en `Llaves`, renovar, importar en Atelier, y restaurar copia en perfil de prueba conservando firmas previas. La segunda licencia necesita el código del segundo ordenador; dejar el generador listo permite emitirla sin incluir la autoridad en la distribución.

## 4. Orden de ejecución y puertas de salida

1. **Fijar la base de aceptación y corregir los P0 de integración (D01/B05/Q05).** Reproducir y corregir carga de recursos/escenarios de presentación con regresiones. Reconciliar este inventario con cada tarea; preparar fixtures reproducibles de habitación, piso y escena importada. Migrar los ensayos relevantes de `.local-test` a pruebas versionadas ejecutadas en CI. Registrar commit, versión, entorno y hashes de artefactos. No recrear pruebas antiguas como si fueran nuevas.
2. **Completar edición y datos (B01–B04, U01–U05, G01–G06, I01–I04).** Resolver los huecos de implementación antes de la matriz final. Salida: edición, guardado, reimportación, límites y deshacer completos sobre las tres escenas.
3. **Completar experiencia y presentación (I05/I06, R01–R05, N01–N04/N06, Q01/Q02).** Materiales/luz, perfiles medidos, idiomas, interfaz completa, recorrido y seis funciones específicas. Salida: misma escena y configuración coherentes en editor, presentación y derivados, con límites de hardware declarados.
4. **Cerrar salidas (V01–V06).** Vídeo 1080p completo, fallos/reanudación, galería, web autónoma, foto/comparación, PDF/CSV y puente AR. Salida: archivos reales, abiertos por aplicaciones independientes y vinculados a la revisión correcta.
5. **Crear y verificar candidata (Q03/Q04/Q05).** Unificar versión, ejecutar CI y workflow de distribución, instalación limpia sin entorno de desarrollo ni FFmpeg, activar y probar el editor instalado. Probar actualización, recuperación, segunda instancia, rutas Unicode y desinstalación sin eliminar datos. La prueba actual de `check-installer.mjs` solo acredita arranque y pantalla de activación; debe ampliarse.
6. **Instalar y entregar exactamente esa candidata.** Copia de seguridad de datos/autoridad; instalación desde Windows normal; abrir desde el acceso directo sin flags de desarrollo; verificar versión/hash y proyecto conservado. Validar también el emisor privado. Copiar el ZIP comprobado al escritorio y comparar su hash con el artefacto ensayado.

No se marca una tarea aceptada por disponer de un panel. Cada `closureReview` conserva el criterio original y explicita lo que falta. Las pruebas físicas pendientes permanecen pendientes: no se reemplazan por una promesa de compatibilidad universal.

## 5. Entrega final solicitada

- Aplicación **Atelier 3D 1.0** instalada y acceso directo funcional `Atelier 3D` en el escritorio.
- `Atelier-3D-v1.0.0.zip` en el escritorio, con **un solo instalador Windows**. Sin código fuente, documentación interna, README, informes, generador, licencias privadas ni claves. Se mantienen los avisos legales de dependencias/recursos dentro de la aplicación.
- Acceso separado `Licencias Atelier 3D`, con su generador privado actualizado y carpeta `Llaves` para las emisiones. Autoridad y licencias existentes conservadas; copia cifrada y restauración probadas.
- Firma digital preparada pero binarios sin Authenticode mientras no exista certificado/servicio, conforme a la decisión del usuario. No es la misma firma que la de las licencias.

Fuera de la promesa automática de esta entrega: soporte universal de formatos/motores o de cualquier dispositivo, inferencia de un piso exacto desde cualquier imagen, certificación normativa, vídeo 4K sin ensayo, AR de piso completo, garantía de imagen sin ruido en 5–10 s y ausencia garantizada de avisos de Windows. No se descartan funciones ya comprometidas; estas son condiciones o límites que el plan original ya distinguía.
