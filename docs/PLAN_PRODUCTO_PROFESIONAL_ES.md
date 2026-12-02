# Atelier 3D para estudios de interiorismo

La continuación de este plan en la [candidata 1.3](ESTUDIO_1_3_ES.md) recoge las decisiones sobre cotas asociativas, estudio solar, documentación y render.

## Decisión de producto

El primer cliente es un estudio que recibe un modelo de vivienda, prepara dos alternativas y necesita defender un precio frente a su cliente. Arquitectura aporta revisiones del modelo. La inmobiliaria reutiliza la presentación en móvil. El mismo documento debe conservar esas decisiones hasta el plano, la lista de referencias y el presupuesto.

## Secuencia de implementación

| Entrega | Trabajo | Criterio de aceptación |
| --- | --- | --- |
| Fiabilidad de la entrega | Conservar identidad IFC entre revisiones, dibujar tabiques libres en el plano técnico, mantener el vídeo al aplicar escenarios y respetar las UV importadas al girar texturas. | Sustituir una pared con el mismo nombre, mover otra entre dos planos y recuperar una propuesta con dos tomas. La geometría, los precios y las referencias deben coincidir al guardar y reabrir. |
| Acabados de interior | Proyección métrica para superficies IFC sin UV, metal cepillado orientable y tejido con brillo rasante. Usar el mismo material en editor y publicación. | Especificar un acabado en una pared IFC, ajustar su escala y revisar el resultado en el visor exportado. Comprobar el giro sobre un mapa que repita distinto en cada eje. |
| Propuesta comercial | Congelar la base económica de cada escenario, comparar alternativas por estancia y conservar el contexto de la revisión elegida. | Comparar dos propuestas desde una cámara común. Un cambio posterior de tarifa debe preservar la lectura histórica. Distinguir divisas y partidas pendientes de precio. |
| Primera experiencia | Abrir una vivienda de muestra con encuadre interior, iluminación lateral y dos acabados identificables con precios de demostración. | Poder explicar el cambio de acabado y su coste sin editar la escena desde cero. |
| Agente de proyecto | Panel opcional, historial local, catálogo, materiales, iluminación y cámara mediante lotes editables. Conectar proveedores y herramientas MCP desde Windows. | Preparar una estancia desde el chat, revisar los cambios, deshacerlos y recuperar la conversación. Aprobar o descartar una llamada externa y comprobar el número de ejecuciones. |
| Validación de mercado | Pilotar con tres estudios y sus viviendas. Cronometrar desde el modelo importado hasta dos propuestas compartibles. | Objetivo de producto de 30 minutos, registrar tareas bloqueadas, equipo, tamaño de escena y precio omitido. |

## Orden técnico

1. Los contratos de documento y las operaciones de dominio preceden a los controles de interfaz. Los documentos anteriores se abren con sus valores existentes.
2. Ejecutar regresiones de dominio, casos IFC reales y recorridos de navegador. El guardado del proyecto y la publicación estática forman parte de la entrega.
3. Medir paridad del acabado entre edición, presentación y foto. Reservar un ensayo con GPU y móvil físicos para los aspectos visuales y de rendimiento que el navegador automatizado no cubre.
4. Ampliar la biblioteca con referencias de fabricante autorizadas. Preparar madera direccional, lacados y baldosa con junta y despiece. Validar medidas, unidad de venta y precio con los estudios piloto.
5. Evaluar alojamiento y recepción de aprobaciones con los estudios. Antes de operar un servicio con datos de clientes hay que definir responsable, alojamiento y retención. La publicación local sigue disponible.

El [plan de evolución técnica](EVOLUTION_PLAN_ES.md) recoge los trabajos de comandos, interoperabilidad y XR. El piloto da prioridad a las operaciones necesarias para entregar una propuesta de obra.

## Alcance incorporado en la candidata 1.1.0

- **Intercambio IFC.** El convertidor conserva el GlobalId. La reimportación distingue la sustitución de un elemento de un cambio de número STEP y comprueba la pertenencia de las mallas. Los proyectos históricos pueden requerir una decisión de correspondencia.
- **Plano, vídeo y acabados.** El plano técnico proyecta la huella transformada del tabique en su planta. El CSV y la leyenda de superficies distinguen su área por cara. Aplicar una propuesta conserva el montaje y sus recursos. Una referencia de vídeo incompatible detiene la operación y permite seguir comparando. Girar un mapa mantiene las repeticiones del original.
- **Materiales presupuestables.** Proyección métrica en caras IFC sin UV, metal con anisotropía orientable, tejido con brillo rasante y junta cerámica de 0 a 20 mm. La ficha de suministro por material admite fabricante, referencia, unidad, cantidad manual por instancia y precio opcional. El presupuesto, el PDF y el CSV distinguen el suministro de las tarifas generales. La foto progresiva aproxima el cepillado mediante un reflejo uniforme.
- **Revisión comercial.** Los escenarios nuevos guardan su configuración presupuestaria. El comparador presenta subtotales por estancia y el total con impuestos. La publicación con precios es optativa. El estudio emite una revisión, el visitante descarga su elección y el estudio incorpora el archivo al proyecto. La validación comprueba proyecto, revisión, escenario e importe.
- **Muestra guiada.** Salón Serena abre a la altura de los ojos, con luz lateral. Dos tapicerías tienen precios ilustrativos de 1.450 y 1.720 EUR. El flujo sirve para contrastar la muestra en el visor y seguir la elección hasta la entrega económica.

La [guía de uso](USER_GUIDE_ES.md#propuestas-profesionales-11) describe el recorrido. Quedan como trabajo de campo la revisión física de las muestras y el piloto con tres estudios. La persona que prepara la oferta sigue eligiendo dónde alojar los archivos estáticos y cómo recibir la respuesta del cliente.


## Hitos incorporados en la candidata 1.2.0

| Hito | Resultado y cómo comprobarlo |
| --- | --- |
| Explicar el cambio de precio | En Salón Serena, comparar Lino natural y Terciopelo verde, abrir las partidas que cambian y filtrar por estancia. El sofá explica los 270 EUR de diferencia. El comparador y las herramientas de consulta del agente leen la misma propuesta y desglosan el subtotal, los impuestos y las partidas pendientes. |
| Consultar al proveedor elegido | Autorizar el presupuesto para una consulta, revisar los importes calculados por Atelier y enviar el siguiente mensaje con el permiso desactivado. El historial conserva la respuesta para el estudio. Las consultas comerciales quedan ligadas al destino y modelo seleccionados y sus mensajes quedan fuera del contexto que se reenvía. |
| Editar una medianera | Insertar una puerta y una ventana en un mismo tramo, ajustar cotas, editar desde la estancia contigua y deshacer. Comprobar la geometría y que solo hay un marco u hoja por carpintería física al guardar y volver a abrir. |

## Próxima decisión de producto

El [guion del piloto con tres estudios](PILOTO_ESTUDIOS_1_2_ES.md) permite comprobar si una vivienda importada se puede convertir en dos propuestas defendibles en 30 minutos. Registrar el tiempo hasta la primera propuesta, correcciones manuales de colocación, partidas sin precio y diferencias entre la muestra física y la imagen. Un recorrido automatizado con la vivienda de muestra verifica funciones. El tiempo de trabajo de una persona se mide en el piloto.

Usar las incidencias del piloto para decidir entre referencias de fabricante con medidas verificadas, huecos en muros independientes y mejoras de presentación. La siguiente mejora comercial candidata consiste en valorar una carpintería compartida una sola vez y explicar cómo se reparte entre las dos estancias. El piloto debe definir si se factura por unidad y qué superficies se descuentan. Hoy la tarifa general de pared usa superficie bruta.
