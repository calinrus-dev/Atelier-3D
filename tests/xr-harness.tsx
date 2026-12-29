import { createRoot } from "react-dom/client";
import { _roots, type RootState } from "@react-three/fiber";
import {
  Box3,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
} from "three";
import { metaQuest3, XRDevice } from "iwer";
import {
  AssetCache,
  disposeSource,
  importNodes,
  loadGLB,
  sha256,
} from "../packages/scene-core";
import {
  newProject,
  validateProject,
  type Project,
} from "../packages/document";
import { publication } from "../packages/export-core";
import { Configurator } from "../packages/viewer-runtime/Configurator";
import { prepareSerenaDemo } from "../apps/desktop/src/serena-demo";
import "../packages/ui/style.css";
import "../packages/ui/studio.css";

export function installHeadset() {
  const device = new XRDevice(metaQuest3, { stereoEnabled: false });
  device.installRuntime({ forceInstall: true });
  Object.assign(window, { xrDevice: device });
  return device;
}
/** Let a test read the camera and the scene behind the visible viewer. */
export function exposeThree() {
  Object.assign(window, {
    three: () => {
      for (const canvas of document.querySelectorAll("canvas")) {
        const root = _roots.get(canvas);
        if (root) return root.store.getState();
      }
      throw Error("No hay visor 3D");
    },
  });
}

type Point = [number, number, number];
/** Everything a wearer does, in world coordinates: look, point, press, grab. */
export function wearer(device: XRDevice) {
  const three = (window as unknown as { three: () => RootState }).three;
  const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
  const head = () => three().gl.xr.getCamera();
  const eye = () => {
    const m = head().matrixWorld;
    return {
      position: new Vector3().setFromMatrixPosition(m).toArray(),
      ahead: new Vector3(0, 0, -1).transformDirection(m).toArray(),
    };
  };
  const find = (test: (o: Object3D) => boolean) => {
    let found: Object3D | undefined;
    three().scene.traverse((o) => {
      if (!found && test(o)) found = o;
    });
    return found;
  };
  /** Point the right controller at a world position, wherever the head is. */
  const aim = async (target: Point) => {
    const world = head().matrixWorld,
      p = device.position,
      q = device.quaternion;
    const native = new Matrix4()
      .compose(
        new Vector3(p.x, p.y, p.z),
        new Quaternion(q.x, q.y, q.z, q.w),
        new Vector3(1, 1, 1),
      )
      .multiply(world.clone().invert());
    const from = new Vector3(0.2, -0.3, -0.25)
        .applyMatrix4(world)
        .applyMatrix4(native),
      to = new Vector3(...target).applyMatrix4(native),
      turn = new Quaternion().setFromRotationMatrix(
        new Matrix4().lookAt(from, to, new Vector3(0, 1, 0)),
      ),
      hand = device.controllers.right!;
    hand.position.set(from.x, from.y, from.z);
    hand.quaternion.set(turn.x, turn.y, turn.z, turn.w);
    await frames(3);
  };
  /** Real session frames on a fixed 72 Hz clock. Only the draw calls are left
   * out, since a software GPU spends nearly the whole frame on pixels nobody
   * reads; frames between actions still draw. */
  const frames = async (count: number) => {
    const { gl, clock } = three(),
      session = gl.xr.getSession()!,
      context = gl.getContext(),
      skipped = {
        drawArrays() {},
        drawElements() {},
        drawArraysInstanced() {},
        drawElementsInstanced() {},
      };
    // Own properties shadow the prototype until they are deleted.
    Object.assign(context, skipped);
    clock.getDelta = () => {
      clock.oldTime = performance.now();
      clock.elapsedTime += 1 / 72;
      return 1 / 72;
    };
    try {
      for (let i = 0; i < count; i++)
        await new Promise((done) => session.requestAnimationFrame(done));
    } finally {
      for (const name of Object.keys(skipped))
        Reflect.deleteProperty(context, name);
      Reflect.deleteProperty(clock, "getDelta");
    }
  };
  const button = async (id: string, value: number) => {
    device.controllers.right!.updateButtonValue(id, value);
    await frames(3);
  };
  const press = async (id = "trigger") => {
    await button(id, 1);
    await button(id, 0);
  };
  const panel = () =>
    find((o) =>
      o.children.some((c) => typeof c.userData.action === "function"),
    );
  const labels = () =>
    panel()?.visible
      ? panel()!
          .children.map((c) => c.name)
          .filter(Boolean)
      : [];
  const tap = async (label: string) => {
    const target = panel()?.children.find((c) => c.name.includes(label));
    if (!target) throw Error(`Falta «${label}» en ${labels().join(" | ")}`);
    await aim(
      new Vector3().setFromMatrixPosition(target.matrixWorld).toArray(),
    );
    await press();
  };
  const centre = (name: string) =>
    new Box3()
      .setFromObject(find((o) => o.name === name && !!o.userData.atelierId)!)
      .getCenter(new Vector3())
      .toArray();
  const colour = (name: string, owner: string) => {
    const mesh = find(
      (o) => o.name === name && o.parent?.name === owner,
    ) as Mesh<BufferGeometry, MeshStandardMaterial>;
    return "#" + mesh.material.color.getHexString();
  };
  return {
    aim,
    button,
    press,
    tap,
    labels,
    eye,
    centre,
    colour,
    frames,
    pause,
    presenting: () => three().gl.xr.isPresenting,
    end: () => three().gl.xr.getSession()?.end(),
    screenCamera: () => three().camera.position.toArray(),
    stick: async (x: number) => {
      device.controllers.right!.updateAxes("thumbstick", x, 0);
      await frames(3);
    },
    /** Step aside and turn around for real, as people do in a room. */
    walk: async (x: number, z: number, turn: number) => {
      device.position.set(x, device.position.y, z);
      const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn);
      device.quaternion.set(q.x, q.y, q.z, q.w);
      await frames(3);
    },
  };
}

/** Published configurator plus an emulated Quest: the real client code path. */
export async function showXR(edit?: (doc: Project) => void, copies = 0) {
  const device = installHeadset();
  const buffer = await (await fetch("/demo/salon.glb")).arrayBuffer();
  const hash = await sha256(buffer),
    loaded = await loadGLB(buffer),
    doc = newProject("Salón Serena");
  doc.nodes = importNodes(loaded.root, hash);
  doc.resources[hash] = { name: "salon.glb", bytes: buffer.byteLength };
  disposeSource(loaded.root);
  prepareSerenaDemo(doc);
  // A whole floor of rooms, to measure what an edit costs in a real project.
  const room = [...doc.nodes];
  for (let i = 1; i <= copies; i++)
    doc.nodes.push(
      ...room.map((n) => ({
        ...structuredClone(n),
        id: `${n.id}:${i}`,
        parentId: n.parentId && `${n.parentId}:${i}`,
        ...(n.parentId
          ? {}
          : {
              matrix: n.matrix.map((v, k) => (k === 12 ? v + i * 12 : v)),
            }),
      })),
    );
  edit?.(doc);
  // Through the real exporter: publishing renames, bakes and re-parents nodes.
  const published = await publication(
      validateProject(doc),
      new AssetCache(async () => buffer),
    ),
    scene = validateProject(
      JSON.parse(JSON.stringify(published.manifest.scene)),
    ),
    cache = new AssetCache(async () => published.bytes);
  // The host page keeps a modal open; its scroll lock must not leak in here.
  document.body.replaceChildren();
  document.body.removeAttribute("style");
  const host = document.createElement("div");
  host.id = "root";
  host.style.cssText = "position:fixed;inset:0";
  document.body.append(host);
  createRoot(host).render(
    // The published viewer validates what it loads; so does this one.
    <Configurator scene={scene} cache={cache} title={doc.name} />,
  );
  exposeThree();
  Object.assign(window, { wearer: wearer(device) });
  return { device, doc, scene };
}
