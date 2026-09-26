import { t as uiText } from "../i18n";
import { Html } from "@react-three/drei";
import type { SavedView } from "./PlanNavigator";
import type { BuiltScene } from "./Viewport";
export function TourHotspots({
  views,
  built,
  onView,
}: {
  views: SavedView[];
  built: BuiltScene;
  onView: (v: SavedView) => void;
}) {
  return (
    <>
      {views
        .filter((v) => v.published && v.hotspot)
        .map((v) => (
          <Html
            key={v.id}
            position={[
              v.camera.position[0],
              v.camera.position[1] - (v.mode === "walk" ? 0.7 : 0),
              v.camera.position[2],
            ]}
            center
            occlude={[{ current: built.group }]}
            zIndexRange={[20, 0]}
          >
            <button
              className="tour-hotspot"
              title={v.description || v.name}
              aria-label={uiText("Ir a {0}", [v.name])}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onView(v);
              }}
            >
              {v.name}
            </button>
          </Html>
        ))}
    </>
  );
}
