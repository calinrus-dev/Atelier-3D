import { useEffect, useRef, useState } from "react";
import { t } from "../../../packages/i18n";
import { invoke, native } from "./backend";

export function VulkanPhotoControl({
  strength,
  setStrength,
  busy,
}: {
  strength: number;
  setStrength: (v: number) => void;
  busy: boolean;
}) {
  const [detail, setDetail] = useState(""),
    [probing, setProbing] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  if (!native) return null;
  async function enable() {
    setProbing(true);
    try {
      const adapter = await invoke<{ name: string; backend: string }>(
        "vulkan_photo_status",
      );
      if (mounted.current) {
        setDetail(adapter.backend + " · " + adapter.name);
        setStrength(0.65);
      }
    } catch (e) {
      if (mounted.current) {
        setDetail(String(e));
        setStrength(0);
      }
    } finally {
      if (mounted.current) setProbing(false);
    }
  }
  return (
    <div>
      <label className="check">
        <input
          type="checkbox"
          checked={strength > 0}
          disabled={busy || probing}
          onChange={(e) => (e.target.checked ? void enable() : setStrength(0))}
        />
        {t("Reducir ruido al guardar (Vulkan)")}
      </label>
      {strength > 0 && (
        <label>
          {t("Intensidad del filtro")}
          <input
            type="range"
            min="0.05"
            max="1"
            step="0.05"
            value={strength}
            disabled={busy}
            onChange={(e) => setStrength(Number(e.target.value))}
          />
        </label>
      )}
      {detail && <small role="status">{detail}</small>}
    </div>
  );
}
