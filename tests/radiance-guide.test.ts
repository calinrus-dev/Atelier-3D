import { describe, expect, it } from "vitest";
import {
  BoxGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector3,
} from "three";
import { MeshBVH } from "three-mesh-bvh";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  binDirection,
  buildRadianceGuide,
  directionalBins,
  productRow,
} from "../packages/viewer-runtime/radiance-guide";
import {
  configurePhotoSampling,
  guidedFragmentShader,
} from "../packages/viewer-runtime/guiding-shader";
import type { WebGLPathTracer } from "three-gpu-pathtracer";
const angle = (4 * Math.PI) / directionalBins;

describe("propuesta angular de cascadas", () => {
  it("normaliza el PDF por estereorradián y coincide con las frecuencias del muestreo inverso", () => {
    const energy = Float32Array.from(
      { length: directionalBins },
      (_, i) => (i + 1) ** 2,
    );
    const row = new Float32Array(directionalBins * 2);
    expect(
      productRow(energy, new Vector3(0.3, 1, -0.8).normalize(), row, 0),
    ).toBe(true);
    let area = 0,
      previous = 0;
    const samples = 100000;
    for (let i = 0; i < directionalBins; i++) {
      const p = row[i * 2],
        cdf = row[i * 2 + 1];
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p * angle).toBeCloseTo(cdf - previous, 7);
      const first = Math.ceil(previous * samples - 0.5),
        end = Math.ceil(cdf * samples - 0.5);
      expect(Math.abs((end - first) / samples - p * angle)).toBeLessThan(
        1.1 / samples,
      );
      for (const [u, v] of [
        [0.00001, 0.001],
        [0.5, 0.5],
        [0.99999, 0.999],
      ]) {
        const d = binDirection(i, u, v, new Vector3());
        const phi = (Math.atan2(d.z, d.x) / (2 * Math.PI) + 1) % 1;
        const cell = Math.floor(phi * 16) + 16 * Math.floor((d.y + 1) * 2);
        expect(cell).toBe(i);
      }
      area += p * angle;
      previous = cdf;
    }
    expect(area).toBeCloseTo(1, 7);
    expect(previous).toBe(1);
  });
  it("una fila sin radiancia conserva la propuesta nativa", () => {
    const row = new Float32Array(directionalBins * 2).fill(1);
    expect(
      productRow(
        new Float32Array(directionalBins),
        new Vector3(0, 1, 0),
        row,
        0,
      ),
    ).toBe(false);
    expect(row.every((n) => n === 0)).toBe(true);
  });
  it("filtra muestras HDR negativas o no finitas manteniendo la CDF monótona", () => {
    const incident = Float32Array.from(
      { length: directionalBins },
      (_, i) => [NaN, Infinity, -Infinity, -45, 1e30, 2, 3e-35, 1][i % 8],
    );
    const row = new Float32Array(directionalBins * 2);
    expect(productRow(incident, new Vector3(0, 1, 0), row, 0)).toBe(true);
    let previous = 0;
    for (let i = 0; i < directionalBins; i++) {
      const density = row[2 * i],
        cumulative = row[2 * i + 1];
      expect(Number.isFinite(density)).toBe(true);
      expect(density).toBeGreaterThanOrEqual(0);
      expect(cumulative).toBeGreaterThanOrEqual(previous);
      previous = cumulative;
    }
    expect(previous).toBe(1);
  });
  it("traza una superficie emisiva sobre el BVH real y respeta cancelación", async () => {
    const geo = new BoxGeometry(2, 2, 2),
      mat = new MeshStandardMaterial({ emissive: 0xffffff });
    geo.setAttribute(
      "materialIndex",
      new Float32BufferAttribute(
        new Float32Array(geo.getAttribute("position").count),
        1,
      ),
    );
    const bvh = new MeshBVH(geo),
      root = new Group().add(new Mesh(geo, mat)),
      scene = new Scene().add(root);
    const merged = { geometry: geo, bvh, materials: [mat], lights: [] };
    const aborted = AbortSignal.abort();
    await expect(
      buildRadianceGuide(merged, scene, root, aborted),
    ).rejects.toThrow();
    const guide = await buildRadianceGuide(
      merged,
      scene,
      root,
      new AbortController().signal,
    );
    try {
      expect(guide.stats).toMatchObject({
        active: true,
        probes: 72,
        directionalBins: 64,
      });
      expect(guide.stats.rays - guide.stats.emitterVisibilityRays).toBe(18432);
      expect(guide.texture.image.width).toBe(directionalBins);
      expect(guide.texture.image.height).toBe(64 * 27);
    } finally {
      guide.texture.dispose();
      geo.dispose();
      mat.dispose();
    }
  });
  it("encuentra luz reflejada desde un emisor fuera del hemisferio y comprueba su visibilidad", async () => {
    const floor = new PlaneGeometry(4, 4).rotateX(-Math.PI / 2);
    const light = new PlaneGeometry(2, 2)
      .rotateX(Math.PI / 2)
      .translate(0, 2, 0);
    const blocker = new PlaneGeometry(4, 4)
      .rotateX(-Math.PI / 2)
      .translate(0, 1.8, 0);
    const materials = [
      new MeshStandardMaterial({ color: 0xffffff }),
      new MeshStandardMaterial({ emissive: 0xffffff, emissiveIntensity: 4 }),
      new MeshStandardMaterial({ color: 0 }),
    ];
    for (const [i, geo] of [floor, light, blocker].entries())
      geo.setAttribute(
        "materialIndex",
        new Float32BufferAttribute(
          new Float32Array(geo.getAttribute("position").count).fill(i),
          1,
        ),
      );
    try {
      for (const blocked of [false, true]) {
        const geometry = mergeGeometries(
          blocked ? [floor, light, blocker] : [floor, light],
        );
        const root = new Group().add(new Mesh(geometry, materials));
        const guide = await buildRadianceGuide(
          { geometry, bvh: new MeshBVH(geometry), materials, lights: [] },
          new Scene().add(root),
          root,
          new AbortController().signal,
        );
        try {
          // This probe lies between floor and baffle. Every direction in its
          // downward-facing product row excludes direct sight of the emitter.
          const row = (21 * 27 + 10) * directionalBins * 2;
          const data = guide.texture.image.data as Float32Array;
          expect(guide.stats.emitterPoints).toBe(128);
          expect(guide.stats.emitterVisibilityRays).toBeGreaterThan(0);
          expect(data[row + directionalBins * 2 - 1]).toBe(blocked ? 0 : 1);
        } finally {
          guide.texture.dispose();
          geometry.dispose();
        }
      }
    } finally {
      for (const geo of [floor, light, blocker]) geo.dispose();
      for (const mat of materials) mat.dispose();
    }
  });
  it("rechaza un cambio no revisado del shader integrado", () => {
    expect(() => guidedFragmentShader("void main() {}")).toThrow(
      "Incompatible",
    );
  });
  it("comparte una sola evaluación nativa y prepara los flags efectivos en una recompilación", async () => {
    const nativeModule: unknown = await import(
      new URL(
        "../node_modules/three-gpu-pathtracer/src/materials/pathtracing/PhysicalPathTracingMaterial.js",
        import.meta.url,
      ).href
    );
    type PhotoMaterial = ShaderMaterial & { onBeforeRender(): void };
    const { PhysicalPathTracingMaterial } = nativeModule as {
      PhysicalPathTracingMaterial: new () => PhotoMaterial;
    };
    const material = new PhysicalPathTracingMaterial();
    try {
      const source = material.fragmentShader,
        guided = guidedFragmentShader(source);
      for (const name of ["bsdfEval(", "bsdfResult(", "bsdfSample("])
        expect(guided.split(name).length).toBe(source.split(name).length);
      expect(guided).toContain("abs(dot(surf.normal,surf.normal)-1.0)>0.001");
      const version = material.version;
      configurePhotoSampling(
        { _pathTracer: { material } } as unknown as WebGLPathTracer,
        undefined,
        209,
      );
      material.onBeforeRender();
      expect(material.version).toBe(version + 1);
      expect(material.uniforms.seed.value).toBe(209);
    } finally {
      material.dispose();
    }
  });
});
