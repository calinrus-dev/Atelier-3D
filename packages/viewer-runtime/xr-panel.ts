import {
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  SRGBColorSpace,
  Vector3,
  type Object3D,
} from "three";
import { t as uiText } from "../i18n";
import { descendants, type Project } from "../document";
import { furnitureSelection } from "../document/organization";
import {
  LIVE_COLORS,
  liveFinishesFor,
  liveParts,
  liveTarget,
  type LiveEditAction,
  type LivePart,
  type LiveTarget,
} from "../scene-core/live-edit";
import type { SavedView } from "./PlanNavigator";
import { headingAxes } from "./xr-view";

export interface XRSwapCandidate {
  id: string;
  label: string;
}
export interface LiveHistory {
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  /** Absent where there is no authored state to return to. */
  reset?: () => void;
}

export interface XRPanelCallbacks {
  chooseVariant?: (optionId: string, valueId: string) => void;
  liveEdit?: (action: LiveEditAction) => void;
  jumpView?: (view: SavedView) => void;
  /** Start or stop walking through the saved cameras on its own. */
  toggleTour?: () => void;
  tourActive?: () => boolean;
  getSwapCandidates?: (nodeId: string) => XRSwapCandidate[];
  /** Pick the piece up with the pointer until the next press. */
  carry?: (nodeId: string) => void;
  history?: () => LiveHistory | undefined;
  /** Live meshes, needed to name the parts of a piece. */
  map?: () => Map<string, Object3D> | undefined;
}

type PanelMode =
  "variants" | "finishes" | "colors" | "transform" | "swap" | "cameras";
interface Face {
  label: string;
  w: number;
  h: number;
  swatch?: string;
  /** Swatch above the caption instead of beside it. */
  tile?: boolean;
  align?: "left" | "center";
  selected?: boolean;
  disabled?: boolean;
  quiet?: boolean;
  /** Something the wearer must read: why an edit was refused, what is loading. */
  alert?: boolean;
}

const WIDTH = 0.76,
  GAP = 0.01,
  ROW = 0.062,
  CONTENT = 0.336,
  PIXELS = 1400;

/** Real scene geometry: selectable in an immersive session, without relying on DOM overlays. */
export class XRVariantPanel {
  readonly group = new Group();
  private buttons: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  private plate: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private faces = new Map<string, CanvasTexture>();
  private hovered: Mesh<PlaneGeometry, MeshBasicMaterial> | null = null;
  private selected: string | null = null;
  private target: LiveTarget | null = null;
  private parts: LivePart[] = [];
  private part: string | undefined;
  private mode: PanelMode = "variants";
  private optionIndex = 0;
  private page = 0;
  private callbacks: XRPanelCallbacks;
  private message = "";
  /** Where the wearer looks, so "left" in the panel is the wearer's left. */
  readonly forward = new Vector3(0, 0, -1);

  constructor(
    private doc: Project,
    callbacks: XRPanelCallbacks | ((optionId: string, valueId: string) => void),
  ) {
    this.callbacks =
      typeof callbacks === "function"
        ? { chooseVariant: callbacks }
        : callbacks;
    this.group.visible = false;
    this.group.userData.atelierRuntime = true;
    this.plate = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({
        color: "#10161c",
        transparent: true,
        opacity: 0.94,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.plate.renderOrder = 200;
    this.group.add(this.plate);
  }

  get selection() {
    return this.group.visible ? this.selected : null;
  }

  updateDocument(doc: Project) {
    this.doc = doc;
    if (
      this.selected &&
      !doc.nodes.some((n) => n.id === this.selected && n.visible)
    )
      this.selected = null;
    if (this.group.visible) this.draw();
  }

  setMessage(message: string) {
    if (message === this.message) return;
    this.message = message;
    this.refresh();
  }
  updateCallbacks(callbacks: XRPanelCallbacks) {
    this.callbacks = callbacks;
  }
  refresh() {
    if (this.group.visible) this.draw();
  }
  close() {
    this.group.visible = false;
  }

  /** Open beside the line of sight: the piece being edited stays in view. */
  open(
    id: string | null,
    eye: Vector3,
    orientation: Quaternion,
    part?: string,
  ) {
    const map = this.callbacks.map?.();
    const target = id && map ? liveTarget(this.doc, id, map) : null;
    const selected = id
      ? (target?.id ?? furnitureSelection(this.doc.nodes, id) ?? id)
      : null;
    // Pointing at another part of the same piece keeps the tab in use.
    const same = this.group.visible && selected === this.selected;
    this.selected = selected;
    this.part = part;
    if (!same) {
      this.optionIndex = 0;
      this.page = 0;
    }
    const modes = this.availableModes();
    if (!modes.length && !this.standalone()) {
      this.group.visible = false;
      return;
    }
    if (modes.length && (!same || !modes.includes(this.mode)))
      this.mode = modes[0];
    if (!same) this.place(eye, orientation, selected ? 0.7 : 0);
    this.group.visible = true;
    this.draw();
  }
  /** Within arm's reach at chest height, turned aside by some radians. */
  place(eye: Vector3, orientation: Quaternion, aside: number) {
    const ahead = new Vector3(0, 0, -1).applyQuaternion(orientation).setY(0);
    if (ahead.lengthSq() < 1e-4) ahead.set(0, 0, -1);
    ahead.normalize().applyAxisAngle(new Vector3(0, 1, 0), aside);
    this.group.position.copy(eye).addScaledVector(ahead, 1.05);
    this.group.position.y -= 0.16;
    this.group.lookAt(eye);
    this.group.updateMatrixWorld(true);
  }

  private optionsForSelected() {
    if (!this.selected) return [];
    const ids = descendants(this.doc.nodes, this.selected);
    return this.doc.options.filter(
      (o) =>
        o.published &&
        (ids.has(o.nodeId) ||
          o.values.some((v) =>
            [...(v.showNodes ?? []), ...(v.hideNodes ?? [])].some((id) =>
              ids.has(id),
            ),
          )),
    );
  }

  private availableModes(): PanelMode[] {
    const modes: PanelMode[] = [];
    const map = this.callbacks.map?.();
    this.target =
      this.selected && map ? liveTarget(this.doc, this.selected, map) : null;
    this.parts =
      this.target && map ? liveParts(this.doc, this.target.id, map) : [];
    if (this.part && !this.parts.some((p) => p.key === this.part))
      this.part = undefined;
    if (this.callbacks.chooseVariant && this.optionsForSelected().length)
      modes.push("variants");
    if (this.callbacks.liveEdit && this.target) {
      if (this.parts.length) modes.push("finishes", "colors");
      if (this.target.movable) {
        modes.push("transform");
        if (this.callbacks.getSwapCandidates?.(this.target.id).length)
          modes.push("swap");
      }
    }
    if (this.callbacks.jumpView && this.views().length) modes.push("cameras");
    return modes;
  }
  /** Without a selection the panel still explains the controls and undoes. */
  private standalone() {
    return !this.selected && !!this.callbacks.liveEdit;
  }
  private views() {
    return (this.doc.views ?? []).filter((v) => v.mode !== "plan");
  }

  private face(spec: Face) {
    const key = JSON.stringify(spec);
    const cached = this.faces.get(key);
    if (cached) {
      this.faces.delete(key);
      this.faces.set(key, cached);
      return cached;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(spec.w * PIXELS);
    canvas.height = Math.round(spec.h * PIXELS);
    const { width, height } = canvas;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = spec.selected
      ? "#2f5b78"
      : spec.quiet
        ? "#10161c"
        : "#232e38";
    ctx.fillRect(0, 0, width, height);
    if (!spec.quiet || spec.selected) {
      ctx.strokeStyle = spec.selected ? "#a5d4f7" : "#46535f";
      ctx.lineWidth = spec.selected ? 6 : 3;
      ctx.strokeRect(2, 2, width - 4, height - 4);
    }
    const block = spec.tile && spec.label ? height * 0.6 : height;
    if (spec.swatch) {
      ctx.fillStyle = spec.swatch;
      if (spec.tile) ctx.fillRect(9, 9, width - 18, block - 12);
      else ctx.fillRect(14, 16, height - 32, height - 32);
    }
    ctx.fillStyle = spec.alert
      ? "#ffc9a8"
      : spec.disabled
        ? "#6d7a86"
        : "#f0f4f7";
    ctx.textBaseline = "middle";
    const center = spec.tile || spec.align !== "left";
    ctx.textAlign = center ? "center" : "left";
    const inset = spec.swatch && !spec.tile ? height : 18,
      room = width - (center ? 16 : inset + 14);
    let size = spec.tile ? 26 : 33;
    do
      ctx.font = `${spec.selected ? 600 : 400} ${size}px AtelierLanguage, system-ui, sans-serif`;
    while (ctx.measureText(spec.label).width > room && --size > 18);
    ctx.fillText(
      spec.label,
      center ? width / 2 : inset,
      spec.tile ? block + (height - block) / 2 : height / 2,
      room,
    );
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    this.faces.set(key, texture);
    return texture;
  }

  private button(spec: Face, x: number, y: number, action?: () => void) {
    const mesh = new Mesh(
      new PlaneGeometry(spec.w, spec.h),
      new MeshBasicMaterial({
        map: this.face(spec),
        toneMapped: false,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      }),
    );
    mesh.position.set(-WIDTH / 2 + x + spec.w / 2, -y - spec.h / 2, 0.004);
    mesh.renderOrder = 201;
    mesh.name = spec.label;
    if (action && !spec.disabled) mesh.userData.action = action;
    this.group.add(mesh);
    this.buttons.push(mesh);
  }
  /** Equal cells across the panel width. */
  private grid(
    cells: (Omit<Face, "w" | "h"> & { action?: () => void })[],
    columns: number,
    y: number,
    h: number,
  ) {
    const w = (WIDTH - GAP * (columns - 1)) / columns;
    cells.forEach(({ action, ...spec }, i) =>
      this.button(
        { ...spec, w, h },
        (i % columns) * (w + GAP),
        y + Math.floor(i / columns) * (h + GAP),
        action,
      ),
    );
  }
  private paged<T>(
    items: readonly T[],
    size: number,
    y: number,
    draw: (visible: readonly T[], y: number) => void,
  ) {
    const pages = Math.max(1, Math.ceil(items.length / size));
    this.page = Math.min(this.page, pages - 1);
    draw(items.slice(this.page * size, (this.page + 1) * size), y);
    if (pages > 1)
      this.grid(
        [
          {
            label: uiText("Página {0} de {1} · Siguiente ›", [
              this.page + 1,
              pages,
            ]),
            action: () => {
              this.page = (this.page + 1) % pages;
              this.draw();
            },
          },
        ],
        1,
        y + CONTENT - ROW + GAP / 2,
        ROW,
      );
  }

  private clear() {
    for (const b of this.buttons) {
      b.geometry.dispose();
      b.material.dispose();
      b.removeFromParent();
    }
    this.buttons = [];
    this.hovered = null;
    // Keep recent labels: paging and undoing should not upload textures again.
    while (this.faces.size > 160) {
      const [key, texture] = this.faces.entries().next().value!;
      texture.dispose();
      this.faces.delete(key);
    }
  }

  private modeLabel(mode: PanelMode): string {
    switch (mode) {
      case "variants":
        return uiText("Variantes");
      case "finishes":
        return uiText("Acabados");
      case "colors":
        return uiText("Color");
      case "transform":
        return uiText("Mover");
      case "swap":
        return uiText("Cambiar");
      case "cameras":
        return uiText("Cámaras");
    }
  }

  private draw() {
    this.clear();
    const modes = this.availableModes();
    if (!modes.length && !this.standalone()) {
      this.group.visible = false;
      return;
    }
    if (modes.length && !modes.includes(this.mode)) {
      this.mode = modes[0];
      this.page = 0;
    }
    const history = this.callbacks.history?.();
    const name =
      this.doc.nodes.find((n) => n.id === this.selected)?.name ??
      (this.callbacks.liveEdit
        ? uiText("Gatillo: editar · Agarre: mover · A: menú · B: deshacer")
        : uiText("Escena"));
    let y = 0;
    const dressing = this.mode === "finishes" || this.mode === "colors";
    const active = this.parts.find((p) => p.key === this.part);
    const titleWidth =
      dressing && this.parts.length > 1 ? (WIDTH - GAP) / 2 : WIDTH;
    this.button(
      { label: name, w: titleWidth, h: ROW, align: "left", quiet: true },
      0,
      y,
    );
    if (titleWidth < WIDTH)
      this.button(
        {
          label: `${active?.label ?? uiText("Toda la pieza")} ›`,
          w: titleWidth,
          h: ROW,
        },
        titleWidth + GAP,
        y,
        () => {
          const keys = [...this.parts.map((p) => p.key), undefined];
          this.part = keys[(keys.indexOf(this.part) + 1) % keys.length];
          this.draw();
        },
      );
    y += ROW + GAP;
    if (modes.length) {
      this.grid(
        modes.map((mode) => ({
          label: this.modeLabel(mode),
          selected: mode === this.mode,
          action: () => {
            this.mode = mode;
            this.page = 0;
            this.draw();
          },
        })),
        Math.max(3, modes.length),
        y,
        ROW,
      );
      y += ROW + GAP;
      this.content(y);
      y += CONTENT + GAP;
    }
    if (this.message) {
      this.button(
        { label: this.message, w: WIDTH, h: ROW, quiet: true, alert: true },
        0,
        y,
      );
      y += ROW + GAP;
    }
    this.grid(
      [
        ...(history
          ? [
              {
                label: uiText("Deshacer"),
                disabled: !history.canUndo,
                action: history.undo,
              },
              {
                label: uiText("Rehacer"),
                disabled: !history.canRedo,
                action: history.redo,
              },
            ]
          : []),
        ...(history?.reset
          ? [
              {
                label: uiText("Restablecer"),
                disabled: !history.canUndo,
                action: history.reset,
              },
            ]
          : []),
        { label: uiText("Cerrar"), action: () => this.close() },
      ],
      history ? (history.reset ? 4 : 3) : 1,
      y,
      ROW,
    );
    y += ROW;
    this.plate.scale.set(WIDTH + 0.04, y + 0.04, 1);
    this.plate.position.y = -y / 2;
    // Centre the panel on its anchor whatever it contains.
    for (const child of this.group.children) child.position.y += y / 2;
    this.group.updateMatrixWorld(true);
  }

  private content(y: number) {
    const edit = (action: LiveEditAction) => this.callbacks.liveEdit?.(action);
    const id = this.target?.id ?? this.selected ?? "";
    const row = (CONTENT - GAP * 4) / 5;
    if (this.mode === "variants") {
      const options = this.optionsForSelected();
      this.optionIndex %= options.length;
      const option = options[this.optionIndex];
      let top = y;
      if (options.length > 1) {
        this.grid(
          [
            {
              label: `${option.label} · ${this.optionIndex + 1}/${options.length} ›`,
              action: () => {
                this.optionIndex = (this.optionIndex + 1) % options.length;
                this.page = 0;
                this.draw();
              },
            },
          ],
          1,
          top,
          row,
        );
        top += row + GAP;
      }
      this.paged(option.values, options.length > 1 ? 6 : 8, y, (values) =>
        this.grid(
          values.map((v) => ({
            label: v.label,
            swatch: v.color,
            align: "left" as const,
            selected:
              (this.doc.selections[option.id] ?? option.initial) === v.id,
            action: () => this.callbacks.chooseVariant?.(option.id, v.id),
          })),
          2,
          top,
          row,
        ),
      );
    } else if (this.mode === "finishes") {
      this.paged(
        liveFinishesFor(this.target?.kind ?? "furniture"),
        8,
        y,
        (finishes, top) =>
          this.grid(
            finishes.map((f) => ({
              label: uiText(f.label),
              swatch: f.swatch,
              tile: true,
              action: () =>
                edit({
                  kind: "finish",
                  nodeId: id,
                  finishId: f.id,
                  ...(this.part ? { part: this.part } : {}),
                }),
            })),
            4,
            top,
            (CONTENT - ROW - GAP * 2) / 2,
          ),
      );
    } else if (this.mode === "colors") {
      this.grid(
        LIVE_COLORS.map((color) => ({
          label: "",
          swatch: color,
          tile: true,
          action: () =>
            edit({
              kind: "color",
              nodeId: id,
              color,
              ...(this.part ? { part: this.part } : {}),
            }),
        })),
        7,
        y,
        (CONTENT - ROW - GAP * 3) / 3,
      );
      this.grid(
        [
          {
            label: uiText("Volver al acabado original"),
            action: () =>
              edit({
                kind: "restore",
                nodeId: id,
                ...(this.part ? { part: this.part } : {}),
              }),
          },
        ],
        1,
        y + CONTENT - ROW,
        ROW,
      );
    } else if (this.mode === "transform") {
      const nudge = (ahead: number, right: number) => () => {
        const room = this.doc.nodes.find((n) => n.id === id)?.parentId;
        const axes = headingAxes(
          this.forward,
          room ? this.callbacks.map?.()?.get(room) : undefined,
        );
        const delta = axes.ahead
          .clone()
          .multiplyScalar(ahead)
          .addScaledVector(axes.right, right);
        edit({ kind: "nudge", nodeId: id, dx: delta.x, dz: delta.z });
      };
      const turn = (deltaDegrees: number) => () =>
        edit({ kind: "rotate", nodeId: id, deltaDegrees });
      const third = (CONTENT - GAP * 3) / 4;
      this.grid(
        [
          { label: "↺ 45°", action: turn(45) },
          { label: "↑ " + uiText("Más lejos"), action: nudge(0.1, 0) },
          { label: "↻ 45°", action: turn(-45) },
          { label: "← " + uiText("Izquierda"), action: nudge(0, -0.1) },
          { label: "↓ " + uiText("Hacia mí"), action: nudge(-0.1, 0) },
          { label: uiText("Derecha") + " →", action: nudge(0, 0.1) },
          { label: "↺ 15°", action: turn(15) },
          {
            label: uiText("Ocultar pieza"),
            action: () => edit({ kind: "hide", nodeId: id }),
          },
          { label: "↻ 15°", action: turn(-15) },
        ],
        3,
        y,
        third,
      );
      if (this.callbacks.carry)
        this.grid(
          [
            {
              label: uiText("Coger y colocar con el mando"),
              action: () => {
                const carry = this.callbacks.carry;
                this.close();
                carry?.(id);
              },
            },
          ],
          1,
          y + (third + GAP) * 3,
          third,
        );
    } else if (this.mode === "swap") {
      this.paged(
        this.callbacks.getSwapCandidates?.(id) ?? [],
        8,
        y,
        (candidates, top) =>
          this.grid(
            candidates.map((c) => ({
              label: c.label,
              align: "left" as const,
              action: () =>
                edit({ kind: "swap", nodeId: id, replacementId: c.id }),
            })),
            2,
            top,
            row,
          ),
      );
    } else {
      const views = this.views(),
        tour = views.length > 1 && this.callbacks.toggleTour;
      this.paged(views, 6, y, (visible, top) =>
        this.grid(
          visible.map((view) => ({
            label: view.name,
            align: "left" as const,
            action: () => this.callbacks.jumpView?.(view),
          })),
          2,
          top,
          row,
        ),
      );
      if (tour)
        this.grid(
          [
            {
              label: this.callbacks.tourActive?.()
                ? uiText("Detener recorrido guiado")
                : "▶ " + uiText("Recorrido guiado"),
              selected: this.callbacks.tourActive?.(),
              action: tour,
            },
          ],
          1,
          y + (row + GAP) * 3,
          row,
        );
    }
  }

  hit(ray: Raycaster) {
    return this.group.visible
      ? ray.intersectObjects<Object3D>([...this.buttons, this.plate], false)[0]
      : undefined;
  }
  /** Highlight what a press would do. Returns true when the target changed. */
  hover(object: Object3D | null) {
    const next =
      this.buttons.find((b) => b === object && b.userData.action) ?? null;
    if (next === this.hovered) return false;
    if (this.hovered) {
      this.hovered.scale.setScalar(1);
      this.hovered.material.color.setScalar(1);
    }
    this.hovered = next;
    if (next) {
      next.scale.setScalar(1.035);
      next.material.color.setScalar(1.45);
    }
    return !!next;
  }

  activate(object: Object3D) {
    const action = object.userData.action;
    if (typeof action === "function") action();
  }

  dispose() {
    this.clear();
    this.faces.forEach((t) => t.dispose());
    this.faces.clear();
    this.plate.geometry.dispose();
    this.plate.material.dispose();
    this.group.removeFromParent();
  }
}
