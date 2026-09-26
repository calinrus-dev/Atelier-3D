import { t as uiText } from "../i18n";
/** Binary media stays in the same content-addressed, portable GLB resource store.
 * It is an explicit typed payload, never executable code or a URL. */
export type MediaKind = "image/vnd.radiance" | "audio/wav" | "image/png";
export function packMedia(data: ArrayBuffer, kind: MediaKind) {
  if (!data.byteLength || data.byteLength > 50 * 1024 * 1024)
    throw Error(uiText("Recurso vacío o mayor de 50 MB"));
  const json = new TextEncoder().encode(
    JSON.stringify({
      asset: {
        version: "2.0",
        generator: "Atelier",
        extras: { atelierMedia: { version: 1, kind, bytes: data.byteLength } },
      },
      scene: 0,
      scenes: [{ nodes: [] }],
      nodes: [],
      buffers: [{ byteLength: data.byteLength }],
    }),
  );
  const jsonSize = Math.ceil(json.length / 4) * 4,
    binSize = Math.ceil(data.byteLength / 4) * 4,
    buffer = new ArrayBuffer(12 + 8 + jsonSize + 8 + binSize),
    view = new DataView(buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, buffer.byteLength, true);
  view.setUint32(12, jsonSize, true);
  view.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(buffer, 20, jsonSize).fill(32);
  new Uint8Array(buffer, 20, json.length).set(json);
  view.setUint32(20 + jsonSize, binSize, true);
  view.setUint32(24 + jsonSize, 0x004e4942, true);
  new Uint8Array(buffer, 28 + jsonSize, data.byteLength).set(
    new Uint8Array(data),
  );
  return buffer;
}
export function unpackMedia(buffer: ArrayBuffer, kind: MediaKind) {
  const v = new DataView(buffer);
  if (
    buffer.byteLength < 28 ||
    buffer.byteLength > 51 * 1024 * 1024 ||
    v.getUint32(0, true) !== 0x46546c67 ||
    v.getUint32(4, true) !== 2 ||
    v.getUint32(8, true) !== buffer.byteLength ||
    v.getUint32(16, true) !== 0x4e4f534a
  )
    throw Error(uiText("Recurso de medios inválido"));
  const jsonSize = v.getUint32(12, true);
  if (jsonSize > 4096 || jsonSize % 4 || 28 + jsonSize > buffer.byteLength)
    throw Error(uiText("Cabecera de medios inválida"));
  const json = JSON.parse(
      new TextDecoder().decode(new Uint8Array(buffer, 20, jsonSize)),
    ),
    meta = json.asset?.extras?.atelierMedia;
  const size = v.getUint32(20 + jsonSize, true);
  if (
    meta?.version !== 1 ||
    meta.kind !== kind ||
    !Number.isInteger(meta.bytes) ||
    meta.bytes < 1 ||
    meta.bytes > size ||
    size - meta.bytes > 3 ||
    28 + jsonSize + size !== buffer.byteLength ||
    v.getUint32(24 + jsonSize, true) !== 0x004e4942
  )
    throw Error(uiText("Contenido de medios inválido"));
  return buffer.slice(28 + jsonSize, 28 + jsonSize + meta.bytes);
}
