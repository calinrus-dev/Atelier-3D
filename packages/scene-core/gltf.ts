import { t as uiText } from "../i18n";
import { WebIO, type JSONDocument } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { inspectGLB } from "./index";
export async function packGLTF(
  json: JSONDocument["json"],
  resources: JSONDocument["resources"],
): Promise<ArrayBuffer> {
  if (json.asset?.version !== "2.0")
    throw Error(uiText("Se requiere glTF 2.0"));
  for (const entry of [...(json.buffers ?? []), ...(json.images ?? [])]) {
    const uri = entry.uri;
    if (uri && !uri.startsWith("data:") && !resources[uri])
      throw Error(uiText("Falta la dependencia {0}", [uri]));
  }
  const io = new WebIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder });
  const doc = await io.readJSON({ json, resources });
  const output = await io.writeBinary(doc);
  const bytes = output.slice().buffer as ArrayBuffer;
  inspectGLB(bytes);
  return bytes;
}
