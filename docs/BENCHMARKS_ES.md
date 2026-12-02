# Medición de CAD y render

La [evidencia de 1.3.0](evidence/1.3.0/README.md) recoge los resultados, las imágenes y los informes JSON de la candidata para Windows.

Ejecuta estos comandos desde una copia con las dependencias de desarrollo instaladas. Para comparar dos versiones usa el mismo runner y dos copias del producto, cada una con su `npm ci`. El runner inicia Vite en un puerto local libre y cierra su perfil de navegador al terminar. En Windows usa Edge instalado de forma predeterminada. Para usar Chromium de Playwright, instala su navegador y añade `--channel chromium`.

```powershell
npm run bench:studio -- --project "../atelier-1.2" --graphics hardware --out mediciones/1.2.json
npm run bench:studio -- --project "." --graphics hardware --baseline mediciones/1.2.json --out mediciones/1.3.json
```

El informe identifica CPU, adaptador gráfico, sistema, navegador, dependencias, versión del producto y huella del script de medida. `--graphics hardware` comprueba el adaptador expuesto por WebGL. `--graphics software` fuerza SwiftShader y `auto` registra el adaptador detectado. Si cambian el entorno, el contenido de la escena, el método o las opciones, se guarda la medición y se señala que la referencia es incompatible con código de salida 2. Cierra otras cargas gráficas y conserva el modo de alimentación entre ensayos.

| Medida | Trabajo medido |
| --- | --- |
| `cadPlanMs` | Reconstrucción del modelo de muros para veinte estancias contiguas. |
| `cadDoorEditMs` | Inserción real de una puerta en medianera, con validación y actualización arquitectónica. |
| `sceneBuildMs` | Reconstrucción de Salón Serena con el recurso GLB en caché. El JSON contiene el SHA-256 del archivo. |
| `rasterSubmitMs` | Tiempo transcurrido en el hilo del navegador al preparar y enviar el fotograma de 640 × 360. |
| `rasterGpuMs` | Tiempo del fotograma en el dispositivo mediante `EXT_disjoint_timer_query_webgl2`. Se descartan consultas inválidas y se informa de cuántas llegaron. |
| `photoResizeReadyWallMs` | Desde el cambio de tamaño hasta que la sesión vuelve a estar preparada. |
| `photoResizeToPngWallMs` | Desde el cambio de tamaño hasta obtener un PNG real a 320 × 180, con al menos una muestra completa. |
| `photoPreparations` | Número de preparaciones para una vista a 160 × 90 y su salida a 320 × 180. |

El caso de estudio descarta cinco iteraciones de calentamiento y conserva 24 por defecto. La foto descarta una ejecución y mide tres. Cada serie incluye los valores originales, mediana, percentil 95, desviación absoluta mediana y extremos. Con tres fotos el percentil 95 corresponde al máximo observado. Los tiempos raster y de GPU describen un fotograma controlado, sin interacción, sincronización vertical ni una estimación de FPS del editor.

## Comparar el guiado de trayectorias

```powershell
npm run bench:guiding -- --graphics hardware --out mediciones/guiado.json --images mediciones/guiado
npm run bench:guiding -- --scene window --graphics hardware --out mediciones/ventana.json --images mediciones/ventana
```

El ensayo utiliza un interior cerrado con una luminaria empotrada, un tabique en L que la oculta y materiales difusos que reflejan la luz. Mantiene constantes la geometría, los cinco rebotes, la resolución y la cámara. Compara el muestreo BSDF con el muestreo guiado por caché de radiancia. El posproceso Vulkan de las fotografías queda fuera de esta medición.

El segundo escenario, `--scene window`, conserva la cámara y las dimensiones de la habitación. La luz entra únicamente desde una panorámica Radiance HDR sintética de 64 × 32 por un hueco de 2,24 × 1,45 m en el muro izquierdo. Un foco cálido en el cielo exterior hace que la radiancia varíe con la orientación. Se publica la huella de los bytes del HDR generados e importados por el cargador del estudio.

- **Referencia**. Promedio lineal de dos renders BSDF independientes de 1024 muestras por píxel cada uno. Se publican ambas semillas, el desacuerdo RMSE entre las referencias y la luminancia media. El informe indica si el total de la referencia supera las muestras de todos los ensayos. Aumenta `--reference-spp` si la imagen de referencia sigue siendo demasiado ruidosa.
- **Muestras fijas**. Cada método acumula ocho muestras completas con cada una de tres semillas emparejadas. El medidor espera la terminación de GPU. Informa preparación, milisegundos por muestra y RMSE RGB lineal frente a la referencia.
- **Picos de error**. También se calcula la raíz del error cuadrático medio de los tres canales de cada píxel, y se informan el percentil 99 y el máximo de esos valores. Los hashes SHA-256 identifican las fuentes del renderer, las dos imágenes lineales de referencia y su promedio RGBA32F de abajo arriba. Las versiones del path tracer y del BVH se registran en `provenance`.
- **Tiempo fijo**. El plazo de tres segundos empieza antes de construir el renderer. Después de cada muestra completa se lee la radiancia y se conserva la última imagen disponible dentro del plazo. El informe indica coste de lecturas, instante de esa imagen, tiempo real de parada y máxima duración observada de un paso. Un paso que termine tarde no contribuye al resultado. Cuando falta tiempo para completar la primera muestra, se registran cero muestras y RMSE nulo.
- **Orden**. Se calientan ambos métodos y se registra el tiempo hasta su primera muestra en este proceso. El orden BSDF/guiado se alterna entre semillas. Las opciones `--seeds`, `--fixed-spp`, `--budget-ms` y `--size` quedan registradas en el JSON. Las PNG opcionales usan la misma transformación de visualización para las tres imágenes. El RMSE se calcula antes de esa transformación.

Si un controlador agota la espera de compilación o falla la captura, el comando termina con error. Su JSON registra la fase, el adaptador identificado, la configuración, el tiempo transcurrido y el diagnóstico. El formato `atelier-benchmark-error` distingue ese intento de una medición completada.

Contrasta las dos modalidades y sus valores por semilla. Una reducción del error a muestras fijas puede coexistir con menos muestras completadas dentro del plazo, especialmente si el coste inicial de las sondas domina la sesión.
