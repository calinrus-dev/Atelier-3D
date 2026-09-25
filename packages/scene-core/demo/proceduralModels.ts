import type { ModelPart, ProceduralModelRegistry, Vec3 } from "./types";

const box = (
  name: string,
  position: Vec3,
  dimensions: Vec3,
  materialId: string,
  radius = 0.02,
  rotation?: Vec3,
): ModelPart => ({
  name,
  shape: "box",
  position,
  dimensions,
  materialId,
  radius,
  rotation,
});
const cylinder = (
  name: string,
  position: Vec3,
  dimensions: Vec3,
  materialId: string,
): ModelPart => ({ name, shape: "cylinder", position, dimensions, materialId });

function sofa(
  seats: number,
  chaise: "left" | "right" | null = null,
): ModelPart[] {
  const width = seats * 0.79 + 0.4;
  const parts: ModelPart[] = [
    box("Fabric_Base", [0, 0.34, 0], [width, 0.3, 0.91], "linen", 0.1),
    box(
      "Fabric_Back",
      [0, 0.76, -0.38],
      [width - 0.04, 0.66, 0.24],
      "linen",
      0.11,
    ),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      box(
        `Fabric_Arm_${side}`,
        [side * (width / 2 - 0.13), 0.62, 0.005],
        [0.28, 0.6, 0.94],
        "linen",
        0.115,
      ),
    );
    for (const front of [-1, 1])
      parts.push(
        cylinder(
          `Legs_${side}_${front}`,
          [side * (width / 2 - 0.23), 0.115, front * 0.31],
          [0.038, 0.23, 0.054],
          "walnut",
        ),
      );
  }
  for (let i = 0; i < seats; i++) {
    const x = (i - (seats - 1) / 2) * 0.79;
    const extended =
      (chaise === "left" && i === 0) || (chaise === "right" && i === seats - 1);
    parts.push(
      box(
        `Fabric_Seat_${i}`,
        [x, 0.535, extended ? 0.36 : 0.06],
        [0.777, 0.255, extended ? 1.39 : 0.8],
        "linen",
        0.105,
      ),
    );
    parts.push(
      box(
        `Fabric_BackCushion_${i}`,
        [x, 0.88, -0.205],
        [0.775, 0.52, 0.235],
        "linen",
        0.09,
        [-0.12, 0, 0],
      ),
    );
    if (extended)
      parts.push(
        box(
          "Fabric_ChaiseBase",
          [x, 0.32, 0.73],
          [0.79, 0.3, 0.73],
          "linen",
          0.08,
        ),
      );
  }
  parts.push(
    box(
      "Cushion_Left",
      [-width / 2 + 0.48, 0.91, 0.06],
      [0.39, 0.39, 0.16],
      "cushion",
      0.07,
      [-0.22, -0.16, -0.16],
    ),
  );
  parts.push(
    box(
      "Cushion_Right",
      [width / 2 - 0.48, 0.87, 0.03],
      [0.37, 0.37, 0.17],
      "olive",
      0.065,
      [-0.17, 0.2, 0.18],
    ),
  );
  return parts;
}

function cabinet(sliding = false): ModelPart[] {
  const parts = [
    box("Wood_Body", [0, 1.1, 0], [1.58, 1.93, 0.58], "oak"),
    box("Shadow", [0, 1.11, 0.302], [1.49, 1.86, 0.022], "black", 0.005),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      box(
        `Doors_${side}`,
        [side * 0.379, 1.12, 0.326 + (sliding && side === 1 ? 0.042 : 0)],
        [0.743, 1.84, 0.052],
        "oak",
        0.008,
      ),
    );
    parts.push(
      box(
        `Handles_${side}`,
        [side * 0.075, 1.15, 0.37 + (sliding && side === 1 ? 0.042 : 0)],
        [0.018, 0.31, 0.032],
        "brass",
        0.008,
      ),
    );
    for (const z of [-0.19, 0.19])
      parts.push(
        cylinder(
          `Legs_${side}_${z}`,
          [side * 0.63, 0.095, z],
          [0.035, 0.19, 0.045],
          "oak",
        ),
      );
  }
  return parts;
}

function table(round = false): ModelPart[] {
  const parts = [
    round
      ? cylinder("Wood_Top", [0, 0.75, 0], [0.72, 0.085, 0.72], "oak")
      : box("Wood_Top", [0, 0.75, 0], [1.95, 0.085, 0.94], "oak", 0.04),
  ];
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      parts.push(
        box(
          `Legs_${x}_${z}`,
          [x * (round ? 0.37 : 0.72), 0.35, z * 0.29],
          [0.09, 0.7, 0.085],
          "oak",
          0.016,
          [z * -0.09, 0, x * 0.1],
        ),
      );
    }
  parts.push(
    box("Wood_Apron", [0, 0.64, 0], [round ? 0.8 : 1.57, 0.14, 0.65], "oak"),
  );
  return parts;
}

function sideboard(): ModelPart[] {
  const parts = [
    box("Wood_Body", [0, 0.56, 0], [1.6, 0.66, 0.47], "walnut"),
    box("Wood_Top", [0, 0.91, 0], [1.66, 0.055, 0.5], "walnut"),
    box("Shadow", [0, 0.55, 0.24], [1.54, 0.59, 0.025], "black"),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      box(
        `Doors_${side}`,
        [side * 0.386, 0.56, 0.26],
        [0.75, 0.59, 0.032],
        "walnut",
        0.006,
      ),
    );
    parts.push(
      box(
        `Handles_${side}`,
        [side * 0.07, 0.56, 0.29],
        [0.013, 0.15, 0.025],
        "brass",
        0.006,
      ),
    );
    for (const z of [-0.16, 0.16])
      parts.push(
        cylinder(
          `Legs_${side}_${z}`,
          [side * 0.65, 0.13, z],
          [0.023, 0.26, 0.031],
          "black",
        ),
      );
    for (let i = 0; i < 17; i++)
      parts.push({
        ...box(
          `Fluting_${side}_${i}`,
          [side * 0.386 - 0.347 + i * 0.0434, 0.56, 0.284],
          [0.025, 0.55, 0.014],
          "walnut",
          0.006,
        ),
        visible: false,
      });
  }
  return parts;
}

export const proceduralModels: ProceduralModelRegistry = {
  "procedural:sofa-3": sofa(3),
  "procedural:sofa-2": sofa(2),
  "procedural:sofa-left": sofa(3, "left"),
  "procedural:sofa-right": sofa(3, "right"),
  "procedural:chair": sofa(1),
  "procedural:wardrobe": cabinet(),
  "procedural:wardrobe-sliding": cabinet(true),
  "procedural:table": table(),
  "procedural:table-round": table(true),
  "procedural:sideboard": sideboard(),
};
