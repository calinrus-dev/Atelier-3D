import { t as uiText } from "../i18n";
import { IfcAPI } from "web-ifc";
import wasm from "web-ifc/web-ifc.wasm?url";
export interface IfcPart {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  matrix: number[];
  color: number[];
}
export interface IfcElement {
  id: number;
  globalId?: string;
  name: string;
  type: string;
  parts: IfcPart[];
}
self.onmessage = async (event: MessageEvent<ArrayBuffer>) => {
  const api = new IfcAPI();
  let model = -1;
  try {
    const bytes = new Uint8Array(event.data);
    if (bytes.length > 200 * 1024 * 1024)
      throw Error(uiText("El IFC supera 200 MB"));
    if (
      !new TextDecoder().decode(bytes.subarray(0, 500)).includes("ISO-10303-21")
    )
      throw Error(uiText("El archivo no contiene una cabecera IFC STEP"));
    await api.Init(() => new URL(wasm, self.location.href).href, true);
    model = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: true });
    if (model < 0) throw Error(uiText("No se pudo abrir el modelo IFC"));
    const elements: IfcElement[] = [],
      transfers: ArrayBuffer[] = [];
    let triangles = 0;
    api.StreamAllMeshes(
      model,
      (flat, index, total) => {
        const line = api.GetLine(model, flat.expressID),
          parts: IfcPart[] = [];
        for (let i = 0; i < flat.geometries.size(); i++) {
          const placed = flat.geometries.get(i),
            geometry = api.GetGeometry(model, placed.geometryExpressID);
          try {
            const vertices = api.GetVertexArray(
                geometry.GetVertexData(),
                geometry.GetVertexDataSize(),
              ),
              indices = api
                .GetIndexArray(
                  geometry.GetIndexData(),
                  geometry.GetIndexDataSize(),
                )
                .slice();
            triangles += indices.length / 3;
            if (triangles > 5_000_000 || elements.length >= 20000)
              throw Error(
                uiText(
                  "El modelo supera 5 millones de triángulos o 20.000 elementos; exporta una parte del IFC",
                ),
              );
            const count = vertices.length / 6,
              positions = new Float32Array(count * 3),
              normals = new Float32Array(count * 3);
            for (let v = 0; v < count; v++) {
              positions.set(vertices.subarray(v * 6, v * 6 + 3), v * 3);
              normals.set(vertices.subarray(v * 6 + 3, v * 6 + 6), v * 3);
            }
            parts.push({
              positions,
              normals,
              indices,
              matrix: placed.flatTransformation,
              color: [
                placed.color.x,
                placed.color.y,
                placed.color.z,
                placed.color.w,
              ],
            });
            transfers.push(positions.buffer, normals.buffer, indices.buffer);
          } finally {
            geometry.delete();
          }
        }
        if (parts.length)
          elements.push({
            id: flat.expressID,
            globalId: line?.GlobalId?.value,
            name: String(line?.Name?.value ?? `Elemento ${flat.expressID}`),
            type: api.GetNameFromTypeCode(line?.type) ?? "IFCPRODUCT",
            parts,
          });
        if (index % 50 === 0)
          self.postMessage({
            progress: total ? Math.round((index / total) * 100) : 0,
          });
      },
      true,
    );
    if (!elements.length)
      throw Error(uiText("El IFC no contiene geometría representable"));
    self.postMessage({ elements, triangles }, { transfer: transfers });
  } catch (error) {
    self.postMessage({ error: String(error) });
  } finally {
    if (model >= 0) api.CloseModel(model);
    api.Dispose();
  }
};
