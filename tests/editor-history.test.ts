import { expect, it } from "vitest";
import { identity, newProject, validateProject } from "../packages/document";
import { duplicateNodes } from "../packages/document/selection";
import { captureScenario } from "../packages/document/scenarios";
import { useEditor } from "../apps/desktop/src/store";

function fixture() {
  const doc = newProject(),
    asset = "a".repeat(64);
  doc.resources[asset] = { name: "model.glb", bytes: 12 };
  doc.nodes = Array.from({ length: 250 }, (_, i) => ({
    id: `n${i}`,
    name: `Pieza ${i}`,
    parentId: null,
    matrix: identity(),
    asset,
    path: "",
    visible: true,
    published: true,
    locked: false,
    materials: {},
  }));
  doc.snapshots.push(captureScenario(doc, "Inicial"));
  return doc;
}

it("single-object edits share all unchanged branches and undo exactly to the saved revision", () => {
  useEditor.getState().open(fixture());
  const before = useEditor.getState().document!;
  useEditor.getState().commit((d) => {
    d.nodes[120].matrix[12] = 3;
  });
  const after = useEditor.getState().document!;
  expect(after.nodes[0]).toBe(before.nodes[0]);
  expect(after.snapshots).toBe(before.snapshots);
  expect(after.resources).toBe(before.resources);
  expect(after.nodes[120]).not.toBe(before.nodes[120]);
  expect(before.nodes[120].matrix[12]).toBe(0);
  expect(after).not.toBe(useEditor.getState().saved);
  useEditor.getState().undo();
  expect(useEditor.getState().document).toBe(useEditor.getState().saved);
  useEditor.getState().redo();
  expect(useEditor.getState().document).toBe(after);
});

it("rejected edits preserve document, selection, history and saved revision", () => {
  useEditor.getState().open(fixture());
  useEditor.getState().select("n5");
  const before = useEditor.getState();
  const invalid = [
    (d: ReturnType<typeof fixture>) => {
      d.nodes[5].matrix[0] = NaN;
    },
    (d: ReturnType<typeof fixture>) => {
      d.nodes[5].materials[0] = { roughness: 2 };
    },
    (d: ReturnType<typeof fixture>) => {
      d.nodes[5].parentId = "missing";
    },
    (d: ReturnType<typeof fixture>) => {
      delete d.resources["a".repeat(64)];
    },
    (d: ReturnType<typeof fixture>) => {
      d.nodes[5].parentId = "n5";
    },
    (d: ReturnType<typeof fixture>) => {
      d.nodes[5].name = "Changed";
      throw Error("Abort");
    },
  ];
  for (const edit of invalid) {
    expect(() => before.commit(edit)).toThrow();
    expect(useEditor.getState()).toBe(before);
  }
});

it("undo and redo retain existing selections and prune objects absent from the restored revision", () => {
  useEditor.getState().open(fixture());
  useEditor.getState().selectMany(["n1", "n2"]);
  useEditor.getState().commit((d) => {
    d.nodes[2].matrix[12] = 0.1;
  });
  useEditor.getState().undo();
  expect(useEditor.getState().selection).toEqual(["n1", "n2"]);
  expect(useEditor.getState().selected).toBe("n2");
  useEditor.getState().redo();
  expect(useEditor.getState().selection).toEqual(["n1", "n2"]);

  let copy = "";
  useEditor.getState().commit((d) => {
    copy = duplicateNodes(d, ["n2"])[0];
  });
  useEditor.getState().selectMany(["n1", copy]);
  useEditor.getState().undo();
  expect(useEditor.getState().selection).toEqual(["n1"]);
  expect(useEditor.getState().selected).toBe("n1");
  useEditor.getState().redo();
  expect(useEditor.getState().selection).toEqual(["n1"]);
  expect(
    useEditor.getState().document!.nodes.some((node) => node.id === copy),
  ).toBe(true);
});

it("domain duplication and scenario capture remain independent when called inside a draft", () => {
  useEditor.getState().open(fixture());
  let id = "";
  useEditor.getState().commit((d) => {
    id = duplicateNodes(d, ["n5"])[0];
    d.snapshots.push(captureScenario(d, "Copia"));
  });
  const next = useEditor.getState().document!;
  expect(next.nodes).toHaveLength(251);
  expect(next.snapshots[1].nodes).toHaveLength(251);
  useEditor.getState().commit((d) => {
    d.nodes.find((n) => n.id === id)!.name = "Editada";
  });
  expect(
    useEditor.getState().document!.snapshots[1].nodes.find((n) => n.id === id)!
      .name,
  ).not.toBe("Editada");
  expect(() => validateProject(useEditor.getState().document)).not.toThrow();
});
