# Ensayos de Atelier 3D 1.3.0

## Guiado de caminos en un interior con emisor oculto

En Edge 158 e Intel Iris Xe, ambos métodos renderizaron la misma escena de luz indirecta a 80 × 80, con cinco rebotes, tres semillas reservadas y dos referencias independientes de 2.048 muestras por píxel. Las métricas se calculan sobre RGB lineal. Las imágenes de muestra comparten exposición. [Informe por semilla y huellas de las fuentes](guiado-interior.json).

| Medición | Estándar | Cascadas |
| --- | ---: | ---: |
| Primera imagen del calentamiento de cada método | 24,75 s | 30,26 s |
| Preparar la escena, tras calentar el controlador | 206,9 ms | 322,3 ms |
| Error RGB (RMSE), ocho muestras por píxel | 0,51786 | 0,52603 |
| Muestras por píxel completadas en diez segundos | 945 | 937 |
| Error RGB (RMSE), diez segundos | 0,05305 | 0,05456 |
| Percentil 99 del error por píxel, diez segundos | 0,23473 | 0,21938 |
| Máximo del error por píxel, diez segundos | 0,85186 | 1,06285 |

A tiempo fijo, el guiado elevó el RMSE un 2,85 % y redujo el percentil 99 un 6,54 %. El máximo empeoró. Se descartó cualquier muestra cuya lectura terminara después del límite de diez segundos. Los costes de preparación y lectura forman parte de ese presupuesto. Los resultados de tratamientos son medianas de tres semillas. El calentamiento previo ya había compilado los programas. La primera imagen corresponde a una observación por método. Los tiempos de primera imagen muestran el coste de entrada de cada método.

El ensayo de iluminación blanca uniforme en SwiftShader produjo medias de 0,95647 y 0,95990 a seis muestras por píxel. Es una comprobación de energía para ese material y ese entorno. [Prueba de energía](furnace.json) · [Captura del control en el editor](foto-cascadas-interfaz.png).

## Guiado con luz de ventana

El segundo ensayo usa una abertura de 2,24 × 1,45 m hacia un cielo HDR asimétrico. Emplea el mismo shader, cámara, adaptador, cinco rebotes, tres semillas y referencia de 4.096 muestras. [Datos por semilla y referencia](guiado-ventana.json) · [Comparación visual de las dos escenas](Comparacion-guiado.png).

| Mediana | Estándar | Cascadas |
| --- | ---: | ---: |
| Preparación con el controlador caliente | 228,8 ms | 296,0 ms |
| Error RGB (RMSE), ocho muestras por píxel | 0,064850 | 0,087505 |
| Muestras por píxel en diez segundos | 930 | 915 |
| Error RGB (RMSE), diez segundos | 0,006582 | 0,011338 |
| Percentil 99 del error por píxel, diez segundos | 0,02139 | 0,03765 |
| Máximo del error por píxel, diez segundos | 0,03626 | 0,06567 |

En esta escena el guiado elevó el RMSE un 34,94 % a ocho muestras y un 72,25 % a igual tiempo. El modo estándar sigue siendo el predeterminado. Las cifras de los dos ensayos proceden de una sola GPU integrada a baja resolución. Una prueba posterior con cámaras y proyectos nuevos permitirá evaluar mejoras en la distribución angular y la selección de sondas.

## Cambio de resolución y trabajo de estudio

Windows 11 x64, Core i7-12700H, 16 GB de RAM, Edge 158 e Intel Iris Xe a través de ANGLE D3D11. La instantánea 1.2 y la candidata 1.3 usaron el mismo banco y la misma geometría. El banco rasteriza a 640 × 360 y compara el coste de pasar de 160 × 90 a un PNG de 320 × 180 en el modo fotográfico estándar. Hubo cinco calentamientos y 24 repeticiones de las operaciones de editor. Para fotografía hubo un calentamiento y tres repeticiones. [Datos 1.2](estudio-1.2.json) · [Datos 1.3](estudio-1.3.json).

| Operación, mediana | 1.2 | 1.3 |
| --- | ---: | ---: |
| Preparaciones de geometría para dos tamaños | 2 | 1 |
| Segunda resolución hasta PNG disponible | 701,9 ms | 124,8 ms |
| Primera vista previa | 716,4 ms | 800,8 ms |
| Rasterización, tiempo de GPU | 1,882 ms | 1,837 ms |
| Envío de comandos de rasterización, tiempo de CPU | 0,900 ms | 0,900 ms |
| Cálculo de planta CAD | 1,70 ms | 1,70 ms |
| Edición de una puerta | 3,50 ms | 3,50 ms |

La mejora reproducida afecta al cambio de resolución de una captura ya preparada. La primera vista previa de la candidata tardó 84,4 ms más. Las medianas de edición de puerta y cálculo de planta coinciden a la precisión indicada.

## Filtro Vulkan al guardar la foto

NVIDIA GeForce RTX 3070 Ti Laptop GPU con controlador Vulkan NVIDIA. Imagen RGBA8 de 1280 × 720 con dos tonos, una transición y ruido de semilla fija. Tres calentamientos, diez repeticiones e intensidad de 0,65. [Datos Vulkan](vulkan.json).

| Medición | Resultado |
| --- | ---: |
| Inicialización del dispositivo, una vez | 3.938 ms |
| Dos pasadas, mediana GPU | 0,224 ms |
| Subida de píxeles, filtro y lectura, mediana | 4,182 ms |
| Decodificar PNG, filtrar y volver a codificar, mediana | 184,76 ms |
| RMSE respecto a los valores conocidos, escala 0–255 | 11,20 → 5,28 |

Se comprobó la conservación del alfa y la transición entre los tonos. El error en esta imagen sintética mide la acción del posfiltro. La comparación de guiado usa el búfer lineal antes de filtrar.

## Verificación de entrega

Se construyeron el editor Windows x64 y su complemento opcional. Se extrajo el instalador NSIS y se comprobó que contiene el ejecutable construido, el marcador de tipo NSIS esperado, el mismo codificador de vídeo y la huella SHA-256 del complemento. Los binarios de esta candidata carecen de firma Authenticode. Esta comprobación local cubrió el contenido del instalador. El flujo de distribución de GitHub ejecuta la prueba de instalación en un perfil Windows limpio. [Huellas de los binarios](SHA256SUMS.txt).

La suite de producto ejecutó 207 pruebas unitarias en 50 archivos. Rust pasó 39 pruebas, incluidas las dos de apertura de proyectos portables que requieren archivos de entregas anteriores. Pasaron TypeScript, ESLint, Clippy, la verificación de producción de los 109 modelos y la codificación y decodificación H.264/AAC. La aceptación final en Edge pasó 21 de 21 casos en 13 archivos de prueba. Incluyó guardar y reabrir el método de Foto HD, cotas asociativas, estudio solar, redacción y privacidad del cuaderno, Word/PDF, IFC, publicación y flujos del agente. Una prueba adicional de la captura mediante cascadas guardó un PNG real de 640 × 360. El transporte del agente y MCP se verificaron contra servidores locales de prueba.

## Capturas del editor

[Cuaderno del estudio](cuaderno-serena.png) · [Cotas y estudio solar](cotas-solares.png) · [PNG de la captura de Foto HD](foto-cascadas.png)
