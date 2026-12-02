import { t as uiText } from "../../../packages/i18n";
import { useState } from "react";
import type {
  MaterialEdit,
  Project,
  SceneNode,
} from "../../../packages/document";
import type { MeshStandardMaterial } from "three";
import { materialSchema } from "../../../packages/document";
import { setMaterialFinish } from "../../../packages/document/material-commands";
import { packMedia } from "../../../packages/scene-core/media-resource";
import type { TextureChannel } from "../../../packages/scene-core/material-textures";
import { storeAsset } from "./backend";
import { FinishSupplyPanel } from "./FinishSupplyPanel";
const channels: { id: TextureChannel; name: string }[] = [
  { id: "color", name: uiText("Color · sRGB") },
  { id: "normal", name: uiText("Normal · lineal") },
  { id: "roughness", name: uiText("Rugosidad · lineal") },
  { id: "metalness", name: uiText("Metal · lineal") },
  { id: "ao", name: uiText("Oclusión · lineal") },
  { id: "emissive", name: uiText("Emisión · sRGB") },
];
export function TextureMapsPanel({
  doc,
  node,
  slot,
  material,
  hasUV,
  metricIFC,
  commit,
}: {
  doc: Project;
  node: SceneNode;
  slot: number;
  material: MeshStandardMaterial;
  hasUV: boolean;
  metricIFC: boolean;
  commit: (f: (d: Project) => void) => void;
}) {
  const [scope, setScope] = useState<"surface" | "instances">("surface"),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const edit = node.materials[String(slot)] ?? {};
  const acceptsMaps = hasUV || metricIFC;
  const apply = (value: MaterialEdit, replace = false) =>
    commit((d) => {
      setMaterialFinish(d, node.id, slot, value, scope, replace);
    });
  const load = async (file: File, channel: TextureChannel) => {
    setBusy(true);
    setMessage("");
    try {
      if (!acceptsMaps)
        throw Error(uiText("La superficie no tiene coordenadas UV"));
      if (file.size > 25 * 1024 * 1024)
        throw Error(uiText("La textura supera 25 MB"));
      const bitmap = await createImageBitmap(file);
      let png: Blob;
      try {
        if (bitmap.width * bitmap.height > 32 * 1024 * 1024)
          throw Error(uiText("La textura supera 32 megapíxeles"));
        const factor = Math.min(
            1,
            4096 / Math.max(bitmap.width, bitmap.height),
          ),
          canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * factor));
        canvas.height = Math.max(1, Math.round(bitmap.height * factor));
        canvas
          .getContext("2d")!
          .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        png = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (b) =>
              b
                ? resolve(b)
                : reject(Error(uiText("No se pudo preparar la textura"))),
            "image/png",
          ),
        );
      } finally {
        bitmap.close();
      }
      const packed = packMedia(await png.arrayBuffer(), "image/png"),
        hash = await storeAsset(packed);
      commit((d) => {
        d.resources[hash] = {
          name: file.name.slice(0, 180),
          bytes: packed.byteLength,
        };
        setMaterialFinish(
          d,
          node.id,
          slot,
          { surface: "original", maps: { ...edit.maps, [channel]: hash } },
          scope,
        );
      });
      setMessage(
        uiText("Textura aplicada y guardada en los recursos del proyecto."),
      );
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="architecture-panel">
      <summary>{uiText("Texturas y acabado")}</summary>
      <label>
        {uiText("Aplicar a")}
        <select
          value={scope}
          onChange={(e) => setScope(e.target.value as typeof scope)}
        >
          <option value="surface">{uiText("Esta superficie")}</option>
          <option value="instances">{uiText("Todas sus instancias")}</option>
        </select>
      </label>
      <FinishSupplyPanel
        supply={edit.supply}
        currency={doc.budget?.currency ?? "EUR"}
        change={(supply) => apply({ supply })}
      />
      {metricIFC && (
        <p>
          {uiText(
            "Las caras IFC sin UV usan proyección métrica al aplicar un acabado.",
          )}
        </p>
      )}
      {!acceptsMaps && (
        <p role="status">
          {uiText(
            "Esta geometría no tiene UV. Añádelas en el modelo antes de importar texturas.",
          )}
        </p>
      )}
      {channels.map((c) => (
        <div className="texture-channel" key={c.id}>
          <label>
            {c.name}
            <input
              aria-label={uiText("Textura {0}", [c.name])}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={busy || !acceptsMaps}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void load(file, c.id);
                e.currentTarget.value = "";
              }}
            />
          </label>
          {edit.maps?.[c.id] && (
            <>
              <small>{doc.resources[edit.maps[c.id]!]?.name}</small>
              <button
                disabled={busy}
                onClick={() => {
                  const maps = { ...edit.maps };
                  delete maps[c.id];
                  apply({ maps });
                }}
              >
                {uiText("Restaurar canal")}
              </button>
            </>
          )}
        </div>
      ))}
      <div className="row">
        <button
          disabled={busy}
          onClick={() => {
            const finish = {
              color: `#${material.color.getHexString()}`,
              roughness: material.roughness,
              metalness: material.metalness,
              ...edit,
            };
            sessionStorage.setItem(
              "atelier-material-clipboard",
              JSON.stringify(finish),
            );
            setMessage(
              uiText(
                "Acabado copiado. Selecciona otra superficie para pegarlo.",
              ),
            );
          }}
        >
          {uiText("Copiar acabado")}
        </button>
        <button
          disabled={busy}
          onClick={() => {
            try {
              const data = sessionStorage.getItem("atelier-material-clipboard");
              if (!data) throw Error(uiText("Copia primero un acabado"));
              const finish = materialSchema.parse(JSON.parse(data));
              if (
                Object.values(finish.maps ?? {}).some((h) => !doc.resources[h])
              )
                throw Error(
                  uiText(
                    "El acabado pertenece a otro proyecto; importa sus recursos primero",
                  ),
                );
              if (
                finish.maps &&
                Object.keys(finish.maps).length &&
                !acceptsMaps
              )
                throw Error(uiText("La superficie no tiene coordenadas UV"));
              apply(finish, true);
              setMessage(uiText("Acabado aplicado."));
            } catch (e) {
              setMessage(String(e));
            }
          }}
        >
          {uiText("Pegar acabado")}
        </button>
      </div>
      <p className="field-help">
        {uiText(
          "PNG, JPG o WebP. Color y emisión usan sRGB; los demás canales usan datos lineales. Se conservan las UV del modelo. Los archivos se integran en el proyecto y su portable.",
        )}
      </p>
      {message && <p role="status">{message}</p>}
    </details>
  );
}
