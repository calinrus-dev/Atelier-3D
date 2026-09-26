import { t as uiText } from "../i18n";
import {
  ACESFilmicToneMapping,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  RingGeometry,
  Scene,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { disposeSource } from "../scene-core";

/** A real hit-test session; exported geometry is already in metres and never resized to fit. */
export async function enterObjectAR(url: string) {
  if (!isSecureContext || !navigator.xr)
    throw Error(
      uiText("Abre esta publicación con HTTPS en un navegador que admita AR."),
    );
  const overlay = document.createElement("div");
  overlay.className = "ar-session";
  const status = document.createElement("p");
  status.textContent = "Buscando una superficie. Mueve el teléfono lentamente.";
  const reset = document.createElement("button");
  reset.textContent = "Volver a colocar";
  const close = document.createElement("button");
  close.textContent = "Salir";
  overlay.append(status, reset, close);
  document.body.append(overlay);
  let renderer: WebGLRenderer | undefined,
    object: Group | undefined,
    hitSource: XRHitTestSource | undefined,
    ended = false;
  const scene = new Scene(),
    camera = new PerspectiveCamera();
  const geometry = new RingGeometry(0.12, 0.15, 32).rotateX(-Math.PI / 2),
    material = new MeshBasicMaterial({ color: "#7debaf" });
  const reticle = new Mesh(geometry, material);
  reticle.matrixAutoUpdate = false;
  reticle.visible = false;
  scene.add(reticle, new HemisphereLight(0xffffff, 0x778899, 2.2));
  let session: XRSession | undefined;
  const cleanup = () => {
    if (ended) return;
    ended = true;
    hitSource?.cancel();
    renderer?.setAnimationLoop(null);
    if (object) disposeSource(object);
    geometry.dispose();
    material.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
    overlay.remove();
  };
  try {
    session = await navigator.xr.requestSession("immersive-ar", {
      requiredFeatures: ["hit-test"],
      optionalFeatures: ["dom-overlay", "local-floor"],
      domOverlay: { root: overlay },
    });
    session.addEventListener("end", cleanup, { once: true });
    close.onclick = () => {
      void session?.end();
    };
    renderer = new WebGLRenderer({ alpha: true, antialias: true });
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType("local");
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.setSize(innerWidth, innerHeight);
    overlay.prepend(renderer.domElement);
    await renderer.xr.setSession(session);
    const viewer = await session.requestReferenceSpace("viewer");
    hitSource = await session.requestHitTestSource?.({ space: viewer });
    if (!hitSource)
      throw Error(
        uiText("Este dispositivo no ofrece detección de superficies."),
      );
    const loaded = await new GLTFLoader().loadAsync(url);
    if (ended) {
      disposeSource(loaded.scene);
      return;
    }
    object = loaded.scene;
    object.visible = false;
    scene.add(object);
    let placed = false;
    reset.onclick = () => {
      placed = false;
      object!.visible = false;
      status.textContent = "Busca otra superficie y toca para colocar.";
    };
    overlay.addEventListener("beforexrselect", (e) => {
      if ((e.target as HTMLElement)?.closest("button")) e.preventDefault();
    });
    session.addEventListener("select", () => {
      if (!reticle.visible || !object || placed) return;
      object.matrix.copy(reticle.matrix);
      object.matrixAutoUpdate = false;
      object.visible = true;
      placed = true;
      status.textContent = "Pieza colocada a escala real.";
    });
    renderer.setAnimationLoop((_, frame) => {
      if (!frame || ended) return;
      const reference = renderer!.xr.getReferenceSpace();
      const hit = hitSource && frame.getHitTestResults(hitSource)[0];
      const pose = hit && reference ? hit.getPose(reference) : undefined;
      reticle.visible = !!pose && !placed;
      if (pose) {
        reticle.matrix.fromArray(pose.transform.matrix);
        if (!placed)
          status.textContent = "Toca para colocar la pieza a escala real.";
      }
      renderer!.render(scene, camera);
    });
  } catch (error) {
    await session?.end().catch(() => {});
    cleanup();
    throw error;
  }
}
