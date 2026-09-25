# Piso, iluminación y visita inmersiva

## Investigación y decisiones · 25/09/2026

- [WebXR Device API](https://immersive-web.github.io/webxr/) requiere un contexto seguro, sesión solicitada por el usuario y referencias espaciales. Detectar capacidad real, no deducirla del nombre de las gafas. El editor WebView2 no garantiza una sesión VR; la publicación independiente es la ruta de navegador.
- [Mandos WebXR](https://immersive-web.github.io/webxr-gamepads-module/) define botones/ejes xr-standard. Consultar las fuentes de entrada de la sesión; conservar estado de pulsación y gestionar desconexión y suspensión.
- [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) ofrece raycast y consultas sobre triángulos. Usar modo indirecto para conservar índices y material bindings; no serializar BVH en el documento.
- [SketchUp](https://help.sketchup.com/es/sketchup/working-gltf-files) documenta intercambio GLB. La ruta soportada será exportar GLB desde una versión que disponga de esa opción; SKP no se convierte dentro de Atelier.
- [Unity glTFast](https://docs.unity3d.com/Packages/com.unity.cloud.gltfast@6.0/manual/ExportRuntime.html) exporta jerarquías/escenas a glTF. [Unity OpenXR](https://docs.unity3d.com/Packages/com.unity.xr.openxr@1.14/manual/index.html) es una ruta distinta para aplicaciones Unity nativas. Atelier intercambia geometría PBR y luces compatibles mediante GLB; no ejecuta scripts, shaders de Unity ni archivos .unity.
- [Tauri NSIS](https://v2.tauri.app/distribute/windows-installer/) permite un instalador Windows. La compilación y la firma son pasos distintos.

## Experiencia elegida

La unidad es una estancia editable. «Añadir al lado» une habitaciones por una medianera. «Conectar» abre una puerta coincidente en ambas caras. «Combinar» elimina la separación y conserva los muebles en su posición mundial, produciendo una única estancia que puede tener forma de L. Deshacer recupera la distribución anterior. Esto permite construir un piso por partes, sin un editor CAD.

La planta se representa por la unión de celdas rectangulares sobre un solo nivel. No se sustituye una L por su caja envolvente. Las paredes se reconstruyen del perímetro; puertas y ventanas son vacíos reales. Las dimensiones exteriores, el área y los tramos se derivan de esa definición. Escaleras, muros curvos y BIM quedan fuera de este alcance.

## Etapas y aceptación

Estado 0.5: las etapas 1–3 tienen una primera implementación comprobable, con los límites de STATUS.md. La etapa 4 dispone de la sesión WebXR básica existente, correcciones de ciclo de vida, diagnóstico de contexto/permisos/sesión y salida al navegador externo con publicación local; teletransporte, herramientas de mandos y validación física siguen pendientes. La etapa 5 entrega el instalador sin firma y una guía GLB; la comprobación dentro de Unity/SketchUp y en otro equipo sigue pendiente. No son cinco etapas terminadas.

La comparación de herramientas y la prioridad de próximas etapas están en [COMPETITIVE_RESEARCH_ES.md](COMPETITIVE_RESEARCH_ES.md). La interfaz permanece neutral: acciones y parámetros, sin mensajes comerciales.

1. **Topología y huecos.** Añadir espacios contiguos, seleccionar varios y combinar; conservar transformaciones y materiales. Inspector de tramos, puertas, ventanas y paso libre. Rechazar combinaciones desconectadas y transformaciones no compatibles con una planta horizontal.
2. **Iluminación compartida.** Ambiente/sol configurables y luminarias puntuales/focos con posición, temperatura, potencia, alcance y dirección. Guardar en proyecto y aplicar en editor, visita, publicación, PNG y vídeo. Rasterizado PBR con sombras, sin prometer iluminación global ni equivalencia con V-Ray.
3. **Recorrido.** Puntos de cámara en el espacio completo, ordenables, con interpolación reproducible y control de trayecto; el mismo plan alimenta preview y FFmpeg. No ocultar otras habitaciones al viajar entre ellas.
4. **VR.** Teletransporte a suelo con despeje corporal, giro por pasos, movimiento continuo opcional, rayos de mandos, selección/cambio de variantes y restablecimiento al salir. Diagnóstico de contexto seguro y sesión; suspensión cancela movimiento. Gafas físicas necesarias para certificar ergonomía, latencia, mando y rendimiento sostenido.
5. **Intercambio y distribución.** Guías de ida/vuelta GLB, diagnóstico honesto de formatos y luces; instalador y ejemplo de piso navegable. Unity y SketchUp solo se marcarán verificados con sus aplicaciones reales disponibles.

## Validación

Pruebas geométricas de L, pasillos, puertas enfrentadas, huecos superpuestos, conservar muebles al combinar, undo/reabrir; pruebas de colisión y BVH en huecos. Comparar cámara/luminarias en preview y salida; inspeccionar frames/FPS/resolución del MP4. Abrir publicación fuera de Tauri. No equiparar emulación XR con pruebas en gafas. No exponer el servidor local a la LAN silenciosamente; para gafas autónomas se necesita una URL HTTPS accesible y confiable.
