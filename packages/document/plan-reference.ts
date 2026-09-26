import { t as uiText } from "../i18n";
import { Matrix4, Vector3, Quaternion, Euler } from "three";
import type { Project, SceneNode } from "./index";

export function referencePose(node: SceneNode) {
  const position = new Vector3(),
    scale = new Vector3(),
    rotation = new Quaternion();
  new Matrix4().fromArray(node.matrix).decompose(position, rotation, scale);
  return {
    position,
    scale,
    rotation,
    degrees: (new Euler().setFromQuaternion(rotation, "YXZ").y * 180) / Math.PI,
  };
}
export function updateReference(
  doc: Project,
  id: string,
  patch: {
    x?: number;
    z?: number;
    degrees?: number;
    metres?: number;
    opacity?: number;
    visible?: boolean;
    locked?: boolean;
  },
) {
  const root = doc.nodes.find(
    (n) => n.id === id && n.referenceImage && !n.parentId,
  );
  if (!root) throw Error(uiText("Plano de referencia inexistente"));
  const pose = referencePose(root);
  if (patch.x !== undefined) pose.position.x = patch.x;
  if (patch.z !== undefined) pose.position.z = patch.z;
  if (patch.degrees !== undefined)
    pose.rotation.setFromEuler(
      new Euler(0, (patch.degrees * Math.PI) / 180, 0),
    );
  if (patch.metres !== undefined) {
    const settings = root.referenceSettings;
    if (
      !settings ||
      !Number.isFinite(patch.metres) ||
      patch.metres <= 0 ||
      patch.metres > 200
    )
      throw Error(uiText("La medida debe estar entre 0 y 200 m"));
    const ratio = patch.metres / settings.referenceMetres;
    const mpp = settings.metresPerPixel * ratio;
    if (Math.max(settings.widthPixels, settings.heightPixels) * mpp > 200)
      throw Error(
        uiText("El plano supera 200 m por lado; revisa la calibración"),
      );
    pose.scale.multiplyScalar(ratio);
    settings.metresPerPixel = mpp;
    settings.referenceMetres = patch.metres;
  }
  if (patch.opacity !== undefined && root.referenceSettings)
    root.referenceSettings.opacity = patch.opacity;
  root.matrix = new Matrix4()
    .compose(pose.position, pose.rotation, pose.scale)
    .toArray();
  const ids = new Set([root.id]);
  for (let changed = true; changed;) {
    changed = false;
    for (const n of doc.nodes)
      if (n.parentId && ids.has(n.parentId) && !ids.has(n.id)) {
        ids.add(n.id);
        changed = true;
      }
  }
  for (const n of doc.nodes)
    if (ids.has(n.id)) {
      if (patch.visible !== undefined) n.visible = patch.visible;
      if (patch.locked !== undefined) n.locked = patch.locked;
    }
}
