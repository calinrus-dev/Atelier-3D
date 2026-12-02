import { describe, expect, it } from "vitest";
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from "three";
import { newProject, validateProject } from "../packages/document";
import {
  captureScenario,
  scenarioDocument,
} from "../packages/document/scenarios";
import {
  applySolarStudy,
  solarPosition,
  solarStudySchema,
  type SolarStudy,
} from "../packages/document/solar-study";
import { studyGround, sunDirection } from "../packages/scene-core/sunlight";

const reference: SolarStudy = {
  latitude: 39.742476,
  longitude: -105.1786,
  date: "2003-10-17",
  time: "12:30",
  utcOffsetMinutes: -420,
  northDegrees: 0,
  ground: true,
};
describe("estudio solar geográfico", () => {
  it("contrasta con el ejemplo SPA de NREL de octubre de 2003 y conserva el instante al cambiar de huso", () => {
    // NREL/TP-560-34302, table A.5: 12:30:30 MST, azimuth 194.34024°, refracted zenith 50.11162°.
    const position = solarPosition(reference);
    expect(Math.abs(position.azimuth - 194.34024)).toBeLessThan(0.7);
    expect(Math.abs(position.elevation - (90 - 50.11162))).toBeLessThan(0.7);
    expect(
      solarPosition({ ...reference, time: "19:30", utcOffsetMinutes: 0 }),
    ).toEqual(position);
    expect(
      solarPosition({
        ...reference,
        date: "2003-10-18",
        time: "01:00",
        utcOffsetMinutes: 330,
      }),
    ).toEqual(position);
    const rotated = sunDirection(
      applySolarStudy(undefined, { ...reference, northDegrees: 90 })
        .environment!,
    );
    const base = sunDirection(
      applySolarStudy(undefined, reference).environment!,
    );
    expect(
      rotated.distanceTo(
        base.applyAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2),
      ),
    ).toBeLessThan(1e-8);
  });
  it("mantiene la noche polar sin luz directa, valida el calendario, persiste en escenarios y conserva el HDR", () => {
    const study = {
      ...reference,
      latitude: 89,
      longitude: 10,
      date: "2024-12-21",
      time: "12:00",
      utcOffsetMinutes: 0,
    };
    const doc = newProject();
    doc.lighting = applySolarStudy(undefined, reference);
    doc.lighting.environment!.hdrIntensity = 0.6;
    doc.lighting = applySolarStudy(doc.lighting, study);
    expect(solarPosition(study).elevation).toBeLessThan(0);
    expect(doc.lighting.environment).toMatchObject({
      sunIntensity: 0,
      preset: "night",
      hdrIntensity: 0.6,
      studyGround: true,
    });
    expect(
      solarStudySchema.safeParse({ ...study, date: "2023-02-29" }).success,
    ).toBe(false);
    expect(
      solarStudySchema.safeParse({ ...study, time: "24:00" }).success,
    ).toBe(false);
    expect(
      solarStudySchema.safeParse({ ...study, date: "2024-02-29" }).success,
    ).toBe(true);
    doc.snapshots.push(captureScenario(doc, "Invierno"));
    doc.lighting = applySolarStudy(undefined, reference);
    const reopened = validateProject(JSON.parse(JSON.stringify(doc)));
    expect(
      scenarioDocument(reopened, reopened.snapshots[0]).lighting?.solarStudy,
    ).toEqual(study);
    expect(reopened.lighting?.solarStudy).toEqual(reference);
  });
  it("ajusta el plano receptor a una escena desplazada sin añadir nodos a la arquitectura", () => {
    const root = new Group(),
      geometry = new BoxGeometry(4, 4, 4),
      material = new MeshStandardMaterial();
    const model = new Mesh(geometry, material);
    model.position.set(11, 3, -4);
    root.add(model);
    const env = applySolarStudy(undefined, reference).environment!;
    const ground = studyGround(root, env)!;
    expect(ground.mesh.position.toArray()).toEqual([11, 0.99, -4]);
    expect(ground.mesh.receiveShadow).toBe(true);
    expect(root.children).toEqual([model]);
    expect(studyGround(root, { ...env, studyGround: false })).toBeNull();
    ground.dispose();
    geometry.dispose();
    material.dispose();
  });
});
