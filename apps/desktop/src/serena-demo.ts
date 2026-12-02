import { type Project } from "../../../packages/document";
import { defaultBudget } from "../../../packages/document/commercial";
import { environments } from "../../../packages/document/environment";
import { captureScenario } from "../../../packages/document/scenarios";
import { t } from "../../../packages/i18n";

/** Presentation authored for the bundled metre-scale Serena asset. */
export function prepareSerenaDemo(doc: Project) {
  const sofa = doc.nodes.find((node) => node.name === "Sofá Lino");
  if (!sofa) throw Error(t("Falta el sofá de la escena de muestra."));
  doc.name = t("Salón Serena");
  doc.camera = {
    position: [2.78, 1.56, 2.1],
    target: [-0.32, 0.82, -0.83],
    fov: 63,
  };
  doc.lighting = {
    background: "#d9d4c9",
    exposure: 0.88,
    environment: {
      ...environments.day,
      sunAzimuth: 69,
      sunElevation: 28,
      sunIntensity: 1.65,
      sunKelvin: 4700,
      ambient: 0.3,
    },
  };
  doc.lights = [
    {
      id: crypto.randomUUID(),
      name: t("Luz lateral"),
      roomId: sofa.parentId,
      kind: "area",
      position: [2.7, 2.1, -0.15],
      target: [0.2, 0.75, -1.45],
      width: 1.7,
      height: 1.4,
      kelvin: 5200,
      lumens: 430,
      enabled: true,
      shadow: false,
      range: 8,
      angle: 45,
    },
  ];
  doc.budget = {
    ...defaultBudget,
    reference: "SERENA · DEMO",
    notes: t("Precios de muestra para la tapicería del sofá."),
  };
  const floor = doc.nodes.find((node) => node.name === "Suelo");
  if (floor) {
    floor.surfaceRole = "floor";
    floor.materials["0"] = {
      surface: "oak",
      color: "#b79b77",
      roughness: 0.62,
      tileSize: 1.2,
      rotation: 90,
    };
  }
  const option = (
    project: Project,
    sku: string,
    price: number,
    color: string,
    sheenColor: string,
  ) => {
    const piece = project.nodes.find((node) => node.id === sofa.id)!;
    piece.commercial = {
      sku,
      unitPrice: price,
      manufacturer: t("Colección de muestra"),
    };
    for (const n of project.nodes.filter(
      (n) => n.parentId === piece.id && n.name.startsWith("Fabric_"),
    ))
      n.materials["0"] = {
        ...n.materials["0"],
        color,
        surface: sku === "DEMO-LINO" ? "linen" : "original",
        roughness: 0.88,
        sheenColor,
        sheenRoughness: 0.72,
      };
  };
  option(doc, "DEMO-LINO", 1450, "#c9bba3", "#bfae93");
  const velvet = structuredClone(doc);
  option(velvet, "DEMO-VERDE", 1720, "#48634e", "#a3b996");
  doc.snapshots = [
    captureScenario(doc, t("Lino natural")),
    captureScenario(velvet, t("Terciopelo verde")),
  ];
}
