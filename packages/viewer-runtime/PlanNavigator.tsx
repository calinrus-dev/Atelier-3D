import { t as uiText } from "../i18n";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Box3, Mesh, Raycaster, Vector3 } from "three";
import type { CameraState, Project } from "../document";
import { roomCells } from "../document/spatial";
import { capsuleClear, physicalVisible } from "../scene-core/spatial-index";
import type { BuiltScene, ViewMode } from "./Viewport";
import {
  importedFloorPlan,
  type FloorPlanPatch,
} from "../scene-core/floor-plan";

export type SavedView = NonNullable<Project["views"]>[number];
export type CameraJump = {
  id: string;
  camera: CameraState;
  floor?: number;
  /** Skip the glide, for example when a headset has just come off. */
  instant?: boolean;
};
export function planRooms(doc: Project, built: BuiltScene) {
  built.group.updateMatrixWorld(true);
  const rooms: FloorPlanPatch[] = doc.nodes
    .filter((n) => n.roomConfig && n.visible)
    .flatMap((n) => {
      const o = built.map.get(n.id);
      if (!o || !physicalVisible(o)) return [];
      return roomCells(n.roomConfig!).map((c) => ({
        id: n.id,
        name: n.name,
        points: [
          [c.x, c.z],
          [c.x + c.width, c.z],
          [c.x + c.width, c.z + c.depth],
          [c.x, c.z + c.depth],
        ].map(([x, z]) => o.localToWorld(new Vector3(x, 0, z))),
      }));
    });
  return [
    ...rooms,
    ...importedFloorPlan(
      built.group,
      new Set(doc.nodes.filter((n) => n.roomConfig).map((n) => n.id)),
    ),
  ];
}
export function floorCamera(
  built: BuiltScene,
  x: number,
  z: number,
  nearFloor: number,
  height: number,
  camera: CameraState,
): CameraJump {
  const floors: Mesh[] = [];
  built.group.traverse((o) => {
    if (
      !(o instanceof Mesh) ||
      o.userData.surfaceRole !== "floor" ||
      o.userData.referenceImage
    )
      return;
    if (physicalVisible(o)) floors.push(o);
  });
  const ray = new Raycaster(
    new Vector3(x, nearFloor + 0.5, z),
    new Vector3(0, -1, 0),
    0,
    1,
  );
  const hit = ray.intersectObjects(floors, false)[0];
  if (!hit) throw Error(uiText("Elige un punto dentro de un suelo visible."));
  const eye = new Vector3(x, hit.point.y + height, z);
  if (!capsuleClear(built.group, eye, hit.point.y, height))
    throw Error(uiText("No hay espacio libre en ese punto."));
  const direction = new Vector3(...camera.target).sub(
    new Vector3(...camera.position),
  );
  direction.y = 0;
  if (direction.lengthSq() < 0.0001) direction.set(0, 0, -1);
  direction.normalize();
  return {
    id: crypto.randomUUID(),
    floor: hit.point.y,
    camera: {
      position: eye.toArray(),
      target: eye.clone().add(direction).toArray(),
      fov: 65,
    },
  };
}

export function PlanNavigator({
  doc,
  built,
  camera,
  view,
  height,
  disabled,
  onJump,
  onView,
  onSave,
  onRemove,
  onRename,
  onPublish,
  onEdit,
  onOrder,
}: {
  doc: Project;
  built: BuiltScene | null;
  camera: CameraState;
  view: ViewMode;
  height: number;
  disabled?: boolean;
  onJump: (jump: CameraJump, mode: ViewMode) => void;
  onView: (view: SavedView) => void;
  onSave?: (name: string, camera: CameraState, mode: SavedView["mode"]) => void;
  onRemove?: (id: string) => void;
  onRename?: (id: string, name: string) => void;
  onPublish?: (id: string, value: boolean) => void;
  onEdit?: (
    id: string,
    patch: Partial<Pick<SavedView, "chapter" | "description" | "hotspot">>,
  ) => void;
  onOrder?: (id: string, direction: number) => void;
}) {
  const [open, setOpen] = useState(false),
    [name, setName] = useState(""),
    [message, setMessage] = useState("");
  const popoverId = useId(),
    panel = useRef<HTMLDivElement>(null),
    anchor = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const position = () => {
      const r = anchor.current?.getBoundingClientRect(),
        p = panel.current;
      if (!r || !p) return;
      p.style.left = `${Math.max(12, Math.min(innerWidth - 296, r.left))}px`;
      p.style.top = `${r.bottom + 6}px`;
      p.style.maxHeight = `${Math.max(100, innerHeight - r.bottom - 20)}px`;
    };
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [open]);
  const rooms = useMemo(
    () => (built ? planRooms(doc, built) : []),
    [doc.nodes, built],
  );
  const floors = [
    ...new Set(rooms.map((r) => Math.round(r.points[0].y * 100) / 100)),
  ].sort((a, b) => a - b);
  const [level, setLevel] = useState<number | null>(null);
  const current =
    level !== null && floors.includes(level)
      ? level
      : floors.reduce(
          (a, b) =>
            Math.abs(b - (camera.position[1] - height)) <
            Math.abs(a - (camera.position[1] - height))
              ? b
              : a,
          floors[0] ?? 0,
        );
  const visible = rooms.filter((r) => Math.abs(r.points[0].y - current) < 0.02);
  const bounds = new Box3().setFromPoints(visible.flatMap((r) => r.points));
  const span = bounds.isEmpty()
    ? 10
    : Math.max(1, bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) +
      0.8;
  const center = bounds.isEmpty()
    ? new Vector3()
    : bounds.getCenter(new Vector3());
  const left = center.x - span / 2,
    top = center.z - span / 2;
  const direction =
    (Math.atan2(
      camera.target[0] - camera.position[0],
      -(camera.target[2] - camera.position[2]),
    ) *
      180) /
    Math.PI;
  return (
    <div className={`plan-navigator ${open ? "is-open" : ""}`}>
      <button
        ref={anchor}
        aria-expanded={open}
        disabled={disabled}
        popoverTarget={popoverId}
      >
        {uiText("Mapa y vistas")}
      </button>
      <div
        id={popoverId}
        ref={panel}
        popover="auto"
        onToggle={(e) => setOpen(e.newState === "open")}
        className="plan-navigator-body"
      >
        {!!visible.length && (
          <>
            {floors.length > 1 && (
              <label>
                {uiText("Planta")}
                <select
                  aria-label={uiText("Altura de planta en mapa")}
                  value={current}
                  onChange={(e) => setLevel(Number(e.target.value))}
                >
                  {floors.map((f) => (
                    <option key={f} value={f}>
                      {f.toFixed(2)} m
                    </option>
                  ))}
                </select>
              </label>
            )}
            <svg
              viewBox={`${left} ${top} ${span} ${span}`}
              role="img"
              aria-label={uiText(
                "Plano de navegación. Pulsa dentro de una estancia para situarte.",
              )}
              onClick={(e) => {
                if (!built || disabled) return;
                const rect = e.currentTarget.getBoundingClientRect();
                try {
                  onJump(
                    floorCamera(
                      built,
                      left + ((e.clientX - rect.left) / rect.width) * span,
                      top + ((e.clientY - rect.top) / rect.height) * span,
                      current,
                      height,
                      camera,
                    ),
                    "walk",
                  );
                  setMessage("");
                } catch (error) {
                  setMessage(String(error));
                }
              }}
            >
              {visible.map((r, i) => (
                <g key={`${r.id}-${i}`}>
                  {r.patches ? (
                    <path
                      className="imported-floor-plan"
                      d={r.patches
                        .map(
                          (points) =>
                            `M${points.map((p) => `${p.x},${p.z}`).join("L")}Z`,
                        )
                        .join("")}
                    />
                  ) : (
                    <polygon
                      points={r.points.map((p) => `${p.x},${p.z}`).join(" ")}
                    />
                  )}
                  <text
                    x={r.points.reduce((s, p) => s + p.x, 0) / 4}
                    y={r.points.reduce((s, p) => s + p.z, 0) / 4}
                    fontSize={span * 0.036}
                    textAnchor="middle"
                  >
                    {r.name.slice(0, 22)}
                  </text>
                </g>
              ))}
              <g
                transform={`translate(${camera.position[0]} ${camera.position[2]}) rotate(${direction})`}
              >
                <path
                  className="plan-camera"
                  d={`M 0 ${-span * 0.052} L ${span * 0.032} ${span * 0.03} L 0 ${span * 0.013} L ${-span * 0.032} ${span * 0.03} Z`}
                />
              </g>
            </svg>
            <small>{uiText("Pulsa en una zona libre para situarte.")}</small>
          </>
        )}
        <div className="saved-view-list">
          {(doc.views ?? []).map((v, index) => (
            <div key={v.id}>
              <button disabled={disabled} onClick={() => onView(v)}>
                {v.name}
              </button>
              {onRename && (
                <input
                  aria-label={uiText("Nombre de vista {0}", [v.name])}
                  defaultValue={v.name}
                  maxLength={100}
                  onBlur={(e) => {
                    const n = e.target.value.trim();
                    if (n && n !== v.name) onRename(v.id, n);
                    else e.target.value = v.name;
                  }}
                />
              )}
              {onPublish && (
                <label title={uiText("Incluir en presentación web")}>
                  <input
                    type="checkbox"
                    aria-label={uiText("Publicar vista {0}", [v.name])}
                    checked={v.published}
                    onChange={(e) => onPublish(v.id, e.target.checked)}
                  />
                  {uiText("Web")}
                </label>
              )}
              {onRemove && (
                <button
                  aria-label={uiText("Eliminar vista {0}", [v.name])}
                  onClick={() => onRemove(v.id)}
                >
                  ×
                </button>
              )}
              {onEdit && (
                <details className="saved-view-details">
                  <summary>{uiText("Presentación")}</summary>
                  <label>
                    {uiText("Capítulo")}
                    <input
                      defaultValue={v.chapter ?? ""}
                      maxLength={100}
                      onBlur={(e) =>
                        onEdit(v.id, { chapter: e.target.value.trim() })
                      }
                    />
                  </label>
                  <label>
                    {uiText("Descripción")}
                    <textarea
                      defaultValue={v.description ?? ""}
                      maxLength={1000}
                      onBlur={(e) =>
                        onEdit(v.id, { description: e.target.value.trim() })
                      }
                    />
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={v.hotspot ?? false}
                      onChange={(e) =>
                        onEdit(v.id, { hotspot: e.target.checked })
                      }
                    />
                    {uiText("Punto navegable en la escena")}
                  </label>
                  {onOrder && (
                    <div className="row">
                      <button
                        disabled={index === 0}
                        onClick={() => onOrder(v.id, -1)}
                      >
                        {uiText("Subir")}
                      </button>
                      <button
                        disabled={index === (doc.views?.length ?? 0) - 1}
                        onClick={() => onOrder(v.id, 1)}
                      >
                        {uiText("Bajar")}
                      </button>
                    </div>
                  )}
                </details>
              )}
            </div>
          ))}
        </div>
        {onSave && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const n = name.trim();
              if (!n) return;
              onSave(n, camera, view === "product" ? "scene" : view);
              setName("");
            }}
          >
            <input
              placeholder={uiText("Nombre de la vista")}
              aria-label={uiText("Nombre de nueva vista")}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button
              disabled={
                disabled || !name.trim() || (doc.views?.length ?? 0) >= 100
              }
            >
              {uiText("Guardar vista")}
            </button>
          </form>
        )}
        {!visible.length && !doc.views?.length && (
          <p>
            {uiText(
              "No hay vistas ni suelos identificados. Asigna la función de suelo a las superficies de la escena importada para incluirlas en el mapa.",
            )}
          </p>
        )}
        {message && <p role="status">{message}</p>}
      </div>
    </div>
  );
}
