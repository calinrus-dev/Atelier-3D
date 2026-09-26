# Procedencia de assets

- `public/demo/salon.glb`, `examples/salon.glb`: salón generado localmente mediante `scripts/create-demo.ts`. Reutiliza la geometría procedural del **Selector Starly aportado por el usuario** (sofá, sillón, mesa, aparador y armario) y añade arquitectura y lámpara. No se atribuye una licencia externa inventada a ese código aportado. Uso en esta entrega para el mismo usuario; revisar los derechos del material original antes de redistribuir públicamente el código.
- `public/demo/salon.png`, renders, miniaturas, capturas y vídeo: generados a partir de ese salón por el renderer de Atelier. No usan bancos de imágenes ni servicios remotos.
- `examples/fixtures/`: geometría triangular, instancias y texturas generadas para pruebas; el mapa de textura es un render propio del salón.
- `apps/desktop/icon.svg`: icono vectorial creado para esta aplicación; no procede de una marca externa.
- `Selector Starly/`: conservado intacto. Los modelos Kenney mantienen su LICENSE CC0 original. Los modelos de `public/models/library` siguen siendo **aportados por el usuario**; no se han copiado a la demo distribuida ni se han reclasificado como CC0. `comedor.glb` se utilizó solo para probar el decoder Meshopt local.
- FFmpeg/ffprobe: instalación existente del usuario; no se redistribuyen sus ejecutables. La aplicación permite seleccionarlos y ofrece secuencia PNG cuando no están disponibles.
- Fuentes: tipografía del sistema. Ninguna fuente se descarga al abrir la aplicación.
- Fondos de estudio y mapas de madera, lino, yeso y piedra: generados por código local de esta entrega, sin imágenes de terceros. El entorno de iluminación usa RoomEnvironment de Three.js bajo su licencia MIT, recogida en los avisos.

Dependencias de software: consultar `DEPENDENCIES.md` y los textos recopilados en `THIRD_PARTY_NOTICES.txt`.

## Catálogo incluido en 0.3

56 modelos GLB, disponibles sin conexión; originales descargados de sus fuentes oficiales. `public/catalog/manifest.json` registra autor, licencia, procedencia, dimensiones, bytes y SHA-256 de cada archivo preparado. `assets/source/catalog-sources.json` registra los originales. Las miniaturas son renders locales de esos modelos.

- 54 muebles y accesorios de [Kenney Furniture Kit 2.0](https://kenney.nl/assets/furniture-kit), Kenney, **CC0 1.0**. Se normalizaron orientación, origen y dimensiones de referencia. Son modelos esquemáticos; esas medidas no son una ficha de fabricante.
- [SheenChair](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/SheenChair), Eric Chadwick / Wayfair, **CC0 1.0**. El README de origen indica que es un modelo de ejemplo, no un producto comercial real. Se conserva la escala del archivo y se centra su origen.
- [SheenWoodLeatherSofa](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/SheenWoodLeatherSofa), original de Fran Calvente (2021, CC0); mejoras de Eric Chadwick / Darmstadt Graphics Group (2024, **CC BY 4.0**). La versión incluida conserva ambas atribuciones, escala del origen y materiales compatibles. Origen centrado y GLB reexportado con Three.js. Al exportar, la atribución viaja en los extras del GLB y los metadatos del proyecto; la publicación muestra los créditos e incluye `CREDITOS.md`.

Textos legales y README de origen: `public/catalog/licenses/`. La licencia CC BY 4.0 exige mantener la atribución y señalar las modificaciones al redistribuir el sofá. Las ediciones de color, escala o disposición también pueden proceder del usuario.

Las siete composiciones de estancia se han dispuesto para Atelier; no se presentan como proyectos de interiorismo firmados por terceros. Combinan los recursos acreditados anteriores. Los doce acabados y sus normales son procedurales propios. `public/brand.svg`, `packages/ui/Icons.tsx` y los iconos nativos derivados son vectores originales de esta entrega.

[Poly Haven](https://polyhaven.com/license/) y [ambientCG](https://docs.ambientcg.com/license/) aparecen como fuentes adicionales con contenido CC0. No se empaquetan sus catálogos completos, ni imágenes de sus páginas, ni un importador conectado a sus API. Los ficheros ajenos presentes en Selector Starly siguen sin redistribuirse.

## Adiciones 0.9.5

`public/fonts/NotoSans.ttf`: Noto Sans Regular estática, sin modificar, de https://github.com/notofonts/noto-fonts/blob/main/hinted/ttf/NotoSans/NotoSans-Regular.ttf. SHA256 B85C38ECEA8A7CFB39C24E395A4007474FA5A4FC864F6EE33309EB4948D232D5. Licencia SIL Open Font License 1.1 del mismo repositorio, `public/fonts/OFL.txt` (Copyright 2018 The Noto Project Authors). Fuente embebida por subconjunto en PDF; cobertura latina, griega y cirílica, sin prometer CJK/hindi. Se probó la variante estática: la variable anterior producía glifos incompletos con el subconjunto de fontkit.

El ambiente sonoro opcional del MP4 se sintetiza mediante FFmpeg con osciladores; no contiene una grabación o música descargada. Los sonidos de acciones y pasos se sintetizan con Web Audio.

`public/asset-credits.txt` reúne las atribuciones reales del catálogo y sus transformaciones. La app abre ese archivo legal, los avisos de dependencias y OFL desde Configuración. Este documento de desarrollo no se incluye como contenido de la interfaz.
