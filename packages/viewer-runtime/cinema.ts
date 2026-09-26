import { t as uiText } from "../i18n";
import { stableCutawayMask } from "../scene-core/architecture";
import { FilmState } from "./film-state";
import { Box3, Vector3, type Object3D } from "three";
import type { CameraState, Project } from "../document";
import { filmDuration, type Shot } from "../document/film";
import { type buildScene } from "../scene-core";
import { fitCamera, ImageRenderer } from "./render";
import { tourCamera, validateTour } from "./tour";
export type FilmScene = Awaited<ReturnType<typeof buildScene>>;
export interface CompiledShot {
  shot: Shot;
  object: Object3D;
  start: number;
  end: number;
  camera: (t: number) => CameraState;
}
const smooth = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};
export function shotCamera(
  shot: Shot,
  object: Object3D,
  aspect: number,
  t: number,
): CameraState {
  if (shot.preset === "path" && shot.path) return tourCamera(shot.path, t);
  if (shot.preset === "saved" && shot.camera)
    return structuredClone(shot.camera);
  const box = new Box3().setFromObject(object),
    size = box.getSize(new Vector3()),
    center = box.getCenter(new Vector3()),
    floor = object.userData.roomConfig
      ? object.getWorldPosition(new Vector3()).y
      : box.min.y;
  if (box.isEmpty()) return fitCamera(object, aspect);
  if (object.userData.roomConfig)
    center.y = floor + Math.min(1.25, size.y * 0.45);
  const base = fitCamera(object, aspect),
    offset = new Vector3(...base.position).sub(new Vector3(...base.target));
  const progress = smooth(t),
    radius = Math.hypot(offset.x, offset.z) * shot.distance,
    angle = (shot.angle * Math.PI) / 180;
  let yaw = angle,
    r = radius,
    y = floor + shot.height;
  if (shot.preset === "orbit-left") yaw += ((-0.5 + progress) * Math.PI) / 3;
  if (shot.preset === "orbit-right") yaw -= ((progress - 0.5) * Math.PI) / 3;
  if (shot.preset === "orbit-half") yaw += (progress - 0.5) * Math.PI;
  if (shot.preset === "orbit-full") yaw += t * Math.PI * 2;
  if (shot.preset === "push-in") r *= 1.18 - progress * 0.36;
  if (shot.preset === "pull-out") r *= 0.82 + progress * 0.36;
  if (shot.preset === "detail") r *= 0.48;
  if (shot.preset === "rise")
    y = floor + shot.height * (0.48 + 0.52 * progress);
  if (shot.preset === "descend")
    y = floor + shot.height * (1 - 0.52 * progress);
  const position = new Vector3(
    center.x + Math.sin(yaw) * r,
    y,
    center.z + Math.cos(yaw) * r,
  );
  if (shot.preset === "slide-left" || shot.preset === "slide-right")
    position.addScaledVector(
      new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)),
      (progress - 0.5) *
        radius *
        0.55 *
        (shot.preset === "slide-left" ? -1 : 1),
    );
  if (shot.preset === "top") {
    position.set(
      center.x,
      floor + Math.max(shot.height, size.length() * 1.25),
      center.z + 0.001,
    );
  }
  if (shot.preset === "walk") {
    position.set(
      center.x + Math.sin(angle) * size.x * 0.2,
      floor + shot.height,
      box.max.z -
        Math.min(0.65, size.z * 0.2) -
        progress * Math.max(0.1, size.z * 0.5),
    );
    center
      .copy(position)
      .add(
        new Vector3(-Math.sin(angle), 0, -Math.cos(angle)).multiplyScalar(2),
      );
  }
  return { position: position.toArray(), target: center.toArray(), fov: 38 };
}
export function compileFilm(
  shots: readonly Shot[],
  built: FilmScene,
  aspect: number,
) {
  if (!shots.some((s) => s.enabled))
    throw Error(uiText("Activa al menos un plano."));
  let time = 0;
  return shots
    .filter((s) => s.enabled)
    .map((shot) => {
      const object = shot.targetId ? built.map.get(shot.targetId) : built.group;
      if (!object)
        throw Error(
          uiText("El plano «{0}» necesita una estancia o pieza disponible.", [
            shot.name,
          ]),
        );
      if (
        !shots.some((s) => s.events?.length) &&
        shot.preset === "path" &&
        shot.path
      )
        validateTour(built.group, shot.path, shot.height);
      const part: CompiledShot = {
        shot,
        object,
        start: time,
        end: time + shot.duration,
        camera: (t) => {
          const camera = shotCamera(shot, object, aspect, t);
          if (shot.walkBob && ["path", "walk"].includes(shot.preset)) {
            const envelope =
                Math.sin(Math.PI * Math.max(0, Math.min(1, t))) ** 2,
              dy =
                Math.sin(t * shot.duration * 2 * Math.PI * 1.8) *
                0.006 *
                envelope;
            camera.position[1] += dy;
            camera.target[1] += dy * 0.65;
          }
          return camera;
        },
      };
      time = part.end;
      return part;
    });
}
export function sampleFilm(plan: CompiledShot[], time: number) {
  if (!plan.length) throw Error(uiText("Secuencia vacía"));
  const t = Math.max(0, Math.min(time, plan.at(-1)!.end)),
    index = Math.max(
      0,
      plan.findIndex((s) => t < s.end),
    );
  const i = t === plan.at(-1)!.end ? plan.length - 1 : index,
    current = plan[i],
    local = t - current.start,
    transition = Math.min(
      0.8,
      current.shot.duration / 3,
      (plan[i - 1]?.shot.duration ?? 1) / 3,
    );
  const blending =
    i > 0 && local < transition && current.shot.transition !== "cut";
  return {
    current,
    previous: blending ? plan[i - 1] : undefined,
    camera: current.camera(local / current.shot.duration),
    mix: blending ? smooth(local / transition) : 1,
  };
}
export class FilmRenderer {
  readonly image: ImageRenderer;
  readonly canvas: HTMLCanvasElement;
  readonly plan: CompiledShot[];
  readonly duration: number;
  private state: FilmState;
  private wallMasks = new Map<CompiledShot, Set<Object3D>>();
  constructor(
    readonly built: FilmScene,
    doc: Project,
    shots: Shot[],
    width: number,
    height: number,
    transparent = false,
  ) {
    this.plan = compileFilm(shots, built, width / height);
    this.duration = filmDuration(shots);

    this.image = new ImageRenderer(
      built.group,
      width,
      height,
      transparent,
      doc.lighting,
    );
    try {
      this.state = new FilmState(doc, built, shots);
    } catch (error) {
      this.image.dispose();
      throw error;
    }
    for (const part of this.plan) {
      if (
        ["walk", "path"].includes(part.shot.preset) ||
        part.shot.architecture === "closed" ||
        doc.lighting?.cutaway === false
      )
        continue;
      if (part.shot.architecture === "dynamic") continue;
      this.wallMasks.set(
        part,
        stableCutawayMask(
          built.group,
          Array.from(
            { length: 121 },
            (_, i) => new Vector3(...part.camera(i / 120).position),
          ),
        ),
      );
    }
    this.image.behaviorOverrides = this.state.behaviors;
    this.image.behaviorProgress = this.state.progress;
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;
  }
  async warm() {
    for (const part of this.plan) {
      if (!["walk", "path"].includes(part.shot.preset)) continue;
      const steps = Math.ceil(part.shot.duration * 10);
      let previous = part.camera(0);
      for (let step = 0; step <= steps; step++) {
        const t = step / steps,
          camera = part.camera(t);
        this.state.apply(part.start + t * part.shot.duration);
        try {
          validateTour(this.built.group, [previous, camera], part.shot.height);
        } catch {
          throw Error(
            uiText("El plano «") +
              part.shot.name +
              uiText("» encuentra un obstáculo a ") +
              (t * part.shot.duration).toFixed(1) +
              uiText(" s. Ajusta el recorrido o el momento de apertura."),
          );
        }
        previous = camera;
        if (step % 25 === 0)
          await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    this.state.apply(0);
    await this.image.warm(this.plan[0].camera(0));
  }
  sampleCamera(time: number) {
    this.state.apply(time);
    return sampleFilm(this.plan, time).camera;
  }
  draw(time: number) {
    this.image.time = time;
    this.state.apply(time);
    const sample = sampleFilm(this.plan, time),
      ctx = this.canvas.getContext("2d")!;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const render = (
      part: CompiledShot,
      camera: CameraState,
      opacity = 1,
      stateTime = time,
    ) => {
      this.state.apply(stateTime);
      this.image.cutawayMask = this.wallMasks.get(part);
      this.image.time = stateTime;
      try {
        ctx.globalAlpha = opacity;
        ctx.drawImage(
          this.image.draw(
            camera,
            part.shot.targetId ? part.object : undefined,
            part.shot.preset === "path" ||
              part.shot.preset === "walk" ||
              part.shot.architecture === "closed"
              ? false
              : undefined,
          ),
          0,
          0,
        );
      } finally {
        ctx.globalAlpha = 1;
      }
    };
    if (sample.previous && sample.current.shot.transition === "dissolve") {
      render(
        sample.previous,
        sample.previous.camera(1),
        1,
        Math.max(0, sample.previous.end - 1e-6),
      );
      render(sample.current, sample.camera, sample.mix);
    } else if (sample.previous && sample.current.shot.transition === "fade") {
      if (sample.mix < 0.5)
        render(
          sample.previous,
          sample.previous.camera(1),
          1,
          Math.max(0, sample.previous.end - 1e-6),
        );
      else render(sample.current, sample.camera);
      ctx.fillStyle = "#101713";
      ctx.globalAlpha = 1 - Math.abs(sample.mix * 2 - 1);
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalAlpha = 1;
    } else render(sample.current, sample.camera);
    return this.canvas;
  }
  async png(time: number) {
    this.draw(time);
    const blob = await new Promise<Blob>((resolve, reject) =>
      this.canvas.toBlob(
        (b) =>
          b
            ? resolve(b)
            : reject(Error(uiText("No se pudo componer el fotograma"))),
        "image/png",
      ),
    );
    return new Uint8Array(await blob.arrayBuffer());
  }
  dispose() {
    this.state.dispose();
    this.image.dispose();
    this.canvas.width = this.canvas.height = 1;
  }
}
