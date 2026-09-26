import { describe, it, expect } from "vitest";
import { Vector3 } from "three";
import { stereoGains, wavBytes } from "../packages/viewer-runtime/audio";
describe("deterministic sound", () => {
  it("encodes interleaved PCM and clamps safely", () => {
    const bytes = wavBytes(
        new Float32Array([1, -2, 0.5]),
        new Float32Array([-1, 2, 0]),
      ),
      v = new DataView(bytes);
    expect(bytes.byteLength).toBe(56);
    expect(v.getUint32(24, true)).toBe(48000);
    expect(v.getInt16(44, true)).toBe(32767);
    expect(v.getInt16(46, true)).toBe(-32767);
    expect(v.getInt16(48, true)).toBe(-32767);
    expect(v.getUint32(40, true)).toBe(12);
  });
  it("pans relative to camera and attenuates with metric distance", () => {
    const eye = new Vector3(),
      target = new Vector3(0, 0, -1),
      near = stereoGains(eye, target, new Vector3(2, 0, 0), 1),
      far = stereoGains(eye, target, new Vector3(4, 0, 0), 1);
    expect(near[0]).toBeCloseTo(0);
    expect(near[1]).toBeCloseTo(0.5);
    expect(far[1]).toBeCloseTo(0.25);
    const reversed = stereoGains(
      eye,
      new Vector3(0, 0, 1),
      new Vector3(2, 0, 0),
      1,
    );
    expect(reversed[0]).toBeCloseTo(0.5);
  });
});
