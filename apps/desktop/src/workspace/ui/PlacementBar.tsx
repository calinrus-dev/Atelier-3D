import type { Support } from "../../../../../packages/viewer-runtime/Placement";
import { NumberField } from "../../Fields";
import type { PlacementDraft } from "../usePlacementDraft";
import type { NavigationState } from "../useNavigationState";
import type { RoomDraft } from "../useRoomDraft";

type Input = Pick<PlacementDraft, "pending" | "setPending"> &
  Pick<NavigationState, "drawWall" | "setDrawWall"> &
  Pick<RoomDraft, "room" | "setRoom">;

export function PlacementBar(props: Input) {
  const { pending, setPending, drawWall, setDrawWall, room, setRoom } = props;
  return (
    <>
      {(pending || drawWall) && (
        <div className="placement-bar" role="status">
          {pending ? (
            <>
              <strong>{pending.item.name}</strong>
              <select
                aria-label="Superficie de colocación"
                value={pending.support}
                onChange={(e) =>
                  setPending((p) =>
                    p ? { ...p, support: e.target.value as Support } : p,
                  )
                }
              >
                <option value="floor">Suelo</option>
                <option value="surface">Encima de una superficie</option>
                <option value="wall">Pared</option>
                <option value="ceiling">Techo</option>
              </select>
              <button
                onClick={() =>
                  setPending((p) =>
                    p ? { ...p, angle: (p.angle + 90) % 360 } : p,
                  )
                }
              >
                Girar 90° · R
              </button>
              <span>Clic para colocar</span>
            </>
          ) : (
            <>
              <strong>Dibujar pared</strong>
              <span>Marca inicio y final · Mayús alinea</span>
              <NumberField
                label="Altura de pared"
                value={room.height}
                unit="m"
                onChange={(height) => {
                  if (height < 0.1 || height > 8)
                    throw Error("Altura entre 0,1 y 8 m");
                  setRoom((r) => ({ ...r, height }));
                }}
              />
            </>
          )}
          <button
            onClick={() => {
              setPending(null);
              setDrawWall(false);
            }}
          >
            Cancelar · Esc
          </button>
        </div>
      )}
    </>
  );
}
