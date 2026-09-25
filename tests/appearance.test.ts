import { expect, it } from "vitest";
import { accessibleAccent, accents, contrast } from "../packages/ui/appearance";
it("acentos legibles en claro y oscuro", () => {
  for (const raw of [
    ...accents.map((a) => a.color),
    "#ffffff",
    "#000000",
    "#ffff00",
  ])
    for (const dark of [true, false]) {
      const a = accessibleAccent(raw, dark);
      expect(
        contrast(a.color, dark ? "#1d2320" : "#efeee7"),
      ).toBeGreaterThanOrEqual(4.5);
      expect(contrast(a.color, a.on)).toBeGreaterThanOrEqual(4.5);
    }
});
