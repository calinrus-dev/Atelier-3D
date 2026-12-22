import { useEditor } from "../store";
import { useState, useRef, useCallback, useEffect } from "react";
import { type Recent } from "../backend";
import { type BuiltScene } from "../../../../packages/viewer-runtime/Viewport";
import { type CameraState } from "../../../../packages/document";
import { SaveQueue } from "../save-queue";
import { type CameraNavigation } from "../../../../packages/viewer-runtime/navigation";
import { fitCamera } from "../../../../packages/viewer-runtime/render";

export function useEditorSession() {
  const state = useEditor();
  const doc = state.document;
  const [page, setPage] = useState<"home" | "editor">("home");
  const [projectAction, setProjectAction] = useState<{
    kind: "rename" | "delete";
    project: Recent;
  } | null>(null);
  const [projectName, setProjectName] = useState("");
  const [recents, setRecents] = useState<Recent[]>([]);
  const [built, setBuilt] = useState<BuiltScene | null>(null);
  const frameRoom = useRef<string | null>(null);
  const [camera, setCamera] = useState<CameraState | undefined>();
  const cameraRef = useRef<CameraState | undefined>(undefined);
  const saveQueue = useRef(new SaveQueue());
  const [cameraDirty, setCameraDirty] = useState(false);
  useEffect(
    () =>
      useEditor.subscribe((next, prev) => {
        const nextDoc = next.document,
          previous = prev.document;
        if (
          !nextDoc ||
          !previous ||
          nextDoc.id !== previous.id ||
          nextDoc.camera === previous.camera
        )
          return;
        if (JSON.stringify(nextDoc.camera) === JSON.stringify(previous.camera))
          return;
        cameraRef.current = nextDoc.camera;
        setCamera(nextDoc.camera);
        setCameraDirty(false);
      }),
    [],
  );
  // Inspectors read colours from the live mesh, which changes in place.
  const [, setMaterialRevision] = useState(0);
  const onMaterials = useCallback(() => setMaterialRevision((v) => v + 1), []);
  const navigationRef = useRef<CameraNavigation | null>(null);
  const navigationReady = useCallback((api: CameraNavigation | null) => {
    navigationRef.current = api;
  }, []);
  const [interacting, setInteracting] = useState(false);
  const onReady = useCallback((b: BuiltScene) => {
    setBuilt(b);
    const room = frameRoom.current ? b.map.get(frameRoom.current) : undefined;
    if (room) {
      frameRoom.current = null;
      setCamera(fitCamera(room));
    }
  }, []);
  const onCamera = useCallback((c: CameraState) => {
    cameraRef.current = c;
    const savedCamera = useEditor.getState().document?.camera;
    if (savedCamera)
      setCameraDirty(
        c.projection !== savedCamera.projection ||
          Math.abs((c.verticalSpan ?? 0) - (savedCamera.verticalSpan ?? 0)) >
            1e-5 ||
          [...c.position, ...c.target, c.fov].some(
            (v, i) =>
              Math.abs(
                v -
                  [
                    ...savedCamera.position,
                    ...savedCamera.target,
                    savedCamera.fov,
                  ][i],
              ) > 1e-5,
          ),
      );
  }, []);
  const dirty = doc && (doc !== state.saved || cameraDirty);
  return {
    state,
    doc,
    page,
    setPage,
    projectAction,
    setProjectAction,
    projectName,
    setProjectName,
    recents,
    setRecents,
    built,
    setBuilt,
    frameRoom,
    camera,
    setCamera,
    cameraRef,
    saveQueue,
    cameraDirty,
    setCameraDirty,
    navigationRef,
    navigationReady,
    interacting,
    setInteracting,
    onReady,
    onMaterials,
    onCamera,
    dirty,
  };
}
export type EditorSession = ReturnType<typeof useEditorSession>;
