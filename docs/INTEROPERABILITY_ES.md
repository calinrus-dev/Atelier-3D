# Intercambio de escenas

Atelier 0.5 importa GLB 2.0 estático y glTF con sus recursos locales. Mantiene jerarquía, matrices, materiales compatibles y luces puntuales de KHR_lights_punctual. Una escena importada puede ser un piso completo; no necesita convertirse a estancias paramétricas para visualizarse y editar sus modelos. La geometría fusionada no se separa automáticamente en habitaciones o muebles.

## SketchUp

La [documentación oficial](https://help.sketchup.com/es/sketchup/working-gltf-files) describe GLB como formato de intercambio. En una versión que ofrezca esa opción, exporta el modelo a GLB y usa **Importar GLB** en Atelier. Comprueba con una medida conocida de un metro, orientación del suelo, texturas y transparencia. Trabaja con una copia del original. El archivo SKP y los complementos de render no se ejecutan en Atelier.

No se ha probado una exportación desde una instalación real de SketchUp en este equipo. Un GLB válido no demuestra fidelidad de todas las funciones de SketchUp.

## Unity

La ruta documentada es [glTFast — Export](https://docs.unity3d.com/Packages/com.unity.cloud.gltfast@6.0/manual/ExportRuntime.html): instalar el paquete compatible con la versión del proyecto, exportar la jerarquía seleccionada con GameObjectExport y guardar como GLB. Importar el GLB en Atelier y verificar escala, ejes, materiales y luces. El exportador concreto puede requerir habilitar su soporte de exportación y ajustes de lectura de texturas.

No se convierten proyectos .unity/.unitypackage, MonoBehaviours, shaders propios, prefabs con lógica, iluminación horneada específica del motor ni datos BIM. No se ha ejecutado Unity en este equipo para verificar ese flujo. OpenXR de Unity corresponde a una aplicación Unity nativa, no a añadir un paquete al editor Tauri.

## Comprobaciones y límites actuales

- GLB debe integrar sus dependencias; el importador de glTF resuelve recursos locales mediante la ruta de importación existente.
- Se rechazan extensiones requeridas desconocidas, animaciones y skins. Meshopt está soportado; no se promete compatibilidad con cualquier exportador.
- Las luces creadas en Atelier conservan su orientación y presupuesto de sombras en la publicación. Las luces de terceros pueden requerir ajuste de exposición y no traen iluminación global.
- Editor y publicación se prueban con el mismo documento y recursos. El vídeo usa el recorrido y las luces de ese documento; no captura la pantalla.
- Firmar el instalador requiere un certificado del titular. La entrega actual genera NSIS sin firma y no incluye FFmpeg.

Una compatibilidad se marcará verificada cuando exista un archivo de referencia exportado desde la aplicación y versión concreta, con comparación de medidas, materiales, luces y jerarquía. El plan de adaptadores SKP/IFC/FBX permanece pendiente.
