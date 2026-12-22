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
} from "three";
import { descendants, type Project } from "../document";
import { furnitureSelection } from "../document/organization";
import {
  LIVE_FINISHES,
  editableFurnitureId,
  type LiveEditAction,
} from "../scene-core/live-edit";
import type { SavedView } from "./PlanNavigator";

export interface XRSwapCandidate {
  id: string;
  label: string;
}

export interface XRPanelCallbacks {
  chooseVariant?: (optionId: string, valueId: string) => void;
  liveEdit?: (action: LiveEditAction) => void;
  jumpView?: (view: SavedView) => void;
  getSwapCandidates?: (nodeId: string) => XRSwapCandidate[];
}

type PanelMode = "variants" | "transform" | "finishes" | "swap" | "cameras";

/** Real scene geometry: selectable in an immersive session, without relying on DOM overlays. */
export class XRVariantPanel {
  readonly group = new Group();
  private buttons: Mesh[] = [];
  private selected: string | null = null;
  private mode: PanelMode = "variants";
  private optionIndex = 0;
  private page = 0;
  private callbacks: XRPanelCallbacks;

  constructor(
    private doc: Project,
    callbacks:
      | XRPanelCallbacks
      | ((optionId: string, valueId: string) => void),
  ) {
    this.callbacks =
      typeof callbacks === "function"
        ? { chooseVariant: callbacks }
        : callbacks;
    this.group.visible = false;
    this.group.userData.atelierRuntime = true;
  }

  updateDocument(doc: Project) {
    this.doc = doc;
    if (this.group.visible) this.draw();
  }

  updateCallbacks(callbacks: XRPanelCallbacks) {
    this.callbacks = callbacks;
  }

  open(id: string, eye: Vector3, orientation: Quaternion) {
    this.selected = furnitureSelection(this.doc.nodes, id) ?? id;
    this.optionIndex = 0;
    this.page = 0;
    const modes = this.availableModes();
    if (!modes.length) {
      this.group.visible = false;
      return;
    }
    this.mode = modes[0];
    this.group.position
      .copy(eye)
      .add(new Vector3(0, -0.08, -1.1).applyQuaternion(orientation));
    this.group.lookAt(eye);
    this.group.visible = true;
    this.draw();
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
    if (this.callbacks.chooseVariant && this.optionsForSelected().length)
      modes.push("variants");
    const editableId = this.selected
      ? editableFurnitureId(this.doc, this.selected)
      : null;
    if (this.callbacks.liveEdit && editableId) {
      modes.push("transform");
      modes.push("finishes");
      if (this.callbacks.getSwapCandidates?.(editableId).length)
        modes.push("swap");
    }
    if (this.callbacks.jumpView && (this.doc.views?.length ?? 0) > 0)
      modes.push("cameras");
    return modes;
  }

  private clear() {
    for (const b of this.buttons) {
      b.geometry.dispose();
      const m = b.material as MeshBasicMaterial;
      m.map?.dispose();
      m.dispose();
    }
    this.buttons = [];
    this.group.clear();
  }

  private button(
    label: string,
    y: number,
    action: () => void,
    color?: string,
    selected = false,
  ) {
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = 100;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = selected ? "#34576f" : "#202a34";
    ctx.fillRect(0, 0, 768, 100);
    ctx.strokeStyle = selected ? "#9ec9ed" : "#53606b";
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 764, 96);
    ctx.fillStyle = "#f0f4f7";
    ctx.font = "30px system-ui";
    ctx.textBaseline = "middle";
    if (color) {
      ctx.fillStyle = color;
      ctx.fillRect(18, 22, 54, 54);
      ctx.strokeStyle = "#bbc5ce";
      ctx.strokeRect(18, 22, 54, 54);
      ctx.fillStyle = "#f0f4f7";
    }
    ctx.fillText(label, color ? 90 : 24, 50, color ? 640 : 714);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    const mesh = new Mesh(
      new PlaneGeometry(0.62, 0.08),
      new MeshBasicMaterial({ map: texture, toneMapped: false }),
    );
    mesh.position.y = y;
    mesh.userData.action = action;
    this.group.add(mesh);
    this.buttons.push(mesh);
  }

  private modeLabel(mode: PanelMode): string {
    switch (mode) {
      case "variants":
        return "Variantes";
      case "transform":
        return "Girar / Mover";
      case "finishes":
        return "Acabados";
      case "swap":
        return "Cambiar pieza";
      case "cameras":
        return "Cámaras";
    }
  }

  private draw() {
    this.clear();
    const modes = this.availableModes();
    if (!modes.length) {
      this.group.visible = false;
      return;
    }
    if (!modes.includes(this.mode)) {
      this.mode = modes[0];
      this.page = 0;
    }

    const nodeName =
      this.doc.nodes.find((n) => n.id === this.selected)?.name ?? "Escena";
    let y = 0.28;
    if (modes.length > 1) {
      const idx = modes.indexOf(this.mode);
      this.button(
        `${nodeName} · ${this.modeLabel(this.mode)} (${idx + 1}/${modes.length}) ›`,
        y,
        () => {
          this.mode = modes[(idx + 1) % modes.length];
          this.page = 0;
          this.draw();
        },
        undefined,
        true,
      );
      y -= 0.092;
    }

    if (this.mode === "variants") {
      const options = this.optionsForSelected();
      this.optionIndex %= options.length;
      const option = options[this.optionIndex];
      const pages = Math.ceil(option.values.length / 5);
      this.page = Math.min(this.page, pages - 1);
      this.button(
        option.label +
          (options.length > 1
            ? ` · ${this.optionIndex + 1}/${options.length} ›`
            : ""),
        y,
        () => {
          this.optionIndex = (this.optionIndex + 1) % options.length;
          this.page = 0;
          this.draw();
        },
      );
      y -= 0.088;
      for (const v of option.values.slice(this.page * 5, this.page * 5 + 5)) {
        this.button(
          v.label,
          y,
          () => this.callbacks.chooseVariant?.(option.id, v.id),
          v.color,
          (this.doc.selections[option.id] ?? option.initial) === v.id,
        );
        y -= 0.088;
      }
      if (pages > 1) {
        this.button(`Página ${this.page + 1}/${pages} · Siguiente ›`, y, () => {
          this.page = (this.page + 1) % pages;
          this.draw();
        });
        y -= 0.088;
      }
    } else if (this.mode === "transform" && this.selected) {
      const id = this.selected;
      const actions: [string, LiveEditAction][] = [
        ["Girar -45°", { kind: "rotate", nodeId: id, deltaDegrees: -45 }],
        ["Girar -15°", { kind: "rotate", nodeId: id, deltaDegrees: -15 }],
        ["Girar +15°", { kind: "rotate", nodeId: id, deltaDegrees: 15 }],
        ["Girar +45°", { kind: "rotate", nodeId: id, deltaDegrees: 45 }],
        ["Mover +X (25 cm)", { kind: "nudge", nodeId: id, dx: 0.25, dz: 0 }],
        ["Mover -X (25 cm)", { kind: "nudge", nodeId: id, dx: -0.25, dz: 0 }],
      ];
      for (const [label, action] of actions) {
        this.button(label, y, () => this.callbacks.liveEdit?.(action));
        y -= 0.088;
      }
    } else if (this.mode === "finishes" && this.selected) {
      const id = this.selected;
      const pages = Math.ceil(LIVE_FINISHES.length / 5);
      this.page = Math.min(this.page, pages - 1);
      for (const f of LIVE_FINISHES.slice(this.page * 5, this.page * 5 + 5)) {
        this.button(
          f.label,
          y,
          () =>
            this.callbacks.liveEdit?.({
              kind: "finish",
              nodeId: id,
              finishId: f.id,
            }),
          f.swatch,
        );
        y -= 0.088;
      }
      if (pages > 1) {
        this.button(`Página ${this.page + 1}/${pages} · Siguiente ›`, y, () => {
          this.page = (this.page + 1) % pages;
          this.draw();
        });
        y -= 0.088;
      }
    } else if (this.mode === "swap" && this.selected) {
      const id = this.selected;
      const candidates = this.callbacks.getSwapCandidates?.(id) ?? [];
      const pages = Math.max(1, Math.ceil(candidates.length / 5));
      this.page = Math.min(this.page, pages - 1);
      for (const c of candidates.slice(this.page * 5, this.page * 5 + 5)) {
        this.button(c.label, y, () =>
          this.callbacks.liveEdit?.({
            kind: "swap",
            nodeId: id,
            replacementId: c.id,
          }),
        );
        y -= 0.088;
      }
      if (pages > 1) {
        this.button(`Página ${this.page + 1}/${pages} · Siguiente ›`, y, () => {
          this.page = (this.page + 1) % pages;
          this.draw();
        });
        y -= 0.088;
      }
    } else if (this.mode === "cameras") {
      const views = this.doc.views ?? [];
      const pages = Math.max(1, Math.ceil(views.length / 5));
      this.page = Math.min(this.page, pages - 1);
      for (const view of views.slice(this.page * 5, this.page * 5 + 5)) {
        this.button(view.name, y, () => {
          this.callbacks.jumpView?.(view);
          this.group.visible = false;
        });
        y -= 0.088;
      }
      if (pages > 1) {
        this.button(`Página ${this.page + 1}/${pages} · Siguiente ›`, y, () => {
          this.page = (this.page + 1) % pages;
          this.draw();
        });
        y -= 0.088;
      }
    }

    this.button("Cerrar", y, () => {
      this.group.visible = false;
    });
    this.group.updateMatrixWorld(true);
  }

  hit(ray: Raycaster) {
    return this.group.visible
      ? ray.intersectObjects(this.buttons, false)[0]
      : undefined;
  }

  activate(mesh: Mesh) {
    const action = mesh.userData.action;
    if (typeof action === "function") action();
  }

  dispose() {
    this.clear();
    this.group.removeFromParent();
  }
}
