import type { Project } from "../document";
import { publishedNodes, validateProject } from "../document";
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
  scene: Project;
}
export async function publication(
  doc: Project,
  cache: AssetCache,
): Promise<{ manifest: Publication; bytes: ArrayBuffer }> {
  const included = publishedNodes(doc);
  const publishedIds = new Set(included.map((n) => n.id));
  for (const option of doc.options.filter(
    (o) => o.published && publishedIds.has(o.nodeId),
  ))
    for (const value of option.values)
      for (const id of [...(value.showNodes ?? []), ...(value.hideNodes ?? [])])
        if (!publishedIds.has(id))
          throw Error(
            `La opciÃ³n Â«${option.label}Â» depende de un objeto privado. InclÃºyelo en publicaciÃ³n o retira la opciÃ³n.`,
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
      version: 1,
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
      measurements: doc.measurements,
      modified: "",
    };
    for (const o of scene.options)
      scene.selections[o.id] = doc.selections[o.id] ?? o.initial;
    return {
      manifest: {
        format: "atelier-publication",
        version: 1,
        runtimeVersion: "0.9.5",
        title: doc.name,
        scene: validateProject(scene),
      },
      bytes,
    };
  } finally {
    built.dispose();
  }
}
export const framerWrapper = `import * as React from "react";
import { addPropertyControls, ControlType } from "framer";
/** Adaptado del wrapper iframe de Selector Starly. React 18 compatible. */
export default function AtelierConfigurator({url="",title="Configura tu espacio",height=680,theme="light",style={}}) {
  let source;
  try { source=new URL(url); if(!["https:","http:"].includes(source.protocol)) throw new Error(); source.searchParams.set("theme",theme); }
  catch { return <div style={{padding:24,...style}}>Introduce la URL HTTPS de tu publicaciÃ³n Atelier.</div>; }
  return <iframe title={title} src={source.href} loading="lazy" allow="fullscreen; xr-spatial-tracking" allowFullScreen style={{border:0,width:"100%",height,minHeight:420,...style}} />;
}
addPropertyControls(AtelierConfigurator,{url:{type:ControlType.String,title:"URL publicada"},title:{type:ControlType.String,title:"TÃ­tulo",defaultValue:"Configura tu espacio"},height:{type:ControlType.Number,title:"Altura",defaultValue:680,min:420,max:1200},theme:{type:ControlType.Enum,title:"Tema",options:["light","dark"],defaultValue:"light"}});
`;
