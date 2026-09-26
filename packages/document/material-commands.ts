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
  for (const n of targets)
    n.materials[String(slot)] = replace
      ? cloneData(edit)
      : { ...n.materials[String(slot)], ...cloneData(edit) };
  return targets.length;
}
