import { t as uiText } from "../i18n";
import { Box3, Matrix4, Vector3, type Object3D } from "three";
export function worldShift(object: Object3D, delta: Vector3) {
  object.updateWorldMatrix(true, true);
  return (object.parent?.matrixWorld.clone().invert() ?? new Matrix4())
    .multiply(new Matrix4().makeTranslation(delta.x, delta.y, delta.z))
    .multiply(object.matrixWorld)
    .toArray();
}
export function alignObjects(
  objects: Object3D[],
  primary: string,
  axis: "x" | "y" | "z",
  edge: "min" | "center" | "max",
) {
  const reference = objects.find((o) => o.userData.atelierId === primary);
  if (!reference) throw Error(uiText("Selecciona un elemento de referencia."));
  const coordinate = (o: Object3D) => {
    const b = new Box3().setFromObject(o);
    if (b.isEmpty()) throw Error(uiText("La selección no tiene geometría."));
    return edge === "center" ? b.getCenter(new Vector3())[axis] : b[edge][axis];
  };
  const destination = coordinate(reference);
  return Object.fromEntries(
    objects
      .filter((o) => o !== reference)
      .map((o) => {
        const delta = new Vector3();
        delta[axis] = destination - coordinate(o);
        return [o.userData.atelierId, worldShift(o, delta)];
      }),
  );
}
export function distributeObjects(objects: Object3D[], axis: "x" | "y" | "z") {
  if (objects.length < 3)
    throw Error(uiText("Selecciona al menos tres piezas."));
  const rows = objects
    .map((o) => ({ o, b: new Box3().setFromObject(o) }))
    .sort((a, b) => a.b.min[axis] - b.b.min[axis]);
  const total = rows.at(-1)!.b.max[axis] - rows[0].b.min[axis],
    sizes = rows.map((r) => r.b.max[axis] - r.b.min[axis]);
  const gap = (total - sizes.reduce((a, b) => a + b, 0)) / (rows.length - 1);
  if (gap < -0.001)
    throw Error(
      uiText("Separa las piezas de los extremos para dejar espacio al resto."),
    );
  let at = rows[0].b.min[axis];
  const result: Record<string, number[]> = {};
  for (const [i, r] of rows.entries()) {
    if (i > 0 && i < rows.length - 1) {
      const delta = new Vector3();
      delta[axis] = at - r.b.min[axis];
      result[r.o.userData.atelierId] = worldShift(r.o, delta);
    }
    at += sizes[i] + gap;
  }
  return result;
}
