import { describe, it, expect } from "vitest";
import { BoxGeometry, Plane, Vector3, Matrix4 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { sectionCap, clippedGeometry } from "../packages/scene-core/section";
const area = (g: import("three").BufferGeometry) => {
  const p = g.getAttribute("position");
  let a = 0;
  for (let i = 0; i < p.count; i += 3) {
    const u = new Vector3().fromBufferAttribute(p, i),
      v = new Vector3().fromBufferAttribute(p, i + 1),
      w = new Vector3().fromBufferAttribute(p, i + 2);
    a += v.sub(u).cross(w.sub(u)).length() / 2;
  }
  return a;
};
describe("solid sections", () => {
  it("caps a box with the exact cross-sectional area and preserves the original", () => {
    const source = new BoxGeometry(4, 2, 3),
      p = new Plane(new Vector3(0, -1, 0), 0.2);
    const cap = sectionCap(source, p);
    expect(area(cap)).toBeCloseTo(12, 4);
    expect(source.getAttribute("position").count).toBe(24);
    cap.dispose();
    source.dispose();
  });
  it("preserves inner holes in nested contours", () => {
    const outer = new BoxGeometry(4, 2, 4),
      inner = new BoxGeometry(2, 2, 2);
    const g = mergeGeometries([outer, inner]);
    const cap = sectionCap(g, new Plane(new Vector3(0, -1, 0), 0));
    expect(area(cap)).toBeCloseTo(12, 4);
  });
  it("clips positions and interpolates UVs, with all retained vertices on the visible side", () => {
    const source = new BoxGeometry(2, 2, 2);
    const plane = new Plane(new Vector3(-1, 0, 0), 0);
    const clipped = clippedGeometry(source, plane);
    const p = clipped.getAttribute("position");
    expect(p.count).toBeGreaterThan(0);
    for (let i = 0; i < p.count; i++)
      expect(
        plane.distanceToPoint(new Vector3().fromBufferAttribute(p, i)),
      ).toBeGreaterThanOrEqual(-1e-5);
    expect(clipped.getAttribute("uv").count).toBe(p.count);
    expect(clipped.groups.length).toBeGreaterThan(0);
  });
  it("handles a rotated solid and a plane outside the object", () => {
    const g = new BoxGeometry(4, 2, 3).applyMatrix4(
      new Matrix4().makeRotationY(0.42),
    );
    expect(
      area(sectionCap(g, new Plane(new Vector3(0, -1, 0), 0))),
    ).toBeCloseTo(12, 4);
    expect(
      sectionCap(g, new Plane(new Vector3(0, -1, 0), 10)).getAttribute(
        "position",
      ).count,
    ).toBe(0);
  });
});
