import { t as uiText } from "../i18n";
import type { Project, MaterialEdit } from "./index";
import { cloneData } from "./clone";
export function setMaterialFinish(
  doc: Project,
  id: string,
  slot: number,
  edit: MaterialEdit,
  scope: "surface" | "instances",
  replace = false,
) {
  const selected = doc.nodes.find((n) => n.id === id);
  if (!selected) throw Error(uiText("La superficie ya no existe"));
  const targets =
    scope === "surface"
      ? [selected]
      : doc.nodes.filter(
          (n) => n.asset === selected.asset && n.path === selected.path,
        );
  for (const n of targets) {
    const finish = replace
      ? cloneData(edit)
      : { ...n.materials[String(slot)], ...cloneData(edit) };
    if (finish.supply === undefined) delete finish.supply;
    if (Object.keys(finish).length) n.materials[String(slot)] = finish;
    else delete n.materials[String(slot)];
  }
  return targets.length;
}

/** Skip commercial-only slots when hashing light transport or publishing. */
export function visualMaterialEdits(materials: Record<string, MaterialEdit>) {
  const visual: Record<string, MaterialEdit> = {};
  for (const [slot, edit] of Object.entries(materials)) {
    if (!edit.supply) {
      visual[slot] = edit;
      continue;
    }
    const copy = { ...edit };
    delete copy.supply;
    if (Object.keys(copy).length) visual[slot] = copy;
  }
  return visual;
}
