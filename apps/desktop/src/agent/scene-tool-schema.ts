import { photoSamplingSchema } from "../../../../packages/document";
import { solarStudySchema } from "../../../../packages/document/solar-study";
import { measurementEditSchema } from "../../../../packages/document/dimensions";
import { writeDocumentOperation } from "./notebook-tools";
import { z } from "zod";
import {
  materialSchema,
  roomConfigSchema,
} from "../../../../packages/document";
import { cameraSchema } from "../../../../packages/document/camera";
import {
  environmentSchema,
  lightSchema,
} from "../../../../packages/document/environment";
import { wallOpeningEditSchema } from "../../../../packages/scene-core/wall-openings";
import { poseSchema } from "../../../../packages/scene-core/automation";

const name = z.string().trim().min(1).max(100);
const ref = z
  .string()
  .min(1)
  .max(180)
  .describe(
    "UUID del editor o @alias definido antes en el lote. @alias.floor, .north, .east, .south, .west y .ceiling identifican caras de la estancia. En set_material, @alias.mesh0 identifica la primera malla de una pieza de catálogo, @alias.mesh1 la segunda.",
  );
const alias = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_-]{0,39}$/)
  .optional();
const metres = z.number().finite().min(-1000).max(1000);
const position = z
  .tuple([metres, metres, metres])
  .describe(
    "Coordenadas locales del padre [x,y,z] en metros, con Y vertical. La posición de una estancia es el centro de su suelo.",
  );
const paging = z.object({
  offset: z.number().int().min(0).optional(),
  limit: z.number().int().min(1).max(50).optional(),
});
export const readSchemas = {
  get_scene: z.strictObject({}),
  list_nodes: paging
    .extend({
      parent: ref.nullable().optional(),
      query: z.string().max(120).optional(),
    })
    .strict(),
  get_node: z.strictObject({ id: ref }),
  search_catalog: paging
    .extend({
      query: z.string().max(120).optional(),
      category: z.string().max(120).optional(),
    })
    .strict(),
  list_templates: z.strictObject({}),
  list_measurements: paging.strict(),
};
const element = { id: ref };
const place = {
  position,
  yaw: poseSchema.shape.yaw,
  scale: poseSchema.shape.scale,
};
const light = lightSchema.omit({ id: true, roomId: true }).partial().strict();
export const editSceneSchema = z.strictObject({
  revision: z
    .string()
    .max(120)
    .describe(
      "Valor revision devuelto por get_scene para el proyecto abierto.",
    ),
  operations: z
    .array(
      z.discriminatedUnion("type", [
        writeDocumentOperation,
        z.strictObject({
          type: z.literal("set_photo_sampling"),
          method: photoSamplingSchema.describe(
            "Preferencia para la próxima Foto HD. radiance-cache usa el guiado experimental mediante cascadas, off usa el integrador estándar.",
          ),
        }),
        z.strictObject({
          type: z.literal("edit_measurement"),
          edit: measurementEditSchema,
        }),
        z.strictObject({
          type: z.literal("set_solar_study"),
          study: solarStudySchema,
        }),
        z.strictObject({
          type: z.literal("create_room"),
          alias,
          name,
          width: roomConfigSchema.shape.width,
          depth: roomConfigSchema.shape.depth,
          height: roomConfigSchema.shape.height.optional(),
          position,
          ceiling: z.boolean().optional(),
        }),
        z.strictObject({
          type: z.literal("edit_wall_opening"),
          room: ref,
          edit: wallOpeningEditSchema,
          alias,
        }),
        z.strictObject({
          type: z.literal("add_template"),
          alias,
          templateId: name,
          position,
          name: name.optional(),
        }),
        z.strictObject({
          type: z.literal("add_catalog"),
          alias,
          catalogId: name,
          room: ref,
          name: name.optional(),
          ...place,
        }),
        z.strictObject({
          type: z.literal("duplicate"),
          alias,
          ...element,
          ...place,
          name: name.optional(),
        }),
        z.strictObject({ type: z.literal("delete"), ...element }),
        z.strictObject({ type: z.literal("rename"), ...element, name }),
        poseSchema
          .extend({ type: z.literal("transform"), ...element })
          .strict(),
        z.strictObject({
          type: z.literal("set_material"),
          ...element,
          slot: z.number().int().min(0).max(128),
          value: materialSchema.omit({ supply: true }).strict(),
        }),
        z.strictObject({
          type: z.literal("add_light"),
          alias,
          room: ref.optional(),
          name,
          kind: lightSchema.shape.kind,
          position,
          target: position.optional(),
          settings: light
            .omit({ name: true, kind: true, position: true, target: true })
            .optional(),
        }),
        z.strictObject({ type: z.literal("set_light"), id: ref, value: light }),
        z.strictObject({
          type: z.literal("set_environment"),
          preset: environmentSchema.shape.preset,
          exposure: z.number().min(0.5).max(1.6).optional(),
          settings: environmentSchema
            .omit({ preset: true })
            .partial()
            .strict()
            .optional(),
        }),
        cameraSchema.extend({ type: z.literal("set_camera") }).strict(),
        z.strictObject({
          type: z.literal("save_view"),
          name,
          room: ref.optional(),
          published: z.boolean().optional(),
          mode: z.enum(["scene", "plan", "walk"]).optional(),
        }),
        z.strictObject({ type: z.literal("capture_proposal"), name }),
      ]),
    )
    .min(1)
    .max(32),
});

const descriptions: Record<keyof typeof readSchemas | "edit_scene", string> = {
  get_scene:
    "Inspecciona la revisión actual del proyecto, cámara, ambiente y resúmenes de estancias, luces, vistas y propuestas.",
  list_nodes:
    "Busca nodos de la escena. Filtra por nombre o padre, usa null para raíces; pagina con offset/limit.",
  get_node:
    "Inspecciona un nodo por UUID, su transformación, material por slot y pertenencia a una estancia.",
  search_catalog:
    "Busca modelos locales por identificador, nombre, categoría o estilo. Devuelve medidas [ancho,alto,fondo] en metros y soporte.",
  list_measurements:
    "Lista cotas, referencias, coordenadas mundiales y longitud medida en metros. Las referencias nuevas en edit_measurement usan ejes locales del nodo.",
  list_templates:
    "Lista las plantillas de estancias amuebladas que puedes añadir al proyecto mediante add_template.",
  edit_scene:
    "Prepara un lote editable para aprobación del usuario. Trabaja en metros y grados; usa @alias para referenciar creaciones previas. En add_catalog conserva escala 1 salvo petición expresa. Para puertas y ventanas usa edit_wall_opening sobre una estancia y un tramo obtenido con get_node; offset es la distancia desde el inicio del tramo. Para redactar una nota, un encargo o una memoria usa write_document con título y cuerpo. Captura propuestas tras colocar muebles, materiales, luces y cámara.",
};
export const sceneToolDefinitions = Object.entries({
  ...readSchemas,
  edit_scene: editSceneSchema,
}).map(([name, schema]) => {
  const { $schema: _dialect, ...inputSchema } = z.toJSONSchema(schema, {
    io: "input",
  });
  return {
    name,
    description: descriptions[name as keyof typeof descriptions],
    inputSchema,
  };
});
