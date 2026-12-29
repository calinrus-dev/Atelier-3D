import { afterEach, describe, expect, it } from "vitest";
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  TorusKnotGeometry,
  Vector3,
  type BufferGeometry,
} from "three";
import {
  defaultRoom,
  newProject,
  type Project,
  type SceneNode,
} from "../packages/document";
import {
  architecturalSource,
  initializeRoom,
} from "../packages/scene-core/architecture";
import { disposeSource, importNodes } from "../packages/scene-core";
import { adjacentMatrix, connectRooms } from "../packages/scene-core/apartment";
import { roomGeometry } from "../packages/scene-core/room-geometry";
import { stairGeometry } from "../packages/scene-core/stairs";
import { accelerateScene } from "../packages/scene-core/spatial-index";
import { walkStep } from "../packages/viewer-runtime/walking";

const EYE = 1.65;
const material = new MeshBasicMaterial();
const roots: Object3D[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    root.traverse((o) => {
      if (o instanceof Mesh) o.geometry.dispose();
    });
});
function scene() {
  const root = new Group();
  roots.push(root);
  return root;
}
function ready(root: Group) {
  root.updateMatrixWorld(true);
  accelerateScene(root);
  return root;
}
function solid(
  parent: Object3D,
  geometry: BufferGeometry,
  position: [number, number, number],
  data: Record<string, unknown> = {},
) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(...position);
  Object.assign(mesh.userData, data);
  parent.add(mesh);
  return mesh;
}
const box = (x: number, y: number, z: number) => new BoxGeometry(x, y, z);
function addRoom(doc: Project, config: Partial<typeof defaultRoom>) {
  const source = architecturalSource(),
    nodes = importNodes(source, "a".repeat(64)),
    room = initializeRoom(nodes, { ...defaultRoom, ...config });
  disposeSource(source);
  doc.nodes.push(...nodes);
  return room;
}
function buildRoom(doc: Project, room: SceneNode) {
  const root = new Group();
  root.matrix.fromArray(room.matrix);
  root.matrixAutoUpdate = false;
  for (const node of doc.nodes.filter(
    (n) => n.parentId === room.id && n.surfaceRole,
  )) {
    const { geometry, decorations } = roomGeometry(room.roomConfig!, node),
      mesh = new Mesh(geometry, material);
    mesh.matrix.fromArray(node.matrix);
    mesh.matrixAutoUpdate = false;
    mesh.userData.surfaceRole = node.surfaceRole;
    decorations.forEach((d) => mesh.add(d));
    root.add(mesh);
  }
  return root;
}
/** Each leg is a heading in degrees and a number of 5 cm frames. */
function walk(root: Object3D, start: number[], legs: [number, number][]) {
  const path: Vector3[] = [];
  let eye = new Vector3().fromArray(start),
    floor = eye.y - EYE;
  for (const [heading, frames] of legs) {
    const angle = (heading * Math.PI) / 180,
      delta = new Vector3(Math.cos(angle), 0, Math.sin(angle));
    delta.multiplyScalar(0.05);
    for (let i = 0; i < frames; i++) {
      eye = walkStep(root, eye, delta, floor, EYE);
      floor = eye.y - EYE;
      path.push(eye);
    }
  }
  return path;
}

const scenarios: Record<string, () => Vector3[]> = {
  doorway() {
    const doc = newProject(),
      a = addRoom(doc, { width: 4, depth: 4 }),
      b = addRoom(doc, { width: 4, depth: 4 });
    b.matrix = adjacentMatrix(a, b.roomConfig!, "east");
    connectRooms(doc, a.id, b.id);
    const root = scene();
    root.add(buildRoom(doc, a), buildRoom(doc, b));
    // Clip the jamb, slide along it, cross, and return against the far wall.
    return walk(
      ready(root),
      [0.5, EYE, 0.9],
      [
        [0, 40],
        [-50, 50],
        [0, 50],
        [160, 80],
      ],
    );
  },
  corner() {
    const doc = newProject(),
      a = addRoom(doc, { width: 4, depth: 4 }),
      root = scene();
    root.add(buildRoom(doc, a));
    solid(root, box(0.6, 0.9, 0.6), [1.2, 0.45, -0.4]);
    return walk(
      ready(root),
      [0, EYE, 0],
      [
        [40, 70],
        [-80, 70],
        [215, 70],
      ],
    );
  },
  stair() {
    const root = scene();
    solid(root, box(4, 0.1, 12), [0, -0.05, 2], { surfaceRole: "floor" });
    solid(
      root,
      stairGeometry({ width: 1.2, height: 3, depth: 5.4, steps: 18 }),
      [0, 0, 0],
      { surfaceRole: "stairs" },
    );
    solid(root, box(0.1, 4, 5), [0.75, 2, 2.5]);
    return walk(
      ready(root),
      [0, EYE, -0.3],
      [
        [80, 115],
        [265, 115],
      ],
    );
  },
  concave() {
    const doc = newProject(),
      a = addRoom(doc, {
        width: 6,
        depth: 6,
        cells: [
          { x: 0, z: 0, width: 2, depth: 6 },
          { x: 0, z: 0, width: 6, depth: 2 },
          { x: 4, z: 0, width: 2, depth: 6 },
        ],
      }),
      root = scene();
    root.add(buildRoom(doc, a));
    return walk(
      ready(root),
      [1, EYE, 5],
      [
        [-35, 40],
        [-90, 80],
        [10, 90],
        [75, 80],
        [200, 40],
      ],
    );
  },
  imported() {
    const root = scene(),
      model = new Group();
    model.rotation.x = -Math.PI / 2;
    model.scale.set(0.001, 0.0012, 0.001);
    Object.assign(model.userData, { collisionMode: "surface", walkable: true });
    root.add(model);
    solid(model, box(8000, 8000, 3000), [0, 0, 1500]);
    solid(model, box(1500, 1200, 150), [2000, 0, 75]).rotation.z = 0.3;
    solid(model, new TorusKnotGeometry(600, 150, 64, 8), [-1500, 1000, 900]);
    solid(root, box(0.5, 1, 0.5), [0.6, 0.5, -1.6], {
      collisionMode: "solid",
      walkable: false,
    }).rotation.y = 0.5;
    return walk(
      ready(root),
      [0, EYE, 0],
      [
        [5, 90],
        [-110, 90],
        [185, 90],
        [60, 60],
      ],
    );
  },
};

/** Position every tenth frame, recorded from the linear scan at 26a4044. */
const golden: Record<string, string> = {
  doorway: `
1 1.65 0.9
1.5 1.65 0.9
1.8 1.65 0.9
1.8 1.65 0.9
1.8 1.65 0.5169777784
2.0571150439 1.65 0.1339555569
2.3785088487 1.65 -0.2490666647
2.6999026536 1.65 -0.6320888862
3.0212964584 1.65 -1.0151111078
3.5212964584 1.65 -1.0151111078
4.0212964584 1.65 -1.0151111078
4.5212964584 1.65 -1.0151111078
5.0212964584 1.65 -1.0151111078
5.5212964584 1.65 -1.0151111078
5.051450148 1.65 -0.8441010361
4.5816038376 1.65 -0.6730909645
4.1117575272 1.65 -0.5020808928
3.6419112168 1.65 -0.3310708211
3.1720649064 1.65 -0.1600607495
2.702218596 1.65 0.0109493222
2.2323722857 1.65 0.1819593938
1.7625259753 1.65 0.3529694655
`,
  corner: `
0.3830222216 1.65 0.3213938048
0.7660444431 1.65 0.6427876097
1.1490666647 1.65 0.9641814145
1.5320888862 1.65 1.2855752194
1.8002044413 1.65 1.6069690242
1.8002044413 1.65 1.7998053071
1.8002044413 1.65 1.7998053071
1.8175692591 1.65 1.3074014306
1.8175692591 1.65 0.8149975541
1.8175692591 1.65 0.3225936776
1.8175692591 1.65 -0.1698101989
1.8175692591 1.65 -0.6622140754
1.8175692591 1.65 -1.1546179519
1.8175692591 1.65 -1.6470218284
1.407993237 1.65 -1.8190947593
0.9984172148 1.65 -1.8190947593
0.5888411927 1.65 -1.8190947593
0.1792651705 1.65 -1.8190947593
-0.2303108516 1.65 -1.8190947593
-0.6398868738 1.65 -1.8190947593
-1.0494628959 1.65 -1.8190947593
`,
  stair: `
0.0868240888 1.8166666716 0.1924038765
0.1736481777 2.15 0.684807753
0.2604722665 2.3166666865 1.1772116295
0.3472963553 2.65 1.669615506
0.4341204442 2.9833333731 2.1620193825
0.520944533 3.15 2.654423259
0.520944533 3.4833333731 3.1468271355
0.520944533 3.8166667461 3.639231012
0.520944533 3.9833332539 4.1316348886
0.520944533 4.3166667461 4.6240387651
0.5383093508 4.65 5.1164426416
0.5599324595 4.65 5.1135959053
0.5163545881 4.4833332539 4.9641667006
0.4727767167 4.15 4.4660693515
0.4291988454 3.9833332539 3.9679720025
0.385620974 3.65 3.4698746534
0.3420431026 3.3166666269 2.9717773044
0.2984652313 3.15 2.4736799554
0.2548873599 2.8166666269 1.9755826063
0.2113094885 2.4833333135 1.4774852573
0.1677316171 2.3166666865 0.9793879082
0.1241537458 1.9833333433 0.4812905592
0.0805758744 1.6500000007 -0.0168067899
`,
  concave: `
1.4095760221 1.65 4.7132117818
1.8191520443 1.65 4.4264235636
1.8191520443 1.65 4.1396353455
1.8191520443 1.65 3.8528471273
1.8191520443 1.65 3.3528471273
1.8191520443 1.65 2.8528471273
1.8191520443 1.65 2.3528471273
1.8191520443 1.65 1.8528471273
1.8191520443 1.65 1.3528471273
1.8191520443 1.65 0.8528471273
1.8191520443 1.65 0.3528471273
1.8191520443 1.65 0.2028471273
2.3115559208 1.65 0.2896712161
2.8039597973 1.65 0.376495305
3.2963636738 1.65 0.4633193938
3.7887675503 1.65 0.5501434826
4.2811714268 1.65 0.6369675715
4.7735753033 1.65 0.7237916603
5.2659791798 1.65 0.8106157491
5.7583830563 1.65 0.897439838
5.807623444 1.65 0.9842639268
5.8205643962 1.65 1.4672268399
5.8205643962 1.65 1.9501897531
5.8205643962 1.65 2.4331526662
5.8205643962 1.65 2.9161155794
5.8205643962 1.65 3.3990784925
5.8205643962 1.65 3.8820414057
5.8205643962 1.65 4.3650043188
5.8205643962 1.65 4.847967232
5.3507180859 1.65 4.6769571603
4.8808717755 1.65 4.5059470886
4.4110254651 1.65 4.334937017
4.2230869409 1.65 4.1639269453
`,
  imported: `
0.498097349 1.65 0.0435778714
0.9961946981 1.65 0.0871557427
1.046004433 1.65 0.1307336141
1.046004433 1.65 0.1743114855
1.046004433 1.65 0.2178893569
1.0958141679 1.65 0.2614672282
1.0958141679 1.65 0.3050450996
1.0958141679 1.65 0.348622971
1.0958141679 1.65 0.3922008424
0.9248040962 1.65 -0.077645468
0.7537940246 1.65 -0.5474917784
0.5827839529 1.65 -1.0173380888
0.4117738812 1.65 -1.0643227199
0.2407638096 1.65 -1.3462305061
0.0697537379 1.65 -1.6751229234
-0.1012563337 1.65 -2.1449692338
-0.2722664054 1.65 -2.6148155442
-0.4432764771 1.65 -3.0846618545
-0.9413738261 1.65 -3.1282397259
-1.4394711752 1.65 -3.1718175973
-1.9375685242 1.65 -3.2153954687
-2.4356658732 1.65 -3.25897334
-2.9337632223 1.65 -3.3025512114
-3.4318605713 1.65 -3.3461290828
-3.7805287157 1.65 -3.3897069542
-3.7805287157 1.65 -3.4332848255
-3.7805287157 1.65 -3.4768626969
-3.5305287157 1.65 -3.043849995
-3.2805287157 1.65 -2.6108372931
-3.0305287157 1.65 -2.1778245912
-2.7805287157 1.65 -1.7448118893
-2.5305287157 1.65 -1.3117991874
-2.4805287157 1.65 -1.1818953769
`,
};

describe("walking broadphase", () => {
  it.each(Object.keys(scenarios))("keeps the recorded %s path", (name) => {
    const path = scenarios[name]().filter((_, i) => i % 10 === 9);
    const recorded = golden[name]
      .trim()
      .split("\n")
      .map((line) => line.split(" ").map(Number));
    expect(path).toHaveLength(recorded.length);
    path.forEach((p, i) =>
      p.toArray().forEach((v, axis) => {
        expect(v).toBeCloseTo(recorded[i][axis], 9);
      }),
    );
  });

  it("follows every edit made between two steps", () => {
    const root = ready(scene()),
      wall = solid(root, box(0.1, 3, 5), [0.25, 1.5, 0]);
    const blocked = (target: Object3D = root) =>
      walkStep(target, new Vector3(0, EYE, 0), new Vector3(0.1, 0, 0), 0, EYE)
        .x === 0;
    expect(blocked()).toBe(true);
    wall.position.x = 3;
    expect(blocked()).toBe(false);
    wall.position.x = 0.25;
    expect(blocked()).toBe(true);
    wall.userData.collisionMode = "none";
    expect(blocked()).toBe(false);
    delete wall.userData.collisionMode;
    root.userData.atelierPhysicalVisible = false;
    expect(blocked()).toBe(false);
    delete root.userData.atelierPhysicalVisible;
    expect(blocked()).toBe(true);
    const tall = wall.geometry;
    wall.geometry = box(0.1, 3, 0.1).translate(0, 0, 2);
    expect(blocked()).toBe(false);
    wall.geometry.dispose();
    wall.geometry = tall;
    expect(blocked()).toBe(true);
    // Editing vertices in place takes effect on dispose, as for the triangles.
    tall.translate(3, 0, 0);
    tall.dispose();
    expect(blocked()).toBe(false);
    tall.translate(-3, 0, 0);
    tall.dispose();
    expect(blocked()).toBe(true);
    const next = ready(scene());
    expect(blocked(next)).toBe(false);
    next.add(wall);
    expect(blocked(next)).toBe(true);
    expect(blocked()).toBe(false);
    // The first floor added turns the space around it into a void.
    solid(root, box(1, 0.1, 1), [5, -0.05, 0], { surfaceRole: "floor" });
    expect(blocked()).toBe(true);
  });

  it("walks among 3000 meshes within 1 ms per step", () => {
    const root = scene();
    solid(root, box(80, 0.1, 80), [0, -0.05, 0], { surfaceRole: "floor" });
    // 600 five-part pieces on a 3 m grid, as furniture clones share geometry.
    const top = box(1.2, 0.05, 0.8),
      leg = box(0.06, 0.7, 0.06);
    for (let i = 0; i < 600; i++) {
      const piece = new Group();
      piece.position.set((i % 25) * 3 - 36, 0, Math.floor(i / 25) * 3 - 34.5);
      piece.rotation.y = i;
      piece.userData.collisionMode = "solid";
      root.add(piece);
      solid(piece, top, [0, 0.72, 0]);
      for (const [x, z] of [
        [-0.5, -0.3],
        [0.5, -0.3],
        [-0.5, 0.3],
        [0.5, 0.3],
      ])
        solid(piece, leg, [x, 0.35, z]);
    }
    // buildScene fixes the matrix of every node it creates.
    root.traverse((o) => {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    });
    ready(root);
    let eye = new Vector3(-28.5, EYE, 0),
      travelled = 0,
      frame = 0;
    const median = (values: number[]) =>
      values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
    // Other test files compete for the same cores and only ever add time, so
    // the quietest window is the cost of the step. Wait for one up to 20 s.
    const windows: number[] = [];
    const deadline = performance.now() + 20_000;
    while (performance.now() < deadline && !(Math.min(...windows) <= 1)) {
      const samples: number[] = [];
      for (let i = 0; i < 60; i++, frame++) {
        const angle = frame / 40,
          delta = new Vector3(Math.cos(angle), 0, Math.sin(angle));
        delta.multiplyScalar(0.05);
        const start = performance.now(),
          next = walkStep(root, eye, delta, 0, EYE);
        samples.push(performance.now() - start);
        travelled += next.distanceTo(eye);
        eye = next;
      }
      windows.push(median(samples));
    }
    expect(travelled).toBeGreaterThan(1);
    expect(Math.min(...windows)).toBeLessThanOrEqual(1);
  }, 60_000);
});
