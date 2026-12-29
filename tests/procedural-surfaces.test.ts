import { afterAll, describe, expect, it } from "vitest";
import {
  MeshStandardMaterial,
  NoColorSpace,
  SRGBColorSpace,
  type DataTexture,
  type Texture,
} from "three";
import {
  applySurface,
  surfacePresets,
  type Surface,
} from "../packages/scene-core/surfaces";

const architectural = [
  "oak",
  "parquet",
  "terrazzo",
  "tiles",
  "marble",
  "concrete",
  "brick",
  "plaster",
  "stone",
] as const satisfies Surface[];
const channels = ["map", "normalMap", "roughnessMap"] as const;
type Image = { data: Uint8Array; width: number; height: number };

const image = (texture: Texture | null) => {
  expect(texture).not.toBeNull();
  return (texture as DataTexture).image as Image;
};
function dressed(kind: Surface) {
  const material = new MeshStandardMaterial();
  applySurface(material, kind);
  return material;
}
const timings: Record<string, number> = {};
const metrics: Record<string, Record<string, number>> = {};
const note = (kind: string, values: Record<string, number>) => {
  metrics[kind] = { ...metrics[kind], ...values };
};
afterAll(() => {
  console.table(metrics);
  console.log("generation ms", JSON.stringify(timings));
});

const deviation = (values: number[]) => {
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  return Math.sqrt(
    values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length,
  );
};
/** Mean of each channel over a rectangle, 0 to 255. */
function mean(source: Image, x: number, y: number, w: number, h: number) {
  const total = [0, 0, 0];
  for (let j = Math.round(y); j < Math.round(y + h); j++)
    for (let i = Math.round(x); i < Math.round(x + w); i++)
      for (let c = 0; c < 3; c++)
        total[c] += source.data[(j * source.width + i) * 4 + c];
  const count =
    (Math.round(x + w) - Math.round(x)) * (Math.round(y + h) - Math.round(y));
  return total.map((sum) => sum / count);
}
/** Mean step between neighbouring rows (or columns), indexed by the first one. */
function steps(source: Image, vertical: boolean) {
  const { data, width: size } = source;
  return Array.from({ length: size }, (_, line) => {
    const next = (line + 1) % size;
    let sum = 0;
    for (let k = 0; k < size; k++) {
      const a = (vertical ? k * size + line : line * size + k) * 4,
        b = (vertical ? k * size + next : next * size + k) * 4;
      for (let c = 0; c < 3; c++) sum += Math.abs(data[a + c] - data[b + c]);
    }
    return sum / size / 3;
  });
}

/** Face of every plank, slat, tile or brick, inset clear of the joints. */
const pieces: Record<string, () => number[][]> = {
  // Planks start at a different length in each column; stay in one half.
  oak: () => Array.from({ length: 8 }, (_, i) => [i * 128 + 24, 0, 80, 1024]),
  parquet: () =>
    Array.from({ length: 256 }, (_, i) => {
      const bx = (i >> 2) % 8,
        by = i >> 5,
        slat = (i % 4) * 32 + 8;
      return (bx + by) % 2
        ? [bx * 128 + slat, by * 128 + 12, 16, 104]
        : [bx * 128 + 12, by * 128 + slat, 104, 16];
    }),
  tiles: () =>
    Array.from({ length: 9 }, (_, i) => [
      (i % 3) * (1024 / 3) + 20,
      Math.floor(i / 3) * (1024 / 3) + 20,
      300,
      300,
    ]),
  brick: () =>
    Array.from({ length: 48 }, (_, i) => {
      const row = i >> 3,
        x = (i % 8) * 128 + (row % 2 ? 64 : 0);
      return x + 128 > 1024
        ? [x + 20, row * (1024 / 12) + 20, 40, 44]
        : [x + 20, row * (1024 / 12) + 20, 88, 44];
    }),
};

it("keeps every published preset identifier", () => {
  expect(surfacePresets.map((p) => p.id)).toEqual([
    "oak",
    "parquet",
    "terrazzo",
    "tiles",
    "marble",
    "concrete",
    "carpet",
    "stone",
    "paint",
    "plaster",
    "brick",
    "linen",
    "velvet",
    "leather",
    "smooth",
  ]);
});

describe.each(architectural)("%s", (kind) => {
  it("carries 1024 px colour, normal and roughness maps", () => {
    const start = performance.now();
    const material = dressed(kind);
    timings[kind] = Math.round(performance.now() - start);
    for (const channel of channels) {
      const { width, height, data } = image(material[channel]);
      expect([channel, width, height]).toEqual([channel, 1024, 1024]);
      expect(data).toHaveLength(1024 * 1024 * 4);
    }
    expect(material.map!.colorSpace).toBe(SRGBColorSpace);
    expect(material.normalMap!.colorSpace).toBe(NoColorSpace);
    expect(material.roughnessMap!.colorSpace).toBe(NoColorSpace);
    expect(timings[kind]).toBeLessThan(2000);
  });

  it("varies roughness in space", () => {
    const { data } = image(dressed(kind).roughnessMap);
    const values: number[] = [];
    for (let i = 1; i < data.length; i += 4) values.push(data[i] / 255);
    note(kind, { roughness: deviation(values) });
    expect(deviation(values)).toBeGreaterThan(0.025);
  });

  it("has colour, not only grey", () => {
    const { data } = image(dressed(kind).map);
    let spread = 0;
    for (let i = 0; i < data.length; i += 4)
      spread = Math.max(spread, Math.abs(data[i] - data[i + 2]));
    expect(spread).toBeGreaterThan(3);
  });

  it("wraps without a seam", () => {
    const material = dressed(kind);
    for (const channel of channels)
      for (const vertical of [true, false]) {
        const all = steps(image(material[channel]), vertical);
        const wrap = all.at(-1)!;
        const sorted = all.slice(0, -1).sort((a, b) => a - b);
        const typical = sorted[sorted.length >> 1];
        // Joints are real steps and one opens at the border, so there the wrap
        // may match the strongest interior joint. Elsewhere it is a plain line.
        const limit =
          kind in pieces
            ? sorted.at(-1)! * 1.1
            : Math.min(sorted.at(-1)!, typical * 1.75);
        note(kind, {
          [`${channel} ${vertical ? "x" : "y"}`]: wrap / typical,
        });
        expect(wrap, `${channel} ${vertical}`).toBeLessThanOrEqual(limit);
      }
  });

  it("reuses one set of buffers per preset", () => {
    const [a, b] = [dressed(kind), dressed(kind)];
    for (const channel of channels) expect(a[channel]).toBe(b[channel]);
    const owned: Texture[] = [];
    const resized = new MeshStandardMaterial();
    applySurface(resized, kind, { tileSize: 1.5, rotation: 30 }, owned);
    expect(owned).toHaveLength(3);
    for (const channel of channels) {
      expect(resized[channel] === a[channel]).toBe(false);
      expect(resized[channel]!.source).toBe(a[channel]!.source);
      expect(resized[channel]!.matrix.elements).toEqual(
        resized.map!.matrix.elements,
      );
    }
    owned.forEach((t) => t.dispose());
  });
});

describe.each(Object.keys(pieces) as Surface[])("%s pieces", (kind) => {
  it("differ in tone, hue and roughness", () => {
    const material = dressed(kind);
    const color = image(material.map),
      rough = image(material.roughnessMap);
    const faces = pieces[kind]();
    const tones = faces.map(([x, y, w, h]) => mean(color, x, y, w, h));
    const luminance = tones.map(
      ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b,
    );
    const hue = tones.map(([r, , b]) => r / b);
    const gloss = faces.map(([x, y, w, h]) => mean(rough, x, y, w, h)[1]);
    note(kind, {
      "piece luminance": deviation(luminance),
      "piece hue": deviation(hue),
      "piece roughness": deviation(gloss),
    });
    expect(deviation(luminance)).toBeGreaterThan(2);
    expect(deviation(hue)).toBeGreaterThan(0.004);
    expect(deviation(gloss)).toBeGreaterThan(1.5);
  });
});

it("generates the same bytes every time", async () => {
  const { surfacePixels } = await import("../packages/scene-core/surface-maps");
  for (const kind of ["oak", "marble"] as const) {
    const [first, second] = [surfacePixels(kind), surfacePixels(kind)];
    for (const map of ["color", "normal", "roughness"] as const) {
      // The toBe matchers compare unequal buffers in depth, which takes seconds.
      expect(first[map] === second[map]).toBe(false);
      expect(Buffer.compare(first[map], second[map])).toBe(0);
    }
  }
});

it("keeps the authored pitch of tiles and their grout", () => {
  const material = new MeshStandardMaterial();
  applySurface(material, "tiles", { tileSize: 0.6 });
  const { data, width } = image(material.map);
  // Dark runs along one row are joints: count them over one repeat.
  let joints = 0;
  for (let x = 0; x < width; x++) {
    const at = (i: number) =>
      data[(100 * width + ((i + width) % width)) * 4] < 170;
    if (at(x) && !at(x - 1)) joints++;
  }
  expect(joints).toBe(3);
  expect(1 / material.map!.repeat.x / joints).toBeCloseTo(0.6);
});

it("varies tiles with an authored grout and bounds their size", () => {
  const owned: Texture[] = [];
  const material = new MeshStandardMaterial();
  applySurface(material, "tiles", { groutMillimetres: 4 }, owned);
  expect(owned).toHaveLength(3);
  // The field makes one set per value and eight are kept, hence half size.
  for (const channel of channels)
    expect(image(material[channel]).width).toBe(512);
  const tones = pieces
    .tiles()
    .map((face) => face.map((v) => v / 2))
    .map(([x, y, w, h]) => mean(image(material.map), x, y, w, h)[1]);
  expect(deviation(tones)).toBeGreaterThan(2);
  owned.forEach((t) => t.dispose());
});

it("leaves metalness to the material and to the map it already has", () => {
  const plain = dressed("oak");
  expect(plain.metalnessMap).toBe(plain.roughnessMap);
  const { data } = image(plain.metalnessMap);
  for (let i = 2; i < data.length; i += 4)
    if (data[i] !== 255) throw Error(`metalness ${data[i]} at ${i}`);
  const own = plain.map!.clone();
  const imported = new MeshStandardMaterial({ metalnessMap: own });
  applySurface(imported, "oak");
  expect(imported.metalnessMap).toBe(own);
  own.dispose();
});
