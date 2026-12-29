import { publishedMeasurements } from "../document/dimensions";
import { t as uiText } from "../i18n";
import { bakeInput, bakeRevision } from "../document/bake";
import { APP_VERSION } from "../document/version";
import { currentLocale, type Locale } from "../i18n";
import type { Project, SceneNode } from "../document";
import { knownFields, publishedNodes, validateProject } from "../document";
import { visualMaterialEdits } from "../document/material-commands";
import { Mesh, type BufferGeometry } from "three";
import { captureScenario } from "../document/scenarios";
import { contentHash, type ClientOffer } from "../document/client-choice";
import {
  makeClientOffer,
  quoteDocument,
  quoteTerms,
  scenarioForPublication,
} from "./client-offer";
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
  offer?: ClientOffer;
}
export async function publication(
  project: Project,
  cache: AssetCache,
  settings: { scenarios?: boolean; commercialStudio?: string } = {},
): Promise<{
  manifest: Publication;
  bytes: ArrayBuffer;
  additionalAssets: Record<string, ArrayBuffer>;
}> {
  const doc = knownFields(project);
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
    measurements: publishedMeasurements(doc, publishedIds),
    nodes: included.map((n) => ({
      ...n,
      commercial: undefined,
      materials: visualMaterialEdits(n.materials),
    })),
    lights: doc.lights?.filter((l) => !l.roomId || publishedIds.has(l.roomId)),
    options: doc.options.filter(
      (o) => o.published && included.some((n) => n.id === o.nodeId),
    ),
  };
  const built = await buildScene(filtered, cache, false);
  const publicGeometry = new Map<BufferGeometry, BufferGeometry>();
  try {
    // Logical light specifications are recreated by the runtime; avoid baking a second copy.
    const logicalLights: import("three").Object3D[] = [];
    built.group.traverse((o) => {
      if (o instanceof Mesh) {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          delete m.userData.commercial;
          delete m.userData.supply;
        }
        const source = o.geometry as BufferGeometry;
        if ("commercial" in source.userData || "supply" in source.userData) {
          let copy = publicGeometry.get(source);
          if (!copy) {
            copy = source.clone();
            copy.userData = { ...source.userData };
            delete copy.userData.commercial;
            delete copy.userData.supply;
            publicGeometry.set(source, copy);
          }
          o.geometry = copy;
        }
      }
      if (o.userData.atelierLight) logicalLights.push(o);
    });
    logicalLights.forEach((o) => o.removeFromParent());
    const bytes = await exportGLB(built.group);
    const hash = await sha256(bytes);
    const loaded = await loadGLB(bytes);
    let nodes = importNodes(loaded.root, hash, true);
    disposeSource(loaded.root);
    nodes = withoutWrappers(nodes, publishedIds);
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
      version: 3,
      writerVersion: APP_VERSION,
      requires: [],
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
      lighting: doc.lighting
        ? { ...doc.lighting, solarStudy: undefined }
        : undefined,
      lights: filtered.lights,
      measurements: filtered.measurements,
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
      doc.bake.revision === (await bakeRevision(project))
    ) {
      const lightingBytes = await cache.resolve(doc.bake.asset);
      additionalAssets[doc.bake.asset] = lightingBytes;
      scene.resources[doc.bake.asset] = {
        name: "lighting.glb",
        bytes: lightingBytes.byteLength,
      };
      scene.bake = { ...doc.bake, revision: await bakeRevision(scene) };
    }
    const commercial = settings.commercialStudio !== undefined;
    const terms = [];
    if (settings.scenarios || commercial)
      for (const scenario of project.snapshots) {
        const proposal = scenarioForPublication(project, scenario);
        const exported = await publication(proposal, cache);
        if (commercial)
          terms.push(
            await quoteTerms(
              quoteDocument(proposal),
              scenario.id,
              scenario.label,
            ),
          );
        const snapshot = captureScenario(
          exported.manifest.scene,
          scenario.label,
        );
        snapshot.id = scenario.id;
        snapshot.created = scenario.created;
        delete snapshot.budget;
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
    const offer = commercial
      ? await makeClientOffer(
          doc.id,
          settings.commercialStudio!,
          await Promise.all(
            terms.map(async (term, i) => ({
              ...term,
              sceneHash: await contentHash(validatedScene.snapshots[i]),
            })),
          ),
        )
      : undefined;
    return {
      manifest: {
        format: "atelier-publication",
        version: 1,
        runtimeVersion: APP_VERSION,
        locale: currentLocale(),
        title: doc.name,
        ...(offer && { offer }),
        scene: validatedScene,
      },
      bytes,
      additionalAssets,
    };
  } finally {
    built.dispose();
    publicGeometry.forEach((g) => g.dispose());
  }
}
/** glTF needs a scene and a group above the author's own roots. Kept as nodes
 * they push every room one level down, and the viewer then takes the whole
 * room for one piece of furniture. Paths still point into the asset. */
function withoutWrappers(nodes: SceneNode[], authored: Set<string>) {
  let result = nodes;
  for (;;) {
    const roots = result.filter((n) => !n.parentId);
    const [root] = roots;
    if (
      roots.length !== 1 ||
      authored.has(root.id) ||
      root.matrix.some((v, i) => Math.abs(v - (i % 5 ? 0 : 1)) > 1e-9) ||
      !result.some((n) => n.parentId === root.id)
    )
      return result;
    result = result
      .filter((n) => n !== root)
      .map((n) => (n.parentId === root.id ? { ...n, parentId: null } : n));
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
