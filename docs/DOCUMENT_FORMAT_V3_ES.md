# Formato de documento, versión 3

Contrato de `q1:document-format-contract` ([issue 50](https://github.com/calinrus-dev/Atelier-3D/issues/50)). Fija qué se guarda, qué se rechaza y qué límites comparten TypeScript y Rust. El código está en `packages/document/format.ts` y `packages/document/index.ts`; las pruebas, en `tests/document-format.test.ts`.

| Pieza                           | Con este contrato                                  | Con `q1:document-format-guard` |
| ------------------------------- | -------------------------------------------------- | ------------------------------ |
| Leer las versiones 1 y 2        | Como hasta ahora: descarta los campos desconocidos | Los conserva                   |
| Leer la versión 3 en TypeScript | Sí, y rechaza lo que no podría devolver intacto    | Conserva lo desconocido        |
| Leer la versión 3 en Rust       | No: `storage::validate` la rechaza                 | Sí                             |
| Escribir la versión 3           | Nadie                                              | Todos los guardados            |

El lector llega antes que el escritor a propósito: cuando algo escriba la versión 3, el lector ya estará probado. Hasta que Rust la acepte, la app de escritorio no puede abrir ninguna.

## 1. Envoltorio

```json
{
  "format": "atelier-project",
  "version": 3,
  "writerVersion": "1.6.0",
  "requires": ["scenario-deltas"]
}
```

Estos cuatro campos están en la raíz y mantienen nombre, tipo y significado en cualquier versión futura. Un lector decide con ellos antes de interpretar nada más.

| Campo           | Regla                                                                                                                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`       | Entero. Sube solo cuando un lector antiguo no podría protegerse leyendo `requires`. Añadir campos o funciones no la sube.                                                                       |
| `writerVersion` | SemVer de la app que guardó. Es informativo: sirve para decir "guardado con Atelier 1.6.0". No decide la compatibilidad, porque un número de versión no dice qué usa este documento.            |
| `requires`      | Funciones que hay que entender para abrir y guardar sin daño. Sin repetidos. El escritor la recalcula en cada guardado a partir de lo que contiene el archivo y la escribe en orden alfabético. |

En la versión 3 los dos últimos son obligatorios. Las versiones 1 y 2 no los llevan; si aparecen, se validan y `requires` se respeta igual.

No hay un campo `formatVersion`: la 1.3.0 solo mira `version` y descartaría en silencio cualquier otro.

### Qué necesita una entrada en `requires`

Un cambio la necesita si un lector que lo ignora, aun conservándolo tal cual, puede:

1. No saber leerlo: un valor nuevo en un enumerado, un rango más amplio u otra forma en un campo que ya existe.
2. Romperlo al editar: el campo nuevo apunta a nodos, opciones u otros elementos y hay que actualizarlo cuando cambian.
3. Entender mal el resto del documento.

No la necesita un campo opcional cuya ausencia significa "como hasta ahora" y que tolera quedarse desfasado.

| Cambio                                                | Entrada                                               |
| ----------------------------------------------------- | ----------------------------------------------------- |
| `lighting.toneMapping` opcional, ausente = ACES       | Ninguna                                               |
| Un operador más en `toneMapping` cuando ya se publicó | `tone-mapping-NOMBRE`                                 |
| Una superficie nueva en `material.surface`            | Sí; una cubre todas las de la misma versión publicada |
| Grupos en la raíz con listas de identificadores       | Sí                                                    |
| Escenarios guardados como diferencias                 | `scenario-deltas`                                     |

El punto de partida es el esquema de 1.5 en el commit de este contrato: `leather`, `velvet`, `smooth`, `liquid` y `exteriorContext` no llevan entrada.

## 2. Abrir: editar, proteger o rechazar

Se evalúa en este orden y se detiene en la primera fila que se cumpla.

| Condición                                                   | Resultado                                                                       |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Envoltorio mal formado                                      | Rechazar, código `invalid`                                                      |
| `version` mayor que 3                                       | Rechazar, código `version`                                                      |
| `requires` contiene algo que esta compilación no entiende   | Rechazar, código `requires`, con la lista                                       |
| El contenido no cumple el esquema o tiene referencias rotas | Rechazar con el error de validación                                             |
| Una diferencia de escenario no se puede aplicar             | Rechazar, código `invalid`                                                      |
| Versión 1 o 2                                               | Migrar y editar                                                                 |
| Hay una clave reservada                                     | Rechazar, código `invalid`                                                      |
| Guardar borraría algún campo                                | Ahora: rechazar, código `unknown-fields`. Con el guard: abrir en modo protegido |
| Ninguna de las anteriores                                   | Editar                                                                          |

Los rechazos son `DocumentFormatError`, con `code` y `details`. El mensaje reutiliza el texto ya traducido "Proyecto o versión no compatible" y añade los detalles.

"Guardar borraría algún campo" se mide, no se supone. `lostFields` compara lo leído con lo que devuelve el esquema y lista lo que falta, por ejemplo `nodes.*.weather`. Cuando el guard haga que el esquema conserve lo desconocido, la lista saldrá vacía sola; si olvida un nivel, el documento se abrirá protegido en vez de perder datos.

### Modo protegido

Lo implementa `q1:document-protected-mode`. Hasta entonces, un documento así se rechaza con el código `unknown-fields`:

- El proyecto se ve y se recorre. Los comandos que lo cambian no están disponibles, y un aviso enumera los campos y `writerVersion`.
- El bloqueo vive en `apps/desktop/src/backend.ts`: `saveProject` y `saveThumbnail` se niegan a escribir un identificador abierto como protegido. Deshabilitar botones no basta, porque también guardan el autoguardado, el cierre de la ventana, un simple movimiento de cámara (`cameraDirty`), el tutorial y el cambio de nombre.
- "Guardar una copia" crea un UUID nuevo sin los campos enumerados. El archivo original queda byte a byte igual.

Hay una segunda barrera en el almacén, por si falla la interfaz: antes de sustituir un archivo, `storage::save` lee su envoltorio y se niega si la versión es mayor que la que se va a escribir o si `requires` contiene algo que no entiende. Ningún escritor baja la versión de un archivo.

## 3. Campos desconocidos

En la versión 3, un campo que el lector no conoce se guarda igual que se leyó. Vive y muere con el objeto que lo contiene: se copia al duplicarlo y desaparece al borrarlo.

| Nivel                                                                              | Regla                                                                                                       |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Raíz                                                                               | Conservar                                                                                                   |
| Nodo y sus objetos: estancia, huecos, escalera, comportamiento, audio, comercial   | Conservar                                                                                                   |
| Material, `liquid`, `supply`                                                       | Conservar. Aplicar un acabado sustituye el material completo, incluidos sus campos desconocidos             |
| `material.maps`                                                                    | Conservar. El valor tiene que ser el hash de un recurso del proyecto: Rust ya lo exige para cualquier clave |
| `lighting`, `environment`, `section`                                               | Conservar. Los comandos modifican campos sueltos; no sustituyen el objeto                                   |
| Opción y sus valores                                                               | Conservar                                                                                                   |
| Planta, zona, vista, cámara, luz, cota, recurso, crédito, vídeo, catálogo, paquete | Conservar                                                                                                   |
| Escenario                                                                          | Conservar. En una diferencia, el campo es una sección más                                                   |
| `issuedProposals`, `clientDecision`                                                | Conservar. `revision` es el hash de la propuesta entera: si se le quita un campo, deja de corresponder      |
| `solarStudy`, entradas de `notebook`                                               | Cerrados: su esquema es estricto y rechaza lo desconocido. Un campo nuevo exige una entrada en `requires`   |
| `architecture`                                                                     | Derivado: se recalcula al validar. No puede contener datos propios                                          |
| Interior de un campo desconocido                                                   | Se copia sin interpretarlo                                                                                  |

Reglas comunes:

- Claves reservadas. `__proto__`, `constructor` y `prototype` se rechazan en cualquier nivel de la versión 3, aunque el esquema las deje pasar. Tampoco son identificadores válidos en ninguna versión. En las versiones 1 y 2 se descartan con el resto de lo desconocido y nunca llegan a memoria. La comprobación tiene que ser explícita: `z.looseObject` de Zod 4.6.7 omite `__proto__` pero conserva `constructor`.
- Mapas. En `materials`, `selections` y `resources` las claves son datos, no campos. Una clave que no cumple su patrón es un error.
- Números. Un campo nuevo no guarda enteros mayores de 2^53: JavaScript los redondea al leer. Se escriben como texto.
- Anidamiento. `serde_json` no lee más de 128 niveles.
- Recursos. Nada se elimina de `resources` mientras haya campos desconocidos, porque pueden apuntar a uno. Hoy ninguna función lo poda.
- Portable, copias de recuperación y `migration-backups` conservan todo: Rust guarda el `Value` que recibe.
- Publicar es lo contrario de guardar. Una publicación solo lleva los campos que el esquema conoce, porque uno desconocido puede ser privado. `publication()` copia objetos enteros (`lighting`, `views`, `options`, `levels`, `zones`, `lights`, `roomConfig`), así que en cuanto el esquema conserve lo desconocido hay que filtrarlos allí.

## 4. Escenarios como diferencias

Un escenario completo repite todos los nodos. En su lugar, `snapshots` puede contener diferencias respecto a otro escenario completo del mismo archivo:

```json
{
  "id": "reforma",
  "label": "Reforma",
  "created": "2026-12-29T07:00:00.000Z",
  "base": "estado-actual",
  "omitted": ["lighting"],
  "removed": ["tabique-3"],
  "placed": [{ "at": 17, "node": { "id": "mesa", "parentId": null } }],
  "selections": { "tapizado": "lino" }
}
```

El nodo del ejemplo está abreviado: en el archivo cada registro es un nodo completo. Una entrada con `base` es una diferencia; sin `base`, un escenario completo. "Sección" es cualquier clave que no sea `id`, `label`, `created` ni `nodes`: hoy `budget`, `bake`, `zones`, `levels`, `lighting`, `lights`, `selections`, `options`, `resources`, `camera` y `measurements`, más las que un lector no conozca.

En memoria todos los escenarios están completos. Las diferencias solo existen en el archivo.

### Aplicar

1. Partir de los nodos de la base, en su orden, sin los de `removed` ni los que tengan el identificador de algún registro de `placed`.
2. Recorrer `placed`. Para cada registro, pasar nodos de esa lista al resultado hasta que tenga `at` elementos y añadir el registro. Al terminar, añadir los que queden.
3. Partir de las secciones de la base. Cada sección presente en la diferencia sustituye entera a la de la base; las nombradas en `omitted` se quitan.
4. `id`, `label` y `created` son los de la diferencia.

`at` es la posición final del nodo. Con eso bastan dos listas: un registro cuyo identificador está en la base la modifica o la mueve, y uno que no está la amplía. El orden importa: forma parte del hash de las propuestas y de la iluminación calculada.

La ausencia también se hereda. Si la base no tiene `lighting` y la diferencia no la menciona, el escenario tampoco la tiene y usa la de la escena viva, igual que hoy.

### Validar

- `requires` incluye `scenario-deltas` si hay alguna diferencia.
- `base` nombra un escenario completo anterior en la lista. Nunca otra diferencia, así que no hay cadenas ni ciclos.
- Cada identificador de `removed` está en la base y aparece una vez.
- Al llegar a cada registro de `placed`, el resultado tiene exactamente `at` elementos. Una posición desordenada o inalcanzable es un error.
- `omitted` solo nombra secciones que la base tiene y la diferencia no trae, una vez cada una. Nunca `nodes` ni `selections`, que todo escenario tiene.
- Una diferencia no lleva `nodes`, y un escenario completo no puede llevar `base`, `omitted`, `removed` ni `placed`.
- `removed` y `placed` tienen hasta 10.000 entradas, y `omitted` hasta 32.
- El escenario resultante pasa la misma validación que uno completo: nodos, jerarquía, opciones, recursos y límites. Un archivo se expande como mucho a 130.000 nodos: 12 escenarios y la escena.

### Invertir

La inversa no se guarda. La base está en el mismo archivo, así que la diferencia de B respecto a S se calcula igual que la de S respecto a B, y aplicarla devuelve B. La prueba intercambia los papeles y comprueba que se recuperan los dos.

### Codificar

Vale cualquier codificador que cumpla las reglas. El del guard tiene que ser determinista, para que el mismo documento produzca los mismos bytes:

1. El primer escenario se guarda completo.
2. Para cada uno de los siguientes se calcula la diferencia con cada escenario ya guardado completo y se elige la que ocupe menos; en caso de empate, la de la base más antigua.
3. Si ninguna ocupa menos que el escenario completo, se guarda completo y pasa a ser candidato a base.
4. Un nodo se queda en su sitio si es igual al de la base, incluidos sus campos desconocidos, y su posición en la base es posterior a la del último que se quedó. Los demás van a `placed`.

Un escenario no cambia después de capturarlo, salvo su etiqueta, así que el resultado se puede reutilizar entre guardados mientras el objeto sea el mismo. Borrar el que servía de base no afecta a los demás: en memoria están completos y se codifican de nuevo.

### Por qué la base es un escenario y no la escena viva

La escena viva cambia con cada edición. Usarla de base obligaría a recalcular todas las diferencias en cada autoguardado y a guardar un hash para detectar una base alterada. Un escenario está congelado y se escribe en el mismo archivo y en la misma operación atómica, así que la referencia basta. El precio es una copia completa más.

### Por qué se guardan nodos enteros y no campos sueltos

Cada registro se valida como un nodo cualquiera en los dos lenguajes, y lo desconocido viaja con él sin reglas propias. Un parche por campos tendría que distinguir "sin cambios", "borrado" y `null`, que es un valor válido de `parentId`.

### Tamaño

JSON compacto con nodos de 380 bytes de media, medido con el codificador de referencia de la prueba. El porcentaje son los nodos que cada escenario cambia respecto a la base.

| Escena de 12 escenarios | 5.000 nodos       | 10.000 nodos      |
| ----------------------- | ----------------- | ----------------- |
| 12 copias completas     | 23,6 MiB, no cabe | 47,2 MiB, no cabe |
| 1 % de nodos distintos  | 3,8 MiB           | 7,7 MiB           |
| 10 %                    | 5,7 MiB           | 11,4 MiB          |
| 25 %                    | 8,9 MiB           | 17,7 MiB          |
| 50 %                    | 14,1 MiB          | 28,2 MiB, no cabe |

Hoy, con el JSON sangrado que escribe Rust, caben 4 escenarios de 5.000 nodos. En compacto cabrían 10. El límite sigue existiendo: 12 escenarios de 10.000 nodos que cambien la mitad no caben, y la captura que no cabe se rechaza entera.

## 5. Límites

Esta tabla es la única fuente. `tests/document-format.test.ts` la compara con `LIMITS`, y las pruebas de Rust leerán el mismo bloque.

<!-- format-table -->

```json
{
  "features": ["scenario-deltas"],
  "reservedKeys": ["__proto__", "constructor", "prototype"],
  "limits": {
    "fileIdLength": 179,
    "localIdLength": 180,
    "affineTolerance": 1e-10,
    "affineRepair": 1e-7,
    "minDeterminant": 1e-12,
    "nodes": 10000,
    "ancestors": 100,
    "options": 1000,
    "minVariants": 2,
    "maxVariants": 30,
    "scenarios": 12,
    "levels": 32,
    "zones": 100,
    "documentBytes": 20971520,
    "assetBytes": 209715200
  }
}
```

`nodes`, `options`, `levels` y `zones` cuentan por escena: la viva y cada escenario por separado. `ancestors` son los antepasados de un nodo, sin contarlo a él. `minVariants` y `maxVariants` son los valores de una opción.

### Identificadores

| Clase     | Se usa en                                                                                       | Regla                                   |
| --------- | ----------------------------------------------------------------------------------------------- | --------------------------------------- |
| `fileId`  | Proyecto, recurso de biblioteca, nodo, opción y escenario                                       | De 1 a 179 caracteres `A-Z a-z 0-9 _ -` |
| `localId` | Planta, zona, vista, valor de opción, hueco de forjado, catálogo y `sourceBinding.definitionId` | De 1 a 180, y admite además `:` `/` `.` |

`fileId` es lo que `valid_id` de `storage.rs` acepta desde siempre, también para nodos, opciones y escenarios. TypeScript admitía ahí `:` `/` `.` y el guardado fallaba después; ahora rechaza lo mismo que Rust y no hay que tocar Rust.

Un nodo no forma el nombre de ningún archivo, pero hay otra razón para no admitir separadores: la app compone identificadores derivados como `wall:NODO:ARISTA:0` o `asset:HASH:RUTA`, que serían ambiguos. Ninguna función genera un nodo, una opción o un escenario con esos caracteres. Donde sí aparecen es en plantas (`level-2.7`) y definiciones de origen, que Rust no comprueba.

El escritor genera UUID v4 en minúsculas. Windows no distingue mayúsculas, así que dos proyectos que solo se diferencien en eso compartirían archivo.

### Fila afín

La tolerancia es 1e-10 por componente, la de Rust. Medido:

- Las cuentas en float64 dejan un residuo mucho menor. En 200.000 cadenas de cinco padres con escalas no uniformes, invertir y multiplicar se desvía 1,7e-12 como máximo.
- Pasar una matriz afín por float32 no mueve la fila: 0 y 1 son exactos.
- Invertir en float32 se desvía hasta 2,4e-7. De 100.000 casos, el 49 % cumple 1e-10, el 17 % queda entre 1e-10 y 1e-7, y el 34 % pasa de ahí. 1e-7 tampoco era una tolerancia para float32: admite el vecino de 1 por abajo y rechaza el de arriba.
- El error se ve. Un residuo de 1e-7 en la fila desplaza 1 mm a 100 m del origen y 10 cm a 1 km. Con 1e-10 son 0,001 mm y 0,1 mm.

`loadGLB` copia la matriz de un GLB externo sin tocarla. Con un residuo entre 1e-10 y 1e-7 se podía importar y editar el modelo, y después el proyecto no se guardaba. Ahora `matrixSchema` acepta hasta `affineRepair`, como antes, y reescribe la fila como 0, 0, 0, 1 si pasa de `affineTolerance`. Las matrices que ya cumplen 1e-10 no se tocan ni en el último bit: la iluminación calculada y las propuestas se identifican por el hash de ese contenido.

`affineRepair` limita el mayor error de los cuatro componentes, no su suma: una fila con 6e-8 en dos de ellos se repara. Queda fuera el residuo de 1e-7 o más, que se rechaza igual que antes. Le corresponde al importador corregirlo.

### Determinante

El valor absoluto tiene que llegar a 1e-12 y ser finito. Es justo el de un modelo en décimas de milímetro, con escala 1e-4: Rust lo admitía y TypeScript no, por comparar con `>`. Con elementos del orden de 1e200 sale infinito o NaN, y los dos lenguajes lo rechazan.

### Bytes

`documentBytes` se mide sobre lo que se escribe: JSON compacto en UTF-8, con los escenarios ya codificados. El almacén tiene la última palabra. `encodeProject` lo comprueba en cada guardado y también al capturar un escenario, de modo que el que no cabe se rechaza entero y el proyecto se puede seguir guardando. `validateProject` no mide.

`assetBytes` limita cada GLB guardado y el tamaño que declara `resources`. Un paquete portable admite además 999 recursos y 500 MiB en total; solo lo comprueba Rust.

### Vectores

Los dos lenguajes tienen que dar el mismo resultado con estos valores. En `affineRow`, Rust acepta `kept` y rechaza `repaired` e `invalid`. `determinant` escala el primer elemento de la identidad.

<!-- format-vectors -->

```json
{
  "fileId": {
    "valid": ["piso-1", "A_b-9", "7f3a2c1e-9f1c-4a7e-b2d3-5c6e7f8a9b0c"],
    "invalid": [
      "",
      "a:b",
      "a/b",
      "a.b",
      "../x",
      "a b",
      "mesa\n",
      "año",
      "__proto__",
      "constructor"
    ]
  },
  "localId": {
    "valid": ["v0", "level-2.7", "asset:7f3a:0/12"],
    "invalid": ["", "a b", "a\\b", "mesa\n", "año", "__proto__", "prototype"]
  },
  "hash": {
    "valid": [
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    ],
    "invalid": [
      "",
      "0123456789ABCDEF0123456789abcdef0123456789abcdef0123456789abcdef",
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcde",
      "g123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    ]
  },
  "writerVersion": {
    "valid": ["1.6.0", "0.9.5", "1.6.0-beta.1", "2.0.0+linux"],
    "invalid": ["", "1.6", "v1.6.0", "01.6.0", "1.6.0.1", "1.6.0-beta_1"]
  },
  "requires": {
    "valid": [[], ["scenario-deltas"], ["scenario-deltas", "wall-graph-2"]],
    "invalid": [
      "scenario-deltas",
      [""],
      ["Wall"],
      ["wall--graph"],
      ["-wall"],
      ["wall", "wall"]
    ]
  },
  "affineRow": {
    "kept": [
      [0, 0, 0, 1],
      [0, 0, 0, 0.9999999999999999],
      [0, 0, 0, 1.0000000000017],
      [1e-10, 0, 0, 1]
    ],
    "repaired": [
      [0, 0, 0, 0.9999999403953552],
      [0, 1.1e-10, 0, 1],
      [0, 0, 3e-8, 1]
    ],
    "invalid": [
      [0, 0, 0, 1.0000001192092896],
      [1e-7, 0, 0, 1],
      [0, 0, 0, -1]
    ]
  },
  "determinant": {
    "valid": [1, -1, 1e-12],
    "invalid": [0, 9e-13]
  }
}
```

## 6. Diferencias entre TypeScript y Rust

La regla es que todo lo que acepta `validateProject` lo acepte `storage::validate`. Al revés no hace falta: TypeScript comprueba más cosas.

| Regla                                              | TypeScript antes            | Rust                          | Ahora                             |
| -------------------------------------------------- | --------------------------- | ----------------------------- | --------------------------------- |
| Identificador de proyecto, nodo, opción, escenario | Hasta 180 y con `:` `/` `.` | Hasta 179, sin ellos          | Igual que Rust                    |
| Fila afín                                          | Suma menor que 1e-7         | 1e-10 por componente          | Igual que Rust tras la reparación |
| Determinante 1e-12 exacto                          | Rechaza                     | Acepta                        | Acepta                            |
| Recursos de un escenario ausentes del proyecto     | Acepta                      | Rechaza                       | Rechaza                           |
| Tamaño declarado de un recurso                     | Sin límite                  | 200 MiB al guardar el archivo | 200 MiB                           |
| Documento mayor de 20 MiB                          | Acepta                      | Rechaza, contando la sangría  | Rechaza en compacto               |

Comprobado con 80.000 documentos generados a propósito cerca de los límites y el `validate` de Rust, que es idéntico en la 1.3.0 y en este commit:

- Antes, Rust rechazaba 7.135 de los 29.946 que aceptaba TypeScript. Ahora, ninguno de 27.033.
- De los 22.811 que se podían guardar, 21.648 se abren igual, byte a byte. Los otros 1.163 usan un identificador reservado o declaran un recurso de más de 200 MiB. La app no produce ninguno de los dos.

Desde `q1:document-format-guard`, Rust rechaza además el determinante no finito y los identificadores reservados, y los dos lenguajes miden el mismo JSON compacto.

## 7. Migración

| Paso   | Cuándo                       | Qué cambia                                                                                                                                                        |
| ------ | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 -> 2 | Al abrir, en memoria         | `version`. El esquema es el mismo: todo lo que añadió la 2 es opcional. Rust guarda el original en `migration-backups/ID.v1.json` la primera vez que lo sustituye |
| 2 -> 3 | Primer guardado con el guard | El envoltorio y la forma de guardar los escenarios. Rust guarda el original en `migration-backups/ID.v2.json`                                                     |
| 1 -> 3 | Primer guardado con el guard | Los dos pasos seguidos, con el original en `ID.v1.json`                                                                                                           |
| 3 -> 2 | Nunca                        | No se ofrece: reabriría la pérdida que la versión 3 evita                                                                                                         |

El paso de 2 a 3 es determinista:

1. Leer con las reglas de la 2, conservando los campos desconocidos: puede haberlos si el archivo pasó por una compilación más nueva.
2. Escribir `version: 3` y `writerVersion` con la versión de la app.
3. Codificar los escenarios (apartado 4).
4. Calcular `requires`: `["scenario-deltas"]` si alguno quedó como diferencia, `[]` si no.

No cambian identificadores, hashes, orden de nodos, matrices ni contenido de los escenarios, así que siguen valiendo la iluminación calculada, las propuestas emitidas y la elección del cliente. `architecture` y los puntos de respaldo de las cotas se recalculan al abrir, como hasta ahora.

Se escribe siempre la versión 3, también cuando el proyecto no usa nada nuevo. Escribir la 2 "cuando se pueda" obligaría a recordar qué campos conocía cada versión publicada, y un olvido vuelve a perder datos en silencio.

## 8. Lo que no tiene arreglo

La 1.3.0, del 22/12/2026, es la única versión publicada en GitHub. Ya no se puede cambiar. Ejecutado su código sobre documentos nuevos:

| Documento                                  | Qué hace la 1.3.0                      |
| ------------------------------------------ | -------------------------------------- |
| Versión 2 con `exteriorContext` o `liquid` | Lo abre y borra esos campos sin avisar |
| Versión 2 con `surface: "leather"`         | Lo rechaza con un error de validación  |
| Versión 2 con `requires`                   | Lo abre e ignora la lista              |
| Versión 3                                  | Lo rechaza, en TypeScript y en Rust    |

- Solo `version: 3` detiene a la 1.3.0. `requires` protege de las versiones que ya lo leen, no de ella.
- La pérdida se consolida sola: la 1.3.0 autoguarda a los 45 segundos si algo cambió, y mover la cámara cuenta. El archivo anterior queda en `ID.json.bak` durante un guardado más, y en los puntos de recuperación si el proyecto se guardó en ese equipo.
- Un proyecto de versión 3 no aparece en la lista de recientes de la 1.3.0, porque descarta los que no valida. El archivo sigue en el disco.

Cada versión publicada que escriba la 2 con campos nuevos amplía el problema, porque la siguiente tampoco podrá avisar a esos equipos. Por eso conviene que `q1:document-format-guard` entre antes de publicar la próxima.

## 9. Para `q1:document-format-guard`

TypeScript:

1. Conservar lo desconocido en todos los niveles abiertos del apartado 3, con una prueba generada desde `projectSchema` que inyecte un campo en cada objeto y siga guardar, reabrir y portable.
2. Filtrar esos campos en `publication()`, con su prueba: un campo desconocido no llega al manifiesto.
3. Separar abrir de validar. `lostFields` recorre el documento entero y solo hace falta al abrir; `validateProject` se ejecuta en cada edición estructural.
4. Codificar al guardar, comprobar `documentBytes` sobre lo codificado y retirar de `checkProject` la medida de la versión 2.
5. Sellar `writerVersion`, calcular `requires` y escribir la versión 3 desde `newProject`.
6. Modo protegido, con el bloqueo en `saveProject` y `saveThumbnail`. Los documentos guardados entran por `readProject`, `portable_open` (`ProjectHome.tsx`), `recovery_restore` (`RecoveryPanel.tsx`) y `resource_pack_open` (`ResourcePacks.tsx`).
7. Textos nuevos en los siete idiomas: aviso de proyecto protegido y "Guardar una copia".

Rust:

1. Aceptar la versión 3 con las reglas de los apartados 1 y 4, y dar el mismo resultado que TypeScript en los vectores y en las diferencias rotas de la prueba.
2. La barrera de `storage::save` contra sustituir un documento más nuevo.
3. Copia `ID.v2.json` al migrar, y mostrarla en `recovery::list`.
4. Rechazar los nombres reservados en `valid_id` y el determinante no finito: `!(det.abs() >= 1e-12)` en vez de `det.abs() < 1e-12`. Los nombres reservados son los únicos vectores en los que Rust todavía no coincide.
5. Mostrar en recientes los proyectos de una versión que no se puede abrir, en lugar de ocultarlos.
6. Escribir también compacto el `project.json` del portable.

Fuera de este contrato: los recursos de la biblioteca (`library/ID.json`) guardan nodos sin envoltorio, así que no tienen versión que rechazar.

Las pruebas de Rust leen este archivo:

````rust
fn published(name: &str) -> Value {
    let contract = include_str!("../../../../docs/DOCUMENT_FORMAT_V3_ES.md");
    let block = contract.split(&format!("<!-- {name} -->")).nth(1).unwrap();
    let json = block.split("```").nth(1).unwrap().trim_start_matches("json");
    serde_json::from_str(json).unwrap()
}
````

## 10. Para `q2:tone-mapping-choice`

- `toneMapping: z.enum(["aces", "agx", "neutral"]).optional()` en `lightingSchema`. Ausente significa ACES, lo de hoy.
- No se rellena al abrir ni al migrar. `quoteTerms` calcula su hash con `lighting`, y añadir el valor por defecto invalidaría las propuestas ya emitidas.
- No lleva entrada en `requires`: una compilación con el guard que no lo conozca lo conserva y dibuja con ACES. Un cuarto operador sí la necesitará.
- Los escenarios lo reciben dentro de su sección `lighting`, y las publicaciones también, por ser un campo conocido.
- `set_environment` del agente conserva `lighting` pero sustituye `environment`. Por eso el campo va en `lighting`.
- Puede integrarse antes que el guard, pero no publicarse antes: hasta entonces se escribe la versión 2 y la 1.3.0 lo borraría.
