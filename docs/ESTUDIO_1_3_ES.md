# Atelier 3D 1.3 · del plano a la entrega

## Decisiones de producto

SketchUp LayOut permite acotar un modelo y conservar la referencia al editarlo. Twinmotion permite trabajar con entornos y seleccionar el trazado de caminos para la presentación. Para un estudio que ya usa una de esas herramientas, la pregunta es cuánto trabajo debe repetir cuando el cliente mueve una pieza. En Atelier la prioridad es que ese cambio llegue al plano y a la entrega y que el equipo pueda revisar los escritos que redacte el agente. [Cotas de LayOut](https://help.sketchup.com/en/layout/marking-dimensions) · [Interfaz de Twinmotion](https://dev.epicgames.com/documentation/en-us/twinmotion/overview-of-the-twinmotion-user-interface).

| Flujo | Implementación en 1.3 | Criterio de aceptación |
| --- | --- | --- |
| Mover mobiliario y emitir un plano | Cotas 3D y en planta con puntos mundiales o locales al objeto, unidades y desfase. | Tras mover el objeto, guardar y reabrir, la misma distancia debe figurar en el editor, la publicación y el plano PDF. |
| Comparar cómo entra el sol | Posición solar por orientación del proyecto, coordenadas, fecha, hora y desfase UTC. Suelo exterior para recibir sombras. | La sombra sigue el estudio en editor, visor y fotografía. La publicación recibe los parámetros de iluminación y omite la localización privada. |
| Redactar la memoria | Cuaderno privado, notas, encargos y memorias editables. Borradores revisables en el chat y salida Word/PDF personalizada. | El estudio puede descartar un borrador, aprobar otro, exportarlo y reabrirlo. El texto privado debe quedar fuera del visor y de los turnos posteriores. |
| Pasar del borrador a foto | Reutilizar la geometría acelerada al cambiar resolución. Guiado opcional de rebotes en la foto y reducción de ruido Vulkan al guardar. | Comparar a iguales muestras y a igual tiempo contra referencia lineal. Medir aparte el filtro, la transferencia y la codificación PNG. |

## Adaptación de RCPG

El método de Ikkala, Jääskeläinen y Mäkitalo usa cascadas de radiancia en espacio mundial y una distribución que tiene en cuenta la dispersión del material. Su artículo presenta cotas para definir los intervalos y evalúa su implementación en tiempo real. [Artículo y materiales de los autores](https://webpages.tuni.fi/vga/publications/RCPG.html) · [Ficha de la Universidad de Tampere](https://researchportal.tuni.fi/en/publications/rcpg-real-time-product-path-guiding-using-radiance-cascades/).

La adaptación de Atelier se prepara al iniciar una foto estática WebGL2. Dos rejillas muestrean la radiancia a distancias cercanas y lejanas usando el BVH de la escena. La propuesta direccional aproxima la radiancia incidente multiplicada por el coseno de un receptor difuso. La caché estima un rebote de luz de las luminarias y las mallas emisivas visibles. La contribución de estas últimas se aproxima mediante puntos de sus triángulos ponderados por área y emisión, con comprobación de visibilidad en el BVH. El shader combina esa propuesta con el muestreo del material. El integrador evalúa la densidad combinada en la continuación y en el muestreo directo de emisores y entorno.

Esta versión discretiza direcciones y normales, estima un rebote iluminado para la caché y usa una aproximación al intervalo. La tabla direccional de 864 KiB contiene 64 sectores de igual ángulo sólido para 26 orientaciones. En los rebotes elegibles se reserva la mitad de las muestras al método estándar. El vidrio, los espejos, los materiales con lóbulos complejos y las normales escaladas conservan el muestreo habitual. Para preparar la guía se aproximan las texturas por el color del material y se trata el primer obstáculo como opaco. El trazador evalúa los materiales y texturas del proyecto en el cálculo final. La caché permanece fija durante la captura. El agente y el selector de Foto HD comparten la preferencia del proyecto. El agente prepara la próxima foto con una operación revisable y el usuario inicia la captura. El artículo desarrolla una representación y unos límites más generales. Las cifras publicadas por sus autores corresponden a su propio motor.

### Cómo reproducir

Desde la raíz, con las dependencias del repositorio instaladas y Edge en Windows:

```powershell
npm.cmd run bench:studio -- --graphics hardware --out estudio.json
npm.cmd run bench:guiding -- --scene emitter --graphics hardware --reference-spp 2048 --fixed-spp 8 --budget-ms 10000 --seeds 98317,107033,1000003 --size 80 --images fotos-emisor --out emisor.json
npm.cmd run bench:guiding -- --scene window --graphics hardware --reference-spp 2048 --fixed-spp 8 --budget-ms 10000 --seeds 98317,107033,1000003 --size 80 --images fotos-ventana --out ventana.json
cargo run --locked --release --manifest-path apps/desktop/src-tauri/Cargo.toml --example photo_vulkan_bench
```

El ensayo de guiado usa un interior con emisor oculto o una estancia con ventana a un cielo HDR asimétrico. Mide el error RGB en radiancia lineal antes de la exposición y de aplicar filtros. El informe conserva el adaptador, las semillas y los tiempos. El ensayo Vulkan usa una imagen RGBA con referencia analítica para medir el filtro bilateral de dos pasadas y comprobar el alfa.

## Resultado de la candidata

En Intel Iris Xe y Edge, con tres semillas, cinco rebotes y referencia de 4.096 muestras por píxel a 80 × 80, el integrador estándar obtuvo menor RMSE en ambas escenas. A diez segundos, en el interior con emisor oculto el error pasó de 0,05305 a 0,05456 con cascadas (+2,85 %), aunque mejoró el percentil 99. Con ventana y cielo HDR pasó de 0,006582 a 0,011338 (+72,25 %). La propuesta experimental sigue disponible para comparación. La opción predeterminada es Estándar.

En Foto HD estándar la reutilización del BVH redujo el tiempo mediano al segundo PNG de 701,9 a 124,8 ms en la prueba de cambio de resolución. El tiempo de la primera vista previa pasó de 716,4 a 800,8 ms. En la RTX 3070 Ti Laptop el posfiltro Vulkan empleó 0,224 ms de GPU y 4,182 ms incluyendo transferencias, para una imagen de prueba de 1280 × 720.

Los informes incluyen los datos por semilla, las imágenes de comparación, el ensayo Vulkan y los tiempos de CAD y fotografía. [Evidencia 1.3.0](evidence/1.3.0/README.md).

## Siguientes hitos propuestos

1. **Calibrar el guiado con proyectos reales.** Medir cuántos rebotes aprovechan el guiado y dónde las sondas atraviesan paredes. Evaluar la interpolación con visibilidad y una mezcla adaptativa con la BSDF, con nuevos interiores mixtos y exteriores HDR en GPU integrada y dedicada. Incluir superficies brillantes, percentiles de error por región y latencia hasta la primera imagen. Con esos resultados se puede decidir si conviene seleccionar el muestreo automáticamente por escena.
2. **Llevar una primera escena de referencia al trazador Vulkan.** Usar las mismas cámaras, materiales y luces en ambos renderizadores. Comparar imagen lineal y memoria primero. Medir después intersecciones aceleradas en hardware compatible. La entrega 1.3 utiliza Vulkan para el posprocesado de fotos.
3. **Vincular las revisiones del estudio.** Añadir referencias de una memoria a una cota, estancia o vista con UUID y revisión, y señalar qué párrafos necesitan revisión al modificar el diseño. Probarlo de extremo a extremo con un plano acotado y dos alternativas comerciales.
4. **Ampliar CAD y exteriores según esos ensayos.** Priorizar referencias topológicas persistentes tras la remodelación, cadenas de cotas, perfil de terreno y vegetación por instancias. Medir el tiempo hasta el plano actualizado, el peso de la publicación y el rendimiento en la GPU integrada.
