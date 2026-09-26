import { describe, expect, it } from "vitest";
import { packMedia, unpackMedia } from "../packages/scene-core/media-resource";
import { parseEnvironment } from "../packages/scene-core/environment-texture";
import { environmentBakeLights } from "../packages/scene-core/environment-sampling";
export function hdrFixture() {
  const header = new TextEncoder().encode(
      "#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 4 +X 4\n",
    ),
    data = new Uint8Array(header.length + 4 * 4 * 4);
  data.set(header);
  for (let i = header.length; i < data.length; i += 4)
    data.set([128, 128, 128, 129], i);
  return data.buffer;
}
describe("Medios integrados", () => {
  it("conserva bytes binarios y rechaza tipo, longitud y cabecera manipulados", () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 5]).buffer,
      packed = packMedia(bytes, "audio/wav");
    expect(unpackMedia(packed, "audio/wav")).toEqual(bytes);
    expect(() => unpackMedia(packed, "image/vnd.radiance")).toThrow();
    const copy = packed.slice(0);
    new DataView(copy).setUint32(12, 0xfffffff0, true);
    expect(() => unpackMedia(copy, "audio/wav")).toThrow();
    expect(() => unpackMedia(new ArrayBuffer(2), "audio/wav")).toThrow();
  });
  it("decodifica HDR y reparte su energía en luz difusa; limita tamaño antes de asignar memoria", () => {
    const texture = parseEnvironment(hdrFixture());
    expect(texture.image.width).toBe(64);
    expect(texture.image.height).toBe(32);
    const lights = environmentBakeLights(texture, 1, 0, 48);
    expect(lights.children).toHaveLength(48);
    const energy = lights.children.reduce(
      (s, l) => s + (l as import("three").DirectionalLight).color.r,
      0,
    );
    expect(energy).toBeGreaterThan(12);
    expect(energy).toBeLessThan(14);
    texture.dispose();
    const bomb = new TextEncoder().encode(
      "#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 50000 +X 50000\n",
    );
    expect(() => parseEnvironment(bomb.buffer)).toThrow(/megapíxeles/);
  });
});
