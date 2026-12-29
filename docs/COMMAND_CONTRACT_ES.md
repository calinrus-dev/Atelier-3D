# Contrato de comandos

Contrato de `q1:command-registry-contract` ([issue 57](https://github.com/calinrus-dev/Atelier-3D/issues/57)). Un comando es una operación con nombre, entrada tipada y errores con código, que la interfaz, la edición en vivo y el agente ejecutan igual. El código está en `packages/scene-core/commands.ts`; los primeros comandos, en `packages/scene-core/automation.ts`; las pruebas, en `tests/command-contract.test.ts`.

| Pieza                                                               | Hoy                                               | Falta                                             |
| ------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------- |
| Registro, errores, `prepare`, `commit` y `run`                      | Sí                                                |                                                   |
| `object.rename`, `object.move`, `object.transform` y `material.set` | Registrados. `applyEditorTransaction` los ejecuta |                                                   |
| El resto de la tabla del apartado 9                                 | Con nombre, efecto y alcance decididos            | Registrarlos y pasar a ellos las tres superficies |
| Trabajos y presentación                                             | Tipos y reglas                                    | Los primeros comandos que los usen                |

## 1. Descriptor

```ts
defineCommand({
  id: "object.rename",
  version: 1,
  scope: "author",
  effect: "document",
  input: z.strictObject({ id, name }),
  units: {},
  edit(draft, { id, name }) {
    targetNode(draft, id).name = name;
    return [id];
  },
});
```

| Campo                          | Regla                                                                                                                         |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `id`                           | Dominio y verbo en minúsculas, separados por puntos. Se guarda en lotes y registros, así que nunca cambia ni se reutiliza     |
| `version`                      | Sube cuando cambia la forma o el significado de la entrada. Una llamada que declara otra versión se rechaza                   |
| `scope`                        | Lo mínimo que debe ser quien llama. Un comando `visitor` también lo ejecuta el autor                                          |
| `effect`                       | Qué cambia: apartado 2                                                                                                        |
| `input`                        | Esquema Zod estricto, solo con datos que caben en JSON                                                                        |
| `units`                        | Unidad de cada cantidad: apartado 6                                                                                           |
| `unavailable(doc, input, ctx)` | Opcional. Devuelve el motivo, ya traducido, por el que ahora no se puede. Una superficie lo consulta para desactivar su botón |
| `presentation`                 | Opcional: apartado 8                                                                                                          |
| `edit` o `run`                 | Lo que hace, según el efecto                                                                                                  |

Cada superficie crea su registro con los comandos que ofrece, por ejemplo `createRegistry([...editorCommands.commands, ...otros])`. Un `id` repetido o mal formado impide crearlo.

## 2. Efecto

| `effect`   | Qué cambia                                                                | Se ejecuta con       | Deshacer         |
| ---------- | ------------------------------------------------------------------------- | -------------------- | ---------------- |
| `document` | El proyecto o, en una visita, su copia                                    | `prepare` y `commit` | Un paso por lote |
| `session`  | Lo que muestra o prefiere este equipo: vista, motor, ajustes de VR        | `run`                | No               |
| `job`      | Nada del proyecto: calcula, exporta o descarga. Se rige por el apartado 7 | `run`                | No               |

`prepare` rechaza los comandos de sesión y de trabajo, y `run` los de documento, así que solo estos llegan al historial. Deshacer y rehacer son de sesión, porque lo recorren sin añadir pasos.

## 3. Preparar y confirmar

```ts
const plan = registry.prepare(doc, [{ command, version, input }], ctx);
// Aquí caben una revisión del usuario o una espera.
const { document, changed } = registry.commit(plan, current());
```

`prepare` trabaja sobre una copia. El documento recibido, la escena viva y el historial quedan como estaban. Hace esto, en orden:

1. Con cada llamada del lote: comprueba cancelación, revisión, registro, alcance, versión, entrada, disponibilidad y efecto, y aplica el cambio a la copia. La siguiente llamada ya lo ve.
2. Pasa a `ctx.checkPlacement`, una sola vez, la matriz local final de todo lo que se ha movido.
3. Valida el proyecto completo con `validateProject`.

El primer fallo descarta el lote entero. Lo que el lote no toca conserva su identidad (`===`); así el visor no rehace luces, cielo, cotas ni cortes. `changed` son los identificadores tocados.

`commit` solo acepta el mismo objeto del que partió el plan. Con él, el host:

- guarda `current` en su historial y pasa a `document` de una vez: eso es un paso de deshacer;
- sustituye el documento **entero**. `Object.assign` no quita las claves que el comando ha borrado;
- renueva `modified`. El editor ya lo hace en `editDocument`.

`prepare` es síncrono y no lee nada de fuera: el GLB o la pieza del catálogo los resuelve antes el host. Un comando que crea algo recibe el UUID en la entrada, para que otra llamada del lote pueda nombrarlo. Si la función de dominio lo genera por su cuenta, como `applyWallOpening`, `edit` lo devuelve el primero.

## 4. Quién llama

| Campo de `ctx`             | Para      | Regla                                                                                                                 |
| -------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------- |
| `scope`                    | Todos     | `author` o `visitor`                                                                                                  |
| `revision`                 | Todos     | `modified` del documento que se leyó. Es opcional, pero quien llama desde fuera o después de una espera debe enviarla |
| `signal`                   | Todos     | Si ya está cancelada, no se ejecuta nada. Un trabajo la vigila mientras dura                                          |
| `onJob`                    | Trabajos  | Recibe sus avisos                                                                                                     |
| `scene`                    | `prepare` | Objetos vivos por identificador de nodo                                                                               |
| `checkPlacement(matrices)` | `prepare` | Regla de colocación del host. Lanza un error para rechazar                                                            |

- **Visitante.** Edita la copia de su visita (`LiveSession.doc`), nunca el proyecto. Sus cambios vuelven al autor en un archivo aparte. `scope` ordena, no protege: quien controla la página controla `ctx`. Lo privado no se publica.
- **Revisión.** `modified` tiene resolución de un milisegundo y una visita no la renueva. Por eso `commit` compara el objeto y no la fecha.
- **Colocación.** `applyEditorTransaction` la comprueba con la escena viva. El agente puede guardar las matrices y validarlas después sobre la escena reconstruida, y el editor, no comprobar nada si el autor apaga los límites. El tipo obliga a decidirlo.

## 5. Errores

Todo rechazo es un `CommandError` con `code`, `message` traducido, `details` y `at`, la llamada del lote en la que se detuvo. Un `Error` normal de una función de dominio pasa a `validation` con su mensaje y queda en `cause`. Un `TypeError` o similar es un fallo del programa y sale tal cual. En `applyEditorTransaction`, los campos llevan delante su lugar en la transacción: `operations.0.unit`.

<!-- errors -->

| Código         | Cuándo                                                                                                        | `details`                               |
| -------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `uuid`         | La entrada nombra algo que no está en el documento                                                            | Identificador                           |
| `revision`     | El documento no es el que se leyó                                                                             | Revisión esperada y actual              |
| `units`        | Falta la unidad o los ejes de una cantidad, o no se admiten                                                   | Campos de la entrada                    |
| `scope`        | Un visitante pide un comando de autor                                                                         | Comando                                 |
| `effect`       | El comando no es del efecto que admite `prepare` o `run`                                                      | Comando y efecto                        |
| `availability` | El comando no está en este registro o `unavailable` da un motivo                                              | Comando                                 |
| `validation`   | La entrada no cumple el esquema o la versión, o el resultado no cumple el formato, la colocación u otra regla | Campos, si se conocen. Vacío es la raíz |
| `conflict`     | El documento ha cambiado desde `prepare`, o el lote mueve un conjunto y una de sus partes                     | Revisiones, o identificadores movidos   |
| `cancelled`    | `ctx.signal` ya estaba cancelada, o se canceló el trabajo                                                     |                                         |

## 6. Unidades

`unit` y `space` son nombres de campo reservados: el primero fija la unidad y el segundo los ejes. Un valor ausente o no admitido en ellos da `units`, no `validation`.

| Valor en `units` | El campo se expresa en                                                                                                |
| ---------------- | --------------------------------------------------------------------------------------------------------------------- |
| `m`, `deg`       | Metros o grados                                                                                                       |
| `unit`           | La unidad que diga el campo `unit`                                                                                    |
| `space`          | Metros y vertical del mundo con `world`; unidades y ejes del padre con `parent`                                       |
| `document`       | Un trozo del proyecto: metros, grados, kelvin y lúmenes, salvo el campo que lo dice en su nombre (`groutMillimetres`) |

Un campo que no aparece no tiene unidad: factores de escala, índices, recuentos.

`object.move` con `parent` aplica la distancia sobre la escala del padre: en un modelo importado en milímetros, 1 m mueve la pieza 1 mm. Para distancias reales, `world`.

## 7. Trabajos

`run` lanza el trabajo y devuelve enseguida su registro. Los siguientes llegan por `ctx.onJob`, siempre completos y con el mismo `id`.

```json
{
  "id": "5f0c6a1e-3b9d-4a55-9f0e-6f1f3f1c2b7a",
  "command": "render.photo.start",
  "revision": "2026-12-29T10:00:00.000Z",
  "status": "running",
  "progress": 0.4
}
```

<!-- job-states -->

| `status`    | Puede pasar a                  | Lleva                               |
| ----------- | ------------------------------ | ----------------------------------- |
| `queued`    | `running`, `cancelled`         | `progress` a 0                      |
| `running`   | `done`, `failed` o `cancelled` | `progress` de 0 a 1, sin retroceder |
| `done`      | Nada                           | `result`                            |
| `failed`    | Nada                           | `error`                             |
| `cancelled` | Nada                           | `error` con el código `cancelled`   |

Quien implemente un trabajo cumple esto:

- `id` es un UUID nuevo en cada lanzamiento y `revision`, la del documento que lee. Trabaja sobre esa copia aunque el autor siga editando.
- Se cancela con el comando `cancel` de su familia y `{ jobId }`. Si no existe, da `uuid`; si ya terminó, devuelve su registro sin cambios.
- Después de `done`, `failed` o `cancelled` no envía nada más, aunque la GPU termine tarde una tesela.
- Lo que falla después de lanzarlo llega como `failed`, no como excepción.
- No edita el proyecto. Si el resultado se guarda en él, el host ejecuta al terminar un comando de documento. La luz calculada acaba en `lightmap.attach`, que compara `bakeRevision` y no `modified`: renombrar una pieza no invalida el cálculo.
- Fuera de TypeScript, `error` viaja como `code`, `message` y `details`.

## 8. Presentación

Con `presentation`, la cinta, la paleta, los atajos, la ayuda y la documentación pueden salir del mismo descriptor. Un comando sin ella no se lista: lo usa otra herramienta, como el manipulador. Los cuatro registrados todavía no la llevan.

```ts
presentation: {
  labelKey: "Duplicar selección",
  group: "Edición",
  icon: "duplicate",
  shortcut: "Ctrl+D",
}
```

`labelKey` y `group` son el texto en español, que es la clave de `packages/i18n`, y se traducen al mostrarlos. `icon` es el nombre del dibujo. `shortcut` es el atajo por defecto, escrito como en `packages/viewer-runtime/shortcuts.ts`.

## 9. Operaciones

Cada fila asigna a un comando lo que hoy hacen la transacción (`automation.ts`), el agente (`prepareSceneEdits`), la edición en vivo (`live-edit.ts`) y `SceneCanvas.tsx`. Las filas con esas cuatro columnas vacías salen de otros paneles del editor o son nuevas. Todos empiezan en la versión 1.

<!-- operations -->

| Comando                                                   | Efecto     | Alcance   | Transacción | Agente               | En vivo           | `SceneCanvas`                                 |
| --------------------------------------------------------- | ---------- | --------- | ----------- | -------------------- | ----------------- | --------------------------------------------- |
| `object.rename`                                           | `document` | `author`  | `rename`    | `rename`             |                   |                                               |
| `object.move`                                             | `document` | `visitor` | `move`      |                      | `nudge`           |                                               |
| `object.transform`                                        | `document` | `visitor` | `transform` | `transform`          | `rotate`, `place` |                                               |
| `object.matrix.set`                                       | `document` | `author`  |             |                      |                   | `onTransforms`                                |
| `object.insert`                                           | `document` | `author`  |             | `add_catalog`        |                   | `placement.onPlace`                           |
| `object.replace`                                          | `document` | `visitor` |             |                      | `swap`            | `onLiveEdit`                                  |
| `object.duplicate`                                        | `document` | `author`  |             | `duplicate`          |                   |                                               |
| `object.delete`                                           | `document` | `author`  |             | `delete`             |                   |                                               |
| `object.visibility.set`                                   | `document` | `visitor` |             |                      | `hide`            |                                               |
| `object.publish.set`, `object.lock.set`                   | `document` | `author`  |             |                      |                   |                                               |
| `material.set`                                            | `document` | `visitor` | `material`  | `set_material`       | `finish`, `color` |                                               |
| `material.reset`                                          | `document` | `visitor` |             |                      | `restore`         |                                               |
| `variant.select`                                          | `document` | `visitor` |             |                      |                   | `onVariant`                                   |
| `room.create`                                             | `document` | `author`  |             | `create_room`        |                   | «Crear estancia»                              |
| `room.template.insert`                                    | `document` | `author`  |             | `add_template`       |                   |                                               |
| `room.transform`                                          | `document` | `author`  |             | `transform`          |                   |                                               |
| `room.opening.edit`                                       | `document` | `author`  |             | `edit_wall_opening`  |                   |                                               |
| `wall.create`                                             | `document` | `author`  |             |                      |                   | `wallDrawing.onComplete`                      |
| `light.create`                                            | `document` | `author`  |             | `add_light`          |                   |                                               |
| `light.update`                                            | `document` | `author`  |             | `set_light`          |                   |                                               |
| `light.delete`                                            | `document` | `author`  |             |                      |                   |                                               |
| `environment.patch`                                       | `document` | `author`  |             | `set_environment`    |                   |                                               |
| `environment.solar.set`                                   | `document` | `author`  |             | `set_solar_study`    |                   |                                               |
| `lighting.cutaway.set`                                    | `document` | `author`  |             |                      |                   | `onCutaway`                                   |
| `lightmap.attach`                                         | `document` | `author`  |             |                      |                   |                                               |
| `camera.set`                                              | `document` | `author`  |             | `set_camera`         |                   |                                               |
| `view.create`                                             | `document` | `author`  |             | `save_view`          |                   | `onSaveView`                                  |
| `view.update`                                             | `document` | `author`  |             |                      |                   | `onRenameView`, `onPublishView`, `onEditView` |
| `view.delete`                                             | `document` | `author`  |             |                      |                   | `onRemoveView`                                |
| `view.reorder`                                            | `document` | `author`  |             |                      |                   | `onOrderView`                                 |
| `measurement.edit`                                        | `document` | `author`  |             | `edit_measurement`   |                   | `onMeasure`                                   |
| `scenario.capture`                                        | `document` | `author`  |             | `capture_proposal`   |                   |                                               |
| `notebook.write`                                          | `document` | `author`  |             | `write_document`     |                   |                                               |
| `photo.sampling.set`                                      | `document` | `author`  |             | `set_photo_sampling` |                   |                                               |
| `history.undo`, `history.redo`                            | `session`  | `visitor` |             |                      |                   | `liveHistory`                                 |
| `selection.set`                                           | `session`  | `visitor` |             |                      |                   | `onSelect`                                    |
| `view.mode.set`                                           | `session`  | `visitor` |             |                      |                   | `onViewMode`                                  |
| `navigation.settings.set`                                 | `session`  | `visitor` |             |                      |                   | `onNavigationSettings`                        |
| `project.create`                                          | `session`  | `author`  |             |                      |                   | «Elegir plantilla», «Abrir salón de ejemplo»  |
| `render.engine.set`                                       | `session`  | `author`  |             |                      |                   |                                               |
| `view.realistic.toggle`                                   | `session`  | `author`  |             |                      |                   |                                               |
| `xr.settings.set`                                         | `session`  | `visitor` |             |                      |                   |                                               |
| `tour.play`                                               | `session`  | `visitor` |             |                      |                   |                                               |
| `model.import.start`, `model.import.cancel`               | `job`      | `author`  |             |                      |                   | «Importar modelo», «Abrir salón de ejemplo»   |
| `publication.preview.start`, `publication.preview.cancel` | `job`      | `author`  |             |                      |                   | `onOpenXRBrowser`                             |
| `render.photo.start`, `render.photo.cancel`               | `job`      | `author`  |             |                      |                   |                                               |
| `render.image.start`, `render.image.cancel`               | `job`      | `author`  |             |                      |                   |                                               |
| `render.video.start`, `render.video.cancel`               | `job`      | `author`  |             |                      |                   |                                               |
| `render.lightmap.start`, `render.lightmap.cancel`         | `job`      | `author`  |             |                      |                   |                                               |
| `catalog.pack.install`, `catalog.pack.cancel`             | `job`      | `author`  |             |                      |                   |                                               |

Lo que conviene saber antes de registrarlos:

- **Bloqueo.** Impide cambiar de sitio. El autor puede renombrar, vestir o borrar una pieza bloqueada; el agente no, y esa regla sigue siendo suya.
- **`object.transform` y las estancias.** Las rechaza, como hoy la transacción. El agente las mueve con `room.transform`, que comprueba `validateRoomPosition` y no mueve una estancia unida a otra por una abertura.
- **`object.matrix.set`.** Lleva la matriz local exacta del manipulador, una llamada por pieza en el mismo lote.
- **`object.insert`, `object.replace` y `room.*`.** Reciben los nodos y recursos ya resueltos.
- **`object.duplicate` y `object.delete`.** Reciben `ids`. Copiar las piezas de una en una rompería las referencias entre ellas.
- **`object.visibility.set`.** Un visitante solo puede ocultar.
- **`environment.solar.set`.** Con `study: null` quita el estudio.
- **`material.reset`.** Quita el acabado del nodo y deja el del modelo. En una visita, si la pieza se publicó con un acabado propio, volver a él es `material.set` con `replace`.
- **`room.opening.edit` y `measurement.edit`.** Conservan los esquemas compartidos, con su `action`.

No son comandos las consultas del agente (`get_scene`, `list_nodes`…) ni estas llamadas de `SceneCanvas`: los avisos del visor (`onReady`, `onCamera`, `onMaterials`, `onNavigationReady`, `onInteractionChange`, `onTransformError`), las comprobaciones previas (`onValidate`, `onValidateTransforms`) y el estado pasajero de la interfaz (`onContext`, `onDone`, `onCancel`, abrir un diálogo).

## 10. `environment.patch`

Hoy el agente sustituye el ambiente entero y pierde el HDR, el cielo y el exterior; el panel de iluminación ya mezcla. El comando mezcla siempre. Entrada: `{ preset?, exposure?, settings? }`, donde `settings` es una parte de `environment`.

1. Parte del ambiente del proyecto. Si no hay, de `environments.studio`.
2. `preset` cambia los valores de luz de `environments[preset]` y retira `hour`, que describía la luz anterior.
3. `settings` cambia los campos que nombra, y `null` retira uno opcional.
4. `exposure` se guarda en `lighting`, fuera del ambiente.
5. Si cambian `preset`, `hour`, `sunAzimuth`, `sunElevation` o `sunIntensity`, se retira el estudio solar que los calculaba, con su `studyGround`.
6. Todo lo demás se conserva.

En estos casos `changes` es lo que cambia respecto a `base`, y `null`, un campo que desaparece. La prueba del comando debe leerlos de aquí.

<!-- environment-patch -->

```json
{
  "base": {
    "background": "auto",
    "exposure": 0.9,
    "cutaway": false,
    "solarStudy": {
      "latitude": 40.4,
      "longitude": -3.7,
      "date": "2026-06-21",
      "time": "18:00",
      "utcOffsetMinutes": 120,
      "northDegrees": 0,
      "ground": true
    },
    "environment": {
      "preset": "day",
      "sunIntensity": 2.1,
      "sunAzimuth": -60,
      "sunElevation": 40,
      "sunKelvin": 5200,
      "ambient": 0.35,
      "reflections": 0.3,
      "sky": true,
      "studyGround": true,
      "exteriorContext": "garden",
      "hdrAsset": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "hdrIntensity": 1.5,
      "hdrRotation": 30
    }
  },
  "cases": [
    { "input": { "exposure": 1.1 }, "changes": { "exposure": 1.1 } },
    {
      "input": { "settings": { "ambient": 0.5, "exteriorContext": "urban" } },
      "changes": {
        "environment": { "ambient": 0.5, "exteriorContext": "urban" }
      }
    },
    {
      "input": { "preset": "night", "settings": { "ambient": 0.1 } },
      "changes": {
        "solarStudy": null,
        "environment": {
          "preset": "night",
          "sunIntensity": 0.05,
          "sunAzimuth": 35,
          "sunElevation": 55,
          "sunKelvin": 8500,
          "ambient": 0.1,
          "reflections": 0.07,
          "studyGround": null
        }
      }
    },
    {
      "input": { "settings": { "hdrAsset": null, "hdrIntensity": null } },
      "changes": { "environment": { "hdrAsset": null, "hdrIntensity": null } }
    }
  ]
}
```

## 11. Límites

- `applyEditorTransaction` actúa como el autor si no se le dice quién llama. La edición en vivo todavía no lo dice en una visita.
- `editDocument` vuelve a validar el proyecto que `prepare` ya ha validado. Conviene evitarlo antes de pasar al registro las ediciones frecuentes.
- `automation-api.ts`, solo para desarrollo, sigue comparando además un SHA-256 del documento.
- Los paneles del editor que no pasan por `SceneCanvas` confirman cambios por su cuenta y no están en la tabla.
- La pausa de los vídeos no está cubierta: sigue siendo cosa de su cola.
