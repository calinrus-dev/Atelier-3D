import { t as uiText } from "../i18n";
import { bakeInput, bakeRevision } from "../document/bake";
import { APP_VERSION } from "../document/version";
import { currentLocale, type Locale } from "../i18n";
import type { Project } from "../document";
import { publishedNodes, validateProject } from "../document";
import { captureScenario, scenarioDocument } from "../document/scenarios";
import type { ARModel } from "./ar";
import {
  AssetCache,
  buildScene,
  exportGLB,
  importNodes,
  loadGLB,
  sha256,
  disposeSource,
} from "../scene-core";
export interface Publication {
  format: "atelier-publication";
  version: 1;
  runtimeVersion: string;
  title: string;
  locale?: Locale;
  scene: Project;
  ar?: ARModel[];
}
export async function publication(
  doc: Project,
  cache: AssetCache,
  settings: { scenarios?: boolean } = {},
): Promise<{
  manifest: Publication;
  bytes: ArrayBuffer;
  additionalAssets: Record<string, ArrayBuffer>;
}> {
  const included = publishedNodes(doc);
  const publishedIds = new Set(included.map((n) => n.id));
  for (const option of doc.options.filter(
    (o) => o.published && publishedIds.has(o.nodeId),
  ))
    for (const value of option.values)
      for (const id of [...(value.showNodes ?? []), ...(value.hideNodes ?? [])])
        if (!publishedIds.has(id))
          throw Error(
            uiText(
              "La opción «{0}» depende de un objeto privado. Inclúyelo en publicación o retira la opción.",
              [option.label],
            ),
          );
  const filtered = {
    ...doc,
    nodes: included,
    lights: doc.lights?.filter((l) => !l.roomId || publishedIds.has(l.roomId)),
    options: doc.options.filter(
      (o) => o.published && included.some((n) => n.id === o.nodeId),
    ),
  };
  const built = await buildScene(filtered, cache, false);
  try {
    // Logical light specifications are recreated by the runtime; avoid baking a second copy.
    const logicalLights: import("three").Object3D[] = [];
    built.group.traverse((o) => {
      if (o.userData.atelierLight) logicalLights.push(o);
    });
    logicalLights.forEach((o) => o.removeFromParent());
    const bytes = await exportGLB(built.group);
    const hash = await sha256(bytes);
    const loaded = await loadGLB(bytes);
    let nodes = importNodes(loaded.root, hash, true);
    disposeSource(loaded.root);
    const existing = new Set(nodes.map((n) => n.id));
    nodes = nodes.map((n) => ({
      ...n,
      visible:
        included.find((original) => original.id === n.id)?.visible ?? n.visible,
      materials: {},
      geometryBaked: true,
      audio: included.find((original) => original.id === n.id)?.audio,
      collisionMode: included.find((original) => original.id === n.id)
        ?.collisionMode,
      walkable: included.find((original) => original.id === n.id)?.walkable,
      levelId: included.find((original) => original.id === n.id)?.levelId,
      surfaceRole: included.find((original) => original.id === n.id)
        ?.surfaceRole,
      roomConfig: included.find((original) => original.id === n.id)?.roomConfig,
      catalogId: included.find((original) => original.id === n.id)?.catalogId,
      support: included.find((original) => original.id === n.id)?.support,
    }));
    const credits = [...new Set(included.map((n) => n.asset))].flatMap(
      (h) => doc.resources[h]?.credits ?? [],
    );
    const scene: Project = {
      format: "atelier-project",
      version: 2,
      levels: doc.levels?.filter((l) =>
        included.some((n) => n.levelId === l.id),
      ),
      zones: doc.zones
        ?.map((z) => ({
          ...z,
          roomIds: z.roomIds.filter((id) => publishedIds.has(id)),
        }))
        .filter((z) => z.roomIds.length),
      views: doc.views?.filter(
        (v) => v.published && (!v.roomId || publishedIds.has(v.roomId)),
      ),
      id: doc.id,
      name: doc.name,
      nodes,
      resources: {
        [hash]: {
          name: "scene.glb",
          bytes: bytes.byteLength,
          ...(credits.length ? { credits } : {}),
        },
      },
      options: filtered.options.filter((o) => existing.has(o.nodeId)),
      selections: {},
      snapshots: [],
      camera: doc.camera,
      lighting: doc.lighting,
      lights: filtered.lights,
      measurements: doc.measurements,
      modified: "",
    };
    for (const o of scene.options)
      scene.selections[o.id] = doc.selections[o.id] ?? o.initial;
    const additionalAssets: Record<string, ArrayBuffer> = {};
    for (const asset of new Set(
      scene.nodes.flatMap((n) => (n.audio ? [n.audio.asset] : [])),
    )) {
      const data = await cache.resolve(asset);
      additionalAssets[asset] = data;
      scene.resources[asset] = {
        name: doc.resources[asset]?.name ?? "audio.glb",
        bytes: data.byteLength,
      };
    }
    const hdrAsset = scene.lighting?.environment?.hdrAsset;
    if (hdrAsset) {
      const bytes = await cache.resolve(hdrAsset);
      additionalAssets[hdrAsset] = bytes;
      scene.resources[hdrAsset] = {
        name: "environment.glb",
        bytes: bytes.byteLength,
      };
    }
    if (
      doc.bake &&
      bakeInput(filtered) === bakeInput(doc) &&
      doc.bake.revision === (await bakeRevision(doc))
    ) {
      const lightingBytes = await cache.resolve(doc.bake.asset);
      additionalAssets[doc.bake.asset] = lightingBytes;
      scene.resources[doc.bake.asset] = {
        name: "lighting.glb",
        bytes: lightingBytes.byteLength,
      };
      scene.bake = { ...doc.bake, revision: await bakeRevision(scene) };
    }
    if (settings.scenarios)
      for (const scenario of doc.snapshots) {
        const exported = await publication(
          scenarioDocument(doc, scenario),
          cache,
        );
        const snapshot = captureScenario(
          exported.manifest.scene,
          scenario.label,
        );
        snapshot.id = scenario.id;
        snapshot.created = scenario.created;
        scene.snapshots.push(snapshot);
        Object.assign(scene.resources, exported.manifest.scene.resources);
        additionalAssets[await sha256(exported.bytes)] = exported.bytes;
        Object.assign(additionalAssets, exported.additionalAssets);
      }
    // Validation supplies canonical defaults. Hash that persisted representation,
    // otherwise a valid bake is rejected when the publication is reopened.
    const validatedScene = validateProject(scene);
    if (validatedScene.bake)
      validatedScene.bake.revision = await bakeRevision(validatedScene);
    return {
      manifest: {
        format: "atelier-publication",
        version: 1,
        runtimeVersion: APP_VERSION,
        locale: currentLocale(),
        title: doc.name,
        scene: validatedScene,
      },
      bytes,
      additionalAssets,
    };
  } finally {
    built.dispose();
  }
}
export const framerWrapper = `import * as React from "react";
import { addPropertyControls, ControlType } from "framer";
/** Adaptado del wrapper iframe de Selector Starly. React 18 compatible. */
export default function AtelierConfigurator({url="",title="Atelier",height=680,theme="light",style={}}) {
  let source;
  try { source=new URL(url); if(!["https:","http:"].includes(source.protocol)) throw new Error(); source.searchParams.set("theme",theme); }
  catch { return <div style={{padding:24,...style}}>Introduce la URL HTTPS de tu publicación Atelier.</div>; }
  return <iframe title={title} src={source.href} loading="lazy" allow="fullscreen; xr-spatial-tracking" allowFullScreen style={{border:0,width:"100%",height,minHeight:420,...style}} />;
}
addPropertyControls(AtelierConfigurator,{url:{type:ControlType.String,title:"URL publicada"},title:{type:ControlType.String,title:"Título",defaultValue:"Atelier"},height:{type:ControlType.Number,title:"Altura",defaultValue:680,min:420,max:1200},theme:{type:ControlType.Enum,title:"Tema",options:["light","dark"],defaultValue:"light"}});
`;
