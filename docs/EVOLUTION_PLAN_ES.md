# Evolución de Atelier 3D: editor espacial, interacción e IA opcional

La [candidata 1.3 para estudios](ESTUDIO_1_3_ES.md) incluye el alcance implementado de CAD, cuaderno, exteriores y fotografía, los ensayos reproducibles y los criterios para elegir el próximo hito.

La prioridad de producto y la aceptación comercial de la candidata 1.1.0 se detallan en el [plan de implementación para estudios](PLAN_PRODUCTO_PROFESIONAL_ES.md).

Plan del 28/09/2026 sobre `aa18910`, versión de proyecto 1.0.0. Es una propuesta de implementación vinculada al código existente. **Solo la preparación del repositorio con Graphify y el mapa de dominios se implementa en esta entrega. Las fases de producto siguientes están pendientes.** La evidencia histórica 1.0 está en [VERIFICACION_ENTREGA_1_0_ES.md](VERIFICACION_ENTREGA_1_0_ES.md); el README conserva información de 0.6 que no describe toda la versión actual.

## 1. Resultado que buscamos

Un editor de interiores y edificios que se pueda recorrer, presentar y colocar en el mundo real; cómodo con ratón, teclado, touchpad y dispositivos inmersivos. Objetos con estados, animaciones sencillas y sonido. Toda operación útil disponible tanto desde la interfaz como mediante un contrato de herramientas. Un copiloto instalable aparte que actúe sobre esos mismos contratos, con cambios comprensibles y deshacibles.

Los tres lenguajes visuales serán **Windows**, **Flow** y **macOS**. Cada uno tendrá claro, oscuro y sistema, acento y densidad propios de las preferencias del usuario. La estética macOS no implica que se entregue una compilación nativa para Mac en esta fase.

## 2. Lo que ya hay y debe aprovecharse

- **Documento y edición:** Zod, UUID, escenas, variantes, historial y persistencia. `packages/scene-core/automation.ts` admite renombrar, mover y cambiar material en una transacción; `apps/desktop/src/automation-api.ts` añade revisión y commit, pero solo en desarrollo. Falta un registro público interno de capacidades y ampliar operaciones.
- **Workspace:** `apps/desktop/src/workspace` ya separa hooks, inspector, diálogos y barras. `useAppearance.ts` guarda tema/acento/escala; `packages/ui` tiene tokens e iconos. Faltan estilos independientes y una barra de acciones compacta coherente.
- **Interacciones:** `packages/document/behavior.ts` define `hinge`, `slide`, `spin`, `switch` con activo/inactivo. `BehaviorPanel`, `behaviors.ts` y `behavior-playback.ts` ya dan una base. Falta composición, más de dos estados, eventos, transiciones y biblioteca de recetas.
- **Audio:** esquema, panel, recursos y `SpatialAudio.tsx` existentes. Hay que unificar disparadores, zonas y reproducción en editor/publicación/XR.
- **Edificio:** plantas, escaleras, huecos y muros compartidos ya tienen código y pruebas. El modelo de arquitectura se deriva de estancias; no equivale a edición BIM arbitraria ni a un edificio ilimitado.
- **Visor:** cámara, recorrido, selección, BVH, perfiles, iluminación, lightmaps y foto progresiva existen. Mejorar su integración y medir los límites antes de sustituir el motor.
- **XR:** `Immersive.tsx` y `xr-capability.ts` solicitan/comprueban `immersive-vr`. No aparece un flujo equivalente `immersive-ar`. Las pruebas físicas XR siguen condicionadas a hardware.
- **Publicación:** `packages/export-core` y `apps/viewer` comparten runtime y recursos por hash. Cualquier ampliación debe conservar esta equivalencia y los proyectos anteriores.

Para entrar en cada área: `npm run context -- list`. No repetir el refactor ya realizado ni presentar funciones existentes como nuevas.

## 3. Arquitectura común: interfaz y herramientas sobre la misma operación

```mermaid
flowchart LR
  UI[Iconos, menús, atajos] --> Registry[Registro de comandos]
  AI[Extensión IA opcional] --> Registry
  Registry --> Read[Consultas por objeto, planta y recursos]
  Registry --> Tx[Validar y previsualizar transacción]
  Tx --> Commit[Commit atómico e historial]
  Commit --> Doc[Documento versionado]
  Doc --> Runtime[Editor, visitante, web y XR]
  Doc --> Save[Guardar, portable y exportar]
```

El grafo del repositorio sirve a Codex durante el desarrollo. El índice de la **escena del usuario** será distinto: objetos, padres, habitaciones, plantas, recursos, estados y vínculos. La extensión recibirá vistas parciales de ese índice, no el repositorio ni toda la geometría en cada mensaje.

### Contrato propuesto, pendiente de implementar

Crear `packages/command-core` para contratos/registro y mantener validadores geométricos en `scene-core`. Adaptar los hooks actuales gradualmente; no moverlos todos antes de entregar una mejora visible.

- `CommandDescriptor`: identificador estable, versión, descripción, esquema de entrada/salida, icono, etiqueta i18n, atajo, disponibilidad, coste estimado y permisos requeridos.
- `CommandContext`: proyecto, revisión, selección y capacidades. No pasar setters de React a proveedores externos.
- `CommandResult`: revisión nueva, IDs afectados, resumen, advertencias, errores tipados y entrada de historial. `prepare` calcula cambios sin persistir; `commit` aplica todo o nada.
- `Transaction`: ID idempotente, revisión esperada, operaciones ordenadas, autor/origen y recursos preparados. Validar referencias, unidades y límites; si falla una operación no guardar una mitad. No incluir reproducción de audio ni llamadas de red irreversibles dentro del rollback de edición.
- Un drag produce vista previa y un solo paso de deshacer. Las operaciones de IA usan la misma ruta. Cancelar una generación descarta recursos temporales; repetir una respuesta tras un fallo de red no duplica muebles.
- Migraciones explícitas de esquema y fixtures de proyectos anteriores. No cambiar el significado de `Behavior.amount` o matrices existentes silenciosamente.

Primer catálogo: `scene.describe`, `scene.search`, `scene.inspect`, `selection.set`, `object.rename`, `object.transform`, `object.duplicate`, `object.replace`, `object.delete`, `material.assign`, `light.configure`, `behavior.attach`, `state.transition`, `audio.attach`, `level.create`, `wall.edit`, `camera.set`, `project.validate`, `transaction.prepare`, `transaction.commit`, `history.undo`. Operaciones nuevas solo se anuncian cuando exista su implementación y prueba de contrato.

## 4. Fases y entregables comprobables

Las dependencias describen el orden técnico, no fechas prometidas. Cada fase debe poder entregarse sin esperar al copiloto completo. Tamaños orientativos: S = cambio acotado; M = varios módulos; L = integración con migración/dispositivos. Estimar calendario tras el primer incremento y sus mediciones.

### F0 · Navegación de desarrollo — entregada en este cambio

- Graphify fijado y aislado; extracción AST local, agrupación, HTML, wiki, consulta y análisis de impacto.
- Huella de vigencia y lectura por dominios con rutas y pruebas comprobadas en CI.
- `AGENTS.md` establece que las capacidades futuras compartan contrato con UI y agentes.

Cierre: generar índice, consultar una operación real, encontrar sus dependientes y rechazar un mapa modificado. El grafo no se distribuye con el producto.

### F1 · Comandos comunes y primera barra compacta — prioridad 1, L

Depende de F0. Tareas C01–C04: registro mínimo; adaptar renombrar/mover/material; incorporar duplicar/borrar/sustituir; conectar iconos, atajos y paleta al registro.

Archivos de entrada: `automation.ts`, `automation-api.ts`, `store.ts`, `useObjectCommands.ts`, `useTransforms.ts`, `ActionPalette.tsx`, `EditRibbon.tsx`, `ContextRibbon.tsx`.

Barra principal de una fila con selección, mover, girar, escalar, duplicar, sustituir, borrar y deshacer/rehacer; grupos con separadores discretos y desbordamiento. Acciones menos frecuentes en menú contextual/paleta. Al seleccionar pared, luz o puerta aparecen opciones pertinentes; propiedades extensas viven en el inspector. No reducir el área pulsable al tamaño del dibujo. Cada icono tiene nombre accesible, estado y tooltip con atajo; modo opcional icono + texto.

Cierre: ejecutar la misma acción desde botón, atajo y contrato produce el mismo documento y una sola entrada de historial; errores por bloqueo, revisión o geometría no mutan nada. Acceso completo por teclado y selección conservada al deshacer. No exponer todavía un puerto o puente de producción para IA.

### F2 · Windows, Flow y macOS; color y distribución — prioridad 1, M

Depende del catálogo de F1. Tareas U01–U04: separar estilo/densidad/tema; definir tokens; adaptar superficies; validar todos los tamaños e idiomas.

- **Windows:** conservar el carácter geométrico actual y ofrecer esquinas biseladas/octogonales como interpretación propia. Paneles rectangulares, densidad compacta, botones y foco claros. Fluent utiliza radios redondeados; lo octogonal es una decisión de Atelier, no una afirmación de que sea el estándar nativo. [Fluent: formas](https://fluent2.microsoft.design/shapes).
- **Flow:** contenedores suaves, botones tipo pastilla para modos/acciones prioritarias, más aire en controles. El radio de un icono pequeño no obliga a redondear todas las tablas y campos.
- **macOS:** barra unificada, herramientas agrupadas, inspector lateral y controles discretos. Tomar principios de jerarquía y agrupación, manteniendo los mismos comandos y posiciones principales. [Apple: barras de herramientas](https://developer.apple.com/design/human-interface-guidelines/toolbars?changes=la).
- Claro: fondo blanco cálido o neutro elegible, superficies diferenciadas con trazos legibles; acentos azul/verde/coral según función. Rojo reservado para destrucción/error. Recalcular contraste contra la superficie real: `accessibleAccent` actualmente asume un único fondo por tema.
- Tokens propuestos: superficies, texto, trazos, foco, colores funcionales, radios, alturas, espacio y tipografía. Preferencias locales/nativas versionadas; no cambian el aspecto de materiales de la escena.
- Árbol/recursos a la izquierda, visor central, inspector a la derecha, línea temporal solo al animar. Modos Editar, Construir, Recorrer y Presentar; cerrar/replegar paneles preserva selección y vista. El chat ocupará un panel opcional cuando se instale.

Cierre: capturas y navegación real a 1366×768 y 1920×1080, escalas 100/125/150%, claro/oscuro y tres estilos; sin solapamientos, recortes ni pérdida de acciones. Objetivos de diseño: texto normal ≥4,5:1 y foco/controles ≥3:1; medirlos, incluyendo estados inactivos/seleccionados según uso. Registrar porcentaje de área del visor antes/después en el mismo escenario. Respetar reducción de movimiento y traducir etiquetas.

### F3 · Objetos con estados y comportamiento sencillo — prioridad 2, L

Depende de F1. Tareas B01–B05: esquema migrable; máquina de estados; recetas; inspector; equivalencia de reproducción.

Crear `packages/behavior-runtime` sobre las funciones existentes. Inspirarse en las transiciones y estados de [Godot AnimationTree](https://docs.godotengine.org/en/stable/tutorials/animation/animation_tree.html), con un alcance menor y específico de espacios. El usuario adjunta componentes/recetas; no necesita programar un juego.

- Estados con nombres (`cerrado`, `abierto`, `encendido`, `apagado`, `velocidad-baja`, etc.), inicial, propiedades y transiciones. IDs estables de objeto y de subpieza; elegir pivote visualmente.
- Eventos `interact`, `enter-zone`, `leave-zone`, `timer`, `animation-finished`; condiciones declarativas, límites de frecuencia y prevención de bucles de eventos.
- Acciones acotadas: interpolar giro/desplazamiento, reproducir clip glTF, cambiar luz/material/visibilidad, iniciar/parar audio/vídeo, enviar evento a otro objeto. Un objeto puede combinar luz, sonido y animación.
- Recetas: puerta de armario reversible; cajón; interruptor vinculado a luminaria; ventilador con eje, RPM, sentido, aceleración y parada sin salto de ángulo; persiana con posiciones parciales.
- Editor simple de eventos/acciones, representación JSON validada para usuarios avanzados e IA. Un lenguaje script general queda fuera del primer alcance. Sin `eval`, red, disco ni bucles arbitrarios.
- Runtime con reloj determinista; separar estado guardado del estado de visita. Colisiones y zonas siguen la puerta mientras se anima. Deshacer edición no rebobina efectos externos.

Cierre: crear puerta + interruptor + ventilador, guardar/reabrir/portable/publicar, activar por ratón/táctil/XR y verificar transiciones interrumpidas, RPM, eliminación de referencias y repetición de eventos. Vídeo exportado evalúa el mismo tiempo lógico.

### F4 · Sonido y pantallas 3D — prioridad 2, M/L

Depende de F3 y del ciclo de recursos. Tareas M01–M04: mezclador/eventos; vídeo local; pantalla web; límites por plataforma.

Audio por objeto con volumen, bucle, radio/distancia, orientación, fundidos y grupos; sonido ambiente por estancia/exterior. Arranque tras gesto de usuario cuando el navegador lo requiera. Pausa al salir o suspender; un solo listener; liberar decodificadores/nodos al cerrar escena. Oclusión sonora aproximada opcional y presupuesto de voces, sin prometer acústica física.

Para una TV, tres tipos distintos de contenido:

1. Archivo de vídeo o URL de medio compatible/CORS: `VideoTexture` sobre una malla con UV, audio espacial y estado play/pause. Revisar rendimiento, códecs y restricciones del origen. [Three.js VideoTexture](https://threejs.org/docs/#VideoTexture).
2. YouTube: reproductor oficial en iframe/panel superpuesto vinculado a la pantalla, con poster/acción de abrir donde no sea posible incrustar. La [API IFrame](https://developers.google.com/youtube/iframe_api_reference) controla un reproductor embebido; no proporciona una textura WebGL del vídeo. No prometer que una página web arbitraria se renderiza dentro de una malla, con oclusión y captura/XR perfectas.
3. WebView de escritorio: estudio técnico separado del proveedor de superficies, con aislamiento de orígenes y permisos. No hereda acceso Tauri, claves ni herramientas del editor. En móvil/publicación se aplica la capacidad disponible y se muestra una alternativa clara.

Cierre: probar recursos ausentes, URL no permitida, bloqueo de iframe/autoplay, cambio de escena, modo offline, consumo de memoria y exportación. Las capturas y vídeos deben indicar cómo tratan contenido web que no puede capturarse; no generar silenciosamente un rectángulo vacío.

### F5 · Carga, visor, luces y exteriores — prioridad 2, L

Depende de F1; se puede avanzar antes de F3. Tareas R01–R05: medición; cargador por etapas; presupuestos; edición de luz; contexto exterior.

- Carga con etapas reales: leer, decodificar, preparar geometría/materiales, compilar, listo. Cancelación y descarte de resultados tardíos por ID de solicitud; no mostrar una escena vieja cuando llega otra.
- Separar documento, recursos compartidos y objetos GPU. Caché por hash con referencias y liberación; proxies de selección mientras carga; resolver recursos faltantes con ubicación clara.
- Medir carga fría/caliente, p50/p95 de frame y latencia de selección, llamadas de dibujo, triángulos y texturas. Usar mediciones GPU solo si existen. Fixtures: una estancia, piso amueblado y edificio de tres plantas.
- Aplicar LOD/instancing/BVH/workers según medición; mantener IDs y picking. Frustum/ocultación por habitación con puertas abiertas; objetos fuera de pantalla pueden seguir aportando sombra, audio, colisión o estados. No descargar aquello que el runtime necesita.
- Inspector de luces con gizmos, unidades y recetas; presupuesto de sombras; invalidar lightmaps al modificar lo que afecta al horneado. Previsualización rápida y captura de calidad con progreso/cancelación.
- Exterior por capas: cielo/HDR visual; terreno/patio transitable; edificios de contexto; vegetación instanciada. Origen local, escala y orientación explícitos, enlazado por referencia para escenas grandes. Un HDR no permite caminar por la imagen.

Cierre: comparar métricas antes/después en hardware identificado, cargar/cancelar diez veces sin crecimiento sostenido de recursos, conservar picking y audio tras ocultación y probar recuperación del contexto. Objetivo inicial de interacción: p95 de frame ≤33 ms en el fixture de referencia a 1080p con perfil equilibrado; revisarlo con la línea base y no venderlo como garantía universal.

### F6 · Cámara, recorrido, escaleras y edificio completo — prioridad 2, L

En 1.2, la carpintería de estancias paramétricas usa una operación compartida por inspector y agente. Admite cotas, búsqueda de intervalos libres y cambios enlazados en medianeras compatibles. El [recorrido del estudio](USER_GUIDE_ES.md#comparar-presupuestos-y-editar-carpinterías-en-12) distingue este modelo de los muros independientes y las mallas importadas.


Depende de F1 y se apoya en F5. Tareas N01–N05: perfiles; locomoción; niveles; rutas; ensayos de visita.

- Perfiles ratón/touchpad/mando/XR con sensibilidad, aceleración suave, invertir eje y giro por pasos/continuo donde corresponda. Órbita sobre selección, encuadre sin atravesar objetos, transición a primera persona y retorno al encuadre de trabajo.
- Teclas activas solo en contexto apropiado; soltar al perder foco, abrir diálogos o editar números. Cursor, captura de puntero y navegación siempre recuperables.
- Cápsula de visitante, soporte de suelo, pendiente y paso máximo, altura libre y aterrizajes. Subir/bajar escaleras con suavizado de cámara sin alterar la colisión; evitar caídas entre peldaños y teletransportes involuntarios.
- Árbol edificio → planta → espacio → objeto. Duplicar planta con nuevas identidades, cotas/elevaciones, escaleras vinculadas y huecos de forjado. Planta activa, transparencia/aislamiento de otras plantas y vista de conjunto sin borrar su estado.
- Rutas con enlaces entre niveles; actualizar navegabilidad cuando se mueva un obstáculo o abra una puerta. Puertas bloqueadas y trayectos imposibles generan explicación. Tour con capítulos, cámara inicial, minimapa y retorno; visitante no sobrescribe el proyecto.

Cierre: recorrer edificio de tres plantas, subir/bajar, cambiar de planta, abrir puerta y recalcular ruta; guardar/reabrir/publicar mantiene enlaces. Ensayar esquinas, techos bajos, escalas importadas y cero entrada involuntaria al volver de un diálogo. Extender `levels`, `navigation`, `imported-walking` y `route` tests; probar comodidad con dispositivos físicos.

### F7 · AR real y presentación XR — prioridad 2, L

Depende de F5 y del runtime de F3/F6 según funciones presentadas. Tareas X01–X05: capacidades; colocación; escala; interacción; matriz de dispositivos.

- Distinguir explícitamente `inline`, `immersive-vr` e `immersive-ar`; diagnosticar navegador, contexto seguro, permisos y capacidades opcionales por sesión. No deducir AR por tener cámara ni soporte VR.
- Empezar en el visor web servido por HTTPS en dispositivo compatible. Mantener la salida al navegador desde escritorio; no asumir soporte universal en WebView2.
- Colocación con retícula y [WebXR hit-test](https://immersive-web.github.io/hit-test/), confirmación, orientación y reposicionamiento. Modos maqueta y escala 1:1 con unidad visible. Ajuste de suelo/origen y reinicio si se pierde el seguimiento.
- Anchors, estimación de luz, profundidad/oclusión y planos como mejoras opcionales sujetas a detección; sombra de contacto y alternativa sin esas capacidades. Sin ubicación estable no fingir que el anclaje persiste entre sesiones.
- Interacciones de objeto compartidas con visitante, UI táctil legible, reset y salida siempre accesibles. VR conserva giro cómodo/teletransporte y sus propios controles.
- Si no hay WebXR AR, ofrecer visor 3D o una ruta de archivo al visor del dispositivo tras estudiar formatos/compatibilidad. No declarar un enlace externo equivalente a una sesión AR completa de Atelier.

Cierre: matriz real de sistema/navegador/dispositivo, colocación y escala medidas con objeto conocido, seguimiento perdido, pausa/reanudar, permisos denegados y recurso lento. Las pruebas simuladas cubren estados de UI, nunca sustituyen la aceptación física AR/VR.

### F8 · Construcción y reglas para España — prioridad 3, L

Depende de F6 y F1. Tareas G01–G05: edición de límites; reglas versionadas; explicación; planos; validación especializada.

Ampliar muros/huecos compartidos con materiales por cara, espesor, alturas, encuentros, huecos de forjado y cotas estables. Definir en una decisión de arquitectura cuándo las estancias siguen siendo la fuente editable y cuándo se introduce un muro independiente; migración explícita, sin mantener dos fuentes contradictorias.

Crear `packages/building-rules` sin valores normativos repartidos por la UI. Primera cobertura: comprobaciones geométricas parametrizadas relacionadas con itinerarios, puertas, escaleras y altura libre. Fuentes de partida: [portal oficial del CTE](https://www.codigotecnico.org/DocumentosCTE/DocumentosCTE), [DB-SUA](https://www.codigotecnico.org/DocumentosCTE/SeguridadUtilizacionAccesibilidad) y [texto del RD 314/2006 en BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2006-5515). Revisar edición vigente al implementar; este plan no fija umbrales legales.

Cada regla guarda ID, jurisdicción, edición/fecha de vigencia, fuente y apartado, uso del edificio, condiciones de aplicación, unidades/tolerancias, evidencia geométrica y cobertura. Solicitar los datos que falten: uso, obra nueva/reforma, ubicación y otras condiciones pertinentes. Diferenciar aprobado, incumplimiento detectado, no aplicable y no evaluable. Mantener capas autonómicas/municipales cuando correspondan; no asumir que CTE agota toda la normativa ni que existe una norma internacional única.

Mostrar incidencia sobre plano y 3D con explicación y enlace. La herramienta ayuda a revisar; no emite por sí sola certificación de cumplimiento, seguridad estructural, incendios o accesibilidad. Revisión por técnico competente y casos de referencia antes de publicar paquetes normativos.

Cierre: reglas probadas en casos válidos, inválidos, frontera y datos insuficientes; informe exportado identifica edición y alcance. Un resultado geométrico favorable nunca se convierte en un aprobado legal general. Aprovechar los planos/CSV existentes y extender capas/leyendas por planta.

### F9 · Sistema de extensiones y copiloto opcional — prioridad 3, L

Desde 1.2, el agente puede leer el presupuesto y comparar alternativas con un permiso por envío vinculado al proveedor y al modelo. El resultado utiliza el cálculo del editor. La candidata 1.1.0 ya incluye el complemento opcional para Windows, el panel con historial por proyecto, un transporte compatible con Chat Completions y un cliente MCP Streamable HTTP. El agente usa operaciones de escena validadas y revisables. Consulta [la guía de uso](USER_GUIDE_ES.md#agente-de-proyecto). La arquitectura extensible y los adaptadores adicionales de esta fase siguen en el plan.

Depende de F1; herramientas de B/M/G/X se incorporan cuando estén listas. Tareas A01–A06: host; adaptadores; panel; contexto; transacciones; límites y aceptación.

**Instalable aparte**, ausente de la instalación base. Proponer `packages/extension-api` y `extensions/ai-copilot` con manifiesto versionado, compatibilidad, contribuciones de UI/herramientas y capacidades. El host carga solo extensiones instaladas/activadas; desinstalar retira panel/atajo/adaptadores sin impedir abrir escenas. Publicaciones exportadas no incluyen proveedor, chat, claves ni historial privado. Preferir un worker/proceso aislado y API acotada a plugins con acceso irrestricto al WebView.

Adaptadores por proveedor con contrato común para streaming, herramientas, cancelación, archivos, modalidades y uso:

- OpenAI: [Responses/function calling](https://developers.openai.com/api/docs/guides/function-calling), esquemas estrictos compatibles y validación local. La aplicación ejecuta las herramientas, no el texto del modelo.
- Anthropic: [tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview), traducir bloques `tool_use`/`tool_result` al mismo contrato de dominio.
- OpenRouter: [tool calling](https://openrouter.ai/docs/guides/features/tool-calling), comprobar capacidades del modelo/ruta y no tratar todos los modelos como equivalentes.

No fijar nombres/precios de modelos en el núcleo. Catálogo consultable y caché de capacidades; entrada manual si el proveedor lo necesita. Indicar tokens de entrada/salida/cache cuando se informen, coste estimado con tarifa/fecha y diferencia respecto a la facturación real. Presupuesto por tarea/sesión, límite de pasos, cancelación y manejo de 429/timeouts sin repetir commits.

Claves en almacén nativo de credenciales y llamadas desde un broker nativo acotado; nunca localStorage, URL, portable o visor público. El usuario elige proveedor/modelo y qué adjuntos salen del equipo. Los contenidos de archivos, nombres de malla y páginas web se tratan como datos, no como instrucciones con permisos.

Panel tipo copiloto: atajo configurable; conversación, contexto seleccionado, archivos generados agrupados por proyecto/tarea, cambios propuestos, historial y consumo. Adjuntar selección/objetos/planta, imágenes, documentos y audio según proveedor; grabación/transcripción con control explícito de micrófono. No cargar automáticamente todos los adjuntos ni toda la escena.

Contexto progresivo: resumen global pequeño → búsqueda por nombre/categoría → inspección de objetos → vista renderizada de candidatos si hace falta visión. Respuestas incluyen IDs para evitar operar sobre nombres ambiguos. Para renombrar `mesh_023`, consultar metadatos/catálogo/jerarquía; usar visión cuando aporte evidencia, guardar sugerencia/procedencia/confianza y permitir corregir ambigüedad.

Flujo de escritura: pedir → preparar cambios → vista previa en escena y resumen → aplicar según modo de autonomía elegido → un paso de deshacer. Lecturas y cambios ya autorizados no requieren diálogos repetitivos. Borrados amplios, envíos externos o acciones fuera del alcance necesitan permiso específico. Conflicto de revisión obliga a recalcular, no a sobrescribir.

Cierre: instalar/desinstalar sin afectar el núcleo; renombrar muebles en lote; crear ventilador desde receta con RPM; asociar interruptor/luz; adjuntar audio; proponer TV con el modo compatible. Todo con revisión, IDs, previsualización y undo. Pruebas falsas de proveedores para fallos/reintentos más pruebas reales optativas con claves y gasto explícitos. Sin extensión, cero solicitudes a proveedores y apertura completa de proyectos.

## 5. Primer incremento que debe implementarse a continuación

Alcance concreto: **C01–C04 + U01**, sin esperar a todas las fases.

1. Añadir registro mínimo sobre `applyEditorTransaction`; exponer descripción de herramientas sin red.
2. Migrar mover, renombrar, duplicar, borrar y sustituir a adaptadores comunes, preservando restricciones e historial.
3. Reemplazar sus controles textuales repetidos por una barra de iconos accesible, con overflow y tooltips; conservar paleta y menús.
4. Añadir preferencia de estilo persistida y tokens por Windows/Flow/macOS; desarrollar primero una pantalla completa para comparar color y densidad, después extender a todas.
5. Probar recorrido selección → transformación → sustitución → deshacer → guardar/reabrir; comprobar equivalencia de invocación UI/contrato y capturas de los tres estilos.

Esta entrega futura proporciona una mejora visible y la primera base reutilizable por el copiloto. El siguiente bloque sería B01–B05 (estados/recetas), junto con el prototipo AR X01–X03 para resolver pronto los límites de dispositivos.

## 6. Criterio de entrega transversal

Una fase termina cuando tiene datos/versionado, comandos, UI, persistencia, undo cuando corresponda, publicación compatible o límite explícito, pruebas y documentación. Los contratos de IA se desarrollan con cada función, aunque la extensión todavía no esté instalada. No convertir el plan entero en una actualización monolítica.

Las escenas de aceptación deben ser independientes de los proyectos del usuario: estancia con armario/lámpara/ventilador/TV; piso conectado; edificio de tres plantas con patio; importación grande. Conservar evidencia por commit, hardware y plataforma, separar mediciones reales de objetivos, y mantener una alternativa al perder capacidades de GPU/XR/red.
