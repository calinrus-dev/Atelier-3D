import type {
  AssistantTurn,
  Message,
  ToolCall,
  ToolDefinition,
} from "../../apps/desktop/src/agent/transport";
export * from "./agent-transport";
import { listConnections as baseConnections } from "./agent-transport";
export const listConnections = async () => {
  const connections = await baseConnections();
  return [
    ...connections,
    {
      ...connections[0],
      id: "33333333-3333-4333-8333-333333333333",
      name: "Segundo proveedor de estudio",
    },
  ];
};

function request(id: string, name: string, args: unknown): ToolCall {
  return {
    id,
    type: "function",
    function: { name, arguments: JSON.stringify(args) },
  };
}
const call = (...tool_calls: ToolCall[]): AssistantTurn => ({
  role: "assistant",
  content: null,
  tool_calls,
});
const answer = (content: string): AssistantTurn => ({
  role: "assistant",
  content,
});

export async function modelTurn(
  _provider: string,
  messages: Message[],
  tools: ToolDefinition[],
): Promise<AssistantTurn> {
  // Observe the exact provider boundary, including every follow-up that returns tool results.
  window.dispatchEvent(
    new CustomEvent("qa-study-model", {
      detail: structuredClone({ messages, tools }),
    }),
  );
  const last = messages.at(-1)!;
  if (last.role === "user") {
    if (last.content === "Traza un despacho con puerta y ventana.")
      return call(request("inicio-arquitectura", "get_scene", {}));
    if (last.content === "Mueve la ventana sobre la puerta.")
      return call(request("buscar-despacho", "get_scene", {}));
    if (last.content === "Consulta sin autorización")
      return call(request("denegada", "get_budget_summary", {}));
    if (
      typeof last.content === "string" &&
      last.content.startsWith("Compara las propuestas")
    )
      return call(request("escena", "get_scene", {}));
    return answer("Sigo con el diseño.");
  }
  const toolResult = (id: string) =>
    JSON.parse(
      String(
        messages.find((m) => m.role === "tool" && m.tool_call_id === id)
          ?.content,
      ),
    );
  if (last.tool_call_id === "inicio-arquitectura") {
    return call(
      request("abrir-huecos", "edit_scene", {
        revision: toolResult("inicio-arquitectura").revision,
        operations: [
          {
            type: "create_room",
            alias: "oficina",
            name: "Despacho de prueba",
            position: [0, 0, 0],
            width: 8,
            depth: 4,
            height: 2.7,
          },
          {
            type: "edit_wall_opening",
            room: "@oficina",
            edit: {
              action: "insert",
              wall: "north",
              kind: "door",
              offset: 0.4,
              width: 1,
            },
          },
          {
            type: "edit_wall_opening",
            room: "@oficina",
            alias: "ventanal",
            edit: {
              action: "insert",
              wall: "north",
              kind: "window",
              offset: 3,
              width: 1.2,
            },
          },
          {
            type: "edit_wall_opening",
            room: "@oficina",
            edit: { action: "update", id: "@ventanal", width: 1.4 },
          },
        ],
      }),
    );
  }
  if (last.tool_call_id === "abrir-huecos") {
    if (!toolResult("abrir-huecos").applied) throw Error(String(last.content));
    return answer("Despacho, puerta y ventana aplicados.");
  }
  if (last.tool_call_id === "buscar-despacho") {
    const scene = toolResult("buscar-despacho");
    const room = scene.rooms.items.find(
      (r: { name: string }) => r.name === "Despacho de prueba",
    );
    return call(request("medir-tramo", "get_node", { id: room.id }));
  }
  if (last.tool_call_id === "medir-tramo") {
    const room = toolResult("medir-tramo");
    const aperture = (kind: string) =>
      room.roomConfig.openings.find((o: { kind: string }) => o.kind === kind);
    return call(
      request("solapar", "edit_scene", {
        revision: toolResult("buscar-despacho").revision,
        operations: [
          {
            type: "edit_wall_opening",
            room: room.id,
            edit: {
              action: "update",
              id: aperture("window").id,
              offset: aperture("door").offset,
            },
          },
        ],
      }),
    );
  }
  if (last.tool_call_id === "solapar") {
    if (!toolResult("solapar").error)
      throw Error("El editor aceptó dos huecos solapados");
    return answer("Se mantiene la posición original de los dos huecos.");
  }
  if (last.tool_call_id === "denegada")
    return answer("Consulta sin datos económicos.");
  if (last.tool_call_id === "escena") {
    const scene = toolResult("escena");
    const id = (label: string) =>
      scene.proposals.find(
        (s: { id: string; label: string }) => s.label === label,
      ).id;
    const roomId = scene.rooms.items.find(
      (r: { id: string; name: string }) => r.name === "Salón Serena",
    ).id;
    return call(
      request("lino", "get_budget_summary", {
        scenarioId: id("Lino natural"),
        roomId,
      }),
      request("verde", "get_budget_summary", {
        scenarioId: id("Terciopelo verde"),
        roomId,
      }),
      request("comparar", "compare_proposals", {
        leftId: id("Lino natural"),
        rightId: id("Terciopelo verde"),
        roomId,
      }),
    );
  }
  if (last.tool_call_id === "comparar") {
    const lino = toolResult("lino"),
      verde = toolResult("verde");
    // Both amounts come from the tool. A missing result must fail the acceptance test.
    return answer(
      "Importes autorizados: " + lino.total + " y " + verde.total + " EUR.",
    );
  }
  throw Error("Respuesta de herramienta de prueba inesperada");
}
