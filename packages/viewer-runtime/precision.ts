import {
  BufferGeometry,
  CanvasTexture,
  Group,
  Line,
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
export function measurementGraphics(measurements: Measurement[]) {
  const group = new Group(),
    releases: (() => void)[] = [];
  for (const m of measurements.filter((m) => m.visible)) {
    const a = new Vector3(...m.a),
      b = new Vector3(...m.b),
      geometry = new BufferGeometry().setFromPoints([a, b]),
      material = new LineBasicMaterial({
        color: m.tone === "warning" ? "#eb6860" : "#e9b854",
        depthTest: false,
      });
    const line = new Line(geometry, material);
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
    c.fillStyle = "#202821";
    c.fillRect(0, 0, 512, 88);
    c.strokeStyle = m.tone === "warning" ? "#eb6860" : "#e9b854";
    c.lineWidth = 3;
    c.strokeRect(2, 2, 508, 84);
    c.fillStyle = "#f3f5ef";
    c.font = "500 36px Segoe UI, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(measurementLabel(m), 256, 44);
    const texture = new CanvasTexture(canvas),
      labelMaterial = new SpriteMaterial({
        map: texture,
        depthTest: false,
        transparent: true,
      }),
      label = new Sprite(labelMaterial);
    label.position.copy(a).lerp(b, 0.5);
    label.position.y += 0.1;
    label.scale.set(0.9, 0.155, 1);
    label.renderOrder = 1001;
    group.add(label);
    releases.push(() => {
      texture.dispose();
      labelMaterial.dispose();
    });
  }
  return { group, dispose: () => releases.forEach((fn) => fn()) };
}
