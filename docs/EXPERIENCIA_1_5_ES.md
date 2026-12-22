# Experiencia 1.5: edición en caliente, VR y cámaras

Auditoría y trabajo del 22/12/2026 sobre `feat/1.5` (`8b3e172`). Los fallos se reprodujeron en el visor publicado con Chromium y unas Quest 3 emuladas (`iwer`) antes de corregirlos, salvo los marcados con †, deducidos del código. **La emulación prueba la lógica de la sesión. No certifica comodidad, fluidez ni manos reales: eso sigue pendiente con gafas físicas.**

## Fallos encontrados y corregidos

| Gravedad | Fallo                                                                            | Causa                                                                                                                                                | Ahora                                                                                                                                                |
| -------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alta     | Cada acabado congelaba la escena                                                 | El material formaba parte de `sceneBuildKey`: se reconstruía todo. Además, cada edición clonaba el documento y se regeneraban luces, cielo y entorno | `updateMaterials` viste solo las mallas afectadas, compila antes de enseñar y cambia la pieza en un paso. `shareUnchanged` conserva lo que no cambia |
| Alta     | Cambiar una pieza por otra del catálogo la deformaba                             | `swapFurnitureLive` colgaba todas las mallas de la raíz. Salían deformadas 84 de las 85 piezas sin texturas: un sofá de 1,90 m quedaba en 0,98 m     | Se conserva la jerarquía. Una sola operación para el panel, la biblioteca y VR                                                                       |
| Alta     | En una publicación de una escena importada, tocar el sofá elegía el salón entero | El GLB publicado añade nodos envoltorio y la estancia quedaba un nivel más abajo                                                                     | La publicación los retira. Las publicaciones ya generadas hay que volver a exportarlas                                                               |
| Alta     | «Restablecer» sacaba de VR                                                       | Se volvía a montar el visor                                                                                                                          | Descartar es un paso más del historial                                                                                                               |
| Alta     | Una cámara de planta podía cerrar la sesión VR                                   | La sesión dependía de la cámara activa de la página                                                                                                  | La sesión es independiente. Una cámara elegida en la página lleva allí a quien usa las gafas                                                         |
| Media    | Al saltar de cámara en VR se aparecía desplazado y girado                        | Se movía el origen de la sala y no la cabeza                                                                                                         | `originForHead` compensa posición y giro físicos; `standForView` busca suelo libre                                                                   |
| Media    | Cada edición devolvía la cámara al encuadre inicial                              | La cámara clonada parecía una petición nueva                                                                                                         | Se compara el contenido                                                                                                                              |
| Media    | Volver a pulsar la misma cámara no hacía nada                                    | Se comparaba el mismo objeto                                                                                                                         | Cada petición es un salto                                                                                                                            |
| Media    | Los capítulos a pie no llevaban a su cámara                                      | `cameraJump` se sobrescribía con el estado interno                                                                                                   | Página y visor comparten la petición                                                                                                                 |
| Media    | El panel VR tapaba la pieza que se editaba                                       | Aparecía en el centro de la mirada                                                                                                                   | Se abre a un lado                                                                                                                                    |
| Media    | Un acabado teñía también patas y cojines                                         | Se aplicaba a todas las mallas                                                                                                                       | Se edita la parte señalada                                                                                                                           |
| Media    | † Un cambio de pieza podía perder ediciones hechas mientras cargaba              | Se partía del documento antiguo                                                                                                                      | Se parte del actual                                                                                                                                  |
| Baja     | Mandos, láser y arco de teletransporte casi negros con luz de día                | Les afectaba la exposición de la escena                                                                                                              | Sin mapeo tonal                                                                                                                                      |
| Baja     | † Con mirada libre, el clic no elegía el centro                                  | El navegador congela las coordenadas                                                                                                                 | Se elige lo que hay bajo la retícula, siempre visible en ese modo                                                                                    |

### Medición del cambio de acabado

Chromium con GPU por software, mismo equipo, escena Serena (105 nodos) y ocho copias (840). Son valores relativos: en una GPU real los tiempos bajan, la proporción de trabajo evitado no.

| Por cada cambio               | Antes       | Ahora      |
| ----------------------------- | ----------- | ---------- |
| Reconstrucciones de escena    | 1           | 0          |
| Programas de shader enlazados | 18–27       | 0–1        |
| Texturas subidas              | 108         | 0–2        |
| Peor fotograma                | 950–1260 ms | 163–238 ms |
| Fotograma normal              | 129–163 ms  | 138–176 ms |

## Qué se puede hacer

**En VR**

- Gatillo derecho: señalar y editar. Se abre la parte tocada: tapicería, patas, cojines…
- Agarre derecho: coger la pieza y moverla. La palanca la gira de 15° en 15°. Choca y resbala contra paredes y muebles; el contorno se vuelve naranja cuando no cabe.
- A o X: menú en cualquier sitio. B o Y: deshacer.
- Panel: variantes, acabados, color, mover, cambiar por otra similar (en el editor) y cámaras.
- Cámaras con fundido y recorrido guiado. Señalar o moverse lo detiene.
- Suelos, paredes y techos admiten sus propios acabados.
- Con las manos: pellizcar equivale al gatillo. «Coger y colocar con el mando» sirve para mover.
- Al quitarse las gafas se sigue caminando en pantalla desde el mismo punto.

**En la web y el editor**

- Las mismas acciones y reglas, con Ctrl+Z / Ctrl+Y, color a medida y recorrido guiado en la barra de cámaras.
- «Guardar mis cambios» descarga lo modificado, también lo hecho en VR. En el editor: **Propuestas → Cambios de una visita**. Entra como un único paso que se puede deshacer; las piezas bloqueadas o borradas se omiten y se avisa.

## Contratos

- `applyLiveEdit(doc, action, map, base)` es la única entrada. `liveEditActionSchema` valida la acción serializable.
- La operación `material` de `applyEditorTransaction` acepta `replace`: un acabado es un aspecto completo y retira la línea de proveedor anterior.
- `built.updateMaterials(doc, prepare)` sirve para cualquier cambio de material o variante. Geometría, jerarquía, luces y recursos siguen reconstruyendo.
- Superficies nuevas: `leather`, `velvet`, `smooth`. Un proyecto que las use no abre en 1.3.

## Límites conocidos

- Cambiar una pieza por otra del catálogo sí reconstruye la escena: habrá un tirón, mayor con modelos texturizados.
- Una publicación no lleva catálogo, así que en ella no aparece «Cambiar». Para ofrecer alternativas al cliente, usa variantes de modelo.
- Con iluminación calculada, la primera edición retira los mapas de luz y reconstruye una vez.
- Las sombras se congelan en VR mientras nada se mueve. Falta medir el ahorro en unas gafas autónomas.

## Pruebas

- `tests/live-editing.test.ts`: partes, acabados, historial, vuelta al proyecto, cámaras y agarre. Comprueba las medidas de las 85 piezas sin texturas al sustituirlas.
- `tests/xr-live.e2e.ts`: tres recorridos de navegador, dos con las gafas emuladas.

## Prueba física pendiente

Quest autónoma y PC con cable: 72/90 Hz sostenidos, legibilidad del panel, alcance del agarre, mareo en los saltos, mano izquierda dominante y seguimiento de manos.
