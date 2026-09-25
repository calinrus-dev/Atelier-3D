import { mkdir, writeFile } from "node:fs/promises";
import { demoRoom } from "../packages/scene-core/demo/room";
import { exportGLB } from "../packages/scene-core/index";
// Node-only build helper. No Node runtime is shipped to the user.
class FileReaderShim {
  result: ArrayBuffer | string | null = null;
  onloadend: (() => void) | null = null;
  async readAsArrayBuffer(blob: Blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend?.();
  }
  async readAsDataURL(blob: Blob) {
    this.result = `data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString("base64")}`;
    this.onloadend?.();
  }
}
Object.defineProperty(globalThis, "FileReader", { value: FileReaderShim });
const bytes = await exportGLB(demoRoom());
await mkdir("public/demo", { recursive: true });
await mkdir("examples", { recursive: true });
await writeFile("public/demo/salon.glb", new Uint8Array(bytes));
await writeFile("examples/salon.glb", new Uint8Array(bytes));
console.log(`GLB demo: ${bytes.byteLength} bytes`);
