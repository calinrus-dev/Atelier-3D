import { t as uiText } from "../../../packages/i18n";
import { useState } from "react";
import type { Project, SceneNode } from "../../../packages/document";
export function ZonePanel({
  doc,
  rooms,
  commit,
  onSelect,
}: {
  doc: Project;
  rooms: SceneNode[];
  commit: (f: (d: Project) => void) => void;
  onSelect: (ids: string[]) => void;
}) {
  const [name, setName] = useState("Zona"),
    [members, setMembers] = useState<string[]>([]);
  return (
    <details className="architecture-panel">
      <summary>
        {uiText("Zonas")} <small>{doc.zones?.length ?? 0}</small>
      </summary>
      <p className="field-help">
        {uiText(
          "Agrupa estancias para seleccionarlas juntas. Sus paredes y nombres se conservan.",
        )}
      </p>
      {doc.zones?.map((zone) => (
        <div className="zone-row" key={zone.id}>
          <input
            aria-label={uiText("Nombre de zona {0}", [zone.name])}
            defaultValue={zone.name}
            maxLength={100}
            onBlur={(e) => {
              const name = e.target.value.trim();
              if (name && name !== zone.name)
                commit((d) => {
                  d.zones!.find((z) => z.id === zone.id)!.name = name;
                });
            }}
          />
          <div className="row">
            <button onClick={() => onSelect(zone.roomIds)}>
              {uiText("Seleccionar")} {zone.roomIds.length}{" "}
              {uiText("estancias")}
            </button>
            <button
              aria-label={uiText("Desagrupar {0}", [zone.name])}
              onClick={() =>
                commit((d) => {
                  d.zones = d.zones!.filter((z) => z.id !== zone.id);
                })
              }
            >
              {uiText("Desagrupar")}
            </button>
          </div>
        </div>
      ))}
      <label>
        {uiText("Nombre de zona")}
        <input
          value={name}
          maxLength={100}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {rooms.map((room) => (
        <label className="check" key={room.id}>
          <input
            type="checkbox"
            checked={members.includes(room.id)}
            onChange={(e) =>
              setMembers((ids) =>
                e.target.checked
                  ? [...ids, room.id]
                  : ids.filter((id) => id !== room.id),
              )
            }
          />
          {room.name}
        </label>
      ))}
      <button
        disabled={
          !name.trim() ||
          members.filter((id) => rooms.some((r) => r.id === id)).length < 2 ||
          (doc.zones?.length ?? 0) >= 100
        }
        onClick={() => {
          commit((d) => {
            d.zones ??= [];
            d.zones.push({
              id: crypto.randomUUID(),
              name: name.trim(),
              roomIds: members.filter((id) => rooms.some((r) => r.id === id)),
            });
          });
          setMembers([]);
        }}
      >
        {uiText("Agrupar estancias")}
      </button>
    </details>
  );
}
