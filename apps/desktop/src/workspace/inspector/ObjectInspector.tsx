import { t as uiText } from "../../../../../packages/i18n";
import { StairPanel } from "../../StairPanel";
import { PhysicsPanel } from "../../PhysicsPanel";
import { AudioPanel } from "../../AudioPanel";
import { SourcePanel } from "../../SourcePanel";
import { ArrangementPanel } from "../../ArrangementPanel";
import { ModelMetadataPanel } from "../../ModelMetadataPanel";
import { BehaviorPanel } from "../../BehaviorPanel";
import { ReflectionPanel } from "../../ReflectionPanel";
import { cache } from "../scene-cache";
import type { Selection } from "../useSelection";
import type { NavigationState } from "../useNavigationState";
import type { EditorSession } from "../useEditorSession";
import type { PlacementDraft } from "../usePlacementDraft";
import type { Transforms } from "../useTransforms";
import type { ComponentProps } from "react";
import { ObjectSummary } from "./ObjectSummary";
import { TransformInspector } from "./TransformInspector";
import { MaterialInspector } from "./MaterialInspector";
import { OptionInspector } from "./OptionInspector";

type Input = Pick<Selection, "activeRoom" | "selected" | "hiddenArchitecture"> &
  Pick<NavigationState, "selectTreeNode"> &
  Pick<EditorSession, "state" | "doc" | "built"> &
  Pick<PlacementDraft, "placementLimits"> &
  Pick<Transforms, "transforms"> &
  ComponentProps<typeof ObjectSummary> &
  ComponentProps<typeof TransformInspector> &
  ComponentProps<typeof MaterialInspector> &
  ComponentProps<typeof OptionInspector>;

export function ObjectInspector(props: Input) {
  const {
    activeRoom,
    selected,
    hiddenArchitecture,
    selectTreeNode,
    state,
    doc,
    built,
    placementLimits,
    transforms,
  } = props;
  if (!selected || !doc) return null;
  return (
    <>
      <button
        className="inspector-back"
        onClick={() => activeRoom && selectTreeNode(activeRoom.id)}
      >
        ‹ {activeRoom?.name ?? uiText("Escena")}
      </button>
      <ObjectSummary {...props} />
      {selected.stairs && <StairPanel node={selected} commit={state.commit} />}
      <PhysicsPanel node={selected} commit={state.commit} />
      <AudioPanel
        doc={doc}
        node={selected}
        cache={cache}
        commit={state.commit}
      />
      <SourcePanel
        key={selected.id}
        doc={doc}
        node={selected}
        cache={cache}
        commit={state.commit}
      />
      {!selected.roomConfig && !selected.surfaceRole && (
        <>
          <ArrangementPanel
            doc={doc}
            built={built}
            ids={state.selection}
            primary={selected!.id}
            cache={cache}
            limits={placementLimits}
            transforms={transforms}
            commit={state.commit}
            onSelect={state.selectMany}
          />
          <ModelMetadataPanel
            key={selected.id}
            node={selected}
            commit={state.commit}
          />
          <BehaviorPanel node={selected} doc={doc} commit={state.commit} />
          <ReflectionPanel node={selected} commit={state.commit} />
        </>
      )}
      {(!hiddenArchitecture.has(selected.id) ||
        selected.surfaceRole === "wall" ||
        selected.surfaceRole === "stairs") && <TransformInspector {...props} />}
      <MaterialInspector {...props} />
      <OptionInspector {...props} />
    </>
  );
}
