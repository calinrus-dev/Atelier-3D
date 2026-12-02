import type {
  AssistantTurn,
  Connection,
  ConnectionInput,
  JsonObject,
  Message,
  ToolDefinition,
} from "../../apps/desktop/src/agent/transport";

// Playwright routes only the native boundary here. The panel, IndexedDB store,
// scene-tool registry, approval checks and editor history run unchanged.
export const getAgentStatus = async () => ({
  installed: true,
  installable: true,
});
export const installAgent = async () => true;
export const uninstallAgent = async () => undefined;
let connections: Connection[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    kind: "provider",
    name: "Proveedor de prueba",
    endpoint: "http://127.0.0.1:1/v1/chat/completions",
    model: "fixture",
    hasSecret: false,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    kind: "mcp",
    name: "Muestras de prueba",
    endpoint: "http://127.0.0.1:1/mcp",
    hasSecret: false,
  },
];
export const listConnections = async () => [...connections];
export const saveConnection = async ({ secret, ...input }: ConnectionInput) => {
  const previous = connections.find((c) => c.id === input.id);
  const hasSecret =
    secret === undefined ? (previous?.hasSecret ?? false) : Boolean(secret);
  connections = [
    ...connections.filter((c) => c.id !== input.id),
    { ...input, hasSecret },
  ];
};
export const deleteConnection = async (id: string) => {
  connections = connections.filter((c) => c.id !== id);
};
export const listMcpTools = async () => [
  {
    name: "catalogo_muestras",
    description: "Consultar catálogo de muestras de prueba",
    inputSchema: {
      type: "object",
      properties: { acabado: { type: "string" } },
      required: ["acabado"],
    },
  },
];
export const callMcpTool = async (
  _id: string,
  name: string,
  args: JsonObject,
) => {
  if (name !== "catalogo_muestras" || args.acabado !== "roble")
    throw Error("Solicitud MCP de prueba incorrecta");
  window.dispatchEvent(
    new CustomEvent("qa-mcp-call", { detail: { name, args } }),
  );
  return { content: [{ type: "text", text: "Roble QA-27" }] };
};
function call(name: string, args: JsonObject): AssistantTurn {
  return {
    role: "assistant",
    content: null,
    tool_calls: [
      {
        id: crypto.randomUUID(),
        type: "function",
        function: { name, arguments: JSON.stringify(args) },
      },
    ],
  };
}
const answer = (content: string): AssistantTurn => ({
  role: "assistant",
  content,
});
export async function modelTurn(
  providerId: string,
  messages: Message[],
  tools: ToolDefinition[],
  signal?: AbortSignal,
): Promise<AssistantTurn> {
  signal?.throwIfAborted();
  const last = messages.at(-1)!;
  if (last.role === "tool") {
    const previous = messages
      .flatMap((m) => m.tool_calls ?? [])
      .find((c) => c.id === last.tool_call_id);
    if (previous?.function.name === "get_scene") {
      const state = JSON.parse(String(last.content));
      if (typeof state.revision !== "string")
        throw Error("Falta la revisión de la escena");
      if (
        messages.some(
          (m) =>
            typeof m.content === "string" &&
            m.content.startsWith("Prepara una vista"),
        )
      ) {
        return call("edit_scene", {
          revision: state.revision,
          operations: [
            {
              type: "set_camera",
              position: [1.8, 1.4, 1.7],
              target: [0, 0.9, 0],
              fov: 48,
            },
            { type: "save_view", name: "Vista desde el sofá" },
          ],
        });
      }
      return call("edit_scene", {
        revision: state.revision,
        operations: [
          {
            type: "create_room",
            alias: "salon",
            name: "Salón de prueba",
            width: 5,
            depth: 4,
            height: 2.7,
            position: [0, 0, 0],
          },
          {
            type: "set_camera",
            position: [3, 2, 3],
            target: [0, 1, 0],
            fov: 45,
          },
          { type: "save_view", name: "Desde la entrada", room: "@salon" },
        ],
      });
    }
    if (previous?.function.name === "edit_scene") {
      if (JSON.parse(String(last.content)).applied !== true)
        throw Error("El editor no aplicó el lote");
      return answer("Lote revisado por el estudio.");
    }
    if (String(last.content).includes("Roble QA-27"))
      return answer("Muestra disponible: Roble QA-27.");
    return answer("Llamada externa descartada.");
  }
  const prompt = typeof last.content === "string" ? last.content : "";
  if (prompt === "Identifica el proveedor elegido") {
    const connection = connections.find((c) => c.id === providerId);
    return answer("Modelo activo: " + connection?.model);
  }
  if (prompt.includes("Construye") || prompt.startsWith("Prepara una vista"))
    return call("get_scene", {});
  if (prompt.includes("Consulta la muestra")) {
    const external = tools.find(
      (t) =>
        t.function.name.includes("catalogo_muestras") ||
        t.function.description?.includes("catálogo de muestras de prueba"),
    );
    if (!external) throw Error("No se anunció la herramienta MCP de prueba");
    return call(external.function.name, { acabado: "roble" });
  }
  if (prompt.includes("Espera")) {
    await new Promise<void>((_resolve, reject) =>
      signal?.addEventListener(
        "abort",
        () => reject(new DOMException("Cancelado", "AbortError")),
        { once: true },
      ),
    );
  }
  if (prompt.includes("Provoca un error"))
    throw Error("Proveedor de prueba temporalmente ocupado");
  if (
    Array.isArray(last.content) &&
    last.content.some((c) => c.type === "image_url")
  )
    return answer("He recibido la vista del proyecto.");
  return answer("Respuesta de prueba: " + prompt);
}
