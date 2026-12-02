import { beforeEach, expect, it, vi } from "vitest";
import { newProject, validateProject } from "../packages/document";
import { useEditor } from "../apps/desktop/src/store";
import { runTurn, type Review } from "../apps/desktop/src/agent/run-turn";
import type { ChatEntry } from "../apps/desktop/src/agent/history";
import {
  callMcpTool,
  listMcpTools,
  modelTurn,
  type AssistantTurn,
  type ToolCall,
} from "../apps/desktop/src/agent/transport";

vi.mock("../apps/desktop/src/agent/transport", () => ({
  modelTurn: vi.fn(),
  listMcpTools: vi.fn(),
  callMcpTool: vi.fn(),
}));
vi.mock("../apps/desktop/src/backend", () => ({
  native: false,
  readAsset: vi.fn(),
  storeAsset: vi.fn(),
}));
beforeEach(() => {
  vi.resetAllMocks();
  useEditor.getState().open(newProject("Estudio"));
});

function turn() {
  return {
    projectId: useEditor.getState().document!.id,
    provider: "modelo",
    servers: [],
    history: [] as ChatEntry[],
    prompt: "Prepara la presentación",
    review: vi.fn<(review: Review) => Promise<boolean>>(),
    event: vi.fn(),
    signal: new AbortController().signal,
  };
}
const answer = (content: string): AssistantTurn => ({
  role: "assistant",
  content,
});
function call(id: string, name: string, args: unknown): ToolCall {
  return {
    id,
    type: "function",
    function: { name, arguments: JSON.stringify(args) },
  };
}
const calls = (...tool_calls: ToolCall[]): AssistantTurn => ({
  role: "assistant",
  content: null,
  tool_calls,
});

it("envía el encuadre del visor y usa la cámara guardada si no se ha movido", async () => {
  const task = turn();
  const saved = useEditor.getState().document!.camera;
  const orbited: typeof saved = {
    position: [-2, 1.5, 2],
    target: [0, 1.1, 0],
    fov: 48,
  };
  const model = vi
    .mocked(modelTurn)
    .mockResolvedValue(answer("Vista recibida"));
  await runTurn(task);
  await runTurn({ ...task, viewportCamera: orbited });
  const first = model.mock.calls[0][1][0].content;
  const second = model.mock.calls[1][1][0].content;
  expect(first).toContain('"viewportCamera":' + JSON.stringify(saved));
  expect(second).toContain('"viewportCamera":' + JSON.stringify(orbited));
  expect(useEditor.getState().document!.camera).toEqual(saved);
});

it("recupera las últimas conversaciones aunque después se registren muchos eventos", async () => {
  const task = turn();
  task.history = [
    { role: "user", text: "Recuerda la referencia CL-27" },
    { role: "assistant", text: "He guardado CL-27 para el salón." },
    { role: "event", outcome: "applied", text: "Cámara a 45 grados aplicada" },
    {
      role: "event",
      outcome: "declined",
      text: "Consulta de muestras descartada",
    },
    ...Array.from({ length: 42 }, (_, i): ChatEntry => ({
      role: "event",
      text: "Ajuste de cámara " + i,
    })),
  ];
  vi.mocked(modelTurn).mockResolvedValue(answer("Preparada"));
  await runTurn(task);
  const context = vi.mocked(modelTurn).mock.calls[0][1].slice(1);
  const system = vi.mocked(modelTurn).mock.calls[0][1][0].content;
  expect(system).toContain("Cámara a 45 grados aplicada");
  expect(system).toContain("Consulta de muestras descartada");
  expect(system).not.toContain("Ajuste de cámara");
  expect(context).toEqual([
    { role: "user", content: "Recuerda la referencia CL-27" },
    { role: "assistant", content: "He guardado CL-27 para el salón." },
    { role: "user", content: "Prepara la presentación" },
  ]);
});

it("comunica qué acción del lote se aplicó y evita volver a ejecutar la descartada", async () => {
  const task = turn();
  const doc = useEditor.getState().document!;
  const camera = { position: [3, 2, 1], target: [0, 1, 0], fov: 45 };
  vi.mocked(listMcpTools).mockResolvedValue([
    { name: "consultar", inputSchema: { type: "object" } },
  ]);
  const model = vi.mocked(modelTurn);
  const args = { acabado: "roble", estancia: "salón" };
  model.mockImplementationOnce(async (_provider, _messages, tools) => {
    const external = tools.find((t) =>
      t.function.description?.includes("Muestras / consultar"),
    )!.function.name;
    model.mockResolvedValueOnce(
      calls(
        call("otra-llamada", external, { estancia: "salón", acabado: "roble" }),
      ),
    );
    model.mockResolvedValue(answer("Cámara guardada. Consulta descartada."));
    return calls(
      call("editar", "edit_scene", {
        revision: doc.modified,
        operations: [{ type: "set_camera", ...camera }],
      }),
      call("externa", external, args),
    );
  });
  task.review.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  // Only the two original approvals can be requested, even if the provider retries.
  task.review.mockImplementation(async () => {
    throw Error("Solicitud de aprobación duplicada");
  });
  const output = await runTurn({
    ...task,
    servers: [
      {
        id: "servidor",
        name: "Muestras",
        kind: "mcp",
        hasSecret: false,
        endpoint: "http://127.0.0.1:1/mcp",
      },
    ],
  });
  expect(output).toBe("Cámara guardada. Consulta descartada.");
  expect(task.review.mock.calls.map(([r]) => r.kind)).toEqual(["edit", "mcp"]);
  expect(callMcpTool).not.toHaveBeenCalled();
  expect(useEditor.getState().document!.camera).toEqual(camera);
  const responses = model.mock.calls
    .at(-1)![1]
    .filter((m) => m.role === "tool");
  expect(responses.map((m) => m.tool_call_id)).toEqual([
    "editar",
    "externa",
    "otra-llamada",
  ]);
  expect(JSON.parse(String(responses[0].content))).toMatchObject({
    applied: true,
  });
  expect(JSON.parse(String(responses[1].content))).toMatchObject({
    executed: false,
    discarded: true,
  });
  expect(JSON.parse(String(responses[2].content))).toMatchObject({
    dispatched: false,
  });
});

it("la consulta económica vincula proveedor, fuentes y revisión hasta terminar el envío", async () => {
  const task = turn();
  const recipient = {
    endpoint: "https://studio.example.test/chat",
    model: "interior",
  };
  const snapshot = useEditor.getState().document!;
  const onBudgetRead = vi.fn();
  const model = vi.mocked(modelTurn);
  model.mockImplementationOnce(async () => {
    useEditor.getState().commit((d) => {
      d.name = "Revisión siguiente";
    });
    return calls(
      call("presupuesto", "get_budget_summary", {}),
      call("escritura", "edit_scene", {
        revision: snapshot.modified,
        operations: [],
      }),
    );
  });
  model.mockResolvedValueOnce(answer("Consulta terminada"));
  await runTurn({
    ...task,
    budgetRecipient: recipient,
    onBudgetRead,
    servers: [
      {
        id: "remote",
        kind: "mcp",
        name: "Externo",
        endpoint: "https://example.test/mcp",
        hasSecret: false,
      },
    ],
  });
  expect(
    model.mock.calls[0][2].map((tool) => tool.function.name).sort(),
  ).toEqual(["compare_proposals", "get_budget_summary", "get_scene"]);
  const financialSchemas = model.mock.calls[0][2].filter(
    (tool) => tool.function.name !== "get_scene",
  );
  for (const schema of financialSchemas) {
    expect(schema.function.parameters.required ?? []).not.toContain("limit");
    if (schema.function.name === "compare_proposals")
      expect(schema.function.parameters.required).toEqual([
        "leftId",
        "rightId",
      ]);
  }
  expect(model.mock.calls.every((args) => args[4] === recipient)).toBe(true);
  expect(listMcpTools).not.toHaveBeenCalled();
  expect(task.review).not.toHaveBeenCalled();
  const results = model.mock.calls[1][1]
    .filter((m) => m.role === "tool")
    .map((m) => JSON.parse(String(m.content)));
  expect(results[0]).toMatchObject({
    revision: snapshot.modified,
    total: 0,
    currency: "EUR",
  });
  expect(results[1].error).toBeTruthy();
  expect(onBudgetRead).toHaveBeenCalledWith({
    revision: snapshot.modified,
    proposals: [
      { label: results[0].label, currency: "EUR", unpriced: 0, total: 0 },
    ],
    difference: undefined,
  });
});

it("mantiene los mensajes financieros fuera de otros envíos y comprueba las consultas no anunciadas", async () => {
  const task = turn();
  task.history = [
    { role: "user", text: "CONFIDENCIAL-1450", budgetOnly: true },
    {
      role: "event",
      text: "CONFIDENCIAL-270",
      outcome: "executed",
      budgetOnly: true,
    },
    { role: "assistant", text: "CONFIDENCIAL-1720", budgetOnly: true },
  ];
  const model = vi.mocked(modelTurn);
  model
    .mockResolvedValueOnce(calls(call("sin-permiso", "get_budget_summary", {})))
    .mockResolvedValue(answer("Fin"));
  await runTurn(task);
  expect(
    model.mock.calls[0][2].some(
      (tool) => tool.function.name === "get_budget_summary",
    ),
  ).toBe(false);
  expect(JSON.stringify(model.mock.calls[1][1])).not.toContain("CONFIDENCIAL");
  const toolResult = model.mock.calls[1][1].find((m) => m.role === "tool")!;
  expect(JSON.parse(String(toolResult.content))).toEqual({
    error: "Herramienta desconocida.",
  });
  await runTurn({
    ...task,
    budgetRecipient: { endpoint: "https://another.example.test" },
  });
  expect(JSON.stringify(model.mock.calls[2][1])).not.toContain("CONFIDENCIAL");
});

it("fija el texto compartido al envío aunque el autor siga editando el cuaderno", async () => {
  const task = turn();
  const id = crypto.randomUUID();
  useEditor.getState().commit((d) => {
    d.notebook = [
      { id, kind: "note", title: "Luz", body: "Versión compartida" },
    ];
  });
  const doc = useEditor.getState().document!;
  const model = vi.mocked(modelTurn);
  model.mockImplementationOnce(async () => {
    useEditor.getState().commit((d) => {
      d.notebook![0].body = "Comentario posterior privado";
    });
    return calls(
      call("leer", "read_document", { id }),
      call("revisar", "edit_scene", {
        revision: doc.modified,
        operations: [
          {
            type: "write_document",
            id,
            kind: "note",
            title: "Luz",
            body: "Otro texto",
          },
        ],
      }),
    );
  });
  model.mockResolvedValueOnce(answer("Terminado"));
  await runTurn({
    ...task,
    notebookRecipient: {
      endpoint: "https://studio.example.test/chat",
      model: "interior",
    },
  });
  const tools = model.mock.calls[1][1]
    .filter((m) => m.role === "tool")
    .map((m) => JSON.parse(String(m.content)));
  expect(tools[0].body).toBe("Versión compartida");
  expect(tools[1].error).toBeTruthy();
  expect(task.review).not.toHaveBeenCalled();
  expect(useEditor.getState().document!.notebook![0].body).toBe(
    "Comentario posterior privado",
  );
});

it("la elección de guiado se revisa, se conserva al reabrir el proyecto y se puede deshacer", async () => {
  const task = turn();
  const doc = useEditor.getState().document!;
  expect(doc.photoSampling).toBeUndefined();
  vi.mocked(modelTurn)
    .mockResolvedValueOnce(
      calls(
        call("guiado", "edit_scene", {
          revision: doc.modified,
          operations: [
            { type: "set_photo_sampling", method: "radiance-cache" },
          ],
        }),
      ),
    )
    .mockResolvedValueOnce(answer("Captura preparada"));
  task.review.mockResolvedValue(true);
  await runTurn(task);
  expect(task.review).toHaveBeenCalledOnce();
  const saved = validateProject(
    JSON.parse(JSON.stringify(useEditor.getState().document)),
  );
  expect(saved.photoSampling).toBe("radiance-cache");
  useEditor.getState().undo();
  expect(useEditor.getState().document!.photoSampling).toBeUndefined();
});
