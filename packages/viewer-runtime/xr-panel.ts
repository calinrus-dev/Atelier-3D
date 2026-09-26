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

/** Real scene geometry: selectable in an immersive session, without relying on DOM overlays. */
export class XRVariantPanel {
  readonly group = new Group();
  private buttons: Mesh[] = [];
  private selected: string | null = null;
  private optionIndex = 0;
  private page = 0;
  constructor(
    private doc: Project,
    private choose: (optionId: string, valueId: string) => void,
  ) {
    this.group.visible = false;
    this.group.userData.atelierRuntime = true;
  }
  updateDocument(doc: Project) {
    this.doc = doc;
    if (this.group.visible) this.draw();
  }
  open(id: string, eye: Vector3, orientation: Quaternion) {
    this.selected = furnitureSelection(this.doc.nodes, id) ?? id;
    this.optionIndex = 0;
    this.page = 0;
    this.group.position
      .copy(eye)
      .add(new Vector3(0, -0.1, -1.1).applyQuaternion(orientation));
    this.group.lookAt(eye);
    this.group.visible = true;
    this.draw();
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
  private draw() {
    this.clear();
    if (!this.selected) {
      this.group.visible = false;
      return;
    }
    const ids = descendants(this.doc.nodes, this.selected),
      options = this.doc.options.filter(
        (o) =>
          o.published &&
          (ids.has(o.nodeId) ||
            o.values.some((v) =>
              [...(v.showNodes ?? []), ...(v.hideNodes ?? [])].some((id) =>
                ids.has(id),
              ),
            )),
      );
    if (!options.length) {
      this.group.visible = false;
      return;
    }
    this.optionIndex %= options.length;
    const option = options[this.optionIndex],
      pages = Math.ceil(option.values.length / 6);
    this.page = Math.min(this.page, pages - 1);
    this.button(
      option.label +
        (options.length > 1
          ? ` · ${this.optionIndex + 1}/${options.length} ›`
          : ""),
      0.22,
      () => {
        this.optionIndex = (this.optionIndex + 1) % options.length;
        this.page = 0;
        this.draw();
      },
    );
    option.values
      .slice(this.page * 6, this.page * 6 + 6)
      .forEach((v, i) =>
        this.button(
          v.label,
          0.12 - i * 0.088,
          () => this.choose(option.id, v.id),
          v.color,
          (this.doc.selections[option.id] ?? option.initial) === v.id,
        ),
      );
    const footerY =
      0.12 - Math.min(6, option.values.length - this.page * 6) * 0.088;
    if (pages > 1)
      this.button(
        `Página ${this.page + 1}/${pages} · Siguiente ›`,
        footerY,
        () => {
          this.page = (this.page + 1) % pages;
          this.draw();
        },
      );
    this.button("Cerrar", pages > 1 ? footerY - 0.088 : footerY, () => {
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
