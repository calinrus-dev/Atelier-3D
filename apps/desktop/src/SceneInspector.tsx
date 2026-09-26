import { BakePanel } from "./BakePanel";
import type { AssetCache } from "../../../packages/scene-core";
import { LevelPanel } from "./LevelPanel";
import type { Object3D } from "three";
import { DivideRoomPanel } from "./DivideRoomPanel";
import { ZonePanel } from "./ZonePanel";
import type { Project, SceneNode } from "../../../packages/document";
import { roomArea } from "../../../packages/document/spatial";
import { configureRoom } from "../../../packages/scene-core/architecture";
import { RoomControls } from "./RoomControls";
import { ApartmentControls } from "./ApartmentControls";
import { OpeningControls } from "./OpeningControls";
import { LightingPanel } from "./LightingPanel";
type Props = {
  cache: AssetCache;
  map?: Map<string, Object3D>;
  selectMany: (ids: string[]) => void;
  doc: Project;
  room?: SceneNode;
  rooms: SceneNode[];
  surfaces: SceneNode[];
  selection: string[];
  commit: (edit: (d: Project) => void) => void;
  select: (id: string) => void;
  selectSurface: (id: string) => void;
  rename: () => void;
  frame: () => void;
  catalog: () => void;
  importModel: () => void;
  drawWall: () => void;
  newRoom: () => void;
  walk: () => void;
  more: () => void;
};
export function SceneInspector(p: Props) {
  const { room, doc, commit } = p;
  return (
    <>
      <section className="scene-inspector">
        <div className="inspector-title">
          <h3>{room?.name ?? "Escena"}</h3>
          <small>
            {room?.roomConfig
              ? `${roomArea(room.roomConfig).toFixed(1)} m²`
              : "Proyecto"}
          </small>
        </div>
        {p.rooms.length > 1 && (
          <label>
            Estancia activa
            <select
              aria-label="Estancia activa"
              value={room?.id ?? ""}
              onChange={(e) => p.select(e.target.value)}
            >
              {p.rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="inspector-actions">
          <button className="primary" onClick={p.catalog}>
            + Añadir mueble
          </button>
          <button onClick={p.importModel}>Importar GLB</button>
        </div>
        {room && (
          <div className="inspector-actions">
            <button onClick={p.rename}>Renombrar</button>
            <button onClick={p.frame}>Encuadrar estancia</button>
          </div>
        )}
      </section>
      <section>
        <LevelPanel
          doc={doc}
          room={room}
          commit={commit}
          select={p.selectSurface}
        />
      </section>
      {room?.roomConfig && (
        <>
          <section>
            <ApartmentControls
              doc={doc}
              room={room}
              selection={p.selection}
              commit={commit}
              onSelect={p.select}
            />
          </section>
          <section>
            <details className="room-dimensions">
              <summary>
                Medidas y cerramientos{" "}
                <small>
                  {room.roomConfig.width} × {room.roomConfig.depth} ×{" "}
                  {room.roomConfig.height} m
                </small>
              </summary>
              <RoomControls
                value={room.roomConfig}
                onChange={(config) =>
                  commit((d) => configureRoom(d.nodes, room.id, config))
                }
              />
            </details>
          </section>
          <section>
            <OpeningControls
              config={room.roomConfig}
              onChange={(config) =>
                commit((d) => configureRoom(d.nodes, room.id, config))
              }
            />
          </section>
          <section>
            <DivideRoomPanel
              key={room.id}
              doc={doc}
              room={room}
              map={p.map}
              commit={commit}
              onSelect={p.select}
            />
          </section>
        </>
      )}
      {p.rooms.length > 1 && (
        <section>
          <ZonePanel
            doc={doc}
            rooms={p.rooms}
            commit={commit}
            onSelect={p.selectMany}
          />
        </section>
      )}
      <section>
        <LightingPanel doc={doc} room={room} commit={commit} />
        <BakePanel doc={doc} cache={p.cache} commit={commit} />
      </section>
      <section>
        <div className="inspector-title">
          <h3>Suelo, paredes y techo</h3>
          <button
            title="Dibujar pared"
            aria-label="Añadir pared"
            onClick={p.drawWall}
          >
            +
          </button>
        </div>
        {p.surfaces.length ? (
          <div className="surface-list">
            {p.surfaces.map((n) => (
              <button key={n.id} onClick={() => p.selectSurface(n.id)}>
                <span
                  className="surface-dot"
                  style={{
                    background: n.materials[0]?.color ?? "var(--muted)",
                  }}
                />
                <span>{n.name}</span>
                <small>{n.visible ? "Editar" : "Oculto"}</small>
                <span>›</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="field-help">
            Crea una estancia para definir su suelo, paredes y techo.
          </p>
        )}
        <button className="room-edit-button" onClick={p.newRoom}>
          + Nueva estancia
        </button>
      </section>
      {room && (
        <section>
          <h3>Estancia</h3>
          <div className="inspector-actions">
            <button onClick={p.more}>Más acciones…</button>
            <button onClick={p.walk}>Recorrer · V</button>
          </div>
        </section>
      )}
    </>
  );
}
