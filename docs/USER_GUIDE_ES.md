# Guía de uso · Atelier 3D

## Estudio y Foto HD en 1.3

- En **Vistas → Medir y seccionar**, selecciona dos puntos del modelo o usa **Cota por coordenadas**. Para que un extremo siga un objeto, elige ese objeto como referencia. Las cotas de planta se miden en horizontal. Si borras el objeto, vuelve a asignar el extremo marcado como perdido.
- En la iluminación del proyecto, abre el estudio solar, introduce las coordenadas, la fecha y hora locales, el desfase UTC que corresponda a esa fecha y la orientación del norte. Activa el suelo exterior y pulsa **Aplicar posición solar**. Puedes guardar una propuesta de la iluminación y volver al sol manual.
- Abre **Cuaderno** en la barra superior. Crea una nota o una memoria y ajusta estudio, destinatario, color de acento y papel. **Exportar Word** conserva texto editable. **Exportar PDF** pagina el documento para entregar. El cuaderno se guarda en el proyecto de autor. La publicación para el cliente omite sus escritos.
- Desde el chat puedes pedir «Redacta un borrador de memoria con las estancias y las cámaras del proyecto». Revisa el lote antes de aplicarlo. Para consultar o modificar escritos existentes, activa **Compartir textos del cuaderno en este envío** con el proveedor elegido. El permiso caduca tras el envío.
- En **Exportar → Foto HD → Muestreo de luz**, selecciona **Cascadas de radiancia · experimental** antes de iniciar la captura. El proyecto recuerda el método y también puedes pedir al agente «Prepara la próxima Foto HD con cascadas de radiancia». Tras aprobar el cambio, inicia la captura desde el panel. Usa el mismo encuadre y tiempo para comparar. **Nueva captura** permite cambiar de método. Al cambiar únicamente la resolución se conservan la geometría preparada y las sondas, y la imagen empieza a acumular muestras del nuevo tamaño. En Windows, **Reducir ruido al guardar (Vulkan)** aplica un filtro de intensidad regulable al PNG.

## Comparar presupuestos y editar carpinterías en 1.2

**Explicar un presupuesto.** En **Propuestas → Escenarios**, compara dos alternativas y despliega **Partidas que cambian**. Elige una estancia para ver qué elemento se añadió, se retiró o cambió de cantidad o precio. Los subtotales de estancia son antes de impuestos. El total de cada propuesta incluye los impuestos de las partidas con precio. Una partida pendiente sigue figurando como pendiente. Si hay dos monedas, cada propuesta utiliza la suya. En capturas antiguas que carecen de condiciones económicas guardadas, el comparador indica que está usando las actuales del proyecto.

**Consultar al agente.** Selecciona tu proveedor, marca **Compartir presupuesto en este envío** y pregunta «Compara Lino natural con Terciopelo verde por estancia. ¿Qué partida explica la diferencia y cuánto cuestan ambas?». El agente consulta los mismos datos que el comparador. La tarjeta **Importes del proyecto** muestra la lectura directa del editor. La casilla autoriza una consulta de lectura para el proveedor y el modelo elegidos. Durante ese turno se suspenden las ediciones de escena y las herramientas MCP. La conversación económica queda visible en el historial local. Para una pregunta de seguimiento, vuelve a activar la casilla y el agente consultará la revisión abierta. Las notas internas, las referencias de compra y los datos de contacto quedan fuera del desglose que prepara esta herramienta.

**Puertas y ventanas.** Selecciona una estancia paramétrica y abre **Puertas y ventanas**. Elige el tramo de pared y el tipo de hueco. **Buscar espacio libre** sitúa automáticamente la carpintería en un intervalo disponible. Para usar una cota concreta, desmarca la opción e introduce la **Distancia al inicio** en metros. Añade el hueco, ajusta ancho, alto y antepecho, y consulta la distancia al final. En una medianera que Atelier reconoce entre estancias alineadas de la misma planta y altura, el cambio se aplica a ambas caras con una sola carpintería. Puedes editarla desde cualquier lado y deshacer la operación. En el chat de edición también puedes pedir «Añade una puerta de 90 cm a 40 cm del inicio del muro norte». Los muros independientes dibujados como sólidos y la geometría importada requieren su propio flujo de modelado.

## Agente de proyecto

1. Abre un proyecto y pulsa **Agente** en la barra superior. En Windows, **Instalar complemento** abre un selector. Elige el archivo `atelier-agent.exe` que acompaña a esta versión. Atelier comprueba que corresponde a su compilación. **Ocultar agente** devuelve el inspector al lateral. Puedes recuperar el chat desde el mismo botón.
2. En **Conexiones → Nueva conexión**, elige **Proveedor de IA**. Escribe la URL completa de Chat Completions, el identificador de un modelo con llamadas a herramientas y, si el proveedor la requiere, su clave. También admite un servicio en localhost. Selecciona la conexión en el chat. La aplicación guarda la clave bajo tu usuario de Windows. Al enviar un mensaje, el proveedor recibe la conversación reciente y el contexto que pida de la escena.
3. Prueba «Crea un salón de 6 × 5 m, amuéblalo con una mesa de centro y un sofá de catálogo, añade una luz cálida y guarda una vista desde la entrada». El agente puede consultar dimensiones, identificar materiales por ranura, crear estancias, duplicar piezas, ajustar su posición, colocar luces, definir cámara y guardar propuestas. **Adjuntar vista** permite enviar una imagen de la cámara actual con ese mensaje a un modelo con visión.
4. Abre **Ver detalles** en el lote. **Aplicar cambios** deja las piezas, los materiales y las luces editables. Un solo **Deshacer** revierte ese lote. Si editas el proyecto mientras revisas una propuesta, el agente debe prepararla con la revisión actual. Puedes descartar o cancelar desde el chat.
5. Para conectar una herramienta externa, añade una conexión **MCP · Streamable HTTP** con la URL del servidor y el token si lo requiere. En el chat, despliega **Herramientas MCP** y marca los servidores que quieras usar. Revisa el nombre y los argumentos antes de **Autorizar llamada**. Deshacer en Atelier actúa sobre la escena local. Los efectos de una llamada externa dependen del servidor.
6. **Nuevo chat** empieza una conversación en el proyecto abierto. **Historial de chats** recupera las anteriores en ese equipo. El historial y las conexiones se guardan fuera del proyecto y de las propuestas para clientes. En **Conexiones** también puedes quitar credenciales o desinstalar el complemento.

## Propuestas profesionales 1.1

1. En **Inicio → Plantillas → Salón Serena**, confirma la importación con los ajustes iniciales. Abre **Propuestas → Escenarios**. La cortina compara Lino natural y Terciopelo verde desde la misma cámara. Los 270 EUR de diferencia corresponden al sofá de muestra.
2. En un proyecto propio, selecciona una superficie y abre **Apariencia**. Puedes cargar mapas en muros IFC sin UV, orientar el cepillado, ajustar el brillo textil o indicar la junta de una baldosa en milímetros. En **Suministro de acabado**, introduce referencia, fabricante, cantidad por instancia, unidad y precio. Revisa las partidas sin precio antes de emitir la oferta. Las tarifas generales por superficie se suman al suministro.
3. En **Escenarios**, guarda cada alternativa con su nombre. Las nuevas propuestas guardan geometría, materiales y tarifas. El comparador muestra los importes por estancia antes de impuestos y el total de cada opción. En escenarios creados con versiones anteriores, las tarifas proceden del proyecto actual.
4. En **Exportar**, activa **Publicar propuestas con precios**, indica el nombre del estudio y genera el configurador. Aloja la carpeta estática por HTTPS para que el cliente pueda abrirla desde un móvil. En el visor elige la propuesta, revisa su importe y pulsa **Descargar mi elección**. El visitante devuelve ese archivo al estudio por el canal acordado.
5. En **Escenarios → Elección del cliente**, importa el archivo devuelto. Atelier verifica que corresponde a una revisión emitida y que la propuesta sigue coincidiendo. Desde aquí puedes aplicar la propuesta o exportar su presupuesto y referencias. El justificante identifica la alternativa y su revisión. La identificación del visitante corresponde al canal que acuerde el estudio.

## Novedades 0.6 · Navegación y licencia

**Ayuda** permite buscar acciones y cambiar sus atajos: pulsa la combinación actual y después la nueva. Avisa si está ocupada; Esc cancela. **Restablecer todos los atajos** recupera los originales. Los cambios se guardan en este equipo y las pistas se actualizan.

En el visor, arrastra con el botón derecho para girar; Mayús+derecho desplaza. Clic derecho sin mover abre el menú. La rueda acerca/aleja. Configuración → Navegación permite elegir gesto, sensibilidad, velocidad de zoom, suavizado y zoom hacia el cursor. El perfil touchpad conserva desplazamiento con dos dedos y pinch.

En **Recorrer**, WASD/flechas caminan y arrastrar con cualquier botón mira. Mayús acelera. Ajustes de recorrido permite cambiar velocidad y locomoción XR. En navegador hay **Mirada libre** para capturar el ratón y Esc para liberarlo; en escritorio utiliza arrastre. Las teclas actúan cuando el visor tiene el foco.

En XR, el modo predeterminado apunta con el gatillo izquierdo y teletransporta al soltar solo si aparece un destino válido. La palanca derecha gira por pasos. Puedes elegir caminar con la izquierda y giro continuo. La altura procede del seguimiento físico. Estos controles están implementados; falta validarlos con un dispositivo real.

La activación se consulta en **Configuración → Licencia**. Abre un archivo firmado para este equipo. Instrucciones del generador y renovación: [Licencias](LICENSES_ES.md).


## Piso completo

Abre `piso.atelierproj` con **Abrir proyecto portable** en Inicio. Incluye salón, cocina, pasillo, dormitorio y baño, con un recorrido de vídeo editable. Es un ejemplo de escala y funcionamiento, no un levantamiento de una vivienda real.

Selecciona una estancia en el gestor. En **Piso y conexiones**, elige lado y medidas para añadir otra al lado; los solapamientos se rechazan. **Abrir puerta común** conecta dos estancias contiguas. **Combinar ambas** elimina su separación. También puedes seleccionar varias estancias con Ctrl y usar **Combinar estancias**. Conserva los muebles y admite formas en L; Ctrl+Z recupera la distribución anterior. Las estancias conectadas deben estar en el mismo nivel, sin giro ni escala.

En **Puertas y ventanas**, selecciona un tramo y un tipo, añade el hueco y ajusta medidas/posición. Las puertas comunes se editan por ambos lados a la vez. Ventanas permiten antepecho y vidrio. Una puerta es por ahora un paso abierto con marco opcional.

En **Iluminación**, cambia ambiente y sol; añade una luz puntual o foco a la estancia activa, edita metros, lúmenes y kelvin. Los focos tienen un punto al que apuntar. Se admiten hasta dos luminarias con sombra además del sol. Guardar y exportar conservan la iluminación.

Entra en **Recorrer**. Ajusta altura, arrastra para mirar y usa WASD/flechas. En el inspector abre **Recorrido del piso**, guarda puntos en entradas/puertas y cada cambio de dirección; ordénalos y pulsa **Añadir al vídeo**. En **Vídeo → Secuencia de vídeo…** previsualiza y exporta. Los puntos del borrador se conservan al cambiar de modo durante la sesión; añade el recorrido al vídeo y guarda el proyecto para conservarlos al cerrar. Si un tramo atraviesa un obstáculo, añade puntos que sigan el paso libre. La ruta no se calcula automáticamente.

El instalador y el ejecutable portable están incluidos. El NSIS no está firmado ni probado en una máquina limpia. Consulta [STATUS.md](STATUS.md) y [INTEROPERABILITY_ES.md](INTEROPERABILITY_ES.md) para límites y formatos.

## Editar en caliente en 1.5

Haz clic en una pieza, un suelo o una pared en el visor publicado, o señálala con el mando en VR. Elige qué parte cambiar, un acabado o un color. En VR, el agarre derecho coge el mueble, la palanca lo gira, **A** abre el menú y **B** deshace. «Guardar mis cambios» descarga lo modificado; en el editor se abre en **Propuestas → Cambios de una visita**. Controles completos y límites: [Experiencia 1.5](EXPERIENCIA_1_5_ES.md).

## VR y navegador

En **Vistas → Recorrer → VR**, el aviso indica qué condición falta: contexto seguro, API WebXR, permisos o sesión disponible. **Volver a comprobar** actualiza el estado después de conectar el dispositivo. HTTPS por sí solo no garantiza que el navegador pueda iniciar la sesión.

En escritorio, **Abrir en navegador** genera una publicación real y la abre en el navegador predeterminado mediante un servidor local. También está disponible sobre la vista previa de una publicación. Puedes volver al editor y consultar vídeos sin cerrar esa escena externa. Mantén Atelier abierto; abrir otra publicación externa sustituye la anterior. La vista es una exportación del momento, no sincroniza cambios posteriores del editor.

`http://127.0.0.1` y `http://localhost` se consideran contextos confiables en este mismo equipo. Para acceder desde otro dispositivo necesitas servir la publicación con una URL HTTPS accesible y certificado válido; cambiar localhost por la IP del PC no resuelve ese requisito. No se crea alojamiento en Internet ni un servidor LAN automáticamente. Referencia: [Immersive Web Working Group](https://immersiveweb.dev/).

En este equipo, WebView2 devuelve contexto seguro y API presente, pero ninguna sesión VR disponible. Se ha probado el diagnóstico y la ruta al navegador; iniciar y utilizar una sesión con hardware físico sigue pendiente.

## Primer recorrido

1. Abre `release/Atelier 3D.exe`. Inicio separa **Proyectos** y **Plantillas**. Usa **+ Nuevo proyecto** para crear/importar; en Plantillas elige una estancia amueblada o el salón demo.
2. Pulsa **Importar GLB**. El selector nativo también acepta `.gltf` con sus dependencias relativas. Elige escena, biblioteca o ambas y revisa la estructura antes de confirmar.
3. Selecciona una pieza en el árbol o en la escena. **Mover, Girar, Tamaño** cambian la herramienta visual; el inspector permite valores exactos. Acepta `2,20 m`, `220 cm` y `2200 mm`.
4. En una malla, elige el slot de material y ajusta color, rugosidad o metal. Las instancias mantienen materiales independientes. Las dimensiones conservan proporciones por defecto.
5. Selecciona un grupo que represente una pieza y pulsa **Guardar recurso**. Dale un nombre y un alcance: todos los proyectos, varios elegidos o solo este. Biblioteca muestra los recursos disponibles; **Recursos de esta escena** accede directamente a los grupos importados.
6. Crea una **Opción para el cliente**. Una malla puede ofrecer colores y acabados; un grupo puede ofrecer visibilidad o alternar con otro modelo de la escena. La alternativa debe estar cargada; no se descarga un modelo externo.
7. Guarda y vuelve a Inicio. Abre el proyecto reciente: se conservan transformaciones, materiales, opciones y ajustes de ambiente.
8. Pulsa **Presentar** para explorar las opciones sin herramientas de edición. **Guardar propuesta** captura un estado A/B; alternar propuestas conserva la cámara.
9. En **Exportar**, genera un configurador web, una imagen, un GLB o un recorrido.

## Vista e interacción

La barra superior contiene **Configuración**, **Biblioteca**, **Ayuda**, guardar, presentar y exportar. Debajo, **Edición / Estancia / Vistas / Vídeo** agrupan las herramientas. **Ambiente** y **Propuestas** están a la derecha de esas pestañas. Solo un menú permanece abierto; Esc o clic fuera lo cierra. La marca vuelve a tus proyectos y guarda los cambios pendientes.

- **Configuración**: claro, oscuro o seguir sistema; escala de interfaz automática o 90–175%; acento de una paleta o color personalizado. Automática usa 100% en ventanas pequeñas y 110% desde 1440×900 CSS. La preferencia se conserva. El acento se ajusta para mantener contraste y la ventana nativa sigue el tema. También incluye cuadrícula, límites, concentración y distribución de paneles.
- **Ambiente**: contraste automático o cuatro fondos de estudio; iluminación suave, equilibrada o luminosa. Se guardan y acompañan a PNG, vídeo y publicación. El automático estima la claridad de los colores de material visibles. Cambiar el tema de interfaz no altera el render.
- Clic izquierdo selecciona. Rueda pulsada o Alt+arrastre izquierdo orbitan; Mayús+rueda pulsada o Espacio+arrastre desplazan. La rueda acerca al cursor; +/− acercan al centro. El selector de acción del ratón ofrece equivalentes visibles.
- En Configuración → Navegación, el perfil **Touchpad** usa dos dedos para desplazar y pinch para zoom. Ajusta sensibilidad y dirección. En pantallas táctiles, un dedo gira y dos dedos desplazan/acercan; en Mover, arrastrar una pieza seleccionada conserva su función de edición.
- **Al seleccionar en el gestor**: Centrar por defecto; Conservar mantiene el encuadre; Aislar muestra la estancia o pieza elegida. Ctrl/Mayús amplían selección sin reencuadrar. El inspector sigue la selección.
- **Q** selecciona; **M** permite arrastrar el cuerpo del mueble sobre su apoyo y usar el eje vertical; **R** muestra el aro horizontal; **E** cambia tamaño. Configuración ofrece ejes XYZ avanzados, pasos de 1/5/10 cm y giro de 15° con Ajustar. Mayús da precisión y Esc cancela. Las medidas aparecen al inicio del inspector.
- Cada panel tiene scroll propio. La biblioteca empieza recogida; el inspector aparece al seleccionar una pieza y se cierra con su × o clic en vacío. Arrastra los separadores de ambos laterales para ajustar su ancho; se recuerda la distribución. El árbol permite plegar los grupos.
- Clic derecho sobre una pieza o sobre su nombre abre centrar, aislar, seleccionar grupo padre, duplicar, ocultar, guardar recurso o quitar. El botón derecho se reserva para el menú; un arrastre no lo abre.
- En biblioteca, dos dedos horizontales o la rueda vertical desplazan las tarjetas. Elegir un recurso inicia su previsualización de colocación; clic confirma, R gira y Esc cancela.
- **Textura y relieve**, dentro de Apariencia de una malla, aplica madera, lino, yeso o piedra procedural. **Original del modelo** recupera sus mapas originales. Se guardan por instancia y se incluyen como imágenes y normal maps al exportar GLB o web. No se inventan detalles de una textura importada ni se descargan materiales remotos.
- Las superficies flotantes tienen desenfoque discreto. Animaciones e inercia de cámara respetan «reducir movimiento» del sistema.

Atajos: **Q** seleccionar, **M** mover, **R** girar, **E** tamaño, **F** centrar selección, **+ / −** zoom de cámara, **0 / Inicio** encuadrar todo, **7** planta, **1** frontal, **3** perspectiva, **flechas** desplazar cámara, **Mayús+flechas** girar cámara, **B** biblioteca, **Mayús+F** concentración, **Ctrl+S** guardar, **Ctrl+D** duplicar selección, **Supr/Retroceso** quitar selección, **Ctrl+Z** deshacer, **Ctrl+Y** o **Ctrl+Mayús+Z** rehacer y **F1** ayuda. **Esc** cancela una transformación activa. Los atajos de herramientas no interceptan campos de texto. Los controles de cámara solo actúan con el visor enfocado: haz clic en él. Mantener las flechas produce movimiento continuo; soltarlas, cambiar el foco o pulsar Esc lo detiene. En Planta, Mayús+flechas también desplaza sin inclinar la vista. Las flechas sobre pestañas, listas o campos conservan su función de interfaz.

Mantén **Ctrl o Mayús al hacer clic** para añadir o quitar piezas de la selección, en el árbol o en la escena. El gizmo usa ejes del mundo y un centro compartido; el inspector muestra ese centro cuando hay varias piezas. **Mantener proporciones** también actúa sobre la herramienta visual de tamaño. Cada gesto se deshace completo con Ctrl+Z. Duplicar, quitar, aislar y guardar recurso actúan sobre el conjunto seleccionado. Seleccionar un padre y su hijo no transforma al hijo dos veces.

Estos son los controles actuales. El [plan de navegación](NAVIGATION_PLAN_ES.md) propone cambiar su reparto después de probarlo; no está aplicado en esta versión. El touchpad aún requiere una comprobación física y ajustes de interacción.

## Proyectos y formularios

En **Proyectos**, busca por nombre y ordena por modificación o nombre. Los tres puntos de cada tarjeta, o clic derecho, permiten abrir, renombrar, duplicar y eliminar. Eliminar requiere confirmar y retira el proyecto de Inicio; conserva una copia de sus archivos en `deleted-projects` dentro del almacén nativo. Los recursos compartidos y las exportaciones permanecen. No hay todavía una pantalla para restaurar esa copia.

**Plantillas** contiene los puntos de partida; elegir uno crea un proyecto editable separado. No aparecen intercaladas entre los proyectos recientes.

Crear estancia, importar, guardar recurso y crear opción mantienen **Cancelar** y su acción principal en el pie del diálogo. En ventanas pequeñas o con escala alta, desplaza el contenido central; no necesitas llegar al final para confirmar. La cabecera y el cierre permanecen accesibles.

## Importación

La ruta soportada es GLB/glTF 2.0. Exporta desde tu herramienta 3D a este formato con materiales y texturas. No hay conversor nativo de SKP, DWG, RVT, MAX o BLEND.

Se conservan matrices y jerarquía identificable; nombres repetidos son válidos. Una malla fusionada sigue siendo una malla: la aplicación no adivina muebles. Para reutilizarlos por separado, expórtalos con grupos en el archivo de origen.

glTF externo admite rutas relativas y Unicode dentro de su carpeta; rechaza recursos remotos, dependencias ausentes y rutas que salen de ella. Meshopt está probado. Draco, KTX2, esqueletos y animaciones no se anuncian como soportados por esta entrega; las extensiones requeridas no soportadas se rechazan.

Escalar cambia dimensiones del objeto completo; no rediseña su construcción. Las matrices con cizalladura se conservan al importar/exportar, pero no se ofrecen herramientas TRS que las degraden.

## Archivos, copias y bibliotecas

Los datos viven en `%APPDATA%\local.atelier3d.desktop`: proyectos JSON, miniaturas, assets por SHA-256, manifiestos de biblioteca, índice SQLite y exportaciones. Guardar escribe de forma atómica y conserva la versión anterior en `.json.bak`; la miniatura tiene su propio `.png.bak`. También hay autoguardado cada 45 segundos, incluida la cámara. Las escrituras se ordenan para evitar que un guardado antiguo termine después del nuevo. Cerrar la ventana intenta guardar antes de salir. No existe todavía una interfaz de recuperación de copias.

Si se pierde el contexto gráfico, **Reconstruir vista 3D** vuelve a crear el visor conservando el documento y las ediciones que siguen en memoria. Puedes guardar desde la barra superior. La recuperación se ha probado con una pérdida inducida del contexto en Windows; un cierre del proceso o un reinicio físico del driver son situaciones distintas, todavía sin validar.

**Proyecto portable** crea un `.atelierproj` con el documento y sus dependencias. Para llevarlo a otro equipo usa ese archivo, no solo el JSON. Una revisión de biblioteca no cambia al editar una instancia en la escena. El gestor completo de categorías, «Usado en», archivado y bibliotecas portables sigue pendiente.

## Exportar y presentar

- **Configurador web** genera una carpeta estática con GLB depurado, manifiesto y runtime. La aplicación abre esa carpeta a través de un servidor local para probar el resultado real. Para compartirlo por Internet debes alojarlo en un servicio propio. No se sube automáticamente.
- El wrapper **Framer** se entrega como archivo de código en la publicación; introduce la URL HTTPS de la carpeta ya alojada. Generación y aislamiento de iframe están probados; integración en una cuenta Framer todavía no.
- **PNG** renderiza a la resolución elegida, con opción de transparencia.
- **GLB** exporta selección o escena. Los objetos privados no se arrastran ocultos dentro del original completo al publicar.
- **MP4** genera cada fotograma con una cámara evaluada a tiempo fijo y usa FFmpeg H.264. No es una grabación de pantalla. El perfil base comprobado es 1280×720, 5 s, 30 FPS. También se han completado 1920×1080, 720×1280 y 1080×1080.
- Elige un arco de **90°** para interiores abiertos y **360°** para productos. Mantén la ventana abierta mientras exporta. El progreso muestra fotogramas reales. Cancelar limpia el trabajo y no entrega un MP4 parcial como terminado.
- Si falta FFmpeg, usa **Elegir FFmpeg** para señalar una instalación con libx264 y `ffprobe.exe` junto a ella, o exporta **Secuencia PNG**. Los PNG no necesitan FFmpeg. FFmpeg se obtiene y licencia por separado; no viene incluido aquí.

## Límites de esta entrega

La edición de estancias incluye medidas, cuatro paredes y techo. Faltan huecos de puertas/ventanas, alineación/distribución avanzada, keyframes libres y audio en el secuenciador, adaptadores WordPress/Shopify e instalador firmado. No se han validado reinicios físicos del driver GPU, proyectos muy pesados o equipos limpios. El detalle comprobado figura en `QA_REPORT.md`.

## Estancias y catálogo · 0.3

La izquierda organiza estancias y modelos. «+» junto a una estancia abre el catálogo para añadir un mueble dentro. El «+» de la cabecera crea otra estancia. Doble clic o F2 renombra; clic derecho ofrece duplicar, quitar, centrar y guardar recurso. Ctrl+Z recupera cambios.

Al seleccionar una estancia o pulsar «Estancias», el inspector derecho muestra sus medidas, suelo, paredes y techo. «Medidas y cerramientos» despliega ancho, fondo, altura libre, espesor y caras presentes. Las medidas son interiores. No escales el grupo de la habitación para cambiar su tamaño: usa estos campos. La aplicación conserva las dimensiones de los muebles al hacerlo.

Cada superficie abre su inspector de material: roble, parquet, terrazo, cerámica, mármol, microcemento, moqueta, piedra, pintura, estuco, ladrillo y lino. Ajusta color, escala y giro de textura. «+» junto a las superficies dibuja una pared con dos clics; Mayús alinea los puntos. Para abrir un paso entre estancias, selecciona el tramo en **Puertas y ventanas** y elige **Paso sin marco**.

Al elegir un mueble, mueve su previsualización y pulsa para colocarlo. R gira 90° y Esc cancela. El selector permite suelo, superficie de apoyo, pared o techo. Las medidas se muestran en metros; se admiten entradas como «85 cm». Las dimensiones del catálogo son de referencia o del GLB original, según su ficha. Contrasta una medida real del fabricante antes de usarlo para comprobar un encaje. La casilla de contraste es una anotación manual, no una validación automática.

«Escena», «Mueble», «Planta» y «Recorrer» cambian de tarea. En Recorrer, pulsa dentro de la vista y usa WASD/flechas; arrastra para mirar y Mayús para acelerar. Altura modifica los ojos, no el modelo. V o Esc vuelve a la edición. La colisión es aproximada y puede fallar con geometrías pequeñas o complejas. Planta usa una cámara ortográfica real, conserva su escala al guardar y permite PNG ortográfico. No incluye cotas técnicas. Al salir de Recorrer se recupera la cámara de edición y la altura de ojos se conserva entre sesiones.

«Gafas VR» comprueba WebXR. Si el dispositivo o navegador no lo admite, informa del motivo. En un navegador compatible la publicación puede solicitar una sesión inmersiva; requiere contexto seguro (HTTPS o localhost) y hardware. Los controles actuales están en [Experiencia 1.5](EXPERIENCIA_1_5_ES.md). El modo de gafas y sus mandos no están probados con hardware físico.

Configuración conserva tema claro/oscuro/sistema, acento, escala de interfaz y visibilidad de paneles. Los sonidos son opcionales. La exportación web incorpora los créditos de los modelos; conserva CREDITOS.md y las atribuciones al compartirla.

## Colocación y catálogos

Desde fuera, los clics atraviesan paredes/techo para seleccionar el mueble. Desde dentro puedes seleccionar acabados; también están siempre en el inspector de estancia. El árbol acompaña la selección del visor.

Activa «Límites» para mantener las piezas dentro de estancias paramétricas y evitar aumentar solapamientos. Se usan cajas orientadas por malla: admiten, por ejemplo, huecos bajo tableros separados de las patas, pero un GLB fusionado sigue siendo una aproximación. El contorno y el aviso muestran el obstáculo; la previsualización de inserción se tiñe si la posición no es válida. Desactiva Límites para encastres que necesiten libertad. Alt+flechas mueve 10 cm según la orientación de la cámara sobre el suelo y Alt+Mayús+flechas, 1 cm. Alt+RePág/AvPág mueve verticalmente. [ y ] giran 15°; con Mayús, 90°. Ctrl+D busca un hueco para la copia. Supr elimina y Ctrl+Z deshace.

Clic derecho → «Sustituir desde catálogo» abre los muebles incluidos, catálogos y recursos guardados. Mantiene posición/giro, adopta las dimensiones de la nueva pieza y retira las opciones ligadas al modelo anterior. Se puede deshacer.

En Inicio → «Mis catálogos» crea colecciones personales reutilizables. Dentro de un proyecto, Catálogo → «Catálogos personales, de proyecto y recursos» permite elegir piezas o seleccionarlas todas y «Copiar al proyecto». Esto crea una colección local al documento; «Usar esta pieza» inicia su colocación. Los recursos guardados en biblioteca mantienen sus alcances todos/varios/uno. Los recursos de biblioteca importados se centran y apoyan en el suelo antes de la previsualización.

## Vídeo e historial

Vídeo → «Secuencia de vídeo…» abre el secuenciador. Ocho recetas generan planos por estancia: elige cuáles incluir y ordénalas antes de aplicarlas. Después cambia destinos, duración, movimiento, altura, ángulo, distancia y entrada de cada plano. Desmarca planos para excluirlos o usa las flechas para reordenar. Puedes capturar la cámara actual. Los fundidos se realizan al inicio del plano entrante; la duración total es la suma de planos activos.

Hay 14 cámaras automáticas, cámara guardada, corte, fundido cruzado y fundido a oscuro. Reproduce o arrastra la barra de tiempo para revisar el resultado. El límite de salida es 60 planos y 180 s, sujeto al espacio temporal disponible. No hay audio de película ni rutas automáticas que eviten muebles. En Exportar puedes elegir órbita rápida o secuencia, resolución, FPS y calidad de codificación. Los sonidos de interfaz no se incorporan al MP4.

Exportar → «Historial de exportaciones» guarda las nuevas salidas por proyecto, estancia y formato. Reproduce vídeos, mira PNG, cambia el nombre visible y elimina archivos generados. «Guardar copia» abre el diálogo de Windows para preparar un archivo que puedas enviar; para publicaciones o PNG secuenciales genera ZIP. No envía mensajes ni sube a Internet. Las salidas antiguas siguen accesibles con «Abrir carpeta». En Inicio → Configuración puedes ver el historial conjunto.

Vistas → Comparar modelos abre dos vistas con cámaras independientes y sus dimensiones ocupadas en escena. En presentación orbital, clicar una pieza con opciones publicadas muestra también sus variantes en una tarjeta flotante. En Recorrer, un clic breve también selecciona y permite variantes; arrastrar cambia la mirada.
