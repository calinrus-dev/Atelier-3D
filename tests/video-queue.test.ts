import { expect, it } from "vitest";
import { runQueuedExports } from "../apps/desktop/src/video-queue";
it("ejecuta en orden sin solapar trabajos y se detiene al pausar", async () => {
  const visited: string[] = [];
  const completed = await runQueuedExports(
    ["a", "b", "c"],
    async (id) => {
      visited.push(id);
      return id !== "b";
    },
    () => false,
    () => {},
  );
  expect(visited).toEqual(["a", "b"]);
  expect(completed).toBe(1);
});
it("un fallo conserva los trabajos que no han empezado", async () => {
  const visited: string[] = [];
  await expect(
    runQueuedExports(
      ["a", "b", "c"],
      async (id) => {
        visited.push(id);
        if (id === "b") throw Error("Encoder");
        return true;
      },
      () => false,
      () => {},
    ),
  ).rejects.toThrow("Encoder");
  expect(visited).toEqual(["a", "b"]);
});
