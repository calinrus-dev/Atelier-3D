import { t as uiText } from "../i18n";
import { areaScale, measurementScene } from "./measurement-scene";
import type { Project } from "../document";
import { roomArea, roomTiles } from "../document/spatial";
import { defaultBudget } from "../document/commercial";
export interface BudgetLine {
  kind?: "supply";
  roomName?: string;
  name: string;
  sku: string;
  manufacturer: string;
  quantity: number;
  unit: string;
  price: number | null;
  total: number | null;
}
export interface RoomBudgetLine {
  key: string;
  roomId: string;
  kind: "piece" | "supply" | "floor" | "walls";
  line: BudgetLine;
  allocatedTotal: number | null;
}
// Allocate an already rounded line total without introducing extra cents when it is split by room.
function apportionCents(amounts: number[], cents: number) {
  const shares = amounts.map((value, index) => {
    const raw = value * 100;
    return { index, cents: Math.floor(raw), remainder: raw - Math.floor(raw) };
  });
  const extra = cents - shares.reduce((sum, item) => sum + item.cents, 0);
  const largest = [...shares].sort((a,b) => b.remainder - a.remainder || a.index - b.index);
  for (const share of largest.slice(0, Math.max(0, extra))) share.cents++;
  return shares.map((share) => share.cents);
}
export function budgetLines(doc: Project) {
  const settings = doc.budget ?? defaultBudget,
    lines: BudgetLine[] = [];
  let floor = 0,
    walls = 0,
    unpriced = 0;
  const { world, shown, roomOf } = measurementScene(doc);
  const rooms = new Map<string, { id: string; name: string; floor: number; walls: number; pieces: number; unpriced: number }>();
  const pieceLines = new Map<string, RoomBudgetLine[]>();
  function addPiece(roomId: string, key: string, kind: "piece" | "supply", line: BudgetLine) {
    lines.push(line);
    const assigned = pieceLines.get(roomId) ?? [];
    assigned.push({roomId, key, kind, line, allocatedTotal:line.total});
    pieceLines.set(roomId, assigned);
  }
  for (const n of doc.nodes) {
    if (!shown(n.id)) continue;
    const owner = roomOf(n.id), roomId = owner?.id ?? "";
    let room = rooms.get(roomId);
    if (!room) {
      room = { id: roomId, name: owner?.name ?? uiText("Proyecto"), floor: 0, walls: 0, pieces: 0, unpriced: 0 };
      rooms.set(roomId, room);
    }
    if (n.roomConfig) {
      const r = n.roomConfig,
        m = world(n.id);
      const floorArea = roomArea(r) * areaScale(m, 0, 2);
      room.floor += floorArea;
      floor += floorArea;
      for (const edge of roomTiles(r).edges) {
        const surface = doc.nodes.find(
          (s) => s.parentId === n.id && s.surfaceRole === edge.side,
        );
        if (!surface || !shown(surface.id)) continue;
        const wallArea = edge.length * r.height * areaScale(m, edge.horizontal ? 0 : 2, 1);
        walls += wallArea;
        room.walls += wallArea;
      }
    } else if (n.surfaceRole === "wall") {
      const m = world(n.id);
      const wallArea = Math.max(areaScale(m, 0, 1), areaScale(m, 2, 1));
      walls += wallArea;
      room.walls += wallArea;
    }
    for (const [slot, edit] of Object.entries(n.materials)) {
      const supply = edit.supply;
      if (!supply || supply.include === false) continue;
      const total = supply.unitPrice === null ? null : Math.round(supply.quantity * supply.unitPrice * 100) / 100;
      if (total === null) {
        unpriced++;
        room.unpriced++;
      } else room.pieces += total;
      addPiece(roomId, JSON.stringify([n.id, slot]), "supply", {
        kind: "supply",
        roomName: room.name,
        name: uiText("Suministro de acabado · {0} · Material {1}", [n.name, Number(slot) + 1]),
        sku: supply.sku,
        manufacturer: supply.manufacturer,
        quantity: supply.quantity,
        unit: supply.unit,
        price: supply.unitPrice,
        total,
      });
    }
    const c = n.commercial ?? (n.catalogId ? { sku: n.catalogId } : undefined);
    if (!c || c.include === false) continue;
    const price = c.unitPrice ?? null;
    if (price === null) {
      unpriced++;
      room.unpriced++;
    } else room.pieces += price;
    addPiece(roomId, JSON.stringify([n.id]), "piece", {
      name: n.name,
      sku: c.sku ?? "",
      manufacturer: c.manufacturer ?? "",
      quantity: 1,
      unit: "ud",
      price,
      total: price,
    });
  }
  if (settings.floorRate > 0)
    lines.push({
      name: uiText("Suelo · superficie de estancias"),
      sku: "",
      manufacturer: "",
      quantity: floor,
      unit: "m²",
      price: settings.floorRate,
      total: Math.round(floor * settings.floorRate * 100) / 100,
    });
  if (settings.wallRate > 0)
    lines.push({
      name: uiText("Paredes · estimación bruta"),
      sku: "",
      manufacturer: "",
      quantity: walls,
      unit: "m²",
      price: settings.wallRate,
      total: Math.round(walls * settings.wallRate * 100) / 100,
    });
  const subtotal =
      Math.round(lines.reduce((sum, l) => sum + (l.total ?? 0), 0) * 100) / 100,
    tax = Math.round(subtotal * settings.tax) / 100;
  const groups = [...rooms.values()].filter((r) => r.id || r.floor || r.walls || pieceLines.has(r.id));
  const floorCents = Math.round(floor * settings.floorRate * 100);
  const wallCents = Math.round(walls * settings.wallRate * 100);
  const floorShares = apportionCents(groups.map((r) => r.floor * settings.floorRate), floorCents);
  const wallShares = apportionCents(groups.map((r) => r.walls * settings.wallRate), wallCents);
  const pieceShares = apportionCents(groups.map((r) => r.pieces), Math.round(subtotal * 100) - floorCents - wallCents);
  const roomLines: RoomBudgetLine[] = [];
  for (const [i, room] of groups.entries()) {
    const assigned = pieceLines.get(room.id) ?? [];
    const priced = assigned.filter((item) => item.line.total !== null);
    const cents = apportionCents(priced.map((item) => item.line.total!), pieceShares[i]);
    priced.forEach((item, index) => { item.allocatedTotal = cents[index] / 100; });
    for (const item of assigned) roomLines.push(item);
    for (const kind of ["floor", "walls"] as const) {
      const quantity = room[kind], floorLine = kind === "floor";
      const rate = floorLine ? settings.floorRate : settings.wallRate;
      if (!rate || !quantity) continue;
      const total = (floorLine ? floorShares[i] : wallShares[i]) / 100;
      roomLines.push({roomId: room.id, key: kind, kind, allocatedTotal: total,
        line: { name: floorLine ? uiText("Suelo · superficie de estancias") : uiText("Paredes · estimación bruta"),
          sku:"", manufacturer:"", quantity, unit:"m²", price:rate, total }});
    }
  }
  return {
    lines,
    roomLines,
    rooms: groups.map((room, i) => ({
      id: room.id, name: room.name, unpriced: room.unpriced,
      subtotal: (pieceShares[i] + floorShares[i] + wallShares[i]) / 100,
    })),
    floor,
    walls,
    unpriced,
    subtotal,
    tax,
    total: Math.round((subtotal + tax) * 100) / 100,
    settings,
  };
}
