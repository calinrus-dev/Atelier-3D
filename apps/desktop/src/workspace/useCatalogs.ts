import { useState, useEffect } from "react";
import { type LibraryAsset } from "../../../../packages/document";
import { type CatalogItem, catalog } from "../catalog";
import {
  type CatalogCollection,
  catalogCollectionSchema,
} from "../../../../packages/document";
import { native, invoke } from "../backend";
import type { Feedback } from "./useFeedback";
import type { WorkspaceLayout } from "./useWorkspaceLayout";
import type { PlacementDraft } from "./usePlacementDraft";

type Input = Pick<Feedback, "setError"> &
  Pick<WorkspaceLayout, "dialog"> &
  Pick<PlacementDraft, "setReplaceId">;

export function useCatalogs(props: Input) {
  const { setError, dialog, setReplaceId } = props;
  const [library, setLibrary] = useState<LibraryAsset[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [templateProgress, setTemplateProgress] = useState({
    done: 0,
    total: 0,
  });
  const [libName, setLibName] = useState("");
  const [scope, setScope] = useState("all-projects");
  const [scopeProjects, setScopeProjects] = useState<string[]>([]);
  const [category, setCategory] = useState("Mobiliario");
  const [search, setSearch] = useState("");
  const [globalCatalogs, setGlobalCatalogs] = useState<CatalogCollection[]>([]);
  useEffect(() => {
    void (
      native
        ? invoke<unknown[]>("catalogs_read")
        : Promise.resolve(
            JSON.parse(localStorage.getItem("atelier-catalogs") ?? "[]"),
          )
    )
      .then((v) =>
        setGlobalCatalogs(
          v.map((c: unknown) => catalogCollectionSchema.parse(c)),
        ),
      )
      .catch((e) => setError(String(e)));
  }, []);
  useEffect(() => {
    if (dialog !== "catalog" && dialog !== "catalog-manager")
      setReplaceId(null);
  }, [dialog]);
  const saveGlobalCatalogs = async (catalogs: CatalogCollection[]) => {
    if (native) await invoke("catalogs_save", { catalogs });
    else localStorage.setItem("atelier-catalogs", JSON.stringify(catalogs));
    setGlobalCatalogs(catalogs);
  };
  useEffect(() => {
    void catalog()
      .then(setCatalogItems)
      .catch((e) => setError(String(e)));
  }, []);
  return {
    library,
    setLibrary,
    catalogItems,
    templateProgress,
    setTemplateProgress,
    libName,
    setLibName,
    scope,
    setScope,
    scopeProjects,
    setScopeProjects,
    category,
    setCategory,
    search,
    setSearch,
    globalCatalogs,
    saveGlobalCatalogs,
  };
}
export type Catalogs = ReturnType<typeof useCatalogs>;
