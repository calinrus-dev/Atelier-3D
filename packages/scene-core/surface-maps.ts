/**
 * Seeded, periodic PBR maps for architectural finishes. No DOM, no assets.
 * The span is how many authored pattern sizes one map covers, so that it holds
 * enough different planks, tiles or bricks without changing their real size.
 */
export const patternSpans = {
  oak: 2,
  parquet: 2,
  terrazzo: 1,
  tiles: 3,
  marble: 2,
  concrete: 1,
  brick: 2,
  plaster: 1,
  stone: 1,
};
export type ArchitecturalSurface = keyof typeof patternSpans;
export const MAP_SIZE = 1024;
type Field = Float32Array;
/**
 * Stores one pixel. Warmth moves red and blue apart around the tone. Height is
 * in pixels of a full size map.
 */
type Put = (
  i: number,
  tone: number,
  warmth: number,
  height: number,
  rough: number,
) => void;
type Painter = (x: number, y: number, i: number) => void;
type Recipe = (put: Put, size: number, grout?: number) => Painter;

/** Uniform value in [0, 1) for an integer and a stream. */
function hash(n: number, stream: number) {
  let h = Math.imul(n + 1947, 0x9e3779b1) ^ Math.imul(stream + 71, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
/** Eight fixed random values for each plank, tile, brick or chip. */
function traits(count: number) {
  const table = Float32Array.from({ length: count * 8 }, (_, k) =>
    hash(k >> 3, k & 7),
  );
  return (id: number, stream: number) => table[id * 8 + stream];
}
/** Sum of value noise octaves: flat triples of columns, rows and amplitude. */
function noise(size: number, seed: number, octaves: number[]): Field {
  const out = new Float32Array(size * size);
  const lower = new Float32Array(size),
    upper = new Float32Array(size);
  for (let octave = 0; octave * 3 < octaves.length; octave++) {
    const [columns, rows, amplitude] = octaves.slice(octave * 3);
    // Lattice indices wrap, which is what makes opposite edges meet.
    const knot = (row: number, column: number) =>
      hash((row % rows) * columns + (column % columns), seed * 16 + octave);
    const expand = (row: number, into: Field) => {
      for (let c = 0, x = 0; c < columns; c++) {
        const a = knot(row, c) * 2 - 1,
          b = knot(row, c + 1) * 2 - 1;
        for (; x < size && x * columns < (c + 1) * size; x++) {
          const t = (x * columns) / size - c;
          into[x] = a + (b - a) * t * t * (3 - 2 * t);
        }
      }
    };
    for (let y = 0, row = -1; y < size; y++) {
      const position = (y * rows) / size;
      if (Math.floor(position) !== row) {
        row = Math.floor(position);
        expand(row, lower);
        expand(row + 1, upper);
      }
      const t = position - row,
        blend = t * t * (3 - 2 * t);
      for (let x = 0, i = y * size; x < size; x++, i++)
        out[i] += amplitude * (lower[x] + (upper[x] - lower[x]) * blend);
    }
  }
  return out;
}
/** Wrapped lookup. Sizes are powers of two. */
const sample = (field: Field, size: number, x: number, y: number) =>
  field[(Math.floor(y) & (size - 1)) * size + (Math.floor(x) & (size - 1))];
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Part of the pixel at `p` covered by the joint that opens each `pitch`. */
const joint = (p: number, pitch: number, width: number) =>
  Math.max(0, Math.min(1, width - p)) +
  Math.max(0, Math.min(width, p + 1 - pitch));
/** Distance from the pixel centre to the nearest joint edge. */
const inset = (p: number, pitch: number, width: number) =>
  Math.max(0, Math.min(p + 0.5 - width, pitch - p - 0.5));

/** Paints one pixel of a piece; `across` and `along` follow its grain. */
function wood(put: Put, size: number, count: number) {
  const unit = size / MAP_SIZE,
    trait = traits(count),
    fibre = noise(size, 1, [256, 10, 0.5, 171, 5, 0.3, 64, 3, 0.2]),
    figure = noise(size, 2, [6, 3, 0.7, 17, 7, 0.3]);
  return (
    i: number,
    id: number,
    across: number,
    along: number,
    gap: number,
    rim: number,
  ) => {
    // Every piece is cut from another part of the same log.
    const u = across + trait(id, 1) * size,
      v = along + trait(id, 2) * size,
      strand = sample(fibre, size, u, v),
      bend = sample(figure, size, u, v) * 9,
      pitch = 0.16 + trait(id, 3) * 0.2,
      ring = Math.sin(((across / unit) * pitch + bend) * 1.3),
      pore = clamp((strand - 0.3) * 3),
      lip = 1 - clamp(rim / (2.5 * unit)),
      stain = 0.92 + (trait(id, 4) - 0.5) * 0.15,
      shade = stain + ring * 0.018 + strand * 0.055 - pore * 0.05,
      hue = 0.004 + (trait(id, 5) - 0.5) * 0.055,
      gloss = 0.85 + (trait(id, 6) - 0.5) * 0.14;
    put(
      i,
      shade * (1 - lip * 0.12) * (1 - gap * 0.55),
      hue - ring * 0.006 + pore * 0.015,
      strand * 0.16 + ring * 0.05 - pore * 0.14 - lip * lip * 0.9 - gap,
      gloss - ring * 0.025 + pore * 0.12 + lip * 0.08 + gap * 0.2,
    );
  };
}
const oak: Recipe = (put, size) => {
  const pitch = size / 8,
    width = (1.5 * size) / MAP_SIZE,
    trait = traits(8),
    paint = wood(put, size, 16);
  return (x, y, i) => {
    // Two planks of different length close each column.
    const column = Math.floor(x / pitch),
      cut = Math.round((0.38 + trait(column, 0) * 0.24) * size),
      start = Math.round(((column * 0.37) % 1) * size),
      run = (y - start + size) % size,
      second = run >= cut,
      p = x - column * pitch,
      q = second ? run - cut : run,
      length = second ? size - cut : cut,
      gap = Math.max(joint(p, pitch, width), joint(q, length, width)),
      rim = Math.min(inset(p, pitch, width), inset(q, length, width));
    paint(i, column * 2 + Number(second), p, q, gap, rim);
  };
};
const parquet: Recipe = (put, size) => {
  const block = size / 8,
    slat = block / 4,
    width = (1.2 * size) / MAP_SIZE,
    paint = wood(put, size, 256);
  return (x, y, i) => {
    const bx = Math.floor(x / block),
      by = Math.floor(y / block),
      turned = (bx + by) % 2 === 1,
      across = turned ? x % block : y % block,
      along = turned ? y % block : x % block,
      p = across % slat,
      gap = Math.max(joint(p, slat, width), joint(along, block, width)),
      rim = Math.min(inset(p, slat, width), inset(along, block, width));
    paint(i, (by * 8 + bx) * 4 + Math.floor(across / slat), p, along, gap, rim);
  };
};
const tiles: Recipe = (put, size, grout = 3 / 512) => {
  const count = patternSpans.tiles,
    pitch = size / count,
    width = grout * pitch,
    unit = size / MAP_SIZE,
    trait = traits(count * count),
    cloud = noise(size, 3, [7, 7, 0.5, 19, 19, 0.3, 53, 53, 0.2]);
  return (x, y, i) => {
    const column = Math.floor(x / pitch),
      row = Math.floor(y / pitch),
      id = row * count + column,
      p = x - column * pitch,
      q = y - row * pitch,
      gap = Math.max(joint(p, pitch, width), joint(q, pitch, width)),
      rim = Math.min(inset(p, pitch, width), inset(q, pitch, width)),
      lip = width ? 1 - clamp(rim / (4 * unit)) : 0,
      u = x + trait(id, 1) * size,
      glaze = sample(cloud, size, u, y + trait(id, 2) * size),
      face = 0.932 + (trait(id, 3) - 0.5) * 0.05 + glaze * 0.02,
      hue = (trait(id, 4) - 0.5) * 0.03 + glaze * 0.006,
      gloss = 0.76 + (trait(id, 7) - 0.5) * 0.12 + glaze * 0.07,
      // Hand laid tiles are never coplanar: the tilt moves each reflection.
      tilt = p * (trait(id, 5) - 0.5) + q * (trait(id, 6) - 0.5);
    put(
      i,
      face + (0.44 - face) * gap,
      hue * (1 - gap),
      (tilt * 0.012) / unit + glaze * 0.5 - lip * lip * 1.2 - gap * 0.8,
      gloss + (1 - gloss) * gap,
    );
  };
};
const brick: Recipe = (put, size) => {
  const unit = size / MAP_SIZE,
    pitch = size / 8,
    course = size / 12,
    width = 8 * unit,
    trait = traits(96),
    wobble = noise(size, 4, [40, 40, 0.6, 110, 110, 0.4]),
    sand = noise(size, 5, [24, 24, 0.35, 90, 90, 0.3, 256, 256, 0.35]);
  return (x, y, i) => {
    const row = Math.floor(y / course),
      shifted = (x + (row % 2) * (pitch / 2)) % size,
      column = Math.floor(shifted / pitch),
      id = row * 8 + column,
      p = inset(shifted - column * pitch, pitch, width),
      q = inset(y - row * course, course, width),
      rim = Math.min(p, q) + wobble[i] * 2.4 * unit,
      face = clamp(rim / (2 * unit)),
      arris = 1 - clamp(rim / (7 * unit)),
      grit = sand[i],
      pit = clamp((grit - 0.32) * 4),
      burnt = trait(id, 1) > 0.86 ? 0.07 : 0,
      clay = 0.925 + (trait(id, 2) - 0.5) * 0.12 - burnt + grit * 0.08,
      hue = 0.135 + (trait(id, 3) - 0.5) * 0.09 + grit * 0.02;
    put(
      i,
      0.74 + grit * 0.06 + (clay - pit * 0.1 - 0.74) * face,
      -0.12 + hue * face,
      grit * 0.7 - pit * 0.8 + face * 1.6 - arris * arris * 1.4,
      0.99 + (trait(id, 4) * 0.13 - 0.2 + pit * 0.12) * face,
    );
  };
};
const terrazzo: Recipe = (put, size) => {
  const cells = 44,
    cell = size / cells,
    trait = traits(cells * cells),
    matrix = noise(size, 6, [9, 9, 0.4, 70, 70, 0.3, 200, 200, 0.3]);
  return (x, y, i) => {
    const gx = Math.floor(x / cell),
      gy = Math.floor(y / cell);
    let first = Infinity,
      second = Infinity,
      id = 0;
    for (let j = gy - 1; j <= gy + 1; j++)
      for (let k = gx - 1; k <= gx + 1; k++) {
        const c = ((j + cells) % cells) * cells + ((k + cells) % cells),
          dx = k + trait(c, 1) - x / cell,
          dy = j + trait(c, 2) - y / cell,
          d = dx * dx + dy * dy;
        if (d < first) {
          second = first;
          first = d;
          id = c;
        } else if (d < second) second = d;
      }
    // Border distance of the Voronoi cell, eroded to a chip of its own size.
    const border = Math.sqrt(second) - Math.sqrt(first),
      chip = clamp((border - 0.1 - trait(id, 3) * 0.75) * cell * 0.6),
      cement = 0.965 + matrix[i] * 0.03;
    put(
      i,
      cement + (0.5 + trait(id, 4) * 0.5 - cement) * chip,
      0.004 + (trait(id, 5) - 0.42) * 0.2 * chip,
      matrix[i] * 0.12 + chip * 0.12,
      0.95 + matrix[i] * 0.05 + (trait(id, 6) * 0.12 - 0.24) * chip,
    );
  };
};
const marble: Recipe = (put, size) => {
  const reach = (190 * size) / MAP_SIZE,
    fold = [4, 4, 0.55, 9, 9, 0.28, 23, 23, 0.12, 60, 60, 0.05],
    bend = noise(size, 7, fold),
    flow = noise(size, 8, [2, 3, 0.6, 5, 4, 0.4]),
    web = noise(size, 9, [7, 6, 0.6, 13, 15, 0.4]);
  return (x, y, i) => {
    const u = x + bend[i] * reach,
      v = y + sample(bend, size, y + size / 3, x) * reach,
      cloud = sample(bend, size, x + size / 2, y + size / 4),
      ridge = Math.abs(sample(flow, size, u, v)),
      main = 1 - clamp(ridge * 16),
      fine = 1 - clamp(Math.abs(sample(web, size, u, v)) * 22),
      threads = fine * fine * (0.22 + cloud * 0.5),
      vein = clamp(main * main * (0.55 + cloud) + threads),
      haze = 1 - clamp(ridge * 3);
    put(
      i,
      0.968 + cloud * 0.03 - haze * 0.035 - vein * 0.3,
      0.003 + cloud * 0.012 - haze * 0.006 + vein * 0.02,
      cloud * 0.6 - vein * 0.12,
      0.93 + cloud * 0.12 - haze * 0.04 - vein * 0.25,
    );
  };
};
/** Jointless finishes only differ in their cloud, stroke and grain fields. */
const mineral =
  (
    look: Record<"cloud" | "stroke" | "grain", number[]> &
      Record<"tone" | "contrast" | "warmth", number> &
      Record<"relief" | "pores" | "rough", number>,
  ): Recipe =>
  (put, size) => {
    const reach = (46 * size) / MAP_SIZE,
      cloud = noise(size, 10, look.cloud),
      stroke = noise(size, 11, look.stroke),
      grain = noise(size, 12, look.grain);
    return (x, y, i) => {
      const drift = cloud[i],
        band = sample(stroke, size, x, y + drift * reach),
        grit = grain[i],
        pore = clamp((grit - 0.42) * 5) * look.pores,
        mottle = drift * 0.6 + band * 0.55 + grit * 0.25;
      put(
        i,
        look.tone + mottle * look.contrast - pore * 0.12,
        0.003 + (drift - band * 0.6) * look.warmth,
        (band * 0.9 + grit * 0.3) * look.relief - pore,
        look.rough - drift * 0.12 - band * 0.07 + grit * 0.05 + pore * 0.1,
      );
    };
  };
const recipes: Record<ArchitecturalSurface, Recipe> = {
  oak,
  parquet,
  tiles,
  brick,
  terrazzo,
  marble,
  concrete: mineral({
    cloud: [3, 3, 0.4, 7, 8, 0.3, 17, 16, 0.2, 41, 43, 0.1],
    stroke: [5, 26, 0.6, 11, 61, 0.4],
    grain: [96, 96, 0.4, 220, 220, 0.6],
    tone: 0.935,
    contrast: 0.075,
    warmth: 0.012,
    relief: 0.45,
    pores: 0.5,
    rough: 0.86,
  }),
  plaster: mineral({
    cloud: [5, 5, 0.4, 12, 13, 0.35, 31, 29, 0.25],
    stroke: [14, 9, 0.5, 37, 22, 0.5],
    grain: [80, 80, 0.5, 170, 170, 0.5],
    tone: 0.967,
    contrast: 0.035,
    warmth: 0.008,
    relief: 1,
    pores: 0.25,
    rough: 0.91,
  }),
  stone: mineral({
    cloud: [3, 5, 0.4, 8, 11, 0.35, 23, 29, 0.25],
    stroke: [2, 13, 0.4, 4, 37, 0.35, 9, 83, 0.25],
    grain: [70, 90, 0.5, 230, 230, 0.5],
    tone: 0.905,
    contrast: 0.12,
    warmth: 0.035,
    relief: 1.1,
    pores: 1,
    rough: 0.87,
  }),
};

/**
 * RGBA bytes of the sRGB colour, linear tangent normal and linear roughness
 * maps. `size` is a power of two and `grout` a fraction of the tile pitch.
 */
export function surfacePixels(
  kind: ArchitecturalSurface,
  size = MAP_SIZE,
  grout?: number,
) {
  const count = size * size,
    relief = new Float32Array(count),
    color = new Uint8Array(count * 4).fill(255),
    normal = new Uint8Array(count * 4).fill(255),
    roughness = new Uint8Array(count * 4).fill(255);
  const byte = (v: number) => Math.round(clamp(v) * 255);
  const paint = recipes[kind](
    (i, tone, warmth, height, rough) => {
      color[i * 4] = byte(tone * (1 + warmth));
      color[i * 4 + 1] = byte(tone);
      color[i * 4 + 2] = byte(tone * (1 - warmth));
      relief[i] = (height * size) / MAP_SIZE;
      // Blue stays full: it is glTF metalness, left to the material factor.
      roughness[i * 4 + 1] = byte(rough);
    },
    size,
    grout,
  );
  for (let i = 0; i < count; i++) paint(i % size, Math.floor(i / size), i);
  const at = (x: number, y: number) => sample(relief, size, x, y);
  for (let i = 0; i < count; i++) {
    const x = i % size,
      y = Math.floor(i / size),
      dx = (at(x - 1, y) - at(x + 1, y)) / 2,
      dy = (at(x, y - 1) - at(x, y + 1)) / 2,
      scale = 0.5 / Math.sqrt(dx * dx + dy * dy + 1);
    normal[i * 4] = byte(dx * scale + 0.5);
    normal[i * 4 + 1] = byte(dy * scale + 0.5);
    normal[i * 4 + 2] = byte(scale + 0.5);
  }
  return { color, normal, roughness };
}
