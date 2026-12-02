import { t as uiText } from "../i18n";
import {
  Group,
  Mesh,
  BufferGeometry,
  BufferAttribute,
  MeshStandardMaterial,
  Color,
} from "three";
import { exportGLB, disposeSource } from "./index";
import type { IfcElement } from "./ifc.worker";
export async function convertIFC(
  bytes: ArrayBuffer,
  name: string,
  progress?: (percent: number) => void,
): Promise<ArrayBuffer> {
  const worker = new Worker(new URL("./ifc.worker.ts", import.meta.url), {
    type: "module",
  });
  const elements = await new Promise<IfcElement[]>((resolve, reject) => {
    const timeout = setTimeout(() => {
      worker.terminate();
      reject(
        Error(
          uiText("El IFC excedió el tiempo de importación de cinco minutos"),
        ),
      );
    }, 300000);
    const finish = () => {
      clearTimeout(timeout);
      worker.terminate();
    };
    worker.onmessage = (e) => {
      if (e.data.error) {
        finish();
        reject(Error(e.data.error));
      } else if (e.data.elements) {
        finish();
        resolve(e.data.elements);
      } else progress?.(e.data.progress);
    };
    worker.onerror = (e) => {
      finish();
      reject(Error(e.message || uiText("No se pudo cargar el lector IFC")));
    };
    worker.postMessage(bytes, [bytes]);
  });
  const root = new Group();
  root.name = name.replace(/\.ifc$/i, "");
  try {
    for (const element of elements) {
      const group = new Group();
      group.name = element.name;
      if (
        typeof element.globalId === "string" &&
        /^[0-3][0-9A-Za-z_$]{21}$/.test(element.globalId)
      )
        group.userData.GlobalId = element.globalId;
      group.userData.sourceInfo = {
        format: "ifc",
        expressId: element.id,
        type: element.type,
      };
      root.add(group);
      for (const p of element.parts) {
        const geometry = new BufferGeometry();
        geometry.setAttribute("position", new BufferAttribute(p.positions, 3));
        geometry.setAttribute("normal", new BufferAttribute(p.normals, 3));
        geometry.setIndex(new BufferAttribute(p.indices, 1));
        const material = new MeshStandardMaterial({
          color: new Color(p.color[0], p.color[1], p.color[2]),
          opacity: p.color[3],
          transparent: p.color[3] < 1,
          roughness: 0.7,
        });
        const mesh = new Mesh(geometry, material);
        mesh.name = element.name;
        mesh.matrix.fromArray(p.matrix);
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
      }
    }
    root.updateMatrixWorld(true);
    return await exportGLB(root);
  } finally {
    disposeSource(root);
  }
}
