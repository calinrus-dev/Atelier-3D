import { useState, useEffect } from "react";
import { type TourDraft } from "../TourPanel";
import { makeShot } from "../../../../packages/document/film";
import type { EditorSession } from "./useEditorSession";
import type { Selection } from "./useSelection";
import type { WorkspaceLayout } from "./useWorkspaceLayout";

type Input = Pick<EditorSession, "doc" | "state"> &
  Pick<Selection, "activeRoom"> &
  Pick<WorkspaceLayout, "setDialog">;

export function useFilm(props: Input) {
  const { doc, state, activeRoom, setDialog } = props;
  const [tourDraft, setTourDraft] = useState<TourDraft>({
    points: [],
    duration: 12,
    height: 1.65,
  });
  useEffect(
    () => setTourDraft({ points: [], duration: 12, height: 1.65 }),
    [doc?.id],
  );
  const openFilm = () => {
    if (doc && !doc.film?.shots.length)
      state.commit((d) => {
        d.film = { ...d.film, shots: [makeShot(activeRoom?.id ?? null)] };
      });
    setDialog("film");
  };
  return { tourDraft, setTourDraft, openFilm };
}
export type Film = ReturnType<typeof useFilm>;
