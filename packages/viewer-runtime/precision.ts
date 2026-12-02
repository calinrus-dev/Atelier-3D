import { dimensionLine } from "../document/dimensions";
import {
  BufferGeometry,
  CanvasTexture,
  Group,
  type Object3D,
  LineSegments,
  LineBasicMaterial,
  Plane,
  Sprite,
  SpriteMaterial,
  Vector3,
} from "three";
import {
  measurementLabel,
  type Measurement,
  type Section,
} from "../document/precision";
export function sectionPlanes(section?: Section) {
  if (!section?.enabled) return [];
  const normal = new Vector3();
  normal[section.axis] = section.flip ? 1 : -1;
  return [new Plane(normal, section.position * (section.flip ? -1 : 1))];
}
export function sectionContains(point: Vector3, section?: Section) {
  return sectionPlanes(section).every((p) => p.distanceToPoint(point) >= -1e-6);
}
export function measurementGraphics(
  measurements: (Measurement & { elevation?: number })[],
) {
  const group = new Group(),
    releases: (() => void)[] = [],
    previews: ((map: Map<string, Object3D>) => void)[] = [];
  for (const m of measurements.filter((m) => m.visible)) {
    const { a, b, start, end } = dimensionLine(m, m.elevation),
      geometry = new BufferGeometry().setFromPoints([
        start,
        end,
        a,
        start,
        b,
        end,
      ]),
      material = new LineBasicMaterial({
        color: m.tone === "warning" ? "#eb6860" : "#e9b854",
        depthTest: false,
      });
    const line = new LineSegments(geometry, material);
    line.renderOrder = 1000;
    group.add(line);
    releases.push(() => {
      geometry.dispose();
      material.dispose();
    });
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 88;
    const c = canvas.getContext("2d")!;
    const paint = (value: string) => {
      c.fillStyle = "#202821";
      c.fillRect(0, 0, 512, 88);
      c.strokeStyle = m.tone === "warning" ? "#eb6860" : "#e9b854";
      c.lineWidth = 3;
      c.strokeRect(2, 2, 508, 84);
      c.fillStyle = "#f3f5ef";
      c.font = "500 36px Segoe UI, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(value, 256, 44);
    };
    let value = measurementLabel(m);
    paint(value);
    const texture = new CanvasTexture(canvas),
      labelMaterial = new SpriteMaterial({
        map: texture,
        depthTest: false,
        transparent: true,
      }),
      label = new Sprite(labelMaterial);
    label.position.copy(start).lerp(end, 0.5);
    label.position.y += 0.1;
    label.scale.set(0.9, 0.155, 1);
    label.renderOrder = 1001;
    group.add(label);
    if (m.anchorA || m.anchorB) {
      const lastA = new Vector3(...m.a),
        lastB = new Vector3(...m.b);
      previews.push((map) => {
        const point = (
          ref: Measurement["anchorA"],
          stored: Measurement["a"],
        ) => {
          const owner = ref && map.get(ref.nodeId);
          return owner && ref
            ? owner.localToWorld(new Vector3(...ref.point))
            : new Vector3(...stored);
        };
        const a = point(m.anchorA, m.a),
          b = point(m.anchorB, m.b);
        if (a.equals(lastA) && b.equals(lastB)) return;
        lastA.copy(a);
        lastB.copy(b);
        const next = { ...m, a: a.toArray(), b: b.toArray() };
        const points = dimensionLine(next, m.elevation);
        geometry.setFromPoints([
          points.start,
          points.end,
          points.a,
          points.start,
          points.b,
          points.end,
        ]);
        geometry.computeBoundingSphere();
        label.position.copy(points.start).lerp(points.end, 0.5).y += 0.1;
        const text = measurementLabel(next);
        if (text !== value) {
          value = text;
          paint(value);
          texture.needsUpdate = true;
        }
      });
    }
    releases.push(() => {
      texture.dispose();
      labelMaterial.dispose();
    });
  }
  return {
    group,
    preview: (map: Map<string, Object3D>) => previews.forEach((fn) => fn(map)),
    dispose: () => releases.forEach((fn) => fn()),
  };
}
