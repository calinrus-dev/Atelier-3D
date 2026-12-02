import type { Project } from "../document";
import { scenarioDocument } from "../document/scenarios";
import { t } from "../i18n";
import { budgetLines, type RoomBudgetLine } from "./budget";

export interface ProposalPage {
  roomId?: string;
  offset?: number;
  roomOffset?: number;
  limit?: number;
}

function page<T>(items: readonly T[], offset = 0, limit = 20) {
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 50
  )
    throw Error(t("Paginación no válida."));
  return {
    total: items.length,
    offset,
    nextOffset: offset + limit < items.length ? offset + limit : null,
    items: items.slice(offset, offset + limit),
  };
}

function analyze(doc: Project, scenarioId: string | null) {
  const scenario =
    scenarioId === null
      ? undefined
      : doc.snapshots.find((s) => s.id === scenarioId);
  if (scenarioId !== null && !scenario)
    throw Error(t("No existe la propuesta seleccionada."));
  const data = budgetLines(scenario ? scenarioDocument(doc, scenario) : doc);
  const summary = {
    scenarioId,
    label: scenario?.label ?? t("Estado actual"),
    budgetSource: scenario
      ? scenario.budget
        ? ("scenario" as const)
        : ("inherited" as const)
      : ("project" as const),
    currency: data.settings.currency,
    taxRate: data.settings.tax,
    subtotal: data.subtotal,
    tax: data.tax,
    total: data.total,
    unpriced: data.unpriced,
  };
  return { summary, rooms: data.rooms, roomLines: data.roomLines };
}

/** Strip procurement identifiers, author notes, URLs and internal node keys at the query boundary. */
function displayLine({ line, kind, allocatedTotal }: RoomBudgetLine) {
  return {
    kind,
    name: line.name,
    quantity: line.quantity,
    unit: line.unit,
    unitPrice: line.price,
    total: allocatedTotal,
  };
}

function difference(a: number, b: number) {
  return (Math.round(b * 100) - Math.round(a * 100)) / 100;
}

function checkRoom(rooms: readonly { id: string }[], roomId?: string) {
  if (roomId !== undefined && !rooms.some((room) => room.id === roomId))
    throw Error(t("No existe la estancia en este presupuesto."));
}

export function summarizeProposal(
  doc: Project,
  scenarioId: string | null,
  query: ProposalPage = {},
) {
  const data = analyze(doc, scenarioId);
  checkRoom(data.rooms, query.roomId);
  const names = new Map(data.rooms.map((r) => [r.id, r.name]));
  const lines = data.roomLines.filter(
    (l) => query.roomId === undefined || query.roomId === l.roomId,
  );
  const selected = page(lines, query.offset, query.limit);
  return {
    ...data.summary,
    rooms: page(data.rooms, query.roomOffset, query.limit),
    lines: {
      ...selected,
      items: selected.items.map((l) => ({
        roomId: l.roomId,
        roomName: names.get(l.roomId)!,
        ...displayLine(l),
      })),
    },
  };
}

type Summary = ReturnType<typeof analyze>["summary"];
type Amount = ReturnType<typeof displayLine>;

interface LineChange {
  roomId: string;
  roomName: string;
  status: "added" | "removed" | "changed";
  left: Amount | null;
  right: Amount | null;
  /** Null if the currencies differ or an existing item has no price. */
  delta: number | null;
  /** Effect on the quoted subtotal; unpriced items contribute nothing until priced. */
  pricedSubtotalDelta: number | null;
}

function lineChanges(
  left: ReturnType<typeof analyze>,
  right: ReturnType<typeof analyze>,
  sameCurrency: boolean,
) {
  const names = new Map(
    [...left.rooms, ...right.rooms].map((r) => [r.id, r.name]),
  );
  const keyed = (rows: RoomBudgetLine[]) =>
    new Map(rows.map((r) => [JSON.stringify([r.roomId, r.key]), r]));
  const a = keyed(left.roomLines),
    b = keyed(right.roomLines);
  const changes: LineChange[] = [];
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const first = a.get(key),
      second = b.get(key);
    const l = first && displayLine(first),
      r = second && displayLine(second);
    if (
      l &&
      r &&
      (sameCurrency || (l.total === null && r.total === null)) &&
      l.name === r.name &&
      l.quantity === r.quantity &&
      l.unit === r.unit &&
      l.unitPrice === r.unitPrice &&
      l.total === r.total
    )
      continue;
    const roomId = (second ?? first)!.roomId;
    changes.push({
      roomId,
      roomName: names.get(roomId)!,
      status: !l ? "added" : !r ? "removed" : "changed",
      left: l ?? null,
      right: r ?? null,
      delta:
        sameCurrency && l?.total !== null && r?.total !== null
          ? difference(l?.total ?? 0, r?.total ?? 0)
          : null,
      pricedSubtotalDelta: sameCurrency
        ? difference(l?.total ?? 0, r?.total ?? 0)
        : null,
    });
  }
  return changes;
}

export function prepareProposalComparison(
  doc: Project,
  leftId: string | null,
  rightId: string | null,
) {
  const left = analyze(doc, leftId),
    right = leftId === rightId ? left : analyze(doc, rightId);
  const sameCurrency = left.summary.currency === right.summary.currency;
  const leftRooms = new Map(left.rooms.map((r) => [r.id, r])),
    rightRooms = new Map(right.rooms.map((r) => [r.id, r]));
  const rooms = [...new Set([...leftRooms.keys(), ...rightRooms.keys()])].map(
    (id) => {
      const a = leftRooms.get(id),
        b = rightRooms.get(id);
      return {
        id,
        name: (b ?? a)!.name,
        left: a ?? null,
        right: b ?? null,
        delta: sameCurrency
          ? difference(a?.subtotal ?? 0, b?.subtotal ?? 0)
          : null,
      };
    },
  );
  const changes = lineChanges(left, right, sameCurrency);
  const monetaryDelta = (
    key: keyof Pick<Summary, "subtotal" | "tax" | "total">,
  ) =>
    sameCurrency ? difference(left.summary[key], right.summary[key]) : null;
  const totals = {
    subtotal: monetaryDelta("subtotal"),
    tax: monetaryDelta("tax"),
    total: monetaryDelta("total"),
    unpriced: right.summary.unpriced - left.summary.unpriced,
  };
  return (query: ProposalPage = {}) => {
    checkRoom(rooms, query.roomId);
    const filtered =
      query.roomId === undefined
        ? changes
        : changes.filter((r) => r.roomId === query.roomId);
    return {
      left: left.summary,
      right: right.summary,
      sameCurrency,
      delta: totals,
      rooms: page(rooms, query.roomOffset, query.limit),
      lines: page(filtered, query.offset, query.limit),
    };
  };
}

/** Compare priced contributions before tax by stable scene identity; zero and pending are separate values. */
export function compareProposals(
  doc: Project,
  leftId: string | null,
  rightId: string | null,
  query: ProposalPage = {},
) {
  return prepareProposalComparison(doc, leftId, rightId)(query);
}
