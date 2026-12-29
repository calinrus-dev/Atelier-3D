import { expect, test } from "vitest";
import {
  readsButtons,
  xrInputKind,
  xrShortcut,
} from "../packages/viewer-runtime/xr-input";

type Source = Parameters<typeof readsButtons>[0];
const source = (part: Partial<Source>): Source => ({
  targetRayMode: "tracked-pointer",
  profiles: [],
  ...part,
});
const gamepad = { mapping: "xr-standard" } as Gamepad;
const joints = new Map() as unknown as XRHand;

test("a bare hand announced as xr-standard keeps pinch and menu but never undoes", () => {
  // What Quest Browser reports: joints, plus a gamepad for pinch and gestures.
  const hand = source({
    gamepad,
    hand: joints,
    profiles: ["oculus-hand", "generic-hand", "generic-trigger"],
  });
  expect(xrInputKind(hand)).toBe("hand");
  expect(xrInputKind({ ...hand, profiles: [] })).toBe("hand");
  // Pinch, which selects and teleports, is button 0 of the polled gamepad.
  expect(readsButtons(hand)).toBe(true);
  expect(xrShortcut(hand, 4)).toBe("menu");
  expect(xrShortcut(hand, 5)).toBeNull();
});

test("a controller keeps menu and undo", () => {
  const controller = source({
    gamepad,
    profiles: [
      "meta-quest-touch-plus",
      "oculus-touch-v3",
      "generic-trigger-squeeze-thumbstick",
    ],
  });
  expect(xrInputKind(controller)).toBe("controller");
  expect(readsButtons(controller)).toBe(true);
  expect(xrShortcut(controller, 4)).toBe("menu");
  expect(xrShortcut(controller, 5)).toBe("undo");
  expect(xrShortcut(controller, 0)).toBeNull();
});

test("a hand without joint access is still told apart by its profile", () => {
  for (const profile of ["oculus-hand", "generic-hand-select-grasp"]) {
    const hand = source({ gamepad, profiles: [profile, "generic-trigger"] });
    expect(xrInputKind(hand)).toBe("hand");
    expect(xrShortcut(hand, 5)).toBeNull();
  }
});

test("a hand without a gamepad selects through events", () => {
  const hand = source({ hand: joints });
  expect(xrInputKind(hand)).toBe("hand");
  expect(readsButtons(hand)).toBe(false);
});

test("gaze selects through events and has no shortcuts", () => {
  const gaze = source({ targetRayMode: "gaze", gamepad });
  expect(xrInputKind(gaze)).toBe("gaze");
  expect(readsButtons(gaze)).toBe(false);
  expect(xrShortcut(gaze, 4)).toBeNull();
  expect(xrShortcut(gaze, 5)).toBeNull();
});
