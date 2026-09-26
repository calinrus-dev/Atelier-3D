import { t as uiText } from "../../../../packages/i18n";
import {
  descendants,
  type LibraryScope,
  type LibraryAsset,
  newProject,
  type Project,
} from "../../../../packages/document";
import {
  buildScene,
  exportGLB,
  loadGLB,
  importNodes,
  disposeSource,
} from "../../../../packages/scene-core";
import { fitCamera } from "../../../../packages/viewer-runtime/render";
import { saveLibrary, base64, storeAsset } from "../backend";
import { Box3, Vector3 } from "three";
import { bindSource } from "../../../../packages/document/sources";
import { cache } from "./scene-cache";
import type { Selection } from "./useSelection";
import type { EditorSession } from "./useEditorSession";
import type { Catalogs } from "./useCatalogs";
import type { ProjectCommands } from "./useProjectCommands";
import type { WorkspaceLayout } from "./useWorkspaceLayout";
import type { Feedback } from "./useFeedback";
import type { PlacementDraft } from "./usePlacementDraft";
import type { NavigationState } from "./useNavigationState";

type Input = Pick<Selection, "selected" | "selectedRoots"> &
  Pick<EditorSession, "doc" | "built" | "state"> &
  Pick<Catalogs, "scope" | "scopeProjects" | "libName" | "category"> &
  Pick<ProjectCommands, "renderImage" | "refresh"> &
  Pick<WorkspaceLayout, "setDialog"> &
  Pick<Feedback, "setNotice"> &
  Pick<PlacementDraft, "setPending"> &
  Pick<NavigationState, "setViewMode">;

export function useLibraryCommands(props: Input) {
  const {
    selected,
    selectedRoots,
    doc,
    built,
    state,
    scope,
    scopeProjects,
    libName,
    category,
    renderImage,
    refresh,
    setDialog,
    setNotice,
    setPending,
    setViewMode,
  } = props;
  const register = async () => {
    if (!selected || !doc || !built) return;
    const ids = new Set(
      selectedRoots.flatMap((n) => [...descendants(doc.nodes, n.id)]),
    );
    const nodes = structuredClone(doc.nodes.filter((n) => ids.has(n.id)));
    for (const selectedRoot of selectedRoots) {
      const root = nodes.find((n) => n.id === selectedRoot.id)!;
      root.parentId = null;
      root.matrix = built.map.get(root.id)!.matrixWorld.toArray();
    }
    const resources = Object.fromEntries(
      [...new Set(nodes.map((n) => n.asset))].map((h) => [h, doc.resources[h]]),
    );
    const sub = {
      ...doc,
      nodes,
      resources,
      options: [],
      snapshots: [],
      selections: {},
    };
    const group = await buildScene(sub, cache);
    sub.camera = fitCamera(group.group);
    group.dispose();
    const scopeValue: LibraryScope =
      scope === "single-project"
        ? { kind: "single-project", projectId: doc.id }
        : scope === "selected-projects"
          ? {
              kind: "selected-projects",
              projectIds: scopeProjects.length ? scopeProjects : [doc.id],
            }
          : { kind: "all-projects" };
    await saveLibrary({
      id: crypto.randomUUID(),
      revision: crypto.randomUUID(),
      name: libName || selected.name,
      scope: scopeValue,
      nodes,
      resources,
      category,
      tags: [],
      favorite: false,
      thumbnail: `data:image/png;base64,${base64(await renderImage(sub, 320, 220))}`,
    });
    await refresh();
    setDialog(null);
    setNotice(
      uiText(
        "Revisión guardada en la biblioteca. Comparte los archivos originales por hash.",
      ),
    );
  };
  const insert = async (asset: LibraryAsset) => {
    if (!doc) return;
    const temp = await buildScene(
      {
        ...newProject(asset.name),
        nodes: asset.nodes,
        resources: asset.resources,
      },
      cache,
    );
    let bytes: ArrayBuffer;
    try {
      const box = new Box3().setFromObject(temp.group),
        center = box.getCenter(new Vector3());
      temp.group.position.set(-center.x, -box.min.y, -center.z);
      temp.group.updateMatrixWorld(true);
      bytes = await exportGLB(temp.group);
    } finally {
      temp.dispose();
    }
    const hash = await storeAsset(bytes),
      loaded = await loadGLB(bytes),
      nodes = importNodes(loaded.root, hash),
      root = nodes.find((n) => !n.parentId)!;
    disposeSource(loaded.root);
    root.name = asset.name;
    bindSource(nodes, asset.name);
    const resources: Project["resources"] = {
      [hash]: {
        name: asset.name,
        bytes: bytes.byteLength,
        credits: Object.values(asset.resources).flatMap((r) => r.credits ?? []),
      },
    };
    const previewBuilt = await buildScene(
      { ...newProject(asset.name), nodes, resources },
      cache,
    );
    setPending({
      item: { name: asset.name },
      nodes,
      rootId: root.id,
      resources,
      built: previewBuilt,
      support: "floor",
      angle: 0,
    });
    setDialog(null);
    setViewMode("scene");
    state.select(null);
    setNotice(uiText("Haz clic para colocar el recurso. R gira; Esc cancela."));
  };
  return { register, insert };
}
export type LibraryCommands = ReturnType<typeof useLibraryCommands>;
